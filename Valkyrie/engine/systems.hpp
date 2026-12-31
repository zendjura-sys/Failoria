#pragma once
#include "core.hpp"
#include "inline_media.hpp"
#include <box2d/box2d.h>
#define STB_VORBIS_NO_STDIO
#define STB_VORBIS_HEADER_ONLY
#include <stb_vorbis.c>
namespace valkyrie {
struct Motion {
    float x, y, dx, dy;
    int duration, elapsed = 0;
};
struct Collider {
    b2BodyId body;
    bool dynamic;
};
struct Physics {
    b2WorldId id = b2_nullWorldId;
    static constexpr float units = 100;
    Physics() = default;
    Physics(const Physics &) = delete;
    ~Physics() {
        if (B2_IS_NON_NULL(id))
            b2DestroyWorld(id);
    }
    Collider create(float x, float y, float w, float h, bool dynamic) {
        check(std::abs(x) < 1e6 && std::abs(y) < 1e6 && w >= 1 && h >= 1,
              "Invalid collider geometry");
        if (B2_IS_NULL(id)) {
            auto def = b2DefaultWorldDef();
            def.gravity = {0, 17.5f};
            id = b2CreateWorld(&def);
        }
        auto def = b2DefaultBodyDef();
        def.position = {(x + w / 2) / units, (y + h / 2) / units};
        def.fixedRotation = true;
        def.type = dynamic ? b2_dynamicBody : b2_staticBody;
        auto body = b2CreateBody(id, &def);
        auto box = b2MakeBox(w / (units * 2), h / (units * 2));
        auto shape = b2DefaultShapeDef();
        b2CreatePolygonShape(body, &shape, &box);
        return {body, dynamic};
    }
};
struct Audio {
    std::map<string, std::vector<short>> samples;
    std::vector<string> queued;
    void load(const Files &files, const Json &config) {
        auto sounds = config.value("sounds", Json::object());
        check(sounds.is_object() && sounds.size() <= 32, "Invalid sounds");
        size_t total = 0;
        for (auto &[key, path] : sounds.items()) {
            auto bytes = files.read(path, 2097152);
            int error = 0;
            std::unique_ptr<stb_vorbis, decltype(&stb_vorbis_close)> decoder(
                stb_vorbis_open_memory((const unsigned char *)bytes.data(), int(bytes.size()),
                                       &error, nullptr),
                stb_vorbis_close);
            check(bool(decoder), "Invalid Ogg " + key);
            auto info = stb_vorbis_get_info(decoder.get());
            SDL_AudioSpec source{SDL_AUDIO_S16, (int)info.channels, (int)info.sample_rate},
                target{SDL_AUDIO_S16, 2, 48000};
            check(info.channels >= 1 && info.channels <= 2 && info.sample_rate >= 8000 &&
                      info.sample_rate <= 96000,
                  "Unsupported clip " + key);
            int frames = stb_vorbis_stream_length_in_samples(decoder.get());
            check(frames > 0 && frames <= source.freq * 10, "Clip length " + key);
            std::vector<short> raw(frames * source.channels);
            check(stb_vorbis_get_samples_short_interleaved(decoder.get(), source.channels,
                                                           raw.data(), int(raw.size())) == frames,
                  "Incomplete clip " + key);
            Uint8 *data = nullptr;
            int size = 0;
            check(SDL_ConvertAudioSamples(&source, (Uint8 *)raw.data(), int(raw.size() * 2),
                                          &target, &data, &size),
                  "Conversion failed " + key);
            std::unique_ptr<Uint8, decltype(&SDL_free)> handle(data, SDL_free);
            total += size;
            check(total <= 16777216, "Sound budget exceeded");
            samples[key].assign((short *)data, (short *)data + size / 2);
        }
    }
    void play(string key) {
        if (key.starts_with("pcm:")) {
            auto pcm = mediaBytes(std::string_view(key).substr(4));
            if (pcm.empty() || pcm.size() > 64000 || pcm.size() % 2)
                return;
            SDL_AudioSpec src{SDL_AUDIO_S16LE, 1, 16000}, dst{SDL_AUDIO_S16, 2, 48000};
            Uint8 *data = nullptr;
            int size = 0;
            if (!SDL_ConvertAudioSamples(&src, reinterpret_cast<const Uint8 *>(pcm.data()),
                                         int(pcm.size()), &dst, &data, &size)) {
                SDL_Log("Mod sound: %s", SDL_GetError());
                return;
            }
            std::unique_ptr<Uint8, decltype(&SDL_free)> handle(data, SDL_free);
            key = "pcm:";
            auto start = reinterpret_cast<short *>(data);
            samples[key].assign(start, start + size / 2);
        }
        check(samples.count(key), "Missing sound " + key);
        if (queued.size() < 8)
            queued.push_back(key);
    }
    void flush(SDL_AudioStream *stream) {
        if (stream)
            for (auto &key : queued) {
                auto &v = samples.at(key);
                if (SDL_GetAudioStreamQueued(stream) < 96000 &&
                    !SDL_PutAudioStreamData(stream, v.data(), int(v.size() * 2)))
                    SDL_Log("Audio: %s", SDL_GetError());
            }
        queued.clear();
    }
};
} // namespace valkyrie
