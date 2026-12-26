#pragma once
#include <windows.h>

namespace nicencm::safe_mode {

// The installer creates this empty directory beside cloudmusic.exe. Check only
// its attributes: an unreadable or unexpected object must never enable add-ons.
inline bool requested(HMODULE module) {
    static constexpr wchar_t marker[] = L"NiceNCM.safe-mode";
    wchar_t path[32768];
    const DWORD len = GetModuleFileNameW(module, path, ARRAYSIZE(path));
    if (!len || len >= ARRAYSIZE(path)) return true;
    size_t pos = len;
    while (pos && path[pos - 1] != L'\\' && path[pos - 1] != L'/') --pos;
    if (!pos || pos + ARRAYSIZE(marker) > ARRAYSIZE(path)) return true;
    lstrcpynW(path + pos, marker, static_cast<int>(ARRAYSIZE(marker)));
    if (GetFileAttributesW(path) != INVALID_FILE_ATTRIBUTES) return true;
    const DWORD error = GetLastError();
    return error != ERROR_FILE_NOT_FOUND && error != ERROR_PATH_NOT_FOUND;
}

}  // namespace nicencm::safe_mode
