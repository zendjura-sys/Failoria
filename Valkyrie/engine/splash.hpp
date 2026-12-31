#pragma once
#include "render.hpp"

namespace valkyrie {
class Splash {
    SDL_Renderer *renderer;
    Texture logo;
    static float smooth(float value) {
        float t = std::clamp(value, 0.f, 1.f);
        return t * t * (3 - 2 * t);
    }

  public:
    Splash(SDL_Renderer *r, const Image &image)
        : renderer(r), logo(makeTexture(r, image.w, image.h, image.pixels.get())) {
        SDL_SetTextureScaleMode(logo.get(), SDL_SCALEMODE_LINEAR);
    }
    void draw(float seconds) {
        int width, height;
        check(SDL_GetCurrentRenderOutputSize(renderer, &width, &height), SDL_GetError());
        const float fade = smooth(seconds / .32f) * smooth((2.4f - seconds) / .4f);
        const float enter = smooth(seconds / .8f);
        const float size = std::min(width, height) * (.74f + .04f * enter);
        const SDL_FRect box{(width - size) / 2, (height - size) / 2, size, size};
        SDL_SetRenderDrawColor(renderer, Uint8(242 * fade), Uint8(245 * fade), Uint8(248 * fade), 255);
        SDL_RenderClear(renderer);
        SDL_SetTextureAlphaMod(logo.get(), Uint8(255 * smooth((seconds - .1f) / .42f) * fade));
        SDL_RenderTexture(renderer, logo.get(), nullptr, &box);
        SDL_RenderPresent(renderer);
    }
    bool play() {
        const auto start = SDL_GetTicksNS();
        constexpr Uint64 interval = SDL_NS_PER_SECOND / 60;
        for (;;) {
            SDL_Event e;
            while (SDL_PollEvent(&e)) {
                if (e.type == SDL_EVENT_QUIT)
                    return false;
                if (e.type == SDL_EVENT_MOUSE_BUTTON_DOWN ||
                    (e.type == SDL_EVENT_KEY_DOWN && !e.key.repeat))
                    return true;
            }
            const auto elapsed = SDL_GetTicksNS() - start;
            if (elapsed >= SDL_MS_TO_NS(2400))
                return true;
            draw(float(elapsed) / SDL_NS_PER_SECOND);
            const auto next = start + (elapsed / interval + 1) * interval;
            const auto now = SDL_GetTicksNS();
            if (next > now)
                SDL_DelayNS(next - now);
        }
    }
};
} // namespace valkyrie
