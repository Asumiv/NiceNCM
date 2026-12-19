#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>
#include <winhttp.h>
#include <shellapi.h>
#include <objbase.h>

#include <algorithm>
#include <chrono>
#include <mutex>
#include <regex>
#include <string_view>
#include <utility>

#include "update_check.h"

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
constexpr size_t kMaxBody = 256 * 1024;
constexpr int kMaxRetry = 7 * 24 * 60 * 60;
constexpr int kReleaseTtl = 30 * 60;
constexpr auto kManualCooldown = Seconds(60);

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
    Clock::time_point nextManual{};
    Clock::time_point apiBlocked{};
};
LatestCache g_latest;
std::mutex g_atomMutex;
std::string g_atomTag;
std::string g_atomJson;
Clock::time_point g_atomExpiry{};

std::wstring header(HINTERNET request, DWORD query, const wchar_t* name = WINHTTP_HEADER_NAME_BY_INDEX) {
    wchar_t value[512]{};
    DWORD bytes = sizeof(value);
    if (!WinHttpQueryHeaders(request, query, name, value, &bytes, WINHTTP_NO_HEADER_INDEX)) return {};
    return value;
}

std::wstring_view trustedReleasePath(std::wstring_view location) {
    if (location.starts_with(kOrigin)) location.remove_prefix(kOrigin.size());
    return location.starts_with(kReleases) ? location : std::wstring_view{};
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
    static const std::wregex stable(
        LR"([vV]?(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(\+[0-9A-Za-z-]+(\.[0-9A-Za-z-]+)*)?)");
    if (!std::regex_match(tag, stable)) return {};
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
    const HttpHandle session{WinHttpOpen(L"NiceNCM-Update", WINHTTP_ACCESS_TYPE_NO_PROXY,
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
    if (limited(reply)) return {"limited", "page", {}, {}, std::max(reply.retry, 15 * 60)};
    if (reply.status == 200) return {"unexpected", "page", {}, {}, 10 * 60};
    return {"unavailable", "page", {}, {}, std::max(reply.retry, 60)};
}

template <class Transport>
Result lookup(Transport transport, Clock::time_point now, Clock::time_point& apiBlocked) {
    if (now < apiBlocked) return pageResult(transport(Channel::page));
    auto reply = transport(Channel::api);
    if (reply.status == 200 && !reply.body.empty())
        return {"metadata", "api", {}, std::move(reply.body), kReleaseTtl};
    if (reply.status == 404) return {"not-found", "api", {}, {}, kReleaseTtl};
    const bool rateLimited = limited(reply);
    if (rateLimited || (reply.status >= 500 && reply.status <= 599) ||
        (reply.status == 0 && !reply.timeout)) {
        if (rateLimited || reply.retry > 0)
            apiBlocked = now + Seconds(std::max(reply.retry, rateLimited ? 15 * 60 : 0));
        auto result = pageResult(transport(Channel::page));
        if (rateLimited && std::string_view(result.status) == "unavailable") {
            result.status = "limited";
            result.ttl = std::max(result.ttl, std::max(reply.retry, 15 * 60));
        }
        return result;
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

bool reuseCached(const Result& result, bool manual, Clock::time_point now,
                 Clock::time_point expiry, Clock::time_point nextManual) {
    if (now >= expiry) return false;
    const std::string_view status(result.status);
    const bool refreshable = status == "release" || status == "metadata" || status == "not-found";
    // An explicit manual refresh may replace a successful result, but cannot
    // bypass provider backoff or repeat more often than the manual interval.
    return !manual || !refreshable || now < nextManual;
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
    if (reuseCached(cache.result, manual, now, cache.expiry, cache.nextManual))
        return json(cache.result, static_cast<int>(std::chrono::ceil<Seconds>(cache.expiry - now).count()),
                    true, static_cast<int>(std::chrono::duration_cast<Seconds>(now - cache.checkedAt).count()));
    cache.result = lookup(transport, now, cache.apiBlocked);
    cache.checkedAt = clockNow();
    cache.expiry = cache.checkedAt + Seconds(cache.result.ttl);
    if (manual) cache.nextManual = cache.checkedAt + kManualCooldown;
    return json(cache.result, cache.result.ttl);
}

}  // namespace

const char* openRelease(std::string_view tag, bool installer) {
    const auto url = releasePageUrl(tag, installer);
    if (url.empty()) return R"({"ok":false,"error":"invalid release tag"})";
    const auto apartment = CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED | COINIT_DISABLE_OLE1DDE);
    if (FAILED(apartment)) return R"({"ok":false,"error":"browser unavailable"})";
    SHELLEXECUTEINFOW open{};
    open.cbSize = sizeof(open);
    open.fMask = SEE_MASK_FLAG_NO_UI | SEE_MASK_NOASYNC;
    open.lpVerb = L"open";
    open.lpFile = url.c_str();
    open.nShow = SW_SHOWNORMAL;
    const bool success = ShellExecuteExW(&open) != FALSE;
    CoUninitialize();
    return success ? R"({"ok":true})" : R"({"ok":false,"error":"browser unavailable"})";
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
    g_atomJson = "{\"xml\":";
    appendJson(g_atomJson, reply.body);
    g_atomJson += '}';
    g_atomTag = std::move(tag);
    g_atomExpiry = expires;
    return g_atomJson;
}

}  // namespace nicencm::update_check
