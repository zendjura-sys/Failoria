#pragma once
#include <webp/decode.h>
#include <list>
#include "inline_media.hpp"
namespace valkyrie {
class Canvas {
    struct Cached {
        string path;
        Texture texture;
        size_t bytes;
    };
    SDL_Renderer *r;
    Files files;
    std::unique_ptr<Font> title, menu;
    std::list<Cached> cache;
    size_t used = 0;
    SDL_Texture *get(const string &path) {
        auto pos = std::find_if(cache.begin(), cache.end(),
                                [&](const Cached &item) { return item.path == path; });
        if (pos != cache.end()) {
            cache.splice(cache.begin(), cache, pos);
            return cache.front().texture.get();
        }
        Texture tex(nullptr, SDL_DestroyTexture);
        const bool embedded = path.starts_with("webp:");
        if (embedded || path.ends_with(".webp")) {
            auto data = embedded ? mediaBytes(std::string_view(path).substr(5))
                                 : files.read(path, 16 << 20);
            auto bytes = reinterpret_cast<const uint8_t *>(data.data());
            int w, h;
            const bool valid = WebPGetInfo(bytes, data.size(), &w, &h);
            if (embedded) {
                if (!valid || w > 1280 || h > 720)
                    return nullptr;
            } else {
                check(valid && w <= 4096 && h <= 4096, "Bad WebP: " + path);
            }
            std::unique_ptr<uint8_t, decltype(&WebPFree)> rgba(
                WebPDecodeRGBA(bytes, data.size(), &w, &h), WebPFree);
            if (embedded && !rgba)
                return nullptr;
            if (!rgba) throw std::runtime_error("WebP decode failed: " + path);
            tex = makeTexture(r, w, h, rgba.get());
        } else {
            Image i(files, path);
            tex = makeTexture(r, i.w, i.h, i.pixels.get());
        }
        auto size = size_t(tex->w) * tex->h * 4;
        while (!cache.empty() && used + size > (72u << 20)) {
            used -= cache.back().bytes;
            cache.pop_back();
        }
        used += size;
        cache.push_front({path, std::move(tex), size});
        return cache.front().texture.get();
    }

  public:
    Canvas(SDL_Renderer *renderer, const Files &f, const Json &config) : r(renderer), files(f) {
        if (config.contains("menuFont"))
            menu = std::make_unique<Font>(r, files.read(config.at("menuFont"), 8 << 20), true);
        if (config.contains("titleFont"))
            title = std::make_unique<Font>(r, files.read(config.at("titleFont"), 8 << 20));
    }
    void setDlc(const std::shared_ptr<const MediaIndex> &next) {
        if (files.dlc == next) return;
        for (auto it = cache.begin(); it != cache.end();) {
            if (it->path.starts_with("dlc/")) {
                used -= it->bytes;
                it = cache.erase(it);
            } else ++it;
        }
        files.dlc = next;
    }
    void draw(Font &font, const std::vector<Layer> &layers) {
        for (auto &l : layers) {
            auto dest = l.box;
            if (l.type == "frame" || l.type == "plate") {
                auto t = get(l.data);
                if (!t) continue;
                SDL_SetTextureAlphaMod(t, l.color.a);
                const bool plate = l.type == "plate";
                float sw = plate ? 80 : 100, sh = plate ? 40 : 100;
                float dw = std::min(dest.w / 2, sw * .66f), dh = std::min(dest.h / 2, sh * .66f);
                float a[] = {0, sw, t->w - sw, float(t->w)}, b[] = {0, sh, t->h - sh, float(t->h)};
                float x[] = {dest.x, dest.x + dw, dest.x + dest.w - dw, dest.x + dest.w};
                float y[] = {dest.y, dest.y + dh, dest.y + dest.h - dh, dest.y + dest.h};
                for (int i = 0; i < 3; i++)
                    for (int j = 0; j < 3; j++) {
                        SDL_FRect src{a[i], b[j], a[i + 1] - a[i], b[j + 1] - b[j]},
                            dst{x[i], y[j], x[i + 1] - x[i], y[j + 1] - y[j]};
                        SDL_RenderTexture(r, t, &src, &dst);
                    }
            } else if (l.type == "image" || l.type == "actor") {
                auto t = get(l.data);
                if (!t) continue;
                SDL_SetTextureColorMod(t, l.color.r, l.color.g, l.color.b);
                SDL_SetTextureAlphaMod(t, l.color.a);
                if (l.type == "actor") {
                    // A positive width limits the sprite without stretching the image.
                    if (dest.w > 0)
                        dest.h = std::min(dest.h, dest.w * t->h / t->w);
                    dest.w = t->w * dest.h / t->h;
                    dest.x -= dest.w / 2;
                    dest.y -= dest.h;
                }
                if (l.flipX || l.angle != 0)
                    SDL_RenderTextureRotated(r, t, nullptr, &dest, l.angle, nullptr,
                                             l.flipX ? SDL_FLIP_HORIZONTAL : SDL_FLIP_NONE);
                else
                    SDL_RenderTexture(r, t, nullptr, &dest);
            } else if (l.type == "box" || l.type == "line") {
                SDL_SetRenderDrawColor(r, l.color.r, l.color.g, l.color.b, l.color.a);
                if (l.type == "box")
                    SDL_RenderFillRect(r, &dest);
                else
                    SDL_RenderRect(r, &dest);
            } else {
                if (menu && l.type == "inscription") {
                    menu->inscription(l.data, dest, l.size, l.color);
                    continue;
                }
                if (menu && l.type == "menuText") {
                    menu->print(l.data, dest, l.size, l.color);
                    continue;
                }
                auto &face = title && l.type.starts_with("title") ? *title : font;
                face.print(l.data, dest, l.size, l.color, !l.type.ends_with("Left"), l.type == "dialogueLeft");
            }
        }
    }
};
} // namespace valkyrie
