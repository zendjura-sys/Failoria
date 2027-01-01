#include "mobile_input.hpp"
#include <cstdio>

#define VERIFY(condition)                                                                          \
    if (!(condition)) {                                                                            \
        std::fprintf(stderr, "%s failed at line %d: %s\n", #condition, __LINE__, SDL_GetError());   \
        return 1;                                                                                  \
    }

int main() {
    VERIFY(SDL_Init(SDL_INIT_VIDEO))
    SDL_Window *window = nullptr;
    SDL_Renderer *renderer = nullptr;
    VERIFY(SDL_CreateWindowAndRenderer("test", 1600, 720, 0, &window, &renderer))
    VERIFY(SDL_SetRenderLogicalPresentation(renderer, 1280, 720, SDL_LOGICAL_PRESENTATION_LETTERBOX))
    valkyrie::Input in;
    SDL_Event tap{};
    tap.type = SDL_EVENT_MOUSE_BUTTON_DOWN;
    tap.button.windowID = SDL_GetWindowID(window);
    tap.button.which = SDL_TOUCH_MOUSEID;
    tap.button.button = SDL_BUTTON_LEFT;
    tap.button.y = 360;
    for (int x : {159, 1440}) {
        tap.button.x = float(x);
        VERIFY(!in.pointer(renderer, tap) && !in.pressed)
    }
    tap.button.x = 800;
    VERIFY(in.pointer(renderer, tap) && in.touch && in.x == 640 && in.y == 360)
    SDL_Event move{};
    move.type = SDL_EVENT_MOUSE_MOTION;
    move.motion.windowID = SDL_GetWindowID(window);
    move.motion.x = 400;
    tap.button.x = 350;
    VERIFY(!in.pointer(renderer, move) && !in.pointer(renderer, tap) && in.x == 640)
    {
        valkyrie::ResumeWatch resume;
        VERIFY(resume.install())
        Uint64 last = 0;
        double pending = 0.01;
        SDL_Event event{};
        event.type = SDL_EVENT_DID_ENTER_FOREGROUND;
        VERIFY(SDL_PushEvent(&event))
        resume.sync(in, last, pending);
        VERIFY(!in.pressed && !in.touch && last > 0 && pending == 0)
        VERIFY(in.pointer(renderer, tap) && in.x == 190)
        resume.sync(in, last, pending);
        VERIFY(in.touch)
    }
    {
        valkyrie::Gamepads pads;
        SDL_Event button{};
        button.type = SDL_EVENT_GAMEPAD_BUTTON_DOWN;
        in = {};
        button.gbutton.button = SDL_GAMEPAD_BUTTON_SOUTH;
        VERIFY(pads.take(button, in) && in.pressed)
        for (auto [which, key] : {std::pair{SDL_GAMEPAD_BUTTON_EAST, "back"}, {SDL_GAMEPAD_BUTTON_DPAD_DOWN, "down"},
                                  {SDL_GAMEPAD_BUTTON_DPAD_UP, "up"}, {SDL_GAMEPAD_BUTTON_WEST, "pad2"}}) {
            button.gbutton.button = Uint8(which);
            VERIFY(pads.take(button, in) && in.key == key)
        }
        VERIFY(!pads.take(tap, in) && pads.axis(SDL_GAMEPAD_AXIS_LEFTX) == 0)
    }
    SDL_DestroyRenderer(renderer);
    SDL_DestroyWindow(window);
    SDL_Quit();
}
