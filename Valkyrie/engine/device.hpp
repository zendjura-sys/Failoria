#pragma once
#include "core.hpp"
#include <algorithm>
namespace valkyrie {
// What the phone or computer can afford. The chip's name does not matter: memory, cores and
// the measured time of a frame do, so a new or an unknown processor needs no list here.
struct Device {
    enum Tier { low, medium, high };
    Tier tier = high;
    int workers = 2;        // Threads that decode pictures.
    size_t textures = 0;    // Bytes of pictures kept in video memory.
    int lines = 1080;       // The tallest useful full-screen picture.

    static Tier rate(int megabytes, int cores, bool wide) {
        if (!wide || megabytes < 3600 || cores <= 4) return low;
        if (megabytes < 6500 || cores < 8) return medium;
        return high;
    }
    static Device detect(const string &wish = {}) {
        Device d;
        const int ram = SDL_GetSystemRAM(), cores = SDL_GetNumLogicalCPUCores();
        d.tier = rate(ram, cores, sizeof(void *) == 8);
#ifndef __ANDROID__
        // A desktop core is several times faster, so four of them are not a weak machine.
        if (ram >= 7000 && sizeof(void *) == 8) d.tier = cores >= 4 ? high : medium;
#endif
        if (wish == "low") d.tier = low;
        if (wish == "high") d.tier = high;
        d.workers = std::clamp(cores - 2, 1, d.tier == low ? 2 : 4);
        d.textures = size_t(d.tier == low ? 56 : d.tier == medium ? 96 : 160) << 20;
        d.lines = d.tier == low ? 720 : 1080;
        SDL_Log("Device: %d MB, %d cores, %d-bit, tier %d", ram, cores, int(sizeof(void *) * 8), d.tier);
        return d;
    }
};

// Remembers a graphics driver that did not survive the start, so the next launch takes another.
class DriverGuard {
    fs::path note;
    int fails = 0;
    string blamed;

  public:
    explicit DriverGuard(const string &app) {
        std::unique_ptr<char, decltype(&SDL_free)> home(SDL_GetPrefPath("GCDEV", app.c_str()), SDL_free);
        if (!home) return;
        note = utf8Path(home.get()) / "graphics.txt";
        std::ifstream in(note);
        in >> blamed >> fails;
    }
    // Two starts in a row that ended before the first seconds of the game.
    bool distrusts(const string &driver) const { return driver == blamed && fails >= 2; }
    void trying(const string &driver) {
        if (note.empty()) return;
        // Once a driver is known to be bad, keep the note while another one is used.
        if (fails >= 2 && driver != blamed) return;
        fails = driver == blamed ? fails + 1 : 1;
        blamed = driver;
        std::ofstream(note) << driver << ' ' << fails << '\n';
    }
    void survived(const string &driver) {
        if (driver != blamed || note.empty()) return;
        std::error_code ec;
        fs::remove(note, ec);
        blamed.clear();
        fails = 0;
    }
};

// OpenGL ES works on every phone of the last ten years and costs the processor less than Vulkan.
inline std::vector<string> graphicsOrder() {
    std::vector<string> wanted, result;
#ifdef __ANDROID__
    wanted = {"opengles2", "vulkan", "gpu", "software"};
#elif defined(_WIN32)
    wanted = {"direct3d11", "direct3d12", "opengl", "vulkan", "direct3d", "gpu", "software"};
#else
    wanted = {"metal", "opengl", "opengles2", "vulkan", "gpu", "software"};
#endif
    for (auto &name : wanted)
        for (int i = 0; i < SDL_GetNumRenderDrivers(); ++i)
            if (name == SDL_GetRenderDriver(i)) result.push_back(name);
    return result;
}
inline SDL_Renderer *openRenderer(SDL_Window *window, DriverGuard &guard, string &used) {
    if (const char *forced = SDL_GetHint(SDL_HINT_RENDER_DRIVER); forced && *forced) {
        used = forced;
        return SDL_CreateRenderer(window, nullptr);
    }
    for (bool second : {false, true})
        for (const auto &name : graphicsOrder()) {
            if (guard.distrusts(name) != second) continue;
            guard.trying(name);
            if (auto r = SDL_CreateRenderer(window, name.c_str())) {
                used = name;
                SDL_Log("Graphics: %s", name.c_str());
                return r;
            }
            SDL_Log("Graphics %s: %s", name.c_str(), SDL_GetError());
        }
    return SDL_CreateRenderer(window, nullptr);
}

// The same for sound: the system default first, then every other way to play it.
inline bool openSound() {
    // Short buffers crackle on cheap chips, and a story does not need instant sound.
    SDL_SetHintWithPriority(SDL_HINT_ANDROID_LOW_LATENCY_AUDIO, "0", SDL_HINT_DEFAULT);
    SDL_SetHintWithPriority(SDL_HINT_AUDIO_DEVICE_SAMPLE_FRAMES, "2048", SDL_HINT_DEFAULT);
    SDL_SetHintWithPriority(SDL_HINT_AUDIO_DEVICE_STREAM_ROLE, "Game", SDL_HINT_DEFAULT);
    return SDL_InitSubSystem(SDL_INIT_AUDIO);
}
inline SDL_AudioDeviceID openSpeaker() {
    const SDL_AudioSpec spec{SDL_AUDIO_S16, 2, 48000};
    auto open = [&] { return SDL_OpenAudioDevice(SDL_AUDIO_DEVICE_DEFAULT_PLAYBACK, &spec); };
    SDL_AudioDeviceID id = openSound() ? open() : 0;
    if (!id && !SDL_GetHint(SDL_HINT_AUDIO_DRIVER)) {
        std::vector<string> names;
        for (int i = 0; i < SDL_GetNumAudioDrivers(); ++i) names.push_back(SDL_GetAudioDriver(i));
        for (const auto &name : names) {
            if (name == "dummy" || name == "disk") continue;
            SDL_QuitSubSystem(SDL_INIT_AUDIO);
            SDL_SetHint(SDL_HINT_AUDIO_DRIVER, name.c_str());
            if (SDL_InitSubSystem(SDL_INIT_AUDIO) && (id = open())) break;
        }
        SDL_ResetHint(SDL_HINT_AUDIO_DRIVER);
    }
    if (id) SDL_Log("Sound: %s", SDL_GetCurrentAudioDriver());
    else SDL_Log("Audio unavailable: %s", SDL_GetError());
    return id;
}
} // namespace valkyrie
