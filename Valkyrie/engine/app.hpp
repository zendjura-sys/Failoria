#pragma once
#include "stream.hpp"
#include "packages.hpp"
#include "splash.hpp"
#include "checkpoint.hpp"
#ifdef VALKYRIE_UPDATES
#include "launcher.hpp"
#include "portal.hpp"
#endif
namespace valkyrie {
struct Application {
    Files files;
    Json config;
    string name;
    std::unique_ptr<Image> splash;
    World world;
    Checkpoint slot;
    Input input;
    string error;
    bool paused = false;
    std::unique_ptr<LuaVM> script;
    std::unique_ptr<NarrativeSystem> story;
    static Json readProject(Files &files, string manifest, bool strict) {
        if (manifest.empty()) {
            for (auto candidate : {"game.veg", "valkyrie.json", "asgard.json"}) {
                if (fs::exists(fs::symlink_status(files.root / candidate))) {
                    manifest = candidate;
                    break;
                }
            }
            check(!manifest.empty(), "Missing game.veg");
        }
        auto config = files.json(manifest);
        if (manifest.ends_with(".veg")) {
            check(config.is_object() && config.contains("format") &&
                      config["format"] == "Valkyrie Engine Game",
                  manifest + ": expected Valkyrie Engine Game");
            config.erase("format");
        }
        fields(config,
               {"packages", "dlc", "version", "name", "scene", "font", "script", "story", "modules", "sounds",
                "splash", "canvas", "menuFont", "titleFont", "saveId", "revision"},
               manifest);
        check(config.contains("version") && config["version"] == 1, manifest + ": version must be 1");
        mountContent(files, config, strict);
        return config;
    }
    static bool deferAudio(const Files &files, const Json &config, bool testing) {
#ifdef VALKYRIE_UPDATES
        if (!testing && config.value("canvas", "") == "failoria" &&
            fs::exists(files.root / "updates.json"))
            return files.json("updates.json").contains("required");
#else
        (void)files;
        (void)config;
        (void)testing;
#endif
        return false;
    }
    explicit Application(fs::path root, bool testing = false, string entry = {})
        : files(root), config(readProject(files, entry, testing)), world(files, config, deferAudio(files, config, testing)), slot(config) {
        world.testing = slot.testing = testing;
        world.canSave = !slot.id.empty();
        check(!world.canSave || B2_IS_NULL(world.physics.id), "Story saves cannot include physics");
        name = config.at("name");
        check(!name.empty(), "Empty game name");
        if (config.contains("splash")) {
            splash = std::make_unique<Image>(files, config.at("splash").get<string>());
            check(splash->w == splash->h, "Expected square splash logo");
        }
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
        if (splash) {
            Splash intro(r, *splash, world.app=="failoria"?&files:nullptr);
            splash.reset();
            if (!intro.play())
                return 0;
        }
        world.intro = true;
        if (!world.app.empty())
            world.clear = "000000"; // The same bars beside the picture as in the splash.
#ifdef VALKYRIE_UPDATES
        if (!launchUpdates(r, files, config, world.audio))
            return 0;
        PlayerPortal portal;
        if (world.app == "failoria") portal.start(files, world.online);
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
        ResumeWatch resume;
        check(resume.install(), SDL_GetError());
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
#ifndef __ANDROID__
                    if (key == SDLK_F11 || (key == SDLK_RETURN && (ev.key.mod & SDL_KMOD_ALT))) {
                        const bool full = SDL_GetWindowFlags(window.get()) & SDL_WINDOW_FULLSCREEN;
                        if (!SDL_SetWindowFullscreen(window.get(), !full))
                            SDL_Log("Fullscreen: %s", SDL_GetError());
                        continue;
                    }
#endif
                    if (!world.app.empty() &&
                        (key == SDLK_ESCAPE || key == SDLK_AC_BACK || key == SDLK_BACKSPACE)) {
                        input.key = key == SDLK_BACKSPACE ? "delete" : "back";
                        continue;
                    }
                    if (!world.app.empty() && !world.typing &&
                        (key == SDLK_UP || key == SDLK_DOWN || key == SDLK_LEFT ||
                         key == SDLK_RIGHT || key == SDLK_TAB)) {
                        const bool prev = key == SDLK_UP || key == SDLK_LEFT ||
                                          (key == SDLK_TAB && (ev.key.mod & SDL_KMOD_SHIFT));
                        input.key = prev ? "up" : "down";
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
                    if (key >= SDLK_1 && key <= SDLK_9 && !world.typing)
                        input.choice = int(key - SDLK_1) + 1;
                }
                if (ev.type == SDL_EVENT_MOUSE_BUTTON_DOWN || ev.type == SDL_EVENT_MOUSE_MOTION) {
                    if (!input.pointer(r, ev))
                        continue;
                    if (world.canSave && !paused && input.y >= 16 && input.y < 72 &&
                        input.x >= 850 && input.x < 1260) {
                        const bool save = input.x < 1055;
                        input = {};
                        checkpoint(save);
                    }
                }
            }
            resume.sync(input, last, pending);
            auto keys = SDL_GetKeyboardState(nullptr);
            input.left = keys[SDL_SCANCODE_LEFT];
            input.right = keys[SDL_SCANCODE_RIGHT];
#ifdef VALKYRIE_UPDATES
            portal.tick(world.online,world.portalCommand,world.status.empty() || world.status.starts_with("title:") ||
                world.status.starts_with("mods:") || world.status.starts_with("accounts:"));
            display.canvas.setDlc(portal.dlc);
#endif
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
            // Before the first step there is nothing to show yet: keep the picture of the opening.
            if (world.app.empty() || !world.layers.empty() || !error.empty())
                display.draw(world, error);
            SDL_Delay(8);
        }
    }
};
} // namespace valkyrie
