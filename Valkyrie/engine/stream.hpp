#pragma once
#include "device.hpp"
#include "world.hpp"
#include <atomic>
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

    bool loop, ended = false;
    bool silent() const { return ended && SDL_GetAudioStreamQueued(stream.get()) <= 0; }
    Track(const Files &f, const string &key, SDL_AudioDeviceID speaker, bool repeat = true) : loop(repeat) {
        bytes = f.read(key.ends_with(".ogg") ? key : "audio/" + key + ".ogg", 32 << 20);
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
        while (!ended && SDL_GetAudioStreamQueued(stream.get()) < enough) {
            int count = stb_vorbis_get_samples_short_interleaved(decoder.get(), channels, chunk, 8192);
            if (count == 0 && !loop) {
                ended = true;
                SDL_FlushAudioStream(stream.get());
                return;
            }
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

// Music, ambience and voice on their own thread: reading, decoding and fades never wait for a frame.
class Jukebox {
    struct Wish {
        string music, ambience, voice;
        int turn = 0;
        float volumes[3] = {1, 1, 1};
        bool operator==(const Wish &) const = default;
    };
    struct Channel {
        float gain;
        bool loop;
        string name{};
        int turn = 0;
        std::unique_ptr<Track> now{};
        std::vector<std::unique_ptr<Track>> leaving{};
    };
    Channel channels[3] = {{.45f, true}, {.24f, true}, {1, false}};
    SDL_AudioDeviceID speaker;
    std::mutex mutex;
    std::condition_variable wake;
    std::shared_ptr<const Files> files;
    Wish wish, last;
    bool stop = false;
    std::atomic<bool> speech{false};
    std::thread worker;

    bool serve(Channel &c, const string &wanted, int turn, float volume) {
        if (wanted != c.name || turn != c.turn) {
            c.name = wanted;
            c.turn = turn;
            if (c.now) {
                c.now->goal = 0;
                c.leaving.push_back(std::move(c.now));
            }
            if (!wanted.empty())
                try {
                    c.now = std::make_unique<Track>(*files, wanted, speaker, c.loop);
                    if (!c.loop) SDL_SetAudioStreamGain(c.now->stream.get(), c.now->gain = c.gain * volume);
                } catch (const std::exception &e) {
                    SDL_Log("%s", e.what());
                }
        }
        const float step = c.gain / 20;
        bool moving = false;
        if (c.now) {
            c.now->goal = c.gain * volume;
            c.now->fill();
            c.now->fade(step);
            moving = c.now->gain != c.now->goal;
            if (c.now->silent()) c.now.reset();
        }
        std::erase_if(c.leaving, [&](auto &t) { return !t->fade(step); });
        return moving || !c.leaving.empty();
    }
    void run() {
        SDL_SetCurrentThreadPriority(SDL_THREAD_PRIORITY_HIGH);
        std::unique_lock lock(mutex);
        while (!stop) {
            const auto now = wish;
            lock.unlock();
            bool moving = serve(channels[2], now.voice, now.turn, now.volumes[2]);
            speech = bool(channels[2].now);
            // Music steps back while somebody is speaking.
            const float room = speech ? .35f : 1.f;
            moving |= serve(channels[0], now.music, 0, now.volumes[0] * room);
            moving |= serve(channels[1], now.ambience, 0, now.volumes[1] * room);
            lock.lock();
            if (now == wish)
                wake.wait_for(lock, std::chrono::milliseconds(moving ? 20 : speech ? 60 : 200));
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
    void sync(World &w) {
        if (!worker.joinable()) return;
        Wish next{w.music, w.ambience, w.voice, w.voiceTurn, {w.volumeMusic, w.volumeAmbience, w.volumeVoice}};
        const bool changed = !(next == last);
        w.speaking = speech || (changed && next.turn != last.turn && !next.voice.empty());
        if (!changed) return;
        last = next;
        {
            std::lock_guard lock(mutex);
            wish = std::move(next);
        }
        wake.notify_all();
    }
};
} // namespace valkyrie
