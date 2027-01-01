#include "app.hpp"
#include <SDL3/SDL_main.h>
using namespace valkyrie;
int main(int argc, char **argv) {
    try {
#ifdef __ANDROID__
        string location = string(SDL_GetAndroidInternalStoragePath()) + "/game";
        fs::create_directories(location);
        size_t length = 0;
        std::unique_ptr<char, decltype(&SDL_free)> list((char *)SDL_LoadFile("index.json", &length),
                                                        SDL_free);
        check(bool(list), "Missing Android project index");
        auto paths = Json::parse(list.get(), list.get() + length);
        for (const char *file : {"game.veg", "valkyrie.json", "asgard.json", "portal.json", "updates.json", "updates-ca.pem"}) {
            if (std::find(paths.begin(), paths.end(), file) == paths.end())
                fs::remove(fs::path(location) / file);
        }
        // The stamp names the exact contents of the package: copy them once, not at every start.
        auto text = [](const char *name) {
            size_t size = 0;
            std::unique_ptr<char, decltype(&SDL_free)> data((char *)SDL_LoadFile(name, &size), SDL_free);
            return data ? string(data.get(), size) : string{};
        };
        const auto stamp = text("stamp.txt"), kept = (fs::path(location) / "stamp.txt").string();
        bool fresh = !stamp.empty() && text(kept.c_str()) == stamp;
        for (const auto &item : paths) {
            std::error_code ec;
            fresh = fresh && fs::file_size(fs::path(location) / item.get<string>(), ec) > 0 && !ec;
        }
        if (!fresh) {
            std::error_code ec;
            fs::remove(kept, ec);
        }
        string buffer(1 << 20, ' ');
        for (auto &item : paths) {
            if (fresh) break;
            string key = item;
            check(packagePath(key), "Invalid Android asset path");
            auto dest = fs::path(location) / key;
            fs::create_directories(dest.parent_path());
            std::unique_ptr<SDL_IOStream, decltype(&SDL_CloseIO)> stream(
                SDL_IOFromFile(("game/" + key).c_str(), "rb"), SDL_CloseIO);
            check(bool(stream), "Cannot open " + key);
            Sint64 remaining = SDL_GetIOSize(stream.get());
            check(remaining >= 0, "Cannot size " + key);
            auto temp = dest;
            temp += ".part";
            std::ofstream out(temp, std::ios::binary);
            while (remaining > 0) {
                auto size = size_t(std::min<Sint64>(remaining, buffer.size()));
                check(SDL_ReadIO(stream.get(), buffer.data(), size) == size &&
                          out.write(buffer.data(), size), "Cannot stage " + key);
                remaining -= size;
            }
            out.close();
            check(bool(out), "Cannot finish " + key);
            fs::rename(temp, dest);
        }
        if (!fresh && !stamp.empty()) SDL_SaveFile(kept.c_str(), stamp.data(), stamp.size());
        Application app(location);
        return app.play();
#else
        CLIParser args(argc, argv);
        string entry;
        if (args.path.extension() == ".veg" && !fs::is_directory(args.path)) {
            auto filename = args.path.filename().u8string();
            entry.assign(filename.begin(), filename.end());
            args.path = fs::absolute(args.path).parent_path();
        }
        Application app(args.path, args.mode != "--project", entry);
        if (args.mode == "--validate" && app.files.media)
            for (const auto &entry : *app.files.media)
                app.files.read(entry.first, 32 << 20);
        if (args.mode == "--project")
            return app.play();
        std::map<int, Input> input;
        std::map<int, string> actions;
        if (!args.replay.empty()) {
            auto events = app.files.json(args.replay);
            check(events.is_array(), "Expected replay array");
            for (auto &event : events) {
                fields(
                    event,
                    {"frame", "press", "choice", "left", "right", "slot", "text", "key", "x", "y"},
                    "replay");
                int i = event.at("frame");
                check(i >= 0 && i < args.frames && !input.count(i), "Invalid replay frame");
                if (event.contains("slot")) {
                    string op = event.at("slot");
                    check(app.world.canSave && (op == "save" || op == "load"),
                          "Invalid checkpoint action");
                    actions[i] = op;
                }
                input[i] = {event.value("press", false),
                            event.value("x", 0.f),
                            event.value("y", 0.f),
                            event.value("choice", 0),
                            event.value("left", false),
                            event.value("right", false),
                            event.contains("x") && event.contains("y") &&
                                event.value("press", false)};
                input[i].text = event.value("text", "");
                input[i].key = event.value("key", "");
            }
        }
        for (int i = 0; i < args.frames; i++) {
            app.input = input.count(i) ? input.at(i) : Input{};
            if (actions.count(i)) {
                if (actions[i] == "save")
                    app.slot.save(*app.story);
                else
                    app.slot.load(*app.story);
            }
            app.step();
        }
        if (args.mode == "--capture" || args.mode == "--capture-splash") {
            std::unique_ptr<SDL_Surface, decltype(&SDL_DestroySurface)> surface(nullptr, SDL_DestroySurface);
            std::unique_ptr<SDL_Window, decltype(&SDL_DestroyWindow)> window(nullptr, SDL_DestroyWindow);
            std::unique_ptr<SDL_Renderer, decltype(&SDL_DestroyRenderer)> renderer(nullptr, SDL_DestroyRenderer);
            // VALKYRIE_CAPTURE=2400x1080 draws in a real window of this size, as a phone does.
            int width = 0, height = 0;
            const char *real = SDL_getenv("VALKYRIE_CAPTURE");
            if (real && SDL_sscanf(real, "%dx%d", &width, &height) == 2) {
                check(SDL_Init(SDL_INIT_VIDEO), SDL_GetError());
                window.reset(SDL_CreateWindow("Valkyrie", width, height, 0));
                check(bool(window), SDL_GetError());
                renderer.reset(SDL_CreateRenderer(window.get(), nullptr));
            } else {
                surface.reset(SDL_CreateSurface(1280, 720, SDL_PIXELFORMAT_RGBA32));
                check(bool(surface), "Cannot create capture");
                renderer.reset(SDL_CreateSoftwareRenderer(surface.get()));
            }
            check(bool(renderer), SDL_GetError());
            if (args.mode == "--capture-splash") {
                check(bool(app.splash), "Project has no splash logo");
                Splash(renderer.get(), *app.splash, app.world.app=="failoria"?&app.files:nullptr).draw(app.world.app == "failoria" ? 3.f : 1.f);
            } else {
                SDL3Renderer display(renderer.get(), app.files, app.config, app.world);
                display.draw(app.world, "");
                for (int again = 0; !surface && again < 2; ++again) {
                    SDL_Delay(300); // The sides are decoded in the background, so they come a moment later.
                    display.canvas.settle();
                    display.draw(app.world, "");
                }
            }
            if (!surface) { // With the strips on both sides of a wide screen.
                SDL_SetRenderLogicalPresentation(renderer.get(), 0, 0, SDL_LOGICAL_PRESENTATION_DISABLED);
                surface.reset(SDL_RenderReadPixels(renderer.get(), nullptr));
            }
            check(surface && SDL_SaveBMP(surface.get(), "valkyrie.bmp"), "Cannot save capture");
        }
        std::cout << Json{{"project", app.name},
                          {"frames", args.frames},
                          {"status", app.world.status},
                          {"score", app.world.score},
                          {"node", app.story ? app.story->at : ""},
                          {"background", app.world.background},
                          {"ok", true}}
                         .dump()
                  << "\n";
        return 0;
#endif
    } catch (const std::exception &e) {
        std::cerr << Json{{"error", e.what()}}.dump(-1, ' ', false, Json::error_handler_t::replace)
                  << "\n";
        return 1;
    }
}
