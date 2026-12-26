#pragma once
#include <windows.h>
#include <bcrypt.h>
#include <string>
#include <vector>
#pragma comment(lib, "bcrypt.lib")

namespace nicencm {
inline std::string sha256Hex(const void* data, size_t size) {
    BCRYPT_ALG_HANDLE alg = nullptr;
    if (!BCRYPT_SUCCESS(BCryptOpenAlgorithmProvider(&alg, BCRYPT_SHA256_ALGORITHM, nullptr, 0))) return {};
    DWORD objectLen = 0, resultLen = 0;
    std::string hex;
    if (BCRYPT_SUCCESS(BCryptGetProperty(alg, BCRYPT_OBJECT_LENGTH,
                                         reinterpret_cast<PUCHAR>(&objectLen), sizeof(objectLen), &resultLen, 0))) {
        std::vector<UCHAR> hashObj(objectLen);
        BCRYPT_HASH_HANDLE hash = nullptr;
        if (BCRYPT_SUCCESS(BCryptCreateHash(alg, &hash, hashObj.data(), objectLen, nullptr, 0, 0))) {
            UCHAR digest[32]{};
            if (BCRYPT_SUCCESS(BCryptHashData(hash, static_cast<PUCHAR>(const_cast<void*>(data)),
                                              static_cast<ULONG>(size), 0)) &&
                BCRYPT_SUCCESS(BCryptFinishHash(hash, digest, sizeof(digest), 0))) {
                constexpr char kHex[] = "0123456789abcdef";
                hex.reserve(64);
                for (UCHAR b : digest) {
                    hex.push_back(kHex[b >> 4]);
                    hex.push_back(kHex[b & 0x0F]);
                }
            }
            BCryptDestroyHash(hash);
        }
    }
    BCryptCloseAlgorithmProvider(alg, 0);
    return hex;
}

}  // namespace nicencm
