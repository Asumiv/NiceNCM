#pragma once

#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>

#include <string>

namespace nicencm::chinese_text {

constexpr size_t kMaxInputBytes = 512 * 1024;

inline bool simplify(const std::string& input, std::string& output) {
    output.clear();
    if (input.empty()) return true;
    if (input.size() > kMaxInputBytes || input.find('\0') != std::string::npos) return false;

    const int srcBytes = static_cast<int>(input.size());
    const int wideLen = MultiByteToWideChar(
        CP_UTF8, MB_ERR_INVALID_CHARS, input.data(), srcBytes, nullptr, 0);
    if (wideLen <= 0) return false;

    std::wstring wide(static_cast<size_t>(wideLen), L'\0');
    if (MultiByteToWideChar(CP_UTF8, MB_ERR_INVALID_CHARS, input.data(),
                            srcBytes, wide.data(), wideLen) != wideLen) {
        return false;
    }

    const wchar_t* locale = L"zh-CN";
    int mappedLen = LCMapStringEx(
        locale, LCMAP_SIMPLIFIED_CHINESE, wide.data(), wideLen,
        nullptr, 0, nullptr, nullptr, 0);
    if (mappedLen <= 0) {
        locale = LOCALE_NAME_INVARIANT;
        mappedLen = LCMapStringEx(
            locale, LCMAP_SIMPLIFIED_CHINESE, wide.data(), wideLen,
            nullptr, 0, nullptr, nullptr, 0);
    }
    if (mappedLen <= 0) return false;

    std::wstring mapped(static_cast<size_t>(mappedLen), L'\0');
    if (LCMapStringEx(locale, LCMAP_SIMPLIFIED_CHINESE, wide.data(), wideLen,
                      mapped.data(), mappedLen, nullptr, nullptr, 0) != mappedLen) {
        return false;
    }

    const int utf8Len = WideCharToMultiByte(
        CP_UTF8, WC_ERR_INVALID_CHARS, mapped.data(), mappedLen,
        nullptr, 0, nullptr, nullptr);
    if (utf8Len <= 0) return false;

    std::string result(static_cast<size_t>(utf8Len), '\0');
    if (WideCharToMultiByte(CP_UTF8, WC_ERR_INVALID_CHARS, mapped.data(),
                            mappedLen, result.data(), utf8Len,
                            nullptr, nullptr) != utf8Len) {
        return false;
    }

    output = std::move(result);
    return true;
}

}  // namespace nicencm::chinese_text
