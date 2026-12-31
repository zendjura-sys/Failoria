#include "portal.hpp"
#include "inline_media.hpp"
#include <iostream>
using namespace valkyrie;

// Resolve a request as if the TLS worker finished between two menu frames.
int main(int argc, char **argv) {
    check(argc==2,"expected temporary folder");
    PlayerPortal p;
    p.home=argv[1];
    fs::create_directories(p.home);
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
    p.expiry=SDL_GetTicks()+60000;
    Json view={{"phase","pair"}};
    string action;
    auto reply=[&](string op,Json result,bool menu=true) {
        std::promise<Json> promise;
        p.request=op;
        p.worker=promise.get_future();
        promise.set_value(result);
        p.tick(view,action,menu);
    };
    reply("hello",{{"first",true},{"name","Player"}});
    check(view.at("phase")=="welcome" && view.at("first")==true,"first login");
    check(Files(p.home).read("device.token")==p.token,"device");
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
    reply("sync",{{"revision",string(64,'c')},{"mods",Json::array()}},false);
    check(view.at("mods").size()==1,"gameplay changed");
    p.tick(view,action,true);
    check(view.at("mods").empty(),"library removal");
    reply("hello",{{"first",false},{"name","Player"}});
    check(view.at("first")==false,"return");
    reply("sync",{{"expired",true}});
    check(view.at("phase")=="guest" && !fs::exists(p.home/"library.json") &&
        !fs::exists(p.home/"device.token"),"revocation");
}
