#include "story.hpp"
#include <iostream>
#include <fstream>
int main(int argc, char **argv) {
    if (argc != 2) {
        std::cerr << "Usage: story_check file.json\n";
        return 2;
    }
    try {
        std::ifstream file(argv[1], std::ios::binary | std::ios::ate);
        if (!file || file.tellg() > 4194304)
            throw std::runtime_error("Missing or oversized input");
        file.seekg(0);
        gc::Story story(gc::string(std::istreambuf_iterator<char>(file), {}));
        std::set<gc::string> visited;
        std::vector<gc::string> pending{story.root.at("start").get<gc::string>()};
        auto &nodes = story.root.at("nodes");
        while (!pending.empty()) {
            auto id = pending.back();
            pending.pop_back();
            if (!visited.insert(id).second)
                continue;
            auto &n = nodes.at(id);
            if (n.contains("next"))
                pending.push_back(n.at("next"));
            if (n.value("action", "") == "battle")
                pending.push_back(n.at("defeat"));
            if (n.contains("choices"))
                for (auto &opt : n.at("choices"))
                    pending.push_back(opt.at("to"));
        }
        gc::Json missing = gc::Json::array();
        for (auto &[key, value] : nodes.items())
            if (!visited.count(key))
                missing.push_back(key);
        std::cout << gc::Json{{"game", story.id()},
                              {"scenes", story.scenes.size()},
                              {"reachable", visited.size()},
                              {"unreachable", missing}}
                         .dump()
                  << "\n";
        return missing.empty() ? 0 : 1;
    } catch (const std::exception &e) {
        std::cerr << gc::Json{{"error", e.what()}}.dump() << "\n";
        return 1;
    }
}
