#pragma once
#include "world.hpp"
#include "font.hpp"
#include "canvas.hpp"
namespace valkyrie {
inline SDL_FRect choiceBox(size_t i, size_t total) {
    return {184, 440.f - 72.f * float(total - 1 - i), 912, 60};
}

struct IRenderer {
    virtual ~IRenderer() = default;
    virtual bool draw(World &w, const string &error, bool force = true) = 0;
};
struct SDL3Renderer final : IRenderer {
    SDL_Renderer *r;
    Font font;
    Canvas canvas;
    std::map<string, Texture> textures;
    std::vector<Layer> shown;
    string notice;
    Texture target{nullptr, SDL_DestroyTexture};
    int tallest, lines = 0;
    // The screen may turn or change size. A weak phone draws fewer points and enlarges the result.
    void fit() {
        int w = 0, h = 0;
        if (!SDL_GetRenderOutputSize(r, &w, &h) || w < 1 || h < 1) return;
        const int real = std::min(h, w * 9 / 16), next = std::min(real, tallest);
        if (next != lines) {
            lines = next;
            font.setDensity(lines / 720.f);
            canvas.setLines(lines);
            target.reset();
            if (real > lines * 5 / 4 && SDL_GetRendererName(r) != string("software"))
                target.reset(SDL_CreateTexture(r, SDL_PIXELFORMAT_RGBX32, SDL_TEXTUREACCESS_TARGET,
                                               lines * 16 / 9, lines));
            if (target) SDL_SetTextureBlendMode(target.get(), SDL_BLENDMODE_NONE);
        }
    }
    SDL3Renderer(SDL_Renderer *renderer, const Files &f, const Json &config, World &w, const Device &device = {})
        : r(renderer), font(r, f.read(config.at("font"), 8 << 20)), canvas(r, f, config, device),
          tallest(device.lines) {
        for (auto &[id, i] : w.images)
            textures.emplace(id, makeTexture(r, i.w, i.h, i.pixels.get()));
        SDL_SetRenderLogicalPresentation(r, 1280, 720, SDL_LOGICAL_PRESENTATION_LETTERBOX);
        SDL_SetRenderDrawBlendMode(r, SDL_BLENDMODE_BLEND);
        fit();
    }
    void paint(string hex, int alpha = 255) {
        auto rgb = std::stoul(hex, nullptr, 16);
        SDL_SetRenderDrawColor(r, rgb >> 16, (rgb >> 8) & 255, rgb & 255, alpha);
    }
    void panel(SDL_FRect box, string c, int alpha = 235) {
        paint(c, alpha);
        SDL_RenderFillRect(r, &box);
    }
    // Returns false when the picture would be the same as the one on the screen.
    bool draw(World &w, const string &error, bool force = true) override {
        if (!force && !w.app.empty() && error == notice && w.layers == shown) return false;
        notice = error;
        if (!w.app.empty()) shown = w.layers;
        fit();
        if (target) {
            SDL_SetRenderTarget(r, target.get());
            SDL_SetRenderLogicalPresentation(r, 1280, 720, SDL_LOGICAL_PRESENTATION_STRETCH);
            paintWorld(w, error);
            SDL_SetRenderTarget(r, nullptr);
            paint(w.clear);
            SDL_RenderClear(r);
            SDL_RenderTexture(r, target.get(), nullptr, nullptr);
        } else
            paintWorld(w, error);
        SDL_RenderPresent(r);
        return true;
    }
    void paintWorld(World &w, const string &error) {
        paint(w.clear);
        SDL_RenderClear(r);
        if (!w.background.empty())
            SDL_RenderTexture(r, textures.at(w.backgrounds.at(w.background)).get(), nullptr,
                              nullptr);
        Transform cam;
        for (auto e : w.registry.view<Camera>())
            cam = w.registry.get<Transform>(e);
        for (auto e : w.order) {
            auto s = w.registry.try_get<Sprite>(e);
            if (!s || !s->visible)
                continue;
            auto &p = w.registry.get<Transform>(e);
            SDL_FRect box{p.x - cam.x, p.y - cam.y, s->w, s->h};
            if (s->asset.empty())
                panel(box, s->color, 255);
            else
                SDL_RenderTexture(r, textures.at(s->asset).get(), nullptr, &box);
        }
        SDL_Color gold{255, 220, 149, 255}, white{250, 249, 255, 255};
        if (!w.message.empty()) {
            panel({60, 510, 1160, 175}, "10152e");
            panel({60, 510, 5, 175}, "ffdc95");
            font.print(w.speaker, {92, 522, 1070, 45}, 33, gold, false);
            font.print(w.message, {92, 570, 1070, 96}, 34, white, false);
        }
        for (size_t i = 0; i < w.choices.size(); ++i) {
            auto box = choiceBox(i, w.choices.size());
            panel(box, "202846");
            font.print(std::to_string(i + 1) + "   " + w.choices[i], box, 29, gold);
        }
        if (!w.hint.empty()) {
            panel({35, 26, 220, 65}, "10152e");
            font.print("ОЧКИ   /   " + std::to_string(w.score), {35, 26, 220, 65}, 26, gold);
        }
        if (!w.message.empty() && w.choices.empty())
            font.print("›", {1130, 578, 52, 55}, 40, gold);
        if (!w.hint.empty())
            font.print(w.hint, {310, 602, 660, 64}, 28, white);
        if (w.canSave) {
            panel({850, 16, 410, 56}, "10152e");
            font.print("Зберегти", {850, 16, 205, 56}, 26, gold);
            font.print("Завантажити", {1055, 16, 205, 56}, 26, white);
        }
        canvas.draw(font, w.layers);
        if (!error.empty()) {
            panel({0, 0, 1280, 110}, "5b1831");
            font.print(error, {20, 4, 1240, 100}, 26, white, false);
        }
    }
};
} // namespace valkyrie
