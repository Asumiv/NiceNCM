#include <shlobj.h>
#include "json_fields.h"
#include <mutex>
#include <vector>
#include "plugins.h"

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
void writeFile(const fs::path& path, const std::wstring& content) {
    std::vector<BYTE> bytes(maxFile);
    DWORD size = maxFile;
    if (content.empty()) size = 0;
    else require(CryptStringToBinaryW(content.data(), static_cast<DWORD>(content.size()),
        CRYPT_STRING_BASE64, bytes.data(), &size, nullptr, nullptr) != FALSE);
    const auto handle = CreateFileW(path.c_str(), GENERIC_WRITE, 0, nullptr, OPEN_ALWAYS,
        FILE_ATTRIBUTE_NORMAL | FILE_FLAG_OPEN_REPARSE_POINT, nullptr);
    require(handle != INVALID_HANDLE_VALUE);
    BY_HANDLE_FILE_INFORMATION info{};
    DWORD written{};
    const bool ok = GetFileInformationByHandle(handle, &info) && info.nNumberOfLinks == 1 &&
        !(info.dwFileAttributes & FILE_ATTRIBUTE_REPARSE_POINT) &&
        WriteFile(handle, bytes.data(), size, &written, nullptr) && written == size && SetEndOfFile(handle);
    CloseHandle(handle);
    require(ok);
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
    if (op == L"apis") return LR"(["system.uptime","display.primary"])";
    if (op == L"call") {
        const auto name = field("name");
        if (name == L"system.uptime") return std::to_wstring(GetTickCount64());
        if (name == L"display.primary")
            return L"{\"width\":" + std::to_wstring(GetSystemMetrics(SM_CXSCREEN)) +
                L",\"height\":" + std::to_wstring(GetSystemMetrics(SM_CYSCREEN)) + L"}";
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
