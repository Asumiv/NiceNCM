#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif

#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#include <winhttp.h>
#include <dwmapi.h>
#include <bcrypt.h>

#include <algorithm>
#include <atomic>
#include <cctype>
#include <cstdint>
#include <cstdlib>
#include <iterator>
#include <mutex>
#include <set>
#include <string>
#include <thread>
#include <vector>

#include "log.h"
#include "now_playing.h"
#include "smtc.h"
#include "update_check.h"
#include "window_frame.h"

namespace nicencm::now_playing {
namespace {

constexpr unsigned short kPort = 9863;
constexpr size_t kMaxHeaderBytes = 65536;
constexpr size_t kMaxBodyBytes = 512 * 1024;
constexpr size_t kMaxCoverBytes = 6 * 1024 * 1024;

const char* kDefaultPlayer =
    R"({"hasSong":false,"isPaused":true,"volumePercent":0,"seekbarCurrentPosition":0,"seekbarCurrentPositionHuman":"0:00","statePercent":0,"likeStatus":"INDIFFERENT","repeatType":"NONE"})";
const char* kDefaultTrack =
    R"({"author":"","title":"","album":"","cover":"","duration":0,"durationHuman":"0:00","url":"","id":"","isVideo":false,"isAdvertisement":false,"inLibrary":false})";
const char* kDefaultProgress = R"({"progress":0})";
const char* kDefaultLyric =
    R"({"source":"","title":"","author":"","duration":0,"hasLyric":false,"hasTranslatedLyric":false,"hasKaraokeLyric":false,"lrc":"","translatedLyric":"","karaokeLyric":""})";

std::mutex g_stateMutex;
std::mutex g_fileMutex;
std::string g_combined;
std::string g_player = kDefaultPlayer;
std::string g_track = kDefaultTrack;
std::string g_progress = kDefaultProgress;
std::string g_lyric = kDefaultLyric;
bool g_hasSong = false;

std::atomic<bool> g_webApi{false};
std::atomic<bool> g_fileOutput{false};
std::atomic<bool> g_running{false};
SOCKET g_listenSocket = INVALID_SOCKET;
std::mutex g_wsMutex;
std::set<SOCKET> g_wsClients;
std::mutex g_tokenMutex;
std::wstring g_token;
HMODULE g_module = nullptr;
std::wstring g_installRoot;
std::wstring g_outputDirectory;
std::wstring g_settingsDirectory;
bool g_directoriesReady = false;

std::string lower(std::string value) {
    std::transform(value.begin(), value.end(), value.begin(),
                   [](unsigned char c) { return static_cast<char>(std::tolower(c)); });
    return value;
}

std::string trim(std::string value) {
    size_t start = 0;
    while (start < value.size() &&
           std::isspace(static_cast<unsigned char>(value[start]))) {
        ++start;
    }
    size_t end = value.size();
    while (end > start &&
           std::isspace(static_cast<unsigned char>(value[end - 1]))) {
        --end;
    }
    return value.substr(start, end - start);
}

std::wstring widen(const std::string& value) {
    if (value.empty()) return std::wstring();
    const int needed = MultiByteToWideChar(
        CP_UTF8, 0, value.data(), static_cast<int>(value.size()), nullptr, 0);
    if (needed <= 0) return std::wstring();
    std::wstring result(static_cast<size_t>(needed), L'\0');
    MultiByteToWideChar(CP_UTF8, 0, value.data(),
                        static_cast<int>(value.size()), result.data(), needed);
    return result;
}

std::string narrow(const std::wstring& value) {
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

void appendUtf8(std::string& output, uint32_t codePoint) {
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

int hexDigit(char value) {
    if (value >= '0' && value <= '9') return value - '0';
    if (value >= 'a' && value <= 'f') return value - 'a' + 10;
    if (value >= 'A' && value <= 'F') return value - 'A' + 10;
    return -1;
}

bool readHex4(const std::string& source, size_t offset, uint32_t& value) {
    if (offset + 4 > source.size()) return false;
    value = 0;
    for (size_t index = 0; index < 4; ++index) {
        const int digit = hexDigit(source[offset + index]);
        if (digit < 0) return false;
        value = (value << 4) | static_cast<uint32_t>(digit);
    }
    return true;
}

bool parseJsonStringAt(const std::string& source, size_t quote,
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
                if (codePoint >= 0xd800 && codePoint <= 0xdbff &&
                    index + 6 < source.size() && source[index + 1] == '\\' &&
                    source[index + 2] == 'u') {
                    uint32_t low = 0;
                    if (readHex4(source, index + 3, low) &&
                        low >= 0xdc00 && low <= 0xdfff) {
                        codePoint = 0x10000 + ((codePoint - 0xd800) << 10) +
                                    (low - 0xdc00);
                        index += 6;
                    }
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

bool jsonStringField(const std::string& json, const char* key,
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

bool jsonBooleanField(const std::string& json, const char* key, bool& output) {
    const std::string needle = std::string("\"") + key + "\"";
    const size_t position = json.find(needle);
    if (position == std::string::npos) return false;
    size_t cursor = position + needle.size();
    while (cursor < json.size() &&
           std::isspace(static_cast<unsigned char>(json[cursor]))) {
        ++cursor;
    }
    if (cursor >= json.size() || json[cursor] != ':') return false;
    ++cursor;
    while (cursor < json.size() &&
           std::isspace(static_cast<unsigned char>(json[cursor]))) {
        ++cursor;
    }
    if (json.compare(cursor, 4, "true") == 0) {
        output = true;
        return true;
    }
    if (json.compare(cursor, 5, "false") == 0) {
        output = false;
        return true;
    }
    return false;
}

bool jsonIntegerField(const std::string& json, const char* key, long long& output) {
    const std::string needle = std::string("\"") + key + "\"";
    size_t position = 0;
    while ((position = json.find(needle, position)) != std::string::npos) {
        if (position > 0 && json[position - 1] == '\\') {
            position += needle.size();
            continue;
        }
        size_t cursor = position + needle.size();
        while (cursor < json.size() &&
               std::isspace(static_cast<unsigned char>(json[cursor]))) ++cursor;
        if (cursor >= json.size() || json[cursor] != ':') {
            position += needle.size();
            continue;
        }
        ++cursor;
        while (cursor < json.size() &&
               std::isspace(static_cast<unsigned char>(json[cursor]))) ++cursor;
        const size_t start = cursor;
        if (cursor < json.size() && (json[cursor] == '-' || json[cursor] == '+')) ++cursor;
        while (cursor < json.size() && json[cursor] >= '0' && json[cursor] <= '9') ++cursor;
        if (cursor == start) return false;
        try { output = std::stoll(json.substr(start, cursor - start)); }
        catch (...) { return false; }
        return true;
    }
    return false;
}

bool fileExists(const std::wstring& path) {
    const DWORD attributes = GetFileAttributesW(path.c_str());
    return attributes != INVALID_FILE_ATTRIBUTES &&
           (attributes & FILE_ATTRIBUTE_DIRECTORY) == 0;
}

bool directoryExists(const std::wstring& path) {
    const DWORD attributes = GetFileAttributesW(path.c_str());
    return attributes != INVALID_FILE_ATTRIBUTES &&
           (attributes & FILE_ATTRIBUTE_DIRECTORY) != 0;
}

bool ensureDirectory(const std::wstring& path) {
    if (directoryExists(path)) return true;
    const size_t separator = path.find_last_of(L"\\/");
    if (separator != std::wstring::npos && separator > 2) {
        ensureDirectory(path.substr(0, separator));
    }
    if (CreateDirectoryW(path.c_str(), nullptr)) return true;
    return GetLastError() == ERROR_ALREADY_EXISTS && directoryExists(path);
}

std::wstring parentDirectory(const std::wstring& path) {
    const size_t separator = path.find_last_of(L"\\/");
    return separator == std::wstring::npos ? std::wstring() : path.substr(0, separator);
}

bool readFileBytes(const std::wstring& path, std::string& output) {
    HANDLE file = CreateFileW(path.c_str(), GENERIC_READ,
                              FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
                              nullptr, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr);
    if (file == INVALID_HANDLE_VALUE) return false;
    LARGE_INTEGER size{};
    if (!GetFileSizeEx(file, &size) || size.QuadPart < 0 ||
        size.QuadPart > 4 * 1024 * 1024) {
        CloseHandle(file);
        return false;
    }
    output.resize(static_cast<size_t>(size.QuadPart));
    DWORD read = 0;
    const bool ok = output.empty() ||
        (ReadFile(file, output.data(), static_cast<DWORD>(output.size()), &read, nullptr) != 0 &&
         read == output.size());
    CloseHandle(file);
    return ok;
}

bool writeAtomic(const std::wstring& path, const std::string& content) {
    const std::wstring temporary = path + L".tmp";
    HANDLE file = CreateFileW(temporary.c_str(), GENERIC_WRITE, 0, nullptr,
                              CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, nullptr);
    if (file == INVALID_HANDLE_VALUE) return false;
    DWORD written = 0;
    bool ok = content.empty() ||
        (WriteFile(file, content.data(), static_cast<DWORD>(content.size()), &written, nullptr) != 0 &&
         written == content.size());
    if (ok) ok = FlushFileBuffers(file) != 0;
    CloseHandle(file);
    if (!ok) {
        DeleteFileW(temporary.c_str());
        return false;
    }
    if (!MoveFileExW(temporary.c_str(), path.c_str(),
                     MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)) {
        DeleteFileW(temporary.c_str());
        return false;
    }
    return true;
}

std::wstring joinPath(const std::wstring& directory, const wchar_t* name) {
    if (!directory.empty() && directory.back() != L'\\') return directory + L"\\" + name;
    return directory + name;
}

bool initializeDirectories() {
    if (g_directoriesReady) return true;
    if (g_module == nullptr) return false;
    wchar_t modulePath[32768];
    const DWORD length = GetModuleFileNameW(g_module, modulePath,
                                            static_cast<DWORD>(std::size(modulePath)));
    if (length == 0 || length >= std::size(modulePath)) return false;
    const std::wstring install = parentDirectory(std::wstring(modulePath, length));
    if (install.empty()) return false;
    std::wstring root = joinPath(install, L"NiceNCM");
    std::wstring outputs = joinPath(root, L"Outputs");
    if (!ensureDirectory(outputs)) {
        wchar_t local[32768];
        const DWORD localLength = GetEnvironmentVariableW(L"LOCALAPPDATA", local,
                                                          static_cast<DWORD>(std::size(local)));
        if (localLength == 0 || localLength >= std::size(local)) return false;
        root = std::wstring(local, localLength) + L"\\NetEase\\CloudMusic\\NiceNCM";
        outputs = joinPath(root, L"Outputs");
        if (!ensureDirectory(outputs)) return false;
    }
    g_installRoot = root;
    g_outputDirectory = outputs;
    g_settingsDirectory = joinPath(root, L"Settings");
    g_directoriesReady = true;
    return true;
}

std::string defaultOutputSettings() {
    return R"({"version":1,"template":"{author} - {title}"})";
}

void replaceAll(std::string& value, const std::string& from, const std::string& to) {
    if (from.empty()) return;
    size_t position = 0;
    while ((position = value.find(from, position)) != std::string::npos) {
        value.replace(position, from.size(), to);
        position += to.size();
    }
}

std::string formatTemplate(std::string pattern,
                           const std::string& author, const std::string& title,
                           const std::string& album, const std::string& duration,
                           const std::string& durationHuman) {
    std::string firstAuthor = author;
    const size_t separator = firstAuthor.find(" / ");
    if (separator != std::string::npos) firstAuthor.resize(separator);
    replaceAll(pattern, "{author}", author);
    replaceAll(pattern, "{firstAuthor}", firstAuthor);
    replaceAll(pattern, "{title}", title);
    replaceAll(pattern, "{album}", album);
    replaceAll(pattern, "{duration}", duration);
    replaceAll(pattern, "{durationHuman}", durationHuman);
    return pattern;
}

bool readOutputSettings(std::string& customTemplate) {
    customTemplate = "{author} - {title}";
    if (!initializeDirectories()) return false;
    ensureDirectory(g_settingsDirectory);
    const std::wstring path = joinPath(g_settingsDirectory, L"settings-output.json");
    std::string text;
    if (!readFileBytes(path, text)) {
        writeAtomic(path, defaultOutputSettings());
        return true;
    }
    if (!text.empty() && text[0] == '\xef' && text.size() >= 3 &&
        static_cast<unsigned char>(text[1]) == '\xbb' &&
        static_cast<unsigned char>(text[2]) == '\xbf') {
        text.erase(0, 3);
    }
    std::string value;
    if (jsonStringField(text, "template", value) ||
        jsonStringField(text, "format", value) ||
        jsonStringField(text, "custom", value) ||
        jsonStringField(text, "customTemplate", value)) {
        if (!value.empty()) customTemplate = value;
    }
    return true;
}

bool downloadCover(const std::string& url, std::string& bytes) {
    if (url.rfind("http://", 0) != 0 && url.rfind("https://", 0) != 0) return false;
    const std::wstring wideUrl = widen(url);
    if (wideUrl.empty() || wideUrl.size() > 9000) return false;
    URL_COMPONENTS components{};
    components.dwStructSize = sizeof(components);
    wchar_t host[256];
    wchar_t path[8192];
    components.lpszHostName = host;
    components.dwHostNameLength = static_cast<DWORD>(std::size(host) - 1);
    components.lpszUrlPath = path;
    components.dwUrlPathLength = static_cast<DWORD>(std::size(path) - 1);
    if (!WinHttpCrackUrl(wideUrl.c_str(), static_cast<DWORD>(wideUrl.size()), 0,
                         &components)) {
        return false;
    }
    host[components.dwHostNameLength] = L'\0';
    path[components.dwUrlPathLength] = L'\0';
    std::wstring targetPath(path, components.dwUrlPathLength);
    if (targetPath.empty()) targetPath = L"/";

    HINTERNET session = WinHttpOpen(L"NiceNCM/17",
                                   WINHTTP_ACCESS_TYPE_NO_PROXY,
                                   WINHTTP_NO_PROXY_NAME,
                                   WINHTTP_NO_PROXY_BYPASS, 0);
    if (session == nullptr) return false;
    WinHttpSetTimeouts(session, 3000, 3000, 3000, 5000);
    DWORD redirectPolicy = WINHTTP_OPTION_REDIRECT_POLICY_ALWAYS;
    WinHttpSetOption(session, WINHTTP_OPTION_REDIRECT_POLICY,
                     &redirectPolicy, sizeof(redirectPolicy));
    HINTERNET connection = WinHttpConnect(session, host, components.nPort, 0);
    HINTERNET request = connection == nullptr ? nullptr :
        WinHttpOpenRequest(connection, L"GET", targetPath.c_str(), nullptr,
                           WINHTTP_NO_REFERER, WINHTTP_DEFAULT_ACCEPT_TYPES,
                           components.nScheme == INTERNET_SCHEME_HTTPS ?
                               WINHTTP_FLAG_SECURE : 0);
    bool ok = false;
    if (request != nullptr &&
        WinHttpSendRequest(request, WINHTTP_NO_ADDITIONAL_HEADERS, 0,
                           WINHTTP_NO_REQUEST_DATA, 0, 0, 0) &&
        WinHttpReceiveResponse(request, nullptr)) {
        DWORD status = 0;
        DWORD statusSize = sizeof(status);
        if (WinHttpQueryHeaders(request,
                                WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
                                WINHTTP_HEADER_NAME_BY_INDEX, &status, &statusSize,
                                WINHTTP_NO_HEADER_INDEX) &&
            status >= 200 && status < 300) {
            bytes.clear();
            char buffer[16384];
            DWORD read = 0;
            ok = true;
            while (WinHttpReadData(request, buffer, sizeof(buffer), &read)) {
                if (read == 0) break;
                if (bytes.size() + read > kMaxCoverBytes) {
                    ok = false;
                    break;
                }
                bytes.append(buffer, read);
            }
            if (bytes.empty()) ok = false;
        }
    }
    if (request != nullptr) WinHttpCloseHandle(request);
    if (connection != nullptr) WinHttpCloseHandle(connection);
    WinHttpCloseHandle(session);
    return ok;
}

void removeGeneratedFiles() {
    if (!g_directoriesReady) return;
    const wchar_t* names[] = {L"title.txt", L"author.txt", L"custom.txt",
                              L"cover.jpg"};
    for (const wchar_t* name : names) {
        DeleteFileW(joinPath(g_outputDirectory, name).c_str());
    }
}

void writeOutputs(bool metadataChanged) {
    if (!g_fileOutput.load()) {
        removeGeneratedFiles();
        return;
    }
    if (!initializeDirectories()) return;
    std::string player, track, progress, lyric;
    {
        std::lock_guard<std::mutex> lock(g_stateMutex);
        player = g_player;
        track = g_track;
        progress = g_progress;
        lyric = g_lyric;
    }
    (void)player;
    (void)progress;
    (void)lyric;
    std::lock_guard<std::mutex> fileLock(g_fileMutex);
    std::string title, author, album, duration, durationHuman, cover;
    jsonStringField(track, "title", title);
    jsonStringField(track, "author", author);
    jsonStringField(track, "album", album);
    jsonStringField(track, "durationHuman", durationHuman);
    jsonStringField(track, "cover", cover);
    jsonStringField(track, "duration", duration);
    if (duration.empty()) duration = "0";
    std::string customTemplate;
    readOutputSettings(customTemplate);
    const std::string customText = formatTemplate(customTemplate, author, title, album,
                                                  duration, durationHuman);
    writeAtomic(joinPath(g_outputDirectory, L"title.txt"), title);
    writeAtomic(joinPath(g_outputDirectory, L"author.txt"), author);
    writeAtomic(joinPath(g_outputDirectory, L"custom.txt"), customText);
    if (!metadataChanged) return;
    const std::wstring coverPath = joinPath(g_outputDirectory, L"cover.jpg");
    std::string image;
    if (!cover.empty() && downloadCover(cover, image)) {
        writeAtomic(coverPath, image);
    } else {
        DeleteFileW(coverPath.c_str());
    }
}

bool sendAll(SOCKET socket, const char* data, size_t length) {
    size_t sent = 0;
    while (sent < length) {
        const int result = send(socket, data + sent,
                                static_cast<int>(length - sent), 0);
        if (result <= 0) return false;
        sent += static_cast<size_t>(result);
    }
    return true;
}

std::string jsonQuote(const std::string& value) {
    static const char* hex = "0123456789abcdef";
    std::string result;
    result.reserve(value.size() + 2);
    result.push_back('"');
    for (const unsigned char character : value) {
        switch (character) {
            case '"': result += "\\\""; break;
            case '\\': result += "\\\\"; break;
            case '\b': result += "\\b"; break;
            case '\f': result += "\\f"; break;
            case '\n': result += "\\n"; break;
            case '\r': result += "\\r"; break;
            case '\t': result += "\\t"; break;
            default:
                if (character < 0x20) {
                    result += "\\u00";
                    result.push_back(hex[character >> 4]);
                    result.push_back(hex[character & 0x0f]);
                } else {
                    result.push_back(static_cast<char>(character));
                }
                break;
        }
    }
    result.push_back('"');
    return result;
}

std::string headerValue(const std::string& headers, const char* name) {
    const std::string lowerHeaders = lower(headers);
    const std::string headerName = lower(name) + ":";
    size_t position;
    if (lowerHeaders.rfind(headerName, 0) == 0) {
        position = headerName.size();
    } else {
        position = lowerHeaders.find("\r\n" + headerName);
        if (position == std::string::npos) return std::string();
        position += 2 + headerName.size();
    }
    const size_t end = headers.find("\r\n", position);
    return trim(headers.substr(position, end == std::string::npos ? std::string::npos : end - position));
}

std::string base64Encode(const unsigned char* data, size_t length) {
    static const char* alphabet =
        "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    std::string result;
    result.reserve(((length + 2) / 3) * 4);
    for (size_t index = 0; index < length; index += 3) {
        const uint32_t a = data[index];
        const uint32_t b = index + 1 < length ? data[index + 1] : 0;
        const uint32_t c = index + 2 < length ? data[index + 2] : 0;
        const uint32_t triple = (a << 16) | (b << 8) | c;
        result.push_back(alphabet[(triple >> 18) & 63]);
        result.push_back(alphabet[(triple >> 12) & 63]);
        result.push_back(index + 1 < length ? alphabet[(triple >> 6) & 63] : '=');
        result.push_back(index + 2 < length ? alphabet[triple & 63] : '=');
    }
    return result;
}

bool websocketAcceptKey(const std::string& key, std::string& accept) {
    static const char* suffix = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
    const std::string material = key + suffix;
    BCRYPT_ALG_HANDLE algorithm = nullptr;
    BCRYPT_HASH_HANDLE hash = nullptr;
    bool ok = false;
    if (BCryptOpenAlgorithmProvider(&algorithm, BCRYPT_SHA1_ALGORITHM, nullptr, 0) >= 0) {
        DWORD objectLength = 0, hashLength = 0, copied = 0;
        if (BCryptGetProperty(algorithm, BCRYPT_OBJECT_LENGTH,
                              reinterpret_cast<PUCHAR>(&objectLength),
                              sizeof(objectLength), &copied, 0) >= 0 &&
            BCryptGetProperty(algorithm, BCRYPT_HASH_LENGTH,
                              reinterpret_cast<PUCHAR>(&hashLength),
                              sizeof(hashLength), &copied, 0) >= 0 &&
            hashLength == 20) {
            std::vector<unsigned char> object(objectLength);
            unsigned char digest[20];
            if (BCryptCreateHash(algorithm, &hash, object.data(), objectLength,
                                 nullptr, 0, 0) >= 0 &&
                BCryptHashData(hash,
                               reinterpret_cast<PUCHAR>(const_cast<char*>(material.data())),
                               static_cast<ULONG>(material.size()), 0) >= 0 &&
                BCryptFinishHash(hash, digest, sizeof(digest), 0) >= 0) {
                accept = base64Encode(digest, sizeof(digest));
                ok = true;
            }
            if (hash != nullptr) BCryptDestroyHash(hash);
        }
        BCryptCloseAlgorithmProvider(algorithm, 0);
    }
    return ok;
}

bool sendWebsocketFrame(SOCKET socket, unsigned char opcode, const std::string& payload) {
    std::string frame;
    frame.reserve(payload.size() + 10);
    frame.push_back(static_cast<char>(0x80 | opcode));
    if (payload.size() < 126) {
        frame.push_back(static_cast<char>(payload.size()));
    } else if (payload.size() <= 0xffff) {
        frame.push_back(static_cast<char>(126));
        frame.push_back(static_cast<char>((payload.size() >> 8) & 0xff));
        frame.push_back(static_cast<char>(payload.size() & 0xff));
    } else {
        frame.push_back(static_cast<char>(127));
        const uint64_t length = payload.size();
        for (int shift = 56; shift >= 0; shift -= 8)
            frame.push_back(static_cast<char>((length >> shift) & 0xff));
    }
    frame += payload;
    return sendAll(socket, frame.data(), frame.size());
}

std::string trackEvent(const std::string& track) {
    std::string title, author, cover, album, durationText;
    jsonStringField(track, "title", title);
    jsonStringField(track, "author", author);
    jsonStringField(track, "cover", cover);
    jsonStringField(track, "album", album);
    jsonStringField(track, "duration", durationText);
    long long seconds = 0;
    if (!jsonIntegerField(track, "duration", seconds)) {
        try { seconds = std::stoll(durationText); } catch (...) { seconds = 0; }
    }
    if (seconds < 0) seconds = 0;
    return "{\"event\":\"Track\",\"data\":{\"title\":" + jsonQuote(title) +
           ",\"author\":" + jsonQuote(author) + ",\"cover\":" + jsonQuote(cover) +
           ",\"duration\":" + std::to_string(seconds * 1000) +
           ",\"album\":" + jsonQuote(album) + "}}";
}

std::string lyricEvent(const std::string& lyric) {
    std::string lrc;
    jsonStringField(lyric, "lrc", lrc);
    bool hasLyric = !lrc.empty();
    jsonBooleanField(lyric, "hasLyric", hasLyric);
    return std::string("{\"event\":\"Lyric\",\"data\":{\"hasLyric\":") +
           (hasLyric ? "true" : "false") + ",\"lrc\":" + jsonQuote(lrc) + "}}";
}

bool pausedFromPlayer(const std::string& player) {
    bool paused = true;
    jsonBooleanField(player, "isPaused", paused);
    return paused;
}

std::string pauseEvent(const std::string& player) {
    return std::string("{\"event\":\"PlayerPauseState\",\"data\":{\"isPaused\":") +
           (pausedFromPlayer(player) ? "true" : "false") + "}}";
}

std::string progressEvent(const std::string& progress) {
    long long value = 0;
    jsonIntegerField(progress, "progress", value);
    if (value < 0) value = 0;
    return "{\"event\":\"PlayerProgress\",\"data\":{\"progress\":" +
           std::to_string(value) + "}}";
}

void broadcastWebsocket(const std::string& message) {
    std::lock_guard<std::mutex> lock(g_wsMutex);
    for (auto iterator = g_wsClients.begin(); iterator != g_wsClients.end();) {
        if (sendWebsocketFrame(*iterator, 0x1, message)) {
            ++iterator;
        } else {
            shutdown(*iterator, SD_BOTH);
            iterator = g_wsClients.erase(iterator);
        }
    }
}

void unsubscribeWebsocket(SOCKET socket) {
    std::lock_guard<std::mutex> lock(g_wsMutex);
    g_wsClients.erase(socket);
}

void closeAllWebsockets() {
    std::lock_guard<std::mutex> lock(g_wsMutex);
    for (const SOCKET socket : g_wsClients) shutdown(socket, SD_BOTH);
    g_wsClients.clear();
}

void publishWebsocketUpdates(const std::string& player, const std::string& track,
                             const std::string& progress, const std::string& lyric,
                             bool trackChanged, bool pauseChanged,
                             bool progressChanged, bool lyricChanged) {
    if (!g_webApi.load()) return;
    if (trackChanged) broadcastWebsocket(trackEvent(track));
    if (trackChanged || lyricChanged) broadcastWebsocket(lyricEvent(lyric));
    if (trackChanged || lyricChanged || pauseChanged)
        broadcastWebsocket(pauseEvent(player));
    if (trackChanged || lyricChanged || progressChanged)
        broadcastWebsocket(progressEvent(progress));
}

const char* reasonPhrase(int status) {
    switch (status) {
        case 200: return "OK";
        case 204: return "No Content";
        case 400: return "Bad Request";
        case 403: return "Forbidden";
        case 404: return "Not Found";
        case 405: return "Method Not Allowed";
        case 413: return "Payload Too Large";
        default: return "Error";
    }
}

void respond(SOCKET socket, int status, const char* contentType,
             const std::string& body) {
    std::string response = "HTTP/1.1 " + std::to_string(status) + " " +
        reasonPhrase(status) + "\r\n";
    response += "Content-Type: ";
    response += contentType;
    response += "\r\nContent-Length: " + std::to_string(body.size()) + "\r\n";
    response += "Access-Control-Allow-Origin: *\r\n";
    response += "Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n";
    response += "Access-Control-Allow-Headers: Content-Type, X-NiceNCM-Token\r\n";
    response += "Cache-Control: no-store\r\nConnection: close\r\n\r\n";
    response += body;
    sendAll(socket, response.data(), response.size());
}

struct HttpRequest {
    std::string method;
    std::string target;
    std::string path;
    std::string headers;
    std::string body;
};

bool readHttpRequest(SOCKET socket, HttpRequest& request, int& status) {
    status = 200;
    std::string data;
    char buffer[8192];
    size_t headerEnd = std::string::npos;
    while (headerEnd == std::string::npos) {
        if (data.size() >= kMaxHeaderBytes) {
            status = 413;
            return false;
        }
        const int received = recv(socket, buffer,
                                  static_cast<int>(std::min(sizeof(buffer),
                                                            kMaxHeaderBytes - data.size())),
                                  0);
        if (received <= 0) return false;
        data.append(buffer, static_cast<size_t>(received));
        headerEnd = data.find("\r\n\r\n");
    }
    const std::string headers = data.substr(0, headerEnd);
    const size_t lineEnd = headers.find("\r\n");
    const std::string firstLine = headers.substr(0, lineEnd);
    const size_t firstSpace = firstLine.find(' ');
    const size_t secondSpace = firstLine.find(' ', firstSpace + 1);
    if (firstSpace == std::string::npos || secondSpace == std::string::npos) {
        status = 400;
        return false;
    }
    request.method = firstLine.substr(0, firstSpace);
    request.target = firstLine.substr(firstSpace + 1, secondSpace - firstSpace - 1);
    request.headers = headers;
    const size_t query = request.target.find('?');
    request.path = request.target.substr(0, query);
    size_t contentLength = 0;
    const std::string lowerHeaders = lower(headers);
    const size_t lengthHeader = lowerHeaders.find("\r\ncontent-length:");
    if (lengthHeader != std::string::npos) {
        size_t cursor = lengthHeader + 17;
        const size_t end = lowerHeaders.find("\r\n", cursor);
        const std::string number = trim(lowerHeaders.substr(
            cursor, end == std::string::npos ? std::string::npos : end - cursor));
        try {
            contentLength = static_cast<size_t>(std::stoull(number));
        } catch (...) {
            status = 400;
            return false;
        }
    }
    if (contentLength > kMaxBodyBytes) {
        status = 413;
        return false;
    }
    request.body = data.substr(headerEnd + 4);
    while (request.body.size() < contentLength) {
        const int received = recv(socket, buffer,
                                  static_cast<int>(std::min(sizeof(buffer),
                                                            contentLength - request.body.size())),
                                  0);
        if (received <= 0) {
            status = 400;
            return false;
        }
        request.body.append(buffer, static_cast<size_t>(received));
    }
    if (request.body.size() > contentLength) request.body.resize(contentLength);
    return true;
}

std::string statusJson() {
    std::string directory;
    for (const unsigned char character : narrow(g_outputDirectory)) {
        if (character == '\\' || character == '"') {
            directory.push_back('\\');
            directory.push_back(static_cast<char>(character));
        } else if (character >= 0x20) {
            directory.push_back(static_cast<char>(character));
        }
    }
    return std::string("{\"ok\":true,\"version\":1,\"webApi\":") +
           (g_webApi.load() ? "true" : "false") + ",\"fileOutput\":" +
           (g_fileOutput.load() ? "true" : "false") + ",\"outputDirectory\":\"" +
           directory + "\"}";
}

std::string badRequest() { return R"({"ok":false,"error":"bad request"})"; }
std::string disabled() { return R"({"ok":false,"error":"web API is disabled"})"; }
std::string forbidden() { return R"({"ok":false,"error":"forbidden"})"; }

std::wstring generateToken() {
    unsigned char bytes[32]{};
    if (BCryptGenRandom(nullptr, bytes, static_cast<ULONG>(sizeof(bytes)),
                        BCRYPT_USE_SYSTEM_PREFERRED_RNG) < 0) {
        const uint64_t seed = static_cast<uint64_t>(GetTickCount64()) ^
            (static_cast<uint64_t>(GetCurrentProcessId()) << 32);
        for (size_t index = 0; index < sizeof(bytes); ++index)
            bytes[index] = static_cast<unsigned char>((seed >> ((index % 8) * 8)) ^ (index * 131));
    }
    static const wchar_t* digits = L"0123456789abcdef";
    std::wstring value = L"nicencm-";
    for (const unsigned char byte : bytes) {
        value.push_back(digits[byte >> 4]);
        value.push_back(digits[byte & 0x0f]);
    }
    return value;
}

void handleConfigure(SOCKET socket, const HttpRequest& request) {
    bool webApi = false, fileOutput = false;
    if (!jsonBooleanField(request.body, "webApi", webApi) ||
        !jsonBooleanField(request.body, "fileOutput", fileOutput)) {
        respond(socket, 400, "application/json; charset=utf-8", badRequest());
        return;
    }
    g_webApi.store(webApi);
    g_fileOutput.store(fileOutput);
    if (!webApi) closeAllWebsockets();
    if (!initializeDirectories()) {
        respond(socket, 200, "application/json; charset=utf-8",
                R"({"ok":true,"version":1,"fileOutputAvailable":false})");
        return;
    }
    if (fileOutput) writeOutputs(true);
    else removeGeneratedFiles();
    respond(socket, 200, "application/json; charset=utf-8", statusJson());
}

void handlePublish(SOCKET socket, const HttpRequest& request) {
    if (!g_webApi.load() && !g_fileOutput.load()) {
        respond(socket, 403, "application/json; charset=utf-8", disabled());
        return;
    }
    std::string combined, player, track, progress, lyric;
    if (!jsonStringField(request.body, "combined", combined) ||
        !jsonStringField(request.body, "player", player) ||
        !jsonStringField(request.body, "track", track)) {
        respond(socket, 400, "application/json; charset=utf-8", badRequest());
        return;
    }
    if (!jsonStringField(request.body, "progress", progress)) progress = kDefaultProgress;
    if (!jsonStringField(request.body, "lyric", lyric)) lyric = kDefaultLyric;
    bool trackChanged = false, pauseChanged = false, progressChanged = false,
         lyricChanged = false;
    {
        std::lock_guard<std::mutex> lock(g_stateMutex);
        trackChanged = g_track != track;
        pauseChanged = pausedFromPlayer(g_player) != pausedFromPlayer(player);
        progressChanged = g_progress != progress;
        lyricChanged = g_lyric != lyric;
        g_combined = combined;
        g_player = player;
        g_track = track;
        g_progress = progress;
        g_lyric = lyric;
        g_hasSong = g_track.find("\"id\":\"\"") == std::string::npos &&
                    g_track.size() > 2;
    }
    publishWebsocketUpdates(player, track, progress, lyric,
                            trackChanged, pauseChanged, progressChanged,
                            lyricChanged);
    if (g_fileOutput.load()) writeOutputs(trackChanged);
    respond(socket, 200, "application/json; charset=utf-8", R"({"ok":true})");
}

bool websocketUpgrade(SOCKET socket, const HttpRequest& request) {
    const std::string key = headerValue(request.headers, "sec-websocket-key");
    std::string accept;
    if (key.empty() || key.size() > 128 || !websocketAcceptKey(key, accept)) return false;
    const std::string response =
        "HTTP/1.1 101 Switching Protocols\r\n"
        "Upgrade: websocket\r\n"
        "Connection: Upgrade\r\n"
        "Sec-WebSocket-Accept: " + accept + "\r\n\r\n";
    if (!sendAll(socket, response.data(), response.size())) return true;
    std::string player, track, progress, lyric;
    {
        std::lock_guard<std::mutex> lock(g_stateMutex);
        player = g_player;
        track = g_track;
        progress = g_progress;
        lyric = g_lyric;
    }
    const std::string initial[] = {
        trackEvent(track), lyricEvent(lyric), pauseEvent(player), progressEvent(progress)
    };
    std::lock_guard<std::mutex> lock(g_wsMutex);
    g_wsClients.insert(socket);
    for (const std::string& message : initial) {
        if (!sendWebsocketFrame(socket, 0x1, message)) {
            g_wsClients.erase(socket);
            shutdown(socket, SD_BOTH);
            break;
        }
    }
    return true;
}

void websocketSession(SOCKET socket) {
    char buffer[4096];
    while (g_running.load() && g_webApi.load()) {
        const int received = recv(socket, buffer, sizeof(buffer), 0);
        if (received > 0) {
            const unsigned char opcode = static_cast<unsigned char>(buffer[0]) & 0x0f;
            if (opcode == 0x8) {
                sendWebsocketFrame(socket, 0x8, "");
                break;
            }
            if (opcode == 0x9) {
                // Echo a small ping payload as pong. Browser clients do not
                // normally send pings, so a best-effort response is sufficient.
                std::string payload;
                if (received > 2) payload.assign(buffer + 2, buffer + received);
                sendWebsocketFrame(socket, 0xA, payload);
            }
        } else if (received == 0) {
            break;
        } else {
            const int code = WSAGetLastError();
            if (code == WSAETIMEDOUT || code == WSAEWOULDBLOCK) continue;
            break;
        }
    }
    unsubscribeWebsocket(socket);
    shutdown(socket, SD_BOTH);
    closesocket(socket);
}

void handleSmtc(SOCKET socket, const HttpRequest& request) {
    constexpr auto type = "application/json; charset=utf-8";
    smtc::State state;
    const auto& body = request.body;
    if (body.size() > 16384 || !jsonIntegerField(body, "owner", state.owner)) {
        respond(socket, 400, type, badRequest());
        return;
    }
    if (request.path == "/nicencm/smtc/poll") {
        respond(socket, 200, type, smtc::poll(state.owner));
        return;
    }
    std::string title, artist, album, cover;
    if (!jsonIntegerField(body, "sequence", state.sequence) ||
        !jsonIntegerField(body, "track", state.track) ||
        !jsonIntegerField(body, "positionMs", state.positionMs) ||
        !jsonIntegerField(body, "durationMs", state.durationMs) ||
        !jsonIntegerField(body, "rateMilli", state.rateMilli) ||
        !jsonBooleanField(body, "playing", state.playing) ||
        !jsonStringField(body, "title", title) || !jsonStringField(body, "artist", artist) ||
        !jsonStringField(body, "album", album) || !jsonStringField(body, "cover", cover)) {
        respond(socket, 400, type, badRequest());
        return;
    }
    state.title = widen(title);
    state.artist = widen(artist);
    state.album = widen(album);
    state.cover = widen(cover);
    try {
        respond(socket, 200, type, smtc::update(std::move(state)) ? R"({"ok":true})" : R"({"ok":false})");
    } catch (...) { respond(socket, 500, type, badRequest()); }
}

// Only adjust this process's foreground window after CEF has made it fullscreen.
// Never accept a window handle, display index or coordinates from the renderer.
bool fullscreenFrame(bool enter) {
    struct SavedFrame {
        HWND window{};
        DWORD corners{}, border{};
        bool hasCorners{}, hasBorder{};
        RECT original{}, adjusted{};
    };
    static SavedFrame saved;
    static std::mutex frameMutex;
    std::lock_guard<std::mutex> lock(frameMutex);
    const HWND window = enter ? GetForegroundWindow() : saved.window;
    DWORD pid = 0;
    if (!window || !GetWindowThreadProcessId(window, &pid) || pid != GetCurrentProcessId()) {
        if (!enter) saved = {};
        return false;
    }
    const auto move = [window](const RECT& area) {
        return SetWindowPos(window, nullptr, area.left, area.top, area.right - area.left,
                            area.bottom - area.top, SWP_NOACTIVATE | SWP_NOZORDER | SWP_NOOWNERZORDER);
    };
    RECT bounds{};
    if (!GetWindowRect(window, &bounds)) return false;
    if (!enter) {
        if (saved.hasCorners) DwmSetWindowAttribute(window, DWMWA_WINDOW_CORNER_PREFERENCE, &saved.corners, sizeof(DWORD));
        if (saved.hasBorder) DwmSetWindowAttribute(window, DWMWA_BORDER_COLOR, &saved.border, sizeof(DWORD));
        // CEF normally restores the previous bounds itself.
        if (EqualRect(&bounds, &saved.adjusted)) move(saved.original);
        saved = {};
        return true;
    }
    MONITORINFO info{};
    info.cbSize = sizeof(info);
    if (!GetMonitorInfoW(MonitorFromWindow(window, MONITOR_DEFAULTTONULL), &info)) return false;
    const auto& screen = info.rcMonitor;
    if (abs(bounds.left-screen.left)>16 || abs(bounds.top-screen.top)>16 ||
        abs(bounds.right-screen.right)>16 || abs(bounds.bottom-screen.bottom)>16) return false;
    // Recheck after CEF's resize even if the earlier corner request arrived too soon.
    window_frame::refreshFullscreen(window);
    if (saved.window == window) return true;
    saved = {};
    saved.window = window;
    saved.original = bounds;
    const DWORD square = DWMWCP_DONOTROUND, none = DWMWA_COLOR_NONE;
    saved.hasCorners = SUCCEEDED(DwmGetWindowAttribute(window, DWMWA_WINDOW_CORNER_PREFERENCE, &saved.corners, sizeof(DWORD)));
    saved.hasBorder = SUCCEEDED(DwmGetWindowAttribute(window, DWMWA_BORDER_COLOR, &saved.border, sizeof(DWORD)));
    if (saved.hasCorners) DwmSetWindowAttribute(window, DWMWA_WINDOW_CORNER_PREFERENCE, &square, sizeof(square));
    if (saved.hasBorder) DwmSetWindowAttribute(window, DWMWA_BORDER_COLOR, &none, sizeof(none));
    RECT client{};
    if (GetClientRect(window, &client)) {
        POINT origin{};
        if (!ClientToScreen(window, &origin)) return true;
        OffsetRect(&client, origin.x, origin.y);
        RECT target = bounds;
        target.left -= std::clamp(client.left - screen.left, 0L, 16L);
        target.top -= std::clamp(client.top - screen.top, 0L, 16L);
        target.right += std::clamp(screen.right - client.right, 0L, 16L);
        target.bottom += std::clamp(screen.bottom - client.bottom, 0L, 16L);
        if (!EqualRect(&target, &bounds) && move(target)) saved.adjusted = target;
    }
    return true;
}

void handleClient(SOCKET socket) {
    try {
    DWORD timeout = 5000;
    setsockopt(socket, SOL_SOCKET, SO_RCVTIMEO,
               reinterpret_cast<const char*>(&timeout), sizeof(timeout));
    setsockopt(socket, SOL_SOCKET, SO_SNDTIMEO,
               reinterpret_cast<const char*>(&timeout), sizeof(timeout));
    HttpRequest request;
    int status = 200;
    if (readHttpRequest(socket, request, status)) {
        const bool internalAuthorized =
            headerValue(request.headers, "x-nicencm-token") == narrow(token());
        if (request.method == "OPTIONS") {
            respond(socket, 204, "text/plain; charset=utf-8", "");
        } else if (request.path == "/nicencm/status" && request.method == "GET") {
            respond(socket, 200, "application/json; charset=utf-8", statusJson());
        } else if ((request.target == "/nicencm/open-release" || request.target == "/nicencm/download-installer") && request.method == "POST") {
            const char* type = "application/json; charset=utf-8";
            if (!internalAuthorized) respond(socket, 403, type, forbidden());
            else respond(socket, 200, type, update_check::openRelease(request.body, request.target == "/nicencm/download-installer"));
        } else if ((request.target == "/nicencm/check-update" ||
                    request.target == "/nicencm/check-update/manual" ||
                    request.target == "/nicencm/update-notes") && request.method == "GET") {
            const char* type = "application/json; charset=utf-8";
            if (!internalAuthorized) respond(socket, 403, type, forbidden());
            else respond(socket, 200, type, request.target == "/nicencm/update-notes" ?
                         update_check::releaseNotesJson() :
                         update_check::latestReleaseJson(request.target == "/nicencm/check-update/manual"));
        } else if (request.target == "/nicencm/window-corners" && request.method == "POST") {
            const char* type = "application/json; charset=utf-8";
            if (!internalAuthorized) respond(socket, 403, type, forbidden());
            else respond(socket, 200, type, window_frame::setCorners(request.body) ? R"({"ok":true})" : R"({"ok":false})");
        } else if (request.path == "/nicencm/fullscreen-frame" && request.method == "POST") {
            const char* type = "application/json; charset=utf-8";
            if (!internalAuthorized) respond(socket, 403, type, forbidden());
            else if (request.body != "enter" && request.body != "exit") respond(socket, 400, type, "{}");
            else respond(socket, 200, type, fullscreenFrame(request.body == "enter") ? R"({"ok":true})" : R"({"ok":false})");
        } else if ((request.path == "/nicencm/smtc" || request.path == "/nicencm/smtc/poll") &&
                   request.method == "POST") {
            if (!internalAuthorized) respond(socket, 403, "application/json; charset=utf-8", forbidden());
            else handleSmtc(socket, request);
        } else if (request.path == "/nicencm/configure" && request.method == "POST") {
            if (!internalAuthorized) respond(socket, 403, "application/json; charset=utf-8", forbidden());
            else handleConfigure(socket, request);
        } else if (request.path == "/nicencm/publish" && request.method == "POST") {
            if (!internalAuthorized) respond(socket, 403, "application/json; charset=utf-8", forbidden());
            else handlePublish(socket, request);
        } else if (request.path == "/nicencm/log" && request.method == "POST") {
            if (!internalAuthorized) {
                respond(socket, 403, "application/json; charset=utf-8", forbidden());
            } else {
              if (!request.body.empty()) {
                std::string message = request.body.substr(0, 4000);
                for (char& character : message) {
                    if (character == '\r' || character == '\n') character = ' ';
                }
                log::line(L"[NiceNCM JS] %hs", message.c_str());
              }
              respond(socket, 200, "application/json; charset=utf-8", R"({"ok":true})");
            }
        } else if (request.path == "/api/ws/lyric" && request.method == "GET") {
            if (!g_webApi.load()) {
                respond(socket, 403, "application/json; charset=utf-8", disabled());
            } else if (lower(headerValue(request.headers, "upgrade")) != "websocket" ||
                       !websocketUpgrade(socket, request)) {
                respond(socket, 400, "application/json; charset=utf-8", badRequest());
            } else {
                websocketSession(socket);
                return;
            }
        } else if (request.path.rfind("/api/", 0) == 0 && request.method == "GET") {
            if (!g_webApi.load()) {
                respond(socket, 403, "application/json; charset=utf-8", disabled());
            } else if (request.path == "/api/query") {
                std::string combined;
                {
                    std::lock_guard<std::mutex> lock(g_stateMutex);
                    combined = g_combined.empty() ?
                        std::string("{\"player\":") + kDefaultPlayer + ",\"track\":" +
                            kDefaultTrack + "}" : g_combined;
                }
                respond(socket, 200, "application/json; charset=utf-8", combined);
            } else if (request.path == "/api/query/player" ||
                       request.path == "/api/query/track" ||
                       request.path == "/api/query/progress" ||
                       request.path == "/api/lyric") {
                std::string body;
                {
                    std::lock_guard<std::mutex> lock(g_stateMutex);
                    if (request.path == "/api/query/player") body = g_player;
                    else if (request.path == "/api/query/track") body = g_track;
                    else if (request.path == "/api/query/progress") body = g_progress;
                    else body = g_lyric;
                }
                respond(socket, 200, "application/json; charset=utf-8", body);
            } else if (request.path == "/api/query/hasSong" ||
                       request.path == "/api/query/isConnected") {
                bool hasSong = false;
                {
                    std::lock_guard<std::mutex> lock(g_stateMutex);
                    hasSong = request.path == "/api/query/isConnected" || g_hasSong;
                }
                respond(socket, 200, "application/json; charset=utf-8",
                        hasSong ? "true" : "false");
            } else {
                respond(socket, 404, "application/json; charset=utf-8",
                        R"({"error":"not found"})");
            }
        } else {
            respond(socket, 404, "application/json; charset=utf-8",
                    R"({"error":"not found"})");
        }
    } else if (status != 200) {
        respond(socket, status, "application/json; charset=utf-8", badRequest());
    }
    } catch (...) {
    }
    shutdown(socket, SD_BOTH);
    closesocket(socket);
}

}  // namespace

std::wstring token() {
    std::lock_guard<std::mutex> lock(g_tokenMutex);
    if (g_token.empty()) g_token = generateToken();
    return g_token;
}

void start(HMODULE module) {
    if (g_running.exchange(true)) return;
    g_module = module;
    initializeDirectories();
    WSADATA data{};
    if (WSAStartup(MAKEWORD(2, 2), &data) != 0) {
        log::line(L"[NiceNCM] NowPlaying: WSAStartup failed");
        g_running.store(false);
        return;
    }
    SOCKET socket = ::socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (socket == INVALID_SOCKET) {
        log::line(L"[NiceNCM] NowPlaying: socket() failed");
        WSACleanup();
        g_running.store(false);
        return;
    }
    BOOL exclusive = TRUE;
    setsockopt(socket, SOL_SOCKET, SO_EXCLUSIVEADDRUSE,
               reinterpret_cast<const char*>(&exclusive), sizeof(exclusive));
    sockaddr_in address{};
    address.sin_family = AF_INET;
    address.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    address.sin_port = htons(kPort);
    if (bind(socket, reinterpret_cast<const sockaddr*>(&address),
             sizeof(address)) == SOCKET_ERROR ||
        listen(socket, SOMAXCONN) == SOCKET_ERROR) {
        log::line(L"[NiceNCM] NowPlaying: 127.0.0.1:%u is unavailable (error %d)",
                  static_cast<unsigned>(kPort), WSAGetLastError());
        closesocket(socket);
        WSACleanup();
        g_running.store(false);
        return;
    }
    g_listenSocket = socket;
    log::line(L"[NiceNCM] NowPlaying: listening on 127.0.0.1:%u",
              static_cast<unsigned>(kPort));
    std::thread([] {
        while (g_running.load()) {
            sockaddr_in clientAddress{};
            int clientLength = sizeof(clientAddress);
            SOCKET client = accept(g_listenSocket,
                                   reinterpret_cast<sockaddr*>(&clientAddress),
                                   &clientLength);
            if (client == INVALID_SOCKET) {
                if (!g_running.load()) break;
                Sleep(20);
                continue;
            }
            try {
                std::thread(handleClient, client).detach();
            } catch (...) {
                closesocket(client);
            }
        }
    }).detach();
}

void stop() {
    if (!g_running.exchange(false)) return;
    if (g_listenSocket != INVALID_SOCKET) {
        closesocket(g_listenSocket);
        g_listenSocket = INVALID_SOCKET;
    }
}

}  // namespace nicencm::now_playing
