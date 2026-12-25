#pragma once

#include <windows.h>
#include <wincrypt.h>
#include <filesystem>
#include <fstream>
#include <string>
#pragma comment(lib, "crypt32.lib")

namespace nicencm::plugins {
namespace fs = std::filesystem;
std::string dispatch(const std::string& request);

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

inline std::string readBytes(const fs::path& path, size_t& remaining) {
    const auto size = fs::file_size(path);
    if (size > remaining) throw std::runtime_error("plugin too large");
    remaining -= size;
    std::string bytes(size, '\0');
    if (!std::ifstream(path, std::ios::binary).read(bytes.data(), size))
        throw std::runtime_error("cannot read plugin");
    return bytes;
}

inline std::wstring base64(const std::string& bytes) {
    if (bytes.empty()) return {};
    DWORD size = 0;
    constexpr DWORD flags = CRYPT_STRING_BASE64 | CRYPT_STRING_NOCRLF;
    auto encode = [&](wchar_t* buffer) {
        return CryptBinaryToStringW(reinterpret_cast<const BYTE*>(bytes.data()),
            static_cast<DWORD>(bytes.size()), flags, buffer, &size);
    };
    if (!encode(nullptr)) throw std::runtime_error("base64");
    std::wstring result(size, 0);
    if (!encode(result.data())) throw std::runtime_error("base64");
    result.resize(size);
    return result;
}

inline std::wstring read(const fs::path& path, size_t& remaining) {
    const auto bytes = readBytes(path, remaining);
    const auto size = bytes.size();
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

inline bool archive(const fs::path& path) {
    return !_wcsicmp(path.extension().c_str(), L".zip") || !_wcsicmp(path.extension().c_str(), L".plugin");
}

inline std::wstring scanDirectory(const fs::path& root, bool metadata = false) {
    std::wstring data;
    if (!ordinary(root.parent_path()) || !ordinary(root)) return data;
    size_t remaining = 16 * 1024 * 1024;
    for (const auto& folder : fs::directory_iterator(root)) {
        const auto& dir = folder.path();
        if (!ordinary(dir)) continue;
        const auto name = quote(dir.filename().native());
        auto stamp = [&](const fs::path& path) {
            return quote(path.filename().native()) + L"," + std::to_wstring(fs::file_size(path)) +
                L"," + std::to_wstring(fs::last_write_time(path).time_since_epoch().count());
        };
        try {
            if (folder.is_regular_file() && archive(dir)) {
                auto budget = remaining;
                data += metadata ? L"[" + stamp(dir) + L"]," :
                    L"[" + name + L",null," + quote(base64(readBytes(dir, budget))) + L"],";
                remaining = budget;
                continue;
            }
            if (!folder.is_directory()) continue;
            const auto manifest = dir / L"manifest.json";
            if (!ordinary(manifest)) continue;
            auto budget = remaining;
            auto entry = L"[" + name + L"," + (metadata ? stamp(manifest) : read(manifest, budget)) + L",[";
            for (const auto& file : fs::directory_iterator(dir)) {
                const auto& path = file.path();
                if (_wcsicmp(path.extension().c_str(), L".js") || !ordinary(path) || !file.is_regular_file()) continue;
                if (entry.back() != L'[') entry += L",";
                entry += L"[" + (metadata ? stamp(path) : quote(path.filename().native()) + L"," + read(path, budget)) + L"]";
            }
            data += entry + L"]],";
            remaining = budget;
        } catch (const std::exception&) {
            data += L"[" + name + L"],";
        }
    }
    if (!data.empty()) data.pop_back();
    return data;
}

inline fs::path pluginsDirectory() {
    std::wstring path(32768, L'\0');
    const auto length = GetModuleFileNameW(nullptr, path.data(), static_cast<DWORD>(path.size()));
    if (!length || length >= path.size()) return {};
    path.resize(length);
    return fs::path(path).parent_path() / L"NiceNCM" / L"Plugins";
}

inline std::wstring scan(bool metadata = false) {
    const auto dir = pluginsDirectory();
    if (dir.empty()) return {};
    return scanDirectory(dir, metadata);
}
} // namespace nicencm::plugins
