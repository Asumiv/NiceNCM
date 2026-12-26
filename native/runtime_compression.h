#pragma once

#include <windows.h>
#include <compressapi.h>
#include <string>

namespace nicencm {
inline bool unpackRuntime(const void* bytes, size_t length, std::string& output) {
    DECOMPRESSOR_HANDLE decoder = nullptr;
    if (!CreateDecompressor(COMPRESS_ALGORITHM_LZMS, nullptr, &decoder)) return false;
    size_t written = 0;
    const BOOL ok = Decompress(decoder, bytes, length, output.data(), output.size(), &written);
    CloseDecompressor(decoder);
    return ok && written == output.size();
}
}
