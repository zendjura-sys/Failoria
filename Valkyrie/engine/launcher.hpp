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

inline void paintUpdate(SDL_Renderer *r, Canvas &canvas, Font &font, const Progress &progress,
                        int lang, bool thin, bool failed = false, float light = 1, bool quiet = false) {
    const SDL_Color white{255, 255, 255, 255}, gold{255, 222, 157, 255};
    size_t total = progress.total, done = progress.received;
    const char *checking[] = {"Перевірка оновлень", "Проверка обновлений", "Checking for updates"};
    const char *loading[] = {"Завантаження ресурсів", "Загрузка ресурсов", "Downloading assets"};
    const char *ready[] = {"Перевірка ресурсів", "Проверка ресурсов", "Verifying assets"};
    const char *skip[] = {"Пропустити", "Пропустить", "Skip"};
    const char *abortBtn[] = {"Скасувати", "Отменить", "Cancel"};
    const char *install[] = {"Завантажити гру", "Скачать игру", "Download game"};
    const char *update[] = {"Оновити гру", "Обновить игру", "Update game"};
    const char *retry[] = {"Повторити", "Повторить", "Retry"};
    const char *exit[] = {"Вийти", "Выйти", "Exit"};
    const char *problem[] = {"Гра недоступна", "Игра недоступна", "Game unavailable"};
    const char *later[] = {"Пізніше", "Позже", "Later"};
    const char *open[] = {"Завантажити", "Скачать", "Download"};
    const char *renew[] = {"Потрібен новий застосунок", "Нужно новое приложение", "A newer app is needed"};
    const char *why[] = {"Для нової глави. Збереження залишаться", "Для новой главы. Сохранения останутся", "For the new chapter. Saves stay"};
    const char *safe[] = {"збереження залишаться", "сохранения останутся", "saves stay"};
    const char *hint[] = {"Завантажене збережено. Перевірте мережу й місце", "Скачанное сохранено. Проверьте сеть и место", "Your download is kept. Check network and space"};
    const char *wifi[] = {"один раз, краще через Wi-Fi", "один раз, лучше через Wi-Fi", "only once, better over Wi-Fi"};
    const char *broke[] = {"Завантаження перервалося", "Загрузка прервалась", "Download interrupted"};
    const char *lost[] = {"Перевірте мережу й спробуйте ще раз", "Проверьте сеть и попробуйте ещё раз", "Check your network and try again"};
    auto prompt = progress.prompt.load();
    const bool stale = prompt == Prompt::application;
    bool asking = prompt == Prompt::install || prompt == Prompt::update || stale;
    const char *action = failed ? retry[lang] : stale ? open[lang] : prompt == Prompt::update ? update[lang] : install[lang];
    string label = !total ? checking[lang] : done >= total ? ready[lang] : loading[lang];
    float fraction = total ? std::min(1.f, float(done) / total) : 0;
    auto mb = [](size_t bytes) {
        char s[32];
        SDL_snprintf(s, sizeof(s), bytes < (10 << 20) ? "%.1f" : "%.0f", double(bytes) / 1048576);
        return string(s);
    };
    string detail =
        total ? mb(done) + " / " + mb(total) + " MB    " + std::to_string(int(fraction * 100)) + "%"
              : "";
    if (auto count = progress.verifying.load()) {
        auto verified = progress.verified.load();
        fraction = float(verified) / count;
        label = ready[lang];
        detail = std::to_string(verified) + " / " + std::to_string(count);
    }
    if (failed || asking) {
        label = failed ? (total ? broke : problem)[lang] : stale ? renew[lang] : "Failoria  " + progress.version;
        detail = failed ? (total ? hint : lost)[lang] : stale ? why[lang] : mb(total) + " MB · " + (prompt == Prompt::install ? wifi : safe)[lang];
    }
    const bool choice = failed || asking;
    const float back = choice ? 345.f : 170.f;
    const float width = choice ? 174.f : 250.f;
    const char *cancel = (!choice && total > 0) ? abortBtn[lang]
                         : (thin && !progress.installed) ? exit[lang] : asking ? later[lang] : skip[lang];
    std::vector<Layer> layers = {
        {"image", "images/cover.jpg", {0, 0, 1280, 720}, white, 20},
        {"image", "gui/shade.png", {0, 0, 1280, 720}, white, 20},
        {"image", "gui/title/failoria.png", {54, 36, 482, 161}, white, 20},
        {"frame", "gui/sys/panel.png", {46, 302, 505, 275}, white, 20},
        {"title", label, {72, 327, 453, 61}, gold, label.size() > 30 ? 27 : 36},
        {"box", "", {96, 404, 405, 7}, {77, 66, 93, 255}, 20},
        {"box", "", {96, 404, 405 * fraction, 7}, gold, 20},
        {"text", detail, {80, 423, 437, 39}, white, detail.size() > 40 ? 20 : 23},
        {"plate", "gui/sys/plate_idle.png", {back, 478, width, 60}, white, 20},
        {"text", cancel, {back, 478, width, 60}, white, 23}};
    if (choice) {
        layers.push_back({"plate", "gui/sys/plate_idle.png", {78, 478, 258, 60}, white, 20});
        layers.push_back({"text", action, {78, 478, 258, 60}, gold, 24});
    }
    // The splash picture with one line of text; the panel rises over it when there is something to decide or download.
    std::vector<Layer> picture = {{"image", "images/cover.jpg", {0, 0, 1280, 720}, white, 20},
                                  {"box", "", {0, 0, 1280, 720}, {0, 0, 0, 143}, 20},
                                  {"image", "gui/title/failoria.png", {274, 126, 732, 245}, white, 20},
                                  {"image", "gui/title/valkyrie.png", {411, 395, 193, 193}, white, 20},
                                  {"image", "gui/title/gcdev.png", {653, 371, 241, 241}, white, 20}};
    if (quiet)
        layers = {{"menuText", label, {121, 573, 1040, 160}, {16, 11, 34, 204}, 42},
                  {"menuText", label, {120, 570, 1040, 160}, {255, 251, 246, 255}, 42}};
    for (auto &layer : layers) {
        layer.color.a = Uint8(layer.color.a * light);
        picture.push_back(layer);
    }
    layers = std::move(picture);
    SDL_SetRenderDrawColor(r, 0, 0, 0, 255);
    SDL_RenderClear(r);
    canvas.draw(font, layers);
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
        SDL_SetRenderLogicalPresentation(r, 1280, 720, SDL_LOGICAL_PRESENTATION_LETTERBOX);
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
                        if (ev.button.y >= 478 && ev.button.y <= 538) {
                            accept = ev.button.x >= 78 && ev.button.x <= 336;
                            cancel = choice ? ev.button.x >= 345 && ev.button.x <= 519
                                            : ev.button.x >= 170 && ev.button.x <= 420;
                        }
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
                paintUpdate(r, canvas, font, progress, lang, thin, failed,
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
