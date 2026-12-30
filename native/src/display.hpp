#pragma once
#include <SDL3/SDL.h>
#include <memory>
#include <unordered_map>
#include <functional>
#define STB_IMAGE_IMPLEMENTATION
#define STBI_ONLY_PNG
#define STBI_ONLY_JPEG
#include "stb_image.h"
#define STB_TRUETYPE_IMPLEMENTATION
#include "stb_truetype.h"

namespace gc {
using Texture = std::unique_ptr<SDL_Texture, decltype(&SDL_DestroyTexture)>;
inline string read(const string &file) {
    size_t count = 0;
    std::unique_ptr<void, decltype(&SDL_free)> p(SDL_LoadFile(file.c_str(), &count), SDL_free);
    if (!p)
        throw std::runtime_error("Cannot read " + file);
    return {static_cast<char *>(p.get()), count};
}
inline string asset(const string &name) {
#ifdef __ANDROID__
    return "assets/" + name;
#else
    return string(SDL_GetBasePath()) + "assets/" + name;
#endif
}
inline Texture makeTexture(SDL_Renderer *renderer, int w, int h, void *pixels) {
    auto surface = SDL_CreateSurfaceFrom(w, h, SDL_PIXELFORMAT_RGBA32, pixels, w * 4);
    if (!surface)
        throw std::runtime_error(SDL_GetError());
    Texture t(SDL_CreateTextureFromSurface(renderer, surface), SDL_DestroyTexture);
    SDL_DestroySurface(surface);
    if (!t)
        throw std::runtime_error(SDL_GetError());
    SDL_SetTextureBlendMode(t.get(), SDL_BLENDMODE_BLEND);
    return t;
}
inline Texture image(SDL_Renderer *r, const string &name) {
    auto bytes = read(asset(name));
    int w, h;
    std::unique_ptr<stbi_uc, decltype(&stbi_image_free)> pixels(
        stbi_load_from_memory(reinterpret_cast<const stbi_uc *>(bytes.data()), int(bytes.size()), &w, &h,
                              nullptr, 4),
        stbi_image_free);
    if (!pixels)
        throw std::runtime_error("Image: " + name);
    return makeTexture(r, w, h, pixels.get());
}
struct Glyph {
    Texture ink{nullptr, SDL_DestroyTexture};
    int advance = 0, x = 0, y = 0;
};
struct Font {
    SDL_Renderer *r;
    string bytes;
    stbtt_fontinfo info{};
    std::map<std::pair<int, int>, Glyph> glyphs;
    Font(SDL_Renderer *renderer, string file) : r(renderer), bytes(read(asset(file))) {
        require(stbtt_InitFont(&info, reinterpret_cast<const unsigned char *>(bytes.data()), 0));
    }
    Glyph &glyph(int code, int size) {
        auto key = std::make_pair(code, size);
        auto found = glyphs.find(key);
        if (found != glyphs.end())
            return found->second;
        Glyph g;
        float scale = stbtt_ScaleForPixelHeight(&info, float(size));
        int advance, w, h;
        stbtt_GetCodepointHMetrics(&info, code, &advance, nullptr);
        g.advance = SDL_max(1, int(advance * scale + 0.5f));
        auto bmp = stbtt_GetCodepointBitmap(&info, scale, scale, code, &w, &h, &g.x, &g.y);
        if (bmp) {
            std::vector<uint8_t> pixels(w * h * 4, 255);
            for (int i = 0; i < w * h; ++i)
                pixels[4 * i + 3] = bmp[i];
            stbtt_FreeBitmap(bmp, nullptr);
            g.ink = makeTexture(r, w, h, pixels.data());
        }
        return glyphs.emplace(key, std::move(g)).first->second;
    }
    int width(const string &str, int size) {
        int total = 0;
        const char *p = str.c_str();
        while (*p)
            total += glyph(SDL_StepUTF8(&p, nullptr), size).advance;
        return total;
    }
    void print(const string &str, SDL_FRect box, int size, SDL_Color color, bool center = true) {
        std::vector<string> lines(1);
        int x = 0;
        for (size_t i = 0; i < str.size();) {
            auto j = str.find(' ', i);
            string word = str.substr(i, j - i);
            int w = width(word, size);
            if (x && x + width(" ", size) + w > box.w) {
                lines.emplace_back();
                x = 0;
            }
            if (x) {
                lines.back() += " ";
                x += width(" ", size);
            }
            lines.back() += word;
            x += w;
            if (j == string::npos)
                break;
            i = j + 1;
        }
        if (size > 15 &&
            (size * 1.14f * lines.size() > box.h ||
             std::any_of(lines.begin(), lines.end(), [&](auto &l) { return width(l, size) > box.w; }))) {
            print(str, box, size - 2, color, center);
            return;
        }
        float y = box.y + size * .79f + (box.h - size * 1.14f * lines.size()) * .5f;
        for (auto &line : lines) {
            float left = box.x + (center ? (box.w - width(line, size)) * .5f : 0.f);
            auto p = line.c_str();
            while (*p) {
                auto &g = glyph(SDL_StepUTF8(&p, nullptr), size);
                if (g.ink) {
                    SDL_SetTextureColorMod(g.ink.get(), color.r, color.g, color.b);
                    SDL_FRect dst{left + g.x, y + g.y, float(g.ink->w), float(g.ink->h)};
                    SDL_RenderTexture(r, g.ink.get(), nullptr, &dst);
                }
                left += g.advance;
            }
            y += size * 1.14f;
        }
    }
};
} // namespace gc
