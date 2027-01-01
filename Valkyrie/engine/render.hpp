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
    std::vector<Light> oldLights; // The light of what is shown.
    std::array<float, 3> oldAmbient{1, 1, 1};
    string notice;
    Texture target{nullptr, SDL_DestroyTexture};
    Texture before{nullptr, SDL_DestroyTexture}, after{nullptr, SDL_DestroyTexture}, mosaic{nullptr, SDL_DestroyTexture};
    int transition = 0;
    Texture sheet(int w, int h) {
        Texture t(SDL_CreateTexture(r, SDL_PIXELFORMAT_RGBX32, SDL_TEXTUREACCESS_TARGET, w, h), SDL_DestroyTexture);
        if (t) SDL_SetTextureBlendMode(t.get(), SDL_BLENDMODE_BLEND);
        return t;
    }
    // Draws into a picture of our own instead of the screen.
    template <class F> void onto(SDL_Texture *t, F paintIt) {
        auto home = SDL_GetRenderTarget(r);
        SDL_SetRenderTarget(r, t);
        SDL_SetRenderLogicalPresentation(r, 1280, 720, SDL_LOGICAL_PRESENTATION_STRETCH);
        paintIt();
        SDL_SetRenderTarget(r, home);
    }
    // Lays the picture of the old scene over the new one.
    void melt(const Transition &t) {
        const float k = t.progress();
        const SDL_FRect whole{0, 0, 1280, 720};
        auto put = [&](SDL_Texture *picture, SDL_FRect at, float alpha) {
            SDL_SetTextureAlphaModFloat(picture, alpha);
            SDL_RenderTexture(r, picture, nullptr, &at);
        };
        if (t.kind == Transition::fade) {
            if (k < .5f) put(before.get(), whole, 1);
            SDL_SetRenderDrawColor(r, Uint8(t.color >> 24), Uint8(t.color >> 16), Uint8(t.color >> 8),
                                   Uint8(255 * (1 - std::abs(2 * k - 1))));
            SDL_RenderFillRect(r, &whole);
        } else if (t.kind == Transition::zoom) {
            const float s = 1 + k * .6f;
            put(before.get(), {640 - 640 * s, 360 - 360 * s, 1280 * s, 720 * s}, 1 - k);
        } else if (t.kind == Transition::push && after) {
            const float a = t.angle * SDL_PI_F / 180, dx = std::cos(a) * 1280, dy = std::sin(a) * 720;
            put(before.get(), {-dx * k, -dy * k, 1280, 720}, 1);
            put(after.get(), {dx * (1 - k), dy * (1 - k), 1280, 720}, 1);
        } else if (t.kind == Transition::pixels && after && mosaic) {
            const float depth = 1 - std::abs(2 * k - 1);
            const int w = std::max(16, int(320 * std::pow(.06f, depth))), h = std::max(9, w * 9 / 16);
            const SDL_FRect part{0, 0, float(w), float(h)};
            auto source = k < .5f ? before.get() : after.get();
            auto home = SDL_GetRenderTarget(r);
            SDL_SetRenderTarget(r, mosaic.get());
            SDL_SetTextureAlphaModFloat(source, 1);
            SDL_RenderTexture(r, source, nullptr, &part);
            SDL_SetRenderTarget(r, home);
            SDL_SetTextureAlphaModFloat(mosaic.get(), std::min(1.f, depth * 6));
            if (k < .5f) put(source, whole, 1);
            SDL_RenderTexture(r, mosaic.get(), &part, &whole);
        } else {
            // A net of points, each with its own moment: any shape of melting in one draw call.
            constexpr int cols = 64, rows = 36;
            std::vector<SDL_Vertex> points;
            std::vector<int> order;
            points.reserve((cols + 1) * (rows + 1));
            for (int y = 0; y <= rows; ++y)
                for (int x = 0; x <= cols; ++x) {
                    const float u = float(x) / cols, v = float(y) / rows;
                    points.push_back({{u * 1280, v * 720}, {1, 1, 1, t.left(u, v)}, {u, v}});
                }
            for (int y = 0; y < rows; ++y)
                for (int x = 0; x < cols; ++x) {
                    const int i = y * (cols + 1) + x;
                    for (int n : {i, i + 1, i + cols + 2, i, i + cols + 2, i + cols + 1}) order.push_back(n);
                }
            SDL_SetTextureAlphaMod(before.get(), 255);
            SDL_RenderGeometry(r, before.get(), points.data(), int(points.size()), order.data(), int(order.size()));
        }
    }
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
        auto &t = w.stage.transition;
        if (!force && !t.active() && !melting && !w.app.empty() && error == notice && w.layers == shown) return false;
        fit();
        if (t.active() && t.id != transition) {
            transition = t.id;
            if (shown.empty()) t.elapsed = t.frames; // Nothing was on the screen yet.
            else {
                const int width = lines * 16 / 9;
                if (!before || before->h != lines) before = sheet(width, lines), after.reset();
                if (before) {
                    auto swapLight = [&] {
                        std::swap(w.stage.lights, oldLights);
                        std::swap(w.stage.ambient, oldAmbient);
                    };
                    swapLight();
                    onto(before.get(), [&] {
                        paint(w.clear);
                        SDL_RenderClear(r);
                        canvas.draw(font, shown, w.stage);
                    });
                    swapLight();
                }
                else t.elapsed = t.frames;
                if (t.kind == Transition::push || t.kind == Transition::pixels) {
                    if (!after) after = sheet(width, lines);
                    if (!mosaic && (mosaic = sheet(320, 180))) SDL_SetTextureScaleMode(mosaic.get(), SDL_SCALEMODE_NEAREST);
                }
            }
        }
        melting = t.active();
        notice = error;
        if (!w.app.empty()) {
            shown = w.layers;
            oldLights = w.stage.lights;
            oldAmbient = w.stage.ambient;
        }
        if (melting && (t.kind == Transition::push || t.kind == Transition::pixels) && after)
            onto(after.get(), [&] { paintWorld(w, error); });
        if (target) {
            SDL_SetRenderTarget(r, target.get());
            SDL_SetRenderLogicalPresentation(r, 1280, 720, SDL_LOGICAL_PRESENTATION_STRETCH);
            paintWorld(w, error);
            if (melting) melt(t);
            SDL_SetRenderTarget(r, nullptr);
            surround(w);
            SDL_RenderTexture(r, target.get(), nullptr, nullptr);
        } else {
            surround(w);
            paintWorld(w, error, false);
            if (melting) melt(t);
        }
        // SDL paints black bars beside a fitted picture; ours are already filled.
        SDL_FlushRenderer(r);
        SDL_SetRenderLogicalPresentation(r, 0, 0, SDL_LOGICAL_PRESENTATION_DISABLED);
        SDL_RenderPresent(r);
        SDL_SetRenderLogicalPresentation(r, 1280, 720, SDL_LOGICAL_PRESENTATION_LETTERBOX);
        return true;
    }
    bool melting = false;
    // A phone is wider than 16:9. Its sides continue the scene, soft and dark, instead of black bars.
    void surround(World &w) {
        paint(w.clear);
        SDL_RenderClear(r);
        int width = 0, height = 0;
        if (w.app.empty() || !SDL_GetRenderOutputSize(r, &width, &height)) return;
        const float s = std::min(width / 1280.f, height / 720.f);
        if (width - 1280 * s < 8 && height - 720 * s < 8) return;
        auto t = canvas.surroundings(w.layers);
        if (!t) return;
        SDL_FlushRenderer(r); // SDL 3.2.10 on GLES2 forgets a change of the viewport inside one batch.
        SDL_SetRenderLogicalPresentation(r, 0, 0, SDL_LOGICAL_PRESENTATION_DISABLED);
        const float k = std::max(width / 1280.f, height / 720.f);
        const SDL_FRect at{(width - 1280 * k) / 2, (height - 720 * k) / 2, 1280 * k, 720 * k};
        SDL_SetTextureColorMod(t, 145, 145, 145);
        SDL_SetTextureAlphaMod(t, 255);
        SDL_RenderTexture(r, t, nullptr, &at);
        SDL_FlushRenderer(r);
        SDL_SetRenderLogicalPresentation(r, 1280, 720, SDL_LOGICAL_PRESENTATION_LETTERBOX);
    }
    void paintWorld(World &w, const string &error, bool clean = true) {
        if (clean) {
            paint(w.clear);
            SDL_RenderClear(r);
        } else if (!w.app.empty()) {
            panel({0, 0, 1280, 720}, w.clear, 255);
        }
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
        canvas.draw(font, w.layers, w.stage);
        if (!error.empty()) {
            panel({0, 0, 1280, 110}, "5b1831");
            font.print(error, {20, 4, 1240, 100}, 26, white, false);
        }
    }
};
} // namespace valkyrie
