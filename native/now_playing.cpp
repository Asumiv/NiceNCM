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

#include "now_playing_http.h"
#include "now_playing_files.h"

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
    while (g_running.load() && g_webApi.load() && generation == g_apiGeneration.load()) {
        const int received = recv(socket, buffer, sizeof(buffer), 0);
        if (received > 0) {
            incoming.append(buffer, static_cast<size_t>(received));
            if (incoming.size() > 65536 + 14) break;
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
    std::string fontFamily;
    if (jsonStringField(body, "fontFamily", fontFamily)) state.fontFamily = widen(fontFamily);
    jsonStringField(body, "activeColor", state.activeColor);
    jsonStringField(body, "baseColor", state.baseColor);
    long long strokeStrength = 100;
    if (jsonIntegerField(body, "strokeStrength", strokeStrength)) {
        state.strokeStrength = static_cast<int>(std::clamp(strokeStrength, 0LL, 200LL));
    }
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
    if (saved.window && IsWindow(saved.window)) {
        if (saved.hasCorners) DwmSetWindowAttribute(saved.window, DWMWA_WINDOW_CORNER_PREFERENCE, &saved.corners, sizeof(DWORD));
        if (saved.hasBorder) DwmSetWindowAttribute(saved.window, DWMWA_BORDER_COLOR, &saved.border, sizeof(DWORD));
    }
    saved = {};
    saved.window = window;
    saved.original = bounds;
    const DWORD square = DWMWCP_DONOTROUND, none = DWMWA_COLOR_NONE;
    saved.hasCorners = SUCCEEDED(DwmGetWindowAttribute(window, DWMWA_WINDOW_CORNER_PREFERENCE, &saved.corners, sizeof(DWORD)));
    if (saved.hasCorners) DwmSetWindowAttribute(window, DWMWA_WINDOW_CORNER_PREFERENCE, &square, sizeof(square));
    // DWMWA_BORDER_COLOR is write-only on Windows 11 (DwmGetWindowAttribute returns E_INVALIDARG).
    saved.border = DWMWA_COLOR_DEFAULT;
    saved.hasBorder = SUCCEEDED(DwmSetWindowAttribute(window, DWMWA_BORDER_COLOR, &none, sizeof(none)));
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
        } else if (internalBridge && request.path == "/nicencm/system-theme" && request.method == "GET") {
            const char* type = "application/json; charset=utf-8";
            if (!internalAuthorized) respond(socket, 403, type, forbidden());
            else respond(socket, 200, type, std::string(R"({"scheme":")") + window_frame::systemTheme() + "\"}");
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
