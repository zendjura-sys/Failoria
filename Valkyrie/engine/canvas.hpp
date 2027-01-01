#pragma once
#include <webp/decode.h>
#include <condition_variable>
#include <deque>
#include <future>
#include <list>
#include <mutex>
#include <thread>
#include <unordered_map>
#include "device.hpp"
#include "inline_media.hpp"
namespace valkyrie {
// A decoded picture on its way to video memory, already no larger than the screen needs.
struct Picture {
    std::unique_ptr<SDL_Surface, decltype(&SDL_DestroySurface)> surface{nullptr, SDL_DestroySurface};
    int w = 0, h = 0; // The size of the original file: the layout counts in it.
};
// Icons and window frames stay as they are; only large art is fitted to the screen.
inline float fitting(int w, int h, float scale) { return std::min(w, h) < 500 ? 1.f : scale; }
inline std::shared_ptr<Picture> decodePicture(const string &path, const string &data, bool embedded, float scale) {
    auto picture = std::make_shared<Picture>();
    auto bytes = reinterpret_cast<const uint8_t *>(data.data());
    auto canvas = [&](int w, int h) {
        picture->surface.reset(SDL_CreateSurface(w, h, SDL_PIXELFORMAT_RGBA32));
        check(bool(picture->surface), SDL_GetError());
        return picture->surface.get();
    };
    if (embedded || path.ends_with(".webp")) {
        WebPDecoderConfig config;
        check(WebPInitDecoderConfig(&config), "WebP");
        const bool valid = WebPGetFeatures(bytes, data.size(), &config.input) == VP8_STATUS_OK;
        int w = config.input.width, h = config.input.height;
        if (embedded && (!valid || w > 1280 || h > 720)) return nullptr;
        check(valid && w <= 4096 && h <= 4096, "Bad WebP: " + path);
        picture->w = w;
        picture->h = h;
        if (const float k = fitting(w, h, scale); k < 1) {
            config.options.use_scaling = 1;
            config.options.scaled_width = w = std::max(1, int(w * k + .5f));
            config.options.scaled_height = h = std::max(1, int(h * k + .5f));
        }
        auto out = canvas(w, h);
        config.output.colorspace = MODE_RGBA;
        config.output.is_external_memory = 1;
        config.output.u.RGBA = {static_cast<uint8_t *>(out->pixels), out->pitch, size_t(out->pitch) * h};
        const bool done = WebPDecode(bytes, data.size(), &config) == VP8_STATUS_OK;
        if (!done && embedded) return nullptr;
        check(done, "WebP decode failed: " + path);
        return picture;
    }
    int w = 0, h = 0;
    std::unique_ptr<unsigned char, decltype(&stbi_image_free)> pixels(
        stbi_load_from_memory(bytes, int(data.size()), &w, &h, nullptr, 4), stbi_image_free);
    check(bool(pixels), path + ": invalid image");
    picture->w = w;
    picture->h = h;
    const float k = fitting(w, h, scale);
    auto out = canvas(std::max(1, int(w * k + .5f)), std::max(1, int(h * k + .5f)));
    std::unique_ptr<SDL_Surface, decltype(&SDL_DestroySurface)> source(
        SDL_CreateSurfaceFrom(w, h, SDL_PIXELFORMAT_RGBA32, pixels.get(), w * 4), SDL_DestroySurface);
    check(bool(source), SDL_GetError());
    SDL_SetSurfaceBlendMode(source.get(), SDL_BLENDMODE_NONE);
    check(k < 1 ? SDL_BlitSurfaceScaled(source.get(), nullptr, out, nullptr, SDL_SCALEMODE_LINEAR)
                : SDL_BlitSurface(source.get(), nullptr, out, nullptr), SDL_GetError());
    return picture;
}

// Several threads that read and decode pictures while the game keeps drawing.
class PictureLoader {
    std::mutex mutex;
    std::condition_variable wake;
    std::deque<std::packaged_task<std::shared_ptr<Picture>()>> queue;
    std::vector<std::thread> threads;
    bool stop = false;

  public:
    explicit PictureLoader(int count) {
        for (int i = 0; i < count; ++i)
            threads.emplace_back([this] {
                std::unique_lock lock(mutex);
                for (;;) {
                    wake.wait(lock, [this] { return stop || !queue.empty(); });
                    if (stop) return;
                    auto task = std::move(queue.front());
                    queue.pop_front();
                    lock.unlock();
                    task();
                    lock.lock();
                }
            });
    }
    ~PictureLoader() {
        {
            std::lock_guard lock(mutex);
            stop = true;
        }
        wake.notify_all();
        for (auto &t : threads) t.join();
    }
    template <class F> std::future<std::shared_ptr<Picture>> add(F work, bool urgent) {
        std::packaged_task<std::shared_ptr<Picture>()> task(std::move(work));
        auto result = task.get_future();
        {
            std::lock_guard lock(mutex);
            if (urgent) queue.push_front(std::move(task));
            else queue.push_back(std::move(task));
        }
        wake.notify_one();
        return result;
    }
};

class Canvas {
    struct Cached {
        string path;
        Texture texture;
        float w, h;
        size_t bytes;
        Uint64 frame;
    };
    SDL_Renderer *r;
    Files files;
    std::shared_ptr<const Files> shared;
    std::unique_ptr<Font> title, menu;
    std::list<Cached> cache;
    std::unordered_map<string, std::list<Cached>::iterator> known;
    std::unordered_map<string, std::future<std::shared_ptr<Picture>>> loading;
    size_t used = 0, budget;
    static constexpr size_t reserve = 1920 * 1080 * 4;
    float scale = 1;
    int workers;
    Uint64 frame = 0;
    std::unique_ptr<PictureLoader> loader;

    static bool pictured(const Layer &l) {
        return l.type == "image" || l.type == "actor" || l.type == "frame" || l.type == "plate";
    }
    auto request(const string &path, bool urgent) {
        if (!loader) loader = std::make_unique<PictureLoader>(workers);
        return loading.emplace(path, loader->add([path, from = shared, k = scale] {
            const bool embedded = path.starts_with("webp:");
            return decodePicture(path, embedded ? mediaBytes(std::string_view(path).substr(5))
                                                : from->read(path, 16 << 20), embedded, k);
        }, urgent)).first;
    }
    Cached *get(const string &path) {
        auto pos = known.find(path);
        if (pos == known.end()) {
            auto task = loading.find(path);
            if (task == loading.end()) task = request(path, true);
            auto future = std::move(task->second);
            loading.erase(task);
            pos = keep(path, future.get());
        }
        cache.splice(cache.begin(), cache, pos->second);
        auto &item = cache.front();
        item.frame = frame;
        return item.texture ? &item : nullptr;
    }
    std::unordered_map<string, std::list<Cached>::iterator>::iterator
    keep(const string &path, const std::shared_ptr<Picture> &picture) {
        Cached item{path, Texture(nullptr, SDL_DestroyTexture), 0, 0, 0, 0};
        if (picture) {
            item.texture.reset(SDL_CreateTextureFromSurface(r, picture->surface.get()));
            check(bool(item.texture), SDL_GetError());
            SDL_SetTextureBlendMode(item.texture.get(), SDL_BLENDMODE_BLEND);
            item.w = float(picture->w);
            item.h = float(picture->h);
            item.bytes = size_t(picture->surface->w) * picture->surface->h * 4;
        }
        // What is on the screen now is never thrown away: it would be decoded again every frame.
        while (!cache.empty() && used + item.bytes > budget && cache.back().frame + 1 < frame)
            drop(std::prev(cache.end()));
        used += item.bytes;
        cache.push_front(std::move(item));
        return known.emplace(path, cache.begin()).first;
    }
    void drop(std::list<Cached>::iterator it) {
        used -= it->bytes;
        known.erase(it->path);
        cache.erase(it);
    }

  public:
    Canvas(SDL_Renderer *renderer, const Files &f, const Json &config, const Device &device = {})
        : r(renderer), files(f), shared(std::make_shared<const Files>(f)),
          budget(device.textures ? device.textures : size_t(96) << 20), workers(device.workers) {
        if (config.contains("menuFont"))
            menu = std::make_unique<Font>(r, files.read(config.at("menuFont"), 8 << 20), true);
        if (config.contains("titleFont"))
            title = std::make_unique<Font>(r, files.read(config.at("titleFont"), 8 << 20));
    }
    // Art is drawn for 1080 lines. A screen with fewer lines gets smaller pictures at once.
    void setLines(int lines) {
        const float next = std::clamp(lines / 1080.f, .5f, 1.f);
        for (auto font : {menu.get(), title.get()})
            if (font) font->setDensity(lines / 720.f);
        if (next == scale) return;
        scale = next;
        loading.clear();
        known.clear();
        cache.clear();
        used = 0;
    }
    void setDlc(const std::shared_ptr<const MediaIndex> &next) {
        if (files.dlc == next) return;
        for (auto it = cache.begin(); it != cache.end();) {
            auto item = it++;
            if (item->path.starts_with("dlc/")) drop(item);
        }
        std::erase_if(loading, [](auto &item) { return item.first.starts_with("dlc/"); });
        files.dlc = next;
        shared = std::make_shared<const Files>(files);
    }
    // Pictures of the next lines of the story, decoded while the player is reading this one.
    void preload(const std::vector<string> &paths) {
        std::erase_if(loading, [&](auto &item) { // The player went another way.
            return std::find(paths.begin(), paths.end(), item.first) == paths.end() &&
                   item.second.wait_for(std::chrono::seconds(0)) == std::future_status::ready;
        });
        for (const auto &path : paths)
            if (loading.size() < 12 && !known.contains(path) && !loading.contains(path))
                request(path, false);
    }
    // One finished picture per frame goes to video memory ahead of time.
    void settle() {
        for (auto it = loading.begin(); it != loading.end(); ++it)
            if (it->second.wait_for(std::chrono::seconds(0)) == std::future_status::ready) {
                if (used + reserve > budget && (cache.empty() || cache.back().frame + 60 > frame))
                    return; // No room without touching what was just on the screen.
                auto path = it->first;
                auto future = std::move(it->second);
                loading.erase(it);
                try {
                    keep(path, future.get())->second->frame = frame;
                } catch (const std::exception &e) {
                    SDL_Log("Preload: %s", e.what()); // Reported properly if it is ever drawn.
                }
                return;
            }
    }
    // False while a picture for this frame is still being decoded.
    bool ready(const std::vector<Layer> &layers) {
        bool all = true;
        for (const auto &l : layers) {
            if (!pictured(l) || known.contains(l.data)) continue;
            auto it = loading.find(l.data);
            if (it == loading.end()) it = request(l.data, true);
            all = all && it->second.wait_for(std::chrono::seconds(0)) == std::future_status::ready;
        }
        return all;
    }
    void draw(Font &font, const std::vector<Layer> &layers) {
        ++frame;
        ready(layers); // Decode everything that is missing at the same time.
        for (auto &l : layers) {
            auto dest = l.box;
            if (l.type == "frame" || l.type == "plate") {
                auto item = get(l.data);
                if (!item) continue;
                auto t = item->texture.get();
                SDL_SetTextureAlphaMod(t, l.color.a);
                const bool plate = l.type == "plate";
                float sw = plate ? 80 : 100, sh = plate ? 40 : 100;
                float dw = std::min(dest.w / 2, sw * .66f), dh = std::min(dest.h / 2, sh * .66f);
                float a[] = {0, sw, t->w - sw, float(t->w)}, b[] = {0, sh, t->h - sh, float(t->h)};
                float x[] = {dest.x, dest.x + dw, dest.x + dest.w - dw, dest.x + dest.w};
                float y[] = {dest.y, dest.y + dh, dest.y + dest.h - dh, dest.y + dest.h};
                for (int i = 0; i < 3; i++)
                    for (int j = 0; j < 3; j++) {
                        SDL_FRect src{a[i], b[j], a[i + 1] - a[i], b[j + 1] - b[j]},
                            dst{x[i], y[j], x[i + 1] - x[i], y[j + 1] - y[j]};
                        SDL_RenderTexture(r, t, &src, &dst);
                    }
            } else if (l.type == "image" || l.type == "actor") {
                auto item = get(l.data);
                if (!item) continue;
                auto t = item->texture.get();
                SDL_SetTextureColorMod(t, l.color.r, l.color.g, l.color.b);
                SDL_SetTextureAlphaMod(t, l.color.a);
                if (l.type == "actor") {
                    // A positive width limits the sprite without stretching the image.
                    if (dest.w > 0)
                        dest.h = std::min(dest.h, dest.w * item->h / item->w);
                    dest.w = item->w * dest.h / item->h;
                    dest.x -= dest.w / 2;
                    dest.y -= dest.h;
                }
                if (l.flipX || l.angle != 0)
                    SDL_RenderTextureRotated(r, t, nullptr, &dest, l.angle, nullptr,
                                             l.flipX ? SDL_FLIP_HORIZONTAL : SDL_FLIP_NONE);
                else
                    SDL_RenderTexture(r, t, nullptr, &dest);
            } else if (l.type == "box" || l.type == "line") {
                SDL_SetRenderDrawColor(r, l.color.r, l.color.g, l.color.b, l.color.a);
                if (l.type == "box")
                    SDL_RenderFillRect(r, &dest);
                else
                    SDL_RenderRect(r, &dest);
            } else {
                if (menu && l.type == "inscription") {
                    menu->inscription(l.data, dest, l.size, l.color);
                    continue;
                }
                if (menu && l.type == "menuText") {
                    menu->print(l.data, dest, l.size, l.color);
                    continue;
                }
                auto &face = title && l.type.starts_with("title") ? *title : font;
                face.print(l.data, dest, l.size, l.color, !l.type.ends_with("Left"), l.type == "dialogueLeft");
            }
        }
    }
};
} // namespace valkyrie
