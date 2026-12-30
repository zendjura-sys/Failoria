#pragma once
#include <algorithm>
#include <map>
#include <random>
#include <set>
#include <stdexcept>
#include <string>
#include <vector>
#include "scene.hpp"

namespace gc {
using Json = nlohmann::json;
using std::string;
inline void require(bool ok) {
    if (!ok)
        throw std::invalid_argument("Invalid story or state");
}
inline Json decode(const string &bytes) {
    require(bytes.size() <= 4 * 1024 * 1024);
    return Json::parse(bytes, [](int depth, Json::parse_event_t, Json &) {
        require(depth < 24);
        return true;
    });
}
inline void translation(const Json &t) {
    require(t.is_array() && t.size() == 3);
    for (auto &v : t)
        require(v.is_string() && !v.get_ref<const string &>().empty() &&
                v.get_ref<const string &>().size() <= 4096);
}
struct Story {
    Json root;
    Scenes scenes;
    string id() const { return root.at("game"); }
    explicit Story(const string &bytes) : root(decode(bytes)) {
        require(root.at("format") == 1 && root.at("game").is_string() &&
                root.at("revision").is_number_unsigned());
        auto id = root.at("game").get<string>();
        require(!id.empty() && id.size() <= 48 &&
                id.find_first_not_of("abcdefghijklmnopqrstuvwxyz0123456789_-") == string::npos);
        if (root.contains("scenes"))
            scenes = parseScenes(root.at("scenes"));
        auto &nodes = root.at("nodes");
        require(nodes.is_object() && nodes.contains(root.at("start").get<string>()));
        auto &skills = root.at("skills");
        require(skills.is_object() && skills.size() <= 512);
        std::set<string> ranks;
        for (auto &skill : skills) {
            translation(skill.at("text"));
            translation(skill.at("info"));
            auto r = skill.at("rank").get<string>();
            require(r == "sss" || r == "ex");
            ranks.insert(r);
        }
        for (const auto &node : nodes) {
            if (node.contains("scene") && !scenes.count(node.at("scene").get<string>()))
                throw std::invalid_argument("Missing scene");
            auto action = node.value("action", "");
            require(action.empty() || action == "name" || action == "skills" || action == "loot" ||
                    action == "battle");
            if (action == "skills")
                require(skills.size() >= 12 && ranks.size() == 2);
            if (action != "name" && action != "skills")
                translation(node.at("text"));
            if (node.contains("speaker"))
                translation(node.at("speaker"));
            if (!action.empty() || node.contains("next"))
                require(nodes.contains(node.at("next").get<string>()));
            if (action == "battle")
                require(node.at("hp").is_number_unsigned() && node.at("hp") > 0 &&
                        node.at("hp") <= 1000 && nodes.contains(node.at("defeat").get<string>()));
            if (action == "loot")
                require(node.at("item") == "potion");
            if (node.contains("choices")) {
                const auto &choices = node.at("choices");
                require(action.empty() && !node.contains("next") && choices.is_array() &&
                        !choices.empty() && choices.size() <= 3);
                for (auto &opt : choices) {
                    translation(opt.at("text"));
                    require(nodes.contains(opt.at("to").get<string>()));
                }
            }
        }
    }
};

struct Run {
    const Story &game;
    string at, name;
    int hp = 100, enemy = 0, potions = 0;
    std::vector<string> hand;
    std::set<string> chosen;
    const Json &node() const { return game.root.at("nodes").at(at); }
    string action() const { return node().value("action", ""); }
    bool done() const { return !node().contains("next") && !node().contains("choices"); }
    explicit Run(const Story &s) : game(s) { enter(game.root.at("start")); }
    void enter(string id) {
        at = id;
        enemy = action() == "battle" ? node().at("hp").get<int>() : 0;
        if (action() == "skills") {
            chosen.clear();
            hand.clear();
            const auto &all = game.root.at("skills");
            for (auto &[k, v] : all.items())
                hand.push_back(k);
            std::mt19937 rng(std::random_device{}());
            std::shuffle(hand.begin(), hand.end(), rng);
            auto other = std::find_if(hand.begin(), hand.end(), [&](auto &k) {
                return all.at(k).at("rank") != all.at(hand[0]).at("rank");
            });
            if (other >= hand.begin() + 12)
                std::iter_swap(other, hand.begin() + 11);
            hand.resize(12);
        }
    }
    void toggle(size_t i) {
        require(action() == "skills" && i < hand.size());
        auto key = hand[i];
        if (!chosen.erase(key) && chosen.size() < 6)
            chosen.insert(key);
    }
    void choose(size_t i) { enter(node().at("choices").at(i).at("to")); }
    void next() {
        require(!done() && !node().contains("choices") && action() != "battle");
        if (action() == "name")
            require(!name.empty() && name.size() <= 64);
        if (action() == "skills")
            require(chosen.size() == 6);
        if (action() == "loot")
            potions = std::min(potions + 1, 999);
        enter(node().at("next"));
    }
    void fight(bool heal) {
        require(action() == "battle");
        if (heal) {
            require(potions > 0 && hp < 100);
            --potions;
            hp = std::min(100, hp + 40);
        } else
            enemy -= chosen.count("blade") ? 40 : 25;
        if (enemy <= 0) {
            enter(node().at("next"));
            return;
        }
        hp = std::max(0, hp - (chosen.count("shield") ? 10 : 20));
        if (!hp)
            enter(node().at("defeat"));
    }
    string save() const {
        return Json{{"format", 1},
                    {"game", game.root.at("game")},
                    {"revision", game.root.at("revision")},
                    {"at", at},
                    {"name", name},
                    {"hp", hp},
                    {"enemy", enemy},
                    {"potions", potions},
                    {"hand", hand},
                    {"chosen", chosen}}
            .dump();
    }
    static Run load(const Story &story, const string &bytes) {
        auto s = decode(bytes);
        require(s.at("format") == 1 && s.at("game") == story.root.at("game") &&
                s.at("revision") == story.root.at("revision"));
        Run r(story);
        s.at("at").get_to(r.at);
        s.at("name").get_to(r.name);
        auto number = [&](string key, int max) {
            auto &value = s.at(key);
            require(value.is_number_unsigned() && value <= max);
            return value.get<int>();
        };
        r.hp = number("hp", 100);
        r.potions = number("potions", 999);
        r.enemy = number("enemy", r.action() == "battle" ? r.node().at("hp").get<int>() : 0);
        require(r.name.size() <= 64 && (r.action() != "battle" || (r.hp && r.enemy)));
        r.hand = s.at("hand").get<std::vector<string>>();
        r.chosen = s.at("chosen").get<std::set<string>>();
        std::set<string> unique(r.hand.begin(), r.hand.end());
        require((r.hand.size() == 12 || (r.hand.empty() && r.action() != "skills")) &&
                unique.size() == r.hand.size() && r.chosen.size() <= 6);
        for (auto &k : r.hand)
            require(story.root.at("skills").contains(k));
        for (auto &k : r.chosen)
            require(unique.count(k));
        return r;
    }
};
} // namespace gc
