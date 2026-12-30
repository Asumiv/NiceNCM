// Internal file-output & cover-download helpers included inside nicencm::now_playing's anonymous namespace.
#pragma once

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
            ok = false;
            while (WinHttpReadData(request, buffer, sizeof(buffer), &read)) {
                if (read == 0) {
                    ok = !bytes.empty();
                    break;
                }
                if (bytes.size() + read > kMaxCoverBytes) {
                    ok = false;
                    break;
                }
                bytes.append(buffer, read);
            }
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
