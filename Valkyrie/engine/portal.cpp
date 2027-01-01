#include "packages.hpp"
#include <set>
#include "inline_media.hpp"
#include <webp/decode.h>
#include "portal.hpp"
#include <curl/curl.h>
#include <openssl/rand.h>
#include <openssl/evp.h>
#include <ctime>

namespace valkyrie {
namespace {
string hex(const unsigned char *value) {
    char text[65];
    for (int i=0;i<32;++i) SDL_snprintf(text+2*i,3,"%02x",unsigned(value[i]));
    return text;
}
string deviceKey(const string &token) {
    unsigned char result[32];
    check(EVP_Digest(token.data(),token.size(),result,nullptr,EVP_sha256(),nullptr)==1,"Device key");
    return hex(result);
}
bool validKey(const string &s) {
    return s.size()==64 && s.find_first_not_of("0123456789abcdef")==string::npos;
}
size_t receiveBody(char *data,size_t size,size_t count,void *context) noexcept {
    auto &out=*static_cast<string*>(context);
    if (!size || count>(4*1024*1024-out.size())/size) return 0;
    try {out.append(data,count*size);} catch (...) {return 0;}
    return count*size;
}
Json parseReply(const string &data) {
    return Json::parse(data,[](int depth,Json::parse_event_t,Json &){
        check(depth<12,"Library nesting");
        return true;
    });
}
struct Transfer {
    std::ofstream file;
    size_t remaining;
    PortalProgress *progress = nullptr;

    static size_t write(char *data,size_t size,size_t count,void *ctx) noexcept {
        auto &t=*static_cast<Transfer *>(ctx);
        if (!size || count>t.remaining/size) return 0;
        auto n=size*count;
        if (!t.file.write(data,n)) return 0;
        t.remaining-=n;
        if (t.progress) t.progress->done.fetch_add(n, std::memory_order_relaxed);
        return n;
    }
};
Json post(string url,string token,string payload,string ca,Transfer *transfer=nullptr) {
    std::unique_ptr<CURL,decltype(&curl_easy_cleanup)> req(curl_easy_init(),curl_easy_cleanup);
    check(bool(req),"HTTPS");
    auto set=[&](CURLoption key,auto value){check(curl_easy_setopt(req.get(),key,value)==CURLE_OK,"HTTPS option");};
    curl_slist *raw=nullptr;
    for (const auto &line : {string("Content-Type: application/json"),string("Accept: application/json"),"Authorization: Bearer "+token}) {
        auto list=curl_slist_append(raw,line.c_str());
        if (!list) {curl_slist_free_all(raw);throw std::bad_alloc();}
        raw=list;
    }
    std::unique_ptr<curl_slist,decltype(&curl_slist_free_all)> headers(raw,curl_slist_free_all);
    string data;
    set(CURLOPT_URL,url.c_str());
    set(CURLOPT_HTTPHEADER,headers.get());
    set(CURLOPT_POSTFIELDS,payload.c_str());
    set(CURLOPT_NOSIGNAL,1L);
    set(CURLOPT_TIMEOUT_MS,transfer ? 300000L : 6500L);
    set(CURLOPT_CONNECTTIMEOUT_MS,3000L);
    set(CURLOPT_WRITEFUNCTION,transfer ? Transfer::write : receiveBody);
    set(CURLOPT_WRITEDATA,transfer ? static_cast<void *>(transfer) : static_cast<void *>(&data));
    curl_blob cert{ca.data(),ca.size(),CURL_BLOB_NOCOPY};
    if (!ca.empty()) set(CURLOPT_CAINFO_BLOB,&cert);
#ifdef __ANDROID__
    else {
        const char *capath = fs::is_directory("/apex/com.android.conscrypt/cacerts")
                                 ? "/apex/com.android.conscrypt/cacerts"
                                 : "/system/etc/security/cacerts";
        set(CURLOPT_CAPATH, capath);
    }
#endif
    long status=0;
    check(curl_easy_perform(req.get())==CURLE_OK &&
        curl_easy_getinfo(req.get(),CURLINFO_RESPONSE_CODE,&status)==CURLE_OK,"Network");
    if (status==401) return {{"expired",true}};
    check(status==200,"Portal unavailable");
    return transfer ? Json::object() : parseReply(data);
}
void validateLibrary(const Json &data) {
    const auto &mods=data.at("mods");
    check(validKey(data.at("revision")) && mods.is_array() && mods.size()<=32,"Library");
    for (const auto &m:mods) {
        const auto &nodes=m.at("story").at("nodes");
        auto target=[&](const Json &n){return n.is_number_unsigned() && n>=1 && n<=nodes.size();};
        check(m.at("id").is_string() && m.at("name").is_string() && m.at("version").is_string() &&
            m.at("blocked").is_boolean() && nodes.is_array() && nodes.size()<=2048 &&
            target(m.at("story").at("start")),"Mod");
        for (const char *optStr : {"min_game","max_game","game_version","min_engine","engine_version","reason"}) {
            if (m.contains(optStr) && !m.at(optStr).is_null())
                check(m.at(optStr).is_string() && m.at(optStr).get_ref<const string &>().size()<=128,"Mod compat");
        }
        for (const char *optArr : {"requires","conflicts"}) {
            if (!m.contains(optArr)) continue;
            const auto &arr=m.at(optArr);
            check(arr.is_array() && arr.size()<=32,"Mod deps");
            for (const auto &entry : arr) {
                if (entry.is_string()) {
                    check(!entry.get_ref<const string &>().empty() && entry.get_ref<const string &>().size()<=64,"Mod dep id");
                } else {
                    check(string(optArr)=="requires" && entry.is_object() && entry.at("id").is_string() &&
                          (!entry.contains("min_version") || entry.at("min_version").is_string()),"Mod dep spec");
                }
            }
        }
        const auto &story=m.at("story");
        if (story.contains("pack"))
            check(!story.at("media").empty(),"Empty pack");
        if (story.contains("media")) {
            const auto &media=story.at("media");
            check(media.is_object() && media.size()<=256 && story.dump().size()<=110*1024,"Media");
            for (const auto &[path,value]:media.items()) {
                const auto &text=value.get_ref<const string &>();
                if (story.contains("pack")) {
                    const auto &pack=story.at("pack");
                    PackSlice slice;
                    bool image=path.starts_with("images/") && text.starts_with("webp:@");
                    check((image || (path.starts_with("audio/") && text.starts_with("pcm:@"))) &&
                          slice.parse(std::string_view(text).substr(image ? 5 : 4)) &&
                          slice.hash==pack.at("hash").get<string>() && pack.at("size").is_number_unsigned() &&
                          slice.offset+slice.length<=pack.at("size").get<uint64_t>() && pack.at("size")<=(128u<<20) &&
                          (image || (slice.length<=64000 && slice.length%2==0)), "Pack reference");
                } else if (path.starts_with("images/") && text.starts_with("webp:")) {
                    check(!text.starts_with("webp:@"),"Missing pack");
                    auto raw=mediaBytes(std::string_view(text).substr(5));
                    int width, height;
                    check(WebPGetInfo(reinterpret_cast<const uint8_t *>(raw.data()),raw.size(),
                                      &width,&height) && width<=1280 && height<=720,"Mod background");
                } else {
                    check(path.starts_with("audio/") && text.starts_with("pcm:") && !text.starts_with("pcm:@"),"Mod effect");
                    auto raw=mediaBytes(std::string_view(text).substr(4));
                    check(!raw.empty() && raw.size()<=64000 && raw.size()%2==0,"PCM");
                }
            }
        }
        for (const auto &node:nodes) {
            for (const char *field:{"scene","effect"}) {
                if (!node.contains(field)) continue;
                const auto &key=node.at(field).get_ref<const string &>();
                if (key.find('/')!=string::npos)
                    check(story.at("media").contains(key) &&
                          key.starts_with(string(field)=="scene" ? "images/" : "audio/"),"Mod reference");
            }
            check(node.at("text").is_string(),"Dialogue");
            if (!node.contains("choices")) {
                check(node.at("next")==0 || target(node.at("next")),"Next");
                continue;
            }
            const auto &choices=node.at("choices");
            check(choices.is_array() && choices.size()>=1 && choices.size()<=3,"Choices");
            for (const auto &c:choices) check(c.at("text").is_string() && target(c.at("target")),"Choice");
        }
    }
}
bool verified(const fs::path &path,size_t size,const string &hash) {
    if (!fs::is_regular_file(path) || fs::file_size(path)!=size) return false;
    std::ifstream file(path,std::ios::binary);
    std::unique_ptr<EVP_MD_CTX,decltype(&EVP_MD_CTX_free)> ctx(EVP_MD_CTX_new(),EVP_MD_CTX_free);
    check(ctx && EVP_DigestInit_ex(ctx.get(),EVP_sha256(),nullptr)==1,"Pack SHA-256");
    char block[65536];
    while (file.read(block,sizeof block) || file.gcount())
        check(EVP_DigestUpdate(ctx.get(),block,file.gcount())==1,"Pack read");
    unsigned char digest[32];
    return file.eof() && EVP_DigestFinal_ex(ctx.get(),digest,nullptr)==1 && hex(digest)==hash;
}

Json requestLibrary(string base,string op,string token,string revision,string ca,fs::path home,
                    std::shared_ptr<PortalProgress> progress) {
    struct ResetProgress {
        std::shared_ptr<PortalProgress> p;
        ~ResetProgress() {
            if (p) {
                p->active.store(false, std::memory_order_relaxed);
                p->setItem("");
            }
        }
    } guard{progress};
    auto reply=post(base+op,token,Json{{"revision",revision}}.dump(),ca);
    if (op!="sync" || !reply.contains("mods")) return reply;
    validateLibrary(reply);
    auto dir=home/"mod-packs";
    struct Job { string id, hash, kind; size_t size; };
    std::vector<Job> pendingJobs;
    uint64_t totalBytes=0;
    for (const auto &mod:reply.at("mods")) {
        const auto &story=mod.at("story");
        if (story.contains("pack")) {
            string hash=story.at("pack").at("hash");
            size_t size=story.at("pack").at("size");
            if (!verified(dir/hash,size,hash)) {
                pendingJobs.push_back({mod.at("id").get<string>(),hash,"mod",size});
                totalBytes+=size;
            }
        }
    }
    if (reply.contains("dlc")) {
        auto &items=reply.at("dlc");
        check(items.is_array() && items.size()<=32,"DLC count");
        for (const auto &item:items) {
            string id=item.at("id");
            check(!id.empty() && id.size()<=48 &&
                  id.find_first_not_of("abcdefghijklmnopqrstuvwxyz0123456789_-")==string::npos &&
                  validKey(item.at("hash")) && item.at("size").is_number_unsigned() &&
                  item.at("size")>8 && item.at("size")<=(256u<<20),"DLC descriptor");
            string hash=item.at("hash");
            size_t size=item.at("size");
            if (!verified(dir/hash,size,hash)) {
                pendingJobs.push_back({id,hash,"dlc",size});
                totalBytes+=size;
            }
        }
    }
    if (progress && !pendingJobs.empty()) {
        progress->done.store(0, std::memory_order_relaxed);
        progress->total.store(totalBytes, std::memory_order_relaxed);
        progress->itemsDone.store(0, std::memory_order_relaxed);
        progress->itemsTotal.store(uint32_t(pendingJobs.size()), std::memory_order_relaxed);
        progress->active.store(true, std::memory_order_relaxed);
    }
    for (const auto &job : pendingJobs) {
        fs::create_directories(dir);
        auto path=dir/job.hash, tmp=dir/(job.hash+".part");
        if (progress) progress->setItem(job.id);
        try {
            Transfer t{std::ofstream(tmp,std::ios::binary),job.size,progress.get()};
            check(bool(t.file),"Pack storage");
            auto result=post(base+"pack",token,Json{{"slug",job.id},{"hash",job.hash},{"kind",job.kind}}.dump(),ca,&t);
            t.file.close();
            if (result.value("expired",false)) {
                fs::remove(tmp);
                return {{"expired",true}};
            }
            check(t.file && !t.remaining && verified(tmp,job.size,job.hash),"Damaged mod pack");
            check(SDL_RenamePath(tmp.string().c_str(),path.string().c_str()),"Pack rename");
            if (progress) progress->itemsDone.fetch_add(1, std::memory_order_relaxed);
        } catch (...) {
            std::error_code ignored;
            fs::remove(tmp,ignored);
            throw;
        }
    }
    return reply;
}

void prunePacks(const fs::path &home,const Json &view) {
    auto dir=home/"mod-packs";
    if (!fs::is_directory(dir)) return;
    std::set<string> active;
    if (view.contains("mods"))
        for (const auto &m:view.at("mods"))
            if (m.at("story").contains("pack"))
                active.insert(m.at("story").at("pack").at("hash").get<string>());
    if (view.contains("dlc"))
        for (const auto &item:view.at("dlc")) active.insert(item.at("hash").get<string>());
    for (const auto &item:fs::directory_iterator(dir)) {
        auto name=item.path().filename().string();
        if (validKey(name) && !active.contains(name)) fs::remove(item.path());
    }
}
void store(const fs::path &path,const string &bytes) {
    auto tmp=path;
    tmp+=".new";
    check(!fs::is_symlink(tmp),"Invalid cache");
    std::ofstream out(tmp,std::ios::binary);
    out.write(bytes.data(),bytes.size());
    out.close();
    check(bool(out),"Cache write");
#ifndef _WIN32
    fs::permissions(tmp,fs::perms::owner_read|fs::perms::owner_write);
#endif
    check(SDL_RenamePath(tmp.string().c_str(),path.string().c_str()),"Cache rename");
}
string utcNowIso() {
    std::time_t now = std::time(nullptr);
    std::tm utc{};
#ifdef _WIN32
    gmtime_s(&utc, &now);
#else
    gmtime_r(&now, &utc);
#endif
    char buf[32];
    SDL_snprintf(buf, sizeof(buf), "%04d-%02d-%02dT%02d:%02d:%02dZ",
                 utc.tm_year + 1900, utc.tm_mon + 1, utc.tm_mday,
                 utc.tm_hour, utc.tm_min, utc.tm_sec);
    return buf;
}
const char *devicePlatform() {
#ifdef __ANDROID__
    return "Android";
#elif defined(_WIN32)
    return "Windows";
#elif defined(__APPLE__)
    return "macOS";
#else
    return "Linux";
#endif
}
bool validSlotKey(const string &slotKey) {
    return !slotKey.empty() && slotKey.size() <= 24 &&
           slotKey.find_first_not_of("abcdefghijklmnopqrstuvwxyz0123456789_") == string::npos;
}
std::pair<long, Json> httpJson(const string &method, const string &url, const string &token,
                               const string &payload, const string &ca) {
    check(url.starts_with("https://") && url.find('\0') == string::npos, "HTTPS required");
    std::unique_ptr<CURL, decltype(&curl_easy_cleanup)> req(curl_easy_init(), curl_easy_cleanup);
    check(bool(req), "HTTPS");
    auto set = [&](CURLoption key, auto value) {
        check(curl_easy_setopt(req.get(), key, value) == CURLE_OK, "HTTPS option");
    };
    curl_slist *raw = nullptr;
    for (const auto &line : {string("Content-Type: application/json"),
                             string("Accept: application/json"),
                             "Authorization: Bearer " + token}) {
        auto list = curl_slist_append(raw, line.c_str());
        if (!list) {
            curl_slist_free_all(raw);
            throw std::bad_alloc();
        }
        raw = list;
    }
    std::unique_ptr<curl_slist, decltype(&curl_slist_free_all)> headers(raw, curl_slist_free_all);
    string data;
    set(CURLOPT_URL, url.c_str());
    set(CURLOPT_HTTPHEADER, headers.get());
    if (method != "GET") {
        set(CURLOPT_CUSTOMREQUEST, method.c_str());
        set(CURLOPT_POSTFIELDS, payload.c_str());
        set(CURLOPT_POSTFIELDSIZE, static_cast<long>(payload.size()));
    }
    set(CURLOPT_NOSIGNAL, 1L);
    set(CURLOPT_TIMEOUT_MS, 10000L);
    set(CURLOPT_CONNECTTIMEOUT_MS, 3000L);
    set(CURLOPT_WRITEFUNCTION, receiveBody);
    set(CURLOPT_WRITEDATA, static_cast<void *>(&data));
    curl_blob cert{const_cast<char *>(ca.data()), ca.size(), CURL_BLOB_NOCOPY};
    if (!ca.empty()) set(CURLOPT_CAINFO_BLOB, &cert);
#ifdef __ANDROID__
    else {
        const char *capath = fs::is_directory("/apex/com.android.conscrypt/cacerts")
                                 ? "/apex/com.android.conscrypt/cacerts"
                                 : "/system/etc/security/cacerts";
        set(CURLOPT_CAPATH, capath);
    }
#endif
    long status = 0;
    check(curl_easy_perform(req.get()) == CURLE_OK &&
              curl_easy_getinfo(req.get(), CURLINFO_RESPONSE_CODE, &status) == CURLE_OK,
          "Network");
    if (status == 401) return {401, {{"expired", true}}};
    Json body = data.empty() ? Json::object() : parseReply(data);
    return {status, std::move(body)};
}
Json readCloudRevisions(const fs::path &home) {
    auto revPath = home / "cloud-revisions.json";
    if (!fs::is_regular_file(revPath)) return Json::object();
    try {
        auto parsed = parseReply(Files(home).read("cloud-revisions.json", 262144));
        return parsed.is_object() ? parsed : Json::object();
    } catch (...) {
        return Json::object();
    }
}
}

Json cloudSyncRequest(const string &origin, const string &token, const string &ca,
                      const fs::path &home, int profile, const string &slotKey, int physSlot,
                      const string &chapter, int progressPct, const string &resolution) {
    check(profile >= 1 && profile <= 3 && physSlot >= 0 && physSlot <= 29 &&
              validSlotKey(slotKey) && progressPct >= 0 && progressPct <= 100,
          "Invalid cloud save slot");
    check(resolution.empty() || resolution == "keep_client" || resolution == "keep_server",
          "Invalid conflict resolution");
    const string fileName = "save-" + std::to_string(physSlot) + ".json";
    const auto savePath = home / fileName;
    check(fs::is_regular_file(savePath) && !fs::is_symlink(savePath), "No local save");
    const string payload = Files(home).read(fileName, 524288);
    // Validate JSON before uploading.
    auto parsedLocal = Json::parse(payload, [](int depth, Json::parse_event_t, Json &) {
        check(depth < 36, "Save nesting");
        return true;
    });
    check(parsedLocal.is_object(), "Invalid local save");
    auto revisions = readCloudRevisions(home);
    const string key = std::to_string(profile) + ":" + slotKey;
    int64_t baseRev = 0;
    if (revisions.contains(key) && revisions.at(key).is_object())
        baseRev = revisions.at(key).value("revision", int64_t(0));

    Json req = {
        {"format_version", 2},
        {"base_revision", baseRev},
        {"chapter", chapter.empty() ? string("Failoria") : chapter.substr(0, 120)},
        {"progress_pct", progressPct},
        {"client_saved_at", utcNowIso()},
        {"device_name", devicePlatform()},
        {"payload", payload},
    };
    if (!resolution.empty()) req["resolution"] = resolution;

    const string url = origin + "/api/failoria/device/saves/" + std::to_string(profile) + "/" + slotKey;
    auto [status, reply] = httpJson("PUT", url, token, req.dump(), ca);
    if (status == 401) return {{"status", "expired"}};
    if (status == 409) {
        return {
            {"status", "conflict"},
            {"profile", profile},
            {"slot", slotKey},
            {"physSlot", physSlot},
            {"chapter", chapter},
            {"progressPct", progressPct},
            {"server", reply.value("server", Json::object())},
            {"client", reply.value("client", Json::object())},
        };
    }
    check(status == 200 && reply.is_object() && reply.contains("save"), "Cloud sync failed");
    const string resultStatus = reply.value("status", string("updated"));
    const auto &saved = reply.at("save");
    if (resultStatus == "resolved_server" && saved.contains("payload") && saved.at("payload").is_string()) {
        const string serverPayload = saved.at("payload").get<string>();
        check(!serverPayload.empty() && serverPayload.size() <= 524288, "Invalid cloud payload size");
        auto parsedServer = Json::parse(serverPayload, [](int depth, Json::parse_event_t, Json &) {
            check(depth < 36, "Cloud save nesting");
            return true;
        });
        check(parsedServer.is_object(), "Invalid cloud save");
        // Preserve a local backup copy before applying the server copy atomically.
        store(home / ("save-" + std::to_string(physSlot) + ".backup.json"), payload);
        store(savePath, serverPayload);
    }
    const int64_t nextRev = saved.value("revision", baseRev);
    revisions[key] = {{"revision", nextRev}, {"sha256", saved.value("sha256", deviceKey(payload))}};
    store(home / "cloud-revisions.json", revisions.dump());
    return {
        {"status", resultStatus},
        {"profile", profile},
        {"slot", slotKey},
        {"physSlot", physSlot},
        {"revision", nextRev},
        {"backup_id", reply.value("backup_id", int64_t(0))},
    };
}

// Sign in or register, then give this device its own key. The password goes to the site once, over
// HTTPS, and is not kept: afterwards the game knows only the key, which the player can revoke.
Json enterRequest(string origin, Json form, string device, string ca) {
    const bool fresh = form.value("new", false);
    Json body = {{"login", form.at("login")}, {"password", form.at("password")}};
    if (fresh && !form.value("email", "").empty()) body["email"] = form.at("email");
    const string base = origin + "/api/failoria/";
    auto [status, reply] = httpJson("POST", base + (fresh ? "auth/register" : "auth/login"), "", body.dump(), ca);
    if (status != 200)
        return {{"note", status == 401   ? "wrong"
                         : status == 403 ? (reply.value("message", "") == "banned" ? "banned" : "closed")
                         : status == 409 ? "taken"
                         : status == 422 ? "bad"
                         : status == 429 ? "many"
                                         : "down"}};
    const string session = reply.at("token");
    auto [approved, ignored] = httpJson("POST", base + "approve", session, Json{{"key", deviceKey(device)}}.dump(), ca);
    check(approved == 200, "Device was not accepted");
    auto greeting = post(base + "device/hello", device, "{}", ca);
    check(greeting.contains("name"), "Device was not recognised");
    httpJson("POST", base + "auth/logout", session, "{}", ca); // Only the key of the device stays.
    greeting["device"] = device;
    return greeting;
}
string newDevice() {
    unsigned char bytes[32];
    check(RAND_bytes(bytes, 32) == 1, "Device random");
    return hex(bytes);
}

void PlayerPortal::rebuildDlc(Json &view) {
    auto index=std::make_shared<MediaIndex>();
    if (view.contains("dlc") && view.at("dlc").is_array() && !view.at("dlc").empty()) {
        Files cache(home/"mod-packs");
        for (const auto &item : view.at("dlc")) {
            const string id=item.at("id").get<string>();
            if (disabledDlc.contains(id)) continue;
            indexMedia(cache,*index,item.at("hash"),"dlc/"+id+"/");
        }
    }
    dlc=index;
    Json off=Json::array();
    for (const auto &id : disabledDlc) off.push_back(id);
    view["disabledDlc"]=std::move(off);
}

void PlayerPortal::start(const Files &files,Json &view) {
    if (!fs::exists(files.root/"portal.json")) return;
    try {
        auto url=files.json("portal.json").at("origin").get<string>();
        // portal.json comes only with the application. The second address is for tests on this machine.
        check(url=="https://failoria.sbs" || url.starts_with("https://127.0.0.1:"),"Unexpected account service");
        std::unique_ptr<char,decltype(&SDL_free)> path(SDL_GetPrefPath("GCDEV","failoria"),SDL_free);
        check(bool(path),"No local profile");
        home=utf8Path(path.get());
        if (fs::exists(files.root/"updates-ca.pem")) ca=files.read("updates-ca.pem",262144);
        if (fs::exists(home/"device.token")) {
            auto saved=Files(home).read("device.token",64);
            if (validKey(saved)) token=saved;
        }
        origin=url;
        view={{"phase",token.empty()?"guest":"checking"}};
        // The browser was open when the phone closed the game: go on waiting for it.
        if (token.empty() && fs::exists(home/"device.pending")) {
            std::ifstream in(home/"device.pending");
            string key;
            int64_t until=0;
            in>>key>>until;
            if (validKey(key) && until>std::time(nullptr) && until<std::time(nullptr)+3600) {
                pending=key;
                expiry=until;
                view={{"phase","browser"}};
            } else {
                in.close();
                fs::remove(home/"device.pending");
            }
        }
    } catch (const std::exception &e) { SDL_Log("Account configuration: %s",e.what()); }
}

void PlayerPortal::tick(Json &view,string &command,Json &entry,bool inMenu) {
    if (origin.empty()) return;
    const auto now=SDL_GetTicks();
    if (progress) {
        view["progress"]={
            {"active",progress->active.load(std::memory_order_relaxed)},
            {"done",progress->done.load(std::memory_order_relaxed)},
            {"total",progress->total.load(std::memory_order_relaxed)},
            {"itemsDone",progress->itemsDone.load(std::memory_order_relaxed)},
            {"itemsTotal",progress->itemsTotal.load(std::memory_order_relaxed)},
            {"item",progress->currentItem()},
        };
    }
    // Poll and dispatch cloud-save sync/conflict commands regardless of menu state
    // so in-game Save/Load overlays can also resolve conflicts seamlessly.
    if (cloudWorker.valid() && cloudWorker.wait_for(std::chrono::milliseconds(0))==std::future_status::ready) {
        try {
            auto res=cloudWorker.get();
            if (res.value("status","")=="conflict") cloudPending=res;
            else cloudPending=Json();
            view["cloud"]=std::move(res);
        } catch (const std::exception &e) {
            SDL_Log("Cloud save: %s",e.what());
            view["cloud"]={{"status","offline"},{"error",string(e.what())}};
        }
    }
    if (!cloudWorker.valid() && !token.empty()) {
        if (command.starts_with("cloud_sync:")) {
            string raw=std::exchange(command,{});
            // Format: cloud_sync:<profile>:<physSlot>:<slotKey>:<progressPct>:<chapter>
            std::vector<string> parts;
            size_t pos=11;
            for (int i=0;i<4;++i) {
                auto sep=raw.find(':',pos);
                if (sep==string::npos) break;
                parts.push_back(raw.substr(pos,sep-pos));
                pos=sep+1;
            }
            if (parts.size()==4 && pos<=raw.size()) {
                try {
                    int profile=std::stoi(parts[0]);
                    int physSlot=std::stoi(parts[1]);
                    string slotKey=parts[2];
                    int pct=std::clamp(std::stoi(parts[3]),0,100);
                    string chapter=raw.substr(pos);
                    view["cloud"]={{"status","syncing"},{"profile",profile},{"slot",slotKey},{"physSlot",physSlot}};
                    cloudWorker=std::async(std::launch::async,cloudSyncRequest,origin,token,ca,home,
                                           profile,slotKey,physSlot,chapter,pct,string{});
                } catch (const std::exception &e) {
                    view["cloud"]={{"status","error"},{"error",string(e.what())}};
                }
            }
        } else if ((command=="cloud_keep_client" || command=="cloud_keep_server") && cloudPending.is_object()) {
            string action=std::exchange(command,{});
            string resMode=(action=="cloud_keep_client") ? "keep_client" : "keep_server";
            int profile=cloudPending.value("profile",1);
            int physSlot=cloudPending.value("physSlot",0);
            string slotKey=cloudPending.value("slot",string("auto"));
            int pct=cloudPending.value("progressPct",0);
            string chapter=cloudPending.value("chapter",string("Failoria"));
            view["cloud"]={{"status","syncing"},{"profile",profile},{"slot",slotKey},{"physSlot",physSlot}};
            cloudWorker=std::async(std::launch::async,cloudSyncRequest,origin,token,ca,home,
                                   profile,slotKey,physSlot,chapter,pct,resMode);
        } else if (command=="cloud_dismiss") {
            command.clear();
            cloudPending=Json();
            view.erase("cloud");
        }
    }
    if (inMenu && !menu && view.value("phase","")=="ready") next=0;
    menu=inMenu;
    if (!menu) return;
    auto submit=[&](string op, const string &secret) {
        request=op;
        worker=std::async(std::launch::async,requestLibrary,origin+"/api/failoria/device/",op,secret,
            view.value("revision",""),ca,home,progress);
    };
    auto clear=[&] {
        dlc.reset();
        token.clear();
        pending.clear();
        cloudPending=Json();
        const auto ways=view.value("ways",Json());
        view={{"phase","guest"}};
        if (ways.is_object()) view["ways"]=ways;
        fs::remove(home/"device.pending");
        fs::remove(home/"device.token");
        fs::remove(home/"library.json");
        prunePacks(home,view);
    };
    if (command.starts_with("dlc_off:")) {
        string action=std::exchange(command,{});
        disabledDlc.clear();
        string list=action.substr(8);
        size_t pos=0;
        while (pos<list.size()) {
            auto comma=list.find(',',pos);
            auto part=list.substr(pos,comma==string::npos ? string::npos : comma-pos);
            if (!part.empty() && part.size()<=48) disabledDlc.insert(part);
            if (comma==string::npos) break;
            pos=comma+1;
        }
        if (view.contains("dlc")) rebuildDlc(view);
        else {
            Json off=Json::array();
            for (const auto &id : disabledDlc) off.push_back(id);
            view["disabledDlc"]=std::move(off);
        }
    }
    if (waysWorker.valid() && waysWorker.wait_for(std::chrono::milliseconds(0))==std::future_status::ready) {
        try {
            auto ways=waysWorker.get();
            if (ways.is_object() && !ways.empty()) view["ways"]=std::move(ways);
        } catch (const std::exception &e) { SDL_Log("Ways in: %s",e.what()); }
    }
    if (token.empty() && !view.contains("ways") && !waysWorker.valid() && now>=askWays) {
        askWays=now+20000;
        waysWorker=std::async(std::launch::async,[url=origin+"/api/failoria/auth/methods",key=ca] {
            auto [status,reply]=httpJson("GET",url,"","",key);
            return status==200 ? reply : Json::object();
        });
    }
    if (command.starts_with("page:")) SDL_OpenURL((origin+"/"+std::exchange(command,{}).substr(5)).c_str());
    auto keep=[&](const string &device) {
        fs::remove(home/"library.json");
        store(home/"device.token",device);
        fs::remove(home/"device.pending");
        token=device;
        pending.clear();
    };
    try {
        if (worker.valid()) {
            if (worker.wait_for(std::chrono::milliseconds(0))!=std::future_status::ready) return;
            auto reply=worker.get();
            next=now+4000;
            if (request=="logout") return;
            if (request=="enter") {
                if (reply.contains("note")) {
                    view["phase"]="guest";
                    view["note"]=reply.at("note");
                    return;
                }
                keep(reply.at("device"));
                request="hello";
            }
            if (reply.value("expired",false)) {
                if (pending.empty()) clear();
                else next=now+1800;
            } else if (request=="hello") {
                if (!pending.empty()) keep(pending);
                view={{"phase","welcome"},{"name",reply.at("name").get<string>()},{"first",reply.at("first").get<bool>()}};
                next=now+1800;
                return;
            } else {
                if (reply.contains("mods")) {
                    validateLibrary(reply);
                    auto grants=reply.value("dlc",Json::array());
                    reply.erase("dlc"); // An offline snapshot never grants access.
                    reply["owner"]=deviceKey(token);
                    store(home/"library.json",reply.dump());
                    view["dlc"]=std::move(grants);
                    view["mods"]=std::move(reply.at("mods"));
                    view["revision"]=reply.at("revision");
                    rebuildDlc(view);
                    prunePacks(home,view);
                } else check(reply.at("revision")==view.at("revision"),"Wrong revision");
                view["phase"]="ready";
            }
        }
        if (!token.empty()) entry=Json();
        auto action=std::exchange(command,{});
        if (action=="logout") {
            auto previous=token;
            clear();
            if (!previous.empty()) submit("logout",previous);
            return;
        }
        if (action=="catalog") SDL_OpenURL((origin+"/mods").c_str());
        if (entry.is_object() && token.empty()) {
            auto form=std::exchange(entry,Json());
            pending.clear();
            fs::remove(home/"device.pending");
            request="enter";
            worker=std::async(std::launch::async,enterRequest,origin,std::move(form),newDevice(),ca);
            return;
        }
        if (action=="login" && token.empty()) {
            // A second press opens the same page again, and the first one keeps working.
            if (pending.empty()) pending=newDevice();
            auto key=deviceKey(pending);
            expiry=std::time(nullptr)+900;
            store(home/"device.pending",pending+" "+std::to_string(expiry));
            view["phase"]="browser";
            view.erase("note");
            next=now+1500;
            // The site lets this device in without a question only from the network it was announced from.
            beginWorker=std::async(std::launch::async,[url=origin+"/api/failoria/auth/begin",body=Json{{"key",key}}.dump(),cert=ca] {
                try { httpJson("POST",url,"",body,cert); } catch (const std::exception &e) { SDL_Log("Device: %s",e.what()); }
            });
            if (!SDL_OpenURL((origin+"/account#device="+key).c_str())) {
                SDL_Log("Browser: %s",SDL_GetError());
                clear();
                view["note"]="browser";
                return;
            }
        }
        if (!pending.empty() && std::time(nullptr)>=expiry) {clear();view["note"]="late";return;}
        if (now<next) return;
        if (!pending.empty()) submit("hello",pending);
        else if (!token.empty()) {
            auto phase=view.value("phase","");
            if (phase=="checking" || !view.contains("name")) submit("hello",token);
            else {
                if (phase=="welcome") view["phase"]="loading";
                submit("sync",token);
            }
        }
    } catch (const std::exception &e) {
        SDL_Log("Portal: %s",e.what());
        next=now+12000;
        if (token.empty() && pending.empty()) {
            view["phase"]="guest";
            view["note"]="offline";
            next=now+1000;
            return;
        }
        if (!pending.empty()) {
            next=now+2500;
            if (std::time(nullptr)>=expiry) clear();
            return;
        }
        if (dlc) {
            dlc.reset();
            view.erase("dlc");
            view.erase("revision");
        }
        view["phase"]="offline";
        if (!token.empty() && !view.contains("mods") && fs::exists(home/"library.json")) {
            try {
                auto data=parseReply(Files(home).read("library.json"));
                validateLibrary(data);
                if (data.at("owner")==deviceKey(token)) view["mods"]=std::move(data.at("mods"));
            } catch(const std::exception &ex) {SDL_Log("Offline library: %s",ex.what());}
        }
    }
}
}
