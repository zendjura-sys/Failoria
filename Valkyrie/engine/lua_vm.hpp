#pragma once
#define SOL_ALL_SAFETIES_ON 1
#include <sol/sol.hpp>
#include "world.hpp"
#include <cmath>
#include "lua_canvas.hpp"
namespace valkyrie {
class LuaVM {
    World &w;
    Input &input;
    bool ready = false;
    sol::state lua;
    string path;
    static void timeout(lua_State *L, lua_Debug *) {
        luaL_error(L, "Lua instruction budget exceeded");
    }
    void budget() {
        lua_sethook(lua.lua_state(), timeout, LUA_MASKCOUNT, w.app.empty() ? 100000 : 500000);
    }
    void writable() { check(ready, "Use a callback to change the world"); }
    static void verify(sol::protected_function_result &r, const string &file) {
        if (!r.valid()) {
            sol::error error = r;
            throw std::runtime_error(file + ": " + error.what());
        }
    }

  public:
    LuaVM(World &world, Input &keys, const Files &files, string file)
        : w(world), input(keys), path(file) {
        lua.open_libraries(sol::lib::math);
        auto api = lua.create_named_table("Valkyrie");
        lua["Asgard"] = api; // Existing Lua projects share the same API table.
        auto ecs = lua.create_table();
        api["ecs"] = ecs;
        ecs.set_function("exists", [this](string id) { return bool(w.ids.count(id)); });
        ecs.set_function(
            "create", [this](string id, float x, float y, float width, float height, string rgb) {
                writable();
                check(width > 0 && height > 0, "Invalid sprite size");
                color(rgb);
                auto e = w.create(id, x, y);
                w.registry.emplace<Sprite>(e, width, height, rgb, string{}, true);
            });
        ecs.set_function("get", [this](string id) {
            auto e = w.find(id);
            auto &t = w.registry.get<Transform>(e);
            auto s = w.registry.try_get<Sprite>(e);
            return lua.create_table_with("tag", w.registry.get<Tag>(e).id, "x", t.x, "y", t.y, "w",
                                         s ? s->w : 0.f, "h", s ? s->h : 0.f, "visible",
                                         s && s->visible);
        });
        ecs.set_function("move", [this](string id, float x, float y) {
            writable();
            check(std::isfinite(x) && std::isfinite(y), "Invalid coordinates");
            auto e = w.find(id);
            check(!w.registry.all_of<Collider>(e), "Use velocity for body");
            w.registry.get<Transform>(e) = {x, y};
        });
        api.set_function("sound", [this](string key) {
            writable();
            w.audio.play(key);
        });
        ecs.set_function("velocity", [this](string id, float x, float y) {
            writable();
            auto c = w.registry.try_get<Collider>(w.find(id));
            check(c && c->dynamic && std::abs(x) < 10000 && std::abs(y) < 10000,
                  "Invalid velocity or body " + id);
            b2Body_SetLinearVelocity(c->body, {x / Physics::units, y / Physics::units});
        });
        ecs.set_function("visible", [this](string id, bool visible) {
            writable();
            auto s = w.registry.try_get<Sprite>(w.find(id));
            check(s, "No sprite " + id);
            s->visible = visible;
        });
        auto controls = lua.create_table();
        api["input"] = controls;
        controls.set_function("pressed", [this]() { return input.pressed; });
        controls.set_function("left", [this]() { return input.left; });
        controls.set_function("right", [this]() { return input.right; });
        controls.set_function("pointer", [this]() { return std::make_tuple(input.x, input.y); });
        api.set_function("scene", [this](string name) {
            writable();
            w.scene(name);
        });
        api.set_function("score", [this](int score) {
            writable();
            w.score = score;
        });
        api.set_function("log", [](string line) { std::cerr << line << '\n'; });
        if (!w.app.empty())
            addCanvas(lua, api, w, input, w.app);
        auto code = files.read(path, w.app.empty() ? 262144 : 4194304);
        budget();
        auto r = lua.safe_script(code, sol::script_pass_on_error, path, sol::load_mode::text);
        verify(r, path);
        ready = true;
    }
    bool has(const string &name) { return lua[name].get_type() == sol::type::function; }
    void call(const string &name) {
        check(has(name), path + ": missing function " + name);
        sol::protected_function fn = lua[name];
        budget();
        auto r = fn(1.0 / 60);
        verify(r, path);
    }
};
} // namespace valkyrie
