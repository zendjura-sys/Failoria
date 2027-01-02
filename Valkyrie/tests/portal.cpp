#include "portal.hpp"
#include "inline_media.hpp"
#include "roots.hpp"
#include <ctime>
#include <iostream>
using namespace valkyrie;

// Resolve a request as if the TLS worker finished between two menu frames.
int main(int argc, char **argv) {
    check(argc==2,"expected temporary folder");
    PlayerPortal p;
    p.home=argv[1];
    fs::create_directories(p.home);
    // Certificates of a phone: any file names, plain words around, the first folder that has some.
    fs::create_directories(p.home/"roots");
    const string one="-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----",two="-----BEGIN CERTIFICATE-----\nBBBB\n-----END CERTIFICATE-----";
    std::ofstream(p.home/"roots"/"5ed36f99.0")<<one<<"\nCertificate:\n  Data: words";
    std::ofstream(p.home/"roots"/"old.1")<<"words\n"<<two;
    const auto roots=readRoots({p.home/"nowhere",p.home/"roots"});
    check(roots.size()==one.size()+two.size()+2 && roots.find(one)!=string::npos && roots.find(two)!=string::npos,"phone certificates");
    check(readRoots({p.home/"nowhere"}).empty(),"no certificates");
    PackSlice slice;
    const string hash(64,'a');
    check(!slice.parse("@../file:0:2") && !slice.parse("@"+hash+":0:524289") &&
          !slice.parse("@"+hash+":134217727:2") && !slice.parse("@"+hash+":0:2x"),"bad slice");
    check(slice.parse("@"+hash+":2:3"),"valid slice");
    fs::create_directories(p.home/"mod-packs");
    std::ofstream(p.home/"mod-packs"/hash,std::ios::binary)<<"abcdef";
    check(slice.read(p.home)=="cde","wrong media slice");
    p.origin="https://invalid.local";
    p.pending=string(64,'a');
    p.expiry=std::time(nullptr)+600;
    Json view={{"phase","browser"}}, form;
    string action;
    auto reply=[&](string op,Json result,bool menu=true) {
        std::promise<Json> promise;
        p.request=op;
        p.worker=promise.get_future();
        promise.set_value(result);
        p.tick(view,action,form,menu);
    };
    reply("hello",{{"first",true},{"name","Player"}});
    check(view.at("phase")=="welcome" && view.at("first")==true,"first login");
    check(Files(p.home).read("device.token")==p.token,"device");
    check(!fs::exists(p.home/"device.pending"),"finished link");
    form={{"login","x"},{"password","y"}};
    p.next=SDL_GetTicks()+60000;
    p.tick(view,action,form,true);
    check(form.is_null() && !p.worker.valid(),"a password was kept or sent after the sign-in");
    Json snapshot=Json::parse(R"({"mods":[{"id":"quest","name":"Story","version":"1","blocked":false,
        "story":{"start":1,"nodes":[{"text":"Start","choices":[{"text":"Done","target":2}]},{"text":"End","next":0}]}}]})");
    snapshot["revision"]=string(64,'b');
    auto &story=snapshot["mods"][0]["story"];
    story["media"]["audio/tap.ogg"]="pcm:AAA";
    story["nodes"][0]["effect"]="audio/tap.ogg";
    reply("sync",snapshot);
    check(view.at("phase")=="ready" && view.at("mods").size()==1,"download");
    check(!fs::exists(p.home/"mod-packs"/hash),"orphan pack");
    const auto saved=Files(p.home).read("library.json");
    story["media"]["audio/tap.ogg"]="pcm:broken!";
    reply("sync",snapshot);
    check(Files(p.home).read("library.json")==saved,"bad audio replaced library");
    story["media"]["audio/tap.ogg"]="pcm:AAA";
    story["nodes"][0]["scene"]="images/missing.png";
    reply("sync",snapshot);
    check(Files(p.home).read("library.json")==saved,"missing background replaced library");
    story["nodes"][0].erase("scene");
    snapshot["mods"][0]["story"]["nodes"][0]["choices"][0]["target"]=7;
    reply("sync",snapshot);
    check(Files(p.home).read("library.json")==saved,"invalid update changed cache");
    snapshot["mods"][0]["story"]["nodes"][0]["choices"][0]["target"]=2u;
    snapshot["mods"][0]["min_game"]="0.22";
    snapshot["mods"][0]["min_engine"]="1.0.0";
    snapshot["mods"][0]["requires"]=Json::array({"core_lib",Json{{"id","utils"},{"min_version","1.2"}}});
    snapshot["mods"][0]["conflicts"]=Json::array({"rival"});
    snapshot["mods"][0]["reason"]="Needs core_lib";
    reply("sync",snapshot);
    check(view.at("mods").size()==1 && view.at("mods")[0].at("min_game")=="0.22" &&
          view.at("mods")[0].at("requires").size()==2,"compat metadata");
    const auto savedCompat=Files(p.home).read("library.json");
    snapshot["mods"][0]["requires"]=123;
    reply("sync",snapshot);
    check(Files(p.home).read("library.json")==savedCompat,"bad requires replaced library");
    snapshot["mods"][0].erase("requires");
    // Mount a cached VEP1 DLC pack, disable it without deleting the cache, then re-enable from cache.
    const string dlcHash(64,'d');
    const string vepIndex=R"([["images/banner.png",4,0]])";
    Uint32 vepLen=SDL_Swap32LE(Uint32(vepIndex.size()));
    std::ofstream vepOut(p.home/"mod-packs"/dlcHash,std::ios::binary);
    vepOut.write("VEP1",4);
    vepOut.write(reinterpret_cast<const char *>(&vepLen),4);
    vepOut.write(vepIndex.data(),std::streamsize(vepIndex.size()));
    vepOut.write("PNG!",4);
    vepOut.close();
    const auto vepSize=fs::file_size(p.home/"mod-packs"/dlcHash);
    snapshot["revision"]=string(64,'e');
    snapshot["dlc"]=Json::array({Json{{"id","bonus"},{"hash",dlcHash},{"size",vepSize}}});
    reply("sync",snapshot);
    check(p.dlc && p.dlc->contains("dlc/bonus/images/banner.png"),"dlc mounted");
    check(fs::exists(p.home/"mod-packs"/dlcHash),"dlc pack cached");
    action="dlc_off:bonus";
    p.tick(view,action,form,true);
    check(action.empty() && p.dlc && !p.dlc->contains("dlc/bonus/images/banner.png"),"dlc disabled");
    check(view.at("disabledDlc").size()==1 && view.at("disabledDlc")[0]=="bonus","disabledDlc view");
    check(fs::exists(p.home/"mod-packs"/dlcHash),"dlc cache kept when disabled");
    action="dlc_off:";
    p.tick(view,action,form,true);
    check(p.dlc && p.dlc->contains("dlc/bonus/images/banner.png") && view.at("disabledDlc").empty(),"dlc re-enabled from cache");
    p.progress->done.store(512,std::memory_order_relaxed);
    p.progress->total.store(1024,std::memory_order_relaxed);
    p.progress->itemsDone.store(1,std::memory_order_relaxed);
    p.progress->itemsTotal.store(2,std::memory_order_relaxed);
    p.progress->setItem("bonus");
    p.progress->active.store(true,std::memory_order_relaxed);
    p.tick(view,action,form,true);
    check(view.at("progress").at("active")==true && view.at("progress").at("done")==512 &&
          view.at("progress").at("total")==1024 && view.at("progress").at("item")=="bonus","progress view");
    p.progress->active.store(false,std::memory_order_relaxed);
    // G50.8: cloud conflict delivered even during gameplay (inMenu=false) preserves both copies until resolved.
    {
        std::promise<Json> cp;
        p.cloudWorker=cp.get_future();
        cp.set_value({
            {"status","conflict"},
            {"profile",1},{"slot","auto"},{"physSlot",0},
            {"chapter","Chapter 1"},{"progressPct",35},
            {"server",{{"revision",2},{"chapter","Chapter 2"},{"progress_pct",60}}},
            {"client",{{"base_revision",1},{"chapter","Chapter 1"},{"progress_pct",35}}},
        });
        p.tick(view,action,form,false);
        check(view.contains("cloud") && view.at("cloud").at("status")=="conflict" &&
              p.cloudPending.is_object() && p.cloudPending.at("server").at("revision")==2,"cloud conflict in gameplay");
        action="cloud_dismiss";
        p.tick(view,action,form,false);
        check(action.empty() && !view.contains("cloud") && p.cloudPending.is_null(),"cloud dismiss");
        bool badRejected=false;
        try {
            cloudSyncRequest("https://invalid.local",p.token,"",p.home,9,"auto",0,"Ch1",10);
        } catch (const std::exception &) { badRejected=true; }
        check(badRejected,"cloudSyncRequest invalid profile rejected");
    }
    reply("sync",{{"revision",string(64,'c')},{"mods",Json::array()}},false);
    check(view.at("mods").size()==1,"gameplay changed");
    p.tick(view,action,form,true);
    check(view.at("mods").empty(),"library removal");
    reply("hello",{{"first",false},{"name","Player"}});
    check(view.at("first")==false,"return");
    reply("sync",{{"expired",true}});
    check(view.at("phase")=="guest" && !fs::exists(p.home/"library.json") &&
        !fs::exists(p.home/"device.token"),"revocation");
}
