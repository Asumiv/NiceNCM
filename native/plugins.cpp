#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <shlobj.h>
#include "json_fields.h"
#include <algorithm>
#include <cstring>
#include <mutex>
#include <vector>
#include "plugins.h"
#include "sha256.h"
#pragma comment(lib, "gdi32.lib")

namespace nicencm::plugins {
namespace {
std::mutex accessLock;

void require(bool valid) {
    if (!valid) throw std::invalid_argument("invalid request");
}

void checkDirectory(const fs::path& path) {
    fs::create_directory(path);
    require(ordinary(path) && fs::is_directory(path));
}

// Encode case-sensitive slugs so A and a have distinct Windows directories.
fs::path dataRoot(const std::wstring& slug) {
    require(!slug.empty() && slug.size() <= 96);
    std::wstring encoded;
    for (const auto c : slug) {
        require((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
                (c >= '0' && c <= '9') || c == '.' || c == '-' || c == '_');
        constexpr wchar_t hex[] = L"0123456789abcdef";
        encoded += hex[c >> 4];
        encoded += hex[c & 15];
    }
    wchar_t folder[MAX_PATH]{};
    require(SHGetFolderPathW(nullptr, CSIDL_LOCAL_APPDATA, nullptr, 0, folder) == S_OK);
    fs::path root(folder);
    for (const auto& part : {std::wstring(L"NiceNCM"), std::wstring(L"PluginData"), encoded}) {
        root /= part;
        checkDirectory(root);
    }
    return root;
}

fs::path resolve(fs::path root, const std::wstring& path, bool mkdir) {
    std::wstring trimmed = path;
    while (!trimmed.empty() && (trimmed.back() == L'/' || trimmed.back() == L'\\')) trimmed.pop_back();
    if (trimmed.empty() || trimmed == L".") return root;
    require(trimmed.size() <= 240 && trimmed.find(L'\0') == std::wstring::npos);
    const fs::path relative(trimmed);
    require(!relative.has_root_path());
    for (const auto& part : relative) {
        const auto& name = part.native();
        require(!name.empty() && name.back() != '.' && name.back() != ' ' &&
                name.find_first_of(L":*?\"<>|~") == std::wstring::npos);
        const auto stem = name.substr(0, name.find('.'));
        for (const auto reserved : {L"CON", L"NUL", L"PRN", L"AUX", L"CONIN$", L"CONOUT$"})
            require(_wcsicmp(stem.c_str(), reserved) != 0);
        const bool isPort = stem.size() == 4 && stem[3] >= L'0' && stem[3] <= L'9' &&
            (_wcsnicmp(stem.c_str(), L"COM", 3) == 0 || _wcsnicmp(stem.c_str(), L"LPT", 3) == 0);
        require(!isPort);
        root /= part;
        const auto flags = GetFileAttributesW(root.c_str());
        if (flags != INVALID_FILE_ATTRIBUTES) require(!(flags & FILE_ATTRIBUTE_REPARSE_POINT));
        else require(GetLastError() == ERROR_FILE_NOT_FOUND || GetLastError() == ERROR_PATH_NOT_FOUND);
        if (mkdir) checkDirectory(root);
    }
    return root;
}

std::wstring listing(const fs::path& path) {
    std::wstring result = L"[";
    for (const auto& item : fs::directory_iterator(path)) {
        if (!ordinary(item.path())) continue;
        if (result.size() > 1) result += L",";
        const bool dir = item.is_directory();
        result += L"{\"name\":" + quote(item.path().filename().native()) +
            L",\"directory\":" + (dir ? L"true" : L"false") + L",\"size\":" +
            std::to_wstring(dir ? 0 : item.file_size()) + L",\"modified\":" +
            quote(std::to_wstring(item.last_write_time().time_since_epoch().count())) + L"}";
        require(result.size() <= 1024 * 1024);
    }
    return result + L"]";
}

constexpr DWORD maxFile = 256 * 1024;
constexpr DWORD maxPackage = 8 * 1024 * 1024;
constexpr size_t maxClipboardChars = 32768;

void writeBinary(const fs::path& path, const std::wstring& content, DWORD limit, bool requireZipMagic) {
    std::vector<BYTE> bytes(limit);
    DWORD size = limit;
    if (content.empty()) size = 0;
    else require(CryptStringToBinaryW(content.data(), static_cast<DWORD>(content.size()),
        CRYPT_STRING_BASE64, bytes.data(), &size, nullptr, nullptr) != FALSE);
    if (requireZipMagic) {
        require(size >= 4 && bytes[0] == 'P' && bytes[1] == 'K' && bytes[2] == 3 && bytes[3] == 4);
    }
    // Keep a working package intact until the replacement is fully written.
    // The scanner ignores temporary files, even if the process exits mid-write.
    const auto output = requireZipMagic
        ? fs::path(path.wstring() + L"." + std::to_wstring(GetCurrentProcessId()) +
                   L"." + std::to_wstring(GetTickCount64()) + L".tmp")
        : path;
    const auto handle = CreateFileW(output.c_str(), GENERIC_WRITE, 0, nullptr,
        requireZipMagic ? CREATE_NEW : OPEN_ALWAYS,
        FILE_ATTRIBUTE_NORMAL | FILE_FLAG_OPEN_REPARSE_POINT, nullptr);
    require(handle != INVALID_HANDLE_VALUE);
    BY_HANDLE_FILE_INFORMATION info{};
    DWORD written{};
    const bool ok = GetFileInformationByHandle(handle, &info) && info.nNumberOfLinks == 1 &&
        !(info.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT) &&
        WriteFile(handle, bytes.data(), size, &written, nullptr) && written == size && SetEndOfFile(handle) &&
        (!requireZipMagic || FlushFileBuffers(handle));
    CloseHandle(handle);
    if (requireZipMagic && (!ok || !MoveFileExW(output.c_str(), path.c_str(),
            MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH))) {
        DeleteFileW(output.c_str());
        throw std::runtime_error("package replacement failed");
    }
    require(ok);
}

void writeFile(const fs::path& path, const std::wstring& content) {
    writeBinary(path, content, maxFile, false);
}

void validateSingleName(const std::wstring& name) {
    require(!name.empty() && name.size() <= 128 && name != L"." && name != L"..");
    require(name.find(L'\0') == std::wstring::npos);
    require(name.back() != L'.' && name.back() != L' ');
    require(name.find_first_of(L"\\/:*?\"<>|~") == std::wstring::npos);
    const auto stem = name.substr(0, name.find(L'.'));
    for (const auto reserved : {L"CON", L"NUL", L"PRN", L"AUX", L"CONIN$", L"CONOUT$"})
        require(_wcsicmp(stem.c_str(), reserved) != 0);
    const bool isPort = stem.size() == 4 && stem[3] >= L'0' && stem[3] <= L'9' &&
        (_wcsnicmp(stem.c_str(), L"COM", 3) == 0 || _wcsnicmp(stem.c_str(), L"LPT", 3) == 0);
    require(!isPort);
}

fs::path ensurePluginsRoot() {
    const auto dir = pluginsDirectory();
    require(!dir.empty());
    const auto parent = dir.parent_path();
    require(ordinary(parent.parent_path()));
    checkDirectory(parent);
    checkDirectory(dir);
    return dir;
}

void removeSafeTree(const fs::path& target) {
    require(ordinary(target));
    if (fs::is_directory(target)) {
        for (const auto& entry : fs::directory_iterator(target)) {
            removeSafeTree(entry.path());
        }
    }
    require(fs::remove(target));
}

std::wstring displayAllJson() {
    std::wstring result = L"[";
    auto callback = [](HMONITOR monitor, HDC, LPRECT, LPARAM param) -> BOOL {
        auto* out = reinterpret_cast<std::wstring*>(param);
        MONITORINFO info{};
        info.cbSize = sizeof(info);
        if (!GetMonitorInfoW(monitor, &info)) return TRUE;
        if (out->size() > 1) *out += L",";
        const auto& r = info.rcMonitor;
        const auto& w = info.rcWork;
        *out += L"{\"primary\":" + std::wstring((info.dwFlags & MONITORINFOF_PRIMARY) ? L"true" : L"false") +
            L",\"x\":" + std::to_wstring(r.left) +
            L",\"y\":" + std::to_wstring(r.top) +
            L",\"width\":" + std::to_wstring(r.right - r.left) +
            L",\"height\":" + std::to_wstring(r.bottom - r.top) +
            L",\"workX\":" + std::to_wstring(w.left) +
            L",\"workY\":" + std::to_wstring(w.top) +
            L",\"workWidth\":" + std::to_wstring(w.right - w.left) +
            L",\"workHeight\":" + std::to_wstring(w.bottom - w.top) + L"}";
        return TRUE;
    };
    EnumDisplayMonitors(nullptr, nullptr, callback, reinterpret_cast<LPARAM>(&result));
    return result + L"]";
}

std::wstring systemPlatformJson() {
    UINT dpi = 96;
    if (const HDC dc = GetDC(nullptr)) {
        const int x = GetDeviceCaps(dc, LOGPIXELSX);
        if (x > 0) dpi = static_cast<UINT>(x);
        ReleaseDC(nullptr, dc);
    }
    return L"{\"os\":\"windows\",\"arch\":\"x64\",\"dpi\":" + std::to_wstring(dpi) + L"}";
}

std::wstring readClipboardText() {
    if (!IsClipboardFormatAvailable(CF_UNICODETEXT)) return quote(L"");
    require(OpenClipboard(nullptr) != FALSE);
    std::wstring text;
    if (const HANDLE handle = GetClipboardData(CF_UNICODETEXT)) {
        if (const auto* ptr = static_cast<const wchar_t*>(GlobalLock(handle))) {
            const size_t maxLen = std::min<size_t>(GlobalSize(handle) / sizeof(wchar_t), maxClipboardChars);
            size_t len = 0;
            while (len < maxLen && ptr[len] != L'\0') ++len;
            text.assign(ptr, len);
            GlobalUnlock(handle);
        }
    }
    CloseClipboard();
    return quote(text);
}

std::wstring writeClipboardText(const std::wstring& text) {
    require(text.size() <= maxClipboardChars);
    require(OpenClipboard(nullptr) != FALSE);
    if (!EmptyClipboard()) {
        CloseClipboard();
        throw std::runtime_error("clipboard clear");
    }
    const size_t bytes = (text.size() + 1) * sizeof(wchar_t);
    const HGLOBAL mem = GlobalAlloc(GMEM_MOVEABLE, bytes);
    if (!mem) {
        CloseClipboard();
        throw std::runtime_error("clipboard alloc");
    }
    auto* dest = static_cast<wchar_t*>(GlobalLock(mem));
    if (!dest) {
        GlobalFree(mem);
        CloseClipboard();
        throw std::runtime_error("clipboard lock");
    }
    memcpy(dest, text.c_str(), text.size() * sizeof(wchar_t));
    dest[text.size()] = L'\0';
    GlobalUnlock(mem);
    if (!SetClipboardData(CF_UNICODETEXT, mem)) {
        GlobalFree(mem);
        CloseClipboard();
        throw std::runtime_error("clipboard set");
    }
    CloseClipboard();
    return L"true";
}

std::wstring run(const std::string& body) {
    auto field = [&](const char* key) {
        std::string value;
        require(fields::jsonStringField(body, key, value));
        return fields::widen(value);
    };
    const auto op = field("op");
    if (op == L"scan") return L"[" + scan() + L"]";
    if (op == L"stamp") return quote(scan(true));
    if (op == L"packageDigest") {
        const auto filename = field("filename");
        validateSingleName(filename);
        const auto rootDir = pluginsDirectory();
        const auto target = rootDir / filename;
        require(!rootDir.empty() && ordinary(rootDir.parent_path()) && ordinary(rootDir) &&
                archive(target) && ordinary(target) && fs::is_regular_file(target));
        size_t remaining = maxPackage;
        const auto bytes = readBytes(target, remaining);
        return quote(fields::widen(sha256Hex(bytes.data(), bytes.size())));
    }
    if (op == L"importPackage") {
        const auto filename = field("filename");
        validateSingleName(filename);
        const fs::path target = ensurePluginsRoot() / filename;
        require(archive(target));
        const auto flags = GetFileAttributesW(target.c_str());
        const auto lookupError = GetLastError();
        if (flags != INVALID_FILE_ATTRIBUTES) require(!(flags & FILE_ATTRIBUTE_REPARSE_POINT) && !(flags & FILE_ATTRIBUTE_DIRECTORY));
        // Recheck after activation as plugin startup may have yielded to other file changes.
        std::string expected;
        if (fields::jsonStringField(body, "previousDigest", expected)) {
            if (expected.empty()) require(flags == INVALID_FILE_ATTRIBUTES && lookupError == ERROR_FILE_NOT_FOUND);
            else {
                size_t remaining = maxPackage;
                const auto bytes = readBytes(target, remaining);
                require(expected.size() == 64 && sha256Hex(bytes.data(), bytes.size()) == expected);
            }
        }
        writeBinary(target, field("data"), maxPackage, true);
        return L"true";
    }
    if (op == L"removePlugin") {
        const auto name = field("name");
        validateSingleName(name);
        const auto rootDir = pluginsDirectory();
        require(!rootDir.empty() && ordinary(rootDir.parent_path()) && ordinary(rootDir));
        const fs::path target = rootDir / name;
        require(ordinary(target));
        removeSafeTree(target);
        return L"true";
    }
    if (op == L"apis")
        return LR"(["system.uptime","system.platform","display.primary","display.all","clipboard.readText","clipboard.writeText"])";
    if (op == L"call") {
        const auto name = field("name");
        if (name == L"system.uptime") return std::to_wstring(GetTickCount64());
        if (name == L"system.platform") return systemPlatformJson();
        if (name == L"display.primary")
            return L"{\"width\":" + std::to_wstring(GetSystemMetrics(SM_CXSCREEN)) +
                L",\"height\":" + std::to_wstring(GetSystemMetrics(SM_CYSCREEN)) + L"}";
        if (name == L"display.all") return displayAllJson();
        if (name == L"clipboard.readText") return readClipboardText();
        if (name == L"clipboard.writeText") return writeClipboardText(field("text"));
        throw std::invalid_argument("unknown API");
    }
    const auto root = dataRoot(field("slug"));
    const auto path = resolve(root, field("path"), op == L"mkdir");
    if (op == L"list") return listing(path);
    if (op == L"exists") return ordinary(path) ? L"true" : L"false";
    if (op == L"mkdir") return L"true";
    require(path != root);
    if (op == L"read") {
        require(ordinary(path) && fs::is_regular_file(path) && fs::hard_link_count(path) == 1);
        size_t budget = maxFile;
        return quote(base64(readBytes(path, budget)));
    }
    if (op == L"write") {
        writeFile(path, field("data"));
        return L"true";
    }
    if (op == L"remove") return fs::remove(path) ? L"true" : L"false";
    if (op == L"rename") {
        const auto target = resolve(root, field("to"), false);
        require(target != root && MoveFileW(path.c_str(), target.c_str()) != FALSE);
        return L"true";
    }
    throw std::invalid_argument("unknown operation");
}
} // namespace

std::string dispatch(const std::string& body) {
    try {
        std::lock_guard lock(accessLock);
        return "{\"value\":" + fields::narrow(run(body)) + "}";
    } catch (...) {
        return R"({"error":"Plugin operation failed: check API, path, file size and access"})";
    }
}
} // namespace nicencm::plugins
