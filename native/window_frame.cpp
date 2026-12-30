#include "window_frame.h"

#include <dwmapi.h>

#include <algorithm>
#include <charconv>
#include <memory>
#include <mutex>
#include <type_traits>
#include <utility>

namespace nicencm::window_frame {
namespace {

constexpr wchar_t kWindowIdentity[] = L"NiceNCM.WindowCorners.Identity.v1";
constexpr int kRadius = 12;  // At 96 DPI.

struct Target {
    HWND window{};
    HANDLE identity{};
};
struct Binding {
    Target target;
    std::uint64_t page{}, sequence{};
};
std::mutex g_bindingMutex;
Binding g_binding;
UINT_PTR g_generation{};

bool ownedTopLevel(HWND window) {
    DWORD process{};
    return window && GetWindowThreadProcessId(window, &process) && process == GetCurrentProcessId() &&
           GetAncestor(window, GA_ROOT) == window && !GetWindow(window, GW_OWNER);
}

bool valid(const Target& target) {
    return target.identity && ownedTopLevel(target.window) &&
           GetPropW(target.window, kWindowIdentity) == target.identity;
}

bool same(const Target& left, const Target& right) {
    return left.window == right.window && left.identity == right.identity;
}

struct DeleteRegion {
    void operator()(HRGN region) const { DeleteObject(region); }
};
using Region = std::unique_ptr<std::remove_pointer_t<HRGN>, DeleteRegion>;

Region emptyRegion() { return Region(CreateRectRgn(0, 0, 0, 0)); }

bool readRegion(HWND window, Region& region) {
    region = emptyRegion();
    if (!region) return false;
    // No explicit region is the normal case for a rectangular Win32 window.
    if (GetWindowRgn(window, region.get()) == ERROR) region.reset();
    return true;
}

struct Shape {
    Target target;
    Region original;
    SIZE originalSize{};
    Region applied;
    bool dwmActive{};
    bool dwmBorderHidden{};
    bool clearedRegion{};
    DWORD originalDwm{};
    DWORD appliedDwm{};
};
std::mutex g_shapeMutex;
Shape g_shape;

bool dwmCompositionEnabled() {
    BOOL enabled = FALSE;
    return SUCCEEDED(DwmIsCompositionEnabled(&enabled)) && enabled;
}

bool restore() {
    if (!g_shape.applied && !g_shape.dwmActive && !g_shape.dwmBorderHidden && !g_shape.clearedRegion) return true;
    if (valid(g_shape.target)) {
        const auto window = g_shape.target.window;
        if (g_shape.dwmBorderHidden) {
            const COLORREF defaultBorder = DWMWA_COLOR_DEFAULT;
            DwmSetWindowAttribute(window, DWMWA_BORDER_COLOR,
                                  &defaultBorder, sizeof(defaultBorder));
        }
        if (g_shape.dwmActive) {
            DWORD currentPref{};
            if (SUCCEEDED(DwmGetWindowAttribute(window, DWMWA_WINDOW_CORNER_PREFERENCE,
                                                &currentPref, sizeof(currentPref))) &&
                currentPref == g_shape.appliedDwm &&
                g_shape.originalDwm != g_shape.appliedDwm) {
                DwmSetWindowAttribute(window, DWMWA_WINDOW_CORNER_PREFERENCE,
                                      &g_shape.originalDwm, sizeof(g_shape.originalDwm));
            }
        }
        if (g_shape.applied || g_shape.clearedRegion) {
            Region current;
            if (!readRegion(window, current)) return false;
            // Don't overwrite a newer clip installed by the host.
            const bool ours = g_shape.applied
                ? (current && EqualRgn(current.get(), g_shape.applied.get()))
                : !current;
            if (ours) {
                HRGN replacement = nullptr;
                if (g_shape.original) {
                    RECT bounds{};
                    if (GetWindowRect(window, &bounds) &&
                        bounds.right - bounds.left == g_shape.originalSize.cx &&
                        bounds.bottom - bounds.top == g_shape.originalSize.cy) {
                        replacement = g_shape.original.get();
                    }
                }
                if (replacement || g_shape.applied) {
                    if (!SetWindowRgn(window, replacement, TRUE)) return false;
                    if (replacement) g_shape.original.release();  // The system owns a region passed successfully.
                }
            }
        }
    }
    g_shape = {};
    return true;
}

struct WindowDpi {
    using GetContext = decltype(&GetWindowDpiAwarenessContext);
    using SetContext = decltype(&SetThreadDpiAwarenessContext);
    using GetDpi = decltype(&GetDpiForWindow);

    const HMODULE user32 = GetModuleHandleW(L"user32.dll");
    const GetContext getContext = reinterpret_cast<GetContext>(GetProcAddress(user32, "GetWindowDpiAwarenessContext"));
    const SetContext setContext = reinterpret_cast<SetContext>(GetProcAddress(user32, "SetThreadDpiAwarenessContext"));
    const GetDpi getDpi = reinterpret_cast<GetDpi>(GetProcAddress(user32, "GetDpiForWindow"));
    DPI_AWARENESS_CONTEXT previous{};
    int dpi{96};

    explicit WindowDpi(HWND window) {
        // Older systems can still load the DLL and use the unscaled region.
        if (getContext && setContext) {
            const auto context = getContext(window);
            if (context) previous = setContext(context);
        }
        if (getDpi) {
            if (const auto current = getDpi(window)) dpi = static_cast<int>(current);
        }
    }
    ~WindowDpi() { if (previous) setContext(previous); }
};

bool viewportCoversMonitor(HWND window, const RECT& bounds) {
    MONITORINFO monitor{};
    monitor.cbSize = sizeof(monitor);
    if (!GetMonitorInfoW(MonitorFromWindow(window, MONITOR_DEFAULTTONULL), &monitor)) return false;
    const auto& screen = monitor.rcMonitor;
    return bounds.left <= screen.left && bounds.top <= screen.top &&
           bounds.right >= screen.right && bounds.bottom >= screen.bottom;
}

// CEF can retain the host's normal-size clip when the browser expands to the
// monitor. Restoring that clip verbatim would still hide the right and bottom.
bool unclipFullscreen(HWND window, const RECT& bounds) {
    if (!restore()) return false;
    RECT clip{};
    if (GetWindowRgnBox(window, &clip) == ERROR) return true;
    if (clip.left <= 0 && clip.top <= 0 && clip.right >= bounds.right - bounds.left &&
        clip.bottom >= bounds.bottom - bounds.top) return true;
    return SetWindowRgn(window, nullptr, TRUE) != 0;
}

// Prefer Windows 11 DWM anti-aliased rounded corners over a 1-bit GDI region.
bool applyDwmCorners(const Target& target, int width, int height) {
    if (!dwmCompositionEnabled()) return false;
    const auto window = target.window;
    DWORD currentPref{};
    if (FAILED(DwmGetWindowAttribute(window, DWMWA_WINDOW_CORNER_PREFERENCE,
                                     &currentPref, sizeof(currentPref)))) {
        return false;
    }
    Region current;
    if (!readRegion(window, current)) return false;

    const DWORD desired = DWMWCP_ROUND;
    if (currentPref != desired &&
        FAILED(DwmSetWindowAttribute(window, DWMWA_WINDOW_CORNER_PREFERENCE,
                                     &desired, sizeof(desired)))) {
        return false;
    }

    // Any GDI window region disables or cuts inside DWM's smooth rounded corners.
    const bool oursApplied = current && g_shape.applied && EqualRgn(current.get(), g_shape.applied.get());
    const bool oursCleared = !current && g_shape.clearedRegion;
    const bool keepOriginal = (oursApplied || oursCleared) && g_shape.original &&
        g_shape.originalSize.cx == width && g_shape.originalSize.cy == height;
    if (current) {
        if (!SetWindowRgn(window, nullptr, TRUE)) return false;
        if (!oursApplied) {
            g_shape.original = std::move(current);
            g_shape.originalSize = SIZE{width, height};
        } else if (!keepOriginal) {
            g_shape.original.reset();
            g_shape.originalSize = {};
        }
        g_shape.applied.reset();
        g_shape.clearedRegion = true;
    } else if (!keepOriginal) {
        g_shape.original.reset();
        g_shape.originalSize = {};
    }

    if (!g_shape.dwmActive) g_shape.originalDwm = currentPref;
    g_shape.appliedDwm = desired;
    g_shape.dwmActive = true;
    const COLORREF noBorder = DWMWA_COLOR_NONE;
    if (SUCCEEDED(DwmSetWindowAttribute(window, DWMWA_BORDER_COLOR,
                                        &noBorder, sizeof(noBorder)))) {
        g_shape.dwmBorderHidden = true;
    }
    g_shape.target = target;
    return true;
}

bool render(const Target& target, bool round) {
    if ((g_shape.applied || g_shape.dwmActive || g_shape.dwmBorderHidden || g_shape.clearedRegion) &&
        !same(target, g_shape.target) && !restore()) return false;
    if (!valid(target)) return false;
    const auto window = target.window;
    const WindowDpi dpiScope(window);
    if (IsIconic(window)) return restore();

    RECT bounds{};
    if (!GetWindowRect(window, &bounds)) return false;
    if (viewportCoversMonitor(window, bounds)) return unclipFullscreen(window, bounds);
    if (!round || IsZoomed(window)) return restore();

    const int width = bounds.right - bounds.left, height = bounds.bottom - bounds.top;
    const int diameter = MulDiv(kRadius * 2, dpiScope.dpi, 96);
    if (width <= diameter || height <= diameter) return restore();  // Includes the 32px startup shell at high DPI.

    if (applyDwmCorners(target, width, height)) return true;

    Region current;
    if (!readRegion(window, current)) return false;
    const bool ours = current && g_shape.applied && EqualRgn(current.get(), g_shape.applied.get());
    const bool keepOriginal = !ours || (g_shape.original &&
        g_shape.originalSize.cx == width && g_shape.originalSize.cy == height);
    const HRGN original = ours ? (keepOriginal ? g_shape.original.get() : nullptr) : current.get();
    // GDI excludes the right and bottom arcs' outer pixel. Include that pixel
    // so the middle of every side still touches the true window boundary.
    Region next(CreateRoundRectRgn(0, 0, width + 1, height + 1, diameter, diameter));
    if (!next) return false;
    if (original) {
        const int type = CombineRgn(next.get(), next.get(), original, RGN_AND);
        if (type == ERROR || type == NULLREGION) return false;
    }
    if (current && EqualRgn(current.get(), next.get())) return true;

    auto copy = emptyRegion();
    if (!copy || CombineRgn(copy.get(), next.get(), nullptr, RGN_COPY) == ERROR) return false;
    if (!SetWindowRgn(window, next.get(), TRUE)) return false;
    next.release();
    if (!ours) {
        g_shape.original = std::move(current);
        g_shape.originalSize = g_shape.original ? SIZE{width, height} : SIZE{};
    } else if (!keepOriginal) {
        g_shape.original.reset();
        g_shape.originalSize = {};
    }
    g_shape.target = target;
    g_shape.applied = std::move(copy);
    return true;
}

constexpr wchar_t kTrayIdentity[] = L"NiceNCM.Tray.Popup";
struct TrayWatch {
    HWND window{};
    UINT_PTR timer{};
    ULONGLONG deadline{}, raised{};
};
thread_local TrayWatch tray;

void endWatch() {
    if (!tray.timer) return;
    KillTimer(nullptr, tray.timer);
    if (GetPropW(tray.window, kTrayIdentity) == reinterpret_cast<HANDLE>(tray.timer))
        RemovePropW(tray.window, kTrayIdentity);
    tray = {};
}

// Explorer can keep the overflow flyout in a higher band even than HWND_TOPMOST.
// Leave the click anchor intact unless the shell actually intercepts menu clicks.
void avoidOcclusion(HWND menu) {
    const WindowDpi scope(menu);
    RECT box{};
    if (!GetWindowRect(menu, &box)) return;
    const LONG gap = MulDiv(6, scope.dpi, 96);
    const LONG width = box.right - box.left, height = box.bottom - box.top;
    for (LONG x : {box.left + gap, box.left + width / 2, box.right - gap}) {
        for (LONG y : {box.bottom - gap, box.top + height / 2, box.top + gap}) {
            HWND cover = GetAncestor(WindowFromPoint({x, y}), GA_ROOT);
            if (!cover || cover == menu) continue;
            RECT panel{};
            MONITORINFO info{};
            info.cbSize = sizeof(info);
            if (!GetWindowRect(cover, &panel) ||
                !GetMonitorInfoW(MonitorFromWindow(menu, MONITOR_DEFAULTTONEAREST), &info)) continue;
            const auto& work = info.rcWork;
            LONG left = box.left, top = box.top;
            if (panel.top - height - gap >= work.top) top = panel.top - height - gap;
            else if (panel.left - width - gap >= work.left) left = panel.left - width - gap;
            else if (panel.right + width + gap <= work.right) left = panel.right + gap;
            else if (panel.bottom + height + gap <= work.bottom) top = panel.bottom + gap;
            else continue;
            SetWindowPos(menu, HWND_TOPMOST, left, top, 0, 0, SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER);
            return;
        }
    }
}

void CALLBACK checkTray(HWND, UINT, UINT_PTR timer, DWORD) {
    if (timer != tray.timer) return;
    const auto now = GetTickCount64();
    const auto menu = tray.window;
    if (now >= tray.deadline || GetPropW(menu, kTrayIdentity) != reinterpret_cast<HANDLE>(timer) ||
        GetPropW(menu, kWindowIdentity)) return endWatch();
    if (!IsWindowVisible(menu)) {
        if (tray.raised) endWatch();
        return;
    }
    if (!tray.raised) {
        tray.raised = now;
        SetWindowPos(menu, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOSIZE | SWP_NOMOVE | SWP_NOOWNERZORDER);
        SetForegroundWindow(menu);
    } else if (now - tray.raised >= 80) {
        endWatch();
        avoidOcclusion(menu);
    }
}

bool readNumber(std::string_view& text, std::uint64_t& value) {
    const auto end = text.find(' ');
    if (end == std::string_view::npos || end == 0) return false;
    const char* stop = text.data() + end;
    const auto parsed = std::from_chars(text.data(), stop, value);
    if (parsed.ec != std::errc{} || parsed.ptr != stop || value == 0) return false;
    text.remove_prefix(end + 1);
    return true;
}

}  // namespace

void refreshFullscreen(HWND window) {
    std::lock_guard shapeLock(g_shapeMutex);
    {
        std::lock_guard bindingLock(g_bindingMutex);
        if (window != g_binding.target.window || !valid(g_binding.target)) return;
    }
    const WindowDpi dpiScope(window);
    RECT bounds{};
    if (GetWindowRect(window, &bounds) && viewportCoversMonitor(window, bounds))
        unclipFullscreen(window, bounds);
}

void detachMini(HWND browserWindow) {
    // Windows hides owned popups on minimize, even with a separate taskbar button.
    const HWND mini = browserWindow ? GetAncestor(browserWindow, GA_ROOT) : nullptr;
    DWORD pid{};
    if (!mini || !GetWindowThreadProcessId(mini, &pid) || pid != GetCurrentProcessId() ||
        GetPropW(mini, kWindowIdentity) || (GetWindowLongPtrW(mini, GWL_STYLE) & WS_CHILD)) return;
    const HWND owner = GetWindow(mini, GW_OWNER);
    if (!owner || !GetWindowThreadProcessId(owner, &pid) || pid != GetCurrentProcessId()) return;
    SetWindowLongPtrW(mini, GWLP_HWNDPARENT, 0);
    if (dwmCompositionEnabled()) {
        const COLORREF noBorder = DWMWA_COLOR_NONE;
        DwmSetWindowAttribute(mini, DWMWA_BORDER_COLOR, &noBorder, sizeof(noBorder));
    }
}

void watchTray(HWND browserWindow) {
    // CEF's UI thread pumps the timer. Never promote the main music window.
    endWatch();
    HWND menu = browserWindow ? GetAncestor(browserWindow, GA_ROOT) : nullptr;
    DWORD pid{};
    if (!menu || !GetWindowThreadProcessId(menu, &pid) || pid != GetCurrentProcessId() ||
        GetPropW(menu, kWindowIdentity)) return;
    const auto timer = SetTimer(nullptr, 0, 20, checkTray);
    if (!timer) return;
    tray = {menu, timer, GetTickCount64() + 2500, 0};
    if (!SetPropW(menu, kTrayIdentity, reinterpret_cast<HANDLE>(timer))) endWatch();
}

std::uint64_t bind(HWND browserWindow) {
    const auto window = browserWindow ? GetAncestor(browserWindow, GA_ROOT) : nullptr;
    if (!ownedTopLevel(window)) return 0;

    std::lock_guard lock(g_bindingMutex);
    auto identity = GetPropW(window, kWindowIdentity);
    const auto page = ++g_generation;
    if (!identity) {
        identity = reinterpret_cast<HANDLE>(page);
        if (!SetPropW(window, kWindowIdentity, identity)) return 0;
    }
    g_binding = {{window, identity}, page, 0};
    return page;
}

bool setCorners(std::string_view request) {
    std::uint64_t page{}, sequence{};
    if (request.size() > 56 || !readNumber(request, page) || !readNumber(request, sequence) ||
        (request != "round" && request != "restore")) return false;

    std::lock_guard shapeLock(g_shapeMutex);
    Target target;
    {
        std::lock_guard bindingLock(g_bindingMutex);
        if (g_binding.page != page || g_binding.sequence >= sequence) return false;
        g_binding.sequence = sequence;
        target = g_binding.target;
    }
    return render(target, request == "round");
}

const char* systemTheme() {
    DWORD value = 0;
    DWORD size = sizeof(value);
    const LSTATUS status = RegGetValueW(
        HKEY_CURRENT_USER,
        L"Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize",
        L"AppsUseLightTheme",
        RRF_RT_REG_DWORD,
        nullptr,
        &value,
        &size);
    if (status != ERROR_SUCCESS || size != sizeof(value)) return "";
    return value != 0 ? "light" : "dark";
}

}  // namespace nicencm::window_frame
