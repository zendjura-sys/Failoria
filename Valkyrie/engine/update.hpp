#pragma once
#include "core.hpp"
#include <atomic>
#include <functional>

namespace valkyrie {
enum class Prompt { none, install, update, accept };
struct Progress {
    string version; // Written before publishing the prompt, read only while pending.
    std::atomic<Prompt> prompt{Prompt::none};
    std::atomic_size_t verified{0}, verifying{0};
    std::atomic_bool installed{false};
    std::atomic_size_t received{0}, total{0};
    std::atomic_bool cancel{false};
};
using ValidateAssets = std::function<void(const Files &)>;
Files updateAssets(const Files &base, const fs::path &cache, const Json &settings,
                   Progress &progress, const ValidateAssets &validate);
} // namespace valkyrie
