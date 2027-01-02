#pragma once
#include "core.hpp"
#include <algorithm>
#include <vector>
namespace valkyrie {
// The certificates a phone trusts, as one list. Android names these files by the old hash of OpenSSL 0.9,
// and a modern OpenSSL looks for the new one, so CURLOPT_CAPATH never finds a single certificate there.
inline string readRoots(const std::vector<fs::path> &folders) {
    const string begin = "-----BEGIN CERTIFICATE-----", end = "-----END CERTIFICATE-----";
    for (const auto &folder : folders) {
        string roots;
        std::error_code ec;
        for (fs::directory_iterator it(folder, ec), last; !ec && it != last; it.increment(ec)) {
            std::ifstream file(it->path(), std::ios::binary);
            const string text{std::istreambuf_iterator<char>(file), {}};
            // The same file explains the certificate in plain words; only the certificate is needed.
            for (size_t from = 0; (from = text.find(begin, from)) != string::npos;) {
                const auto to = text.find(end, from);
                if (to == string::npos) break;
                roots += text.substr(from, to + end.size() - from) + "\n";
                from = to;
            }
        }
        if (!roots.empty()) return roots;
    }
    return {};
}
// Certificates for a connection: those given by the project, or those of the phone. Empty: the system decides.
inline const string &trusted(const string &own) {
#ifdef __ANDROID__
    static const string phone = readRoots({"/apex/com.android.conscrypt/cacerts", "/system/etc/security/cacerts"});
    if (own.empty()) return phone;
#endif
    return own;
}
} // namespace valkyrie
