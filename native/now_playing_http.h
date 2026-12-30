// Internal transport helpers included inside nicencm::now_playing's anonymous namespace.
#pragma once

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
        if (number.empty() || !std::all_of(number.begin(), number.end(), [](unsigned char c) { return std::isdigit(c) != 0; })) {
            status = 400;
            return false;
        }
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
