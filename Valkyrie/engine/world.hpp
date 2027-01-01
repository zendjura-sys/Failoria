#pragma once
#include "systems.hpp"
#include "stage.hpp"
#include "mobile_input.hpp"
#include <entt/entity/registry.hpp>
#include <map>
#define STBI_MAX_DIMENSIONS 4096
#define STB_IMAGE_IMPLEMENTATION
#define STBI_ONLY_PNG
#define STBI_ONLY_JPEG
#if defined(__ARM_NEON)
#define STBI_NEON // Off by default on ARM; pictures open about twice as fast with it.
#endif
#include "stb_image.h"
namespace valkyrie {
struct Transform {
    float x = 0, y = 0;
};
struct Sprite {
    float w = 50, h = 50;
    string color = "ffffff", asset;
    bool visible = true;
};
struct Camera {};
struct ScriptComponent {
    string path;
};
struct Tag {
    string id;
};
struct Image {
    int w = 0, h = 0;
    std::shared_ptr<unsigned char> pixels;
    Image(const Files &f, const string &file) {
        auto bytes = f.read(file, 16 << 20);
        pixels.reset(stbi_load_from_memory((const unsigned char *)bytes.data(), int(bytes.size()),
                                           &w, &h, nullptr, 4),
                     stbi_image_free);
        check(bool(pixels), file + ": invalid image");
    }
};
inline string color(string c) {
    check(c.size() == 6 && c.find_first_not_of("0123456789abcdefABCDEF") == string::npos,
          "Invalid RGB " + c);
    return c;
}
struct Layer {
    string type, data;
    SDL_FRect box;
    SDL_Color color;
    int size;
    bool flipX = false;
    float angle = 0;
    SDL_FRect source{};              // A part of the picture, in its own pixels. Empty is all of it.
    enum Blend : Uint8 { normal, add, multiply } blend = normal;
    int order = 0;                   // Sorting: lower is further away. Equal keeps the order of drawing.
    int reveal = -1;                 // How many letters of a rich text are already seen.
    float phase = 0;                 // Time of moving letters, particles and light.
    std::shared_ptr<const Mesh> mesh{};
    string ref{};                      // The emitter or the map; data is its picture.
    SDL_Color to{}, edge{};            // Plates: the colour at the bottom and the line around.
    float shadow = 0, fade = 1, radius = 0; // The soft shadow, the visibility of the whole plate, round corners of a picture.
    bool operator==(const Layer &o) const {
        return type == o.type && data == o.data && ref == o.ref && SDL_RectsEqualFloat(&box, &o.box) &&
               SDL_memcmp(&color, &o.color, sizeof color) == 0 && size == o.size &&
               flipX == o.flipX && angle == o.angle &&
               SDL_RectsEqualFloat(&source, &o.source) && blend == o.blend && order == o.order &&
               reveal == o.reveal && phase == o.phase && mesh == o.mesh &&
               SDL_memcmp(&to, &o.to, sizeof to) == 0 && SDL_memcmp(&edge, &o.edge, sizeof edge) == 0 &&
               shadow == o.shadow && fade == o.fade && radius == o.radius;
    }
};
struct World {
    std::vector<Layer> layers;
    std::vector<string> preload; // Pictures the script will need soon.
    int quality = 2;             // 0 weak, 1 medium, 2 strong.
    string music, ambience;
    string voice;      // The line being spoken; a new number starts it again.
    int voiceTurn = 0;
    bool speaking = false;
    float volumeMusic = 1, volumeAmbience = 1, volumeVoice = 1;
    std::map<Sint64, SDL_FPoint> fingers;
    size_t lastLayers = 0;
    float frameMs = 0;
    string app, status;
    Json online = Json::object();
    string portalCommand;
    Json entry;      // What the player typed at the gate. Taken by the account at once, never stored.
    string typingKind = "text"; // text, name, email or password: the kind of the keyboard
    bool typing = false, testing = false, keyboard = false;
    bool intro = false; // A real start in a window: the script plays the opening after the splash.
    std::map<int, string> slots;
    Stage stage;
    Physics physics;
    Bodies bodies;
    Audio audio;
    entt::registry registry;
    void simulate() {
        stage.step();
        if (B2_IS_NON_NULL(physics.id)) {
            b2World_Step(physics.id, 1.f / 60, 4);
            bodies.collect(physics);
            for (auto e : registry.view<Collider>()) {
                auto p = b2Body_GetPosition(registry.get<Collider>(e).body);
                auto &s = registry.get<Sprite>(e);
                registry.get<Transform>(e) = {p.x * Physics::units - s.w / 2,
                                              p.y * Physics::units - s.h / 2};
            }
        }
        for (auto e : registry.view<Motion>()) {
            auto &a = registry.get<Motion>(e);
            float t = float(++a.elapsed) / a.duration;
            t = t * t * (3 - 2 * t);
            registry.get<Transform>(e) = {a.x + a.dx * t, a.y + a.dy * t};
            if (a.elapsed >= a.duration)
                registry.remove<Motion>(e);
        }
    }
    std::map<string, entt::entity> ids;
    std::vector<entt::entity> order;
    std::map<string, Image> images;
    std::map<string, string> backgrounds;
    string background, clear, hint;
    bool canSave = false;
    int score = 0;
    string message, speaker;
    std::vector<string> choices;
    entt::entity find(const string &id) const {
        auto it = ids.find(id);
        check(it != ids.end(), "Missing entity " + id);
        return it->second;
    }
    entt::entity create(string id, float x, float y) {
        check(!id.empty() && ids.size() < 512 && !ids.count(id),
              "Invalid or duplicate entity " + id);
        auto e = registry.create();
        ids.emplace(id, e);
        order.push_back(e);
        registry.emplace<Tag>(e, id);
        registry.emplace<Transform>(e, x, y);
        return e;
    }
    void scene(string key) {
        check(backgrounds.count(key), "Missing background " + key);
        background = key;
    }
    World(const Files &files, const Json &config, bool deferAudio = false) {
        auto path = config.at("scene").get<string>();
        auto doc = files.json(path);
        app = config.value("canvas", "");
        if (config.contains("canvas"))
            check(!app.empty() && app.size() < 48 &&
                      app.find_first_not_of("abcdefghijklmnopqrstuvwxyz0123456789_-") ==
                          string::npos,
                  "Invalid canvas id");
        if (!deferAudio)
            audio.load(files, config);
        auto modules = config.value("modules", Json::array());
        check(modules.is_array() && modules.size() <= 32, "Invalid modules");
        for (auto &filename : modules) {
            auto m = files.json(filename);
            fields(m, {"api", "entities", "images"}, filename.get<string>());
            check(m.at("api") == 1 && m.at("entities").is_array(),
                  "Invalid module " + filename.get<string>());
            if (m.contains("images")) {
                check(m["images"].is_object(), "Invalid module images");
                for (auto &[key, file] : m["images"].items()) {
                    check(!doc["images"].contains(key), "Duplicate image " + key);
                    doc["images"][key] = file;
                }
            }
            for (auto &item : m.at("entities"))
                doc.at("entities").push_back(item);
        }
        fields(doc, {"hint", "clear", "images", "backgrounds", "background", "entities"}, path);
        hint = doc.value("hint", "");
        clear = color(doc.value("clear", "142143"));
        auto assets = doc.value("images", Json::object());
        check(assets.is_object() && assets.size() <= 64, "Invalid images");
        size_t budget = 0;
        for (auto &[key, file] : assets.items()) {
            check(!key.empty(), "Empty asset name");
            auto &im = images.try_emplace(key, files, file.get<string>()).first->second;
            budget += size_t(im.w) * im.h;
            check(budget <= 32 * 1024 * 1024, "Image budget exceeded");
        }
        backgrounds = doc.value("backgrounds", std::map<string, string>{});
        for (auto &[key, value] : backgrounds)
            check(!key.empty() && images.count(value), "Missing image " + value);
        if (doc.contains("background"))
            scene(doc.at("background"));
        auto &list = doc.at("entities");
        check(list.is_array(), "entities must be array");
        bool camera = false;
        for (auto &obj : list) {
            fields(obj, {"id", "x", "y", "sprite", "camera", "body"}, path);
            auto e = create(obj.at("id"), obj.value("x", 0.f), obj.value("y", 0.f));
            if (obj.value("camera", false)) {
                check(!camera, "Duplicate camera");
                camera = true;
                registry.emplace<Camera>(e);
            }
            if (obj.contains("body"))
                check(obj.contains("sprite"), "Body requires sprite");
            if (obj.contains("sprite")) {
                auto &s = obj.at("sprite");
                fields(s, {"w", "h", "color", "asset", "visible"}, path);
                auto &sprite =
                    registry.emplace<Sprite>(e, s.at("w").get<float>(), s.at("h").get<float>(),
                                             color(s.value("color", "ffffff")),
                                             s.value("asset", ""), s.value("visible", true));
                check(sprite.w > 0 && sprite.h > 0 && sprite.w <= 8192 && sprite.h <= 8192,
                      "Invalid sprite size");
                if (obj.contains("body")) {
                    string kind = obj.at("body");
                    check(kind == "static" || kind == "dynamic", "Invalid body");
                    auto &t = registry.get<Transform>(e);
                    registry.emplace<Collider>(
                        e, physics.create(t.x, t.y, sprite.w, sprite.h, kind == "dynamic"));
                }
                check(sprite.asset.empty() || images.count(sprite.asset),
                      "Missing sprite " + sprite.asset);
            }
        }
        if (config.contains("script"))
            registry.emplace<ScriptComponent>(create("$script", 0, 0),
                                              config.at("script").get<string>());
    }
};
} // namespace valkyrie
