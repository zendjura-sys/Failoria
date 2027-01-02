#pragma once
#include "core.hpp"
#include <atomic>
#include <functional>
#include <set>

namespace valkyrie {
enum class Prompt { none, install, update, application, accept };
struct Progress {
    string version; // Written before publishing the prompt, read only while pending.
    string reason;  // Why it did not work. Written by the worker, read once it has finished.
    std::atomic<Prompt> prompt{Prompt::none};
    std::atomic_size_t verified{0}, verifying{0};
    std::atomic_bool installed{false};
    std::atomic_size_t received{0}, total{0};
    std::atomic_bool cancel{false};
    std::set<string> fresh; // Paths the working version does not have. Written before the proof.
};
// The files the game is played from: those of the application, with a signed update over them.
struct Content {
    Files files;
    int64_t revision = 0; // 0 is the application itself.
    string version;
    fs::path store;
    void starts() const; // Before the game begins.
    void works() const;  // It has been running for a while.
    void fails() const;  // The next start returns to the previous version.
};
using ValidateContent = std::function<void(const Files &)>;
Content updateContent(const Files &base, const fs::path &cache, const Json &settings, Progress &progress,
                      const ValidateContent &validate);
} // namespace valkyrie
