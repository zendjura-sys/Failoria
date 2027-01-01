#pragma once
#include "device.hpp"
#include "systems.hpp"
#include <condition_variable>
#include <mutex>
#include <thread>
namespace valkyrie {
// One looping track. Everything here runs on the sound thread.
class Track {
    string bytes;
    std::unique_ptr<stb_vorbis, decltype(&stb_vorbis_close)> decoder{nullptr, stb_vorbis_close};
    int channels = 0, rate = 0;

  public:
    std::unique_ptr<SDL_AudioStream, decltype(&SDL_DestroyAudioStream)> stream{
        nullptr, SDL_DestroyAudioStream};
    float gain = 0, goal = 0;
    // Two seconds are ready in advance, so a busy moment of the game is not heard.
    static constexpr int seconds = 2;

    Track(const Files &f, const string &key, SDL_AudioDeviceID speaker) {
        bytes = f.read("audio/" + key + ".ogg", 32 << 20);
        int error = 0;
        decoder.reset(stb_vorbis_open_memory((const unsigned char *)bytes.data(), int(bytes.size()),
                                             &error, nullptr));
        check(bool(decoder), "Invalid track " + key);
        auto info = stb_vorbis_get_info(decoder.get());
        channels = info.channels;
        rate = int(info.sample_rate);
        check(channels == 1 || channels == 2, "Invalid channel count");
        SDL_AudioSpec spec{SDL_AUDIO_S16, channels, rate};
        stream.reset(SDL_CreateAudioStream(&spec, nullptr));
        check(bool(stream), SDL_GetError());
        SDL_SetAudioStreamGain(stream.get(), 0);
        fill();
        check(SDL_BindAudioStream(speaker, stream.get()), SDL_GetError());
    }
    void fill() {
        short chunk[8192];
        const int enough = seconds * rate * channels * 2;
        bool rewound = false;
        while (SDL_GetAudioStreamQueued(stream.get()) < enough) {
            int count = stb_vorbis_get_samples_short_interleaved(decoder.get(), channels, chunk, 8192);
            if (count == 0) {
                if (rewound || !stb_vorbis_seek_start(decoder.get())) return;
                rewound = true;
                continue;
            }
            rewound = false;
            if (!SDL_PutAudioStreamData(stream.get(), chunk, count * channels * 2)) return;
        }
    }
    // Returns false once the track has faded out.
    bool fade(float step) {
        if (gain != goal) {
            gain = gain < goal ? std::min(goal, gain + step) : std::max(goal, gain - step);
            SDL_SetAudioStreamGain(stream.get(), gain);
        }
        return gain > 0 || goal > 0;
    }
};

// Music and ambience on their own thread: reading, decoding and fades never wait for a frame.
class Jukebox {
    struct Channel {
        string wanted, name;
        float gain;
        std::unique_ptr<Track> now;
        std::vector<std::unique_ptr<Track>> leaving;
    };
    Channel channels[2] = {{{}, {}, .45f, nullptr, {}}, {{}, {}, .24f, nullptr, {}}};
    SDL_AudioDeviceID speaker;
    std::mutex mutex;
    std::condition_variable wake;
    std::shared_ptr<const Files> files;
    bool stop = false;
    std::thread worker;

    void run() {
        SDL_SetCurrentThreadPriority(SDL_THREAD_PRIORITY_HIGH);
        std::unique_lock lock(mutex);
        while (!stop) {
            bool moving = false;
            for (auto &c : channels) {
                const auto wanted = c.wanted;
                const auto source = files;
                lock.unlock();
                if (wanted != c.name) {
                    c.name = wanted;
                    if (c.now) {
                        c.now->goal = 0;
                        c.leaving.push_back(std::move(c.now));
                    }
                    if (!wanted.empty())
                        try {
                            c.now = std::make_unique<Track>(*source, wanted, speaker);
                            c.now->goal = c.gain;
                        } catch (const std::exception &e) {
                            SDL_Log("%s", e.what());
                        }
                }
                if (c.now) {
                    c.now->fill();
                    c.now->fade(c.gain / 20);
                    moving = moving || c.now->gain != c.now->goal;
                }
                std::erase_if(c.leaving, [&](auto &t) { return !t->fade(c.gain / 20); });
                moving = moving || !c.leaving.empty();
                lock.lock();
            }
            wake.wait_for(lock, std::chrono::milliseconds(moving ? 20 : 200));
        }
    }

  public:
    Jukebox(SDL_AudioDeviceID device, const Files &f)
        : speaker(device), files(std::make_shared<const Files>(f)) {
        if (speaker) worker = std::thread([this] { run(); });
    }
    Jukebox(const Jukebox &) = delete;
    ~Jukebox() {
        {
            std::lock_guard lock(mutex);
            stop = true;
        }
        wake.notify_all();
        if (worker.joinable()) worker.join();
    }
    void play(const string &music, const string &ambience) {
        if (!worker.joinable()) return;
        std::lock_guard lock(mutex);
        if (channels[0].wanted == music && channels[1].wanted == ambience) return;
        channels[0].wanted = music;
        channels[1].wanted = ambience;
        wake.notify_all();
    }
};
} // namespace valkyrie
