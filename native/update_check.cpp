#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>
#include <winhttp.h>
#include <bcrypt.h>
#include <shellapi.h>
#include <shlobj.h>
#include <objbase.h>

#include <algorithm>
#include <chrono>
#include <cstdint>
#include <cstring>
#include <mutex>
#include <string_view>
#include <thread>
#include <utility>
#include <vector>

#include "update_check.h"
#include "sha256.h"
#include "json_fields.h"

namespace nicencm::update_check {
namespace {

using Clock = std::chrono::steady_clock;
using Seconds = std::chrono::seconds;
using Milliseconds = std::chrono::milliseconds;

constexpr wchar_t kApiHost[] = L"api.github.com";
constexpr wchar_t kPublicHost[] = L"github.com";
constexpr wchar_t kApiLatest[] = L"/repos/Asumiv/NiceNCM/releases/latest";
constexpr wchar_t kPageLatest[] = L"/Asumiv/NiceNCM/releases/latest";
constexpr wchar_t kAtom[] = L"/Asumiv/NiceNCM/releases.atom";
constexpr std::wstring_view kReleases = L"/Asumiv/NiceNCM/releases";
constexpr std::wstring_view kTagPath = L"/Asumiv/NiceNCM/releases/tag/";
constexpr std::wstring_view kOrigin = L"https://github.com";
constexpr std::wstring_view kMirrorPrefix = L"https://fastgit.cc/";
constexpr size_t kMaxBody = 256 * 1024;
constexpr size_t kMinInstallerBytes = 64 * 1024;
constexpr size_t kMaxInstallerBytes = 32 * 1024 * 1024;
constexpr int kMaxRetry = 7 * 24 * 60 * 60;
constexpr int kReleaseTtl = 30 * 60;

struct HttpHandle {
    HINTERNET value;
    ~HttpHandle() { if (value) WinHttpCloseHandle(value); }
};

struct Reply {
    DWORD status = 0;
    bool timeout = false;
    std::wstring location;
    std::wstring type;
    int retry = 0;
    std::string body;
};

struct Result {
    const char* status;
    const char* source;
    std::string tag;
    std::string data;
    int ttl;
};

std::mutex g_mutex;
struct LatestCache {
    Result result{"unavailable", "", {}, {}, 60};
    Clock::time_point expiry{};
    Clock::time_point checkedAt{};
    Clock::time_point apiBlocked{};
};
LatestCache g_latest;
std::mutex g_atomMutex;
std::string g_atomTag;
std::string g_atomJson;
Clock::time_point g_atomExpiry{};

std::wstring header(HINTERNET request, DWORD query, const wchar_t* name = WINHTTP_HEADER_NAME_BY_INDEX) {
    DWORD bytes = 0;
    if (!WinHttpQueryHeaders(request, query, name, WINHTTP_NO_OUTPUT_BUFFER, &bytes, WINHTTP_NO_HEADER_INDEX) &&
        GetLastError() != ERROR_INSUFFICIENT_BUFFER) return {};
    if (bytes == 0 || bytes > 16384) return {};
    std::wstring value(bytes / sizeof(wchar_t), L'\0');
    if (!WinHttpQueryHeaders(request, query, name, value.data(), &bytes, WINHTTP_NO_HEADER_INDEX)) return {};
    while (!value.empty() && value.back() == L'\0') value.pop_back();
    return value;
}

std::wstring_view trustedReleasePath(std::wstring_view location) {
    if (location.starts_with(kOrigin)) location.remove_prefix(kOrigin.size());
    return location.starts_with(kReleases) ? location : std::wstring_view{};
}

bool isStableSemVerTag(std::wstring_view tag) {
    size_t i = 0;
    if (i < tag.size() && (tag[i] == L'v' || tag[i] == L'V')) ++i;
    auto readNumber = [&]() -> bool {
        if (i >= tag.size() || tag[i] < L'0' || tag[i] > L'9') return false;
        if (tag[i] == L'0') {
            ++i;
            return true;
        }
        while (i < tag.size() && tag[i] >= L'0' && tag[i] <= L'9') ++i;
        return true;
    };
    if (!readNumber()) return false;
    for (int part = 0; part < 2; ++part) {
        if (i >= tag.size() || tag[i] != L'.') return false;
        ++i;
        if (!readNumber()) return false;
    }
    if (i == tag.size()) return true;
    if (tag[i] != L'+') return false;
    ++i;
    auto isBuildChar = [](wchar_t c) {
        return (c >= L'0' && c <= L'9') || (c >= L'A' && c <= L'Z') ||
               (c >= L'a' && c <= L'z') || c == L'-';
    };
    auto readBuildIdent = [&]() -> bool {
        const size_t start = i;
        while (i < tag.size() && isBuildChar(tag[i])) ++i;
        return i > start;
    };
    if (!readBuildIdent()) return false;
    while (i < tag.size()) {
        if (tag[i] != L'.') return false;
        ++i;
        if (!readBuildIdent()) return false;
    }
    return true;
}

std::string releaseTag(std::wstring_view location) {
    location = trustedReleasePath(location);
    if (!location.starts_with(kTagPath)) return {};
    location.remove_prefix(kTagPath.size());
    if (location.size() > 128) return {};
    std::wstring tag(location);
    if (const auto encodedPlus = tag.find(L"%2B"); encodedPlus != std::wstring::npos)
        tag.replace(encodedPlus, 3, L"+");
    else if (const auto encodedPlusLower = tag.find(L"%2b"); encodedPlusLower != std::wstring::npos)
        tag.replace(encodedPlusLower, 3, L"+");
    // Only stable SemVer tags. This also excludes controls and URL suffixes.
    if (!isStableSemVerTag(tag)) return {};
    std::string ascii;
    ascii.reserve(tag.size());
    for (const wchar_t c : tag) ascii.push_back(static_cast<char>(c));
    return ascii;
}

std::wstring releasePageUrl(std::string_view tag, bool installer = false) {
    if (tag.empty()) return installer ? std::wstring{} : std::wstring(kOrigin) + std::wstring(kReleases);
    if (tag.size() > 128) return {};
    std::wstring path(kTagPath);
    for (const unsigned char c : tag) {
        if (c > 0x7F) return {};
        path.push_back(static_cast<wchar_t>(c));
    }
    // The renderer sends a version tag, never a URL. Reject all non-tag input.
    if (releaseTag(path) != tag) return {};
    if (const auto plus = path.find(L'+'); plus != std::wstring::npos)
        path.replace(plus, 1, L"%2B");
    if (!installer) return std::wstring(kOrigin) + path;
    const auto encoded = path.substr(kTagPath.size());
    return std::wstring(kOrigin) + std::wstring(kReleases) + L"/download/" + encoded +
           L"/NiceNCM-" + encoded + L"-Installer.exe";
}

ULONGLONG fileTimeTicks(FILETIME value) {
    return (static_cast<ULONGLONG>(value.dwHighDateTime) << 32) | value.dwLowDateTime;
}

ULONGLONG digits(std::wstring_view value, ULONGLONG max) {
    if (value.empty() ||
        !std::all_of(value.begin(), value.end(), [](wchar_t c) { return c >= L'0' && c <= L'9'; })) return 0;
    ULONGLONG result = 0;
    for (const wchar_t c : value) result = std::min(max, result * 10 + static_cast<ULONGLONG>(c - L'0'));
    return result;
}

int retrySeconds(HINTERNET request, bool primary) {
    const auto retry = header(request, WINHTTP_QUERY_RETRY_AFTER);
    int seconds = static_cast<int>(digits(retry, kMaxRetry));
    FILETIME now{}, until{};
    GetSystemTimeAsFileTime(&now);
    const auto current = fileTimeTicks(now);
    SYSTEMTIME utc{};
    if (!retry.empty() && WinHttpTimeToSystemTime(retry.c_str(), &utc) &&
        SystemTimeToFileTime(&utc, &until) && fileTimeTicks(until) > current) {
        const auto delta = (fileTimeTicks(until) - current + 9999999ULL) / 10000000ULL;
        seconds = std::max(seconds, static_cast<int>(std::min(delta, static_cast<ULONGLONG>(kMaxRetry))));
    }
    if (primary && header(request, WINHTTP_QUERY_CUSTOM, L"X-RateLimit-Remaining") == L"0") {
        constexpr auto kEpochSeconds = 11644473600ULL;
        const auto unixNow = current / 10000000ULL - kEpochSeconds;
        const auto reset = digits(header(request, WINHTTP_QUERY_CUSTOM, L"X-RateLimit-Reset"), unixNow + kMaxRetry);
        if (reset > unixNow) seconds = std::max(seconds, static_cast<int>(reset - unixNow));
    }
    return seconds;
}

enum class Channel { api, page, atom };

Reply fetch(Channel channel, bool revalidate = false) {
    const bool primary = channel == Channel::api;
    const bool atom = channel == Channel::atom;
    const auto deadline = Clock::now() + Seconds(atom ? 5 : 10);
    const auto fail = [deadline] {
        Reply reply;
        reply.timeout = GetLastError() == ERROR_WINHTTP_TIMEOUT || Clock::now() >= deadline;
        return reply;
    };
    const HttpHandle session{WinHttpOpen(L"NiceNCM-Update", WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
        WINHTTP_NO_PROXY_NAME, WINHTTP_NO_PROXY_BYPASS, 0)};
    const int budget = atom ? 1200 : 3000;
    if (!session.value || !WinHttpSetTimeouts(session.value, budget, budget, budget, budget))
        return fail();
    const HttpHandle connection{WinHttpConnect(session.value, primary ? kApiHost : kPublicHost,
        INTERNET_DEFAULT_HTTPS_PORT, 0)};
    if (!connection.value) return fail();
    const HttpHandle request{WinHttpOpenRequest(connection.value, L"GET",
        primary ? kApiLatest : atom ? kAtom : kPageLatest, nullptr,
        WINHTTP_NO_REFERER, WINHTTP_DEFAULT_ACCEPT_TYPES, WINHTTP_FLAG_SECURE)};
    if (!request.value) return fail();

    // Do not follow redirects, send credentials, or let the OS add cookies.
    DWORD disable = WINHTTP_DISABLE_REDIRECTS | WINHTTP_DISABLE_COOKIES | WINHTTP_DISABLE_AUTHENTICATION;
    std::wstring headers = primary ? L"Accept: application/vnd.github+json\r\n"
        : atom ? L"Accept: application/atom+xml, application/xml\r\n" : L"";
    if (revalidate) headers += L"Cache-Control: no-cache\r\n";
    if (!WinHttpSetOption(request.value, WINHTTP_OPTION_DISABLE_FEATURE, &disable, sizeof(disable)) ||
        !WinHttpSendRequest(request.value, headers.empty() ? WINHTTP_NO_ADDITIONAL_HEADERS : headers.c_str(),
                            static_cast<DWORD>(headers.size()),
                            WINHTTP_NO_REQUEST_DATA, 0, 0, 0) ||
        !WinHttpReceiveResponse(request.value, nullptr)) return fail();

    Reply reply;
    DWORD bytes = sizeof(reply.status);
    if (!WinHttpQueryHeaders(request.value, WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
                             WINHTTP_HEADER_NAME_BY_INDEX, &reply.status, &bytes, WINHTTP_NO_HEADER_INDEX))
        return fail();
    reply.retry = retrySeconds(request.value, primary);
    if (reply.status >= 300 && reply.status < 400) reply.location = header(request.value, WINHTTP_QUERY_LOCATION);
    if (reply.status != 200) return reply;

    reply.type = header(request.value, WINHTTP_QUERY_CONTENT_TYPE);
    std::transform(reply.type.begin(), reply.type.end(), reply.type.begin(),
        [](wchar_t c) { return c >= L'A' && c <= L'Z' ? static_cast<wchar_t>(c - L'A' + L'a') : c; });
    const bool expected = atom ? reply.type.starts_with(L"application/atom+xml") ||
                                 reply.type.starts_with(L"application/xml") || reply.type.starts_with(L"text/xml")
                               : reply.type.starts_with(L"application/json") ||
                                 reply.type.starts_with(L"application/vnd.github+json");
    if (!expected) return reply;
    const auto length = digits(header(request.value, WINHTTP_QUERY_CONTENT_LENGTH), kMaxBody + 1);
    if (length > kMaxBody) return reply;

    char buffer[8192];
    for (;;) {
        const auto remaining = std::chrono::ceil<Milliseconds>(deadline - Clock::now()).count();
        if (remaining <= 0) return fail();
        const int receiveTime = std::min(budget, static_cast<int>(remaining));
        if (!WinHttpSetTimeouts(request.value, budget, budget, budget, receiveTime)) return fail();
        DWORD read = 0;
        if (!WinHttpReadData(request.value, buffer, sizeof(buffer), &read)) return fail();
        if (read == 0) return reply;
        if (reply.body.size() + read > kMaxBody) {
            reply.body.clear();
            return reply;
        }
        reply.body.append(buffer, read);
    }
}

bool limited(const Reply& reply) { return reply.status == 403 || reply.status == 429; }

Result pageResult(Reply reply) {
    using namespace std::literals;
    if (reply.status == 404 ||
        ((reply.status == 301 || reply.status == 302 || reply.status == 303 || reply.status == 307 || reply.status == 308) &&
         (trustedReleasePath(reply.location) == kReleases ||
          trustedReleasePath(reply.location) == L"/Asumiv/NiceNCM/releases/"sv)))
        return {"not-found", "page", {}, {}, kReleaseTtl};
    if (reply.status == 301 || reply.status == 302 || reply.status == 303 || reply.status == 307 || reply.status == 308) {
        auto tag = releaseTag(reply.location);
        if (!tag.empty()) return {"release", "page", std::move(tag), {}, kReleaseTtl};
        return {"unexpected", "page", {}, {}, 10 * 60};
    }
    // A JSON representation from the fixed, trusted endpoint is also usable.
    if (reply.status == 200 && !reply.body.empty())
        return {"metadata", "page", {}, std::move(reply.body), kReleaseTtl};
    if (limited(reply) || reply.retry > 0)
        return {"limited", "page", {}, {}, reply.retry > 0 ? reply.retry : 15 * 60};
    if (reply.status == 200) return {"unexpected", "page", {}, {}, 10 * 60};
    return {"unavailable", "page", {}, {}, std::max(reply.retry, 60)};
}

template <class Transport>
Result lookup(Transport transport, Clock::time_point now, Clock::time_point& apiBlocked) {
    if (now < apiBlocked) return pageResult(transport(Channel::page));
    auto reply = transport(Channel::api);
    const bool rateLimited = limited(reply);
    if (rateLimited || reply.retry > 0)
        apiBlocked = now + Seconds(reply.retry > 0 ? reply.retry : 15 * 60);
    if (reply.status == 200 && !reply.body.empty())
        return {"metadata", "api", {}, std::move(reply.body), kReleaseTtl};
    if (reply.status == 404) return {"not-found", "api", {}, {}, kReleaseTtl};
    if (rateLimited || reply.retry > 0 || (reply.status >= 500 && reply.status <= 599) ||
        reply.status == 0 || reply.timeout) {
        return pageResult(transport(Channel::page));
    }
    return {reply.status == 200 || (reply.status >= 300 && reply.status < 400) ? "unexpected" :
        "unavailable", "api", {}, {}, std::max(reply.retry, 60)};
}

void appendJson(std::string& output, std::string_view value) {
    constexpr char hex[] = "0123456789abcdef";
    output.push_back('"');
    for (const unsigned char c : value) {
        if (c == '"' || c == '\\') {
            output.push_back('\\');
            output.push_back(static_cast<char>(c));
        } else if (c < 0x20) {
            output += "\\u00";
            output.push_back(hex[c >> 4]);
            output.push_back(hex[c & 0x0F]);
        } else output.push_back(static_cast<char>(c));  // Preserve UTF-8 bytes.
    }
    output.push_back('"');
}

bool reuseCached(const Result& result, bool manual, Clock::time_point now, Clock::time_point expiry) {
    return now < expiry && (!manual || std::string_view(result.status) == "limited");
}

std::string json(const Result& result, int ttl, bool cached = false, int age = 0) {
    std::string output = std::string("{\"status\":\"") + result.status + "\",\"source\":\"" +
        result.source + "\",\"ttlSeconds\":" + std::to_string(ttl) + ",\"cached\":" +
        (cached ? "true" : "false") + ",\"ageSeconds\":" + std::to_string(age) + ",\"tag\":";
    appendJson(output, result.tag);
    output += ",\"data\":";
    appendJson(output, result.data);
    output += '}';
    return output;
}

template <class Transport, class ClockNow>
std::string checkWithCache(LatestCache& cache, bool manual, Transport transport, ClockNow clockNow) {
    const auto now = clockNow();
    if (reuseCached(cache.result, manual, now, cache.expiry))
        return json(cache.result, static_cast<int>(std::chrono::ceil<Seconds>(cache.expiry - now).count()),
                    true, static_cast<int>(std::chrono::duration_cast<Seconds>(now - cache.checkedAt).count()));
    cache.result = lookup(transport, now, cache.apiBlocked);
    cache.checkedAt = clockNow();
    cache.expiry = cache.checkedAt + Seconds(cache.result.ttl);
    return json(cache.result, cache.result.ttl);
}


std::wstring installerDownloadUrl(std::string_view tag, bool mirror) {
    const auto official = releasePageUrl(tag, true);
    if (official.empty()) return {};
    return mirror ? std::wstring(kMirrorPrefix) + official : official;
}

std::string coreVersionFromTag(std::string_view tag) {
    if (!tag.empty() && (tag.front() == 'v' || tag.front() == 'V')) tag.remove_prefix(1);
    const auto plus = tag.find('+');
    if (plus != std::string_view::npos) tag = tag.substr(0, plus);
    return std::string(tag);
}

bool trustedDownloadHost(std::wstring_view host) {
    if (host.empty() || host.size() > 253) return false;
    std::wstring lower;
    lower.reserve(host.size());
    for (const wchar_t c : host) {
        if (c >= L'A' && c <= L'Z') lower.push_back(static_cast<wchar_t>(c - L'A' + L'a'));
        else if ((c >= L'a' && c <= L'z') || (c >= L'0' && c <= L'9') || c == L'.' || c == L'-') lower.push_back(c);
        else return false;
    }
    if (lower == L"fastgit.cc" || lower == L"github.com") return true;
    constexpr std::wstring_view suffix = L".githubusercontent.com";
    return lower.size() > suffix.size() && lower.ends_with(suffix);
}

std::string extractAssetSha256(std::string_view apiJson, std::string_view assetName) {
    if (apiJson.empty() || assetName.empty()) return {};
    const std::string needle = "\"name\":\"" + std::string(assetName) + "\"";
    size_t pos = apiJson.find(needle);
    if (pos == std::string_view::npos) {
        const std::string spaced = "\"name\": \"" + std::string(assetName) + "\"";
        pos = apiJson.find(spaced);
        if (pos == std::string_view::npos) return {};
    }
    // Locate the enclosing JSON object around this asset's name field.
    size_t objStart = pos;
    int depth = 0;
    bool inStr = false;
    while (objStart > 0) {
        --objStart;
        const char c = apiJson[objStart];
        if (c == '"') {
            size_t slashes = 0;
            size_t k = objStart;
            while (k > 0 && apiJson[k - 1] == '\\') { ++slashes; --k; }
            if ((slashes % 2) == 0) inStr = !inStr;
        }
        if (inStr) continue;
        if (c == '}') ++depth;
        else if (c == '{') {
            if (depth == 0) break;
            --depth;
        }
    }
    if (apiJson[objStart] != '{') return {};
    size_t objEnd = objStart + 1;
    depth = 1;
    inStr = false;
    bool escaped = false;
    while (objEnd < apiJson.size() && depth > 0) {
        const char c = apiJson[objEnd++];
        if (inStr) {
            if (escaped) escaped = false;
            else if (c == '\\') escaped = true;
            else if (c == '"') inStr = false;
            continue;
        }
        if (c == '"') inStr = true;
        else if (c == '{') ++depth;
        else if (c == '}') --depth;
    }
    if (depth != 0) return {};
    const std::string_view object = apiJson.substr(objStart, objEnd - objStart);
    size_t digestPos = 0;
    while ((digestPos = object.find("\"digest\"", digestPos)) != std::string_view::npos) {
        size_t cursor = digestPos + 8;
        while (cursor < object.size() && (object[cursor] == ' ' || object[cursor] == '\t' || object[cursor] == '\r' || object[cursor] == '\n')) ++cursor;
        if (cursor >= object.size() || object[cursor] != ':') { digestPos += 8; continue; }
        ++cursor;
        while (cursor < object.size() && (object[cursor] == ' ' || object[cursor] == '\t' || object[cursor] == '\r' || object[cursor] == '\n')) ++cursor;
        if (cursor >= object.size() || object[cursor] != '"') return {};
        ++cursor;
        if (cursor + 7 + 64 >= object.size() || object.substr(cursor, 7) != "sha256:") return {};
        cursor += 7;
        std::string hex;
        hex.reserve(64);
        for (size_t i = 0; i < 64; ++i) {
            const char c = object[cursor + i];
            if (c >= '0' && c <= '9') hex.push_back(c);
            else if (c >= 'a' && c <= 'f') hex.push_back(c);
            else if (c >= 'A' && c <= 'F') hex.push_back(static_cast<char>(c - 'A' + 'a'));
            else return {};
        }
        if (object[cursor + 64] != '"') return {};
        return hex;
    }
    return {};
}

bool verifyInstallerBytes(std::string_view bytes, std::string_view tag, std::string_view expectedSha256,
                          std::string* reason = nullptr) {
    if (bytes.size() < kMinInstallerBytes || bytes.size() > kMaxInstallerBytes) {
        if (reason) *reason = "invalid_size";
        return false;
    }
    if (bytes[0] != 'M' || bytes[1] != 'Z') {
        if (reason) *reason = "not_pe";
        return false;
    }
    uint32_t peOffset = 0;
    std::memcpy(&peOffset, bytes.data() + 0x3C, sizeof(peOffset));
    if (peOffset > bytes.size() - 6 ||
        bytes[peOffset] != 'P' || bytes[peOffset + 1] != 'E' ||
        bytes[peOffset + 2] != '\0' || bytes[peOffset + 3] != '\0') {
        if (reason) *reason = "invalid_pe";
        return false;
    }
    uint16_t machine = 0;
    std::memcpy(&machine, bytes.data() + peOffset + 4, sizeof(machine));
    if (machine != 0x8664) {
        if (reason) *reason = "not_x64";
        return false;
    }
    if (bytes.find("NiceNCM.Installer") == std::string_view::npos) {
        if (reason) *reason = "missing_identity";
        return false;
    }
    const std::string ver = coreVersionFromTag(tag);
    const std::string marker = "\"slug\":\"NiceNCM\",\"version\":\"" + ver + "\"";
    if (ver.empty() || bytes.find(marker) == std::string_view::npos) {
        if (reason) *reason = "version_mismatch";
        return false;
    }
    if (!expectedSha256.empty()) {
        const std::string actual = sha256Hex(bytes.data(), bytes.size());
        if (actual.empty() || actual != expectedSha256) {
            if (reason) *reason = "sha256_mismatch";
            return false;
        }
    }
    return true;
}

std::string wideToUtf8(std::wstring_view wide) {
    if (wide.empty()) return {};
    const int needed = WideCharToMultiByte(CP_UTF8, 0, wide.data(), static_cast<int>(wide.size()),
                                           nullptr, 0, nullptr, nullptr);
    if (needed <= 0) return {};
    std::string utf8(static_cast<size_t>(needed), '\0');
    if (WideCharToMultiByte(CP_UTF8, 0, wide.data(), static_cast<int>(wide.size()),
                            utf8.data(), needed, nullptr, nullptr) != needed) return {};
    return utf8;
}

std::wstring downloadsDirectory() {
    PWSTR known = nullptr;
    if (SUCCEEDED(SHGetKnownFolderPath(FOLDERID_Downloads, 0, nullptr, &known)) && known) {
        std::wstring result(known);
        CoTaskMemFree(known);
        if (!result.empty()) return result;
    }
    wchar_t temp[MAX_PATH]{};
    const DWORD len = GetTempPathW(static_cast<DWORD>(ARRAYSIZE(temp)), temp);
    if (len > 0 && len < ARRAYSIZE(temp)) {
        std::wstring result(temp, len);
        while (!result.empty() && (result.back() == L'\\' || result.back() == L'/')) result.pop_back();
        return result;
    }
    return {};
}

std::wstring currentCloudMusicDir() {
    wchar_t exe[MAX_PATH]{};
    const DWORD len = GetModuleFileNameW(nullptr, exe, static_cast<DWORD>(ARRAYSIZE(exe)));
    if (len == 0 || len >= ARRAYSIZE(exe)) return {};
    std::wstring path(exe, len);
    const auto slash = path.find_last_of(L"\\/");
    if (slash == std::wstring::npos) return {};
    const std::wstring_view name(path.data() + slash + 1, path.size() - slash - 1);
    if (CompareStringOrdinal(name.data(), static_cast<int>(name.size()),
                             L"cloudmusic.exe", -1, TRUE) != CSTR_EQUAL) return {};
    return path.substr(0, slash);
}

struct InstallState {
    std::string state = "idle";
    std::string tag;
    std::string source;
    std::string path;
    std::string error;
    uint64_t received = 0;
    uint64_t total = 0;
    bool busy = false;
};
std::mutex g_installMutex;
InstallState g_install;

std::string serializeInstallState(const InstallState& s) {
    std::string out = "{\"state\":";
    appendJson(out, s.state);
    out += ",\"tag\":";
    appendJson(out, s.tag);
    out += ",\"source\":";
    appendJson(out, s.source);
    out += ",\"received\":" + std::to_string(s.received);
    out += ",\"total\":" + std::to_string(s.total);
    out += ",\"path\":";
    appendJson(out, s.path);
    out += ",\"error\":";
    appendJson(out, s.error);
    out += '}';
    return out;
}

bool parseHttpsUrl(std::wstring_view url, std::wstring& host, INTERNET_PORT& port, std::wstring& path) {
    URL_COMPONENTS components{};
    components.dwStructSize = sizeof(components);
    components.dwHostNameLength = static_cast<DWORD>(-1);
    components.dwUrlPathLength = static_cast<DWORD>(-1);
    components.dwExtraInfoLength = static_cast<DWORD>(-1);
    if (!WinHttpCrackUrl(url.data(), static_cast<DWORD>(url.size()), 0, &components)) return false;
    if (components.nScheme != INTERNET_SCHEME_HTTPS || !components.lpszHostName || components.dwHostNameLength == 0)
        return false;
    host.assign(components.lpszHostName, components.dwHostNameLength);
    port = components.nPort ? components.nPort : INTERNET_DEFAULT_HTTPS_PORT;
    path.clear();
    if (components.lpszUrlPath && components.dwUrlPathLength > 0)
        path.append(components.lpszUrlPath, components.dwUrlPathLength);
    else path = L"/";
    if (components.lpszExtraInfo && components.dwExtraInfoLength > 0)
        path.append(components.lpszExtraInfo, components.dwExtraInfoLength);
    return true;
}

enum class Payload { installer, index, plugin };

bool downloadUrlToBuffer(const std::wstring& initialUrl, std::string& output, std::string& errorText,
                         Payload kind = Payload::installer) {
    const bool installer = kind == Payload::installer;
    const size_t limit = installer ? kMaxInstallerBytes : kind == Payload::index ? 1024 * 1024 : 8 * 1024 * 1024;
    output.clear();
    std::wstring currentUrl = initialUrl;
    const auto deadline = Clock::now() + Seconds(installer ? 60 : 20);
    const HttpHandle session{WinHttpOpen(L"NiceNCM-Update", WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,
        WINHTTP_NO_PROXY_NAME, WINHTTP_NO_PROXY_BYPASS, 0)};
    if (!session.value) {
        errorText = "network_init_failed";
        return false;
    }
    for (int hops = 0; hops < 6; ++hops) {
        std::wstring host, path;
        INTERNET_PORT port = INTERNET_DEFAULT_HTTPS_PORT;
        if (!parseHttpsUrl(currentUrl, host, port, path) || !trustedDownloadHost(host) ||
            (!installer && port != INTERNET_DEFAULT_HTTPS_PORT) ||
            (kind == Payload::index && (hops != 0 || host != L"raw.githubusercontent.com"))) {
            errorText = "untrusted_host";
            return false;
        }
        const int budget = installer ? 10000 : 5000;
        WinHttpSetTimeouts(session.value, budget, budget, budget, installer ? 15000 : 8000);
        const HttpHandle connection{WinHttpConnect(session.value, host.c_str(), port, 0)};
        if (!connection.value) { errorText = "connect_failed"; return false; }
        const HttpHandle request{WinHttpOpenRequest(connection.value, L"GET", path.c_str(), nullptr,
            WINHTTP_NO_REFERER, WINHTTP_DEFAULT_ACCEPT_TYPES, WINHTTP_FLAG_SECURE)};
        if (!request.value) { errorText = "request_failed"; return false; }
        DWORD disable = WINHTTP_DISABLE_REDIRECTS | WINHTTP_DISABLE_COOKIES | WINHTTP_DISABLE_AUTHENTICATION;
        if (!WinHttpSetOption(request.value, WINHTTP_OPTION_DISABLE_FEATURE, &disable, sizeof(disable)) ||
            !WinHttpSendRequest(request.value, WINHTTP_NO_ADDITIONAL_HEADERS, 0,
                                WINHTTP_NO_REQUEST_DATA, 0, 0, 0) ||
            !WinHttpReceiveResponse(request.value, nullptr)) {
            errorText = "download_timeout";
            return false;
        }
        DWORD status = 0, statusBytes = sizeof(status);
        if (!WinHttpQueryHeaders(request.value, WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
                                 WINHTTP_HEADER_NAME_BY_INDEX, &status, &statusBytes, WINHTTP_NO_HEADER_INDEX)) {
            errorText = "bad_response";
            return false;
        }
        if (status == 301 || status == 302 || status == 303 || status == 307 || status == 308) {
            const auto location = header(request.value, WINHTTP_QUERY_LOCATION);
            if (location.empty()) { errorText = "bad_redirect"; return false; }
            if (location.starts_with(L"https://")) currentUrl = location;
            else if (location.starts_with(L"/")) currentUrl = L"https://" + host + location;
            else { errorText = "untrusted_redirect"; return false; }
            continue;
        }
        if (status != 200) {
            errorText = "http_" + std::to_string(status);
            return false;
        }
        auto contentType = header(request.value, WINHTTP_QUERY_CONTENT_TYPE);
        std::transform(contentType.begin(), contentType.end(), contentType.begin(),
            [](wchar_t c) { return c >= L'A' && c <= L'Z' ? static_cast<wchar_t>(c - L'A' + L'a') : c; });
        if (contentType.starts_with(L"text/html") || (installer && contentType.starts_with(L"text/plain"))) {
            errorText = "html_response";
            return false;
        }
        const auto declaredLength = digits(header(request.value, WINHTTP_QUERY_CONTENT_LENGTH), limit + 1);
        if (declaredLength > limit) {
            errorText = "invalid_size";
            return false;
        }
        if (declaredLength > 0) output.reserve(static_cast<size_t>(declaredLength));
        if (installer) {
            std::lock_guard lock(g_installMutex);
            g_install.received = 0;
            g_install.total = declaredLength;
        }
        char buffer[16384];
        for (;;) {
            const auto remaining = std::chrono::ceil<Milliseconds>(deadline - Clock::now()).count();
            if (remaining <= 0) { errorText = "download_timeout"; return false; }
            const int receiveTimeout = static_cast<int>(std::min<long long>(15000, remaining));
            WinHttpSetTimeouts(request.value, budget, budget, budget, receiveTimeout);
            DWORD read = 0;
            if (!WinHttpReadData(request.value, buffer, sizeof(buffer), &read)) {
                errorText = "read_failed";
                return false;
            }
            if (read == 0) return true;
            if (output.size() + read > limit) {
                errorText = "invalid_size";
                return false;
            }
            output.append(buffer, read);
            if (!installer) continue;
            std::lock_guard lock(g_installMutex);
            g_install.received = output.size();
            if (g_install.total > 0 && output.size() > g_install.total) g_install.total = output.size();
        }
    }
    errorText = "too_many_redirects";
    return false;
}

bool writeFileAtomic(const std::wstring& finalPath, std::string_view bytes, std::string& errorText) {
    const std::wstring partPath = finalPath + L".part";
    DeleteFileW(partPath.c_str());
    const HANDLE file = CreateFileW(partPath.c_str(), GENERIC_WRITE, 0, nullptr,
                                    CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, nullptr);
    if (file == INVALID_HANDLE_VALUE) {
        errorText = "write_failed";
        return false;
    }
    size_t offset = 0;
    bool ok = true;
    while (offset < bytes.size()) {
        const DWORD chunk = static_cast<DWORD>(std::min<size_t>(bytes.size() - offset, 1024 * 1024));
        DWORD written = 0;
        if (!WriteFile(file, bytes.data() + offset, chunk, &written, nullptr) || written != chunk) {
            ok = false;
            break;
        }
        offset += written;
    }
    FlushFileBuffers(file);
    CloseHandle(file);
    if (!ok) {
        DeleteFileW(partPath.c_str());
        errorText = "write_failed";
        return false;
    }
    if (!MoveFileExW(partPath.c_str(), finalPath.c_str(), MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH)) {
        DeleteFileW(partPath.c_str());
        errorText = "write_failed";
        return false;
    }
    return true;
}

std::string resolveExpectedSha256(std::string_view tag) {
    const std::string assetName = "NiceNCM-" + std::string(tag) + "-Installer.exe";
    {
        std::lock_guard lock(g_mutex);
        if (std::string_view(g_latest.result.status) == "metadata" &&
            std::string_view(g_latest.result.source) == "api") {
            const auto found = extractAssetSha256(g_latest.result.data, assetName);
            if (!found.empty()) return found;
        }
    }
    // Best-effort lookup from the official GitHub API so mirror payloads get cryptographic verification.
    const auto reply = fetch(Channel::api, false);
    if (reply.status == 200 && !reply.body.empty()) {
        return extractAssetSha256(reply.body, assetName);
    }
    return {};
}

void runInstallWorker(std::string tag) {
    const auto setFailed = [&](std::string message) {
        std::lock_guard lock(g_installMutex);
        g_install.state = "error";
        g_install.error = std::move(message);
        g_install.busy = false;
    };

    struct ComGuard {
        bool initialized;
        ComGuard() : initialized(SUCCEEDED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE))) {}
        ~ComGuard() { if (initialized) CoUninitialize(); }
    } comGuard;

    try {
    const std::wstring dir = downloadsDirectory();
    if (dir.empty()) {
        setFailed("no_downloads_dir");
        return;
    }
    const std::wstring wideTag(tag.begin(), tag.end());
    const std::wstring fileName = L"NiceNCM-" + wideTag + L"-Installer.exe";
    const std::wstring targetPath = dir + L"\\" + fileName;
    const std::string targetUtf8 = wideToUtf8(targetPath);

    const std::string expectedSha256 = resolveExpectedSha256(tag);

    std::string payload;
    std::string lastError;
    bool downloaded = false;
    const std::pair<const char*, bool> candidates[] = {
        {"mirror", true},
        {"github", false}
    };
    for (const auto& [sourceName, useMirror] : candidates) {
        // Never execute an unverified installer fetched from a third-party mirror.
        if (useMirror && expectedSha256.empty()) continue;
        const auto url = installerDownloadUrl(tag, useMirror);
        if (url.empty()) { lastError = "invalid_tag"; continue; }
        {
            std::lock_guard lock(g_installMutex);
            g_install.state = "downloading";
            g_install.source = sourceName;
            g_install.received = 0;
            g_install.total = 0;
            g_install.error.clear();
        }
        std::string err;
        if (!downloadUrlToBuffer(url, payload, err)) {
            lastError = err;
            continue;
        }
        {
            std::lock_guard lock(g_installMutex);
            g_install.state = "verifying";
        }
        std::string verifyErr;
        if (!verifyInstallerBytes(payload, tag, expectedSha256, &verifyErr)) {
            lastError = verifyErr;
            payload.clear();
            continue;
        }
        downloaded = true;
        break;
    }

    if (!downloaded) {
        setFailed(lastError.empty() ? "download_failed" : lastError);
        return;
    }

    std::string writeErr;
    if (!writeFileAtomic(targetPath, payload, writeErr)) {
        setFailed(writeErr);
        return;
    }

    {
        std::lock_guard lock(g_installMutex);
        g_install.state = "launching";
        g_install.path = targetUtf8;
    }

    const std::wstring clientDir = currentCloudMusicDir();
    std::wstring params;
    if (!clientDir.empty()) params = L"--auto-update \"" + clientDir + L"\"";

    SHELLEXECUTEINFOW exec{};
    exec.cbSize = sizeof(exec);
    exec.fMask = SEE_MASK_NOASYNC;
    exec.lpVerb = L"open";
    exec.lpFile = targetPath.c_str();
    exec.lpParameters = params.empty() ? nullptr : params.c_str();
    exec.lpDirectory = dir.c_str();
    exec.nShow = SW_SHOWNORMAL;
    const BOOL ok = ShellExecuteExW(&exec);
    const DWORD shellErr = ok ? 0 : GetLastError();

    if (!ok) {
        if (shellErr == ERROR_CANCELLED) {
            setFailed("cancelled");
        } else {
            setFailed("launch_failed");
        }
        return;
    }

    std::lock_guard lock(g_installMutex);
    g_install.state = "launched";
    g_install.path = targetUtf8;
    g_install.error.clear();
    g_install.busy = false;
    } catch (...) {
        setFailed("internal_error");
    }
}

// The bridge accepts identifiers only. URLs are assembled here, never supplied by the page.
bool marketPart(std::string_view value, size_t limit = 96) {
    auto alnum = [](char c) { return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') ||
                                    (c >= '0' && c <= '9'); };
    return !value.empty() && value.size() <= limit && alnum(value.front()) &&
        std::all_of(value.begin(), value.end(), [&](char c) { return alnum(c) || c == '-' || c == '.' || c == '_'; });
}

template<typename Fetch>
bool fetchMarket(const std::string& request, std::string& output, Fetch fetch) {
    if (request == "index")
        return fetch(L"https://raw.githubusercontent.com/Asumiv/NiceNCM-Plugins/main/index.json", output, Payload::index);
    if (request.size() > 1024) return false;
    std::string owner, repo, tag, asset, hash, size;
    auto field = [&](const char* name, std::string& value) { return fields::jsonStringField(request, name, value); };
    if (!field("owner", owner) || !field("repo", repo) || !field("tag", tag) || !field("asset", asset) ||
        !field("sha256", hash) || !field("size", size) || !marketPart(owner) || !marketPart(repo) ||
        !marketPart(tag) || !marketPart(asset, 119) || !(asset.ends_with(".zip") || asset.ends_with(".plugin")) ||
        hash.size() != 64 || hash.find_first_not_of("0123456789abcdef") != std::string::npos) return false;
    constexpr size_t maxPackage = 8 * 1024 * 1024;
    const auto expected = digits(fields::widen(size), maxPackage + 1);
    if (!expected || expected > maxPackage) return false;
    const auto repository = owner + "/" + repo;
    const auto url = fields::widen(repository == "Asumiv/NiceNCM-Plugins" ?
        "https://raw.githubusercontent.com/" + repository + "/" + tag + "/examples/packages/" + asset :
        "https://github.com/" + repository + "/releases/download/" + tag + "/" + asset);
    for (const auto& target : {std::wstring(kMirrorPrefix) + url, url}) {
        output.clear();
        if (fetch(target, output, Payload::plugin) && output.size() == expected &&
            sha256Hex(output.data(), output.size()) == hash) return true;
    }
    output.clear();
    return false;
}

}  // namespace

bool market(const std::string& request, std::string& output) {
    static std::mutex mutex;
    std::unique_lock lock(mutex, std::try_to_lock);
    return lock.owns_lock() && fetchMarket(request, output, [](const std::wstring& url, std::string& bytes, Payload kind) {
        std::string error;
        return downloadUrlToBuffer(url, bytes, error, kind);
    });
}

namespace {
std::wstring marketPageUrl(std::string_view path) {
    if (path == "Asumiv/NiceNCM-Plugins/blob/main/CONTRIBUTING.md")
        return L"https://github.com/Asumiv/NiceNCM-Plugins/blob/main/CONTRIBUTING.md";
    if (path.size() > 320) return {};
    const auto original = path;
    const auto take = [&path]() {
        const auto pos = path.find('/');
        const auto part = path.substr(0, pos);
        path.remove_prefix(pos == path.npos ? path.size() : pos + 1);
        return part;
    };
    const auto owner = take();
    const auto repo = take();
    if (!marketPart(owner) || !marketPart(repo) || original.ends_with('/')) return {};
    if (!path.empty() && path != "issues") {
        if (owner != "Asumiv" || repo != "NiceNCM-Plugins" || take() != "tree") return {};
        const auto commit = take();
        if (commit.size() != 40 || commit.find_first_not_of("0123456789abcdef") != commit.npos ||
            take() != "examples" || !marketPart(path)) return {};
    }
    return L"https://github.com/" + fields::widen(std::string(original));
}

const char* openBrowser(const std::wstring& url) {
    const auto apartment = CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE);
    const bool comInitialized = SUCCEEDED(apartment);
    if (FAILED(apartment) && apartment != RPC_E_CHANGED_MODE) return R"({"ok":false,"error":"browser unavailable"})";
    SHELLEXECUTEINFOW open{};
    open.cbSize = sizeof(open);
    open.fMask = SEE_MASK_FLAG_NO_UI | SEE_MASK_NOASYNC;
    open.lpVerb = L"open";
    open.lpFile = url.c_str();
    open.nShow = SW_SHOWNORMAL;
    const bool success = ShellExecuteExW(&open) != FALSE;
    if (comInitialized) CoUninitialize();
    return success ? R"({"ok":true})" : R"({"ok":false,"error":"browser unavailable"})";
}
}  // namespace

const char* openRelease(std::string_view tag, bool installer) {
    const auto url = releasePageUrl(tag, installer);
    return url.empty() ? R"({"ok":false,"error":"invalid release tag"})" : openBrowser(url);
}

const char* openMarketPage(std::string_view path) {
    const auto url = marketPageUrl(path);
    return url.empty() ? R"({"ok":false,"error":"invalid market page"})" : openBrowser(url);
}

std::string latestReleaseJson(bool manual) {
    // One outbound check at a time, shared by all UI contexts.
    const std::unique_lock lock(g_mutex, std::try_to_lock);
    if (!lock.owns_lock()) return json({"busy", "", {}, {}, 0}, 0);
    return checkWithCache(g_latest, manual, [manual](Channel channel) { return fetch(channel, manual); },
                          [] { return Clock::now(); });
}

std::string releaseNotesJson() {
    std::string tag;
    Clock::time_point expires;
    {
        const std::unique_lock lock(g_mutex, std::try_to_lock);
        if (!lock.owns_lock() || std::string_view(g_latest.result.source) != "page" ||
            Clock::now() >= g_latest.expiry) return "{}";
        if (std::string_view(g_latest.result.status) == "release") tag = g_latest.result.tag;
        else if (std::string_view(g_latest.result.status) != "metadata") return "{}";
        expires = g_latest.expiry;
    }
    const std::unique_lock lock(g_atomMutex, std::try_to_lock);
    if (!lock.owns_lock()) return "{}";
    if (tag == g_atomTag && expires == g_atomExpiry) return g_atomJson;
    auto reply = fetch(Channel::atom);
    std::string response = "{\"xml\":";
    appendJson(response, reply.body);
    response += '}';
    if (!reply.body.empty()) {
        g_atomJson = response;
        g_atomTag = std::move(tag);
        g_atomExpiry = expires;
    }
    return response;
}

std::string startInstall(std::string_view tag) {
    if (installerDownloadUrl(tag, false).empty()) {
        return R"({"state":"error","error":"invalid_tag"})";
    }
    std::string snapshot;
    {
        std::lock_guard lock(g_installMutex);
        if (g_install.busy) return serializeInstallState(g_install);
        g_install = {};
        g_install.state = "downloading";
        g_install.tag = std::string(tag);
        g_install.source = "mirror";
        g_install.busy = true;
        snapshot = serializeInstallState(g_install);
    }
    try {
        std::thread(runInstallWorker, std::string(tag)).detach();
    } catch (...) {
        std::lock_guard lock(g_installMutex);
        g_install.state = "error";
        g_install.error = "thread_failed";
        g_install.busy = false;
        return serializeInstallState(g_install);
    }
    return snapshot;
}

std::string installStatusJson() {
    std::lock_guard lock(g_installMutex);
    return serializeInstallState(g_install);
}

}  // namespace nicencm::update_check
