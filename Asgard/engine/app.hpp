#pragma once
#include "render.hpp"
#include "narrative.hpp"
namespace asgard {
struct Application {
    Files files;
    Json config;
    string name;
    World world;
    Input input;
    string error;
    bool paused = false;
    std::unique_ptr<LuaVM> script;
    std::unique_ptr<NarrativeSystem> story;
    explicit Application(fs::path root)
        : files(root), config(files.json("asgard.json")), world(files, config) {
        fields(config, {"version", "name", "scene", "font", "script", "story"}, "asgard.json");
        check(config.at("version") == 1, "asgard.json: version must be 1");
        name = config.at("name");
        check(!name.empty(), "asgard.json: empty name");
        auto font = files.read(config.at("font"), 8 << 20);
        check(font.size() > 12 &&
                  (font.substr(0, 4) == string("\0\1\0\0", 4) || font.substr(0, 4) == "OTTO"),
              "Invalid font signature");
        if (config.contains("story"))
            story = std::make_unique<NarrativeSystem>(world, files.json(config.at("story")));
        reload();
    }
    void step() {
        if (input.touch) {
            SDL_FPoint point{input.x, input.y};
            for (size_t i = 0; i < world.choices.size(); i++) {
                auto rect = choiceBox(i, world.choices.size());
                if (SDL_PointInRectFloat(&point, &rect))
                    input.choice = int(i) + 1;
            }
            input.touch = false;
        }

        if (story)
            story->tick(input, script.get());
        if (script && script->has("update"))
            script->call("update");
        input.pressed = false;
        input.choice = 0;
    }
    void reload() {
        if (!config.contains("script")) {
            if (story)
                story->validate(nullptr);
            return;
        }
        auto candidate =
            std::make_unique<LuaVM>(world, input, files, config.at("script").get<string>());
        if (!config.contains("story"))
            check(candidate->has("update"), "Missing update(dt)");
        if (story) {
            story->validate(candidate.get());
        }
        script = std::move(candidate);
    }
    int play() {
        check(SDL_Init(SDL_INIT_VIDEO), SDL_GetError());
        struct Quit {
            ~Quit() { SDL_Quit(); }
        } quit;
        std::unique_ptr<SDL_Window, decltype(&SDL_DestroyWindow)> window(
            SDL_CreateWindow(name.c_str(), 1280, 720, SDL_WINDOW_RESIZABLE), SDL_DestroyWindow);
        check(bool(window), SDL_GetError());
        auto r = SDL_CreateRenderer(window.get(), "gpu");
        if (!r)
            r = SDL_CreateRenderer(window.get(), nullptr);
        check(r != nullptr, SDL_GetError());
        std::unique_ptr<SDL_Renderer, decltype(&SDL_DestroyRenderer)> renderer(r,
                                                                               SDL_DestroyRenderer);
        SDL3Renderer display(r, files, config, world);
        auto last = SDL_GetTicksNS();
        double pending = 0;
        while (true) {
            SDL_Event ev;
            while (SDL_PollEvent(&ev)) {
                if (ev.type == SDL_EVENT_QUIT)
                    return 0;
                if (ev.type == SDL_EVENT_KEY_DOWN && !ev.key.repeat) {
                    auto key = ev.key.key;
                    if (key == SDLK_ESCAPE || key == SDLK_AC_BACK)
                        return 0;
                    if (key == SDLK_F5) {
                        try {
                            reload();
                            paused = false;
                            error.clear();
                        } catch (const std::exception &e) {
                            error = e.what();
                            SDL_Log("%s", error.c_str());
                        }
                    }
                    if (key == SDLK_SPACE || key == SDLK_RETURN || key == SDLK_UP)
                        input.pressed = true;
                    if (key >= SDLK_1 && key <= SDLK_3)
                        input.choice = int(key - SDLK_1) + 1;
                }
                if (ev.type == SDL_EVENT_MOUSE_BUTTON_DOWN || ev.type == SDL_EVENT_MOUSE_MOTION) {
                    SDL_ConvertEventToRenderCoordinates(r, &ev);
                    if (ev.type == SDL_EVENT_MOUSE_MOTION) {
                        input.x = ev.motion.x;
                        input.y = ev.motion.y;
                        continue;
                    }
                    input.x = ev.button.x;
                    input.y = ev.button.y;
                    input.pressed = true;
                    input.touch = true;
                }
            }
            auto keys = SDL_GetKeyboardState(nullptr);
            input.left = keys[SDL_SCANCODE_LEFT];
            input.right = keys[SDL_SCANCODE_RIGHT];
            auto now = SDL_GetTicksNS();
            pending += std::min(0.1, double(now - last) / 1e9);
            last = now;
            while (pending >= 1. / 60) {
                pending -= 1. / 60;
                if (!paused)
                    try {
                        step();
                    } catch (const std::exception &ex) {
                        paused = true;
                        error = ex.what();
                        SDL_Log("%s", error.c_str());
                    }
            }
            display.draw(world, error);
            SDL_Delay(8);
        }
    }
};
} // namespace asgard
