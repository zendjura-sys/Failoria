#include "update.hpp"
#include <fstream>
using namespace gc;
int main() {
    std::ifstream file("assets/game.json");
    Story base(string(std::istreambuf_iterator<char>(file), {}));
    auto proposal = base.root;
    proposal["revision"] = 2;
    string payload = proposal.dump();
    auto gen = EVP_PKEY_CTX_new_id(EVP_PKEY_ED25519, nullptr);
    EVP_PKEY *key = nullptr;
    require(gen && EVP_PKEY_keygen_init(gen) == 1 && EVP_PKEY_keygen(gen, &key) == 1);
    EVP_PKEY_CTX_free(gen);
    unsigned char pub[32], sig[64];
    size_t plen = 32, len = 64;
    require(EVP_PKEY_get_raw_public_key(key, pub, &plen) == 1);
    string hex, digits = "0123456789abcdef";
    for (auto c : pub) {
        hex += digits[c / 16];
        hex += digits[c % 16];
    }
    auto ctx = EVP_MD_CTX_new();
    require(ctx && EVP_DigestSignInit(ctx, nullptr, nullptr, nullptr, key) == 1);
    require(EVP_DigestSign(ctx, sig, &len, reinterpret_cast<const unsigned char *>(payload.data()),
                           payload.size()) == 1);
    EVP_MD_CTX_free(ctx);
    EVP_PKEY_free(key);
    string pack = string(reinterpret_cast<char *>(sig), 64) + payload;
    auto installed = verifyPack(pack, hex, base);
    try {
        verifyPack(pack, hex, installed);
        return 1;
    } catch (const std::invalid_argument &) {
    }
    pack.back() ^= 1;
    try {
        verifyPack(pack, hex, base);
        return 2;
    } catch (const std::invalid_argument &) {
    }
    try {
        fetch("http://invalid");
        return 3;
    } catch (const std::invalid_argument &) {
    }
}
