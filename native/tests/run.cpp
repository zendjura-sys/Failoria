#ifdef NDEBUG
#undef NDEBUG
#endif
#include "story.hpp"
#include <cassert>
#include <fstream>
#include <iostream>
using namespace gc;
string file(string path) {
    std::ifstream f(path);
    return {std::istreambuf_iterator<char>(f), {}};
}
int main() {
    Story book(file("assets/game.json")), arena(file("assets/arena.json"));
    auto &track = arena.scenes.at("boss").at(0);
    assert(track.sample(-5).angle == -90 && track.sample(275).angle == -45 &&
           track.sample(600).angle == 0);
    for (auto failure : {"path", "scene", "opacity"}) {
        auto bad = arena.root;
        auto &obj = bad["scenes"]["boss"][0];
        if (string(failure) == "path")
            obj["asset"] = "../outside";
        if (string(failure) == "scene")
            bad["nodes"]["duel"]["scene"] = "missing";
        if (string(failure) == "opacity")
            obj["to"][3] = 1.3;
        try {
            Story invalid(bad.dump());
            return 3;
        } catch (const std::exception &) {
        }
    }
    for (int a : {0, 1})
        for (int b : {0, 1}) {
            Run r(book);
            int count = 0;
            while (!r.done()) {
                assert(++count < 100);
                auto saved = r.save();
                assert(Run::load(book, saved).save() == saved);
                if (r.node().contains("choices")) {
                    r.choose(r.at == "80" ? a : b);
                    continue;
                }
                if (r.action() == "name")
                    r.name = "Каеде";
                if (r.action() == "skills") {
                    assert(r.hand.size() == 12);
                    for (int i = 0; i < 7; ++i)
                        r.toggle(i);
                    assert(r.chosen.size() == 6);
                }
                r.next();
            }
            assert(r.at == "138" && !r.name.empty() && r.chosen.size() == 6);
            try {
                Run::load(arena, r.save());
                return 1;
            } catch (const std::exception &) {
            }
        }
    Run r(arena);
    r.choose(0);
    r.next();
    r.fight(false);
    r.fight(false);
    r.fight(true);
    while (!r.done())
        r.fight(false);
    assert(r.at == "won" && !r.potions);
    Run loss(arena);
    loss.choose(1);
    while (!loss.done())
        loss.fight(false);
    assert(loss.at == "lost");
    try {
        Story bad("{\"format\":1}");
        return 2;
    } catch (const std::exception &) {
    }
    std::cout << "4 routes, saves, loadout, incompatible saves, battle, inventory and invalid mod OK\n";
}
