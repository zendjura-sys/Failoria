#pragma once
#include "core.hpp"
#include <atomic>
#include <functional>

namespace valkyrie {
struct Progress {
    std::atomic_size_t received{0}, total{0};
    std::atomic_bool cancel{false};
};
using ValidateAssets = std::function<void(const Files &)>;
Files updateAssets(const Files &base, const fs::path &cache, const Json &settings,
                   Progress &progress, const ValidateAssets &validate);
} // namespace valkyrie
