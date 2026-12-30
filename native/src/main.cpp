#include "story.hpp"
#include "display.hpp"
#include "effects.hpp"
#include <SDL3/SDL_main.h>
#include <iostream>
#include <optional>
#ifdef PACK_URL
#include "update.hpp"
#include <future>
#endif

using namespace gc;
constexpr SDL_Color cream{255, 246, 226, 255}, gold{255, 216, 145, 255}, night{16, 19, 45, 245};
struct Control {
    SDL_FRect rect;
    int id;
};

class Player {
    SDL_Renderer *r;
    Font body, title;
    Texture cover, logo, hall, elia;
    Story novel, arena;
    std::optional<Story> mod;
#ifdef PACK_URL
    std::future<string> update;
    bool checking = false;
    void check() {
        auto cache = dir + "story.pack";
        SDL_PathInfo info{};
        if (SDL_GetPathInfo(cache.c_str(), &info) && info.size <= 4194304) {
            try {
                novel = verifyPack(read(cache), PACK_KEY, novel);
            } catch (const std::exception &) {
                SDL_Log("Ignoring obsolete or invalid story cache");
            }
        }
        try {
            update =
                std::async(std::launch::async, [] { return fetch(string(PACK_URL) + "/latest.pack"); });
            checking = true;
        } catch (const std::exception &) {
            SDL_Log("Update worker unavailable");
        }
    }
    void install() {
        checking = false;
        try {
            auto bytes = update.get();
            auto fresh = verifyPack(bytes, PACK_KEY, novel);
            write(dir + "story.pack", bytes);
            if (!problem)
                novel = std::move(fresh);
        } catch (const std::exception &) {
            SDL_Log("No verified newer content. Using local story.");
        }
    }
#endif
    const Story *current;
    std::optional<Run> run;
    std::vector<Control> controls;
    string dir, activeScene;
    float started = 0;
    std::vector<string> past;
    int page = 0, panel = 0;
    bool automatic = false;
    Uint64 deadline = 0;
    void checkpoint() {
        if (past.size() == 100)
            past.erase(past.begin());
        past.push_back(run->save());
    }
    int lang = 0, quality = 0, limit = 60, weatherMode = 1;
    bool settings = false, problem = false, keyboard = false;
    float impact = -10, now = 0;
    string tr(string uk, string ru, string en) const { return lang == 0 ? uk : lang == 1 ? ru : en; }
    string text(const Json &values) const {
        string line = values.at(lang);
        auto pos = line.find("[hero]");
        if (pos != string::npos)
            line.replace(pos, 6, run->name);
        return line;
    }
    void fill(SDL_FRect rect, SDL_Color color) {
        SDL_SetRenderDrawColor(r, color.r, color.g, color.b, color.a);
        SDL_RenderFillRect(r, &rect);
    }
    void button(int id, SDL_FRect box, const string &label, bool active = false) {
        controls.push_back({box, id});
        fill(box, active ? gold : night);
        SDL_SetRenderDrawColor(r, 222, 187, 121, 160);
        SDL_RenderRect(r, &box);
        body.print(label, {box.x + 9, box.y + 3, box.w - 18, box.h - 6}, 26, active ? night : cream);
    }
    string slot(int index = 0) const {
        return dir + "save-" + current->id() + "." + current->root.at("revision").dump() + "." +
               std::to_string(index) + ".json";
    }
    void write(const string &path, const string &data) {
        auto tmp = path + ".new";
        if (!SDL_SaveFile(tmp.c_str(), data.data(), data.size()) ||
            !SDL_RenamePath(tmp.c_str(), path.c_str()))
            problem = true;
    }

  public:
    void startedForCapture() { started = now - 1; }
    bool failed() const { return problem; }
    bool quit = false;
    int fps = 60;
    Player(SDL_Renderer *renderer, string sandbox, bool network)
        : r(renderer), body(r, "ShoreText.ttf"), title(r, "ShoreTitle.ttf"), cover(image(r, "cover.jpg")),
          logo(image(r, "failoria.png")), hall(image(r, "hall.jpg")), elia(image(r, "elia.png")),
          novel(read(asset("game.json"))), arena(read(asset("arena.json"))), current(&novel) {
        if (!sandbox.empty()) {
            dir = sandbox;
            return;
        }
        auto path = SDL_GetPrefPath("GCDEV", "FailoriaLab");
        require(path != nullptr);
        dir = path;
        SDL_free(path);
#ifdef PACK_URL
        if (network)
            check();
#endif
        SDL_PathInfo stat{};
        if (SDL_GetPathInfo((dir + "mod.json").c_str(), &stat)) {
            try {
                require(stat.size <= 4 * 1024 * 1024);
                mod.emplace(read(dir + "mod.json"));
                require(mod->id() != novel.id() && mod->id() != arena.id());
            } catch (const std::exception &) {
                mod.reset();
                problem = true;
            }
        }
        if (SDL_GetPathInfo((dir + "options.json").c_str(), &stat)) {
            try {
                auto p = decode(read(dir + "options.json"));
                lang = std::clamp(p.at("lang").get<int>(), 0, 2);
                quality = std::clamp(p.at("quality").get<int>(), 0, 3);
                int cap = p.at("limit");
                if (cap == 30 || cap == 60 || cap == 90 || cap == 120)
                    limit = cap;
                weatherMode = std::clamp(p.at("weather").get<int>(), 0, 2);
            } catch (const std::exception &) {
                problem = true;
            }
        }
    }
    void save() {
        if (run)
            write(slot(), run->save());
    }
    void activate(int id) {
        problem = false;
        if (id <= 3) {
            activeScene.clear();
            panel = 0;
            past.clear();
            automatic = false;
        }
        if (id == 0) {
            save();
            if (!problem)
                run.reset();
            settings = false;
        } else if (id == 1)
            run.emplace(*current);
        else if (id == 2) {
            try {
                run.emplace(Run::load(*current, read(slot())));
            } catch (const std::exception &) {
                problem = true;
            }
        } else if (id == 3)
            current = current == &novel ? &arena : current == &arena && mod ? &*mod : &novel;
        else if (id == 4)
            settings = !settings;
        else if (id >= 5 && id <= 8) {
            if (id == 5)
                lang = (lang + 1) % 3;
            if (id == 6)
                quality = (quality + 1) % 4;
            if (id == 7)
                limit = limit == 120 ? 30 : limit + 30;
            if (id == 8)
                weatherMode = (weatherMode + 1) % 3;
            write(dir + "options.json",
                  Json{{"lang", lang}, {"quality", quality}, {"limit", limit}, {"weather", weatherMode}}
                      .dump());
        } else if (run) {
            auto &g = *run;
            deadline = 0;
            if (id != 10 && id != 19)
                automatic = false;
            if (id == 13 || id == 15) {
                panel = id;
                page = 0;
                return;
            }
            if (id == 14) {
                if (!past.empty()) {
                    run.emplace(Run::load(*current, past.back()));
                    past.pop_back();
                    save();
                }
                return;
            }
            if (id == 16) {
                panel = 0;
                return;
            }
            if (id == 17) {
                page++;
                return;
            }
            if (id == 18) {
                if (page)
                    page--;
                return;
            }
            if (id == 19) {
                automatic = !automatic;
                return;
            }
            if (id >= 50) {
                int index = id % 10;
                if (id < 60)
                    write(slot(index), g.save());
                else {
                    try {
                        run.emplace(Run::load(*current, read(slot(index))));
                        past.clear();
                        save();
                    } catch (const std::exception &) {
                        problem = true;
                    }
                }
                if (!problem)
                    panel = 0;
                return;
            }
            if (id == 10) {
                if (g.done()) {
                    activate(0);
                    return;
                }
                if (g.action() == "name" && g.name.empty())
                    return;
                if (g.action() == "skills" && g.chosen.size() != 6)
                    return;
                checkpoint();
                g.next();
                if (g.action() == "skills")
                    past.clear();
            } else if (id == 11 || id == 12) {
                past.clear();
                g.fight(id == 12);
                impact = now;
            } else if (id >= 30)
                g.toggle(id - 30);
            else if (id >= 20) {
                checkpoint();
                g.choose(id - 20);
                if (g.action() == "skills")
                    past.clear();
            }
            save();
        }
    }
    void event(SDL_Event &e) {
        if (e.type == SDL_EVENT_QUIT) {
            save();
            quit = true;
        }
        if (e.type == SDL_EVENT_WILL_ENTER_BACKGROUND)
            save();
        if (e.type == SDL_EVENT_MOUSE_BUTTON_DOWN && e.button.button == SDL_BUTTON_LEFT) {
            SDL_ConvertEventToRenderCoordinates(r, &e);
            SDL_FPoint p{e.button.x, e.button.y};
            for (auto b : controls)
                if (SDL_PointInRectFloat(&p, &b.rect)) {
                    activate(b.id);
                    return;
                }
        }
        if (panel) {
            if (e.type == SDL_EVENT_KEY_DOWN && (e.key.key == SDLK_ESCAPE || e.key.key == SDLK_AC_BACK))
                activate(16);
            return;
        }
        if (e.type == SDL_EVENT_TEXT_INPUT && run && run->action() == "name") {
            string next = run->name + e.text.text;
            if (SDL_utf8strlen(next.c_str()) <= 16 && next.find_first_of("[]{}\n\r") == string::npos)
                run->name = next;
        }
#ifdef PACK_URL
        if (checking)
            return;
#endif
        if (e.type != SDL_EVENT_KEY_DOWN || e.key.repeat)
            return;
        auto key = e.key.key;
        if (key == SDLK_ESCAPE || key == SDLK_AC_BACK) {
            if (run || settings)
                activate(0);
            else
                quit = true;
        } else if (run && run->action() == "name" && key == SDLK_BACKSPACE && !run->name.empty()) {
            auto &n = run->name;
            size_t i = n.size() - 1;
            while (i && (n[i] & 0xc0) == 0x80)
                --i;
            n.resize(i);
        } else if (run && run->action() != "name" && key == SDLK_BACKSPACE)
            activate(14);
        else if (key == SDLK_RETURN || key == SDLK_SPACE) {
            if (!run && !settings)
                activate(1);
            else if (run && run->action() == "battle")
                activate(11);
            else if (run && !run->node().contains("choices") &&
                     (key != SDLK_SPACE || run->action() != "name"))
                activate(10);
        } else if (key >= SDLK_1 && key <= SDLK_3 && run && run->node().contains("choices") &&
                   size_t(key - SDLK_1) < run->node().at("choices").size())
            activate(20 + key - SDLK_1);
    }
    void frame(SDL_Window *w) {
        controls.clear();
        now = SDL_GetTicks() * .001f;
        if (automatic && run) {
            if (run->done() || !run->action().empty() || run->node().contains("choices"))
                automatic = false;
            else if (!deadline)
                deadline =
                    SDL_GetTicks() + 1600 + 55 * SDL_utf8strlen(text(run->node().at("text")).c_str());
            else if (SDL_GetTicks() >= deadline)
                activate(10);
        }
        const bool naming = !panel && run && run->action() == "name";
        if (naming != keyboard) {
            keyboard = naming;
            if (naming) {
                SDL_Rect area{140, 150, 720, 64};
                SDL_SetTextInputArea(w, &area, 0);
                SDL_StartTextInput(w);
            } else
                SDL_StopTextInput(w);
        }
        auto display = SDL_GetCurrentDisplayMode(SDL_GetDisplayForWindow(w));
        int cap = display && display->refresh_rate > 1 ? int(display->refresh_rate + .5f) : 60;
        auto device = SDL_GetPointerProperty(SDL_GetRendererProperties(r),
                                             SDL_PROP_RENDERER_GPU_DEVICE_POINTER, nullptr);
        bool eco = quality == 1 || (quality == 0 && !device);
        fps = std::min(cap, eco ? 30 : quality == 3 ? limit : 60);
        SDL_SetRenderDrawColor(r, 12, 14, 35, 255);
        SDL_RenderClear(r);
        float zoom = eco || !weatherMode ? 0 : std::sin(now * .65f) * 4 + 4;
        SDL_FRect bg{-zoom, -zoom, 1280 + zoom * 2, 720 + zoom * 2};
        SDL_RenderTexture(r, run ? hall.get() : cover.get(), nullptr, &bg);
        if (!run) {
            for (int x = 0; x < 900; x += 4)
                fill({float(x), 0, 4, 720}, {11, 15, 42, Uint8(std::min(232, (900 - x) * 4 / 10))});
        }
        if (weatherMode)
            weather(r, now, weatherMode, eco ? 18 : quality == 2 ? 110 : 60);
        const string menu = tr("Меню", "Меню", "Menu");
        const string language = tr("Українська", "Русский", "English");
#ifdef PACK_URL
        if (checking) {
            if (update.wait_for(std::chrono::seconds(0)) == std::future_status::ready)
                install();
            else {
                body.print(tr("Перевірка оновлень…", "Проверка обновлений…", "Checking for updates…"),
                           {36, 300, 530, 90}, 34, gold);
                return;
            }
        }
#endif
        if (!run && !settings) {
            SDL_FRect art{55, 69, 480, 160};
            SDL_RenderTexture(r, logo.get(), nullptr, &art);
            title.print(tr("Не той призов, не та Система", "Не тот призыв, не та Система",
                           "Wrong Summon, Wrong System"),
                        {48, 221, 500, 54}, 36, cream);
            button(1, {85, 305, 395, 62}, tr("Почати", "Начать", "Start"), true);
            SDL_PathInfo stat{};
            if (SDL_GetPathInfo(slot().c_str(), &stat))
                button(2, {85, 381, 395, 62}, tr("Продовжити", "Продолжить", "Continue"));
            button(3, {85, 457, 395, 62}, tr("Сценарій", "Сценарий", "Story") + "  /  " + current->id());
            button(4, {85, 533, 395, 62}, tr("Налаштування", "Настройки", "Settings"));
            button(5, {85, 609, 395, 62}, language);
        } else if (!run) {
            const string levels[] = {tr("Авто", "Авто", "Auto"), tr("Економія", "Экономия", "Battery"),
                                     tr("Якість", "Качество", "Quality"),
                                     tr("Вручну", "Вручную", "Manual")};
            const string modes[] = {tr("Вимкнено", "Выкл.", "Off"), tr("Іскри", "Искры", "Sparks"),
                                    tr("Дощ", "Дождь", "Rain")};
            button(0, {60, 40, 180, 55}, menu);
            button(5, {60, 140, 490, 68}, language);
            button(6, {60, 225, 490, 68}, tr("Графіка", "Графика", "Graphics") + " / " + levels[quality]);
            if (quality == 3)
                button(7, {60, 310, 490, 68}, std::to_string(limit) + " FPS");
            button(8, {60, 395, 490, 68},
                   tr("Ефекти", "Эффекты", "Effects") + " / " + modes[weatherMode]);
            body.print(string(SDL_GetRendererName(r)) + " · " + std::to_string(fps) + " FPS",
                       {60, 489, 490, 58}, 26, gold);
        } else if (panel)
            drawPanel();
        else
            drawGame(menu);
        if (problem)
            body.print(
                tr("Не вдалося відкрити або записати файл", "Ошибка чтения или записи", "File error"),
                {180, 660, 920, 56}, 26, gold);
    }
    void drawPanel() {
        fill({40, 40, 1200, 626}, night);
        button(16, {993, 64, 210, 60}, tr("Закрити", "Закрыть", "Close"));
        title.print(panel == 13 ? tr("Історія", "История", "History")
                                : tr("Збереження", "Сохранения", "Saves"),
                    {76, 60, 680, 66}, 42, gold, false);
        if (panel == 13) {
            int shown = 0, skip = 3 * page;
            for (auto it = past.rbegin(); it != past.rend(); ++it) {
                auto entry = Run::load(*current, *it);
                const auto &n = entry.node();
                if (!n.contains("text") || skip-- > 0)
                    continue;
                if (shown == 3) {
                    button(17, {77, 573, 250, 58}, tr("Раніше", "Ранее", "Older"));
                    break;
                }
                float y = 146 + shown++ * 139;
                body.print(n.contains("speaker") ? text(n.at("speaker")) : "Failoria", {78, y, 1100, 35},
                           26, gold, false);
                body.print(text(n.at("text")), {78, y + 36, 1100, 94}, 28, cream, false);
            }
            if (page)
                button(18, {936, 573, 250, 58}, tr("Пізніше", "Позже", "Newer"));
        } else
            for (int i = 1; i <= 3; i++) {
                float y = 75 + i * 130;
                body.print(tr("Слот ", "Слот ", "Slot ") + std::to_string(i), {85, y, 240, 64}, 32, cream,
                           false);
                button(50 + i, {500, y, 320, 64}, tr("Зберегти", "Сохранить", "Save"));
                SDL_PathInfo info{};
                if (SDL_GetPathInfo(slot(i).c_str(), &info))
                    button(60 + i, {845, y, 320, 64}, tr("Завантажити", "Загрузить", "Load"));
            }
    }
    void drawGame(const string &menu) {
        auto &g = *run;
        auto &n = g.node();
        auto action = g.action();
        string next = tr("Далі", "Далее", "Next");
        auto scene = n.value("scene", "");
        if (scene != activeScene) {
            activeScene = scene;
            started = now;
        }
        float light = weatherMode ? std::max(0.f, 1 - (now - impact) * 4) : 0.f;
        if (!scene.empty())
            for (auto &layer : g.game.scenes.at(scene)) {
                auto p = layer.sample(weatherMode ? (now - started) * 1000 : 120001);
                if (layer.asset == "crystal") {
                    crystal(r, (weatherMode ? now : 0) + p.angle * 0.017453293f, light, p);
                } else {
                    SDL_FRect pose{p.x - 289 * p.scale, p.y - 316 * p.scale, 578 * p.scale,
                                   632 * p.scale};
                    SDL_SetTextureAlphaModFloat(elia.get(), p.alpha);
                    SDL_RenderTextureRotated(r, elia.get(), nullptr, &pose, p.angle, nullptr,
                                             SDL_FLIP_NONE);
                }
            }
        if (action == "battle" && light > 0)
            fill({0, 0, 1280, 720}, {130, 215, 255, Uint8(light * 30)});
        button(0, {24, 20, 145, 55}, menu);
        if (!past.empty()) {
            button(13, {180, 20, 170, 55}, tr("Історія", "История", "History"));
            button(14, {361, 20, 145, 55}, tr("Назад", "Назад", "Back"));
        }
        button(15, {517, 20, 205, 55}, tr("Збереження", "Сохранения", "Saves"));
        if (action.empty() && !g.done() && !n.contains("choices"))
            button(19, {733, 20, 155, 55}, tr("Авто", "Авто", "Auto"), automatic);
        button(5, {1060, 20, 195, 55}, tr("Українська", "Русский", "English"));
        if (action == "name") {
            fill({90, 98, 1100, 208}, night);
            title.print(tr("Твоє ім’я", "Твоё имя", "Your name"), {120, 113, 800, 54}, 37, gold);
            body.print(g.name + "|", {130, 183, 730, 80}, 36, cream);
            button(10, {920, 174, 210, 75}, next, !g.name.empty());
        } else if (action == "skills") {
            fill({20, 85, 1240, 615}, night);
            title.print(tr("Обери навички", "Выбери навыки", "Choose skills") + "   " +
                            std::to_string(g.chosen.size()) + " / 6",
                        {40, 96, 1200, 54}, 40, gold);
            for (int i = 0; i < 12; i++) {
                const auto &skill = g.game.root.at("skills").at(g.hand[i]);
                button(30 + i, {48.f + 400 * (i % 3), 165.f + 109 * (i / 3), 384, 94},
                       skill.at("rank").get<string>() + " · " + text(skill.at("text")),
                       g.chosen.count(g.hand[i]));
            }
            button(10, {480, 613, 320, 62}, next, g.chosen.size() == 6);
        } else {
            fill({36, 456, 1208, 240}, night);
            string speaker = n.contains("speaker") ? text(n.at("speaker")) : "Failoria";
            if (action == "battle")
                speaker = "HP " + std::to_string(g.hp) + "   /   " + tr("Ворог", "Враг", "Enemy") + " " +
                          std::to_string(g.enemy);
            body.print(speaker, {70, 468, 1100, 40}, 27, gold, false);
            body.print(text(n.at("text")), {70, 511, 1130, 97}, 30, cream, false);
            if (n.contains("choices")) {
                int i = 0;
                for (auto &opt : n.at("choices")) {
                    button(20 + i, {160, 377.f - 78 * i, 960, 70}, text(opt.at("text")));
                    i++;
                }
            } else if (action == "battle") {
                button(11, {900, 620, 308, 56}, tr("Удар", "Удар", "Strike"), true);
                if (g.potions && g.hp < 100)
                    button(12, {70, 620, 300, 56},
                           tr("Зілля", "Зелье", "Potion") + " × " + std::to_string(g.potions));
            } else
                button(10, {924, 620, 284, 56}, g.done() ? menu : next, true);
        }
    }
};
int main(int argc, char **argv) {
    if (!SDL_Init(SDL_INIT_VIDEO))
        return 1;
    auto w =
        SDL_CreateWindow("Failoria Lab", 1280, 720, SDL_WINDOW_RESIZABLE | SDL_WINDOW_HIGH_PIXEL_DENSITY);
    if (!w)
        return 2;
    auto r = SDL_CreateRenderer(w, "gpu");
    if (!r)
        r = SDL_CreateRenderer(w, nullptr);
    if (!r)
        return 3;
    SDL_SetRenderLogicalPresentation(r, 1280, 720, SDL_LOGICAL_PRESENTATION_LETTERBOX);
    SDL_SetRenderDrawBlendMode(r, SDL_BLENDMODE_BLEND);
#ifdef PACK_URL
    bool network = curl_global_init(CURL_GLOBAL_DEFAULT) == CURLE_OK;
#else
    bool network = false;
#endif
    int code = 0;
    try {
        bool capture = argc == 3 && string(argv[1]) == "--capture";
        string sandbox = capture ? string(argv[2]) + "capture-data/" : "";
        if (capture)
            require(SDL_CreateDirectory(sandbox.c_str()));
        Player app(r, sandbox, network);
        if (capture) {
            const string prefix = argv[2];
            auto snap = [&](string name) {
                app.frame(w);
                app.startedForCapture();
                app.frame(w);
                auto shot = SDL_RenderReadPixels(r, nullptr);
                require(shot && SDL_SaveBMP(shot, (prefix + name + ".bmp").c_str()));
                SDL_DestroySurface(shot);
            };
            snap("title");
            app.activate(1);
            app.activate(10);
            app.activate(10);
            snap("scene");
            app.activate(13);
            snap("history");
            app.activate(16);
            app.activate(15);
            app.activate(51);
            app.activate(14);
            app.activate(15);
            snap("slots");
            app.activate(61);
            require(!app.failed());
            app.activate(0);
            app.activate(3);
            app.activate(1);
            app.activate(20);
            app.activate(10);
            snap("arena");
        } else
            while (!app.quit) {
                auto tick = SDL_GetTicksNS();
                app.frame(w);
                SDL_RenderPresent(r);
                SDL_Event e;
                while (SDL_PollEvent(&e)) {
                    app.event(e);
                    if (app.quit || e.type == SDL_EVENT_MOUSE_BUTTON_DOWN || e.type == SDL_EVENT_KEY_DOWN)
                        break;
                }
                auto elapsed = SDL_GetTicksNS() - tick;
                Uint64 target = 1000000000ull / app.fps;
                if (elapsed < target)
                    SDL_DelayNS(target - elapsed);
            }
    } catch (const std::exception &error) {
        SDL_Log("Failoria: %s", error.what());
        code = 4;
    }
#ifdef PACK_URL
    if (network)
        curl_global_cleanup();
#endif
    SDL_DestroyRenderer(r);
    SDL_DestroyWindow(w);
    SDL_Quit();
    return code;
}
