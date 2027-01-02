#include "update.hpp"
#include "packages.hpp"
#include <curl/curl.h>
#include <openssl/evp.h>
#include <exception>
#include <future>
#include <mutex>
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
constexpr size_t MaxManifest = 1 << 20;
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

bool isHex(const string &s) {
    return s.size() == 64 && s.find_first_not_of("0123456789abcdef") == string::npos;
}


// What an update may bring: scripts, text, fonts and media. The address and the key of the
// update itself, and the address of the player's account, belong to the application only.
bool deliverable(const string &path) {
    static const std::set<string> own{"updates.json", "updates-ca.pem", "portal.json", "content.json", "stamp.txt"};
    static const std::set<string> kinds{".lua", ".veg", ".json", ".txt", ".ttf", ".otf", ".png",
                                        ".jpg", ".webp", ".ogg", ".svg"};
    const auto dot = path.rfind('.');
    return packagePath(path) && path.find("..") == string::npos && !own.contains(path) &&
           dot != string::npos && kinds.contains(path.substr(dot));
}

struct Manifest {
    int64_t revision = 0;
    string version;
    int engine = 1;
    struct Item {
        string path, hash;
        size_t size;
    };
    std::vector<Item> files;
};
Manifest verify(const string &packet, const string &key) {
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
          "Invalid content signature");
    auto doc = Json::parse(packet.begin() + 64, packet.end(), [](int depth, Json::parse_event_t, Json &) {
        check(depth < 8, "Manifest nesting");
        return true;
    });
    check(doc.is_object() && doc.at("format") == 3 && doc.at("game") == "failoria" &&
              doc.at("revision").is_number_unsigned() && doc.at("engine").is_number_unsigned() &&
              doc.at("files").is_array() && !doc.at("files").empty() && doc.at("files").size() <= 4096,
          "Incompatible manifest");
    Manifest m;
    m.revision = doc.at("revision");
    m.version = doc.at("version");
    m.engine = doc.at("engine");
    check(m.revision > 0 && m.version.size() <= 32, "Invalid content version");
    std::set<string> seen;
    uint64_t total = 0;
    for (auto &row : doc.at("files")) {
        check(row.is_array() && row.size() == 3 && row[1].is_number_unsigned(), "Invalid content entry");
        Manifest::Item item{row[0], row[2], row[1]};
        check(deliverable(item.path) && seen.insert(item.path).second && isHex(item.hash),
              "Invalid content entry " + item.path);
        check(item.size && item.size <= 32 * MiB && (total += item.size) <= 1024 * MiB, "Content size limit");
        m.files.push_back(std::move(item));
    }
    return m;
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
// One handle for the whole update: the next file goes through the same connection.
string fetch(CURL *h, const string &url, size_t limit, Progress &progress, const string &ca,
             std::ofstream *output = nullptr, bool patient = false) {
    check(!progress.cancel && url.starts_with("https://") && url.find('\0') == string::npos,
          "HTTPS required");
    check(h != nullptr, "Cannot initialize HTTPS");
    curl_easy_reset(h);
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
    option(CURLOPT_CONNECTTIMEOUT_MS, output || patient ? 15000L : 3000L);
    option(CURLOPT_TIMEOUT_MS, output ? 3600000L : patient ? 60000L : 5000L);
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
    curl_easy_getinfo(h, CURLINFO_RESPONSE_CODE, &status);
    if (output && (code != CURLE_OK || status != 200))
        progress.received -= transfer.written; // This file will be taken again from its beginning.
    check(code == CURLE_OK, curl_easy_strerror(code));
    check(status == 200, "Content server HTTP " + std::to_string(status));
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

// Hundreds of small files: several at a time, and a short break in the network is not the end.
void download(const fs::path &dir, const string &url, const std::map<string, size_t> &missing, Progress &progress,
              const string &ca) {
    const std::vector<std::pair<string, size_t>> queue(missing.begin(), missing.end());
    std::atomic_size_t next{0};
    std::atomic_bool broken{false};
    std::mutex guard;
    std::exception_ptr failure;
    auto work = [&] {
        try {
            std::unique_ptr<CURL, decltype(&curl_easy_cleanup)> net(curl_easy_init(), curl_easy_cleanup);
            for (size_t i; !broken && (i = next++) < queue.size();) {
                const auto &[hash, size] = queue[i];
                for (int attempt = 1;; ++attempt) {
                    try {
                        publish(dir / hash, [&](std::ofstream &out, const fs::path &tmp) {
                            fetch(net.get(), url + "/objects/" + hash, size, progress, ca, &out);
                            out.close();
                            if (!out || fs::file_size(tmp) != size || fileDigest(tmp) != hash) {
                                progress.received -= fs::file_size(tmp);
                                throw std::runtime_error("Corrupt download");
                            }
                        });
                        break;
                    } catch (const std::exception &e) {
                        if (attempt == 4 || progress.cancel || broken) throw;
                        SDL_Log("Once more: %s", e.what());
                        for (int wait = 0; wait < attempt * 20 && !progress.cancel && !broken; ++wait)
                            std::this_thread::sleep_for(std::chrono::milliseconds(50));
                    }
                }
            }
        } catch (...) {
            std::lock_guard lock(guard);
            if (!failure) failure = std::current_exception();
            broken = true;
        }
    };
    {
        std::vector<std::future<void>> hands; // Waits for everybody at the end of this block.
        for (size_t i = 0; i < std::min<size_t>(6, queue.size()); ++i) hands.push_back(std::async(std::launch::async, work));
    }
    if (failure) std::rethrow_exception(failure);
}

// A new version is on trial until it has worked for a while. Two bad starts send it away for good.
std::pair<int64_t, int> readMark(const fs::path &file) {
    std::ifstream in(file);
    std::pair<int64_t, int> v{0, 0};
    in >> v.first >> v.second;
    return in ? v : std::pair<int64_t, int>{0, 0};
}
void writeMark(const fs::path &file, int64_t revision, int count) {
    std::ofstream(file, std::ios::trunc) << revision << ' ' << count;
}
} // namespace

void Content::starts() const {
    if (!revision || store.empty()) return;
    const auto [known, count] = readMark(store / "trial");
    writeMark(store / "trial", revision, known == revision ? count + 1 : 1);
}
void Content::works() const {
    if (revision && !store.empty()) writeMark(store / "trial", revision, 0);
}
void Content::fails() const {
    if (revision && !store.empty()) writeMark(store / "rejected", revision, 1);
}

Content updateContent(const Files &base, const fs::path &cache, const Json &settings, Progress &progress,
                      const ValidateContent &validate) {
    Content current{base, 0, {}, {}};
    try {
        const string key = settings.at("publicKey"), url = settings.at("url");
        check(isHex(key), "Invalid content key");
        const bool thin = settings.value("required", false);
        string ca;
        if (fs::exists(base.root / "updates-ca.pem"))
            ca = base.read("updates-ca.pem", 256 * 1024);
        // What the application itself carries.
        int64_t own = 0;
        std::map<string, string> hashes, places; // path to hash, hash to path
        if (fs::exists(base.root / "content.json")) {
            const auto doc = base.json("content.json");
            own = doc.at("revision");
            for (auto &[path, hash] : doc.at("files").items()) {
                hashes.emplace(path, hash);
                places.emplace(hash, path);
            }
        }
        auto carried = [&](const Manifest::Item &item) {
            auto it = hashes.find(item.path);
            if (it == hashes.end()) {
                string hash;
                try {
                    hash = digest(base.read(item.path, 32 * MiB));
                } catch (const std::exception &) {
                } // The application has no such file.
                it = hashes.emplace(item.path, hash).first;
            }
            return it->second == item.hash;
        };
        const auto dir = cache / "content" / digest(key).substr(0, 16);
        fs::create_directories(dir);
        static const auto lease = acquire(dir / "update.lock");
        const Files storage(dir);
        if (const auto [suspect, strikes] = readMark(dir / "trial"); strikes >= 2)
            writeMark(dir / "rejected", suspect, 1);
        int64_t bad = readMark(dir / "rejected").first;
        // A thin client with a single version has nothing to go back to: it tries that version again.
        if (thin && !(fs::exists(dir / "0") && fs::exists(dir / "1"))) bad = 0;
        std::set<string> retain;
        int active = -1;
        int64_t revision = own;
        std::set<string> whole; // Hashed once per start: versions share most of their files.
        auto compose = [&](const Manifest &m, std::map<string, size_t> *missing) {
            Content next{base, m.revision, m.version, dir};
            for (const auto &item : m.files) {
                if (carried(item)) continue;
                const auto object = dir / item.hash;
                next.files.overrides.emplace(item.path, object);
                if (whole.contains(item.hash)) continue;
                if (!fs::is_symlink(object) && fs::is_regular_file(object) && fs::file_size(object) == item.size &&
                    fileDigest(object) == item.hash) {
                    whole.insert(item.hash);
                    continue;
                }
                check(missing && !fs::is_symlink(object), "Invalid cached object");
                if (auto it = places.find(item.hash); it != places.end()) {
                    // The application has these bytes under another name: nothing to download.
                    const auto bytes = base.read(it->second, 32 * MiB);
                    check(digest(bytes) == item.hash, "Application content differs from its list");
                    publish(object, [&](std::ofstream &out, const fs::path &) {
                        out.write(bytes.data(), bytes.size());
                        out.close();
                    });
                    continue;
                }
                missing->emplace(item.hash, item.size);
            }
            return next;
        };
        // Two signed versions. The working one is never overwritten before the new one is proven.
        for (int i = 0; i < 2; ++i) {
            const auto name = std::to_string(i);
            if (!fs::exists(dir / name)) continue;
            try {
                const auto m = verify(storage.read(name, MaxManifest), key);
                // An application newer than its updates brings everything itself.
                check(m.revision > own, "Older than the application");
                check(m.engine <= engineApi, "Needs a newer application");
                check(m.revision != bad, "Did not start");
                auto next = compose(m, nullptr);
                for (const auto &item : m.files) retain.insert(item.hash);
                if (m.revision <= revision) continue;
                current = std::move(next);
                revision = m.revision;
                active = i;
            } catch (const std::exception &e) {
                SDL_Log("Skipping version %d: %s", i, e.what());
                std::error_code ec;
                fs::remove(dir / name, ec);
            }
        }
        progress.installed = !thin || active >= 0;
        // What an interrupted download has already brought stays for its next attempt.
        if (fs::exists(dir / "pending")) {
            try {
                const auto m = verify(storage.read("pending", MaxManifest), key);
                check(m.revision > revision, "Not needed any more");
                for (const auto &item : m.files) retain.insert(item.hash);
            } catch (const std::exception &e) {
                SDL_Log("Forgetting a download: %s", e.what());
                std::error_code ec;
                fs::remove(dir / "pending", ec);
            }
        }
        try {
            // With the cache locked, partial transfers can only be from an interrupted run.
            for (auto &entry : fs::directory_iterator(dir)) {
                auto name = entry.path().filename().string();
                const bool partial = name.size() == 72 && name.ends_with(".partial") && isHex(name.substr(0, 64));
                if ((partial || (isHex(name) && !retain.contains(name))) && !entry.is_symlink() &&
                    entry.is_regular_file()) {
                    std::error_code ec;
                    fs::remove(entry.path(), ec);
                    if (ec) SDL_Log("Content cleanup: %s", ec.message().c_str());
                }
            }
            std::unique_ptr<CURL, decltype(&curl_easy_cleanup)> net(curl_easy_init(), curl_easy_cleanup);
            auto ask = [&](Prompt question) {
                progress.prompt = question;
                SDL_Log("Awaiting an answer");
                while (!progress.cancel && progress.prompt != Prompt::accept)
                    std::this_thread::sleep_for(std::chrono::milliseconds(16));
                check(!progress.cancel, "Cancelled");
            };
            const auto packet = fetch(net.get(), url + "/manifest.bin", MaxManifest, progress, ca, nullptr, !progress.installed);
            const auto m = verify(packet, key);
            if (m.revision > revision && (m.revision != bad || !progress.installed)) {
                progress.version = m.version;
                if (m.engine > engineApi) {
                    ask(Prompt::application);
                    throw std::runtime_error("Needs a newer application");
                }
                std::map<string, size_t> missing;
                auto next = compose(m, &missing);
                size_t total = 0;
                for (auto &[hash, size] : missing) total += size;
                progress.total = total;
                const uint64_t reserve = settings.value("reserveBytes", uint64_t(8 * MiB));
                const auto room = fs::space(dir).available;
                check(room >= reserve && room - reserve >= total, "Insufficient space");
                // A small update comes by itself; a large one may cost money on a mobile network.
                if (total > settings.value("silentBytes", uint64_t(5 * MiB)))
                    ask(progress.installed ? Prompt::update : Prompt::install);
                auto keep = [&](const char *name) {
                    publish(dir / name, [&](std::ofstream &out, const fs::path &) {
                        out.write(packet.data(), packet.size());
                        out.close();
                    });
                };
                keep("pending");
                download(dir, url, missing, progress, ca);
                for (const auto &[path, object] : next.files.overrides)
                    if (auto it = current.files.overrides.find(path);
                        it == current.files.overrides.end() || it->second != object)
                        progress.fresh.insert(path);
                validate(next.files);
                check(!progress.cancel, "Cancelled");
                keep(active == 0 ? "1" : "0");
                std::error_code ec;
                fs::remove(dir / "pending", ec);
                current = std::move(next);
                revision = m.revision;
                progress.installed = true;
            }
        } catch (const std::exception &e) {
            SDL_Log("Keeping installed content: %s", e.what());
        }
        SDL_Log("Content revision %lld", static_cast<long long>(revision));
    } catch (const std::exception &e) {
        SDL_Log("Content update unavailable: %s", e.what());
    }
    return current;
}
} // namespace valkyrie
