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
                "splash", "canvas", "menuFont", "titleFont", "boldFont", "saveId", "revision"},
               manifest);
        check(config.contains("version") && config["version"] == 1, manifest + ": version must be 1");
        mountContent(files, config, strict);
        return config;
    }
    static bool deferAudio(const Files &files, const Json &config, bool testing) {
#ifdef VALKYRIE_UPDATES
        if (!testing && config.value("canvas", "") == "failoria" &&
            fs::exists(files.root / "updates.json") && files.overrides.empty())
            return files.json("updates.json").value("required", false);
#else
        (void)files;
        (void)config;
        (void)testing;
#endif
        return false;
    }
    explicit Application(fs::path root, bool testing = false, string entry = {})
        : Application(Files(std::move(root)), testing, std::move(entry)) {}
    explicit Application(Files source, bool testing = false, string entry = {})
        : files(std::move(source)), config(readProject(files, entry, testing)), world(files, config, deferAudio(files, config, testing)), slot(config) {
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
        world.lastLayers = world.layers.size();
        world.layers.clear();
        world.stage.lights.clear();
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
        for (auto &l : world.layers)
            if (l.type == "lights") l.phase = world.stage.glow();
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
            std::make_unique<LuaVM>(world, input, files, config.at("script").get<string>(), config);
        if (!config.contains("story"))
            check(candidate->has("update"), "Missing update(dt)");
        if (story) {
            story->validate(candidate.get());
        }
        script = std::move(candidate);
    }
    int play() {
        // SDL takes the orientation from here, not from the Android manifest.
        SDL_SetHint(SDL_HINT_ORIENTATIONS, "LandscapeLeft LandscapeRight");
        SDL_SetHint(SDL_HINT_RENDER_VSYNC, "1");
        check(SDL_Init(SDL_INIT_VIDEO), SDL_GetError());
        struct Quit {
            ~Quit() { SDL_Quit(); }
        } quit;
#ifdef __ANDROID__
        constexpr SDL_WindowFlags shape = SDL_WINDOW_FULLSCREEN;
#else
        constexpr SDL_WindowFlags shape = SDL_WINDOW_RESIZABLE;
#endif
        std::unique_ptr<SDL_Window, decltype(&SDL_DestroyWindow)> window(
            SDL_CreateWindow(name.c_str(), 1280, 720, shape), SDL_DestroyWindow);
        check(bool(window), SDL_GetError());
        const char *wish = SDL_GetHint("VALKYRIE_QUALITY"); // low or high, for tests.
        const auto device = Device::detect(wish ? wish : "");
        DriverGuard guard(world.app.empty() ? "valkyrie" : world.app);
        string driver;
        auto r = openRenderer(window.get(), guard, driver);
        check(r != nullptr, SDL_GetError());
        std::unique_ptr<SDL_Renderer, decltype(&SDL_DestroyRenderer)> renderer(r,
                                                                               SDL_DestroyRenderer);
        if (splash) {
            Splash intro(r, *splash, world.app=="failoria"?&files:nullptr);
            splash.reset();
            if (!intro.play())
                return 0;
        }
        guard.survived(driver);
#ifdef VALKYRIE_UPDATES
        Content content{files, 0, {}, {}};
        if (!launchUpdates(r, files, config, content, prove))
            return 0;
        if (content.revision) {
            content.starts();
            try {
                // The same window goes on with the updated game.
                return Application(content.files).run(window.get(), r, device, &content);
            } catch (const std::exception &e) {
                SDL_Log("Version %s: %s", content.version.c_str(), e.what());
                content.fails();
                // A thin client has no game of its own to go on with.
                if (files.json("updates.json").value("required", false)) throw;
            }
        }
#endif
        return run(window.get(), r, device);
    }
    // The phone shows a fitting keyboard, and its dictionary does not learn names and passwords.
    static void startTyping(SDL_Window *window, const string &kind) {
        const auto props = SDL_CreateProperties();
        SDL_SetNumberProperty(props, SDL_PROP_TEXTINPUT_TYPE_NUMBER,
                              kind == "password" ? SDL_TEXTINPUT_TYPE_TEXT_PASSWORD_HIDDEN
                              : kind == "email"  ? SDL_TEXTINPUT_TYPE_TEXT_EMAIL
                              : kind == "name"   ? SDL_TEXTINPUT_TYPE_TEXT_USERNAME
                                                 : SDL_TEXTINPUT_TYPE_TEXT);
        if (kind != "text") {
            SDL_SetNumberProperty(props, SDL_PROP_TEXTINPUT_CAPITALIZATION_NUMBER, SDL_CAPITALIZE_NONE);
            SDL_SetBooleanProperty(props, SDL_PROP_TEXTINPUT_AUTOCORRECT_BOOLEAN, false);
        }
        SDL_SetBooleanProperty(props, SDL_PROP_TEXTINPUT_MULTILINE_BOOLEAN, false);
        if (!SDL_StartTextInputWithProperties(window, props)) SDL_Log("Keyboard: %s", SDL_GetError());
        SDL_DestroyProperties(props);
    }
#ifdef VALKYRIE_UPDATES
    // Plays the beginning of a new version out of sight. An error here never reaches the player.
    static void prove(const Files &candidate, Progress &progress) {
        // The first download of a thin client has nothing to fall back to: one bad picture is better than no game.
        if (progress.installed) validateMedia(candidate, progress);
        Application game(candidate, true);
        for (int i = 1; i <= 600 && game.world.status != "quit"; ++i) {
            check(!progress.cancel, "Cancelled");
            game.input.pressed = i % 20 == 0;
            game.step();
        }
    }
    int run(SDL_Window *window, SDL_Renderer *r, const Device &device, const Content *content = nullptr) {
        const auto begun = SDL_GetTicks();
        bool proven = false;
#else
    int run(SDL_Window *window, SDL_Renderer *r, const Device &device) {
#endif
        splash.reset();
        string typingKind;
        world.intro = true;
        if (!world.app.empty())
            world.clear = "000000"; // The same bars beside the picture as in the splash.
#ifdef VALKYRIE_UPDATES
        PlayerPortal portal;
        if (world.app == "failoria") portal.start(files, world.online);
#endif
        SDL3Renderer display(r, files, config, world, device);
        world.quality = device.tier;
        // One output for effects, music and ambience.
        struct Speaker {
            SDL_AudioDeviceID id;
            ~Speaker() { SDL_CloseAudioDevice(id); }
        } speaker{openSpeaker()};
        SoundPool effects(speaker.id);
        Jukebox jukebox(speaker.id, files);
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
        Gamepads pads;
        ResumeWatch resume;
        check(resume.install(), SDL_GetError());
        auto last = SDL_GetTicksNS();
        double pending = 0;
        constexpr double tick = 1. / 60;
        // VALKYRIE_TRACE=1 reports the pace every second; the owner's phone shows it in logcat.
        struct Pace {
            bool on = SDL_GetHintBoolean("VALKYRIE_TRACE", false);
            int frames = 0, steps = 0;
            double slowest = 0;
            Uint64 since = SDL_GetTicksNS();
            void report(Uint64 now) {
                if (!on || now - since < SDL_NS_PER_SECOND) return;
                SDL_Log("Pace: %d frames, %d steps, slowest %.1f ms", frames, steps, slowest);
                frames = steps = 0;
                slowest = 0;
                since = now;
            }
        } pace;
        bool dirty = false, redraw = true; // dirty: a step has not been shown yet.
        while (true) {
            SDL_Event ev;
            while (SDL_PollEvent(&ev)) {
                if (ev.type == SDL_EVENT_QUIT) {
#ifdef VALKYRIE_UPDATES
                    if (content && !paused) content->works();
#endif
                    return 0;
                }
                if ((ev.type >= SDL_EVENT_WINDOW_FIRST && ev.type <= SDL_EVENT_WINDOW_LAST) ||
                    ev.type == SDL_EVENT_DID_ENTER_FOREGROUND || ev.type == SDL_EVENT_RENDER_TARGETS_RESET)
                    redraw = true;
                if (ev.type == SDL_EVENT_FINGER_DOWN || ev.type == SDL_EVENT_FINGER_MOTION) {
                    SDL_Event at = ev;
                    if (SDL_ConvertEventToRenderCoordinates(r, &at))
                        world.fingers[Sint64(ev.tfinger.fingerID)] = {at.tfinger.x, at.tfinger.y};
                }
                if (ev.type == SDL_EVENT_FINGER_UP || ev.type == SDL_EVENT_FINGER_CANCELED)
                    world.fingers.erase(Sint64(ev.tfinger.fingerID));
                if (pads.take(ev, input)) continue;
                if (ev.type == SDL_EVENT_TEXT_INPUT && world.typing)
                    input.text += ev.text.text;
                if (ev.type == SDL_EVENT_KEY_DOWN && world.typing) {
                    if (ev.key.key == SDLK_V && (ev.key.mod & (SDL_KMOD_CTRL | SDL_KMOD_GUI))) {
                        std::unique_ptr<char, decltype(&SDL_free)> pasted(SDL_GetClipboardText(), SDL_free);
                        if (pasted) input.text += string(pasted.get()).substr(0, 256);
                        continue;
                    }
                    if (ev.key.key == SDLK_TAB) {
                        input.key = ev.key.mod & SDL_KMOD_SHIFT ? "up" : "down";
                        continue;
                    }
                    // A phone keyboard sends several of these together with new letters: their order matters.
                    if (ev.key.key == SDLK_BACKSPACE) {
                        input.text += '\b';
                        continue;
                    }
                }
                if (ev.type == SDL_EVENT_KEY_DOWN && !ev.key.repeat) {
                    auto key = ev.key.key;
#ifndef __ANDROID__
                    if (key == SDLK_F11 || (key == SDLK_RETURN && (ev.key.mod & SDL_KMOD_ALT))) {
                        const bool full = SDL_GetWindowFlags(window) & SDL_WINDOW_FULLSCREEN;
                        if (!SDL_SetWindowFullscreen(window, !full))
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
            input.left = keys[SDL_SCANCODE_LEFT] || pads.axis(SDL_GAMEPAD_AXIS_LEFTX) < -.35f;
            input.right = keys[SDL_SCANCODE_RIGHT] || pads.axis(SDL_GAMEPAD_AXIS_LEFTX) > .35f;
            input.stickX = pads.axis(SDL_GAMEPAD_AXIS_LEFTX);
            input.stickY = pads.axis(SDL_GAMEPAD_AXIS_LEFTY);
#ifdef VALKYRIE_UPDATES
            portal.tick(world.online,world.portalCommand,world.entry,world.status.empty() || world.status.starts_with("title:") ||
                world.status.starts_with("mods:") || world.status.starts_with("accounts:"));
            display.canvas.setDlc(portal.dlc);
#endif
            auto now = SDL_GetTicksNS();
            double passed = double(now - last) / 1e9;
            last = now;
            pace.slowest = std::max(pace.slowest, passed * 1000);
            pace.report(now);
            // A 60 Hz screen is never exactly 60: without this a step is skipped now and then.
            if (std::abs(passed - tick) < tick * .15) passed = tick;
            pending = std::min(.1, pending + passed);
            // The pictures of this moment are still being decoded: hold the previous one.
            // Nothing is shown late, and no time passes in the scene.
            const bool held = dirty && !display.canvas.ready(world.layers);
            if (held) pending = 0;
            while (pending >= tick * .999) {
                world.frameMs = float(passed * 1000);
                pending = std::max(0., pending - tick);
                dirty = true;
                ++pace.steps;
                if (!paused)
                    try {
                        step();
                    } catch (const std::exception &ex) {
                        paused = true;
                        error = ex.what();
                        SDL_Log("%s", error.c_str());
#ifdef VALKYRIE_UPDATES
                        if (content) content->fails();
#endif
                    }
            }
#ifdef VALKYRIE_UPDATES
            if (content && !proven && !paused && SDL_GetTicks() - begun > 5000) {
                content->works();
                proven = true;
            }
#endif
            if (world.status == "quit")
                return 0;
            // The Back gesture of the phone hides the keyboard: it stays hidden until the next touch.
            if (!typingKind.empty() && world.typing && !SDL_TextInputActive(window)) {
                if (typingKind != "hidden") input.key = typingKind = "hidden";
                if (input.touch) typingKind.clear();
            }
            if (!world.typing && !typingKind.empty()) {
                SDL_StopTextInput(window);
                typingKind.clear();
            } else if (world.typing && typingKind != "hidden" && typingKind != world.typingKind) {
                if (SDL_TextInputActive(window)) SDL_StopTextInput(window);
                startTyping(window, typingKind = world.typingKind);
            }
            world.keyboard = world.typing && (SDL_ScreenKeyboardShown(window) || SDL_GetHintBoolean("VALKYRIE_KEYBOARD", false));
            jukebox.sync(world);
            effects.flush(world.audio);
            if (!paused && noticeUntil && SDL_GetTicks() > noticeUntil) {
                error.clear();
                noticeUntil = 0;
            }
            if (!world.preload.empty()) display.canvas.preload(std::exchange(world.preload, {}));
            display.canvas.settle();
            // Before the first step there is nothing to show yet: keep the picture of the opening.
            const bool visible = world.app.empty() || !world.layers.empty() || !error.empty();
            bool drawn = false;
            if ((dirty || redraw) && visible && display.canvas.ready(world.layers)) {
                drawn = display.draw(world, error, redraw);
                dirty = redraw = false;
                pace.frames += drawn;
            }
            // A 90 or 120 Hz screen asks for more frames than the story has, and a still scene
            // needs none: the processor rests until the next step.
            if (!drawn) {
                const double rest = dirty ? .002 : tick - pending - double(SDL_GetTicksNS() - last) / 1e9;
                SDL_DelayNS(Uint64(std::clamp(rest, .0005, .016) * 1e9));
            }
        }
    }
};
} // namespace valkyrie
