#include "window_frame.h"

#include <dwmapi.h>

#include <cstdio>
#include <cstdlib>
#include <string>
#include <thread>

namespace {
void require(bool condition, const char* reason) {
    if (condition) return;
    std::fprintf(stderr, "%s\n", reason);
    std::exit(1);
}

bool send(std::uint64_t page, int revision, const char* action) {
    return nicencm::window_frame::setCorners(std::to_string(page) + " " + std::to_string(revision) + " " + action);
}

bool sendFromWorker(std::uint64_t page, int revision, const char* action) {
    const HANDLE finished = CreateEventW(nullptr, TRUE, FALSE, nullptr);
    require(finished != nullptr, "create worker completion event");
    bool ok = false;
    std::thread worker([&] { ok = send(page, revision, action); SetEvent(finished); });
    DWORD wait;
    while ((wait = MsgWaitForMultipleObjects(1, &finished, FALSE, 3000, QS_ALLINPUT)) == WAIT_OBJECT_0 + 1) {
        MSG message{};
        while (PeekMessageW(&message, nullptr, 0, 0, PM_REMOVE)) DispatchMessageW(&message);
    }
    require(wait == WAIT_OBJECT_0, "native window messages must not stall the bridge worker");
    worker.join();
    CloseHandle(finished);
    return ok;
}

HWND createWindow(int width, int height, const wchar_t* type = L"STATIC") {
    const HWND window = CreateWindowExW(0, type, L"NiceNCM region fixture", WS_POPUP,
                                        30, 30, width, height, nullptr, nullptr, GetModuleHandleW(nullptr), nullptr);
    require(window != nullptr, "fixture needs a private hidden Win32 window");
    return window;
}

bool supportsDwmCorners(HWND window) {
    BOOL enabled = FALSE;
    if (FAILED(DwmIsCompositionEnabled(&enabled)) || !enabled) return false;
    DWORD preference{};
    return SUCCEEDED(DwmGetWindowAttribute(window, DWMWA_WINDOW_CORNER_PREFERENCE,
                                           &preference, sizeof(preference)));
}

void corners(HWND window, int width, int height, bool rounded) {
    const HRGN region = CreateRectRgn(0, 0, 0, 0);
    require(region != nullptr, "read buffer");
    const int kind = GetWindowRgn(window, region);
    if (supportsDwmCorners(window)) {
        DWORD preference{};
        require(SUCCEEDED(DwmGetWindowAttribute(window, DWMWA_WINDOW_CORNER_PREFERENCE,
                                                &preference, sizeof(preference))),
                "read DWM corner preference");
        require(kind == ERROR, "Windows 11 DWM corners must not install a jagged GDI window region");
        require(preference == static_cast<DWORD>(rounded ? DWMWCP_ROUND : DWMWCP_DEFAULT),
                rounded ? "expected Windows 11 DWM anti-aliased rounded corners"
                        : "expected original DWM corner preference");
        DeleteObject(region);
        return;
    }
    if (rounded) {
        require(kind != ERROR, "expected an actual Win32 window clip");
        require(!PtInRegion(region, 0, 0) && !PtInRegion(region, width - 1, 0) &&
                !PtInRegion(region, 0, height - 1) && !PtInRegion(region, width - 1, height - 1),
                "all four corner pixels must reveal the desktop, not the WebView background");
        const bool sides = PtInRegion(region, width / 2, 0) && PtInRegion(region, 0, height / 2) &&
                           PtInRegion(region, width - 1, height / 2) && PtInRegion(region, width / 2, height - 1);
        if (!sides) {
            RECT area{}, outline{};
            GetWindowRect(window, &area);
            GetRgnBox(region, &outline);
            std::fprintf(stderr, "expected %dx%d, HWND dimensions %ldx%ld, GDI extents [%ld,%ld,%ld,%ld]\n",
                         width, height, area.right - area.left, area.bottom - area.top,
                         outline.left, outline.top, outline.right, outline.bottom);
        }
        require(sides, "the outside clip must keep the sides and the resized width/height");
    } else {
        require(kind == ERROR, "expected the original unmodified full frame");
    }
    DeleteObject(region);
}
}  // namespace

int main() {
    using nicencm::window_frame::bind;
    using nicencm::window_frame::setCorners;
    const std::string theme = nicencm::window_frame::systemTheme();
    require(theme.empty() || theme == "light" || theme == "dark", "read valid Windows system theme");
    const HWND window = createWindow(320, 200);
    const HWND other = createWindow(360, 240);
    const HWND child = CreateWindowExW(0, L"STATIC", L"CEF child", WS_CHILD,
                                       0, 0, 100, 80, window, nullptr, GetModuleHandleW(nullptr), nullptr);
    require(child != nullptr, "create CEF child fixture");
    const auto page = bind(child);
    require(page != 0 && !bind(nullptr), "bind CEF child to its top-level parent only");
    const HWND mini = CreateWindowExW(WS_EX_APPWINDOW, L"STATIC", L"Mini", WS_POPUP,
        0, 0, 100, 80, window, nullptr, GetModuleHandleW(nullptr), nullptr);
    require(mini && GetWindow(mini, GW_OWNER) == window, "create owned mini fixture");
    nicencm::window_frame::detachMini(mini);
    require(!GetWindow(mini, GW_OWNER), "mini has independent visibility");
    ShowWindow(mini, SW_SHOWNOACTIVATE);
    ShowWindow(window, SW_MINIMIZE);
    require(IsIconic(window) && IsWindowVisible(mini), "minimizing main keeps mini visible");
    ShowWindow(window, SW_RESTORE);
    ShowWindow(window, SW_HIDE);
    DestroyWindow(mini);
    nicencm::window_frame::watchTray(child);
    require(!GetPropW(window, L"NiceNCM.Tray.Popup"), "main window cannot be promoted as a tray popup");
    const HWND menu = createWindow(168, 236, L"BUTTON");
    const HWND cover = createWindow(260, 210, L"BUTTON");
    nicencm::window_frame::watchTray(menu);
    SetWindowPos(menu, HWND_TOP, 320, 150, 0, 0, SWP_SHOWWINDOW | SWP_NOSIZE | SWP_NOACTIVATE);
    auto pump = [](int ms) {
        const auto until = GetTickCount64() + ms;
        while (GetTickCount64() < until) {
            MSG msg{};
            while (PeekMessageW(&msg, nullptr, 0, 0, PM_REMOVE)) DispatchMessageW(&msg);
            Sleep(2);
        }
    };
    pump(55);
    require(GetWindowLongPtrW(menu, GWL_EXSTYLE) & WS_EX_TOPMOST, "visible menu is promoted");
    SetWindowPos(cover, HWND_TOPMOST, 240, 300, 0, 0, SWP_SHOWWINDOW | SWP_NOSIZE | SWP_NOACTIVATE);
    require(WindowFromPoint({340, 330}) == cover, "fixture must intercept menu clicks");
    pump(150);
    RECT popupRect{}, coverRect{}, overlap{};
    GetWindowRect(menu, &popupRect);
    GetWindowRect(cover, &coverRect);
    require(!IntersectRect(&overlap, &popupRect, &coverRect), "higher topmost flyout cannot intercept menu clicks");
    DestroyWindow(cover);
    DestroyWindow(menu);
    require(!setCorners("12 1 arbitrary") && !setCorners("1 1 round 640 800") &&
            !setCorners("0 1 round") && !send(page + 1, 1, "round"), "reject arbitrary payloads and other pages");
    require(send(page, 1, "restore"), "original startup leaves native frame unchanged");
    corners(window, 320, 200, false);

    require(sendFromWorker(page, 2, "round"), "enable Spotify corners from the bridge worker");
    corners(window, 320, 200, true);
    corners(other, 360, 240, false);
    const auto style = GetWindowLongPtrW(window, GWL_STYLE);
    RECT original{}, updated{};
    GetWindowRect(window, &original);
    require(SetWindowPos(window, nullptr, 0, 0, 500, 300, SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE),
            "resize the private fixture");
    require(sendFromWorker(page, 3, "round"), "recompute the clip after resize");
    corners(window, 500, 300, true);
    GetWindowRect(window, &updated);
    require(original.left == updated.left && original.top == updated.top && style == GetWindowLongPtrW(window, GWL_STYLE),
            "must not move the window or change its styles");

    SetWindowLongPtrW(window, GWL_STYLE, style | WS_MAXIMIZE);
    require(IsZoomed(window) && send(page, 4, "round"), "native maximize independently blocks rounding");
    corners(window, 500, 300, false);
    SetWindowLongPtrW(window, GWL_STYLE, style);
    require(send(page, 5, "round"), "round again when restored");
    corners(window, 500, 300, true);

    MONITORINFO monitor{};
    monitor.cbSize = sizeof(monitor);
    require(GetMonitorInfoW(MonitorFromWindow(window, MONITOR_DEFAULTTONEAREST), &monitor), "read fixture monitor");
    const RECT screen = monitor.rcMonitor;
    require(SetWindowPos(window, nullptr, screen.left, screen.top, screen.right - screen.left, screen.bottom - screen.top,
                         SWP_NOZORDER | SWP_NOACTIVATE), "simulate full screen on a hidden fixture");
    require(SetWindowRgn(window, CreateRoundRectRgn(0, 0, 500, 300, 8, 8), FALSE),
            "simulate CEF keeping the normal window clip during fullscreen");
    require(send(page, 6, "round"), "fullscreen geometry independently blocks rounding");
    corners(window, 0, 0, false);
    require(SetWindowRgn(window, CreateRectRgn(0, 0, 500, 300), FALSE), "late host clip");
    nicencm::window_frame::refreshFullscreen(window);
    corners(window, 0, 0, false);
    require(SetWindowPos(window, nullptr, original.left, original.top, 500, 300,
                         SWP_NOZORDER | SWP_NOACTIVATE), "restore from full screen");

    HRGN custom = CreateRectRgn(2, 1, 498, 299);
    require(custom && SetWindowRgn(window, custom, FALSE), "set host's own window region");
    require(send(page, 7, "round"), "combine with host region");
    const auto replacement = bind(child);
    require(replacement != page && !send(page, 9, "round"), "reject stale pre-navigation frame requests");
    require(send(replacement, 2, "restore") && !send(replacement, 1, "round"), "Original restores host clip and rejects delayed resize");
    HRGN actual = CreateRectRgn(0, 0, 0, 0), expected = CreateRectRgn(2, 1, 498, 299);
    require(actual && expected && GetWindowRgn(window, actual) != ERROR && EqualRgn(actual, expected),
            "original custom region must be restored exactly");
    DeleteObject(actual);
    DeleteObject(expected);

    require(SetWindowRgn(window, nullptr, FALSE) && send(replacement, 3, "round"), "return to Spotify");
    HRGN changed = CreateRectRgn(4, 3, 496, 297);
    actual = CreateRectRgn(0, 0, 0, 0);
    expected = CreateRectRgn(4, 3, 496, 297);
    require(changed && actual && expected && SetWindowRgn(window, changed, FALSE), "host updates while Spotify is mounted");
    require(send(replacement, 4, "restore") && GetWindowRgn(window, actual) != ERROR && EqualRgn(actual, expected),
            "must not undo a newer host-owned clip");
    DeleteObject(actual);
    DeleteObject(expected);

    HRGN initialHost = CreateRectRgn(0, 0, 500, 300);
    require(initialHost && SetWindowRgn(window, initialHost, FALSE), "host installs initial-size clip");
    require(send(replacement, 5, "round"), "round over initial host clip");
    require(SetWindowPos(window, nullptr, 0, 0, 700, 420, SWP_NOMOVE | SWP_NOZORDER | SWP_NOACTIVATE),
            "enlarge window after capturing host clip");
    require(send(replacement, 6, "round"), "re-round resized window without clamping to stale host clip");
    corners(window, 700, 420, true);
    require(send(replacement, 7, "restore"), "restore resized window drops stale smaller host clip");
    corners(window, 700, 420, false);

    if (supportsDwmCorners(window)) {
        require(send(replacement, 8, "round"), "re-enable DWM rounded corners");
        const DWORD square = DWMWCP_DONOTROUND;
        require(SUCCEEDED(DwmSetWindowAttribute(window, DWMWA_WINDOW_CORNER_PREFERENCE, &square, sizeof(square))),
                "simulate external fullscreen frame squaring corners");
        require(send(replacement, 9, "restore"), "restore must not undo external DWM corner override");
        DWORD currentPref{};
        require(SUCCEEDED(DwmGetWindowAttribute(window, DWMWA_WINDOW_CORNER_PREFERENCE, &currentPref, sizeof(currentPref))) &&
                currentPref == static_cast<DWORD>(DWMWCP_DONOTROUND),
                "external DWMWCP_DONOTROUND must remain intact");
        const DWORD reset = DWMWCP_DEFAULT;
        DwmSetWindowAttribute(window, DWMWA_WINDOW_CORNER_PREFERENCE, &reset, sizeof(reset));
    }

    DestroyWindow(window);
    DestroyWindow(other);
    std::puts("Native window frame fixtures: all four corners, resize, maximize, fullscreen and original restoration passed");
}
