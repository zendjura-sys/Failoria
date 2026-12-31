#pragma once
#define STB_TRUETYPE_IMPLEMENTATION
#include "stb_truetype.h"
namespace valkyrie {
using Texture = std::unique_ptr<SDL_Texture, decltype(&SDL_DestroyTexture)>;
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
struct Glyph {
    Texture ink{nullptr, SDL_DestroyTexture};
    int advance = 0, x = 0, y = 0;
};
struct Font {
    SDL_Renderer *r;
    string bytes;
    stbtt_fontinfo info{};
    std::map<std::pair<int, int>, Glyph> glyphs;
    bool gradient;
    Font(SDL_Renderer *renderer, string file, bool gold = false)
        : r(renderer), bytes(std::move(file)), gradient(gold) {
        check(stbtt_InitFont(&info, reinterpret_cast<const unsigned char *>(bytes.data()), 0),
              "Invalid font");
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
            for (int i = 0; i < w * h; ++i) {
                pixels[4 * i + 3] = bmp[i];
                if (gradient) {
                    float t = float(i / w) / h;
                    pixels[4 * i] = Uint8(255 - 20 * t);
                    pixels[4 * i + 1] = Uint8(240 - 48 * t);
                    pixels[4 * i + 2] = Uint8(196 - 70 * t);
                }
            }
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
    // Fit one line of lettering to the bounds supplied by the localized layout.
    void inscription(const string &text, SDL_FRect box, int size, SDL_Color color) {
        float scale = box.w / std::max(1, width(text, size));
        float x = box.x;
        auto p = text.c_str();
        while (*p) {
            auto &g = glyph(SDL_StepUTF8(&p, nullptr), size);
            if (g.ink) {
                SDL_SetTextureColorMod(g.ink.get(), color.r, color.g, color.b);
                SDL_SetTextureAlphaMod(g.ink.get(), color.a);
                SDL_FRect dest{x + scale * g.x, box.y + box.h + g.y,
                               scale * g.ink->w, float(g.ink->h)};
                SDL_RenderTexture(r, g.ink.get(), nullptr, &dest);
            }
            x += g.advance * scale;
        }
    }
    void print(const string &str, SDL_FRect box, int size, SDL_Color color, bool center = true, bool top = false) {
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
        if (size > 15 && (size * 1.14f * lines.size() > box.h ||
                          std::any_of(lines.begin(), lines.end(),
                                      [&](auto &l) { return width(l, size) > box.w; }))) {
            print(str, box, size - 2, color, center, top);
            return;
        }
        float y = box.y + size * .79f + (top ? 4.f : (box.h - size * 1.14f * lines.size()) * .5f);
        for (auto &line : lines) {
            float left = box.x + (center ? (box.w - width(line, size)) * .5f : 0.f);
            auto p = line.c_str();
            while (*p) {
                auto &g = glyph(SDL_StepUTF8(&p, nullptr), size);
                if (g.ink) {
                    SDL_SetTextureColorMod(g.ink.get(), color.r, color.g, color.b);
                    SDL_SetTextureAlphaMod(g.ink.get(), color.a);
                    SDL_FRect dst{left + g.x, y + g.y, float(g.ink->w), float(g.ink->h)};
                    SDL_RenderTexture(r, g.ink.get(), nullptr, &dst);
                }
                left += g.advance;
            }
            y += size * 1.14f;
        }
    }
};
} // namespace valkyrie
