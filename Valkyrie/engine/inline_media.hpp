#pragma once
#include "core.hpp"
#include <string_view>

namespace valkyrie {
struct PackSlice {
    string hash;
    size_t offset = 0, length = 0;

    bool parse(std::string_view ref) {
        if (ref.size() < 69 || ref.front() != '@' || ref[65] != ':')
            return false;
        hash = ref.substr(1, 64);
        if (hash.find_first_not_of("0123456789abcdef") != string::npos)
            return false;
        auto end = ref.data() + ref.size();
        auto a = std::from_chars(ref.data() + 66, end, offset);
        if (a.ec != std::errc{} || a.ptr == end || *a.ptr != ':')
            return false;
        auto b = std::from_chars(a.ptr + 1, end, length);
        return b.ec == std::errc{} && b.ptr == end && length && length <= 524288 &&
               offset <= (128u << 20) - length;
    }

    string read(const fs::path &home) const {
        std::ifstream input(home / "mod-packs" / hash, std::ios::binary);
        string result(length, '\0');
        if (!input.seekg(offset) || !input.read(result.data(), length))
            return {};
        return result;
    }
};

// Unpadded base64url from the catalog. Never resolve a mod value as a filesystem path.
inline string mediaBytes(std::string_view text) {
    if (text.starts_with("@")) {
        PackSlice slice;
        if (!slice.parse(text))
            return {};
        std::unique_ptr<char, decltype(&SDL_free)> home(SDL_GetPrefPath("GCDEV", "failoria"), SDL_free);
        return home ? slice.read(utf8Path(home.get())) : string{};
    }
    constexpr std::string_view alphabet =
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    if (text.empty() || text.size() > 112640 || text.size() % 4 == 1)
        return {};
    string out;
    out.reserve(text.size() * 3 / 4);
    unsigned bits = 0, count = 0;
    for (char c : text) {
        auto digit = alphabet.find(c);
        if (digit == string::npos)
            return {};
        bits = (bits << 6) | unsigned(digit);
        count += 6;
        if (count >= 8) {
            count -= 8;
            out.push_back(char((bits >> count) & 255));
        }
    }
    if (bits & ((1u << count) - 1))
        return {};
    return out;
}
}
