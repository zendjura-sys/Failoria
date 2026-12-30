#pragma once
#include "story.hpp"
#include <openssl/evp.h>
#include <curl/curl.h>
#include <memory>

namespace gc {
inline string unhex(const string &data, size_t size) {
    require(data.size() == 2 * size);
    const string digits = "0123456789abcdef";
    string out;
    for (size_t i = 0; i < data.size(); i += 2) {
        auto hi = digits.find(data[i]), lo = digits.find(data[i + 1]);
        require(hi < 16 && lo < 16);
        out += char(hi * 16 + lo);
    }
    return out;
}
inline Story verifyPack(const string &bytes, const string &key, const Story &installed) {
    require(bytes.size() > 64 && bytes.size() <= 4194304);
    auto raw = unhex(key, 32);
    using Key = std::unique_ptr<EVP_PKEY, decltype(&EVP_PKEY_free)>;
    Key pk(EVP_PKEY_new_raw_public_key(EVP_PKEY_ED25519, nullptr,
                                       reinterpret_cast<const unsigned char *>(raw.data()), 32),
           EVP_PKEY_free);
    std::unique_ptr<EVP_MD_CTX, decltype(&EVP_MD_CTX_free)> ctx(EVP_MD_CTX_new(), EVP_MD_CTX_free);
    require(pk && ctx && EVP_DigestVerifyInit(ctx.get(), nullptr, nullptr, nullptr, pk.get()) == 1);
    auto data = reinterpret_cast<const unsigned char *>(bytes.data());
    require(EVP_DigestVerify(ctx.get(), data, 64, data + 64, bytes.size() - 64) == 1);
    Story fresh(bytes.substr(64));
    require(fresh.id() == installed.id() && fresh.root.at("revision") > installed.root.at("revision"));
    return fresh;
}
inline size_t receive(char *data, size_t size, size_t n, void *user) {
    auto &bytes = *static_cast<string *>(user);
    if (!size || n > (4194304 - bytes.size()) / size)
        return 0;
    try {
        bytes.append(data, n * size);
    } catch (...) {
        return 0;
    }
    return n * size;
}
inline string fetch(const string &url) {
    require(url.rfind("https://", 0) == 0);
    std::unique_ptr<CURL, decltype(&curl_easy_cleanup)> handle(curl_easy_init(), curl_easy_cleanup);
    auto h = handle.get();
    require(h);
    string bytes;
    curl_easy_setopt(h, CURLOPT_URL, url.c_str());
    curl_easy_setopt(h, CURLOPT_TIMEOUT_MS, 4000L);
    curl_easy_setopt(h, CURLOPT_CONNECTTIMEOUT_MS, 2000L);
    curl_easy_setopt(h, CURLOPT_WRITEFUNCTION, receive);
    curl_easy_setopt(h, CURLOPT_WRITEDATA, &bytes);
    curl_easy_setopt(h, CURLOPT_NOSIGNAL, 1L);
    require(curl_easy_perform(h) == CURLE_OK);
    long status = 0;
    require(curl_easy_getinfo(h, CURLINFO_RESPONSE_CODE, &status) == CURLE_OK && status == 200);
    return bytes;
}
} // namespace gc
