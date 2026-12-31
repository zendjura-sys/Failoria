#pragma once
#include "update.hpp"
#include "render.hpp"
#include <future>
namespace valkyrie {
inline void validateMedia(const Files &candidate, const Json &config) {
    auto validate = [&](const string &name) {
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
        } else {
            Image image(candidate, name);
        }
    };
    for (const auto &entry : candidate.overrides)
        validate(entry.first);
    if (candidate.patch)
        for (const auto &entry : *candidate.patch)
            validate(entry.first);
    Audio audio;
    audio.load(candidate, config);
}

inline void paintUpdate(SDL_Renderer *r, Canvas &canvas, Font &font, const Progress &progress,
                        int lang) {
    const SDL_Color white{255, 255, 255, 255}, gold{255, 222, 157, 255};
    size_t total = progress.total, done = progress.received;
    const char *checking[] = {"Перевірка оновлень", "Проверка обновлений", "Checking for updates"};
    const char *loading[] = {"Завантаження ресурсів", "Загрузка ресурсов", "Downloading assets"};
    const char *ready[] = {"Перевірка ресурсів", "Проверка ресурсов", "Verifying assets"};
    const char *skip[] = {"Пропустити", "Пропустить", "Skip"};
    string label = !total ? checking[lang] : done >= total ? ready[lang] : loading[lang];
    float fraction = total ? std::min(1.f, float(done) / total) : 0;
    auto mb = [](size_t bytes) {
        char s[32];
        SDL_snprintf(s, sizeof(s), "%.2f", double(bytes) / 1048576);
        return string(s);
    };
    string detail =
        total ? mb(done) + " / " + mb(total) + " MB    " + std::to_string(int(fraction * 100)) + "%"
              : "";
    std::vector<Layer> layers = {
        {"image", "images/cover.jpg", {0, 0, 1280, 720}, white, 20},
        {"image", "gui/shade.png", {0, 0, 1280, 720}, white, 20},
        {"image", "gui/title/failoria.png", {54, 36, 482, 161}, white, 20},
        {"frame", "gui/sys/panel.png", {46, 302, 505, 275}, white, 20},
        {"title", label, {72, 327, 453, 61}, gold, 36},
        {"box", "", {96, 404, 405, 7}, {77, 66, 93, 255}, 20},
        {"box", "", {96, 404, 405 * fraction, 7}, gold, 20},
        {"text", detail, {90, 423, 415, 39}, white, 23},
        {"plate", "gui/sys/plate_idle.png", {170, 478, 250, 60}, white, 20},
        {"text", skip[lang], {170, 478, 250, 60}, white, 25}};
    SDL_SetRenderDrawColor(r, 0, 0, 0, 255);
    SDL_RenderClear(r);
    canvas.draw(font, layers);
    SDL_RenderPresent(r);
}

inline bool launchUpdates(SDL_Renderer *r, Files &files, const Json &config, Audio &audio) {
    if (config.value("canvas", "") != "failoria" || !fs::exists(files.root / "updates.json"))
        return true;
    try {
        auto settings = files.json("updates.json");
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
        Progress progress;
        auto worker = std::async(std::launch::async, [&] {
            return updateAssets(files, home / "assets", settings, progress,
                                [&](const Files &candidate) { validateMedia(candidate, config); });
        });
        bool quit = false;
        do {
            SDL_Event ev;
            while (SDL_PollEvent(&ev)) {
                if (ev.type == SDL_EVENT_QUIT)
                    quit = true;
                if (ev.type == SDL_EVENT_MOUSE_BUTTON_DOWN) {
                    SDL_ConvertEventToRenderCoordinates(r, &ev);
                    if (ev.button.x >= 170 && ev.button.x <= 420 && ev.button.y >= 478 &&
                        ev.button.y <= 538)
                        progress.cancel = true;
                }
                if (quit || (ev.type == SDL_EVENT_KEY_DOWN &&
                             (ev.key.key == SDLK_ESCAPE || ev.key.key == SDLK_AC_BACK)))
                    progress.cancel = true;
            }
            paintUpdate(r, canvas, font, progress, lang);
        } while (worker.wait_for(std::chrono::milliseconds(16)) != std::future_status::ready);
        auto next = worker.get();
        if (quit)
            return false;
        if (next.patch || !next.overrides.empty()) {
            Audio fresh;
            fresh.load(next, config);
            audio = std::move(fresh);
            files = std::move(next);
        }
    } catch (const std::exception &e) {
        SDL_Log("Launching bundled game: %s", e.what());
    }
    return true;
}
} // namespace valkyrie
