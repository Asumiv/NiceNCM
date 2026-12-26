#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>

#include "cef_hooks.h"
#include "log.h"
#include "now_playing.h"
#include "proxy.h"
#include "safe_mode.h"

namespace {

bool isCloudMusicProcess() {
    wchar_t path[MAX_PATH];
    const DWORD length =
        GetModuleFileNameW(nullptr, path, static_cast<DWORD>(ARRAYSIZE(path)));
    if (length == 0 || length >= ARRAYSIZE(path)) return false;

    const wchar_t* baseName = path;
    for (const wchar_t* cursor = path; *cursor != L'\0'; ++cursor) {
        if (*cursor == L'\\' || *cursor == L'/') baseName = cursor + 1;
    }
    return CompareStringOrdinal(baseName, -1, L"cloudmusic.exe", -1, TRUE) ==
           CSTR_EQUAL;
}

bool isBrowserProcess() {
    const wchar_t* commandLine = GetCommandLineW();
    if (commandLine == nullptr) return true;

    bool quoted = false;
    for (const wchar_t* cursor = commandLine; *cursor != L'\0'; ++cursor) {
        if (*cursor == L'"') {
            quoted = !quoted;
        } else if (!quoted && _wcsnicmp(cursor, L"--type=", 7) == 0) {
            return false;
        }
    }
    return true;
}

bool injectionDisabled() {
    wchar_t value[2];
    return GetEnvironmentVariableW(L"NICENCM_DISABLED", value,
                                   static_cast<DWORD>(ARRAYSIZE(value))) > 0;
}

}  // namespace

BOOL APIENTRY DllMain(HMODULE module, DWORD reason, LPVOID reserved) {
    (void)reserved;
    if (reason == DLL_PROCESS_ATTACH) {
        DisableThreadLibraryCalls(module);

        if (!nicencm::proxy::initialize()) {
            return FALSE;
        }
        if (!isCloudMusicProcess() || injectionDisabled()) {
            return TRUE;
        }
        if (!isBrowserProcess()) {
            // Renderer/GPU/utility processes only need the transparent
            // forwarding exports; the page injection lives in the browser.
            return TRUE;
        }

        // Persistent recovery: leave the stock client alone, before starting
        // the runtime, any themes/plugins, or the native services.
        if (nicencm::safe_mode::requested(module)) return TRUE;

        const bool installed = nicencm::cef_hooks::install();
        nicencm::log::line(L"[NiceNCM] proxy loaded in browser process; hooks=%d",
                           installed ? 1 : 0);
        nicencm::now_playing::start(module);
    }
    return TRUE;
}
