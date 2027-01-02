#pragma once
#include "update.hpp"
#include "render.hpp"
#include <future>
namespace valkyrie {
// Everything that has been downloaded must open before it replaces what works.
inline void validateMedia(const Files &candidate, Progress &progress) {
    progress.verifying = progress.fresh.size();
    auto validate = [&](const string &name) {
        check(!progress.cancel, "Cancelled");
        if (name.ends_with(".webp")) {
            auto data = candidate.read(name, 16 << 20);
            auto p = reinterpret_cast<const unsigned char *>(data.data());
            int w = 0, h = 0;
            check(WebPGetInfo(p, data.size(), &w, &h) && w <= 4096 && h <= 4096,
                  "Invalid WebP dimensions");
            std::unique_ptr<uint8_t, decltype(&WebPFree)> pixels(
                WebPDecodeRGBA(p, data.size(), &w, &h), WebPFree);
            check(bool(pixels), "Invalid WebP");
        } else if (name.ends_with(".ogg")) {
            auto data = candidate.read(name, 32 << 20);
            int error = 0;
            std::unique_ptr<stb_vorbis, decltype(&stb_vorbis_close)> decoder(
                stb_vorbis_open_memory(reinterpret_cast<const unsigned char *>(data.data()),
                                       int(data.size()), &error, nullptr),
                stb_vorbis_close);
            check(bool(decoder), "Invalid Ogg");
            auto info = stb_vorbis_get_info(decoder.get());
            check(info.channels >= 1 && info.channels <= 2 && info.sample_rate >= 8000 &&
                      info.sample_rate <= 96000 &&
                      stb_vorbis_stream_length_in_samples(decoder.get()) > 0,
                  "Unsupported audio");
        } else if (name.ends_with(".png") || name.ends_with(".jpg")) {
            Image image(candidate, name);
        }
        ++progress.verified;
    };
    for (const auto &name : progress.fresh)
        validate(name);
}

// Where a finger finds the two buttons at the lower right: the main one and the other.
inline std::pair<SDL_FRect, SDL_FRect> updateButtons() {
    return {{741, 567, 262, 69}, {1010, 567, 193, 69}};
}

// A phone is wider than 16:9. The picture covers the whole screen and the controls keep to its middle.
struct Screen {
    int w = 1280, h = 720;
    float left() const { return (w - 1280) / 2.f; }
    float top() const { return float(h - 720); } // The controls stand at the bottom.
    void fit(SDL_Renderer *r) {
        int width = 0, height = 0;
        if (!SDL_GetRenderOutputSize(r, &width, &height) || width < 1 || height < 1) return;
        w = std::max(1280, int(std::lround(720.0 * width / height)));
        h = std::max(720, int(std::lround(1280.0 * height / width)));
        SDL_SetRenderLogicalPresentation(r, w, h, SDL_LOGICAL_PRESENTATION_LETTERBOX);
    }
    SDL_FRect cover() const {
        const float k = std::max(w / 1280.f, h / 720.f);
        return {(w - 1280 * k) / 2, (h - 720 * k) / 2, 1280 * k, 720 * k};
    }
};

// How fast the download goes, measured twice a second and smoothed.
struct Speed {
    Uint64 at = 0;
    size_t last = 0;
    float bytes = 0; // In a second.
    void see(size_t received) {
        const auto now = SDL_GetTicks();
        if (!at || received < last) {
            at = now, last = received;
        } else if (now - at >= 500) {
            const float fresh = float(received - last) * 1000 / (now - at);
            bytes = bytes > 0 && fresh > 0 ? bytes * .7f + fresh * .3f : fresh;
            at = now, last = received;
        }
    }
};

inline void paintUpdate(SDL_Renderer *r, Canvas &canvas, Font &font, const Screen &screen, const Progress &progress, const Speed &speed,
                        int lang, bool thin, const string &app, bool failed = false, float light = 1, bool quiet = false) {
    const SDL_Color white{255, 255, 255, 255}, cream{255, 241, 195, 255}, gold{255, 214, 122, 255};
    const size_t total = progress.total, done = progress.received;
    const char *checking[] = {"Перевірка оновлень", "Проверка обновлений", "Checking for updates"};
    const char *loading[] = {"Завантаження ресурсів", "Загрузка ресурсов", "Downloading resources"};
    const char *proving[] = {"Перевірка ресурсів", "Проверка ресурсов", "Checking resources"};
    const char *skip[] = {"Пропустити", "Пропустить", "Skip"};
    const char *stop[] = {"Скасувати", "Отменить", "Cancel"};
    const char *install[] = {"Почати завантаження", "Начать загрузку", "Start download"};
    const char *update[] = {"Оновити гру", "Обновить игру", "Update game"};
    const char *retry[] = {"Повторити", "Повторить", "Retry"};
    const char *exit[] = {"Вийти", "Выйти", "Exit"};
    const char *later[] = {"Пізніше", "Позже", "Later"};
    const char *open[] = {"Завантажити", "Скачать", "Download"};
    const char *first[] = {"Перше завантаження", "Первая загрузка", "First download"};
    const char *newer[] = {"Вийшла нова версія", "Вышла новая версия", "A new version is out"};
    const char *renew[] = {"Потрібен новий застосунок", "Нужно новое приложение", "A newer app is needed"};
    const char *problem[] = {"Немає зв’язку", "Нет связи", "No connection"};
    const char *full[] = {"Мало місця", "Мало места", "Not enough space"};
    const char *clear[] = {"Звільни місце на телефоні й спробуй ще раз.", "Освободи место на телефоне и попробуй ещё раз.", "Free some space on the device and try again."};
    const char *closed[] = {"Сайт гри не відповідає", "Сайт игры не отвечает", "The game site is silent"};
    const char *soon[] = {"З мережею все гаразд, спробуй трохи пізніше.", "С сетью всё в порядке, попробуй чуть позже.", "Your network is fine, try again a little later."};
    const char *broke[] = {"Завантаження перервалося", "Загрузка прервалась", "Download interrupted"};
    const char *why[] = {"Він потрібен для нових глав. Збереження залишаться.", "Оно нужно для новых глав. Сохранения останутся.", "It is needed for the new chapters. Your saves stay."};
    const char *safe[] = {"Збереження залишаться.", "Сохранения останутся.", "Your saves stay."};
    const char *wifi[] = {"Качається один раз, краще через Wi-Fi.", "Скачивается один раз, лучше через Wi-Fi.", "Only once, better over Wi-Fi."};
    const char *hint[] = {"Усе завантажене збережено. Перевір мережу й вільне місце.", "Всё скачанное сохранено. Проверь сеть и свободное место.", "Everything downloaded is kept. Check the network and free space."};
    const char *lost[] = {"Перевір мережу й спробуй ще раз.", "Проверь сеть и попробуй ещё раз.", "Check the network and try again."};
    const char *megabyte[] = {"МБ", "МБ", "MB"};
    const auto prompt = progress.prompt.load();
    const bool stale = prompt == Prompt::application;
    const bool asking = prompt == Prompt::install || prompt == Prompt::update || stale;
    const bool choice = failed || asking;
    auto mb = [](double bytes) {
        char s[32];
        const double size = bytes / 1048576;
        SDL_snprintf(s, sizeof(s), size < 9.95 && size > 0 ? "%.1f" : "%.0f", size);
        return string(s);
    };
    const size_t proof = progress.verifying, proved = progress.verified;
    const float fraction = proof ? std::min(1.f, float(proved) / proof) : total ? std::min(1.f, float(done) / total) : 0;
    const string reason = failed ? progress.reason : "";
    const bool cramped = reason.starts_with("Insufficient space"), refused = reason.starts_with("Content server");
    const char *label = failed ? (cramped ? full : total ? broke : refused ? closed : problem)[lang] : stale ? renew[lang] : prompt == Prompt::install ? first[lang]
                        : asking ? newer[lang] : !total ? checking[lang] : proof || done >= total ? proving[lang] : loading[lang];

    std::vector<Layer> layers;
    auto art = [&](const char *name, SDL_FRect box) {
        layers.push_back({"image", string("gui/icon/load_") + name + ".svg", box, white, 20});
    };
    auto right = [&](const char *type, const string &words, float edge, float middle, int size, SDL_Color color) {
        const float wide = float(type[0] == 't' ? canvas.titleWidth(words, size, font) : canvas.boldWidth(words, size, font));
        layers.push_back({type, words, {edge - wide, middle - 30, wide + 20, 60}, color, size});
        return edge - wide;
    };
    layers.push_back({"image", "gui/title/failoria.png", {42, 18, 380, 127}, white, 20});
    // The application and its pack of resources have versions of their own.
    // The worker writes the version before the size, so it may be read once the size is known.
    const char *mine[] = {"Версія застосунку", "Версия приложения", "App version"};
    const char *pack[] = {"Версія ресурсів", "Версия ресурсов", "Resources version"};
    const string known = total ? progress.version : "";
    const float column = 1252 - std::max(44.f, float(std::max(canvas.boldWidth(app, 16, font), canvas.boldWidth(known, 16, font)))) - 28;
    float line = 28;
    for (auto &[name, version] : {std::pair{mine[lang], app}, std::pair{pack[lang], known}})
        if (!version.empty()) {
            right("boldLeft", name, column, line, 16, white);
            right("boldLeft", version, 1252, line, 16, white);
            line += 23;
        }

    const size_t above = layers.size(); // Up to here the layers keep to the top of a tall screen.

    // What is going on, how much of it is done and the buttons.
    art("down", {81, 579, 36, 36});
    layers.push_back({"titleLeft", label, {141, 570, 600, 60}, cream, 36});
    if (!choice && total) right("titleLeft", std::to_string(int(fraction * 100)) + "%", 981, 600, 46, gold);
    if (choice) {
        const char *action = failed ? retry[lang] : stale ? open[lang] : prompt == Prompt::update ? update[lang] : install[lang];
        art("wide", {747, 581.5f, 253.3f, 42.7f});
        layers.push_back({"title", action, {747, 573, 253, 60}, white, 26});
    }
    const bool cancel = !choice && total;
    const char *back = cancel ? stop[lang] : thin && !progress.installed ? exit[lang] : asking ? later[lang] : skip[lang];
    art("small", {1013.3f, 581.5f, 186.7f, 42.7f});
    if (cancel) art("cross", {1036, 594, 18, 18});
    layers.push_back({"title", back, {cancel ? 1050.f : 1013.f, 573, cancel ? 142.f : 187.f, 60}, cream, 26});

    art("track", {70, 634.7f, 1140, 20});
    if (fraction > 0) {
        const float wide = 1101.3f * fraction;
        art("flow", {89.3f, 640, wide, 9.3f});
        if (!choice) art("flare", {89.3f + wide - 36, 608.7f, 72, 72});
    }
    auto fact = [&](const char *icon, SDL_FRect box, float x, const string &words) {
        art(icon, box);
        layers.push_back({"textLeft", words, {x, 660, 420, 50}, white, 23});
    };
    if (choice) {
        string more = failed ? (cramped ? clear : total ? hint : refused ? soon : lost)[lang] : stale ? why[lang]
                      : mb(double(total)) + " " + megabyte[lang] + ". " + (prompt == Prompt::install ? wifi : safe)[lang];
        layers.push_back({"textLeft", more, {90, 660, 1100, 50}, white, 23});
        // The exact words of the failure: on a photo of the screen they tell what to repair.
        if (!reason.empty()) right("boldLeft", reason.substr(0, 60), 1188, 685, 13, {255, 255, 255, 130});
    } else if (proof) {
        fact("file", {90, 668.7f, 32, 32}, 133, std::to_string(proved) + " / " + std::to_string(proof));
    } else if (total) {
        fact("file", {90, 668.7f, 32, 32}, 133, mb(double(done)) + " / " + mb(double(total)) + " " + megabyte[lang]);
        if (speed.bytes >= 1024 && done < total) {
            const char *second[] = {"/с", "/с", "/s"};
            fact("speed", {544.7f, 664, 40, 40}, 599, mb(std::max(speed.bytes, 104858.f)) + " " + megabyte[lang] + second[lang]);
            const int left = int(std::ceil((total - done) / speed.bytes));
            const char *remain[] = {"Лишилося ", "Осталось ", ""};
            const char *minute[] = {" хв", " мин", " min left"}, *moment[] = {" с", " с", " s left"};
            if (left < 6000)
                fact("time", {977.3f, 668, 32, 32}, 1021, remain[lang] + (left < 60 ? std::to_string(left) + moment[lang]
                                                                                    : std::to_string((left + 59) / 60) + minute[lang]));
        }
    }
    // The splash picture with one line of text; the rest rises over it when there is something to decide or download.
    const auto whole = screen.cover();
    std::vector<Layer> picture = {{"image", "images/cover.jpg|blur", whole, {100, 100, 100, 255}, 20},
                                  {"box", "", {0, 0, 1280, 720}, {0, 0, 0, 255}, 20},
                                  {"image", "images/cover.jpg", {0, 0, 1280, 720}, {255, 255, 255, 112}, 20},
                                  {"image", "gui/title/failoria.png", {274, 126, 732, 245}, white, 20},
                                  {"image", "gui/title/valkyrie.png", {411, 395, 193, 193}, white, 20},
                                  {"image", "gui/title/gcdev.png", {653, 371, 241, 241}, white, 20}};
    for (size_t i = 1; i < picture.size(); ++i) picture[i].box.x += screen.left(), picture[i].box.y += screen.top() / 2;
    if (quiet) {
        layers = {{"menuText", label, {121, 573, 1040, 160}, {16, 11, 34, 204}, 42},
                  {"menuText", label, {120, 570, 1040, 160}, {255, 251, 246, 255}, 42}};
        for (auto &layer : layers) layer.box.x += screen.left(), layer.box.y += screen.top() / 2;
    } else {
        for (size_t i = 0; i < layers.size(); ++i) {
            // The name keeps to the left edge and the versions to the right one, clear of round corners.
            const float aside = i >= above ? 1.f : i == 0 ? .35f : 1.8f;
            layers[i].box.x += screen.left() * aside, layers[i].box.y += i < above ? 0 : screen.top();
        }
        const float wide = float(screen.w), low = 506 + screen.top();
        // The cover hides the marks of the splash and fills the screen from edge to edge.
        layers.insert(layers.begin(), {{"image", "images/cover.jpg", {whole.x, 0, whole.w, whole.h}, white, 20}, // The faces are at the top.
                                       {"image", "gui/icon/load_shade.svg", {0, low, wide, screen.h - low}, white, 20},
                                       {"image", "gui/icon/load_corner.svg", {wide - 340, 0, 340, 124}, white, 20}});
    }
    for (auto &layer : layers) {
        layer.color.a = Uint8(layer.color.a * light);
        picture.push_back(layer);
    }
    SDL_SetRenderDrawColor(r, 0, 0, 0, 255);
    SDL_RenderClear(r);
    canvas.draw(font, picture);
    SDL_RenderPresent(r);
}

// False when the player leaves or the game cannot start without a download.
inline bool launchUpdates(SDL_Renderer *r, const Files &files, const Json &config, Content &content,
                          const std::function<void(const Files &, Progress &)> &prove) {
    if (config.value("canvas", "") != "failoria" || !fs::exists(files.root / "updates.json"))
        return true;
    bool mandatory = false;
    try {
        auto settings = files.json("updates.json");
        mandatory = settings.value("required", false);
        std::unique_ptr<char, decltype(&SDL_free)> pref(SDL_GetPrefPath("GCDEV", "failoria"),
                                                        SDL_free);
        check(bool(pref), "Missing cache location");
        string utf8 = pref.get();
        auto home = fs::path(std::u8string(utf8.begin(), utf8.end()));
        int lang = 0;
        const auto settingsName = settingsFile(home);
        if (fs::exists(home / settingsName)) {
            try {
                lang = std::clamp(Files(home).json(settingsName).value("slang", 1), 1, 3) - 1;
            } catch (const std::exception &e) {
                SDL_Log("Language: %s", e.what());
            }
        }
        Screen screen;
        screen.fit(r);
        SDL_SetRenderDrawBlendMode(r, SDL_BLENDMODE_BLEND);
        Canvas canvas(r, files, config);
        Font font(r, files.read(config.at("font"), 8 << 20));
        const bool thin = mandatory;
        const string page = settings.value("page", "https://failoria.sbs/app");
        // The check often ends at once; let the poster appear calmly first.
        const auto opened = SDL_GetTicks();
        auto turned = opened;
        bool quiet = true;
        constexpr Uint64 settle = 1200;
        for (;;) {
            Progress progress;
            auto worker = std::async(std::launch::async, [&] {
                return updateContent(files, home / "assets", settings, progress,
                                     [&](const Files &candidate) { prove(candidate, progress); });
            });
            // An exception while drawing must not leave the worker waiting for input.
            struct CancelOnExit {
                Progress &progress;
                ~CancelOnExit() { progress.cancel = true; }
            } guard{progress};
            bool failed = false, retry = false, quit = false;
            Speed speed;
            for (;;) {
                SDL_Event ev;
                while (SDL_PollEvent(&ev)) {
                    const auto prompt = progress.prompt.load();
                    const bool stale = prompt == Prompt::application;
                    bool choice = failed || stale || prompt == Prompt::install || prompt == Prompt::update;
                    bool accept = false, cancel = false;
                    if (ev.type == SDL_EVENT_QUIT)
                        quit = true;
                    if (ev.type == SDL_EVENT_MOUSE_BUTTON_DOWN && ev.button.button == SDL_BUTTON_LEFT) {
                        SDL_ConvertEventToRenderCoordinates(r, &ev);
                        const auto [go, back] = updateButtons();
                        const SDL_FPoint finger{ev.button.x - screen.left(), ev.button.y - screen.top()};
                        accept = choice && SDL_PointInRectFloat(&finger, &go);
                        cancel = SDL_PointInRectFloat(&finger, &back);
                    }
                    if (ev.type == SDL_EVENT_KEY_DOWN && !ev.key.repeat) {
                        accept = ev.key.key == SDLK_RETURN || ev.key.key == SDLK_SPACE;
                        cancel = ev.key.key == SDLK_ESCAPE || ev.key.key == SDLK_AC_BACK;
                    }
                    if (cancel && failed)
                        return false;
                    if (quit || cancel)
                        progress.cancel = true;
                    else if (accept && choice) {
                        if (failed)
                            retry = true;
                        else if (stale)
                            SDL_OpenURL(page.c_str()); // And keep the question: the player comes back to it.
                        else
                            progress.prompt = Prompt::accept;
                    }
                }
                if (quit)
                    return false;
                if (retry)
                    break;
                const auto prompt = progress.prompt.load();
                const bool line = !failed && prompt != Prompt::install && prompt != Prompt::update &&
                                  prompt != Prompt::application && !progress.total && !progress.verifying.load();
                if (line != quiet) {
                    quiet = line;
                    turned = SDL_GetTicks();
                }
                if (progress.total) speed.see(progress.received);
                screen.fit(r);
                paintUpdate(r, canvas, font, screen, progress, speed, lang, thin, settings.value("app", ""), failed,
                            std::min(1.f, float(SDL_GetTicks() - turned) / 400), quiet);
                if (failed) {
                    SDL_Delay(16);
                    continue;
                }
                if (worker.wait_for(std::chrono::milliseconds(16)) != std::future_status::ready ||
                    (!progress.cancel && SDL_GetTicks() - opened < settle))
                    continue;
                content = worker.get();
                if (!thin || content.revision)
                    break;
                if (progress.cancel)
                    return false;
                failed = true;
            }
            if (!retry)
                break;
        }
    } catch (const std::exception &e) {
        SDL_Log("Launcher: %s", e.what());
        return !mandatory;
    }
    return true;
}
} // namespace valkyrie
