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
    Uint64 next = 0;
    int64_t expiry = 0; // Clock time: the phone may close the game while the browser is open.
    bool menu = false;
    std::future<Json> worker;
    std::future<Json> cloudWorker;
    std::future<Json> waysWorker;
    std::future<void> beginWorker;
    Uint64 askWays = 0;
    Json cloudPending;
    void start(const Files &files, Json &view);
    void tick(Json &view, string &command, Json &entry, bool inMenu);
    void rebuildDlc(Json &view);
};

Json cloudSyncRequest(const string &origin, const string &token, const string &ca,
                      const fs::path &home, int profile, const string &slotKey, int physSlot,
                      const string &chapter, int progressPct, const string &resolution = "");
}
