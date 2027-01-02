#pragma once
#include <webp/decode.h>
#define NANOSVG_IMPLEMENTATION
#define NANOSVGRAST_IMPLEMENTATION
#include "nanosvg.h"
#include "nanosvgrast.h"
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
// A filter is written after the name: "images/bg hall.jpg|blur". It is applied once, while the picture
// is decoded, so it works on any graphics chip and costs nothing later.
inline void filterPicture(Picture &p, const string &filter) {
    auto s = p.surface.get();
    auto each = [&](auto change) {
        for (int y = 0; y < s->h; ++y) {
            auto px = static_cast<Uint8 *>(s->pixels) + y * s->pitch;
            for (int x = 0; x < s->w; ++x, px += 4) change(px);
        }
    };
    auto grey = [](const Uint8 *c) { return (c[0] * 54 + c[1] * 183 + c[2] * 19) >> 8; };
    if (filter == "gray")
        each([&](Uint8 *c) { c[0] = c[1] = c[2] = Uint8(grey(c)); });
    else if (filter == "sepia")
        each([&](Uint8 *c) {
            const int g = grey(c);
            c[0] = Uint8(std::min(255, g * 112 / 100 + 12));
            c[1] = Uint8(g * 94 / 100);
            c[2] = Uint8(g * 72 / 100);
        });
    else if (filter == "shade") // A black figure, for a stranger or a shadow.
        each([](Uint8 *c) { c[0] = c[1] = c[2] = 0; });
    else if (filter == "light")
        each([](Uint8 *c) { c[0] = c[1] = c[2] = 255; });
    else if (filter == "negative")
        each([](Uint8 *c) { c[0] = 255 - c[0]; c[1] = 255 - c[1]; c[2] = 255 - c[2]; });
    else if (filter == "blur") {
        // A small copy, smoothed twice; the graphics chip stretches it back softly.
        const int w = std::max(8, s->w / 16), h = std::max(8, s->h / 16);
        std::unique_ptr<SDL_Surface, decltype(&SDL_DestroySurface)> small(
            SDL_CreateSurface(w, h, SDL_PIXELFORMAT_RGBA32), SDL_DestroySurface);
        check(bool(small), SDL_GetError());
        std::vector<int> sum(size_t(w) * h * 5);
        for (int y = 0; y < s->h; ++y) {
            auto px = static_cast<Uint8 *>(s->pixels) + y * s->pitch;
            for (int x = 0; x < s->w; ++x, px += 4) {
                auto to = &sum[(size_t(y * h / s->h) * w + x * w / s->w) * 5];
                for (int i = 0; i < 4; ++i) to[i] += px[i];
                ++to[4];
            }
        }
        for (size_t i = 0; i < sum.size(); i += 5)
            for (int k = 0; k < 4; ++k) sum[i + k] /= std::max(1, sum[i + 4]);
        for (int pass = 0; pass < 2; ++pass) {
            auto copy = sum;
            for (int y = 0; y < h; ++y)
                for (int x = 0; x < w; ++x)
                    for (int k = 0; k < 4; ++k) {
                        int total = 0;
                        for (int dy = -1; dy <= 1; ++dy)
                            for (int dx = -1; dx <= 1; ++dx)
                                total += copy[(size_t(std::clamp(y + dy, 0, h - 1)) * w + std::clamp(x + dx, 0, w - 1)) * 5 + k];
                        sum[(size_t(y) * w + x) * 5 + k] = total / 9;
                    }
        }
        for (int y = 0; y < h; ++y)
            for (int x = 0; x < w; ++x)
                for (int k = 0; k < 4; ++k)
                    static_cast<Uint8 *>(small->pixels)[y * small->pitch + x * 4 + k] = Uint8(sum[(size_t(y) * w + x) * 5 + k]);
        p.surface = std::move(small);
    } else
        check(false, "Unknown picture filter " + filter);
}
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
    if (path.ends_with(".svg")) {
        // Drawn for the real screen: width and height of the file are its size on the 1280×720 canvas.
        string copy = data; // The reader changes the text.
        std::unique_ptr<NSVGimage, decltype(&nsvgDelete)> drawing(nsvgParse(copy.data(), "px", 96), nsvgDelete);
        check(drawing && drawing->width >= 1 && drawing->height >= 1 && drawing->width <= 1280 && drawing->height <= 1280,
              path + ": invalid SVG");
        std::unique_ptr<NSVGrasterizer, decltype(&nsvgDeleteRasterizer)> pen(nsvgCreateRasterizer(), nsvgDeleteRasterizer);
        check(bool(pen), "SVG");
        picture->w = int(std::ceil(drawing->width));
        picture->h = int(std::ceil(drawing->height));
        const float k = scale * 1.5f;
        auto out = canvas(std::max(1, int(std::ceil(drawing->width * k))), std::max(1, int(std::ceil(drawing->height * k))));
        nsvgRasterize(pen.get(), drawing.get(), 0, 0, k, static_cast<unsigned char *>(out->pixels), out->w, out->h, out->pitch);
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
    std::unique_ptr<Font> title, menu, bold;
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
        return !l.data.empty() && (l.type == "image" || l.type == "actor" || l.type == "frame" || l.type == "plate" ||
                                   l.type == "particles" || l.type == "tilemap" || l.type == "mesh");
    }
    auto request(const string &path, bool urgent) {
        if (!loader) loader = std::make_unique<PictureLoader>(workers);
        return loading.emplace(path, loader->add([path, from = shared, k = scale] {
            const bool embedded = path.starts_with("webp:");
            const auto cut = embedded ? string::npos : path.find('|');
            const auto file = path.substr(0, cut);
            auto picture = decodePicture(file, embedded ? mediaBytes(std::string_view(path).substr(5))
                                                        : from->read(file, 16 << 20), embedded, k);
            if (cut != string::npos) filterPicture(*picture, path.substr(cut + 1));
            return picture;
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
    // ---- light: a small map of brightness, multiplied over the scene.
    Texture glow{nullptr, SDL_DestroyTexture}, lightmap{nullptr, SDL_DestroyTexture};
    void prepareLight(const Stage &stage) {
        constexpr int side = 128;
        if (!glow) {
            std::vector<Uint8> px(side * side * 4, 255);
            for (int y = 0; y < side; ++y)
                for (int x = 0; x < side; ++x) {
                    const float d = std::hypot(x - side / 2 + .5f, y - side / 2 + .5f) / (side / 2);
                    const float v = std::max(0.f, 1 - d * d);
                    px[(y * side + x) * 4 + 3] = Uint8(255 * v * v);
                }
            glow = makeTexture(r, side, side, px.data());
            SDL_SetTextureBlendMode(glow.get(), SDL_BLENDMODE_ADD);
        }
        if (!lightmap) {
            lightmap.reset(SDL_CreateTexture(r, SDL_PIXELFORMAT_RGBX32, SDL_TEXTUREACCESS_TARGET, 320, 180));
            if (!lightmap) return;
            SDL_SetTextureBlendMode(lightmap.get(), SDL_BLENDMODE_MOD);
        }
        auto home = SDL_GetRenderTarget(r);
        SDL_SetRenderTarget(r, lightmap.get());
        SDL_SetRenderDrawColorFloat(r, stage.ambient[0], stage.ambient[1], stage.ambient[2], 1);
        SDL_RenderClear(r);
        for (const auto &l : stage.lights) {
            SDL_SetTextureColorModFloat(glow.get(), l.r, l.g, l.b);
            const SDL_FRect at{(l.x - l.radius) / 4, (l.y - l.radius) / 4, l.radius / 2, l.radius / 2};
            SDL_RenderTexture(r, glow.get(), nullptr, &at);
        }
        SDL_SetRenderTarget(r, home);
    }
    std::vector<SDL_Vertex> points;
    std::vector<int> order;
    void quad(const SDL_FPoint (&p)[4], const SDL_FRect &uv, SDL_FColor c) {
        const int n = int(points.size());
        points.push_back({p[0], c, {uv.x, uv.y}});
        points.push_back({p[1], c, {uv.x + uv.w, uv.y}});
        points.push_back({p[2], c, {uv.x + uv.w, uv.y + uv.h}});
        points.push_back({p[3], c, {uv.x, uv.y + uv.h}});
        for (int i : {0, 1, 2, 0, 2, 3}) order.push_back(n + i);
    }
    void flush(SDL_Texture *t) {
        if (!order.empty())
            SDL_RenderGeometry(r, t, points.data(), int(points.size()), order.data(), int(order.size()));
        points.clear();
        order.clear();
    }
    void grains(const Layer &l, const Emitter &e, SDL_Texture *t) {
        const float s = l.box.w;
        for (const auto &g : e.grains) {
            const float k = g.age / g.life, half = g.size * (1 - e.shrink * k) * s / 2;
            SDL_FColor c{e.from[0] + (e.to[0] - e.from[0]) * k, e.from[1] + (e.to[1] - e.from[1]) * k,
                         e.from[2] + (e.to[2] - e.from[2]) * k, (e.from[3] + (e.to[3] - e.from[3]) * k) * l.color.a / 255.f};
            const float a = g.turn * SDL_PI_F / 180, cs = std::cos(a) * half, sn = std::sin(a) * half;
            const float x = l.box.x + g.x * s, y = l.box.y + g.y * s;
            quad({{x - cs + sn, y - sn - cs}, {x + cs + sn, y + sn - cs}, {x + cs - sn, y + sn + cs}, {x - cs - sn, y - sn + cs}},
                 {0, 0, 1, 1}, c);
        }
        flush(t);
    }
    void tiles(const Layer &l, const TileMap &m, const Cached &item) {
        const float s = l.box.w;
        SDL_FColor c{l.color.r / 255.f, l.color.g / 255.f, l.color.b / 255.f, l.color.a / 255.f};
        const float w = m.tileW * s, h = m.tileH * s;
        // Only the rows and columns that can be on the screen.
        int top = 0, bottom = m.rows - 1, first = 0, last = m.columns - 1;
        if (m.shape != TileMap::isometric) {
            const float step = m.shape == TileMap::hexagon ? .75f : 1.f;
            top = std::max(0, int((-l.box.y - h) / (m.cellH * step * s)));
            bottom = std::min(bottom, int((stageH - l.box.y + h) / (m.cellH * step * s)) + 1);
            first = std::max(0, int((-l.box.x - w) / (m.cellW * s)) - 1);
            last = std::min(last, int((stageW - l.box.x + w) / (m.cellW * s)) + 1);
        }
        const float half = .5f; // Keeps neighbours of the tile set out of the edges.
        for (int row = top; row <= bottom; ++row)
            for (int col = first; col <= last; ++col) {
                const int tile = m.at(col, row);
                if (!tile) continue;
                const auto p = m.place(col, row);
                // Tall tiles stand on their cell.
                const float x = l.box.x + p.x * s, y = l.box.y + (p.y + m.cellH) * s - h;
                if (x > stageW || y > stageH || x + w < 0 || y + h < 0) continue;
                const int i = tile - 1;
                const SDL_FRect uv{(m.margin + i % m.perRow * (m.tileW + m.spacing) + half) / item.w,
                                   (m.margin + i / m.perRow * (m.tileH + m.spacing) + half) / item.h,
                                   (m.tileW - 2 * half) / item.w, (m.tileH - 2 * half) / item.h};
                quad({{x, y}, {x + w, y}, {x + w, y + h}, {x, y + h}}, uv, c);
            }
        flush(item.texture.get());
    }
    // A box with round corners. Every ring follows its outline `grow` units away and has its own strength:
    // one ring fills the inside, the next ones make a soft edge, a line or a shadow.
    struct Ring {
        float grow, alpha;
    };
    template <class Tint, class Spot>
    void outline(const SDL_FRect &b, float radius, std::initializer_list<Ring> rings, bool fill, Tint tint, Spot spot) {
        radius = std::min({radius, b.w / 2, b.h / 2});
        constexpr int steps = 10, count = 4 * (steps + 1);
        auto add = [&](float x, float y, float alpha) {
            SDL_FColor c = tint(y);
            c.a *= alpha;
            points.push_back({{x, y}, c, spot(x, y)});
        };
        const int first = int(points.size());
        if (fill) add(b.x + b.w / 2, b.y + b.h / 2, rings.begin()->alpha);
        const int base = int(points.size()), n = int(rings.size());
        for (int i = 0; i < count; ++i) {
            const int corner = i / (steps + 1);
            const float a = (corner + float(i % (steps + 1)) / steps) * SDL_PI_F / 2, cs = std::cos(a), sn = std::sin(a);
            const float x = corner == 0 || corner == 3 ? b.x + b.w - radius : b.x + radius;
            const float y = corner < 2 ? b.y + b.h - radius : b.y + radius;
            for (const auto &ring : rings) {
                const float k = std::max(0.f, radius + ring.grow);
                add(x + cs * k, y + sn * k, ring.alpha);
            }
        }
        for (int i = 0; i < count; ++i) {
            const int p = base + i * n, q = base + (i + 1) % count * n;
            if (fill) for (int v : {first, p, q}) order.push_back(v);
            for (int k = 0; k + 1 < n; ++k)
                for (int v : {p + k, p + k + 1, q + k + 1, p + k, q + k + 1, q + k}) order.push_back(v);
        }
    }
    static SDL_FColor real(SDL_Color c, float fade = 1) { return {c.r / 255.f, c.g / 255.f, c.b / 255.f, c.a / 255.f * fade}; }
    // A plate: shadow, frosted picture behind it, tint from top to bottom and a thin line of light.
    void plate(const Layer &l, SDL_Texture *behind) {
        const auto &b = l.box;
        const float radius = float(l.size);
        auto nowhere = [](float, float) { return SDL_FPoint{}; };
        if (l.shadow > 0) {
            const float s = l.shadow;
            const SDL_FRect low{b.x, b.y + s * .3f, b.w, b.h};
            const SDL_FColor dark{.05f, .06f, .2f, .3f * l.fade * (behind ? 1.f : l.color.a / 255.f)};
            outline(low, std::max(radius, s * .5f), {{-s * .45f, 1}, {0, .55f}, {s * .3f, .22f}, {s * .6f, .06f}, {s, 0}}, !behind,
                    [&](float) { return dark; }, nowhere);
            flush(nullptr);
        }
        if (behind) {
            SDL_SetTextureAlphaMod(behind, 255);
            outline(b, radius, {{-.4f, 1}, {.4f, 0}}, true, [&](float) { return SDL_FColor{1, 1, 1, l.fade}; },
                    [](float x, float y) { return SDL_FPoint{std::clamp(x / stageW, 0.f, 1.f), std::clamp(y / stageH, 0.f, 1.f)}; });
            flush(behind);
        }
        const auto from = real(l.color, l.fade), to = real(l.to, l.fade);
        outline(b, radius, {{-.4f, 1}, {.4f, 0}}, true, [&](float y) {
            const float k = std::clamp((y - b.y) / std::max(1.f, b.h), 0.f, 1.f);
            return SDL_FColor{from.r + (to.r - from.r) * k, from.g + (to.g - from.g) * k, from.b + (to.b - from.b) * k,
                              from.a + (to.a - from.a) * k};
        }, nowhere);
        if (l.blend) { // A tint over the scene: evening light, a flash.
            SDL_SetRenderDrawBlendMode(r, mode(l.blend));
            flush(nullptr);
            SDL_SetRenderDrawBlendMode(r, SDL_BLENDMODE_BLEND);
        }
        if (l.edge.a) {
            const auto line = real(l.edge, l.fade);
            outline(b, radius, {{-1.9f, 0}, {-1.2f, 1}, {-.1f, 1}, {.6f, 0}}, false, [&](float) { return line; }, nowhere);
        }
        flush(nullptr);
    }
    // What lies under the glass, small and soft. It is made of the same layers, so heroes are seen in it too.
    Texture mist[4] = {{nullptr, SDL_DestroyTexture}, {nullptr, SDL_DestroyTexture}, {nullptr, SDL_DestroyTexture}, {nullptr, SDL_DestroyTexture}};
    std::vector<Layer> misted;
    int late = 0;
    void frost(Font &font, const std::vector<Layer> &layers, size_t count, const Stage &stage) {
        if (mist[0] && misted.size() == count && std::equal(misted.begin(), misted.end(), layers.begin())) return;
        // Nobody sees in a blur that it is a frame or two late, and a weak phone draws the scene once less.
        if (mist[0] && misted.size() == count && ++late < (scale < .7f ? 4 : 2)) return;
        late = 0;
        misted.assign(layers.begin(), layers.begin() + count);
        for (int i = 0; i < 4; ++i) {
            if (mist[i]) continue;
            mist[i].reset(SDL_CreateTexture(r, SDL_PIXELFORMAT_RGBX32, SDL_TEXTUREACCESS_TARGET, 640 >> i, 360 >> i));
            check(bool(mist[i]), SDL_GetError());
            SDL_SetTextureBlendMode(mist[i].get(), SDL_BLENDMODE_BLEND);
        }
        auto home = SDL_GetRenderTarget(r);
        const int top = scale < .7f ? 1 : 0;
        SDL_SetRenderTarget(r, mist[top].get());
        SDL_SetRenderLogicalPresentation(r, 1280, 720, SDL_LOGICAL_PRESENTATION_STRETCH);
        SDL_SetRenderDrawColor(r, 20, 22, 50, 255);
        SDL_RenderClear(r);
        lay(font, layers, count, stage);
        // The way of scaling belongs to the texture; the last pour goes into this one in its own pixels.
        SDL_SetRenderLogicalPresentation(r, 0, 0, SDL_LOGICAL_PRESENTATION_DISABLED);
        auto pour = [&](int from, int into) {
            SDL_SetRenderTarget(r, mist[into].get());
            auto t = mist[from].get();
            const float w = float(mist[into]->w), h = float(mist[into]->h), d = .5f;
            int n = 0;
            for (const auto &[dx, dy] : {std::pair{-d, -d}, {d, -d}, {-d, d}, {d, d}}) {
                const SDL_FRect at{dx - 1, dy - 1, w + 2, h + 2}; // A little wider: no dark line along the edge.
                SDL_SetTextureAlphaModFloat(t, 1.f / ++n); // Every next copy takes an equal part.
                SDL_RenderTexture(r, t, nullptr, &at);
            }
            SDL_SetTextureAlphaModFloat(t, 1);
        };
        for (int i = top; i < 3; ++i) pour(i, i + 1);
        for (int i = 3; i > 1; --i) pour(i, i - 1);
        SDL_SetRenderTarget(r, home);
    }
    static SDL_BlendMode mode(Layer::Blend b) {
        return b == Layer::add ? SDL_BLENDMODE_ADD : b == Layer::multiply ? SDL_BLENDMODE_MUL : SDL_BLENDMODE_BLEND;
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
        if (config.contains("boldFont"))
            bold = std::make_unique<Font>(r, files.read(config.at("boldFont"), 8 << 20));
        if (config.contains("titleFont"))
            title = std::make_unique<Font>(r, files.read(config.at("titleFont"), 8 << 20));
    }
    int titleWidth(const string &words, int size, Font &usual) { return (title ? *title : usual).width(words, size); }
    int boldWidth(const string &words, int size, Font &usual) { return (bold ? *bold : usual).width(words, size); }
    // Art is drawn for 1080 lines. A screen with fewer lines gets smaller pictures at once.
    void setLines(int lines) {
        const float next = std::clamp(lines / 1080.f, .5f, 1.f);
        for (auto font : {menu.get(), title.get(), bold.get()})
            if (font) font->setDensity(lines / 720.f);
        if (next == scale) return;
        scale = next;
        loading.clear();
        known.clear();
        cache.clear();
        used = 0;
        for (auto &t : mist) t.reset();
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
    // The blurred picture of the scene for the sides of a screen wider than 16:9. Never waited for.
    SDL_Texture *surroundings(const std::vector<Layer> &layers) {
        for (const auto &l : layers) {
            if (l.type != "image" || l.data.starts_with("webp:") || (l.data.find('|') != string::npos && !l.data.ends_with("|blur")) ||
                l.box.x > 0 || l.box.y > 0 || l.box.w < stageW || l.box.h < stageH || l.color.a < 255)
                continue;
            const auto key = l.data.ends_with("|blur") ? l.data : l.data + "|blur";
            if (known.contains(key)) {
                auto item = get(key);
                side = key;
                return item ? item->texture.get() : nullptr;
            }
            preload1(key);
            break;
        }
        return known.contains(side) ? known.at(side)->texture.get() : nullptr;
    }
    string side;
    void preload1(const string &path) {
        if (!loading.contains(path)) request(path, false);
    }
    void draw(Font &font, const std::vector<Layer> &given, const Stage &stage = {}) {
        const std::vector<Layer> *chosen = &given;
        std::vector<Layer> sorted;
        if (std::any_of(given.begin(), given.end(), [](auto &l) { return l.order != 0; })) {
            sorted = given;
            std::stable_sort(sorted.begin(), sorted.end(), [](auto &a, auto &b) { return a.order < b.order; });
            chosen = &sorted;
        }
        const auto &layers = *chosen;
        if (std::any_of(layers.begin(), layers.end(), [](auto &l) { return l.type == "lights"; }))
            prepareLight(stage);
        ++frame;
        ready(layers); // Decode everything that is missing at the same time.
        for (size_t i = 0; i < layers.size(); ++i)
            if (layers[i].type == "glass" || layers[i].type == "mist") {
                frost(font, layers, i, stage);
                break;
            }
        lay(font, layers, layers.size(), stage);
    }
    void lay(Font &font, const std::vector<Layer> &layers, size_t count, const Stage &stage) {
        for (size_t place = 0; place < count; ++place) {
            const auto &l = layers[place];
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
                SDL_SetTextureBlendMode(t, mode(l.blend));
                SDL_FRect part{};
                const bool cut = l.source.w > 0 && l.source.h > 0;
                if (cut) {
                    const float kx = t->w / item->w, ky = t->h / item->h;
                    part = {l.source.x * kx, l.source.y * ky, l.source.w * kx, l.source.h * ky};
                }
                const float iw = cut ? l.source.w : item->w, ih = cut ? l.source.h : item->h;
                if (l.type == "actor") {
                    // A positive width limits the sprite without stretching the image.
                    if (dest.w > 0)
                        dest.h = std::min(dest.h, dest.w * ih / iw);
                    dest.w = iw * dest.h / ih;
                    dest.x -= dest.w / 2;
                    dest.y -= dest.h;
                }
                if (l.radius > 0) {
                    const SDL_FRect uv = cut ? SDL_FRect{part.x / t->w, part.y / t->h, part.w / t->w, part.h / t->h} : SDL_FRect{0, 0, 1, 1};
                    const auto c = real(l.color);
                    SDL_SetTextureColorMod(t, 255, 255, 255);
                    SDL_SetTextureAlphaMod(t, 255);
                    outline(dest, l.radius, {{-.4f, 1}, {.4f, 0}}, true, [&](float) { return c; }, [&](float x, float y) {
                        const float u = std::clamp((x - dest.x) / dest.w, 0.f, 1.f), v = std::clamp((y - dest.y) / dest.h, 0.f, 1.f);
                        return SDL_FPoint{uv.x + (l.flipX ? 1 - u : u) * uv.w, uv.y + v * uv.h};
                    });
                    flush(t);
                } else if (l.flipX || l.angle != 0)
                    SDL_RenderTextureRotated(r, t, cut ? &part : nullptr, &dest, l.angle, nullptr,
                                             l.flipX ? SDL_FLIP_HORIZONTAL : SDL_FLIP_NONE);
                else
                    SDL_RenderTexture(r, t, cut ? &part : nullptr, &dest);
            } else if (l.type == "box" || l.type == "line") {
                SDL_SetRenderDrawBlendMode(r, mode(l.blend));
                SDL_SetRenderDrawColor(r, l.color.r, l.color.g, l.color.b, l.color.a);
                if (l.type == "box")
                    SDL_RenderFillRect(r, &dest);
                else
                    SDL_RenderRect(r, &dest);
                SDL_SetRenderDrawBlendMode(r, SDL_BLENDMODE_BLEND);
            } else if (l.type == "round") {
                plate(l, nullptr);
            } else if (l.type == "glass") {
                plate(l, mist[1].get());
            } else if (l.type == "mist") {
                SDL_SetTextureColorMod(mist[1].get(), l.color.r, l.color.g, l.color.b);
                SDL_SetTextureAlphaMod(mist[1].get(), l.color.a);
                const SDL_FRect part{dest.x / 1280 * mist[1]->w, dest.y / 720 * mist[1]->h, dest.w / 1280 * mist[1]->w, dest.h / 720 * mist[1]->h};
                SDL_RenderTexture(r, mist[1].get(), &part, &dest);
                SDL_SetTextureColorMod(mist[1].get(), 255, 255, 255);
            } else if (l.type == "particles") {
                auto it = stage.emitters.find(l.ref);
                if (it == stage.emitters.end()) continue;
                auto item = l.data.empty() ? nullptr : get(l.data);
                if (item) {
                    SDL_SetTextureColorMod(item->texture.get(), 255, 255, 255);
                    SDL_SetTextureAlphaMod(item->texture.get(), 255);
                    SDL_SetTextureBlendMode(item->texture.get(), mode(it->second.additive ? Layer::add : Layer::normal));
                } else
                    SDL_SetRenderDrawBlendMode(r, mode(it->second.additive ? Layer::add : Layer::normal));
                grains(l, it->second, item ? item->texture.get() : nullptr);
                SDL_SetRenderDrawBlendMode(r, SDL_BLENDMODE_BLEND);
            } else if (l.type == "tilemap") {
                auto it = stage.maps.find(l.ref);
                auto item = it == stage.maps.end() ? nullptr : get(l.data);
                if (!item) continue;
                SDL_SetTextureColorMod(item->texture.get(), 255, 255, 255);
                SDL_SetTextureAlphaMod(item->texture.get(), 255);
                SDL_SetTextureBlendMode(item->texture.get(), SDL_BLENDMODE_BLEND);
                tiles(l, it->second, *item);
            } else if (l.type == "mesh") {
                auto item = l.data.empty() ? nullptr : get(l.data);
                if (!l.mesh || (!item && !l.data.empty())) continue;
                if (item) {
                    SDL_SetTextureColorMod(item->texture.get(), 255, 255, 255);
                    SDL_SetTextureAlphaMod(item->texture.get(), 255);
                    SDL_SetTextureBlendMode(item->texture.get(), mode(l.blend));
                }
                SDL_RenderGeometry(r, item ? item->texture.get() : nullptr, l.mesh->points.data(), int(l.mesh->points.size()),
                                   l.mesh->order.data(), int(l.mesh->order.size()));
            } else if (l.type == "lights") {
                const SDL_FRect whole{0, 0, stageW, stageH};
                if (lightmap) SDL_RenderTexture(r, lightmap.get(), nullptr, &whole);
            } else if (l.type.starts_with("rich")) {
                font.rich(l.data, dest, l.size, l.color, l.type != "richLeft", l.reveal, l.phase);
            } else {
                if (menu && l.type == "inscription") {
                    menu->inscription(l.data, dest, l.size, l.color);
                    continue;
                }
                if (menu && l.type == "menuText") {
                    menu->print(l.data, dest, l.size, l.color);
                    continue;
                }
                auto &face = title && l.type.starts_with("title") ? *title : bold && l.type.starts_with("bold") ? *bold : font;
                face.print(l.data, dest, l.size, l.color, !l.type.ends_with("Left"), l.type == "dialogueLeft");
            }
        }
    }
};
} // namespace valkyrie
