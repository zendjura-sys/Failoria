#pragma once
#include "lua_vm.hpp"
namespace valkyrie {
struct NarrativeSystem {
    World &w;
    Json nodes;
    string at, line;
    std::map<string, bool> flags;
    bool waiting = false, done = false;
    NarrativeSystem(World &world, const Json &data) : w(world) {
        fields(data, {"start", "nodes"}, "story");
        nodes = data.at("nodes");
        at = data.at("start");
        check(nodes.is_object() && nodes.contains(at), "Missing start label " + at);
        for (auto &[id, n] : nodes.items()) {
            try {
                string op = n.at("op");
                auto label = [&](const Json &v) {
                    auto key = v.get<string>();
                    check(nodes.contains(key), "Missing label " + key);
                };
                if (op == "choice") {
                    fields(n, {"op", "options"}, id);
                    auto &options = n.at("options");
                    check(options.is_array() && !options.empty() && options.size() <= 3,
                          "Expected 1..3 choices");
                    for (auto &o : options) {
                        fields(o, {"text", "to"}, id);
                        check(o.at("text").is_string(), "Missing choice text");
                        label(o.at("to"));
                    }
                    continue;
                }
                if (op == "if") {
                    fields(n, {"op", "flag", "yes", "no"}, id);
                    check(n.at("flag").is_string(), "Invalid flag");
                    label(n.at("yes"));
                    label(n.at("no"));
                    continue;
                }
                if (op == "say") {
                    fields(n, {"op", "speaker", "text", "next"}, id);
                    check(n.at("speaker").is_string() && n.at("text").is_string() &&
                              !n.at("text").empty(),
                          "Invalid dialogue");
                    if (!n.contains("next"))
                        continue;
                } else if (op == "set") {
                    fields(n, {"op", "flag", "value", "next"}, id);
                    check(n.at("flag").is_string() && n.at("value").is_boolean(), "Invalid flag");
                } else if (op == "scene") {
                    fields(n, {"op", "name", "next"}, id);
                    check(w.backgrounds.count(n.at("name").get<string>()), "Missing scene");
                } else if (op == "lua") {
                    fields(n, {"op", "call", "next"}, id);
                    check(n.at("call").is_string(), "Expected callback");
                } else if (op == "show" || op == "hide") {
                    if (op == "show")
                        fields(n, {"op", "id", "x", "y", "emotion", "next", "frames"}, id);
                    else
                        fields(n, {"op", "id", "next"}, id);
                    check(w.registry.all_of<Sprite>(w.find(n.at("id"))), "Missing sprite");
                    check(!w.registry.all_of<Collider>(w.find(n.at("id"))),
                          "Body cannot be animated");
                    if (n.contains("frames"))
                        check(n.at("frames").is_number_unsigned() && n.at("frames") > 0 &&
                                  n.at("frames") <= 3600,
                              "Invalid animation duration");
                    if (n.contains("emotion"))
                        check(w.images.count(n.at("emotion").get<string>()),
                              "Missing emotion image");
                    for (auto key : {"x", "y"})
                        if (n.contains(key))
                            check(n.at(key).is_number(), "Expected coordinate");
                } else
                    throw std::runtime_error("Unknown op " + op);
                label(n.at("next"));
            } catch (const std::exception &e) {
                throw std::runtime_error("story /nodes/" + id + ": " + e.what());
            }
        }
    }
    void validate(LuaVM *vm) {
        for (auto &[id, n] : nodes.items())
            if (n.at("op") == "lua")
                check(vm && vm->has(n.at("call")), "Missing Lua callback at " + id);
    }
    void tick(Input input, LuaVM *vm) {
        if (done)
            return;
        if (waiting) {
            auto &n = nodes.at(at);
            if (n.at("op") == "choice") {
                if (input.choice < 1 || size_t(input.choice) > w.choices.size())
                    return;
                at = n.at("options")[input.choice - 1].at("to");
                w.choices.clear();
            } else {
                if (!input.pressed)
                    return;
                if (!n.contains("next")) {
                    done = true;
                    return;
                }
                at = n.at("next");
            }
            waiting = false;
        }
        for (int i = 0; i < 256; i++) {
            auto &n = nodes.at(at);
            string op = n.at("op");
            if (op == "say") {
                line = at;
                w.speaker = n.at("speaker");
                w.message = n.at("text");
                waiting = true;
                return;
            }
            if (op == "choice") {
                for (auto &o : n.at("options"))
                    w.choices.push_back(o.at("text"));
                waiting = true;
                return;
            }
            if (op == "set")
                flags[n.at("flag")] = n.at("value");
            else if (op == "if") {
                at = n.at(flags[n.at("flag")] ? "yes" : "no");
                continue;
            } else if (op == "scene")
                w.scene(n.at("name"));
            else if (op == "lua")
                vm->call(n.at("call"));
            else {
                auto e = w.find(n.at("id"));
                auto &s = w.registry.get<Sprite>(e);
                s.visible = op == "show";
                auto &t = w.registry.get<Transform>(e);
                w.registry.remove<Motion>(e);
                float x = n.value("x", t.x), y = n.value("y", t.y);
                if (n.contains("frames"))
                    w.registry.emplace<Motion>(e, t.x, t.y, x - t.x, y - t.y,
                                               n.at("frames").get<int>(), 0);
                else
                    t = {x, y};
                s.asset = n.value("emotion", s.asset);
            }
            at = n.at("next");
        }
        throw std::runtime_error("Narrative loop at " + at);
    }
};
} // namespace valkyrie
