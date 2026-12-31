#include "update.hpp"
#include <curl/curl.h>
#include <openssl/evp.h>
#include <set>
#include <cstdio>
#ifdef _WIN32
#include <share.h>
#else
#include <sys/file.h>
#endif

namespace valkyrie {
namespace {
// Hold the lock while the renderer can still open files from this snapshot.
// An OS lock is released even if the game is killed during a transfer.
using CacheLease = std::unique_ptr<std::FILE, int (*)(std::FILE *)>;
CacheLease acquire(const fs::path &path) {
#ifdef _WIN32
    CacheLease lock(_wfsopen(path.c_str(), L"ab", _SH_DENYRW), std::fclose);
    check(bool(lock), "Asset cache busy");
#else
    CacheLease lock(std::fopen(path.c_str(), "ab"), std::fclose);
    check(lock && flock(fileno(lock.get()), LOCK_EX | LOCK_NB) == 0, "Asset cache busy");
#endif
    return lock;
}
constexpr size_t MaxManifest = 256 * 1024;
constexpr size_t MiB = 1 << 20;

string digest(const string &bytes) {
    unsigned char hash[32];
    check(EVP_Digest(bytes.data(), bytes.size(), hash, nullptr, EVP_sha256(), nullptr) == 1,
          "SHA-256 failed");
    string result;
    for (auto byte : hash) {
        constexpr char hex[] = "0123456789abcdef";
        result += hex[byte >> 4];
        result += hex[byte & 15];
    }
    return result;
}

bool isHex(const string &s) {
    return s.size() == 64 && s.find_first_not_of("0123456789abcdef") == string::npos;
}

Json verify(const string &packet, const string &key, const string &base) {
    check(isHex(key) && packet.size() > 64 && packet.size() <= MaxManifest, "Invalid envelope");
    unsigned char raw[32];
    for (int i = 0; i < 32; ++i)
        raw[i] = static_cast<unsigned char>(std::stoi(key.substr(2 * i, 2), nullptr, 16));
    std::unique_ptr<EVP_PKEY, decltype(&EVP_PKEY_free)> pk(
        EVP_PKEY_new_raw_public_key(EVP_PKEY_ED25519, nullptr, raw, 32), EVP_PKEY_free);
    std::unique_ptr<EVP_MD_CTX, decltype(&EVP_MD_CTX_free)> ctx(EVP_MD_CTX_new(), EVP_MD_CTX_free);
    auto bytes = reinterpret_cast<const unsigned char *>(packet.data());
    check(pk && ctx && EVP_DigestVerifyInit(ctx.get(), nullptr, nullptr, nullptr, pk.get()) == 1 &&
              EVP_DigestVerify(ctx.get(), bytes, 64, bytes + 64, packet.size() - 64) == 1,
          "Invalid asset signature");
    auto doc =
        Json::parse(packet.begin() + 64, packet.end(), [](int depth, Json::parse_event_t, Json &) {
            check(depth < 8, "Manifest nesting");
            return true;
        });
    fields(doc, {"format", "game", "base", "revision", "files"}, "manifest");
    check(doc.at("format") == 1 && doc.at("game") == "failoria" && doc.at("base") == base &&
              doc.at("revision").is_number_unsigned() && doc.at("revision").get<int64_t>() > 0 &&
              doc.at("files").is_array() && doc.at("files").size() <= 1024,
          "Incompatible manifest");
    std::set<string> seen;
    uint64_t total = 0;
    for (auto &item : doc.at("files")) {
        fields(item, {"path", "size", "sha256"}, "resource");
        string path = item.at("path");
        bool audio = path.starts_with("audio/") && path.ends_with(".ogg");
        bool image = (path.starts_with("images/") || path.starts_with("gui/")) &&
                     (path.ends_with(".jpg") || path.ends_with(".png") || path.ends_with(".webp"));
        check((audio || image) && path.find("..") == string::npos &&
                  path.find_first_of(":\\") == string::npos && path.find('\0') == string::npos &&
                  path.find("//") == string::npos && path.find("/./") == string::npos &&
                  seen.insert(path).second && isHex(item.at("sha256")) &&
                  item.at("size").is_number_unsigned(),
              "Invalid resource entry");
        auto size = item.at("size").get<uint64_t>();
        check(size && size <= (audio ? 32 : 16) * MiB && (total += size) <= 256 * MiB,
              "Resource size limit");
    }
    return doc;
}

struct Transfer {
    Progress &progress;
    size_t limit;
    bool count;
    string data;
};
size_t receive(char *data, size_t size, size_t n, void *user) noexcept {
    auto &t = *static_cast<Transfer *>(user);
    if (t.progress.cancel || !size || n > (t.limit - t.data.size()) / size)
        return 0;
    try {
        t.data.append(data, n * size);
    } catch (...) {
        return 0;
    }
    if (t.count)
        t.progress.received += n * size;
    return n * size;
}
int interrupted(void *p, curl_off_t, curl_off_t, curl_off_t, curl_off_t) {
    return static_cast<Progress *>(p)->cancel ? 1 : 0;
}
string fetch(const string &url, size_t limit, Progress &progress, const string &ca,
             bool count = false) {
    check(!progress.cancel && url.starts_with("https://") && url.find('\0') == string::npos,
          "HTTPS required");
    std::unique_ptr<CURL, decltype(&curl_easy_cleanup)> req(curl_easy_init(), curl_easy_cleanup);
    auto h = req.get();
    check(h != nullptr, "Cannot initialize HTTPS");
    Transfer transfer{progress, limit, count, {}};
    auto option = [&](CURLoption k, auto v) {
        check(curl_easy_setopt(h, k, v) == CURLE_OK, "HTTPS configuration");
    };
    option(CURLOPT_URL, url.c_str());
    curl_blob cert{const_cast<char *>(ca.data()), ca.size(), CURL_BLOB_NOCOPY};
    if (!ca.empty())
        option(CURLOPT_CAINFO_BLOB, &cert);
    option(CURLOPT_NOSIGNAL, 1L);
    option(CURLOPT_CONNECTTIMEOUT_MS, 3000L);
    option(CURLOPT_TIMEOUT_MS, count ? 120000L : 5000L);
    option(CURLOPT_WRITEFUNCTION, receive);
    option(CURLOPT_WRITEDATA, &transfer);
    option(CURLOPT_XFERINFOFUNCTION, interrupted);
    option(CURLOPT_XFERINFODATA, &progress);
    option(CURLOPT_NOPROGRESS, 0L);
    option(CURLOPT_MAXFILESIZE_LARGE, static_cast<curl_off_t>(limit));
    long status = 0;
    auto code = curl_easy_perform(h);
    check(code == CURLE_OK, curl_easy_strerror(code));
    check(curl_easy_getinfo(h, CURLINFO_RESPONSE_CODE, &status) == CURLE_OK && status == 200,
          "Asset server HTTP " + std::to_string(status));
    return std::move(transfer.data);
}

void publish(const fs::path &path, const string &bytes) {
    auto tmp = path;
    tmp += ".partial";
    check(!fs::is_symlink(tmp), "Invalid temporary path");
    try {
        std::ofstream output(tmp, std::ios::binary | std::ios::trunc);
        output.write(bytes.data(), bytes.size());
        output.close();
        check(bool(output), "Asset write failed");
        fs::rename(tmp, path);
    } catch (...) {
        std::error_code ec;
        fs::remove(tmp, ec);
        throw;
    }
}
} // namespace

Files updateAssets(const Files &base, const fs::path &cache, const Json &settings,
                   Progress &progress, const ValidateAssets &validate) {
    Files current = base;
    try {
        string key = settings.at("publicKey"), url = settings.at("url");
        check(isHex(key), "Invalid asset key");
        string ca;
        if (fs::exists(base.root / "updates-ca.pem"))
            ca = base.read("updates-ca.pem", 256 * 1024);
        auto id = digest(base.read("game.lua"));
        auto dir = cache / id / digest(key);
        fs::create_directories(dir);
        static const auto lease = acquire(dir / "update.lock");
        Files storage(dir);
        std::set<string> retain;
        int64_t revision = 0;
        int active = -1;
        auto apply = [&](const string &packet, int index, bool remote) {
            auto doc = verify(packet, key, id);
            int64_t version = doc.at("revision");
            if (!remote) {
                for (auto &entry : doc.at("files"))
                    retain.insert(entry.at("sha256").get<string>());
            }
            if (version <= revision)
                return;
            Files next = base;
            std::map<string, size_t> missing;
            size_t total = 0;
            for (auto &item : doc.at("files")) {
                string path = item.at("path"), hash = item.at("sha256");
                size_t size = item.at("size");
                check(fs::is_regular_file(base.root /
                                          fs::path(std::u8string(path.begin(), path.end()))),
                      "Unknown asset");
                next.overrides.emplace(path, dir / hash);
                if (!fs::is_symlink(dir / hash) && fs::is_regular_file(dir / hash) &&
                    fs::file_size(dir / hash) == size && digest(storage.read(hash, size)) == hash)
                    continue;
                check(remote && !fs::is_symlink(dir / hash), "Invalid cached object");
                if (missing.emplace(hash, size).second)
                    total += size;
                else
                    check(missing.at(hash) == size, "Conflicting asset sizes");
            }
            if (remote) {
                progress.total = total;
                check(fs::space(dir).available >= total + MiB, "Insufficient space");
                for (auto &[hash, size] : missing) {
                    auto data = fetch(url + "/objects/" + hash, size, progress, ca, true);
                    check(data.size() == size && digest(data) == hash, "Corrupt download");
                    publish(dir / hash, data);
                }
            }
            validate(next);
            if (remote) {
                check(!progress.cancel, "Cancelled");
                publish(dir / std::to_string(index), packet);
            }
            current = std::move(next);
            revision = version;
            active = index;
        };
        // Two signed snapshots. Never overwrite the current one before validation.
        for (int i = 0; i < 2; ++i) {
            auto name = std::to_string(i);
            if (!fs::exists(dir / name))
                continue;
            try {
                apply(storage.read(name, MaxManifest), i, false);
            } catch (const std::exception &e) {
                SDL_Log("Skipping invalid cache: %s", e.what());
            }
        }
        try {
            // Only remove hash-named objects unreferenced by either signed snapshot.
            for (auto &entry : fs::directory_iterator(dir)) {
                auto name = entry.path().filename().string();
                if (isHex(name) && !retain.count(name) && !entry.is_symlink() &&
                    entry.is_regular_file()) {
                    std::error_code ec;
                    fs::remove(entry.path(), ec);
                    if (ec)
                        SDL_Log("Asset cleanup: %s", ec.message().c_str());
                }
            }
            auto packet = fetch(url + "/manifest.bin", MaxManifest, progress, ca);
            apply(packet, active == 0 ? 1 : 0, true);
        } catch (const std::exception &e) {
            SDL_Log("Keeping installed assets: %s", e.what());
        }
        SDL_Log("Asset revision %lld", static_cast<long long>(revision));
    } catch (const std::exception &e) {
        SDL_Log("Asset update unavailable: %s", e.what());
    }
    return current;
}
} // namespace valkyrie
