#pragma once
#include "narrative.hpp"
namespace valkyrie {
// Narrative only. Store visible state, never replay Lua callbacks on load.
struct Checkpoint {
    string id;
    bool testing = false;
    string buffer;
    unsigned revision = 0;
    explicit Checkpoint(const Json &config) {
        if (!config.contains("saveId"))
            return;
        id = config.at("saveId");
        check(config.contains("story") && config.at("revision").is_number_unsigned() &&
                  config.at("revision") > 0 && config.at("revision") <= UINT32_MAX && !id.empty() &&
                  id.size() <= 48 &&
                  id.find_first_not_of("abcdefghijklmnopqrstuvwxyz0123456789_-") == string::npos,
              "Invalid saveId/revision");
        revision = config.at("revision");
    }
    string directory(const char *engine = "Valkyrie") const {
        std::unique_ptr<char, decltype(&SDL_free)> folder(SDL_GetPrefPath("GCDEV", engine),
                                                          SDL_free);
        check(bool(folder), "Storage unavailable");
        return folder.get();
    }
    string file() const { return "story-" + id + "-" + std::to_string(revision) + ".json"; }
    void save(NarrativeSystem &story) {
        check(story.waiting, "Wait for dialogue");
        auto &w = story.w;
        Json poses = Json::object();
        for (auto &[key, e] : w.ids) {
            auto &p = w.registry.get<Transform>(e);
            auto m = w.registry.try_get<Motion>(e);
            Json obj = {{"x", m ? m->x + m->dx : p.x}, {"y", m ? m->y + m->dy : p.y}};
            if (auto s = w.registry.try_get<Sprite>(e)) {
                obj["asset"] = s->asset;
                obj["visible"] = s->visible;
            }
            poses[key] = obj;
        }
        auto data = Json{{"version", 1},
                         {"id", id},
                         {"revision", revision},
                         {"at", story.at},
                         {"flags", story.flags},
                         {"poses", poses},
                         {"background", w.background},
                         {"line", story.line},
                         {"score", w.score}}
                        .dump();
        if (testing) {
            buffer = std::move(data);
            return;
        }
        auto target = directory() + file(), tmp = target + ".tmp";
        check(SDL_SaveFile(tmp.c_str(), data.data(), data.size()) &&
                  SDL_RenamePath(tmp.c_str(), target.c_str()),
              "Cannot save story");
    }
    void load(NarrativeSystem &story) {
        Json data;
        if (testing) {
            data = Json::parse(buffer);
        } else {
            auto root = utf8Path(directory());
            if (!fs::exists(root / file()))
                root = utf8Path(directory("Asgard"));
            data = Files(root).json(file());
        }
        auto &w = story.w;
        check(data.at("version") == 1 && data.at("id") == id && data.at("revision") == revision,
              "Incompatible save");
        string at = data.at("at"), bg = data.at("background"), line = data.at("line");
        const auto &node = story.nodes.at(at);
        check((node.at("op") == "say" || node.at("op") == "choice") &&
                  (bg.empty() || w.backgrounds.count(bg)),
              "Invalid checkpoint");
        string speaker, message;
        if (!line.empty()) {
            auto &n = story.nodes.at(line);
            check(n.at("op") == "say", "Invalid dialogue");
            speaker = n.at("speaker");
            message = n.at("text");
        }
        if (node.at("op") == "say")
            check(line == at, "Invalid line");
        std::vector<string> choices;
        if (node.at("op") == "choice")
            for (auto &o : node.at("options"))
                choices.push_back(o.at("text"));
        int score = data.at("score");
        auto flags = data.at("flags").get<std::map<string, bool>>();
        auto &poses = data.at("poses");
        check(poses.is_object() && poses.size() == w.ids.size(), "Entity mismatch");
        struct Item {
            entt::entity e;
            Transform t;
            Sprite *sprite;
            string asset;
            bool visible;
        };
        std::vector<Item> items;
        for (auto &[key, e] : w.ids) {
            auto &p = poses.at(key);
            auto s = w.registry.try_get<Sprite>(e);
            Item item{e, {p.at("x"), p.at("y")}, s, "", false};
            check(std::abs(item.t.x) < 1e6 && std::abs(item.t.y) < 1e6, "Invalid position");
            if (s) {
                item.asset = p.at("asset");
                item.visible = p.at("visible");
                check(item.asset.empty() || w.images.count(item.asset), "Unknown image");
            }
            items.push_back(item);
        }
        for (auto &i : items) {
            w.registry.remove<Motion>(i.e);
            w.registry.get<Transform>(i.e) = i.t;
            if (i.sprite) {
                i.sprite->asset = std::move(i.asset);
                i.sprite->visible = i.visible;
            }
        }
        story.flags = std::move(flags);
        story.at = std::move(at);
        story.line = std::move(line);
        story.done = false;
        story.waiting = true;
        w.background = std::move(bg);
        w.score = score;
        w.message = std::move(message);
        w.speaker = std::move(speaker);
        w.choices = std::move(choices);
    }
};
} // namespace valkyrie
