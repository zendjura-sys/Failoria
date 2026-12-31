#include "packages.hpp"
#include <set>
#include "inline_media.hpp"
#include <webp/decode.h>
#include "portal.hpp"
#include <curl/curl.h>
#include <openssl/rand.h>
#include <openssl/evp.h>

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

    static size_t write(char *data,size_t size,size_t count,void *ctx) noexcept {
        auto &t=*static_cast<Transfer *>(ctx);
        if (!size || count>t.remaining/size) return 0;
        auto n=size*count;
        if (!t.file.write(data,n)) return 0;
        t.remaining-=n;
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

Json requestLibrary(string base,string op,string token,string revision,string ca,fs::path home) {
    auto reply=post(base+op,token,Json{{"revision",revision}}.dump(),ca);
    if (op!="sync" || !reply.contains("mods")) return reply;
    validateLibrary(reply);
    auto dir=home/"mod-packs";
    auto fetch=[&](const Json &id,const Json &pack,const string &kind) {
        string hash=pack.at("hash");
        size_t size=pack.at("size");
        fs::create_directories(dir);
        auto path=dir/hash, tmp=dir/(hash+".part");
        if (verified(path,size,hash)) return true;
        try {
            Transfer t{std::ofstream(tmp,std::ios::binary),size};
            check(bool(t.file),"Pack storage");
            auto result=post(base+"pack",token,Json{{"slug",id},{"hash",hash},{"kind",kind}}.dump(),ca,&t);
            t.file.close();
            if (result.value("expired",false)) {
                fs::remove(tmp);
                return false;
            }
            check(t.file && !t.remaining && verified(tmp,size,hash),"Damaged mod pack");
            check(SDL_RenamePath(tmp.string().c_str(),path.string().c_str()),"Pack rename");
        } catch (...) {
            std::error_code ignored;
            fs::remove(tmp,ignored);
            throw;
        }
        return true;
    };
    for (const auto &mod:reply.at("mods")) {
        const auto &story=mod.at("story");
        if (story.contains("pack") && !fetch(mod.at("id"),story.at("pack"),"mod"))
            return {{"expired",true}};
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
            if (!fetch(id,item,"dlc")) return {{"expired",true}};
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
}

void PlayerPortal::start(const Files &files,Json &view) {
    if (!fs::exists(files.root/"portal.json")) return;
    try {
        auto url=files.json("portal.json").at("origin").get<string>();
        check(url=="https://failoria.sbs","Unexpected account service");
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
    } catch (const std::exception &e) { SDL_Log("Account configuration: %s",e.what()); }
}

void PlayerPortal::tick(Json &view,string &command,bool inMenu) {
    if (origin.empty()) return;
    const auto now=SDL_GetTicks();
    if (inMenu && !menu && view.value("phase","")=="ready") next=0;
    menu=inMenu;
    if (!menu) return;
    auto submit=[&](string op, const string &secret) {
        request=op;
        worker=std::async(std::launch::async,requestLibrary,origin+"/api/failoria/device/",op,secret,
            view.value("revision",""),ca,home);
    };
    auto clear=[&] {
        dlc.reset();
        token.clear();
        pending.clear();
        view={{"phase","guest"}};
        fs::remove(home/"device.token");
        fs::remove(home/"library.json");
        prunePacks(home,view);
    };
    bool actionFailed=false;
    try {
        if (worker.valid()) {
            if (worker.wait_for(std::chrono::milliseconds(0))!=std::future_status::ready) return;
            auto reply=worker.get();
            next=now+4000;
            if (request=="logout") return;
            if (reply.value("expired",false)) {
                if (pending.empty()) clear();
                else next=now+1800;
            } else if (request=="hello") {
                if (!pending.empty()) {
                    fs::remove(home/"library.json");
                    store(home/"device.token",pending);
                    token=pending;
                    pending.clear();
                }
                view={{"phase","welcome"},{"name",reply.at("name").get<string>()},{"first",reply.at("first").get<bool>()}};
                next=now+1800;
                return;
            } else {
                if (reply.contains("mods")) {
                    validateLibrary(reply);
                    auto grants=reply.value("dlc",Json::array());
                    reply.erase("dlc"); // An offline snapshot never grants access.
                    auto index=std::make_shared<MediaIndex>();
                    if (!grants.empty()) {
                        Files cache(home/"mod-packs");
                        for (const auto &item:grants)
                            indexMedia(cache,*index,item.at("hash"),"dlc/"+item.at("id").get<string>()+"/");
                    }
                    reply["owner"]=deviceKey(token);
                    store(home/"library.json",reply.dump());
                    dlc=index;
                    view["dlc"]=std::move(grants);
                    view["mods"]=std::move(reply.at("mods"));
                    view["revision"]=reply.at("revision");
                    prunePacks(home,view);
                } else check(reply.at("revision")==view.at("revision"),"Wrong revision");
                view["phase"]="ready";
            }
        }
        auto action=std::exchange(command,{});
        if (action=="logout") {
            auto previous=token;
            clear();
            if (!previous.empty()) submit("logout",previous);
            return;
        }
        if (action=="catalog") SDL_OpenURL((origin+"/mods").c_str());
        if (action=="login" && token.empty()) {
            unsigned char bytes[32];
            check(RAND_bytes(bytes,32)==1,"Device random");
            pending=hex(bytes);
            auto key=deviceKey(pending);
            view={{"phase","pair"},{"code",key.substr(0,8)}};
            expiry=now+180000;
            next=now+1500;
            actionFailed=!SDL_OpenURL((origin+"/account#device="+key).c_str());
            check(!actionFailed,"Open browser");
        }
        if (!pending.empty() && now>=expiry) {clear();return;}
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
        if (!pending.empty()) {
            if (now>=expiry || actionFailed) clear();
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
