#pragma once
#include "render.hpp"

namespace valkyrie {
class Splash {
    SDL_Renderer *renderer;
    Texture logo;
    std::vector<Texture> branding;
    static float smooth(float value) {
        float t = std::clamp(value, 0.f, 1.f);
        return t * t * (3 - 2 * t);
    }

  public:
    Splash(SDL_Renderer *r, const Image &image, const Files *poster=nullptr)
        : renderer(r), logo(makeTexture(r, image.w, image.h, image.pixels.get())) {
        SDL_SetTextureScaleMode(logo.get(), SDL_SCALEMODE_LINEAR);
        if (poster) {
            // The original engine mark uses dark ink on a light splash.
            // Use the same alpha mask in ivory against the evening poster.
            std::vector<Uint8> ink(size_t(image.w)*image.h*4);
            for (size_t i=0;i<ink.size();i+=4) {
                ink[i]=255; ink[i+1]=228; ink[i+2]=165; ink[i+3]=image.pixels.get()[i+3];
            }
            logo=makeTexture(r,image.w,image.h,ink.data());
            for (auto path:{"images/cover.jpg","gui/title/failoria.png","gui/title/gcdev.png"}) {
                Image asset(*poster,path);
                branding.push_back(makeTexture(r,asset.w,asset.h,asset.pixels.get()));
            }
        }
    }
    void draw(float seconds) {
        int width, height;
        check(SDL_GetCurrentRenderOutputSize(renderer, &width, &height), SDL_GetError());
        const float fade = smooth(seconds / .32f) * smooth((2.4f - seconds) / .4f);
        if (!branding.empty()) {
            SDL_SetRenderDrawColor(renderer,0,0,0,255);
            SDL_RenderClear(renderer);
            const float scale=std::min(width/1280.f,height/720.f);
            auto draw=[&](SDL_Texture *texture,float x,float y,float w,float h,float light) {
                SDL_FRect rect{(width-1280*scale)/2+x*scale,(height-720*scale)/2+y*scale,w*scale,h*scale};
                SDL_SetTextureAlphaMod(texture,Uint8(255*fade*light));
                SDL_RenderTexture(renderer,texture,nullptr,&rect);
            };
            draw(branding[0].get(),0,0,1280,720,.44f);
            draw(branding[1].get(),274,126,732,245,1);
            SDL_SetTextureBlendMode(logo.get(),SDL_BLENDMODE_BLEND);
            draw(logo.get(),411,395,193,193,1);
            draw(branding[2].get(),653,371,241,241,1);
            SDL_RenderPresent(renderer);
            return;
        }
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
