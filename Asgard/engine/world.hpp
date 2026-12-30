#pragma once
#include "core.hpp"
#include <entt/entity/registry.hpp>
#include <map>
#define STBI_MAX_DIMENSIONS 4096
#define STB_IMAGE_IMPLEMENTATION
#define STBI_ONLY_PNG
#define STBI_ONLY_JPEG
#include "stb_image.h"
namespace asgard {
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
struct World {
    entt::registry registry;
    std::map<string, entt::entity> ids;
    std::vector<entt::entity> order;
    std::map<string, Image> images;
    std::map<string, string> backgrounds;
    string background, clear, hint;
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
    World(const Files &files, const Json &config) {
        auto path = config.at("scene").get<string>();
        auto doc = files.json(path);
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
            fields(obj, {"id", "x", "y", "sprite", "camera"}, path);
            auto e = create(obj.at("id"), obj.value("x", 0.f), obj.value("y", 0.f));
            if (obj.value("camera", false)) {
                check(!camera, "Duplicate camera");
                camera = true;
                registry.emplace<Camera>(e);
            }
            if (obj.contains("sprite")) {
                auto &s = obj.at("sprite");
                fields(s, {"w", "h", "color", "asset", "visible"}, path);
                auto &sprite =
                    registry.emplace<Sprite>(e, s.at("w").get<float>(), s.at("h").get<float>(),
                                             color(s.value("color", "ffffff")),
                                             s.value("asset", ""), s.value("visible", true));
                check(sprite.w > 0 && sprite.h > 0 && sprite.w <= 8192 && sprite.h <= 8192,
                      "Invalid sprite size");
                check(sprite.asset.empty() || images.count(sprite.asset),
                      "Missing sprite " + sprite.asset);
            }
        }
        if (config.contains("script"))
            registry.emplace<ScriptComponent>(create("$script", 0, 0),
                                              config.at("script").get<string>());
    }
};
struct Input {
    bool pressed = false;
    float x = 0, y = 0;
    int choice = 0;
    bool left = false, right = false, touch = false;
};
} // namespace asgard
