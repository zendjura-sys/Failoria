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

// Where the buttons of the window are drawn and where a finger finds them: the main one and the other.
inline std::pair<SDL_FRect, SDL_FRect> updateButtons(bool choice) {
    if (choice) return {{84, 480, 256, 54}, {354, 480, 160, 54}};
    return {{}, {174, 480, 250, 54}};
}

inline void paintUpdate(SDL_Renderer *r, Canvas &canvas, Font &font, const Progress &progress,
                        int lang, bool thin, const string &app, bool failed = false, float light = 1, bool quiet = false) {
    const SDL_Color white{255, 255, 255, 255};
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
    auto mb = [lang](size_t bytes) {
        char s[32];
        SDL_snprintf(s, sizeof(s), bytes < (10 << 20) ? "%.1f %s" : "%.0f %s", double(bytes) / 1048576,
                     lang == 2 ? "MB" : "МБ");
        return string(s);
    };
    string detail =
        total ? mb(done) + " / " + mb(total) + "  •  " + std::to_string(int(fraction * 100)) + "%"
              : "";
    if (auto count = progress.verifying.load()) {
        auto verified = progress.verified.load();
        fraction = float(verified) / count;
        label = ready[lang];
        detail = std::to_string(verified) + " / " + std::to_string(count);
    }
    if (failed || asking) {
        label = failed ? (total ? broke : problem)[lang] : stale ? renew[lang] : "Failoria  " + progress.version;
        detail = failed ? (total ? hint : lost)[lang] : stale ? why[lang] : mb(total) + "  •  " + (prompt == Prompt::install ? wifi : safe)[lang];
    }
    // The same frosted glass as everywhere in the game: see `looks` and `button` in failoria/screens.lua.
    const SDL_Color navy{27, 33, 64, 255}, soft{67, 75, 116, 255}, blue{63, 98, 216, 255};
    const bool choice = failed || asking;
    const auto [go, back] = updateButtons(choice);
    const char *cancel = (!choice && total > 0) ? abortBtn[lang]
                         : (thin && !progress.installed) ? exit[lang] : asking ? later[lang] : skip[lang];
    std::vector<Layer> layers;
    auto pane = [&](const char *type, SDL_FRect box, int radius, SDL_Color from, SDL_Color to, SDL_Color edge, float shadow) {
        Layer l{type, "", box, from, radius};
        l.to = to;
        l.edge = edge;
        l.shadow = shadow;
        layers.push_back(std::move(l));
    };
    auto button = [&](SDL_FRect box, const char *words, bool main) {
        const SDL_Color face = main ? blue : SDL_Color{255, 255, 255, 240};
        pane("round", box, 24, face, face, {255, 255, 255, Uint8(main ? 112 : 255)}, main ? 10 : 6);
        layers.push_back({main ? "bold" : "text", words, {box.x + 10, box.y, box.w - 20, box.h}, main ? white : navy, 23});
    };
    layers.push_back({"image", "images/cover.jpg", {0, 0, 1280, 720}, white, 20}); // Hides the marks of the splash.
    layers.push_back({"image", "gui/title/failoria.png", {58, 64, 482, 161}, white, 20});
    const SDL_Color cream{255, 240, 200, 255};
    layers.push_back({"image", "gui/icon/spark.svg", {209, 229, 15, 15}, cream, 20});
    layers.push_back({"bold", "RPG VISUAL NOVEL", {199, 222, 201, 30}, cream, 18});
    layers.push_back({"image", "gui/icon/spark.svg", {375, 229, 15, 15}, cream, 20});
    pane("glass", {47, 291, 504, 269}, 26, {255, 255, 255, 246}, {240, 246, 255, 226}, {255, 255, 255, 224}, 18);
    layers.push_back({"bold", label, {67, 313, 464, 42}, navy, label.size() > 44 ? 22 : 27});
    const char *working[] = {"Завантажуємо файли… Будь ласка, не закривайте гру.", "Идёт скачивание файлов… Пожалуйста, не закрывайте игру.", "Downloading files… Please keep the game open."};
    const char *proving[] = {"Ще трохи: перевіряємо, що все на місці.", "Ещё немного: проверяем, что всё на месте.", "Almost there: checking that everything is in place."};
    const char *fresh[] = {"Гру треба завантажити перед першим запуском.", "Игру нужно скачать перед первым запуском.", "The game has to be downloaded before the first start."};
    const char *newer[] = {"Є нова версія гри.", "Вышла новая версия игры.", "A new version of the game is out."};
    const char *sorry[] = {"Гра почекає на вас на цьому самому місці.", "Игра подождёт вас на этом же месте.", "The game will wait for you right here."};
    const char *under = failed ? sorry[lang] : stale || prompt == Prompt::update ? newer[lang] : asking ? fresh[lang]
                        : progress.verifying.load() || (total && done >= total) ? proving[lang] : total ? working[lang] : "";
    layers.push_back({"text", under, {67, 350, 464, 28}, soft, 15});
    const SDL_FRect rail{84, 391, 430, 16};
    pane("round", rail, 8, {25, 30, 70, 56}, {25, 30, 70, 56}, {0, 0, 0, 0}, 0);
    if (fraction > 0)
        pane("round", {rail.x, rail.y, std::max(16.f, rail.w * fraction), rail.h}, 8, {92, 120, 240, 255}, blue, {0, 0, 0, 0}, 0);
    layers.push_back({"text", detail, {67, 420, 464, 40}, soft, detail.size() > 60 ? 16 : 18});
    if (choice) button(go, action, true);
    button(back, cancel, false);
    // The edges of the screen: what the device says, the version and something useful to read.
    const SDL_Color dark{48, 56, 96, 235};
    layers.push_back({"image", "gui/icon/wifi.svg", {1198, 20, 24, 24}, failed ? SDL_Color{48, 56, 96, 80} : dark, 20});
    int percent = -1;
    SDL_GetPowerInfo(nullptr, &percent);
    if (percent >= 0) { // A computer without a battery shows none.
        pane("round", {1230, 25, 24, 13}, 4, {255, 255, 255, 60}, {255, 255, 255, 60}, dark, 0);
        pane("round", {1232, 27, std::max(3.f, 20.f * percent / 100), 9}, 2, dark, dark, {0, 0, 0, 0}, 0);
        pane("round", {1255, 29, 2, 5}, 1, dark, dark, {0, 0, 0, 0}, 0);
    }
    const char *tips[][3] = {
        {"Перевіряйте вільне місце перед великими оновленнями.", "Проверяйте свободное место перед установкой крупных обновлений.", "Check your free space before large updates."},
        {"Зв’язок зник? Завантаження продовжиться з того самого місця.", "Пропала связь? Загрузка продолжится с того же места.", "Lost the network? The download goes on from the same place."},
        {"Після завантаження грати можна й без інтернету.", "После загрузки играть можно и без интернета.", "Once downloaded, the game plays without the internet."},
        {"Ворог замахнувся? Саме час ухилитися.", "Враг замахнулся? Самое время уклониться.", "The enemy winds up? Time to dodge."},
        {"Друзі, які вам довіряють, виручать навіть після невдачі.", "Друзья, которые вам доверяют, выручат даже после неудачи.", "Friends who trust you will help even when you fail."}};
    const char *word[] = {"ПОРАДА:", "СОВЕТ:", "TIP:"};
    const string tip = tips[SDL_GetTicks() / 7000 % std::size(tips)][lang];
    const float first = canvas.boldWidth(word[lang], 15, font), rest = font.width(tip, 15), wide = first + 7 + rest;
    const float left = 640 - wide / 2;
    pane("glass", {left - 18, 663, wide + 36, 31}, 15, {255, 255, 255, 214}, {246, 250, 240, 196}, {255, 255, 255, 150}, 8);
    layers.push_back({"boldLeft", word[lang], {left, 663, first + 8, 31}, navy, 15});
    layers.push_back({"textLeft", tip, {left + first + 7, 663, rest + 12, 31}, navy, 15});
    // The splash picture with one line of text; the panel rises over it when there is something to decide or download.
    std::vector<Layer> picture = {{"image", "images/cover.jpg", {0, 0, 1280, 720}, white, 20},
                                  {"box", "", {0, 0, 1280, 720}, {0, 0, 0, 143}, 20},
                                  {"image", "gui/title/failoria.png", {274, 126, 732, 245}, white, 20},
                                  {"image", "gui/title/valkyrie.png", {411, 395, 193, 193}, white, 20},
                                  {"image", "gui/title/gcdev.png", {653, 371, 241, 241}, white, 20}};
    if (quiet)
        layers = {{"menuText", label, {121, 573, 1040, 160}, {16, 11, 34, 204}, 42},
                  {"menuText", label, {120, 570, 1040, 160}, {255, 251, 246, 255}, 42}};
    // The application and its pack of resources have versions of their own.
    // The worker writes the version before the size, so it may be read once the size is known.
    const char *pack[] = {"ресурси ", "ресурсы ", "resources "};
    string versions = app.empty() ? "" : "v" + app + "  •  ";
    if (total) versions += pack[lang] + progress.version + "  •  ";
    versions += "GCDEV Studio";
    layers.push_back({"boldLeft", versions, {25, 677, 400, 30}, {16, 24, 20, 190}, 15});
    layers.push_back({"boldLeft", versions, {24, 676, 400, 30}, white, 15});
    for (auto &layer : layers) {
        for (auto c : {&layer.color, &layer.to, &layer.edge}) c->a = Uint8(c->a * light);
        layer.shadow *= light;
        layer.fade = light;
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
                        const auto [go, back] = updateButtons(choice);
                        const SDL_FPoint finger{ev.button.x, ev.button.y};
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
                paintUpdate(r, canvas, font, progress, lang, thin, settings.value("app", ""), failed,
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
