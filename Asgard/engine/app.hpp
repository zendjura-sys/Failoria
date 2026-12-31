#pragma once
#include "stream.hpp"
#include "render.hpp"
#include "checkpoint.hpp"
#ifdef ASGARD_UPDATES
#include "launcher.hpp"
#endif
namespace asgard {
struct Application {
    Files files;
    Json config;
    string name;
    World world;
    Checkpoint slot;
    Input input;
    string error;
    bool paused = false;
    std::unique_ptr<LuaVM> script;
    std::unique_ptr<NarrativeSystem> story;
    explicit Application(fs::path root, bool testing = false)
        : files(root), config(files.json("asgard.json")), world(files, config), slot(config) {
        world.testing = slot.testing = testing;
        world.canSave = !slot.id.empty();
        check(!world.canSave || B2_IS_NULL(world.physics.id), "Story saves cannot include physics");
        fields(config,
               {"version", "name", "scene", "font", "script", "story", "modules", "sounds",
                "canvas", "menuFont", "titleFont", "saveId", "revision"},
               "asgard.json");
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
        world.layers.clear();
        if (input.touch && world.app.empty()) {
            SDL_FPoint point{input.x, input.y};
            for (size_t i = 0; i < world.choices.size(); i++) {
                auto rect = choiceBox(i, world.choices.size());
                if (SDL_PointInRectFloat(&point, &rect))
                    input.choice = int(i) + 1;
            }
            input.touch = false;
        }

        world.simulate();
        if (story)
            story->tick(input, script.get());
        if (script && script->has("update"))
            script->call("update");
        input.text.clear();
        input.key.clear();
        input.touch = false;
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
#ifdef ASGARD_UPDATES
        if (!launchUpdates(r, files, config, world.audio))
            return 0;
#endif
        SDL3Renderer display(r, files, config, world);
        SDL_AudioSpec spec{SDL_AUDIO_S16, 2, 48000};
        std::unique_ptr<SDL_AudioStream, decltype(&SDL_DestroyAudioStream)> stream(
            nullptr, SDL_DestroyAudioStream);
        if (!world.audio.samples.empty()) {
            if (SDL_InitSubSystem(SDL_INIT_AUDIO))
                stream.reset(SDL_OpenAudioDeviceStream(SDL_AUDIO_DEVICE_DEFAULT_PLAYBACK, &spec,
                                                       nullptr, nullptr));
            if (stream)
                SDL_ResumeAudioStreamDevice(stream.get());
            else
                SDL_Log("Audio unavailable: %s", SDL_GetError());
        }
        LoopStream music, ambience;
        Uint64 noticeUntil = 0;
        auto checkpoint = [&](bool save) {
            try {
                if (save)
                    slot.save(*story);
                else
                    slot.load(*story);
                error = save ? "Збережено" : "Завантажено";
                input = {};
            } catch (const std::exception &ex) {
                error = ex.what();
            }
            noticeUntil = SDL_GetTicks() + 2000;
        };
        auto last = SDL_GetTicksNS();
        double pending = 0;
        while (true) {
            SDL_Event ev;
            while (SDL_PollEvent(&ev)) {
                if (ev.type == SDL_EVENT_QUIT)
                    return 0;
                if (ev.type == SDL_EVENT_TEXT_INPUT && world.typing)
                    input.text += ev.text.text;
                if (ev.type == SDL_EVENT_KEY_DOWN && !ev.key.repeat) {
                    auto key = ev.key.key;
                    if (!world.app.empty() &&
                        (key == SDLK_ESCAPE || key == SDLK_AC_BACK || key == SDLK_BACKSPACE)) {
                        input.key = key == SDLK_BACKSPACE ? "delete" : "back";
                        continue;
                    }
                    if (!world.app.empty() && (key == SDLK_UP || key == SDLK_DOWN)) {
                        input.key = key == SDLK_UP ? "up" : "down";
                        continue;
                    }
                    if (key == SDLK_ESCAPE || key == SDLK_AC_BACK)
                        return 0;
                    if (world.canSave && !paused && (key == SDLK_F6 || key == SDLK_F9)) {
                        checkpoint(key == SDLK_F6);
                        continue;
                    }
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
                    if ((key == SDLK_SPACE && !world.typing) || key == SDLK_RETURN || key == SDLK_UP)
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
                    if (world.canSave && !paused && ev.button.y >= 16 && ev.button.y < 72 &&
                        ev.button.x >= 850 && ev.button.x < 1260) {
                        checkpoint(ev.button.x < 1055);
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
            if (world.status == "quit")
                return 0;
            if (world.typing != SDL_TextInputActive(window.get())) {
                if (world.typing)
                    SDL_StartTextInput(window.get());
                else
                    SDL_StopTextInput(window.get());
            }
            if (stream) {
                music.sync(files, world.music, 0.45f);
                ambience.sync(files, world.ambience, 0.24f);
            }
            world.audio.flush(stream.get());
            if (!paused && noticeUntil && SDL_GetTicks() > noticeUntil) {
                error.clear();
                noticeUntil = 0;
            }
            display.draw(world, error);
            SDL_Delay(8);
        }
    }
};
} // namespace asgard
