#pragma once
#include <cmath>
#include "font.hpp"
namespace valkyrie {
// Preserve numeric array indices separately from named fields, including sparse tables.
inline Json encodeState(sol::object o, int depth = 0) {
    check(depth < 36, "Save nesting limit");
    switch (o.get_type()) {
    case sol::type::string:
        return o.as<string>();
    case sol::type::boolean:
        return o.as<bool>();
    case sol::type::number:
        if (o.is<lua_Integer>())
            return o.as<lua_Integer>();
        return o.as<double>();
    case sol::type::table: {
        Json result = Json::object();
        for (auto [key, value] : o.as<sol::table>()) {
            string k = key.is<string>() && key.get_type() == sol::type::string
                           ? "s" + key.as<string>()
                           : "n" + std::to_string(key.as<int>());
            result[k] = encodeState(value, depth + 1);
        }
        return result;
    }
    default:
        throw std::runtime_error("Non-data value in save");
    }
}
inline sol::object decodeState(sol::state &vm, const Json &v) {
    if (v.is_boolean())
        return sol::make_object(vm, v.get<bool>());
    if (v.is_number_integer())
        return sol::make_object(vm, v.get<lua_Integer>());
    if (v.is_number())
        return sol::make_object(vm, v.get<double>());
    if (v.is_string())
        return sol::make_object(vm, v.get<string>());
    check(v.is_object(), "Invalid save data");
    auto table = vm.create_table();
    for (auto &[k, x] : v.items()) {
        if (k.starts_with("s"))
            table[k.substr(1)] = decodeState(vm, x);
        else if (k.starts_with("n")) {
            int index = std::stoi(k.substr(1));
            check(k == "n" + std::to_string(index), "Invalid numeric save key");
            table[index] = decodeState(vm, x);
        } else
            throw std::runtime_error("Invalid save key");
    }
    return table;
}
inline sol::object libraryObject(sol::state &vm,const Json &value) {
    if (!value.is_structured()) return decodeState(vm,value);
    auto table=vm.create_table();
    if (value.is_array()) {
        int i=1;
        for (const auto &child:value) table[i++]=libraryObject(vm,child);
    } else {
        for (const auto &[key,child]:value.items()) table[key]=libraryObject(vm,child);
    }
    return table;
}
} // namespace valkyrie
#include "lua_stage.hpp"
namespace valkyrie {
// Counts the size of a text without drawing it, in the same way as Font::print.
struct Ruler {
    string bytes;
    stbtt_fontinfo info{};
    std::unordered_map<int, int> advances;
    explicit Ruler(string file) : bytes(std::move(file)) {
        check(stbtt_InitFont(&info, reinterpret_cast<const unsigned char *>(bytes.data()), 0), "Invalid font");
    }
    int width(const string &text, int size) {
        const float scale = stbtt_ScaleForPixelHeight(&info, float(size));
        int total = 0;
        for (const char *p = text.c_str(); *p;) {
            const int code = int(SDL_StepUTF8(&p, nullptr));
            auto it = advances.find(code);
            if (it == advances.end()) {
                int advance = 0;
                stbtt_GetCodepointHMetrics(&info, code, &advance, nullptr);
                it = advances.emplace(code, advance).first;
            }
            total += SDL_max(1, int(it->second * scale + .5f));
        }
        return total;
    }
    // The widest line and the number of lines.
    std::pair<int, int> lines(const string &text, int size, float limit) {
        const int space = width(" ", size);
        int x = 0, count = 1, widest = 0;
        for (size_t i = 0; i < text.size();) {
            const auto end = text.find_first_of(" \n", i);
            const int w = width(text.substr(i, end == string::npos ? end : end - i), size);
            if (x && x + space + w > limit) {
                ++count;
                x = 0;
            }
            x += (x ? space : 0) + w;
            widest = std::max(widest, x);
            if (end == string::npos) break;
            if (text[end] == '\n') ++count, x = 0;
            i = end + 1;
        }
        return {widest, count};
    }
};
inline void addMeasure(sol::table api, const Files &files, const Json &config) {
    auto rulers = std::make_shared<std::map<string, Ruler>>();
    for (const auto &[name, key] : {std::pair{"text", "font"}, {"title", "titleFont"}, {"bold", "boldFont"}, {"menuText", "menuFont"}})
        if (config.contains(key)) rulers->emplace(name, files.read(config.at(key), 8 << 20));
    // measure(text, size, width, face) → the widest line, the height, the number of lines.
    api.set_function("measure", [rulers](const string &text, int size, sol::optional<float> limit, sol::optional<string> face) {
        check(size >= 8 && size <= 96, "Bad font size");
        auto it = rulers->find(face.value_or("text"));
        if (it == rulers->end()) it = rulers->find("text");
        check(it != rulers->end(), "No font");
        const auto [w, n] = it->second.lines(text, size, limit.value_or(1e6f));
        return std::make_tuple(w, n * size * 1.14f, n);
    });
}
inline void addCanvas(sol::state &lua, sol::table api, World &w, Input &in, const string &app) {
    lua.open_libraries(sol::lib::base, sol::lib::string, sol::lib::table, sol::lib::utf8,
                       sol::lib::coroutine);
    for (auto key :
         {"load", "loadfile", "dofile", "collectgarbage", "pcall", "xpcall", "print", "warn"})
        lua[key] = sol::nil;
    lua["string"]["dump"] = sol::nil;
    api.set_function("draw", [&w](sol::table t) {
        check(w.layers.size() < 2048, "Layer limit");
        w.layers.push_back(readLayer(t, w));
    });
    // Optional: pictures of the next lines, decoded in advance.
    api.set_function("preload", [&w](sol::table list) {
        for (size_t i = 1; i <= std::min<size_t>(list.size(), 12) && !w.testing; ++i)
            w.preload.push_back(list.get<string>(i));
    });
    api.set_function("quality", [&w]() { return w.quality; });
    api.set_function("event", [&in]() {
        return std::make_tuple(in.touch, in.pressed, in.choice, in.x, in.y, in.text, in.key);
    });
    api.set_function("tracks", [&w](string music, string ambience) {
        w.music = music;
        w.ambience = ambience;
    });
    api.set_function("portal", [&w](string command) {
        if (!command.empty() && !w.testing) w.portalCommand=command;
        return std::make_tuple(w.online.value("phase",""),w.online.value("name",""),
            w.online.value("first",false),w.online.value("note",""),w.online.value("revision",""));
    });
    // Sign in or register inside the game: {new=false, login=, password=, email=}.
    api.set_function("enter", [&w](sol::table form) {
        if (w.testing) return;
        w.entry = {{"new", form.get_or("new", false)}, {"login", form.get_or<string>("login", "")},
                   {"password", form.get_or<string>("password", "")}, {"email", form.get_or<string>("email", "")}};
        w.online["phase"] = "signing";
        w.online.erase("note");
    });
    // The day and the hour for a list of saves, as people write them: 01.01.2027 14:30.
    api.set_function("date", [&w]() -> string {
        SDL_Time now;
        SDL_DateTime d;
        if (w.testing || !SDL_GetCurrentTime(&now) || !SDL_TimeToDateTime(now, &d, true)) return "";
        char line[32];
        SDL_snprintf(line, sizeof line, "%02d.%02d.%04d  %02d:%02d", d.day, d.month, d.year, d.hour, d.minute);
        return line;
    });
    // Which other ways in the site has now. Empty until the site has answered.
    api.set_function("ways", [&w, &lua]() -> sol::object {
        if (!w.online.contains("ways")) return lua.create_table();
        return libraryObject(lua, w.online.at("ways"));
    });
    // The keyboard of the phone covers the lower half of the screen.
    api.set_function("keyboard", [&w]() { return w.keyboard; });
    api.set_function("browse", [&w](const string &page) {
        check(page.size() < 64 && page.find_first_not_of("abcdefghijklmnopqrstuvwxyz/#-") == string::npos, "Page");
        if (!w.testing) w.portalCommand = "page:" + page;
    });
    api.set_function("intro", [&w]() { return w.intro; });
    api.set_function("hasDlc", [&w](const string &id) {
        if (w.online.contains("disabledDlc"))
            for (const auto &off : w.online.at("disabledDlc"))
                if (off == id) return false;
        if (w.online.contains("dlc"))
            for (const auto &item : w.online.at("dlc"))
                if (item.at("id") == id) return true;
        return false;
    });
    api.set_function("dlcList", [&w, &lua]() -> sol::object {
        if (!w.online.contains("dlc") || !w.online.at("dlc").is_array()) return lua.create_table();
        return libraryObject(lua, w.online.at("dlc"));
    });
    api.set_function("portalProgress", [&w]() {
        if (!w.online.contains("progress") || !w.online.at("progress").is_object())
            return std::make_tuple(false, uint64_t(0), uint64_t(0), uint32_t(0), uint32_t(0), string{});
        const auto &p = w.online.at("progress");
        return std::make_tuple(
            p.value("active", false),
            p.value("done", uint64_t(0)),
            p.value("total", uint64_t(0)),
            p.value("itemsDone", uint32_t(0)),
            p.value("itemsTotal", uint32_t(0)),
            p.value("item", string{}));
    });
    api.set_function("library", [&w,&lua]() -> sol::object {
        if (!w.online.contains("mods")) return lua.create_table();
        return libraryObject(lua,w.online.at("mods"));
    });
    api.set_function("cloud", [&w,&lua]() -> sol::object {
        if (!w.online.contains("cloud") || !w.online.at("cloud").is_object()) return lua.create_table();
        return libraryObject(lua,w.online.at("cloud"));
    });
    api.set_function("mode", [&w](string state, bool typing, sol::optional<string> kind) {
        w.status = state;
        w.typing = typing;
        w.typingKind = kind.value_or("text");
    });
    api.set_function("store", [&w, app](int slot, sol::object data) {
        check(slot >= 0 && slot <= 29, "Invalid slot");
        auto bytes = encodeState(data).dump();
        check(bytes.size() <= 4194304, "Save too large");
        if (w.testing) {
            w.slots[slot] = bytes;
            return true;
        }
        std::unique_ptr<char, decltype(&SDL_free)> p(SDL_GetPrefPath("GCDEV", app.c_str()),
                                                     SDL_free);
        if (!p)
            return false;
        const string filename = app == "failoria" && slot == 9 ? "settings.vec"
                                  : "save-" + std::to_string(slot) + ".json";
        auto target = string(p.get()) + filename,
             temp = target + ".new";
        return SDL_SaveFile(temp.c_str(), bytes.data(), bytes.size()) &&
               SDL_RenamePath(temp.c_str(), target.c_str());
    });
    api.set_function("restore", [&w, &lua, app](int slot) -> sol::object {
        check(slot >= 0 && slot <= 29, "Invalid slot");
        try {
            string bytes;
            if (w.testing) {
                if (!w.slots.count(slot))
                    return sol::make_object(lua, sol::nil);
                bytes = w.slots.at(slot);
            } else {
                std::unique_ptr<char, decltype(&SDL_free)> p(SDL_GetPrefPath("GCDEV", app.c_str()),
                                                             SDL_free);
                check(bool(p), "No storage");
                const Files folder(utf8Path(p.get()));
                const auto name = app == "failoria" && slot == 9 ? settingsFile(folder.root)
                                  : "save-" + std::to_string(slot) + ".json";
                if (!fs::exists(fs::symlink_status(folder.root / name)))
                    return sol::make_object(lua, sol::nil);
                check(!fs::is_symlink(folder.root / name), "Invalid save link");
                bytes = folder.read(name);
            }
            return decodeState(lua, Json::parse(bytes, [](int depth, Json::parse_event_t, Json &) {
                                   check(depth < 36, "Too deep");
                                   return true;
                               }));
        } catch (const std::exception &) {
            // nil is reserved for empty slots. A failed read must never look writable.
            return sol::make_object(lua, false);
        }
    });
}
} // namespace valkyrie
