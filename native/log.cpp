#include "log.h"

#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>

#include <cstdarg>
#include <cstdio>
#include <cwchar>
#include <string>

namespace nicencm::log {

void line(const wchar_t* format, ...) {
    const DWORD pathNeeded = GetEnvironmentVariableW(L"NICENCM_LOG", nullptr, 0);
    if (pathNeeded == 0 || pathNeeded > 32768) return;
    std::wstring path(pathNeeded, L'\0');
    const DWORD pathLength = GetEnvironmentVariableW(L"NICENCM_LOG", path.data(), pathNeeded);
    if (pathLength == 0 || pathLength >= pathNeeded) return;
    path.resize(pathLength);

    wchar_t message[2048];
    message[0] = L'\0';
    va_list args;
    va_start(args, format);
    int messageLength = _vsnwprintf_s(
        message, ARRAYSIZE(message), _TRUNCATE, format, args);
    va_end(args);
    if (messageLength < 0) messageLength = static_cast<int>(wcslen(message));
    if (messageLength == 0) return;

    SYSTEMTIME time{};
    GetLocalTime(&time);
    wchar_t prefix[128];
    const int prefixLength = _snwprintf_s(
        prefix, ARRAYSIZE(prefix), _TRUNCATE,
        L"[%04u-%02u-%02u %02u:%02u:%02u.%03u] [pid=%lu] ",
        time.wYear, time.wMonth, time.wDay, time.wHour, time.wMinute,
        time.wSecond, time.wMilliseconds, GetCurrentProcessId());
    if (prefixLength < 0) return;

    std::wstring output;
    output.reserve(static_cast<size_t>(prefixLength) +
                   static_cast<size_t>(messageLength) + 2);
    output.append(prefix, static_cast<size_t>(prefixLength));
    output.append(message, static_cast<size_t>(messageLength));
    output.append(L"\r\n");

    const int utf8Length = WideCharToMultiByte(
        CP_UTF8, 0, output.data(), static_cast<int>(output.size()),
        nullptr, 0, nullptr, nullptr);
    if (utf8Length <= 0) return;
    std::string utf8(static_cast<size_t>(utf8Length), '\0');
    if (WideCharToMultiByte(
            CP_UTF8, 0, output.data(), static_cast<int>(output.size()),
            utf8.data(), utf8Length, nullptr, nullptr) != utf8Length) {
        return;
    }

    HANDLE file = CreateFileW(
        path.c_str(), FILE_APPEND_DATA,
        FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE,
        nullptr, OPEN_ALWAYS, FILE_ATTRIBUTE_NORMAL, nullptr);
    if (file == INVALID_HANDLE_VALUE) return;
    DWORD written = 0;
    WriteFile(file, utf8.data(), static_cast<DWORD>(utf8.size()), &written,
              nullptr);
    CloseHandle(file);
}

}  // namespace nicencm::log
