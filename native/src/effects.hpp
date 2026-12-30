#pragma once
#include <array>
#include <cmath>
#include <algorithm>
#include <SDL3/SDL.h>

namespace gc {
// A lit octahedron. Transform and sort its convex faces before submitting
// projected triangles to the same native renderer as the background.
struct Point {
    float x, y, z;
};
inline void crystal(SDL_Renderer *r, float time, float flash, const Pose &pose) {
    std::array<Point, 6> v = {
        {{0, -1.5f, 0}, {0, 1.5f, 0}, {1, 0, 0}, {0, 0, 1}, {-1, 0, 0}, {0, 0, -1}}};
    const float s = std::sin(time), c = std::cos(time);
    for (auto &p : v) {
        float x = p.x * c - p.z * s, z = p.x * s + p.z * c;
        p = {x, p.y * .96f - z * .28f, p.y * .28f + z * .96f};
    }
    struct Face {
        float z;
        std::array<SDL_Vertex, 3> vertices;
    };
    std::array<Face, 8> faces;
    for (int i = 0; i < 8; i++) {
        Point a = v[i / 4], b = v[2 + i % 4], d = v[2 + (i + 1) % 4];
        float nx = (b.y - a.y) * (d.z - a.z) - (b.z - a.z) * (d.y - a.y);
        float ny = (b.z - a.z) * (d.x - a.x) - (b.x - a.x) * (d.z - a.z);
        float nz = (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x);
        float light = .22f + .7f * std::abs(.6f * nx - .7f * ny + .3f * nz) /
                                 std::sqrt(nx * nx + ny * ny + nz * nz);
        int k = 0;
        faces[i].z = a.z + b.z + d.z;
        for (auto p : {a, b, d}) {
            float scale = 530 / (4 + p.z);
            faces[i].vertices[k++] = {{pose.x + p.x * scale * pose.scale,
                                       pose.y + std::sin(time * 2) * 10 + p.y * scale * pose.scale},
                                      {std::min(1.f, .28f * light + flash), light * .88f,
                                       std::min(1.f, light + .32f), pose.alpha},
                                      {0, 0}};
        }
    }
    std::sort(faces.begin(), faces.end(), [](const auto &a, const auto &b) { return a.z > b.z; });
    for (auto &f : faces)
        SDL_RenderGeometry(r, nullptr, f.vertices.data(), 3, nullptr, 0);
}
inline void weather(SDL_Renderer *r, float seconds, int mode, int count) {
    for (int i = 1; i <= count; ++i) {
        float x = std::fmod(i * 137.4f + std::sin(seconds + i) * 12 + 40, 1280.f);
        float y = std::fmod(i * 71.7f + seconds * (mode == 2 ? 485 : 13 + i % 17), 740.f) - 10;
        if (mode == 2) {
            SDL_SetRenderDrawColor(r, 157, 210, 255, 100);
            SDL_RenderLine(r, x, y, x - 4, y + 14);
        } else {
            SDL_SetRenderDrawColor(r, 255, 219, 140, Uint8(130 + 100 * std::sin(i + seconds * 2)));
            SDL_FRect rect{x, 720 - y, 2.f + i % 3, 2.f + i % 3};
            SDL_RenderFillRect(r, &rect);
        }
    }
}
} // namespace gc
