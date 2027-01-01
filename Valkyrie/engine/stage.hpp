#pragma once
#include "core.hpp"
#include <array>
#include <cmath>
#include <optional>
// The 2D and 2.5D stage: camera with depth, light, particles, tile maps and scene transitions.
// Everything here costs nothing until a script asks for it.
namespace valkyrie {
constexpr float stageW = 1280, stageH = 720;

// Objects with a depth z stand in the world; things drawn without it are the interface.
struct Lens {
    float x = 0, y = 0, zoom = 1, angle = 0, focus = 800;
    float scale(float z) const { return zoom * focus / std::max(1.f, focus + z); }
    SDL_FPoint project(float px, float py, float z) const {
        const float s = scale(z), a = -angle * SDL_PI_F / 180;
        const float dx = (px - x - stageW / 2) * s, dy = (py - y - stageH / 2) * s;
        return {stageW / 2 + dx * std::cos(a) - dy * std::sin(a), stageH / 2 + dx * std::sin(a) + dy * std::cos(a)};
    }
    SDL_FPoint unproject(float sx, float sy, float z) const {
        const float s = scale(z), a = angle * SDL_PI_F / 180;
        const float dx = sx - stageW / 2, dy = sy - stageH / 2;
        return {(dx * std::cos(a) - dy * std::sin(a)) / s + x + stageW / 2,
                (dx * std::sin(a) + dy * std::cos(a)) / s + y + stageH / 2};
    }
};

struct Light {
    float x, y, radius, r, g, b; // Colour already multiplied by the strength.
};

// A small generator of its own: a replay gives the same sparks on every device.
struct Dice {
    Uint32 state = 2463534242u;
    float roll(float a = 0, float b = 1) {
        state ^= state << 13;
        state ^= state >> 17;
        state ^= state << 5;
        return a + (b - a) * float(state >> 8) / 16777216.f;
    }
};
struct Span {
    float a = 0, b = 0;
    float roll(Dice &d) const { return d.roll(a, b); }
};
struct Emitter {
    string image;
    float x = 0, y = 0, w = 0, h = 0; // The area where particles are born.
    Span life{60, 120}, speed{1, 2}, angle{0, 360}, size{8, 16}, spin{0, 0};
    float gravity = 0, wind = 0, drag = 0, shrink = 0, sway = 0, rate = 0, due = 0;
    std::array<float, 4> from{1, 1, 1, 1}, to{1, 1, 1, 0};
    int limit = 200;
    bool additive = false;
    struct Grain {
        float x, y, vx, vy, age, life, size, turn, spin, phase;
    };
    std::vector<Grain> grains;
    Dice dice;
    void burst(int count) {
        while (count-- > 0 && int(grains.size()) < limit) {
            const float a = angle.roll(dice) * SDL_PI_F / 180, v = speed.roll(dice);
            grains.push_back({x + dice.roll() * w, y + dice.roll() * h, std::cos(a) * v, std::sin(a) * v, 0,
                              std::max(1.f, life.roll(dice)), size.roll(dice), dice.roll(0, 360), spin.roll(dice),
                              dice.roll(0, 6.28f)});
        }
    }
    void step() {
        due = std::min(due + rate, float(limit));
        burst(int(due));
        due -= std::floor(due);
        for (auto &g : grains) {
            g.vx = (g.vx + wind) * (1 - drag);
            g.vy = (g.vy + gravity) * (1 - drag);
            g.x += g.vx + (sway ? std::sin(g.phase + g.age * .05f) * sway : 0);
            g.y += g.vy;
            g.turn += g.spin;
            ++g.age;
        }
        std::erase_if(grains, [](const Grain &g) { return g.age >= g.life; });
    }
};

struct TileMap {
    enum Shape { square, isometric, hexagon };
    Shape shape = square;
    string image;
    int columns = 0, rows = 0, tileW = 0, tileH = 0; // In tiles and in pixels of the tile set.
    int perRow = 1, margin = 0, spacing = 0;
    float cellW = 0, cellH = 0; // Distance between cells on the stage.
    std::vector<int> cells;     // 0 is empty, 1 is the first tile.
    int changes = 0;
    int at(int c, int r) const {
        return c >= 0 && r >= 0 && c < columns && r < rows ? cells[size_t(r) * columns + c] : 0;
    }
    // The top left corner of a cell's picture, before the offset of the map.
    SDL_FPoint place(int c, int r) const {
        if (shape == isometric) return {(c - r) * cellW / 2, (c + r) * cellH / 2};
        if (shape == hexagon) return {c * cellW + (r & 1) * cellW / 2, r * cellH * .75f};
        return {c * cellW, r * cellH};
    }
    SDL_Point pick(float x, float y) const {
        if (shape == isometric) {
            const float a = (x - cellW / 2) / (cellW / 2), b = y / (cellH / 2);
            return {int(std::floor((a + b) / 2)), int(std::floor((b - a) / 2))};
        }
        if (shape == hexagon) {
            SDL_Point best{-1, -1};
            float nearest = 1e9f;
            const int row = int(y / (cellH * .75f));
            for (int r = row - 1; r <= row + 1; ++r)
                for (int c = int(x / cellW) - 1; c <= int(x / cellW) + 1; ++c) {
                    const auto p = place(c, r);
                    const float dx = x - p.x - cellW / 2, dy = y - p.y - cellH / 2, d = dx * dx + dy * dy;
                    if (d < nearest) nearest = d, best = {c, r};
                }
            return best;
        }
        return {int(std::floor(x / cellW)), int(std::floor(y / cellH))};
    }
    // A*: the shortest walk over cells for which `solid` is false. Hexes and squares differ in neighbours.
    template <class Solid> std::vector<SDL_Point> walk(SDL_Point a, SDL_Point b, Solid solid, bool diagonal) const {
        auto inside = [&](int c, int r) { return c >= 0 && r >= 0 && c < columns && r < rows; };
        if (!inside(a.x, a.y) || !inside(b.x, b.y) || solid(b.x, b.y)) return {};
        const size_t total = size_t(columns) * rows, goal = size_t(b.y) * columns + b.x;
        std::vector<int> cost(total, SDL_MAX_SINT32), back(total, -1);
        using Item = std::pair<int, int>;
        std::vector<Item> heap;
        auto guess = [&](int c, int r) {
            if (shape == hexagon) { // Axial distance.
                const int q1 = c - (r - (r & 1)) / 2, q2 = b.x - (b.y - (b.y & 1)) / 2;
                return 10 * (std::abs(q1 - q2) + std::abs(r - b.y) + std::abs(q1 + r - q2 - b.y)) / 2;
            }
            const int dx = std::abs(c - b.x), dy = std::abs(r - b.y);
            return diagonal ? 10 * std::max(dx, dy) + 4 * std::min(dx, dy) : 10 * (dx + dy);
        };
        auto push = [&](int f, int i) {
            heap.emplace_back(-f, i);
            std::push_heap(heap.begin(), heap.end());
        };
        const int first = a.y * columns + a.x;
        cost[first] = 0;
        push(guess(a.x, a.y), first);
        static constexpr int cross[8][2] = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}, {1, 1}, {1, -1}, {-1, 1}, {-1, -1}};
        static constexpr int hex[2][6][2] = {{{1, 0}, {-1, 0}, {0, 1}, {0, -1}, {-1, 1}, {-1, -1}},
                                             {{1, 0}, {-1, 0}, {0, 1}, {0, -1}, {1, 1}, {1, -1}}};
        while (!heap.empty()) {
            std::pop_heap(heap.begin(), heap.end());
            const int now = heap.back().second;
            const int f = -heap.back().first;
            heap.pop_back();
            const int c = now % columns, r = now / columns;
            if (size_t(now) == goal) break;
            if (f > cost[now] + guess(c, r)) continue;
            const int count = shape == hexagon ? 6 : diagonal ? 8 : 4;
            for (int i = 0; i < count; ++i) {
                const int *d = shape == hexagon ? hex[r & 1][i] : cross[i];
                const int nc = c + d[0], nr = r + d[1];
                if (!inside(nc, nr) || solid(nc, nr)) continue;
                const bool slant = shape != hexagon && i >= 4;
                if (slant && (solid(c, nr) || solid(nc, r))) continue; // No cutting of corners.
                const int next = nr * columns + nc, price = cost[now] + (slant ? 14 : 10);
                if (price < cost[next]) {
                    cost[next] = price;
                    back[next] = now;
                    push(price + guess(nc, nr), next);
                }
            }
        }
        if (back[goal] < 0 && int(goal) != first) return {};
        std::vector<SDL_Point> path;
        for (int i = int(goal); i >= 0; i = back[i]) path.push_back({i % columns, i / columns});
        std::reverse(path.begin(), path.end());
        return path;
    }
};

// A free-form picture: bones, cloth and breathing bend its points.
struct Mesh {
    std::vector<SDL_Vertex> points; // Texture coordinates are 0..1 of the picture.
    std::vector<int> order;
};

// How one scene gives way to another. The old picture melts away by a pattern of moments.
struct Transition {
    enum Kind { dissolve, wipe, iris, blinds, clock, noise, push, zoom, fade, pixels };
    Kind kind = dissolve;
    int frames = 0, elapsed = 0;
    float angle = 0, soft = .2f;
    Uint32 color = 0x000000ff;
    bool reverse = false;
    int id = 0;
    bool active() const { return elapsed < frames; }
    float progress() const {
        const float t = std::clamp(float(elapsed) / std::max(1, frames), 0.f, 1.f);
        return t * t * (3 - 2 * t);
    }
    static std::optional<Kind> named(const string &name) {
        static const std::map<string, Kind> names{{"dissolve", dissolve}, {"wipe", wipe}, {"iris", iris},
            {"blinds", blinds}, {"clock", clock}, {"noise", noise}, {"push", push}, {"zoom", zoom},
            {"fade", fade}, {"pixels", pixels}};
        auto it = names.find(name);
        return it == names.end() ? std::nullopt : std::optional(it->second);
    }
    // The moment (0..1) at which the old picture disappears at a point of the screen.
    float moment(float x, float y) const {
        float v = 0;
        switch (kind) {
        case wipe: {
            const float a = angle * SDL_PI_F / 180, c = std::cos(a), s = std::sin(a);
            v = ((x - .5f) * c + (y - .5f) * s) / (std::abs(c) + std::abs(s)) + .5f;
            break;
        }
        case iris: v = std::min(1.f, std::hypot((x - .5f) * 16, (y - .5f) * 9) / 9.18f); break;
        case blinds: v = x * 8 - std::floor(x * 8 - .0001f); break;
        case clock: v = std::atan2(.5f - x, y - .5f) / (2 * SDL_PI_F) + .5f; break;
        case noise: {
            const float n = std::sin(x * 127.1f + y * 311.7f) * 43758.5453f;
            v = n - std::floor(n);
            break;
        }
        default: break;
        }
        return reverse ? 1 - v : v;
    }
    float left(float x, float y) const { // How much of the old picture is still seen here.
        const float t = progress();
        if (kind == dissolve) return 1 - t;
        return std::clamp((moment(x, y) * (1 - soft) + soft - t) / std::max(.001f, soft), 0.f, 1.f);
    }
};

struct Stage {
    Lens lens;
    std::array<float, 3> ambient{1, 1, 1};
    std::vector<Light> lights;
    std::map<string, Emitter> emitters;
    std::map<string, TileMap> maps;
    Transition transition;
    Uint64 ticks = 0;
    // A number that differs when the light differs.
    float glow() const {
        Uint32 h = 2166136261u;
        auto mix = [&](const void *p, size_t n) {
            for (size_t i = 0; i < n; ++i) h = (h ^ static_cast<const Uint8 *>(p)[i]) * 16777619u;
        };
        mix(ambient.data(), sizeof ambient);
        if (!lights.empty()) mix(lights.data(), lights.size() * sizeof(Light));
        return float(h >> 8);
    }
    void step() {
        ++ticks;
        if (transition.active()) ++transition.elapsed;
        for (auto &[name, e] : emitters) e.step();
    }
};
} // namespace valkyrie
