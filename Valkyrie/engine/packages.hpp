#pragma once
#include "core.hpp"

namespace valkyrie {
inline bool packagePath(const string &path) {
    if (path.empty() || path.size() > 512 || path.find_first_of("\\:") != string::npos ||
        path.find('\0') != string::npos || path.starts_with('/') || path.ends_with('/') ||
        path.find("//") != string::npos)
        return false;
    for (const auto &part : utf8Path(path))
        if (part == "." || part == "..")
            return false;
    return true;
}

// VEP1 stores already compressed media contiguously. Derive offsets in order
// so entries cannot overlap or address the header.
inline void indexMedia(const Files &files, MediaIndex &index, const string &path, const string &prefix) {
    auto source = std::make_shared<const fs::path>(files.localPath(path));
    std::ifstream in(*source, std::ios::binary);
    char magic[4];
    Uint32 length = 0;
    check(in.read(magic, 4) && string(magic, 4) == "VEP1" &&
              in.read(reinterpret_cast<char *>(&length), 4), path + ": invalid VEP header");
    length = SDL_Swap32LE(length);
    check(length > 0 && length <= 1048576, path + ": invalid VEP index length");
    string raw(length, ' ');
    check(bool(in.read(raw.data(), length)), path + ": truncated VEP index");
    auto entries = Json::parse(raw, [](int depth, Json::parse_event_t, Json &) {
        check(depth <= 3, "Invalid VEP nesting");
        return true;
    });
    check(entries.is_array() && !entries.empty() && entries.size() <= 4096 &&
              index.size() + entries.size() <= 16384, path + ": invalid VEP entry count");
    Uint64 offset = 8 + length;
    auto total = fs::file_size(*source);
    MediaIndex pending;
    for (const auto &e : entries) {
        check(e.is_array() && e.size() == 3 && e[0].is_string() && e[1].is_number_unsigned() &&
                  e[2].is_number_unsigned(), path + ": invalid VEP entry");
        string name = e[0];
        const bool audio = name.ends_with(".ogg");
        check(packagePath(name) && (name.starts_with("images/") || name.starts_with("gui/") ||
                  name.starts_with("audio/") || name.starts_with("art/")) &&
                  (audio || name.ends_with(".png") || name.ends_with(".jpg") || name.ends_with(".webp") || name.ends_with(".svg")),
              path + ": unsupported media path");
        auto bytes = e[1].get<Uint64>();
        check(bytes && bytes <= (audio ? 32u : 16u) * 1048576 && offset + bytes <= total &&
                  e[2].get<Uint64>() <= UINT32_MAX, path + ": invalid VEP bounds");
        name = prefix + name;
        check(!index.contains(name) &&
                  pending.emplace(name, MediaEntry{source, offset, size_t(bytes), e[2].get<Uint32>()}).second,
              "Duplicate media: " + name);
        offset += bytes;
    }
    check(offset == total, path + ": unexpected VEP data");
    index.merge(pending);
}

inline void mountMedia(const Files &files, MediaIndex &index, const string &path, const string &prefix) {
    check(packagePath(path) && path.ends_with(".vep"), "Invalid VEP path");
    indexMedia(files, index, path, prefix);
}

inline void mountContent(Files &files, const Json &config, bool strict) {
    if (!config.contains("packages") && !config.contains("dlc"))
        return;
    auto index = std::make_shared<MediaIndex>();
    for (auto key : {"packages", "dlc"}) {
        if (!config.contains(key))
            continue;
        const auto &list = config.at(key);
        check(list.is_array() && list.size() <= 32, "Invalid content list");
        for (const auto &item : list) {
            const string path = item.get<string>();
            if (string(key) == "packages") {
                mountMedia(files, *index, path, "");
                continue;
            }
            try {
                check(packagePath(path) && path.ends_with(".vea"), "Invalid DLC path");
                auto d = files.json(path);
                fields(d, {"format", "version", "game", "id", "package"}, path);
                const string id = d.at("id");
                check(d.at("format") == "Valkyrie DLC" && d.at("version") == 1 &&
                          d.at("game").is_string() && d.at("game") == config.value("canvas", config.value("saveId", string{})) &&
                          !d.at("game").get_ref<const string &>().empty() &&
                          !id.empty() && id.size() <= 48 &&
                          id.find_first_not_of("abcdefghijklmnopqrstuvwxyz0123456789_-") == string::npos,
                      path + ": incompatible DLC");
                const auto prefix = "dlc/" + id + "/";
                auto it = index->lower_bound(prefix);
                check(it == index->end() || !it->first.starts_with(prefix), "Duplicate DLC: " + id);
                mountMedia(files, *index, d.at("package"), prefix);
            } catch (const std::exception &e) {
                if (strict)
                    throw;
                SDL_Log("Skipping DLC %s: %s", path.c_str(), e.what());
            }
        }
    }
    files.media = index;
}
} // namespace valkyrie
