#pragma once
#include "update.hpp"
#include <future>

namespace valkyrie {
struct PlayerPortal {
    fs::path home;
    std::shared_ptr<const MediaIndex> dlc;
    string origin, ca, token, pending, request;
    Uint64 next = 0, expiry = 0;
    bool menu = false;
    std::future<Json> worker;
    void start(const Files &files, Json &view);
    void tick(Json &view, string &command, bool inMenu);
};
}
