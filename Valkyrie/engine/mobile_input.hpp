#pragma once
#include <SDL3/SDL.h>
#include <atomic>
#include <map>
#include <string>

namespace valkyrie {
struct Input {
    bool pressed = false;
    float x = 0, y = 0;
    int choice = 0;
    bool left = false, right = false, touch = false;
    std::string text{}, key{};
    float stickX = 0, stickY = 0;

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

// Any controller that SDL knows. Its buttons mean the same as the keys of the interface.
class Gamepads {
    std::map<SDL_JoystickID, SDL_Gamepad *> pads;

  public:
    Gamepads() {
        // Without this Android asks for a Bluetooth permission; the system reports controllers anyway.
        SDL_SetHint(SDL_HINT_JOYSTICK_HIDAPI, "0");
        if (!SDL_InitSubSystem(SDL_INIT_GAMEPAD)) SDL_Log("Gamepads: %s", SDL_GetError());
    }
    Gamepads(const Gamepads &) = delete;
    ~Gamepads() {
        for (auto &[id, pad] : pads) SDL_CloseGamepad(pad);
        SDL_QuitSubSystem(SDL_INIT_GAMEPAD);
    }
    float axis(SDL_GamepadAxis which) const {
        float best = 0;
        for (auto &[id, pad] : pads) {
            const float v = SDL_GetGamepadAxis(pad, which) / 32767.f;
            if (SDL_fabsf(v) > SDL_fabsf(best)) best = v;
        }
        return SDL_fabsf(best) < .15f ? 0 : best;
    }
    bool take(const SDL_Event &e, Input &input) {
        if (e.type == SDL_EVENT_GAMEPAD_ADDED) {
            if (auto pad = SDL_OpenGamepad(e.gdevice.which)) pads[e.gdevice.which] = pad;
            return true;
        }
        if (e.type == SDL_EVENT_GAMEPAD_REMOVED) {
            if (auto it = pads.find(e.gdevice.which); it != pads.end()) {
                SDL_CloseGamepad(it->second);
                pads.erase(it);
            }
            return true;
        }
        if (e.type != SDL_EVENT_GAMEPAD_BUTTON_DOWN) return false;
        switch (e.gbutton.button) {
        case SDL_GAMEPAD_BUTTON_SOUTH: input.pressed = true; break;
        case SDL_GAMEPAD_BUTTON_EAST:
        case SDL_GAMEPAD_BUTTON_START: input.key = "back"; break;
        case SDL_GAMEPAD_BUTTON_DPAD_UP:
        case SDL_GAMEPAD_BUTTON_DPAD_LEFT: input.key = "up"; break;
        case SDL_GAMEPAD_BUTTON_DPAD_DOWN:
        case SDL_GAMEPAD_BUTTON_DPAD_RIGHT: input.key = "down"; break;
        default: input.key = "pad" + std::to_string(int(e.gbutton.button)); break;
        }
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
