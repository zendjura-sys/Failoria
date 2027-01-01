#include "update.hpp"
#include "packages.hpp"
#include <curl/curl.h>
#include <openssl/evp.h>
#include <set>
#include <thread>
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

string hexDigest(const unsigned char (&hash)[32]) {
    string result;
    for (auto byte : hash) {
        constexpr char hex[] = "0123456789abcdef";
        result += hex[byte >> 4];
        result += hex[byte & 15];
    }
    return result;
}

string digest(const string &bytes) {
    unsigned char hash[32];
    check(EVP_Digest(bytes.data(), bytes.size(), hash, nullptr, EVP_sha256(), nullptr) == 1,
          "SHA-256 failed");
    return hexDigest(hash);
}

string fileDigest(const fs::path &path) {
    std::ifstream input(path, std::ios::binary);
    std::unique_ptr<EVP_MD_CTX, decltype(&EVP_MD_CTX_free)> ctx(EVP_MD_CTX_new(), EVP_MD_CTX_free);
    check(input && ctx && EVP_DigestInit_ex(ctx.get(), EVP_sha256(), nullptr) == 1, "Cannot hash asset");
    string buffer(65536, ' ');
    while (input.read(buffer.data(), buffer.size()) || input.gcount())
        check(EVP_DigestUpdate(ctx.get(), buffer.data(), input.gcount()) == 1, "Asset hash failed");
    unsigned char hash[32];
    check(input.eof() && !input.bad() && EVP_DigestFinal_ex(ctx.get(), hash, nullptr) == 1,
          "Asset hash failed");
    return hexDigest(hash);
}

bool replaceable(const string &path) {
    return (path.starts_with("audio/") && path.ends_with(".ogg")) ||
           ((path.starts_with("images/") || path.starts_with("gui/")) &&
            (path.ends_with(".jpg") || path.ends_with(".png") || path.ends_with(".webp")));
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
    fields(doc, {"format", "game", "base", "revision", "files", "version"}, "manifest");
    const bool bundle = doc.at("format") == 2;
    check((bundle ? doc.at("files").size() == 1 : doc.at("format") == 1) &&
              doc.at("game") == "failoria" && doc.at("base") == base &&
              doc.at("revision").is_number_unsigned() && doc.at("revision").get<int64_t>() > 0 &&
              doc.at("files").is_array() && doc.at("files").size() <= 1024,
          "Incompatible manifest");
    std::set<string> seen;
    uint64_t total = 0;
    for (auto &item : doc.at("files")) {
        fields(item, {"path", "size", "sha256"}, "resource");
        string path = item.at("path");
        check((bundle ? path == "patch.vep" : replaceable(path)) && packagePath(path) &&
                  path.find("..") == string::npos &&
                  seen.insert(path).second && isHex(item.at("sha256")) &&
                  item.at("size").is_number_unsigned(),
              "Invalid resource entry");
        auto size = item.at("size").get<uint64_t>();
        const size_t limit = bundle ? 256 : (path.ends_with(".ogg") ? 32 : 16);
        check(size && size <= limit * MiB && (total += size) <= 256 * MiB,
              "Resource size limit");
    }
    return doc;
}

struct Transfer {
    Progress &progress;
    size_t limit;
    std::ofstream *output;
    size_t written;
    string data;
};
size_t receive(char *data, size_t size, size_t n, void *user) noexcept {
    auto &t = *static_cast<Transfer *>(user);
    if (t.progress.cancel || !size || n > (t.limit - t.written) / size)
        return 0;
    try {
        if (t.output) {
            if (!t.output->write(data, n * size))
                return 0;
        } else {
            t.data.append(data, n * size);
        }
        t.written += n * size;
    } catch (...) {
        return 0;
    }
    if (t.output)
        t.progress.received += n * size;
    return n * size;
}
int interrupted(void *p, curl_off_t, curl_off_t, curl_off_t, curl_off_t) {
    return static_cast<Progress *>(p)->cancel ? 1 : 0;
}
string fetch(const string &url, size_t limit, Progress &progress, const string &ca,
             std::ofstream *output = nullptr) {
    check(!progress.cancel && url.starts_with("https://") && url.find('\0') == string::npos,
          "HTTPS required");
    std::unique_ptr<CURL, decltype(&curl_easy_cleanup)> req(curl_easy_init(), curl_easy_cleanup);
    auto h = req.get();
    check(h != nullptr, "Cannot initialize HTTPS");
    Transfer transfer{progress, limit, output, 0, {}};
    auto option = [&](CURLoption k, auto v) {
        check(curl_easy_setopt(h, k, v) == CURLE_OK, "HTTPS configuration");
    };
    option(CURLOPT_URL, url.c_str());
    curl_blob cert{const_cast<char *>(ca.data()), ca.size(), CURL_BLOB_NOCOPY};
    if (!ca.empty()) {
        option(CURLOPT_CAINFO_BLOB, &cert);
    }
#ifdef __ANDROID__
    else {
        const char *capath = fs::is_directory("/apex/com.android.conscrypt/cacerts")
                                 ? "/apex/com.android.conscrypt/cacerts"
                                 : "/system/etc/security/cacerts";
        option(CURLOPT_CAPATH, capath);
    }
#endif
    option(CURLOPT_NOSIGNAL, 1L);
    option(CURLOPT_CONNECTTIMEOUT_MS, 3000L);
    option(CURLOPT_TIMEOUT_MS, output ? 3600000L : 5000L);
    option(CURLOPT_LOW_SPEED_LIMIT, 1024L);
    option(CURLOPT_LOW_SPEED_TIME, 45L);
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

template <class Writer>
void publish(const fs::path &path, Writer write) {
    auto tmp = path;
    tmp += ".partial";
    check(!fs::is_symlink(tmp), "Invalid temporary path");
    try {
        std::ofstream output(tmp, std::ios::binary | std::ios::trunc);
        check(bool(output), "Asset write failed");
        write(output, tmp);
        check(!output.is_open() && output, "Asset write failed");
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
        const bool thin = settings.contains("required");
        std::set<string> required;
        if (thin) {
            const auto &list = settings.at("required");
            check(list.is_array() && !list.empty() && list.size() <= 4096, "Invalid media list");
            for (const auto &name : list)
                check(required.insert(name.get<string>()).second, "Duplicate media requirement");
        }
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
            const bool bundle = doc.at("format") == 2;
            check(!thin || bundle, "Expected a full VEP snapshot");
            if (thin) {
                const auto major = version / 1000000000000LL;
                const auto minor = version / 1000000 % 1000000;
                const auto patch = version % 1000000;
                const auto display = std::to_string(major) + "." + std::to_string(minor) + "." +
                                     std::to_string(patch);
                check(doc.at("version") == display, "Invalid release version");
                if (remote)
                    progress.version = display;
            }
            Files next = base;
            std::map<string, size_t> missing;
            size_t total = 0;
            for (auto &item : doc.at("files")) {
                string path = item.at("path"), hash = item.at("sha256");
                size_t size = item.at("size");
                if (!bundle) {
                    if (!base.packed(path))
                        base.localPath(path);
                    next.overrides.emplace(path, dir / hash);
                }
                if (!fs::is_symlink(dir / hash) && fs::is_regular_file(dir / hash) &&
                    fs::file_size(dir / hash) == size && fileDigest(dir / hash) == hash)
                    continue;
                check(remote && !fs::is_symlink(dir / hash), "Invalid cached object");
                if (missing.emplace(hash, size).second)
                    total += size;
                else
                    check(missing.at(hash) == size, "Conflicting asset sizes");
            }
            if (remote) {
                progress.total = total;
                const uint64_t reserve = settings.value("reserveBytes", uint64_t(MiB));
                const auto freeBytes = fs::space(dir).available;
                check(freeBytes >= reserve && freeBytes - reserve >= total, "Insufficient space");
                if (thin && total) {
                    progress.prompt = revision ? Prompt::update : Prompt::install;
                    SDL_Log("Awaiting %s approval", revision ? "update" : "install");
                    while (!progress.cancel && progress.prompt != Prompt::accept)
                        std::this_thread::sleep_for(std::chrono::milliseconds(16));
                    check(!progress.cancel, "Cancelled");
                }
                for (auto &[hash, size] : missing) {
                    publish(dir / hash, [&](std::ofstream &out, const fs::path &tmp) {
                        fetch(url + "/objects/" + hash, size, progress, ca, &out);
                        out.close();
                        check(out && fs::file_size(tmp) == size && fileDigest(tmp) == hash,
                              "Corrupt download");
                    });
                }
            }
            if (bundle) {
                auto patch = std::make_shared<MediaIndex>();
                indexMedia(storage, *patch, doc.at("files").at(0).at("sha256"), "");
                check(!thin || patch->size() == required.size(), "Incomplete game package");
                for (const auto &[name, entry] : *patch) {
                    check(replaceable(name) && name.find("..") == string::npos, "Invalid patch asset");
                    if (thin)
                        check(required.contains(name), "Unexpected media: " + name);
                    else if (!base.packed(name))
                        base.localPath(name);
                }
                next.patch = patch;
            }
            // A cached thin snapshot already passed decoding before its signed manifest
            // was committed. Its full SHA-256 and exact index were rechecked above.
            if (!thin || remote)
                validate(next);
            progress.installed = true;
            if (remote) {
                check(!progress.cancel, "Cancelled");
                publish(dir / std::to_string(index), [&](std::ofstream &out, const fs::path &) {
                    out.write(packet.data(), packet.size());
                    out.close();
                });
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
            // With the cache locked, partial transfers can only be from an interrupted run.
            for (auto &entry : fs::directory_iterator(dir)) {
                auto name = entry.path().filename().string();
                const bool partial = name.size() == 72 && name.ends_with(".partial") &&
                                     isHex(name.substr(0, 64));
                if ((partial || (isHex(name) && !retain.count(name))) &&
                    !entry.is_symlink() && entry.is_regular_file()) {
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
