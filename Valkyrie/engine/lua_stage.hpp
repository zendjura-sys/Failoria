#pragma once
// The script side of the stage: camera, light, particles, tile maps, physics, transitions, voice.
// Cells of maps count from 1, as everything in Lua does. Angles are degrees, time is steps (60 a second).
namespace valkyrie {
inline float number(const sol::table &t, const char *key, float otherwise, float low = -1e6f, float high = 1e6f) {
    const float v = t.get_or(key, otherwise);
    check(v >= low && v <= high, string("Invalid number ") + key);
    return v;
}
inline std::array<float, 4> shade(unsigned c) {
    return {(c >> 24) / 255.f, ((c >> 16) & 255) / 255.f, ((c >> 8) & 255) / 255.f, (c & 255) / 255.f};
}
inline Span span(const sol::table &t, const char *key, Span otherwise) {
    sol::object v = t[key];
    if (v.is<float>()) return {v.as<float>(), v.as<float>()};
    if (v.is<sol::table>()) {
        auto p = v.as<sol::table>();
        const Span s{p.get<float>(1), p.get<float>(2)};
        check(std::isfinite(s.a) && std::isfinite(s.b), string("Invalid range ") + key);
        return s;
    }
    return otherwise;
}
inline std::shared_ptr<const Mesh> readMesh(const sol::table &t, const Layer &l, const Lens *lens, float z) {
    auto mesh = std::make_shared<Mesh>();
    sol::table points = t["points"], order = t["triangles"];
    check(points.valid() && order.valid() && points.size() <= 4096 && order.size() <= 12288 && order.size() % 3 == 0,
          "Invalid mesh");
    for (size_t i = 1; i <= points.size(); ++i) {
        sol::table p = points[i];
        SDL_FPoint at{l.box.x + p.get<float>(1), l.box.y + p.get<float>(2)};
        check(std::isfinite(at.x) && std::isfinite(at.y), "Invalid mesh point");
        if (lens) at = lens->project(at.x, at.y, z);
        const auto c = shade(p.get_or(5, 0xffffffffu));
        mesh->points.push_back({at,
                                {c[0] * l.color.r / 255, c[1] * l.color.g / 255, c[2] * l.color.b / 255, c[3] * l.color.a / 255},
                                {p.get_or(3, 0.f), p.get_or(4, 0.f)}});
    }
    for (size_t i = 1; i <= order.size(); ++i) {
        const int n = order.get<int>(i);
        check(n >= 1 && n <= int(points.size()), "Invalid mesh triangle");
        mesh->order.push_back(n - 1);
    }
    return mesh;
}
// One thing to draw. With a depth z it stands in the world before the camera, without it is the interface.
inline Layer readLayer(const sol::table &t, World &w) {
    Layer l{t.get<string>(1), t.get_or(2, string{}), {}, {}, 24, t.get_or("flipX", false), t.get_or("angle", 0.f)};
    const bool stage = l.type == "particles" || l.type == "tilemap" || l.type == "lights" || l.type == "mesh";
    const unsigned c = stage ? t.get_or(7, 0xffffffffu) : t.get<unsigned>(7);
    l.color = {Uint8(c >> 24), Uint8(c >> 16), Uint8(c >> 8), Uint8(c)};
    if (stage)
        l.box = {t.get_or(3, 0.f), t.get_or(4, 0.f), t.get_or(5, 0.f), t.get_or(6, 0.f)};
    else {
        l.box = {t.get<float>(3), t.get<float>(4), t.get<float>(5), t.get<float>(6)};
        l.size = t.get<int>(8);
        check(l.size >= (l.type == "round" ? 1 : 8) && l.size <= 96, "Bad font size");
    }
    check(std::isfinite(l.angle), "Invalid layer angle");
    l.reveal = t.get_or("reveal", -1);
    auto tone = [&](const char *key, SDL_Color usual) {
        sol::object o = t[key];
        if (!o.is<unsigned>()) return usual;
        const unsigned v = o.as<unsigned>();
        return SDL_Color{Uint8(v >> 24), Uint8(v >> 16), Uint8(v >> 8), Uint8(v)};
    };
    l.to = tone("to", l.color);
    l.edge = tone("edge", {});
    l.shadow = t.get_or("shadow", 0.f);
    l.fade = t.get_or("fade", 1.f);
    l.radius = t.get_or("radius", 0.f);
    check(l.shadow >= 0 && l.shadow <= 200 && l.fade >= 0 && l.fade <= 1 && l.radius >= 0 && l.radius <= 1000, "Invalid plate");
    if (sol::object src = t["src"]; src.is<sol::table>()) {
        auto s = src.as<sol::table>();
        l.source = {s.get<float>(1), s.get<float>(2), s.get<float>(3), s.get<float>(4)};
    }
    if (const auto blend = t.get_or("blend", string{}); !blend.empty()) {
        check(blend == "add" || blend == "multiply", "Unknown blend " + blend);
        l.blend = blend == "add" ? Layer::add : Layer::multiply;
    }
    const auto &lens = w.stage.lens;
    sol::object depth = t["z"];
    const bool world = depth.is<float>();
    const float z = world ? depth.as<float>() : 0, s = world ? lens.scale(z) : 1;
    check(std::isfinite(z) && std::abs(z) < 1e5f, "Invalid depth");
    // The world is sorted by depth and stays under the interface.
    l.order = t.get_or("order", world ? -1000000 - int(z * 4) : l.type == "lights" ? -1 : 0);
    if (l.type == "mesh") {
        l.mesh = readMesh(t, l, world ? &lens : nullptr, z);
        l.box = {};
    } else if (l.type == "particles" || l.type == "tilemap") {
        l.ref = std::exchange(l.data, {});
        const float own = l.box.w > 0 ? l.box.w : 1;
        if (world) {
            const auto p = lens.project(l.box.x, l.box.y, z);
            l.box.x = p.x;
            l.box.y = p.y;
        }
        l.box.w = own * s;
        if (l.type == "particles") {
            auto it = w.stage.emitters.find(l.ref);
            check(it != w.stage.emitters.end(), "Missing emitter " + l.ref);
            l.data = it->second.image;
            l.phase = it->second.grains.empty() ? 0.f : float(w.stage.ticks);
        } else {
            auto it = w.stage.maps.find(l.ref);
            check(it != w.stage.maps.end(), "Missing tile map " + l.ref);
            l.data = it->second.image;
            l.phase = float(it->second.changes);
        }
    } else if (world && l.type == "actor") {
        auto p = lens.project(l.box.x, l.box.y, z);
        l.box.w *= s;
        l.box.h *= s;
        if (lens.angle != 0) { // The picture turns around its middle, the hero around the feet.
            const float a = -lens.angle * SDL_PI_F / 180;
            p.x += std::sin(a) * l.box.h / 2;
            p.y += (1 - std::cos(a)) * l.box.h / 2;
            l.angle -= lens.angle;
        }
        l.box.x = p.x;
        l.box.y = p.y;
    } else if (world && l.type != "lights") {
        const auto p = lens.project(l.box.x + l.box.w / 2, l.box.y + l.box.h / 2, z);
        l.box = {p.x - l.box.w * s / 2, p.y - l.box.h * s / 2, l.box.w * s, l.box.h * s};
        l.size = std::clamp(int(l.size * s + .5f), 8, 96);
        l.angle -= lens.angle;
    }
    if (l.type.starts_with("rich") && (l.data.find("{wave") != string::npos || l.data.find("{shake") != string::npos))
        l.phase = float(w.stage.ticks);
    return l;
}

inline void addStage(sol::state &lua, sol::table api, World &w, Input &in, const Files &files) {
    auto &stage = w.stage;
    api.set_function("camera", [&stage](sol::optional<float> x, sol::optional<float> y, sol::optional<float> zoom,
                                        sol::optional<float> angle, sol::optional<float> focus) {
        auto &l = stage.lens;
        const Lens next{x.value_or(l.x), y.value_or(l.y), zoom.value_or(l.zoom), angle.value_or(l.angle), focus.value_or(l.focus)};
        check(std::isfinite(next.x) && std::isfinite(next.y) && std::isfinite(next.angle) && next.zoom > .01f &&
                  next.zoom < 100 && next.focus >= 1 && next.focus < 1e5f, "Invalid camera");
        l = next;
        return std::make_tuple(l.x, l.y, l.zoom, l.angle);
    });
    api.set_function("project", [&stage](float x, float y, sol::optional<float> z) {
        const auto p = stage.lens.project(x, y, z.value_or(0));
        return std::make_tuple(p.x, p.y, stage.lens.scale(z.value_or(0)));
    });
    api.set_function("unproject", [&stage](float x, float y, sol::optional<float> z) {
        const auto p = stage.lens.unproject(x, y, z.value_or(0));
        return std::make_tuple(p.x, p.y);
    });
    // Light is set anew every step, as drawing is.
    api.set_function("ambient", [&stage](unsigned color) {
        const auto c = shade(color);
        stage.ambient = {c[0], c[1], c[2]};
    });
    api.set_function("light", [&stage](sol::table t) {
        check(stage.lights.size() < 64, "Too many lights");
        const auto c = shade(t.get_or("color", 0xffffffffu));
        const float power = number(t, "power", 1, 0, 8);
        float x = number(t, "x", 0), y = number(t, "y", 0), radius = number(t, "radius", 200, 1, 10000);
        if (sol::object z = t["z"]; z.is<float>()) {
            const auto p = stage.lens.project(x, y, z.as<float>());
            radius *= stage.lens.scale(z.as<float>());
            x = p.x;
            y = p.y;
        }
        stage.lights.push_back({x, y, radius, c[0] * power, c[1] * power, c[2] * power});
    });
    api.set_function("emitter", [&w, &stage](const string &name, sol::optional<sol::table> given) {
        if (!given) {
            stage.emitters.erase(name);
            return;
        }
        auto &t = *given;
        check(!name.empty() && (stage.emitters.contains(name) || stage.emitters.size() < 64), "Too many emitters");
        auto &e = stage.emitters[name];
        e.image = t.get_or("image", e.image);
        e.x = number(t, "x", e.x);
        e.y = number(t, "y", e.y);
        e.w = number(t, "w", e.w);
        e.h = number(t, "h", e.h);
        e.life = span(t, "life", e.life);
        e.speed = span(t, "speed", e.speed);
        e.angle = span(t, "angle", e.angle);
        e.size = span(t, "size", e.size);
        e.spin = span(t, "spin", e.spin);
        e.gravity = number(t, "gravity", e.gravity);
        e.wind = number(t, "wind", e.wind);
        e.drag = number(t, "drag", e.drag, 0, 1);
        e.shrink = number(t, "shrink", e.shrink, 0, 1);
        e.sway = number(t, "sway", e.sway);
        e.limit = int(number(t, "limit", float(e.limit), 1, 4000));
        // A weak phone gets fewer sparks, not fewer frames.
        static constexpr float share[] = {.5f, .75f, 1};
        if (sol::object rate = t["rate"]; rate.valid()) e.rate = number(t, "rate", 0, 0, 200) * share[w.quality];
        if (sol::object c = t["from"]; c.valid()) e.from = shade(c.as<unsigned>());
        if (sol::object c = t["to"]; c.valid()) e.to = shade(c.as<unsigned>());
        e.additive = t.get_or("add", e.additive);
        if (sol::object seed = t["seed"]; seed.valid()) e.dice.state = seed.as<Uint32>() | 1;
        // Snow that has been falling for a while: the scene does not start empty.
        for (int i = int(number(t, "warm", 0, 0, 1200)); i > 0; --i) e.step();
    });
    api.set_function("burst", [&stage](const string &name, int count) {
        auto it = stage.emitters.find(name);
        check(it != stage.emitters.end() && count >= 0, "Missing emitter " + name);
        it->second.burst(count);
    });
    auto map = [&stage](const string &name) -> TileMap & {
        auto it = stage.maps.find(name);
        check(it != stage.maps.end(), "Missing tile map " + name);
        return it->second;
    };
    api.set_function("tilemap", [&stage](const string &name, sol::optional<sol::table> given) {
        if (!given) {
            stage.maps.erase(name);
            return;
        }
        auto &t = *given;
        check(!name.empty() && (stage.maps.contains(name) || stage.maps.size() < 32), "Too many tile maps");
        TileMap m;
        const auto shape = t.get_or("shape", string("square"));
        check(shape == "square" || shape == "isometric" || shape == "hexagon", "Unknown map shape " + shape);
        m.shape = shape == "square" ? TileMap::square : shape == "isometric" ? TileMap::isometric : TileMap::hexagon;
        m.image = t.get<string>("image");
        m.columns = int(number(t, "columns", 0, 1, 1024));
        m.rows = int(number(t, "rows", 0, 1, 1024));
        m.tileW = int(number(t, "tileW", 0, 1, 1024));
        m.tileH = int(number(t, "tileH", float(m.tileW), 1, 1024));
        m.perRow = int(number(t, "perRow", 1, 1, 1024));
        m.margin = int(number(t, "margin", 0, 0, 64));
        m.spacing = int(number(t, "spacing", 0, 0, 64));
        m.cellW = number(t, "cellW", float(m.tileW), 1, 2048);
        m.cellH = number(t, "cellH", float(m.tileH), 1, 2048);
        m.cells.assign(size_t(m.columns) * m.rows, 0);
        if (sol::object cells = t["cells"]; cells.is<sol::table>()) {
            auto list = cells.as<sol::table>();
            check(list.size() == m.cells.size(), "Map " + name + ": wrong number of cells");
            for (size_t i = 0; i < m.cells.size(); ++i) m.cells[i] = std::max(0, list.get<int>(i + 1));
        }
        m.changes = int(stage.ticks & 0xfffff) + 1;
        stage.maps[name] = std::move(m);
    });
    api.set_function("tile", [map](const string &name, int c, int r, sol::optional<int> value) {
        auto &m = map(name);
        if (value) {
            check(c >= 1 && r >= 1 && c <= m.columns && r <= m.rows && *value >= 0, "Cell outside the map");
            m.cells[size_t(r - 1) * m.columns + c - 1] = *value;
            m.changes = (m.changes + 1) & 0xffffff;
        }
        return m.at(c - 1, r - 1);
    });
    api.set_function("cell", [map](const string &name, int c, int r) {
        auto &m = map(name);
        const auto p = m.place(c - 1, r - 1);
        return std::make_tuple(p.x + m.cellW / 2, p.y + m.cellH / 2);
    });
    api.set_function("pick", [map](const string &name, float x, float y) {
        auto &m = map(name);
        const auto p = m.pick(x, y);
        const bool inside = p.x >= 0 && p.y >= 0 && p.x < m.columns && p.y < m.rows;
        return std::make_tuple(inside ? p.x + 1 : 0, inside ? p.y + 1 : 0);
    });
    api.set_function("path", [map, &lua](const string &name, int c1, int r1, int c2, int r2, sol::optional<sol::table> walls,
                                         sol::optional<bool> diagonal) {
        auto &m = map(name);
        std::vector<bool> wall;
        if (walls)
            for (auto [key, value] : *walls)
                if (value.is<bool>() && value.as<bool>()) {
                    const int tile = key.as<int>();
                    check(tile >= 0 && tile < 65536, "Invalid wall");
                    if (size_t(tile) >= wall.size()) wall.resize(size_t(tile) + 1);
                    wall[size_t(tile)] = true;
                }
        const auto found = m.walk({c1 - 1, r1 - 1}, {c2 - 1, r2 - 1}, [&](int c, int r) {
            const auto tile = size_t(m.at(c, r));
            return tile < wall.size() && wall[tile];
        }, diagonal.value_or(false));
        auto list = lua.create_table(int(found.size()), 0);
        for (size_t i = 0; i < found.size(); ++i)
            list[i + 1] = lua.create_table_with(1, found[i].x + 1, 2, found[i].y + 1);
        return list;
    });
    api.set_function("transition", [&stage](sol::object given) {
        Transition t;
        t.id = stage.transition.id + 1;
        string kind = "dissolve";
        t.frames = 30;
        if (given.is<string>()) kind = given.as<string>();
        else if (given.is<sol::table>()) {
            auto o = given.as<sol::table>();
            kind = o.get_or("kind", kind);
            t.frames = int(number(o, "frames", 30, 1, 600));
            t.angle = number(o, "angle", 0);
            t.soft = number(o, "soft", .2f, 0, 1);
            t.color = o.get_or("color", 0x000000ffu);
            t.reverse = o.get_or("reverse", false);
        }
        const auto named = Transition::named(kind);
        check(named.has_value(), "Unknown transition " + kind);
        t.kind = *named;
        stage.transition = t;
    });
    api.set_function("melting", [&stage]() { return stage.transition.active(); });

    // ---- physics
    auto &bodies = w.bodies;
    auto &physics = w.physics;
    constexpr float u = Bodies::units;
    api.set_function("body", [&](const string &name, sol::optional<sol::table> given) {
        if (!given) {
            if (bodies.items.contains(name)) bodies.remove(name);
            return;
        }
        auto &t = *given;
        check(!w.canSave, "Story saves cannot include physics");
        bodies.add(physics, name, t.get_or("kind", string("dynamic")), t.get_or("shape", string("box")), number(t, "x", 0),
                   number(t, "y", 0), number(t, "w", 50), number(t, "h", number(t, "w", 50)), t.get_or("sensor", false),
                   number(t, "bounce", 0, 0, 2), number(t, "friction", .6f, 0, 10), number(t, "density", 1, 0, 1000),
                   t.get_or("upright", false));
    });
    api.set_function("gravity", [&](float x, float y) {
        check(std::isfinite(x) && std::isfinite(y), "Invalid gravity");
        physics.open();
        b2World_SetGravity(physics.id, {x / u, y / u});
    });
    api.set_function("position", [&](const string &name, sol::optional<float> x, sol::optional<float> y,
                                     sol::optional<float> angle) {
        auto id = bodies.get(name).id;
        if (x && y) {
            check(std::isfinite(*x) && std::isfinite(*y), "Invalid position");
            b2Body_SetTransform(id, {*x / u, *y / u}, angle ? b2MakeRot(*angle * SDL_PI_F / 180) : b2Body_GetRotation(id));
            b2Body_SetAwake(id, true);
        }
        const auto p = b2Body_GetPosition(id);
        return std::make_tuple(p.x * u, p.y * u, b2Rot_GetAngle(b2Body_GetRotation(id)) * 180 / SDL_PI_F);
    });
    api.set_function("velocity", [&](const string &name, sol::optional<float> x, sol::optional<float> y) {
        auto id = bodies.get(name).id;
        if (x && y) {
            check(std::abs(*x) < 1e5f && std::abs(*y) < 1e5f, "Invalid velocity");
            b2Body_SetLinearVelocity(id, {*x / u, *y / u});
            b2Body_SetAwake(id, true);
        }
        const auto v = b2Body_GetLinearVelocity(id);
        return std::make_tuple(v.x * u, v.y * u);
    });
    // The change of speed does not depend on the weight.
    api.set_function("push", [&](const string &name, float x, float y) {
        auto id = bodies.get(name).id;
        check(std::abs(x) < 1e5f && std::abs(y) < 1e5f, "Invalid push");
        const float m = b2Body_GetMass(id);
        b2Body_ApplyLinearImpulseToCenter(id, {x / u * m, y / u * m}, true);
    });
    api.set_function("raycast", [&](float x1, float y1, float x2, float y2) {
        if (B2_IS_NULL(physics.id)) return std::make_tuple(string{}, x2, y2, 0.f, 0.f);
        const auto hit = b2World_CastRayClosest(physics.id, {x1 / u, y1 / u}, {(x2 - x1) / u, (y2 - y1) / u}, b2DefaultQueryFilter());
        if (!hit.hit) return std::make_tuple(string{}, x2, y2, 0.f, 0.f);
        return std::make_tuple(Bodies::nameOf(hit.shapeId), hit.point.x * u, hit.point.y * u, hit.normal.x, hit.normal.y);
    });
    api.set_function("overlap", [&](float x, float y, float width, float height) {
        auto list = lua.create_table();
        if (B2_IS_NULL(physics.id)) return list;
        std::vector<string> names;
        const b2AABB box{{x / u, y / u}, {(x + width) / u, (y + height) / u}};
        check(b2IsValidAABB(box), "Invalid area");
        b2World_OverlapAABB(physics.id, box, b2DefaultQueryFilter(), [](b2ShapeId s, void *to) {
            if (auto name = Bodies::nameOf(s); !name.empty()) static_cast<std::vector<string> *>(to)->push_back(name);
            return true;
        }, &names);
        std::sort(names.begin(), names.end());
        for (auto &n : names) list.add(n);
        return list;
    });
    api.set_function("contacts", [&]() {
        auto list = lua.create_table();
        for (auto &e : bodies.events) list.add(lua.create_table_with("kind", e.kind, "a", e.a, "b", e.b));
        return list;
    });

    // ---- sound
    api.set_function("effect", [&w](sol::table t) {
        w.audio.play(t.get<string>(1), number(t, "volume", 1, 0, 2), number(t, "pan", 0, -1, 1), number(t, "pitch", 1, .25f, 4));
    });
    api.set_function("voice", [&w, &files](sol::optional<string> path) {
        w.voice = path.value_or("");
        ++w.voiceTurn;
        if (w.testing && !w.voice.empty()) files.read(w.voice, 64 << 20); // A missing line is found by the check.
    });
    api.set_function("speaking", [&w]() { return w.speaking; });
    api.set_function("volume", [&w](const string &channel, sol::optional<float> value) {
        float *v = channel == "music" ? &w.volumeMusic : channel == "ambience" ? &w.volumeAmbience
                 : channel == "voice" ? &w.volumeVoice : channel == "sound" ? &w.audio.volume : nullptr;
        check(v != nullptr, "Unknown channel " + channel);
        if (value) {
            check(*value >= 0 && *value <= 2, "Invalid volume");
            *v = *value;
        }
        return *v;
    });

    // ---- input and data
    api.set_function("touches", [&w, &lua]() {
        auto list = lua.create_table();
        for (auto &[id, p] : w.fingers) list.add(lua.create_table_with("id", id, "x", p.x, "y", p.y));
        return list;
    });
    api.set_function("stick", [&in]() { return std::make_tuple(in.stickX, in.stickY); });
    api.set_function("json", [&files, &lua](const string &path) { return libraryObject(lua, files.json(path)); });
    api.set_function("stats", [&w, &lua]() {
        size_t grains = 0;
        for (auto &[name, e] : w.stage.emitters) grains += e.grains.size();
        return lua.create_table_with("ticks", w.stage.ticks, "layers", w.lastLayers, "particles", grains, "bodies",
                                     w.bodies.items.size(), "lights", w.stage.lights.size(), "frame", w.frameMs, "memory",
                                     lua.memory_used());
    });
}
} // namespace valkyrie
