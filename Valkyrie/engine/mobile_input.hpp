#pragma once
#include <SDL3/SDL.h>
#include <atomic>
#include <string>

namespace valkyrie {
struct Input {
    bool pressed = false;
    float x = 0, y = 0;
    int choice = 0;
    bool left = false, right = false, touch = false;
    std::string text{}, key{};

    // SDL also delivers the primary Android finger as a mouse. Preserve the
    // first down position until the fixed simulation step consumes it.
    bool pointer(SDL_Renderer *renderer, SDL_Event event) {
        if (touch || key == "back" || !SDL_ConvertEventToRenderCoordinates(renderer, &event))
            return false;
        if (event.type == SDL_EVENT_MOUSE_MOTION) {
            x = event.motion.x;
            y = event.motion.y;
            return false;
        }
        const auto &b = event.button;
        if (b.button != SDL_BUTTON_LEFT || !(b.x >= 0 && b.y >= 0 && b.x < 1280 && b.y < 720))
            return false;
        x = b.x;
        y = b.y;
        pressed = touch = true;
        return true;
    }
};

// Android blocks inside SDL's event pump. Lifecycle notifications bypass
// SDL_PollEvent, so the watch only signals the main thread to reset timing.
class ResumeWatch {
    std::atomic<bool> resumed{false};
    static bool SDLCALL watch(void *data, SDL_Event *event) {
        if (event->type == SDL_EVENT_DID_ENTER_FOREGROUND)
            static_cast<ResumeWatch *>(data)->resumed.store(true);
        return true;
    }

  public:
    ResumeWatch() = default;
    ResumeWatch(const ResumeWatch &) = delete;
    bool install() { return SDL_AddEventWatch(watch, this); }
    ~ResumeWatch() { SDL_RemoveEventWatch(watch, this); }
    void sync(Input &input, Uint64 &last, double &pending) {
        if (resumed.exchange(false)) {
            input = {};
            pending = 0;
            last = SDL_GetTicksNS();
        }
    }
};
} // namespace valkyrie
