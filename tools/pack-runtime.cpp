#include "runtime_compression.h"
#include <fstream>
#include <iterator>

int main() {
    std::ifstream input("build/runtime.js", std::ios::binary);
    const std::string source(std::istreambuf_iterator<char>{input}, {});
    if (source.empty() || input.bad()) return 1;

    COMPRESSOR_HANDLE encoder = nullptr;
    if (!CreateCompressor(COMPRESS_ALGORITHM_LZMS, nullptr, &encoder)) return 2;
    DWORD blockSize = 4 * 1024 * 1024;
    SetCompressorInformation(encoder, COMPRESS_INFORMATION_CLASS_BLOCK_SIZE, &blockSize, sizeof(blockSize));
    size_t size = 0;
    if (Compress(encoder, source.data(), source.size(), nullptr, 0, &size) ||
        GetLastError() != ERROR_INSUFFICIENT_BUFFER) {
        CloseCompressor(encoder);
        return 3;
    }
    std::string packed(size, '\0');
    const BOOL ok = Compress(encoder, source.data(), source.size(), packed.data(), packed.size(), &size);
    CloseCompressor(encoder);
    if (!ok) return 4;

    // Run the DLL's decoder on every build before embedding the payload.
    std::string decoded(source.size(), '\0');
    if (!nicencm::unpackRuntime(packed.data(), size, decoded) || decoded != source) return 5;
    std::ofstream output("build/runtime.lzms", std::ios::binary);
    output.write(packed.data(), static_cast<std::streamsize>(size));
    output.close();
    return output ? 0 : 6;
}
