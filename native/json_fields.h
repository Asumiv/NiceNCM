#pragma once
#include <windows.h>
#include <string>
#include <cctype>
#include <cstdint>

namespace nicencm::fields {
inline std::wstring widen(const std::string& value) {
    if (value.empty()) return std::wstring();
    const int needed = MultiByteToWideChar(
        CP_UTF8, 0, value.data(), static_cast<int>(value.size()), nullptr, 0);
    if (needed <= 0) return std::wstring();
    std::wstring result(static_cast<size_t>(needed), L'\0');
    MultiByteToWideChar(CP_UTF8, 0, value.data(),
                        static_cast<int>(value.size()), result.data(), needed);
    return result;
}

inline std::string narrow(const std::wstring& value) {
    if (value.empty()) return std::string();
    const int needed = WideCharToMultiByte(
        CP_UTF8, 0, value.data(), static_cast<int>(value.size()),
        nullptr, 0, nullptr, nullptr);
    if (needed <= 0) return std::string();
    std::string result(static_cast<size_t>(needed), '\0');
    WideCharToMultiByte(CP_UTF8, 0, value.data(),
                        static_cast<int>(value.size()), result.data(), needed,
                        nullptr, nullptr);
    return result;
}

inline void appendUtf8(std::string& output, uint32_t codePoint) {
    if (codePoint <= 0x7f) {
        output.push_back(static_cast<char>(codePoint));
    } else if (codePoint <= 0x7ff) {
        output.push_back(static_cast<char>(0xc0 | (codePoint >> 6)));
        output.push_back(static_cast<char>(0x80 | (codePoint & 0x3f)));
    } else if (codePoint <= 0xffff) {
        output.push_back(static_cast<char>(0xe0 | (codePoint >> 12)));
        output.push_back(static_cast<char>(0x80 | ((codePoint >> 6) & 0x3f)));
        output.push_back(static_cast<char>(0x80 | (codePoint & 0x3f)));
    } else if (codePoint <= 0x10ffff) {
        output.push_back(static_cast<char>(0xf0 | (codePoint >> 18)));
        output.push_back(static_cast<char>(0x80 | ((codePoint >> 12) & 0x3f)));
        output.push_back(static_cast<char>(0x80 | ((codePoint >> 6) & 0x3f)));
        output.push_back(static_cast<char>(0x80 | (codePoint & 0x3f)));
    }
}

inline int hexDigit(char value) {
    if (value >= '0' && value <= '9') return value - '0';
    if (value >= 'a' && value <= 'f') return value - 'a' + 10;
    if (value >= 'A' && value <= 'F') return value - 'A' + 10;
    return -1;
}

inline bool readHex4(const std::string& source, size_t offset, uint32_t& value) {
    if (offset + 4 > source.size()) return false;
    value = 0;
    for (size_t index = 0; index < 4; ++index) {
        const int digit = hexDigit(source[offset + index]);
        if (digit < 0) return false;
        value = (value << 4) | static_cast<uint32_t>(digit);
    }
    return true;
}

inline bool parseJsonStringAt(const std::string& source, size_t quote,
                       std::string& output) {
    if (quote >= source.size() || source[quote] != '"') return false;
    output.clear();
    for (size_t index = quote + 1; index < source.size(); ++index) {
        const unsigned char current = static_cast<unsigned char>(source[index]);
        if (current == '"') return true;
        if (current != '\\') {
            output.push_back(static_cast<char>(current));
            continue;
        }
        if (++index >= source.size()) return false;
        const char escape = source[index];
        switch (escape) {
            case '"': output.push_back('"'); break;
            case '\\': output.push_back('\\'); break;
            case '/': output.push_back('/'); break;
            case 'b': output.push_back('\b'); break;
            case 'f': output.push_back('\f'); break;
            case 'n': output.push_back('\n'); break;
            case 'r': output.push_back('\r'); break;
            case 't': output.push_back('\t'); break;
            case 'u': {
                uint32_t codePoint = 0;
                if (!readHex4(source, index + 1, codePoint)) return false;
                index += 4;
                if (codePoint == 0) return false;
                if (codePoint >= 0xd800 && codePoint <= 0xdbff) {
                    if (index + 6 >= source.size() || source[index + 1] != '\\' ||
                        source[index + 2] != 'u') {
                        return false;
                    }
                    uint32_t low = 0;
                    if (!readHex4(source, index + 3, low) ||
                        low < 0xdc00 || low > 0xdfff) {
                        return false;
                    }
                    codePoint = 0x10000 + ((codePoint - 0xd800) << 10) +
                                (low - 0xdc00);
                    index += 6;
                } else if (codePoint >= 0xdc00 && codePoint <= 0xdfff) {
                    return false;
                }
                appendUtf8(output, codePoint);
                break;
            }
            default:
                output.push_back(escape);
                break;
        }
    }
    return false;
}

inline bool jsonStringField(const std::string& json, const char* key,
                     std::string& output) {
    const std::string needle = std::string("\"") + key + "\"";
    size_t position = 0;
    while ((position = json.find(needle, position)) != std::string::npos) {
        if (position > 0 && json[position - 1] == '\\') {
            position += needle.size();
            continue;
        }
        size_t cursor = position + needle.size();
        while (cursor < json.size() &&
               std::isspace(static_cast<unsigned char>(json[cursor]))) {
            ++cursor;
        }
        if (cursor >= json.size() || json[cursor] != ':') {
            position += needle.size();
            continue;
        }
        ++cursor;
        while (cursor < json.size() &&
               std::isspace(static_cast<unsigned char>(json[cursor]))) {
            ++cursor;
        }
        return parseJsonStringAt(json, cursor, output);
    }
    return false;
}

} // namespace nicencm::fields
