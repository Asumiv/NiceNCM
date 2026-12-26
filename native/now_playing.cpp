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
#include <array>
#include <condition_variable>
#include <map>
#include <memory>
#include <string>
#include <thread>
#include <vector>

#include "log.h"
#include "now_playing.h"
#include "desktop_lyrics.h"
#include "smtc.h"
#include "update_check.h"
#include "window_frame.h"
#include "plugins.h"
#include "chinese_text.h"
#include "lyric_card.h"
#include "json_fields.h"

namespace nicencm::now_playing {
namespace {

constexpr unsigned short kDefaultWebApiPort = 9863;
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
SOCKET g_bridgeSocket = INVALID_SOCKET;
std::atomic<unsigned short> g_bridgePort{0};
std::mutex g_apiMutex;
SOCKET g_apiSocket = INVALID_SOCKET;
unsigned short g_webApiPort = kDefaultWebApiPort;
bool g_webApiListening = false;
std::string g_webApiError;
std::atomic<uint64_t> g_apiGeneration{0};
std::mutex g_wsMutex;
struct Subscriber;
std::map<SOCKET, Subscriber*> g_wsClients;
std::mutex g_tokenMutex;
std::wstring g_token;
HMODULE g_module = nullptr;
std::mutex g_dirMutex;
std::wstring g_installRoot;
std::wstring g_outputDirectory;
std::wstring g_settingsDirectory;
bool g_directoriesReady = false;
// Protected by g_fileMutex, including the single pending cover URL.
std::string g_requestedCover, g_writtenCover;
bool g_coverBusy = false;
ULONGLONG g_nextFileCheck = 0;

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

using namespace nicencm::fields;

bool jsonBooleanField(const std::string& json, const char* key, bool& output) {
    const std::string needle = std::string("\"") + key + "\"";
    size_t searchFrom = 0;
    while (true) {
        const size_t position = json.find(needle, searchFrom);
        if (position == std::string::npos) return false;
        searchFrom = position + needle.size();
        if (position > 0 && json[position - 1] == '\\') continue;
        size_t cursor = searchFrom;
        while (cursor < json.size() &&
               std::isspace(static_cast<unsigned char>(json[cursor]))) {
            ++cursor;
        }
        if (cursor >= json.size() || json[cursor] != ':') continue;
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
    std::lock_guard<std::mutex> lock(g_dirMutex);
    if (g_directoriesReady) return true;
    if (g_module == nullptr) return false;
    std::wstring moduleBuffer(32768, L'\0');
    const DWORD length = GetModuleFileNameW(g_module, moduleBuffer.data(),
                                            static_cast<DWORD>(moduleBuffer.size()));
    if (length == 0 || length >= moduleBuffer.size()) return false;
    const std::wstring install = parentDirectory(moduleBuffer.substr(0, length));
    if (install.empty()) return false;
    std::wstring root = joinPath(install, L"NiceNCM");
    std::wstring outputs = joinPath(root, L"Outputs");
    if (!ensureDirectory(outputs)) {
        const DWORD localNeeded = GetEnvironmentVariableW(L"LOCALAPPDATA", nullptr, 0);
        if (localNeeded == 0 || localNeeded > 32768) return false;
        std::wstring local(localNeeded, L'\0');
        const DWORD localLength = GetEnvironmentVariableW(L"LOCALAPPDATA", local.data(),
                                                          localNeeded);
        if (localLength == 0 || localLength >= localNeeded) return false;
        root = local.substr(0, localLength) + L"\\NetEase\\CloudMusic\\NiceNCM";
        outputs = joinPath(root, L"Outputs");
        if (!ensureDirectory(outputs)) return false;
    }
    g_installRoot = root;
    g_outputDirectory = outputs;
    g_settingsDirectory = joinPath(root, L"Settings");
    g_directoriesReady = true;
    return true;
}

bool getDirectories(std::wstring& outputDir, std::wstring& settingsDir) {
    std::lock_guard<std::mutex> lock(g_dirMutex);
    if (!g_directoriesReady) return false;
    outputDir = g_outputDirectory;
    settingsDir = g_settingsDirectory;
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
    std::wstring outputDir, settingsDir;
    if (!getDirectories(outputDir, settingsDir)) return false;
    ensureDirectory(settingsDir);
    const std::wstring path = joinPath(settingsDir, L"settings-output.json");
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

bool allowedCoverHost(const std::wstring& host) {
    std::wstring low = host;
    for (wchar_t& ch : low) {
        if (ch >= L'A' && ch <= L'Z') ch = static_cast<wchar_t>(ch - L'A' + L'a');
    }
    const auto endsWith = [&](const wchar_t* suffix) {
        const size_t len = wcslen(suffix);
        return low.size() > len && low.compare(low.size() - len, len, suffix) == 0;
    };
    return endsWith(L".music.126.net") || endsWith(L".126.net") || endsWith(L".127.net");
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
    if (!allowedCoverHost(std::wstring(host, components.dwHostNameLength))) return false;
    std::wstring targetPath(path, components.dwUrlPathLength);
    if (targetPath.empty()) targetPath = L"/";

    HINTERNET session = WinHttpOpen(L"NiceNCM/17",
                                   WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
                                   WINHTTP_NO_PROXY_NAME,
                                   WINHTTP_NO_PROXY_BYPASS, 0);
    if (session == nullptr) return false;
    WinHttpSetTimeouts(session, 3000, 3000, 3000, 5000);
    DWORD redirectPolicy = WINHTTP_OPTION_REDIRECT_POLICY_DISALLOW_HTTPS_TO_HTTP;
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

void queueCover(const std::wstring& path, const std::string& url, bool retry,
                decltype(&downloadCover) fetch = downloadCover) {
    const bool changed = url != g_requestedCover;
    g_requestedCover = url;
    if (url.empty()) {
        if (changed || retry) DeleteFileW(path.c_str());
        g_writtenCover.clear();
        return;
    }
    if (g_coverBusy || (!changed && !retry && g_writtenCover.empty())) return;
    if (url == g_writtenCover && GetFileAttributesW(path.c_str()) != INVALID_FILE_ATTRIBUTES) return;
    g_coverBusy = true;
    try {
        std::thread([path, fetch] {
            std::unique_lock lock(g_fileMutex);
            while (g_fileOutput.load() && !g_requestedCover.empty()) {
                if (g_requestedCover == g_writtenCover &&
                    GetFileAttributesW(path.c_str()) != INVALID_FILE_ATTRIBUTES) break;
                const auto target = g_requestedCover;
                lock.unlock();
                std::string image;
                bool ok = false;
                try { ok = fetch(target, image); } catch (...) {}
                lock.lock();
                if (!g_fileOutput.load() || target != g_requestedCover) continue;
                if (ok && writeAtomic(path, image)) g_writtenCover = target;
                else {
                    DeleteFileW(path.c_str());
                    g_writtenCover.clear();
                }
                break;
            }
            g_coverBusy = false;
        }).detach();
    } catch (...) {
        g_coverBusy = false;
    }
}

void removeGeneratedFiles() {
    std::wstring outputDir, settingsDir;
    if (!getDirectories(outputDir, settingsDir)) return;
    std::lock_guard<std::mutex> fileLock(g_fileMutex);
    if (g_fileOutput.load()) return;
    g_requestedCover.clear();
    g_writtenCover.clear();
    g_nextFileCheck = 0;
    const wchar_t* names[] = {L"title.txt", L"author.txt", L"custom.txt",
                              L"cover.jpg"};
    for (const wchar_t* name : names) {
        DeleteFileW(joinPath(outputDir, name).c_str());
    }
}

void writeOutputs(bool metadataChanged) {
    if (!g_fileOutput.load()) {
        removeGeneratedFiles();
        return;
    }
    if (!initializeDirectories()) return;
    std::wstring outputDir, settingsDir;
    if (!getDirectories(outputDir, settingsDir)) return;
    std::lock_guard fileLock(g_fileMutex);
    if (!g_fileOutput.load()) return;
    const auto now = GetTickCount64();
    if (!metadataChanged && now < g_nextFileCheck) return;
    g_nextFileCheck = now + 1000;
    std::string track;
    {
        std::lock_guard<std::mutex> lock(g_stateMutex);
        track = g_track;
    }
    std::string title, author, album, duration, durationHuman, cover;
    jsonStringField(track, "title", title);
    jsonStringField(track, "author", author);
    jsonStringField(track, "album", album);
    jsonStringField(track, "durationHuman", durationHuman);
    jsonStringField(track, "cover", cover);
    long long durationSeconds = 0;
    if (jsonIntegerField(track, "duration", durationSeconds) && durationSeconds >= 0) {
        duration = std::to_string(durationSeconds);
    } else {
        jsonStringField(track, "duration", duration);
        if (duration.empty()) duration = "0";
    }
    struct Stamp {
        DWORD high{}, low{}, size{};
        bool operator==(const Stamp&) const = default;
    };
    auto stamp = [](const std::wstring& path) -> Stamp {
        WIN32_FILE_ATTRIBUTE_DATA data{};
        if (!GetFileAttributesExW(path.c_str(), GetFileExInfoStandard, &data)) return {};
        return {data.ftLastWriteTime.dwHighDateTime, data.ftLastWriteTime.dwLowDateTime,
                data.nFileSizeLow};
    };
    static std::string customTemplate;
    static Stamp settingsStamp;
    const auto current = stamp(joinPath(settingsDir, L"settings-output.json"));
    if (customTemplate.empty() || current == Stamp{} || current != settingsStamp) {
        readOutputSettings(customTemplate);
        settingsStamp = current;
    }
    const std::string customText = formatTemplate(customTemplate, author, title, album,
                                                  duration, durationHuman);
    struct CachedText { Stamp modified; std::string content; };
    static std::array<CachedText, 3> cache;
    auto update = [&](size_t index, const wchar_t* name, const std::string& text) {
        auto& entry = cache[index];
        const auto path = joinPath(outputDir, name);
        if (entry.content == text && entry.modified != Stamp{} && entry.modified == stamp(path)) return;
        if (writeAtomic(path, text)) entry = {stamp(path), text};
    };
    update(0, L"title.txt", title);
    update(1, L"author.txt", author);
    update(2, L"custom.txt", customText);
    queueCover(joinPath(outputDir, L"cover.jpg"), cover, metadataChanged);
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

// One replaceable slot per event. Only the subscriber's writer touches
// blocking sends, and its lifetime ends before the socket is closed.
using Events = std::array<std::string, 4>;
struct Subscriber {
    SOCKET socket;
    std::mutex mutex, sendMutex;
    std::condition_variable_any ready;
    Events pending;
    bool dirty = false;

    explicit Subscriber(SOCKET client) : socket(client) {}
    void enqueue(const Events& events) {
        std::lock_guard lock(mutex);
        for (size_t i = 0; i < events.size(); ++i)
            if (!events[i].empty()) pending[i] = events[i];
        dirty = true;
        ready.notify_one();
    }
    void run(std::stop_token stop) {
        try {
            while (!stop.stop_requested()) {
                Events batch;
                {
                    std::unique_lock lock(mutex);
                    if (!ready.wait(lock, stop, [&] { return dirty; })) return;
                    batch.swap(pending);
                    dirty = false;
                }
                for (const auto& message : batch) {
                    if (message.empty()) continue;
                    std::lock_guard lock(sendMutex);
                    if (stop.stop_requested()) return;
                    if (!sendWebsocketFrame(socket, 0x1, message)) {
                        shutdown(socket, SD_BOTH);
                        return;
                    }
                }
            }
        } catch (...) { shutdown(socket, SD_BOTH); }
    }
};

void closeAllWebsockets() {
    std::lock_guard<std::mutex> lock(g_wsMutex);
    for (const auto& client : g_wsClients) shutdown(client.first, SD_BOTH);
    g_wsClients.clear();
}

void publishWebsocketUpdates(const std::string& player, const std::string& track,
                             const std::string& progress, const std::string& lyric,
                             bool trackChanged, bool pauseChanged,
                             bool progressChanged, bool lyricChanged) {
    if (!g_webApi.load()) return;
    if (!trackChanged && !lyricChanged && !pauseChanged && !progressChanged) return;
    {
        std::lock_guard lock(g_wsMutex);
        if (g_wsClients.empty()) return;
    }
    Events events;
    if (trackChanged) events[0] = trackEvent(track);
    if (trackChanged || lyricChanged) events[1] = lyricEvent(lyric);
    if (trackChanged || lyricChanged || pauseChanged) events[2] = pauseEvent(player);
    if (trackChanged || lyricChanged || progressChanged) events[3] = progressEvent(progress);
    std::lock_guard lock(g_wsMutex);
    for (auto& client : g_wsClients) client.second->enqueue(events);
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
        case 503: return "Service Unavailable";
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

bool cardRoute(const HttpRequest& request) {
    return request.method == "POST" &&
        (request.target == "/nicencm/lyric-card/copy" || request.target == "/nicencm/lyric-card/save");
}

bool readHttpRequest(SOCKET socket, HttpRequest& request, int& status, bool internalBridge) {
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
    size_t bodyLimit = kMaxBodyBytes;
    if (internalBridge && (request.target == "/nicencm/plugins" || cardRoute(request)) &&
        !token().empty() && headerValue(request.headers, "x-nicencm-token") == narrow(token())) {
        bodyLimit = cardRoute(request) ? lyric_card::maxBytes : 12 * 1024 * 1024;
    }
    if (contentLength > bodyLimit) {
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

std::string statusJson(bool includeDirectory = true) {
    std::string directory;
    std::wstring outputDir, settingsDir;
    if (includeDirectory && getDirectories(outputDir, settingsDir)) {
        for (const unsigned char character : narrow(outputDir)) {
            if (character == '\\' || character == '"') {
                directory.push_back('\\');
                directory.push_back(static_cast<char>(character));
            } else if (character >= 0x20) {
                directory.push_back(static_cast<char>(character));
            }
        }
    }
    bool apiActive = false;
    unsigned short apiPort = kDefaultWebApiPort;
    std::string apiError;
    {
        std::lock_guard<std::mutex> lock(g_apiMutex);
        apiActive = g_webApiListening;
        apiPort = g_webApiPort;
        apiError = g_webApiError;
    }
    std::string body = std::string("{\"ok\":true,\"version\":1,\"webApi\":") +
        (g_webApi.load() ? "true" : "false") +
        ",\"webApiActive\":" + (apiActive ? "true" : "false") +
        ",\"webApiPort\":" + std::to_string(apiPort) +
        ",\"webApiError\":" + jsonQuote(apiError) +
        ",\"fileOutput\":" + (g_fileOutput.load() ? "true" : "false");
    if (includeDirectory) {
        body += ",\"bridgePort\":" + std::to_string(g_bridgePort.load());
        body += ",\"outputDirectory\":\"" + directory + "\"";
    }
    body += "}";
    return body;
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

// Bound accepted requests separately so external clients cannot exhaust
// the bridge. Reserve room for short requests within each budget.
std::atomic<unsigned> g_bridgeClients{}, g_apiClients{}, g_polls{}, g_streams{};
struct Slot {
    std::atomic<unsigned>& count;
    const bool acquired;
    Slot(std::atomic<unsigned>& counter, unsigned limit)
        : count(counter), acquired(count.fetch_add(1) < limit) {
        if (!acquired) --count;
    }
    ~Slot() { if (acquired) --count; }
    Slot(const Slot&) = delete;
};

void handleClient(SOCKET socket, bool internalBridge, uint64_t generation);
void acceptClient(SOCKET client, bool bridge, uint64_t generation) {
    try {
        auto slot = std::make_shared<Slot>(bridge ? g_bridgeClients : g_apiClients, 32);
        if (slot->acquired) {
            std::thread([client, bridge, generation, slot] {
                handleClient(client, bridge, generation);
            }).detach();
            return;
        }
    } catch (...) {}
    closesocket(client);
}

void configureWebApiListener(bool enabled, unsigned short port) {
    std::lock_guard<std::mutex> lock(g_apiMutex);
    if (!enabled) {
        ++g_apiGeneration;
        closeAllWebsockets();
        if (g_apiSocket != INVALID_SOCKET) {
            closesocket(g_apiSocket);
            g_apiSocket = INVALID_SOCKET;
        }
        g_webApiListening = false;
        g_webApiPort = port;
        g_webApiError.clear();
        return;
    }
    if (g_webApiListening && g_webApiPort == port && g_apiSocket != INVALID_SOCKET) {
        g_webApiError.clear();
        return;
    }
    ++g_apiGeneration;
    closeAllWebsockets();
    if (g_apiSocket != INVALID_SOCKET) {
        closesocket(g_apiSocket);
        g_apiSocket = INVALID_SOCKET;
    }
    g_webApiListening = false;
    g_webApiPort = port;
    g_webApiError.clear();

    if (!g_running.load()) {
        g_webApiError = "NowPlaying service is not running";
        return;
    }
    SOCKET sock = ::socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (sock == INVALID_SOCKET) {
        g_webApiError = "Failed to create socket";
        log::line(L"[NiceNCM] NowPlaying Web API: socket() failed");
        return;
    }
    BOOL exclusive = TRUE;
    setsockopt(sock, SOL_SOCKET, SO_EXCLUSIVEADDRUSE,
               reinterpret_cast<const char*>(&exclusive), sizeof(exclusive));
    sockaddr_in address{};
    address.sin_family = AF_INET;
    address.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    address.sin_port = htons(port);
    if (bind(sock, reinterpret_cast<const sockaddr*>(&address),
             sizeof(address)) == SOCKET_ERROR ||
        listen(sock, SOMAXCONN) == SOCKET_ERROR) {
        const int err = WSAGetLastError();
        log::line(L"[NiceNCM] NowPlaying Web API: 127.0.0.1:%u is unavailable (error %d)",
                  static_cast<unsigned>(port), err);
        closesocket(sock);
        g_webApiError = "端口 " + std::to_string(port) + " 已被其他程序占用";
        return;
    }
    g_apiSocket = sock;
    g_webApiListening = true;
    const uint64_t generation = g_apiGeneration.load();
    log::line(L"[NiceNCM] NowPlaying Web API: listening on 127.0.0.1:%u",
              static_cast<unsigned>(port));
    std::thread([sock, generation] {
        while (g_running.load() && g_apiGeneration.load() == generation) {
            sockaddr_in clientAddress{};
            int clientLength = sizeof(clientAddress);
            SOCKET client = accept(sock,
                                   reinterpret_cast<sockaddr*>(&clientAddress),
                                   &clientLength);
            if (client == INVALID_SOCKET) {
                if (!g_running.load() || g_apiGeneration.load() != generation) break;
                Sleep(20);
                continue;
            }
            acceptClient(client, false, generation);
        }
    }).detach();
}

void handleConfigure(SOCKET socket, const HttpRequest& request) {
    bool webApi = false, fileOutput = false;
    if (!jsonBooleanField(request.body, "webApi", webApi) ||
        !jsonBooleanField(request.body, "fileOutput", fileOutput)) {
        respond(socket, 400, "application/json; charset=utf-8", badRequest());
        return;
    }
    long long portValue = kDefaultWebApiPort;
    if (jsonIntegerField(request.body, "port", portValue)) {
        if (portValue < 1024 || portValue > 65535) {
            respond(socket, 400, "application/json; charset=utf-8", badRequest());
            return;
        }
    }
    g_webApi.store(webApi);
    g_fileOutput.store(fileOutput);
    configureWebApiListener(webApi, static_cast<unsigned short>(portValue));
    if (!initializeDirectories()) {
        respond(socket, 200, "application/json; charset=utf-8", statusJson(false));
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
        publishWebsocketUpdates(player, track, progress, lyric,
                                trackChanged, pauseChanged, progressChanged, lyricChanged);
    }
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
    return sendAll(socket, response.data(), response.size());
}

void websocketSession(SOCKET socket, uint64_t generation) {
    Subscriber subscriber(socket);
    {
        std::lock_guard stateLock(g_stateMutex);
        subscriber.enqueue({trackEvent(g_track), lyricEvent(g_lyric),
                            pauseEvent(g_player), progressEvent(g_progress)});
        std::lock_guard clientsLock(g_wsMutex);
        if (!g_running.load() || !g_webApi.load() || generation != g_apiGeneration.load()) return;
        g_wsClients.emplace(socket, &subscriber);
    }
    struct Registration {
        SOCKET client;
        ~Registration() {
            std::lock_guard lock(g_wsMutex);
            g_wsClients.erase(client);
        }
    } registration{socket};
    std::jthread writer([&](std::stop_token stop) { subscriber.run(stop); });
    std::string incoming;
    char buffer[4096];
    while (g_running.load() && g_webApi.load()) {
        const int received = recv(socket, buffer, sizeof(buffer), 0);
        if (received > 0) {
            incoming.append(buffer, static_cast<size_t>(received));
            if (incoming.size() > 65536) break;
            bool closed = false;
            while (incoming.size() >= 2) {
                const unsigned char b0 = static_cast<unsigned char>(incoming[0]);
                const unsigned char b1 = static_cast<unsigned char>(incoming[1]);
                const unsigned char opcode = b0 & 0x0f;
                const bool masked = (b1 & 0x80) != 0;
                uint64_t payloadLen = b1 & 0x7f;
                size_t offset = 2;
                if (payloadLen == 126) {
                    if (incoming.size() < 4) break;
                    payloadLen = (static_cast<uint64_t>(static_cast<unsigned char>(incoming[2])) << 8) |
                                 static_cast<uint64_t>(static_cast<unsigned char>(incoming[3]));
                    offset = 4;
                } else if (payloadLen == 127) {
                    if (incoming.size() < 10) break;
                    payloadLen = 0;
                    for (size_t i = 0; i < 8; ++i) {
                        payloadLen = (payloadLen << 8) | static_cast<unsigned char>(incoming[2 + i]);
                    }
                    offset = 10;
                }
                if (payloadLen > 65536) { closed = true; break; }
                const size_t maskSize = masked ? 4 : 0;
                const size_t frameSize = offset + maskSize + static_cast<size_t>(payloadLen);
                if (incoming.size() < frameSize) break;
                std::string payload(incoming.data() + offset + maskSize, static_cast<size_t>(payloadLen));
                if (masked) {
                    const unsigned char* mask = reinterpret_cast<const unsigned char*>(incoming.data() + offset);
                    for (size_t i = 0; i < payload.size(); ++i) {
                        payload[i] = static_cast<char>(static_cast<unsigned char>(payload[i]) ^ mask[i & 3]);
                    }
                }
                incoming.erase(0, frameSize);
                if (opcode == 0x8) {
                    std::lock_guard lock(subscriber.sendMutex);
                    writer.request_stop();
                    sendWebsocketFrame(socket, 0x8, "");
                    closed = true;
                    break;
                }
                if (opcode == 0x9) {
                    std::lock_guard lock(subscriber.sendMutex);
                    sendWebsocketFrame(socket, 0xA, payload.substr(0, 125));
                }
            }
            if (closed) break;
        } else if (received == 0) {
            break;
        } else {
            const int code = WSAGetLastError();
            if (code == WSAETIMEDOUT || code == WSAEWOULDBLOCK) continue;
            break;
        }
    }
    writer.request_stop();
    shutdown(socket, SD_BOTH);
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
        Slot poll(g_polls, 8);
        if (!poll.acquired) { respond(socket, 503, type, "{}"); return; }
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

void handleDesktopLyrics(SOCKET socket, const HttpRequest& request) {
    constexpr auto type = "application/json; charset=utf-8";
    const auto& body = request.body;
    desktop_lyrics::State state;
    if (body.size() > 32768 || !jsonIntegerField(body, "owner", state.owner)) {
        respond(socket, 400, type, badRequest());
        return;
    }
    if (request.path == "/nicencm/desktop-lyrics/poll") {
        Slot poll(g_polls, 8);
        if (!poll.acquired) { respond(socket, 503, type, "{}"); return; }
        respond(socket, 200, type, desktop_lyrics::poll(state.owner));
        return;
    }
    if (!jsonIntegerField(body, "sequence", state.sequence) ||
        !jsonBooleanField(body, "visible", state.visible)) {
        respond(socket, 400, type, badRequest());
        return;
    }
    jsonBooleanField(body, "playing", state.playing);
    jsonIntegerField(body, "positionMs", state.positionMs);
    jsonIntegerField(body, "rateMilli", state.rateMilli);
    jsonBooleanField(body, "locked", state.locked);
    long long fontSize = 32;
    if (jsonIntegerField(body, "fontSize", fontSize)) state.fontSize = static_cast<int>(fontSize);
    jsonBooleanField(body, "translation", state.translation);
    jsonBooleanField(body, "romanization", state.romanization);
    jsonBooleanField(body, "dualLine", state.dualLine);
    jsonBooleanField(body, "hasTranslation", state.hasTranslation);
    jsonBooleanField(body, "hasRomanization", state.hasRomanization);
    jsonBooleanField(body, "resetPosition", state.resetPosition);
    long long posX = 0, posY = 0;
    if (jsonIntegerField(body, "x", posX) && jsonIntegerField(body, "y", posY)) {
        state.hasPosition = true;
        state.posX = static_cast<int>(posX);
        state.posY = static_cast<int>(posY);
    }
    jsonStringField(body, "theme", state.theme);
    jsonStringField(body, "scheme", state.scheme);
    jsonStringField(body, "accent", state.accent);
    std::string mainText, subText, romaText, wordTimings;
    jsonStringField(body, "mainText", mainText);
    jsonStringField(body, "subText", subText);
    jsonStringField(body, "romaText", romaText);
    jsonStringField(body, "wordTimings", wordTimings);
    state.mainText = widen(mainText);
    state.subText = widen(subText);
    state.romaText = widen(romaText);
    state.words = desktop_lyrics::parseWordTimings(wordTimings, state.mainText.size());
    try {
        respond(socket, 200, type, desktop_lyrics::update(std::move(state)) ? R"({"ok":true})" : R"({"ok":false})");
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

void handleClient(SOCKET socket, bool internalBridge, uint64_t generation) {
    try {
    DWORD timeout = 5000;
    setsockopt(socket, SOL_SOCKET, SO_RCVTIMEO,
               reinterpret_cast<const char*>(&timeout), sizeof(timeout));
    setsockopt(socket, SOL_SOCKET, SO_SNDTIMEO,
               reinterpret_cast<const char*>(&timeout), sizeof(timeout));
    HttpRequest request;
    int status = 200;
    if (readHttpRequest(socket, request, status, internalBridge)) {
        const bool internalAuthorized = internalBridge &&
            headerValue(request.headers, "x-nicencm-token") == narrow(token());
        if (request.method == "OPTIONS") {
            respond(socket, 204, "text/plain; charset=utf-8", "");
        } else if (internalBridge && cardRoute(request)) {
            const auto type = "application/json; charset=utf-8";
            if (!internalAuthorized || token().empty()) respond(socket, 403, type, forbidden());
            else if (lyric_card::exportCard(request.body, request.target == "/nicencm/lyric-card/copy"))
                respond(socket, 200, type, R"({"ok":true})");
            else respond(socket, 400, type, badRequest());
        } else if (internalBridge && request.target == "/nicencm/open-market" && request.method == "POST") {
            const auto type = "application/json; charset=utf-8";
            if (!internalAuthorized || token().empty()) respond(socket, 403, type, forbidden());
            else respond(socket, 200, type, update_check::openMarketPage(request.body));
        } else if (internalBridge && request.target == "/nicencm/market" && request.method == "POST") {
            std::string data;
            if (!internalAuthorized || token().empty()) respond(socket, 403, "application/json", forbidden());
            else if (!update_check::market(request.body, data)) respond(socket, 503, "application/json", "{}");
            else respond(socket, 200, request.body == "index" ? "application/json" : "application/octet-stream", data);
        } else if (internalBridge && request.target == "/nicencm/plugins" && request.method == "POST") {
            const auto type = "application/json; charset=utf-8";
            if (!internalAuthorized || token().empty()) respond(socket, 403, type, forbidden());
            else respond(socket, 200, type, plugins::dispatch(request.body));
        } else if (internalBridge && request.path == "/nicencm/status" && request.method == "GET") {
            respond(socket, 200, "application/json; charset=utf-8", statusJson(internalAuthorized));
        } else if (internalBridge && (request.target == "/nicencm/open-release" || request.target == "/nicencm/download-installer") && request.method == "POST") {
            const char* type = "application/json; charset=utf-8";
            if (!internalAuthorized) respond(socket, 403, type, forbidden());
            else respond(socket, 200, type, update_check::openRelease(request.body, request.target == "/nicencm/download-installer"));
        } else if (internalBridge && request.target == "/nicencm/install-update" && request.method == "POST") {
            const char* type = "application/json; charset=utf-8";
            if (!internalAuthorized) respond(socket, 403, type, forbidden());
            else respond(socket, 200, type, update_check::startInstall(request.body));
        } else if (internalBridge && request.target == "/nicencm/install-status" && request.method == "GET") {
            const char* type = "application/json; charset=utf-8";
            if (!internalAuthorized) respond(socket, 403, type, forbidden());
            else respond(socket, 200, type, update_check::installStatusJson());
        } else if (internalBridge && (request.target == "/nicencm/check-update" ||
                    request.target == "/nicencm/check-update/manual" ||
                    request.target == "/nicencm/update-notes") && request.method == "GET") {
            const char* type = "application/json; charset=utf-8";
            if (!internalAuthorized) respond(socket, 403, type, forbidden());
            else respond(socket, 200, type, request.target == "/nicencm/update-notes" ?
                         update_check::releaseNotesJson() :
                         update_check::latestReleaseJson(request.target == "/nicencm/check-update/manual"));
        } else if (internalBridge && request.target == "/nicencm/simplify-chinese" && request.method == "POST") {
            const char* type = "application/json; charset=utf-8";
            if (!internalAuthorized || token().empty()) {
                respond(socket, 403, type, forbidden());
            } else {
                std::string simplified;
                if (!chinese_text::simplify(request.body, simplified)) {
                    respond(socket, 400, type, badRequest());
                } else {
                    respond(socket, 200, type, "{\"ok\":true,\"text\":" + jsonQuote(simplified) + "}");
                }
            }
        } else if (internalBridge && request.target == "/nicencm/window-corners" && request.method == "POST") {
            const char* type = "application/json; charset=utf-8";
            if (!internalAuthorized) respond(socket, 403, type, forbidden());
            else respond(socket, 200, type, window_frame::setCorners(request.body) ? R"({"ok":true})" : R"({"ok":false})");
        } else if (internalBridge && request.path == "/nicencm/fullscreen-frame" && request.method == "POST") {
            const char* type = "application/json; charset=utf-8";
            if (!internalAuthorized) respond(socket, 403, type, forbidden());
            else if (request.body != "enter" && request.body != "exit") respond(socket, 400, type, "{}");
            else respond(socket, 200, type, fullscreenFrame(request.body == "enter") ? R"({"ok":true})" : R"({"ok":false})");
        } else if (internalBridge && (request.path == "/nicencm/smtc" || request.path == "/nicencm/smtc/poll") &&
                   request.method == "POST") {
            if (!internalAuthorized) respond(socket, 403, "application/json; charset=utf-8", forbidden());
            else handleSmtc(socket, request);
        } else if (internalBridge && (request.path == "/nicencm/desktop-lyrics" || request.path == "/nicencm/desktop-lyrics/poll") &&
                   request.method == "POST") {
            if (!internalAuthorized) respond(socket, 403, "application/json; charset=utf-8", forbidden());
            else handleDesktopLyrics(socket, request);
        } else if (internalBridge && request.path == "/nicencm/configure" && request.method == "POST") {
            if (!internalAuthorized) respond(socket, 403, "application/json; charset=utf-8", forbidden());
            else handleConfigure(socket, request);
        } else if (internalBridge && request.path == "/nicencm/publish" && request.method == "POST") {
            if (!internalAuthorized) respond(socket, 403, "application/json; charset=utf-8", forbidden());
            else handlePublish(socket, request);
        } else if (internalBridge && request.path == "/nicencm/log" && request.method == "POST") {
            if (!internalAuthorized) {
                respond(socket, 403, "application/json; charset=utf-8", forbidden());
            } else {
              if (!request.body.empty()) {
                std::string message = request.body.substr(0, 4000);
                for (char& character : message) {
                    if (character == '\r' || character == '\n') character = ' ';
                }
                const std::wstring wide = widen(message);
                if (!wide.empty()) log::line(L"[NiceNCM JS] %ls", wide.c_str());
              }
              respond(socket, 200, "application/json; charset=utf-8", R"({"ok":true})");
            }
        } else if (!internalBridge && request.path == "/api/ws/lyric" && request.method == "GET") {
            Slot stream(g_streams, 16);
            if (!stream.acquired) {
                respond(socket, 503, "application/json; charset=utf-8", "{}");
            } else if (!g_webApi.load() || generation != g_apiGeneration.load()) {
                respond(socket, 403, "application/json; charset=utf-8", disabled());
            } else if (lower(headerValue(request.headers, "upgrade")) != "websocket" ||
                       !websocketUpgrade(socket, request)) {
                respond(socket, 400, "application/json; charset=utf-8", badRequest());
            } else {
                websocketSession(socket, generation);
            }
        } else if (!internalBridge && request.path.rfind("/api/", 0) == 0 && request.method == "GET") {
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

unsigned short bridgePort() {
    return g_bridgePort.load();
}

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
        log::line(L"[NiceNCM] Bridge: WSAStartup failed");
        g_running.store(false);
        return;
    }
    SOCKET socket = ::socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    if (socket == INVALID_SOCKET) {
        log::line(L"[NiceNCM] Bridge: socket() failed");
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
    address.sin_port = htons(0);
    if (bind(socket, reinterpret_cast<const sockaddr*>(&address),
             sizeof(address)) == SOCKET_ERROR ||
        listen(socket, SOMAXCONN) == SOCKET_ERROR) {
        log::line(L"[NiceNCM] Bridge: ephemeral loopback bind failed (error %d)",
                  WSAGetLastError());
        closesocket(socket);
        WSACleanup();
        g_running.store(false);
        return;
    }
    sockaddr_in bound{};
    int boundLength = sizeof(bound);
    if (getsockname(socket, reinterpret_cast<sockaddr*>(&bound), &boundLength) != 0 ||
        ntohs(bound.sin_port) == 0) {
        log::line(L"[NiceNCM] Bridge: getsockname() failed");
        closesocket(socket);
        WSACleanup();
        g_running.store(false);
        return;
    }
    g_bridgeSocket = socket;
    g_bridgePort.store(ntohs(bound.sin_port));
    log::line(L"[NiceNCM] Internal bridge listening on 127.0.0.1:%u",
              static_cast<unsigned>(g_bridgePort.load()));
    std::thread([] {
        while (g_running.load()) {
            sockaddr_in clientAddress{};
            int clientLength = sizeof(clientAddress);
            SOCKET client = accept(g_bridgeSocket,
                                   reinterpret_cast<sockaddr*>(&clientAddress),
                                   &clientLength);
            if (client == INVALID_SOCKET) {
                if (!g_running.load()) break;
                Sleep(20);
                continue;
            }
            acceptClient(client, true, 0);
        }
    }).detach();
}

void stop() {
    if (!g_running.exchange(false)) return;
    ++g_apiGeneration;
    closeAllWebsockets();
    {
        std::lock_guard<std::mutex> lock(g_apiMutex);
        if (g_apiSocket != INVALID_SOCKET) {
            closesocket(g_apiSocket);
            g_apiSocket = INVALID_SOCKET;
        }
        g_webApiListening = false;
    }
    if (g_bridgeSocket != INVALID_SOCKET) {
        closesocket(g_bridgeSocket);
        g_bridgeSocket = INVALID_SOCKET;
    }
    g_bridgePort.store(0);
    WSACleanup();
}

}  // namespace nicencm::now_playing
