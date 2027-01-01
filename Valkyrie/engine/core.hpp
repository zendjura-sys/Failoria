#pragma once
#include <json.hpp>
#include <filesystem>
#include <map>
#include <memory>
#include <fstream>
#include <iostream>
#include <charconv>
#include <SDL3/SDL.h>
namespace valkyrie {
// What a script can ask of the engine. Raise it when a script starts to use something new here:
// an update of the game then asks an older application to be renewed first. See docs/UPDATES.md.
constexpr int engineApi = 1;
namespace fs = std::filesystem;
using Json = nlohmann::json;
using std::string;
inline void check(bool ok, string message) {
    if (!ok)
        throw std::runtime_error(message);
}
inline fs::path utf8Path(const string &text) {
    return fs::path(std::u8string(text.begin(), text.end()));
}
struct CLIParser {
    string mode;
    fs::path path;
    int frames = 0;
    string replay;
    CLIParser(int argc, char **argv) {
        check(argc >= 3,
              "Usage: valkyrie --project PATH | --validate PATH | --headless PATH --frames N | --capture-splash PATH (folder or .veg)");
        mode = argv[1];
        path = utf8Path(argv[2]);
        if (mode == "--headless" || mode == "--capture") {
            check((argc == 5 || argc == 7) && string(argv[3]) == "--frames", "Expected --frames N");
            if (argc == 7) {
                check(string(argv[5]) == "--replay", "Expected --replay FILE");
                replay = argv[6];
            }
            string v = argv[4];
            auto end = v.data() + v.size();
            auto result = std::from_chars(v.data(), end, frames);
            check(result.ec == std::errc{} && result.ptr == end && frames > 0 && frames <= 1000000,
                  "frames must be 1..1000000");
        } else
            check(argc == 3 && (mode == "--project" || mode == "--validate" || mode == "--capture-splash"),
                  "Unknown command or extra arguments");
    }
};
inline string settingsFile(const fs::path &home) {
    return fs::exists(fs::symlink_status(home / "settings.vec")) ? "settings.vec" : "save-9.json";
}
struct MediaEntry {
    std::shared_ptr<const fs::path> source;
    Uint64 offset;
    size_t bytes;
    Uint32 checksum;
};
using MediaIndex = std::map<string, MediaEntry>;
struct Files {
    std::shared_ptr<const MediaIndex> media, dlc;
    bool packed(const string &file) const { return media && media->contains(file); }
    fs::path root;
    std::map<string, fs::path> overrides;
    explicit Files(fs::path p) : root(fs::canonical(p)) {}
    fs::path localPath(const string &file) const {
        fs::path rel = utf8Path(file);
        check(!rel.empty() && !rel.has_root_path() && file.find('\0') == string::npos,
              "Invalid relative path " + file);
        auto p = fs::weakly_canonical(root / rel);
        auto local = p.lexically_relative(root);
        check(!local.empty() && *local.begin() != ".." && fs::is_regular_file(p),
              file + ": missing or outside project");
        return p;
    }
    string read(const string &file, size_t limit = 4194304) const {
        const auto &index = dlc && dlc->contains(file) ? dlc : media;
        if (index && index->contains(file) && !overrides.contains(file)) {
            const auto &entry = index->at(file);
            check(entry.bytes <= limit, file + ": invalid size");
            std::ifstream in(*entry.source, std::ios::binary);
            string bytes(entry.bytes, ' ');
            check(in.seekg(entry.offset) && in.read(bytes.data(), bytes.size()) &&
                      SDL_crc32(0, bytes.data(), bytes.size()) == entry.checksum,
                  file + ": corrupt VEP entry");
            return bytes;
        }
        fs::path p;
        if (auto it = overrides.find(file); it != overrides.end()) {
            check(!fs::is_symlink(it->second), "Invalid cache entry");
            p = it->second;
        } else {
            p = localPath(file);
        }
        auto n = fs::file_size(p);
        check(n > 0 && n <= limit, file + ": invalid size");
        string bytes(n, ' ');
        std::ifstream input(p, std::ios::binary);
        check(bool(input.read(bytes.data(), n)), file + ": read failed");
        return bytes;
    }
    Json json(const string &path) const {
        try {
            return Json::parse(read(path), [](int depth, Json::parse_event_t, Json &) {
                check(depth < 32, "JSON too deep");
                return true;
            });
        } catch (const std::exception &e) {
            throw std::runtime_error(path + ": " + e.what());
        }
    }
};
inline void fields(const Json &obj, std::initializer_list<string> keys, const string &where) {
    check(obj.is_object(), where + ": expected object");
    for (auto &[k, v] : obj.items())
        check(std::find(keys.begin(), keys.end(), k) != keys.end(), where + ": unknown " + k);
}
} // namespace valkyrie
