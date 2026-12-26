#include "../native/now_playing.cpp"
#include <filesystem>
#include <cstdio>

using namespace nicencm::now_playing;
#define CHECK(x) do { if (!(x)) { std::fprintf(stderr, "Failed line %d: %s\n", __LINE__, #x); std::exit(1); } } while (0)

template<class Predicate>
void eventually(Predicate test) {
    for (int i = 0; i < 500; ++i) {
        if (test()) return;
        Sleep(10);
    }
    CHECK(false);
}

std::atomic<int> downloads{};
std::atomic<bool> releaseFirst{};
bool mockCover(const std::string& url, std::string& image) {
    ++downloads;
    if (url == "A") eventually([] { return releaseFirst.load(); });
    image = url;
    return true;
}

void files() {
    namespace fs = std::filesystem;
    const auto dir = fs::temp_directory_path() / ("nicencm-test-" + std::to_string(GetCurrentProcessId()));
    CHECK(fs::create_directory(dir));
    g_outputDirectory = g_settingsDirectory = dir.wstring();
    g_directoriesReady = true;
    g_fileOutput = true;
    g_track = R"({"id":"1","author":"artist","title":"song"})";
    writeOutputs(true);
    auto title = dir / "title.txt";
    auto original = fs::last_write_time(title);
    Sleep(20);
    for (int i = 0; i < 100; ++i) writeOutputs(false);
    CHECK(writeAtomic((dir / "settings-output.json").wstring(), R"({"template":"{title}"})"));
    fs::remove(dir / "author.txt");
    g_nextFileCheck = 0;
    writeOutputs(false);
    CHECK(fs::last_write_time(title) == original && fs::exists(dir / "author.txt"));
    std::string text;
    CHECK(readFileBytes((dir / "custom.txt").wstring(), text) && text == "song");
    const auto path = (dir / "cover.jpg").wstring();
    auto request = [&](const char* url) {
        std::lock_guard lock(g_fileMutex);
        queueCover(path, url, true, mockCover);
    };
    request("A");
    eventually([] { return downloads.load() == 1; });
    request("B");
    request("C");
    releaseFirst = true;
    eventually([] { std::lock_guard lock(g_fileMutex); return !g_coverBusy; });
    request("C");
    CHECK(downloads.load() == 2 && readFileBytes(path, text) && text == "C");
    g_fileOutput = false;
    removeGeneratedFiles();
    CHECK(!fs::exists(title) && !fs::exists(path));
    fs::remove(dir / "settings-output.json");
    CHECK(fs::remove(dir));
}

SOCKET connectLocal(unsigned short port, const std::string& request) {
    SOCKET client = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
    CHECK(client != INVALID_SOCKET);
    DWORD timeout = 2500;
    setsockopt(client, SOL_SOCKET, SO_RCVTIMEO, reinterpret_cast<const char*>(&timeout), sizeof(timeout));
    sockaddr_in addr{};
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
    addr.sin_port = htons(port);
    CHECK(connect(client, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) == 0);
    CHECK(sendAll(client, request.data(), request.size()));
    return client;
}

void receiveUntil(SOCKET client, const std::string& needle) {
    std::string data;
    char buffer[4096];
    while (data.find(needle) == std::string::npos) {
        int n = recv(client, buffer, sizeof(buffer), 0);
        CHECK(n > 0);
        data.append(buffer, static_cast<size_t>(n));
    }
}

int main() {
    files();
    start(GetModuleHandleW(nullptr));
    CHECK(bridgePort() != 0);
    g_webApi = true;
    configureWebApiListener(true, 0);
    sockaddr_in addr{};
    int length = sizeof(addr);
    CHECK(getsockname(g_apiSocket, reinterpret_cast<sockaddr*>(&addr), &length) == 0);
    auto port = ntohs(addr.sin_port);
    const std::string ws = "GET /api/ws/lyric HTTP/1.1\r\nHost: localhost\r\nUpgrade: websocket\r\n"
        "Connection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n";
    std::vector<SOCKET> clients;
    for (int i = 0; i < 16; ++i) {
        clients.push_back(connectLocal(port, ws));
        receiveUntil(clients.back(), "\"progress\":0}}");
    }
    auto extra = connectLocal(port, ws);
    receiveUntil(extra, "503");
    closesocket(extra);
    auto query = connectLocal(port, "GET /api/query/track HTTP/1.1\r\nHost: localhost\r\n\r\n");
    receiveUntil(query, "song");
    closesocket(query);
    // Hold one writer, simulating a blocked send without filling OS buffers.
    {
        std::unique_lock registry(g_wsMutex);
        CHECK(g_wsClients.size() == 16);
        CHECK(getsockname(clients[0], reinterpret_cast<sockaddr*>(&addr), &length) == 0);
        const auto slowPort = addr.sin_port;
        Subscriber* slow = nullptr;
        for (auto& [socket, subscriber] : g_wsClients) {
            CHECK(getpeername(socket, reinterpret_cast<sockaddr*>(&addr), &length) == 0);
            if (addr.sin_port == slowPort) slow = subscriber;
        }
        CHECK(slow);
        std::unique_lock blocked(slow->sendMutex);
        registry.unlock();
        for (int i = 1; i <= 100; ++i)
            publishWebsocketUpdates("", "", "{\"progress\":" + std::to_string(i) + "}", "",
                                    false, false, true, false);
        receiveUntil(clients[1], "\"progress\":100");
        blocked.unlock();
        receiveUntil(clients[0], "\"progress\":100");
    }
    for (auto client : clients) closesocket(client);
    eventually([] { return !g_apiClients.load() && !g_streams.load(); });
    stop();
    std::puts("NowPlaying file cache, cover coalescing, WebSocket isolation and connection limits passed");
}
