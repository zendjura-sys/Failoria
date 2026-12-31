#pragma once
#include "core.hpp"
#include <string_view>

namespace valkyrie {
// Unpadded base64url from the catalog. Never resolve a mod value as a filesystem path.
inline string mediaBytes(std::string_view text) {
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
