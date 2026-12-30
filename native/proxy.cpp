#include "proxy.h"

#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>
#include <wingdi.h>

#include <cstdio>
#include <cwchar>

#pragma warning(push)
#pragma warning(disable: 4273)  // exported by msimg32.def instead of dllexport

#include "log.h"

namespace nicencm::proxy {

HMODULE g_realModule = nullptr;

using AlphaBlendFn = BOOL(WINAPI*)(HDC, int, int, int, int, HDC, int, int, int,
                                   int, BLENDFUNCTION);
using DllInitializeFn = BOOL(WINAPI*)(HINSTANCE, DWORD);
using GradientFillFn = BOOL(WINAPI*)(HDC, PTRIVERTEX, ULONG, PVOID, ULONG,
                                     ULONG);
using TransparentBltFn = BOOL(WINAPI*)(HDC, int, int, int, int, HDC, int, int,
                                       int, int, UINT);
using VSetDdrawflagFn = void(WINAPI*)();

AlphaBlendFn g_alphaBlend = nullptr;
DllInitializeFn g_dllInitialize = nullptr;
GradientFillFn g_gradientFill = nullptr;
TransparentBltFn g_transparentBlt = nullptr;
VSetDdrawflagFn g_vSetDdrawflag = nullptr;

namespace {

template <typename T>
bool resolve(HMODULE module, const char* name, T& function) {
    const FARPROC address = GetProcAddress(module, name);
    if (address == nullptr) return false;
    function = reinterpret_cast<T>(address);
    return true;
}

}  // namespace

bool initialize() {
    if (g_realModule != nullptr) return true;

    wchar_t systemDirectory[MAX_PATH];
    const UINT directoryLength = GetSystemDirectoryW(
        systemDirectory, static_cast<UINT>(ARRAYSIZE(systemDirectory)));
    if (directoryLength == 0 ||
        directoryLength >= ARRAYSIZE(systemDirectory)) {
        return false;
    }

    wchar_t realPath[MAX_PATH];
    const int pathLength = _snwprintf_s(realPath, ARRAYSIZE(realPath), _TRUNCATE,
                                        L"%s\\msimg32.dll", systemDirectory);
    if (pathLength <= 0 || static_cast<size_t>(pathLength) >= ARRAYSIZE(realPath)) return false;

    HMODULE realModule = LoadLibraryW(realPath);
    if (realModule == nullptr) return false;

    // A same-named DLL already loaded from another directory must never be
    // mistaken for the real system DLL: that would recurse into our exports.
    HMODULE selfModule = nullptr;
    if (GetModuleHandleExW(
            GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS |
                GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT,
            reinterpret_cast<LPCWSTR>(&initialize), &selfModule) != 0 &&
        selfModule == realModule) {
        return false;
    }

    if (!resolve(realModule, "AlphaBlend", g_alphaBlend) ||
        !resolve(realModule, "DllInitialize", g_dllInitialize) ||
        !resolve(realModule, "GradientFill", g_gradientFill) ||
        !resolve(realModule, "TransparentBlt", g_transparentBlt) ||
        !resolve(realModule, "vSetDdrawflag", g_vSetDdrawflag)) {
        return false;
    }

    g_realModule = realModule;
    return true;
}

}  // namespace nicencm::proxy

// All five exports of the system msimg32.dll are forwarded below. They live in
// the global namespace and use the original signatures so existing importers
// continue to work after the DLL is placed next to cloudmusic.exe.

extern "C" BOOL WINAPI AlphaBlend(HDC hdcDest, int xDest, int yDest, int wDest,
                                  int hDest, HDC hdcSrc, int xSrc, int ySrc,
                                  int wSrc, int hSrc,
                                  BLENDFUNCTION blend) {
    const auto function = nicencm::proxy::g_alphaBlend;
    return function != nullptr
               ? function(hdcDest, xDest, yDest, wDest, hDest, hdcSrc, xSrc,
                          ySrc, wSrc, hSrc, blend)
               : FALSE;
}

extern "C" BOOL WINAPI DllInitialize(HINSTANCE instance, DWORD reason) {
    const auto function = nicencm::proxy::g_dllInitialize;
    return function != nullptr ? function(instance, reason) : FALSE;
}

extern "C" BOOL WINAPI GradientFill(HDC hdc, PTRIVERTEX vertex, ULONG vertexCount,
                                    PVOID mesh, ULONG meshCount, ULONG mode) {
    const auto function = nicencm::proxy::g_gradientFill;
    return function != nullptr
               ? function(hdc, vertex, vertexCount, mesh, meshCount, mode)
               : FALSE;
}

extern "C" BOOL WINAPI TransparentBlt(HDC hdcDest, int xOriginDest,
                                      int yOriginDest, int wDest, int hDest,
                                      HDC hdcSrc, int xOriginSrc, int yOriginSrc,
                                      int wSrc, int hSrc, UINT transparent) {
    const auto function = nicencm::proxy::g_transparentBlt;
    return function != nullptr
               ? function(hdcDest, xOriginDest, yOriginDest, wDest, hDest,
                          hdcSrc, xOriginSrc, yOriginSrc, wSrc, hSrc,
                          transparent)
               : FALSE;
}

extern "C" void WINAPI vSetDdrawflag() {
    const auto function = nicencm::proxy::g_vSetDdrawflag;
    if (function != nullptr) function();
}

#pragma warning(pop)
