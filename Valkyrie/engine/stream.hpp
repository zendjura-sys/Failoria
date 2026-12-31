#pragma once
#include "systems.hpp"
namespace valkyrie {
class LoopStream {
    string name, bytes;
    std::unique_ptr<stb_vorbis, decltype(&stb_vorbis_close)> decoder{nullptr, stb_vorbis_close};
    std::unique_ptr<SDL_AudioStream, decltype(&SDL_DestroyAudioStream)> stream{
        nullptr, SDL_DestroyAudioStream};
    int channels = 0;

  public:
    void sync(const Files &f, const string &key, float gain) {
        if (key != name) {
            name = key;
            stream.reset();
            decoder.reset();
            bytes.clear();
            if (key.empty())
                return;
            try {
                bytes = f.read("audio/" + key + ".ogg", 32 << 20);
                int error = 0;
                decoder.reset(stb_vorbis_open_memory((const unsigned char *)bytes.data(),
                                                     int(bytes.size()), &error, nullptr));
                check(bool(decoder), "Invalid track " + key);
                auto info = stb_vorbis_get_info(decoder.get());
                channels = info.channels;
                check(channels == 1 || channels == 2, "Invalid channel count");
                SDL_AudioSpec spec{SDL_AUDIO_S16, channels, int(info.sample_rate)};
                stream.reset(SDL_OpenAudioDeviceStream(SDL_AUDIO_DEVICE_DEFAULT_PLAYBACK, &spec,
                                                       nullptr, nullptr));
                check(bool(stream), "Cannot open music device");
                SDL_SetAudioStreamGain(stream.get(), gain);
                SDL_ResumeAudioStreamDevice(stream.get());
            } catch (const std::exception &e) {
                SDL_Log("%s", e.what());
                return;
            }
        }
        if (!stream)
            return;
        short chunk[8192];
        for (int i = 0; i < 8 && SDL_GetAudioStreamQueued(stream.get()) < 48000; i++) {
            int count =
                stb_vorbis_get_samples_short_interleaved(decoder.get(), channels, chunk, 8192);
            if (count == 0) {
                if (!stb_vorbis_seek_start(decoder.get()))
                    break;
                continue;
            }
            if (!SDL_PutAudioStreamData(stream.get(), chunk, count * channels * 2))
                break;
        }
    }
};
} // namespace valkyrie
