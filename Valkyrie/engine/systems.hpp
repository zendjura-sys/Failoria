#pragma once
#include "core.hpp"
#include "inline_media.hpp"
#include <array>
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
    void open() {
        if (B2_IS_NON_NULL(id)) return;
        auto def = b2DefaultWorldDef();
        def.gravity = {0, 17.5f};
        id = b2CreateWorld(&def);
    }
    Collider create(float x, float y, float w, float h, bool dynamic) {
        check(std::abs(x) < 1e6 && std::abs(y) < 1e6 && w >= 1 && h >= 1,
              "Invalid collider geometry");
        open();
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
// Named bodies for games drawn by the script. Positions are in units of the stage, the centre of the body.
struct Bodies {
    struct Item {
        b2BodyId id;
        float w, h;
        string name;
    };
    struct Event {
        string kind, a, b; // "touch", "leave", "enter", "exit"
    };
    std::map<string, std::unique_ptr<Item>> items;
    std::vector<Event> events;
    static constexpr float units = Physics::units;
    static string nameOf(b2ShapeId shape) {
        if (!b2Shape_IsValid(shape)) return {};
        auto item = static_cast<Item *>(b2Body_GetUserData(b2Shape_GetBody(shape)));
        return item ? item->name : string{};
    }
    void add(Physics &physics, const string &name, const string &kind, const string &shape, float x, float y, float w,
             float h, bool sensor, float bounce, float friction, float density, bool upright) {
        check(!items.contains(name) && items.size() < 2048, "Duplicate body " + name);
        check(std::isfinite(x) && std::isfinite(y) && w >= 1 && h >= 1 && w < 20000 && h < 20000, "Invalid body geometry");
        physics.open();
        auto def = b2DefaultBodyDef();
        def.type = kind == "dynamic" ? b2_dynamicBody : kind == "kinematic" ? b2_kinematicBody : b2_staticBody;
        check(kind == "dynamic" || kind == "kinematic" || kind == "static", "Unknown body kind " + kind);
        def.position = {x / units, y / units};
        def.fixedRotation = upright;
        auto item = std::make_unique<Item>(Item{{}, w, h, name});
        def.userData = item.get();
        item->id = b2CreateBody(physics.id, &def);
        auto s = b2DefaultShapeDef();
        s.density = density;
        s.material.friction = friction;
        s.material.restitution = bounce;
        s.isSensor = sensor;
        s.enableSensorEvents = true;
        s.enableContactEvents = true;
        if (shape == "circle") {
            const b2Circle c{{0, 0}, w / (2 * units)};
            b2CreateCircleShape(item->id, &s, &c);
        } else if (shape == "capsule") {
            const float r = std::min(w, h) / (2 * units), half = std::max(0.f, h / (2 * units) - r);
            const b2Capsule c{{0, -half}, {0, half}, r};
            b2CreateCapsuleShape(item->id, &s, &c);
        } else {
            check(shape == "box", "Unknown shape " + shape);
            const auto box = b2MakeBox(w / (2 * units), h / (2 * units));
            b2CreatePolygonShape(item->id, &s, &box);
        }
        items.emplace(name, std::move(item));
    }
    Item &get(const string &name) {
        auto it = items.find(name);
        check(it != items.end(), "Missing body " + name);
        return *it->second;
    }
    void clear() {
        for (auto &[name, item] : items) b2DestroyBody(item->id);
        items.clear();
        events.clear();
    }
    void remove(const string &name) {
        b2DestroyBody(get(name).id);
        items.erase(name);
    }
    void collect(const Physics &physics) {
        events.clear();
        if (items.empty() || B2_IS_NULL(physics.id)) return;
        auto note = [&](const char *kind, b2ShapeId a, b2ShapeId b) {
            auto x = nameOf(a), y = nameOf(b);
            if (!x.empty() && !y.empty() && events.size() < 256) events.push_back({kind, x, y});
        };
        const auto contacts = b2World_GetContactEvents(physics.id);
        for (int i = 0; i < contacts.beginCount; ++i)
            note("touch", contacts.beginEvents[i].shapeIdA, contacts.beginEvents[i].shapeIdB);
        for (int i = 0; i < contacts.endCount; ++i)
            note("leave", contacts.endEvents[i].shapeIdA, contacts.endEvents[i].shapeIdB);
        const auto sensors = b2World_GetSensorEvents(physics.id);
        for (int i = 0; i < sensors.beginCount; ++i)
            note("enter", sensors.beginEvents[i].sensorShapeId, sensors.beginEvents[i].visitorShapeId);
        for (int i = 0; i < sensors.endCount; ++i)
            note("exit", sensors.endEvents[i].sensorShapeId, sensors.endEvents[i].visitorShapeId);
    }
};
struct Audio {
    std::map<string, std::vector<short>> samples;
    struct Shot {
        string key;
        float volume, pan, pitch;
    };
    std::vector<Shot> queued;
    float volume = 1;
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
    void play(string key, float loudness = 1, float pan = 0, float pitch = 1) {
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
            queued.push_back({key, std::clamp(loudness, 0.f, 2.f), std::clamp(pan, -1.f, 1.f), std::clamp(pitch, .25f, 4.f)});
    }
};
// Effects sound together: each takes a free stream, or the one that started first.
class SoundPool {
    struct Seat {
        std::unique_ptr<SDL_AudioStream, decltype(&SDL_DestroyAudioStream)> stream{nullptr, SDL_DestroyAudioStream};
        Uint64 since = 0;
    };
    std::array<Seat, 10> seats;
    SDL_AudioDeviceID speaker;
    Uint64 turn = 0;

  public:
    explicit SoundPool(SDL_AudioDeviceID device) : speaker(device) {}
    void flush(Audio &audio) {
        for (auto &shot : audio.queued) {
            if (!speaker) break;
            auto found = audio.samples.find(shot.key);
            if (found == audio.samples.end() || shot.volume * audio.volume <= 0) continue;
            auto seat = std::min_element(seats.begin(), seats.end(), [](auto &a, auto &b) {
                auto busy = [](auto &s) { return s.stream && SDL_GetAudioStreamQueued(s.stream.get()) > 0; };
                return std::make_pair(busy(a), a.since) < std::make_pair(busy(b), b.since);
            });
            if (!seat->stream) {
                const SDL_AudioSpec spec{SDL_AUDIO_S16, 2, 48000};
                seat->stream.reset(SDL_CreateAudioStream(&spec, nullptr));
                if (!seat->stream || !SDL_BindAudioStream(speaker, seat->stream.get())) {
                    SDL_Log("Audio: %s", SDL_GetError());
                    seat->stream.reset();
                    continue;
                }
            }
            auto s = seat->stream.get();
            SDL_ClearAudioStream(s);
            SDL_SetAudioStreamGain(s, shot.volume * audio.volume);
            SDL_SetAudioStreamFrequencyRatio(s, shot.pitch);
            seat->since = ++turn;
            const auto &v = found->second;
            if (shot.pan == 0) {
                SDL_PutAudioStreamData(s, v.data(), int(v.size() * 2));
            } else {
                auto side = v;
                const float l = std::min(1.f, 1 - shot.pan), r = std::min(1.f, 1 + shot.pan);
                for (size_t i = 0; i + 1 < side.size(); i += 2) {
                    side[i] = short(side[i] * l);
                    side[i + 1] = short(side[i + 1] * r);
                }
                SDL_PutAudioStreamData(s, side.data(), int(side.size() * 2));
            }
            SDL_FlushAudioStream(s);
        }
        audio.queued.clear();
    }
};
} // namespace valkyrie
