#pragma once
#include "update.hpp"
#include <atomic>
#include <future>
#include <mutex>
#include <set>

namespace valkyrie {
struct PortalProgress {
    std::atomic<bool> active{false};
    std::atomic<uint64_t> done{0}, total{0};
    std::atomic<uint32_t> itemsDone{0}, itemsTotal{0};
    std::mutex mu;
    string item;
    void setItem(const string &name) {
        std::lock_guard<std::mutex> lock(mu);
        item = name;
    }
    string currentItem() {
        std::lock_guard<std::mutex> lock(mu);
        return item;
    }
};
struct PlayerPortal {
    fs::path home;
    std::shared_ptr<const MediaIndex> dlc;
    std::shared_ptr<PortalProgress> progress = std::make_shared<PortalProgress>();
    std::set<string> disabledDlc;
    string origin, ca, token, pending, request;
    Uint64 next = 0, expiry = 0;
    bool menu = false;
    std::future<Json> worker;
    void start(const Files &files, Json &view);
    void tick(Json &view, string &command, bool inMenu);
    void rebuildDlc(Json &view);
};
}
