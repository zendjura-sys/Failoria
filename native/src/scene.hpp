#pragma once
#include <algorithm>
#include <cmath>
#include <string>
#include <vector>
#include <map>
#include <stdexcept>
#include "json.hpp"

namespace gc {
struct Pose {
    float x = 0, y = 0, scale = 1, alpha = 1, angle = 0;
    static Pose parse(const nlohmann::json &a) {
        if (!a.is_array() || a.size() != 5)
            throw std::invalid_argument("Pose requires [x,y,scale,opacity,angle]");
        for (auto &v : a)
            if (!v.is_number() || !std::isfinite(v.get<float>()))
                throw std::invalid_argument("Non-finite pose");
        Pose p{a[0], a[1], a[2], a[3], a[4]};
        if (std::abs(p.x) > 8192 || std::abs(p.y) > 8192 || p.scale < 0.01f || p.scale > 8 ||
            p.alpha < 0 || p.alpha > 1 || std::abs(p.angle) > 3600)
            throw std::invalid_argument("Pose outside limits");
        return p;
    }
};
struct Track {
    std::string asset;
    Pose from, to;
    float duration, delay;
    bool smooth;
    Pose sample(float ms) const {
        float t =
            duration == 0 ? (ms >= delay ? 1.f : 0.f) : std::clamp((ms - delay) / duration, 0.f, 1.f);
        if (smooth)
            t = t * t * (3 - 2 * t);
        auto mix = [t](float a, float b) { return a + (b - a) * t; };
        return {mix(from.x, to.x), mix(from.y, to.y), mix(from.scale, to.scale),
                mix(from.alpha, to.alpha), mix(from.angle, to.angle)};
    }
};
using Scenes = std::map<std::string, std::vector<Track>>;
inline Scenes parseScenes(const nlohmann::json &definitions) {
    Scenes result;
    if (!definitions.is_object())
        throw std::invalid_argument("Expected scene dictionary");
    for (auto &[key, objects] : definitions.items()) {
        if (key.empty() || !objects.is_array() || objects.size() > 32)
            throw std::invalid_argument("Invalid scene " + key);
        auto &layers = result[key];
        for (auto &obj : objects) {
            auto asset = obj.at("asset").get<std::string>();
            if (asset != "elia" && asset != "crystal")
                throw std::invalid_argument("Unknown asset " + asset);
            auto curve = obj.value("ease", "smooth");
            float duration = obj.value("ms", 0.f), delay = obj.value("delay", 0.f);
            if ((curve != "linear" && curve != "smooth") ||
                !(duration >= 0 && duration <= 60000 && delay >= 0 && delay <= 60000))
                throw std::invalid_argument("Invalid timeline " + key);
            auto to = Pose::parse(obj.at("to"));
            layers.push_back({asset, obj.contains("from") ? Pose::parse(obj.at("from")) : to, to,
                              duration, delay, curve == "smooth"});
        }
    }
    return result;
}
} // namespace gc
