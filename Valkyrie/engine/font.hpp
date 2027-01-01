#pragma once
#define STB_TRUETYPE_IMPLEMENTATION
#include "stb_truetype.h"
#include <cmath>
#include <unordered_map>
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
    SDL_Texture *ink = nullptr; // The page it is drawn on.
    SDL_FRect source{};
    float x = 0, y = 0, w = 0, h = 0;
    int advance = 0;
};
struct Font {
    SDL_Renderer *r;
    string bytes;
    stbtt_fontinfo info{};
    std::unordered_map<Uint64, Glyph> glyphs;
    bool gradient;
    // Letters share pages, so a line of text is one draw call instead of one per letter.
    static constexpr int side = 1024;
    std::vector<Texture> pages;
    int penX = 0, penY = 0, row = side;
    float density = 1; // Screen pixels per unit of the 1280×720 canvas.
    Font(SDL_Renderer *renderer, string file, bool gold = false)
        : r(renderer), bytes(std::move(file)), gradient(gold) {
        check(stbtt_InitFont(&info, reinterpret_cast<const unsigned char *>(bytes.data()), 0),
              "Invalid font");
    }
    // Letters are made for the real screen: sharp on a large one, small on a weak phone.
    void setDensity(float value) {
        value = std::clamp(std::round(value * 4) / 4, 1.f, 3.f);
        if (value == density) return;
        density = value;
        glyphs.clear();
        pages.clear();
        row = side;
        penX = penY = 0;
    }
    SDL_Texture *place(int w, int h, const void *pixels, SDL_FRect &at) {
        if (penX + w + 1 > side) {
            penX = 0;
            penY += row;
            row = 0;
        }
        if (pages.empty() || penY + h + 1 > side) {
            Texture page(SDL_CreateTexture(r, SDL_PIXELFORMAT_RGBA32, SDL_TEXTUREACCESS_STATIC, side, side),
                         SDL_DestroyTexture);
            check(bool(page), SDL_GetError());
            const std::vector<Uint8> empty(size_t(side) * side * 4);
            SDL_UpdateTexture(page.get(), nullptr, empty.data(), side * 4);
            SDL_SetTextureBlendMode(page.get(), SDL_BLENDMODE_BLEND);
            pages.push_back(std::move(page));
            penX = penY = row = 0;
        }
        const SDL_Rect box{penX, penY, w, h};
        check(SDL_UpdateTexture(pages.back().get(), &box, pixels, w * 4), SDL_GetError());
        at = {float(penX), float(penY), float(w), float(h)};
        penX += w + 1;
        row = std::max(row, h + 1);
        return pages.back().get();
    }
    const Glyph &glyph(int code, int size) {
        const auto key = Uint64(Uint32(code)) << 32 | Uint32(size);
        auto found = glyphs.find(key);
        if (found != glyphs.end())
            return found->second;
        Glyph g;
        float scale = stbtt_ScaleForPixelHeight(&info, float(size));
        int advance, w, h, left, top;
        stbtt_GetCodepointHMetrics(&info, code, &advance, nullptr);
        g.advance = SDL_max(1, int(advance * scale + 0.5f));
        scale *= density;
        auto bmp = stbtt_GetCodepointBitmap(&info, scale, scale, code, &w, &h, &left, &top);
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
            if (w < side && h < side)
                g.ink = place(w, h, pixels.data(), g.source);
            g.x = left / density;
            g.y = top / density;
            g.w = w / density;
            g.h = h / density;
        }
        return glyphs.emplace(key, g).first->second;
    }
    void stamp(const Glyph &g, const SDL_FRect &dest, SDL_Color color) {
        SDL_SetTextureColorMod(g.ink, color.r, color.g, color.b);
        SDL_SetTextureAlphaMod(g.ink, color.a);
        SDL_RenderTexture(r, g.ink, &g.source, &dest);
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
            const auto &g = glyph(SDL_StepUTF8(&p, nullptr), size);
            if (g.ink) {
                stamp(g, {x + scale * g.x, box.y + box.h + g.y, scale * g.w, g.h}, color);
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
                const auto &g = glyph(SDL_StepUTF8(&p, nullptr), size);
                if (g.ink) {
                    stamp(g, {left + g.x, y + g.y, g.w, g.h}, color);
                }
                left += g.advance;
            }
            y += size * 1.14f;
        }
    }
};
} // namespace valkyrie
