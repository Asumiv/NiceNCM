#pragma once

#include <windows.h>
#include <filesystem>
#include <fstream>
#include <string>
#include "log.h"

namespace nicencm::plugins {
namespace fs = std::filesystem;

// Pass file contents as data so a syntax error cannot break the embedded runtime.
inline std::wstring quote(const std::wstring& value) {
    std::wstring out = L"\"";
    constexpr wchar_t hex[] = L"0123456789abcdef";
    for (wchar_t c : value) {
        if (c < 32 || c == 0x2028 || c == 0x2029 || (c >= 0xd800 && c <= 0xdfff)) {
            out += L"\\u";
            for (int shift = 12; shift >= 0; shift -= 4) out += hex[(c >> shift) & 15];
        } else {
            if (c == L'"' || c == L'\\') out += L'\\';
            out += c;
        }
    }
    return out + L"\"";
}

inline bool ordinary(const fs::path& path) {
    const auto attributes = GetFileAttributesW(path.c_str());
    return attributes != INVALID_FILE_ATTRIBUTES && !(attributes & FILE_ATTRIBUTE_REPARSE_POINT);
}

inline std::wstring read(const fs::path& path, size_t& remaining) {
    const auto size = fs::file_size(path);
    if (size > remaining) throw std::runtime_error("plugin too large");
    remaining -= size;
    std::string bytes(size, '\0');
    if (!std::ifstream(path, std::ios::binary).read(bytes.data(), size))
        throw std::runtime_error("cannot read plugin");
    std::wstring result(size, L'\0');
    if (size) {
        const int count = MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, bytes.data(),
            static_cast<int>(size), result.data(), static_cast<int>(size));
        if (!count) throw std::runtime_error("invalid UTF-8");
        result.resize(count);
        if (result.front() == 0xfeff) result.erase(0, 1);
    }
    return quote(result);
}

inline std::wstring scanDirectory(const fs::path& root) {
    std::wstring data;
    if (!ordinary(root.parent_path()) || !ordinary(root)) return data;
    size_t remaining = 16 * 1024 * 1024;
    for (const auto& folder : fs::directory_iterator(root)) {
        const auto& dir = folder.path();
        if (!ordinary(dir) || !folder.is_directory()) continue;
        const auto name = quote(dir.filename().native());
        try {
            const auto manifest = dir / L"manifest.json";
            if (!ordinary(manifest)) continue;
            auto budget = remaining;
            auto entry = L"[" + name + L"," + read(manifest, budget) + L",[";
            for (const auto& file : fs::directory_iterator(dir)) {
                const auto& path = file.path();
                if (_wcsicmp(path.extension().c_str(), L".js") || !ordinary(path) || !file.is_regular_file()) continue;
                entry += L"[" + quote(path.filename().native()) + L"," + read(path, budget) + L"],";
            }
            data += entry + L"]],";
            remaining = budget;
        } catch (const std::exception&) {
            data += L"[" + name + L"],";
        }
    }
    return data;
}

inline std::wstring scan() {
    wchar_t path[32768];
    const auto length = GetModuleFileNameW(nullptr, path, ARRAYSIZE(path));
    if (!length || length >= ARRAYSIZE(path)) return {};
    return scanDirectory(fs::path(path).parent_path() / L"NiceNCM" / L"Plugins");
}
} // namespace nicencm::plugins
