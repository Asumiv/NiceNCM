#include "now_playing.cpp"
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

void lyricCards() {
    using namespace nicencm::lyric_card;
    Image image;
    std::string pixels(8 + 1080 * 1080 * 4, '\0');
    CHECK(!parse(pixels, image));
    const UINT dimensions[] = {1080, 1080};
    memcpy(pixels.data(), dimensions, sizeof(dimensions));
    pixels[8] = 100;
    pixels[11] = 90;
    CHECK(!parse(std::string_view(pixels).substr(1), image));
    CHECK(parse(pixels, image));
    auto bitmap = dib(image);
    CHECK(bitmap[sizeof(BITMAPV5HEADER) + 2] == 100 && bitmap[sizeof(BITMAPV5HEADER) + 3] == 90);
    CHECK(SUCCEEDED(CoInitializeEx(nullptr, COINIT_MULTITHREADED)));
    std::string png;
    CHECK(encode(image, bitmap, png) && png.starts_with("\x89PNG\r\n\x1a\n"));
    // Decode the saved pixels independently of the clipboard, leaving the user's clipboard untouched.
    {
        ComPtr<IWICImagingFactory> factory;
        ComPtr<IWICStream> stream;
        ComPtr<IWICBitmapDecoder> decoder;
        ComPtr<IWICBitmapFrameDecode> frame;
        CHECK(SUCCEEDED(CoCreateInstance(CLSID_WICImagingFactory, nullptr, CLSCTX_INPROC_SERVER, IID_PPV_ARGS(&factory))));
        CHECK(SUCCEEDED(factory->CreateStream(&stream)));
        CHECK(SUCCEEDED(stream->InitializeFromMemory(reinterpret_cast<BYTE*>(png.data()), static_cast<DWORD>(png.size()))));
        CHECK(SUCCEEDED(factory->CreateDecoderFromStream(stream.Get(), nullptr, WICDecodeMetadataCacheOnLoad, &decoder)));
        CHECK(SUCCEEDED(decoder->GetFrame(0, &frame)));
        WICRect rect{0, 0, 2, 1};
        BYTE first[8]{};
        CHECK(SUCCEEDED(frame->CopyPixels(&rect, sizeof(first), sizeof(first), first)));
        CHECK(first[0] == 0 && first[2] == 100 && first[3] == 90 && first[7] == 0);
    }
    namespace fs = std::filesystem;
    const auto dir = fs::temp_directory_path() / ("nicencm-card-test-" + std::to_string(GetCurrentProcessId()));
    CHECK(fs::create_directory(dir) && save(dir.wstring(), png));
    const auto file = fs::directory_iterator(dir)->path();
    CHECK(file.extension() == L".png" && fs::file_size(file) == png.size());
    CHECK(fs::remove(file) && fs::remove(dir));
    CoUninitialize();
}

int main() {
    lyricCards();
    files();
    start(GetModuleHandleW(nullptr));
    CHECK(bridgePort() != 0);
    const std::string card = "POST /nicencm/lyric-card/copy HTTP/1.1\r\nHost: localhost\r\nContent-Length: 0\r\n";
    auto unauthorized = connectLocal(bridgePort(), card + "\r\n");
    receiveUntil(unauthorized, "403");
    closesocket(unauthorized);
    auto malformed = connectLocal(bridgePort(), card + "X-NiceNCM-Token: " + narrow(token()) + "\r\n\r\n");
    receiveUntil(malformed, "400");
    closesocket(malformed);
    const std::string sysTheme = "GET /nicencm/system-theme HTTP/1.1\r\nHost: localhost\r\n";
    auto unauthTheme = connectLocal(bridgePort(), sysTheme + "\r\n");
    receiveUntil(unauthTheme, "403");
    closesocket(unauthTheme);
    auto authTheme = connectLocal(bridgePort(), sysTheme + "X-NiceNCM-Token: " + narrow(token()) + "\r\n\r\n");
    receiveUntil(authTheme, "\"scheme\":");
    closesocket(authTheme);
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
