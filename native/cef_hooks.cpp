#include "cef_hooks.h"

#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>

#include <cstddef>
#include <mutex>
#include <string>
#include <unordered_map>

#include "MinHook.h"
#include "include/capi/cef_browser_capi.h"
#include "include/capi/cef_client_capi.h"
#include "include/capi/cef_frame_capi.h"
#include "include/capi/cef_load_handler_capi.h"
#include "log.h"
#include "plugins.h"
#include "now_playing.h"
#include "window_frame.h"
#include "runtime_compression.h"
#include "runtime.inc"

namespace nicencm::cef_hooks {
namespace {

using CreateBrowserFn = int(CEF_CALLBACK*)(
    const cef_window_info_t* windowInfo, cef_client_t* client,
    const cef_string_t* url, const cef_browser_settings_t* settings,
    cef_dictionary_value_t* extraInfo, cef_request_context_t* requestContext);
using CreateBrowserSyncFn = cef_browser_t*(CEF_CALLBACK*)(
    const cef_window_info_t* windowInfo, cef_client_t* client,
    const cef_string_t* url, const cef_browser_settings_t* settings,
    cef_dictionary_value_t* extraInfo, cef_request_context_t* requestContext);
using GetLoadHandlerFn = cef_load_handler_t*(CEF_CALLBACK*)(cef_client_t* self);
using OnLoadStartFn = void(CEF_CALLBACK*)(cef_load_handler_t* self,
                                         cef_browser_t* browser,
                                         cef_frame_t* frame,
                                         cef_transition_type_t transitionType);
using FreeUserFreeStringFn = void(CEF_CALLBACK*)(cef_string_userfree_t value);

constexpr wchar_t kMainPage[] = L"orpheus://orpheus/pub/app.html";
constexpr wchar_t kScriptUrl[] = L"nicencm://runtime.js";

std::mutex g_mutex;
std::unordered_map<cef_client_t*, GetLoadHandlerFn> g_clientLoadHandlers;
std::unordered_map<cef_load_handler_t*, OnLoadStartFn> g_loadHandlerOrigins;

std::wstring g_runtime;
FreeUserFreeStringFn g_freeCefString = nullptr;
CreateBrowserSyncFn g_createBrowserSync = nullptr;
CreateBrowserFn g_createBrowser = nullptr;
bool g_installed = false;

void CEF_CALLBACK HookOnLoadStart(cef_load_handler_t* self,
                                  cef_browser_t* browser, cef_frame_t* frame,
                                  cef_transition_type_t transitionType);
cef_load_handler_t* CEF_CALLBACK HookGetLoadHandler(cef_client_t* self);

bool isTargetPage(const std::wstring& url) {
    const size_t mainLength = static_cast<size_t>(ARRAYSIZE(kMainPage) - 1);
    if (url.size() < mainLength) return false;
    if (CompareStringOrdinal(url.c_str(), static_cast<int>(mainLength),
                             kMainPage, static_cast<int>(mainLength), TRUE) !=
        CSTR_EQUAL) {
        return false;
    }
    return url.size() == mainLength || url[mainLength] == L'?' ||
           url[mainLength] == L'#';
}

bool prepareRuntime() {
    std::string source(kRuntimeLength, '\0');
    if (!nicencm::unpackRuntime(kRuntime.data, sizeof(kRuntime.data), source)) return false;
    const int needed = MultiByteToWideChar(
        CP_UTF8, MB_ERR_INVALID_CHARS,
        source.data(), kRuntimeLength,
        nullptr, 0);
    if (needed <= 0) return false;
    std::wstring runtime(static_cast<size_t>(needed), L'\0');
    if (MultiByteToWideChar(
            CP_UTF8, MB_ERR_INVALID_CHARS,
            source.data(), kRuntimeLength,
            runtime.data(), needed) != needed) {
        return false;
    }
    g_runtime = L"window.__NiceNCMToken=\"" + nicencm::now_playing::token() + L"\";\n";
    // All pages injected by this client share a non-secret launch identifier.
    FILETIME launch{};
    GetSystemTimeAsFileTime(&launch);
    g_runtime += L"window.__NiceNCMLaunch=\"" + std::to_wstring(launch.dwHighDateTime) +
                 L"-" + std::to_wstring(launch.dwLowDateTime) + L"\";\n";
    g_runtime += runtime;
    return true;
}

HWND browserHandle(cef_browser_t* browser, bool tray) {
    if (!browser ||
        browser->base.size < offsetof(cef_browser_t, is_popup) + sizeof(browser->is_popup) ||
        (!tray && (!browser->is_popup || browser->is_popup(browser))) || !browser->get_host) return 0;
    auto* host = browser->get_host(browser);
    if (!host) return 0;
    HWND window{};
    if (host->base.size >= offsetof(cef_browser_host_t, get_window_handle) + sizeof(host->get_window_handle) &&
        host->get_window_handle) window = host->get_window_handle(host);
    if (host->base.release) host->base.release(&host->base);
    return window;
}

// Capture the pointer and its monitor before the popup document starts loading.
std::wstring trayPlacement() {
    POINT point{};
    MONITORINFO monitor{};
    monitor.cbSize = sizeof(monitor);
    if (!GetCursorPos(&point) ||
        !GetMonitorInfoW(MonitorFromPoint(point, MONITOR_DEFAULTTONEAREST), &monitor)) return {};
    const auto& work = monitor.rcWork;
    return L"window.__NiceNCMTrayPoint={x:" + std::to_wstring(point.x) +
           L",y:" + std::to_wstring(point.y) + L",work:{left:" + std::to_wstring(work.left) +
           L",top:" + std::to_wstring(work.top) + L",right:" + std::to_wstring(work.right) +
           L",bottom:" + std::to_wstring(work.bottom) + L"}};\n";
}

void injectIntoFrame(cef_browser_t* browser, cef_frame_t* frame) {
    if (frame == nullptr || frame->is_valid == nullptr ||
        frame->is_main == nullptr || frame->get_url == nullptr ||
        frame->execute_java_script == nullptr) {
        return;
    }
    if (!frame->is_valid(frame) || !frame->is_main(frame)) return;

    cef_string_userfree_t url = frame->get_url(frame);
    if (url == nullptr) return;
    std::wstring urlText;
    if (url->str != nullptr && url->length != 0) {
        urlText.assign(url->str, url->length);
    }
    g_freeCefString(url);
    if (!isTargetPage(urlText) || g_runtime.empty()) return;

    std::wstring preamble;
    if (const unsigned short port = nicencm::now_playing::bridgePort(); port != 0) {
        preamble = L"window.__NiceNCMBridgePort=" + std::to_wstring(port) + L";\n";
    }
    if (const char* theme = window_frame::systemTheme(); theme && theme[0] != '\0') {
        preamble += std::wstring(L"window.__NiceNCMSystemTheme=\"") +
                    (theme[0] == 'l' ? L"light" : L"dark") + L"\";\n";
    }
    std::wstring source;
    if (urlText.find(L"nicencm-tray=") != std::wstring::npos) {
        window_frame::watchTray(browserHandle(browser, true));
        source = preamble + trayPlacement() + g_runtime;
    } else if (urlText.find(L"nicencm-mini=") != std::wstring::npos ||
               urlText.find(L"nicencm-together=") != std::wstring::npos) {
        window_frame::detachMini(browserHandle(browser, true));
        source = preamble + g_runtime;
    } else {
        // A secondary player must never replace the main window frame binding.
        if (const auto page = window_frame::bind(browserHandle(browser, false)))
            source = preamble + L"window.__NiceNCMWindowPage=\"" + std::to_wstring(page) + L"\";\n" + g_runtime;
        if (source.empty()) source = preamble + g_runtime;
        constexpr wchar_t marker[] = L"/*__NICENCM_LOCAL_PLUGINS__*/";
        const auto position = source.rfind(marker);
        if (position != std::wstring::npos) {
            try {
                source.replace(position, ARRAYSIZE(marker) - 1, plugins::scan());
            } catch (...) { log::line(L"[NiceNCM] local plugin scan failed"); }
        }
    }
    const auto& code = source.empty() ? g_runtime : source;
    cef_string_t script{};
    script.str = const_cast<wchar_t*>(code.data());
    script.length = code.size();
    script.dtor = nullptr;
    cef_string_t sourceUrl{};
    sourceUrl.str = const_cast<wchar_t*>(kScriptUrl);
    sourceUrl.length = static_cast<size_t>(ARRAYSIZE(kScriptUrl) - 1);
    sourceUrl.dtor = nullptr;

    frame->execute_java_script(frame, &script, &sourceUrl, 0);
    log::line(L"[NiceNCM] injected JS runtime (%zu UTF-16 units) into %ls",
              g_runtime.size(), urlText.c_str());
}

void wrapClient(cef_client_t* client) {
    if (client == nullptr || client->get_load_handler == nullptr) return;
    std::lock_guard<std::mutex> lock(g_mutex);
    if (client->get_load_handler == &HookGetLoadHandler) {
        return;
    }
    g_clientLoadHandlers[client] = client->get_load_handler;
    client->get_load_handler = &HookGetLoadHandler;
}

int CEF_CALLBACK HookCreateBrowser(const cef_window_info_t* windowInfo,
                                   cef_client_t* client,
                                   const cef_string_t* url,
                                   const cef_browser_settings_t* settings,
                                   cef_dictionary_value_t* extraInfo,
                                   cef_request_context_t* requestContext) {
    try {
        wrapClient(client);
    } catch (...) {
    }
    return g_createBrowser != nullptr
               ? g_createBrowser(windowInfo, client, url, settings, extraInfo,
                                 requestContext)
               : 0;
}

cef_browser_t* CEF_CALLBACK HookCreateBrowserSync(
    const cef_window_info_t* windowInfo, cef_client_t* client,
    const cef_string_t* url, const cef_browser_settings_t* settings,
    cef_dictionary_value_t* extraInfo, cef_request_context_t* requestContext) {
    try {
        wrapClient(client);
    } catch (...) {
    }
    return g_createBrowserSync != nullptr
               ? g_createBrowserSync(windowInfo, client, url, settings,
                                     extraInfo, requestContext)
               : nullptr;
}

cef_load_handler_t* CEF_CALLBACK HookGetLoadHandler(cef_client_t* self) {
    GetLoadHandlerFn original = nullptr;
    {
        std::lock_guard<std::mutex> lock(g_mutex);
        const auto found = g_clientLoadHandlers.find(self);
        if (found != g_clientLoadHandlers.end()) original = found->second;
    }

    cef_load_handler_t* handler = original != nullptr ? original(self) : nullptr;
    if (handler == nullptr || handler->on_load_start == &HookOnLoadStart) {
        return handler;
    }

    try {
        std::lock_guard<std::mutex> lock(g_mutex);
        if (handler->on_load_start == &HookOnLoadStart) {
            return handler;
        }
        g_loadHandlerOrigins[handler] = handler->on_load_start;
        handler->on_load_start = &HookOnLoadStart;
    } catch (...) {
    }
    return handler;
}

void CEF_CALLBACK HookOnLoadStart(cef_load_handler_t* self,
                                  cef_browser_t* browser, cef_frame_t* frame,
                                  cef_transition_type_t transitionType) {
    try {
        injectIntoFrame(browser, frame);
    } catch (...) {
    }

    OnLoadStartFn original = nullptr;
    {
        std::lock_guard<std::mutex> lock(g_mutex);
        const auto found = g_loadHandlerOrigins.find(self);
        if (found != g_loadHandlerOrigins.end()) original = found->second;
    }
    if (original != nullptr && original != &HookOnLoadStart) {
        original(self, browser, frame, transitionType);
    }
}

bool installOne(const char* exportName, void* detour, void** original,
                bool required) {
    HMODULE libcef = GetModuleHandleW(L"libcef.dll");
    if (libcef == nullptr) return false;
    void* target = reinterpret_cast<void*>(
        GetProcAddress(libcef, exportName));
    if (target == nullptr) {
        log::line(L"[NiceNCM] missing CEF export: %hs", exportName);
        return !required;
    }

    const MH_STATUS createStatus =
        MH_CreateHook(target, detour, original);
    if (createStatus != MH_OK) {
        log::line(L"[NiceNCM] MH_CreateHook(%hs) failed: %d", exportName,
                  static_cast<int>(createStatus));
        return false;
    }
    const MH_STATUS enableStatus = MH_EnableHook(target);
    if (enableStatus != MH_OK) {
        log::line(L"[NiceNCM] MH_EnableHook(%hs) failed: %d", exportName,
                  static_cast<int>(enableStatus));
        return false;
    }
    log::line(L"[NiceNCM] hooked CEF export %hs", exportName);
    return true;
}

}  // namespace

bool install() {
    if (g_installed) return true;

    HMODULE libcef = GetModuleHandleW(L"libcef.dll");
    if (libcef == nullptr) {
        log::line(L"[NiceNCM] libcef.dll is not loaded; CEF hooks skipped");
        return false;
    }
    g_freeCefString = reinterpret_cast<FreeUserFreeStringFn>(
        GetProcAddress(libcef, "cef_string_userfree_utf16_free"));
    if (g_freeCefString == nullptr || !prepareRuntime()) {
        log::line(L"[NiceNCM] cannot prepare CEF string helpers/runtime");
        return false;
    }

    const MH_STATUS initializeStatus = MH_Initialize();
    if (initializeStatus != MH_OK &&
        initializeStatus != MH_ERROR_ALREADY_INITIALIZED) {
        log::line(L"[NiceNCM] MH_Initialize failed: %d",
                  static_cast<int>(initializeStatus));
        return false;
    }

    // Mirror Chromatic/BetterNCM: intercept CEF browser creation, wrap the
    // client's load handler and run the framework at on_load_start.
    if (!installOne("cef_browser_host_create_browser_sync",
                    reinterpret_cast<void*>(&HookCreateBrowserSync),
                    reinterpret_cast<void**>(&g_createBrowserSync), true)) {
        return false;
    }
    installOne("cef_browser_host_create_browser",
               reinterpret_cast<void*>(&HookCreateBrowser),
               reinterpret_cast<void**>(&g_createBrowser), false);

    g_installed = true;
    return true;
}

}  // namespace nicencm::cef_hooks
