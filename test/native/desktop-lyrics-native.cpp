#include "desktop_lyrics.h"

#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>

#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <string>

namespace {
void require(bool condition, const char* reason) {
    if (condition) return;
    std::fprintf(stderr, "desktop-lyrics-native failed: %s\n", reason);
    std::exit(1);
}
}  // namespace

int main() {
    using namespace nicencm::desktop_lyrics;

    uint8_t r = 0, g = 0, b = 0;
    require(parseHexColor("#1ed760", r, g, b) && r == 0x1e && g == 0xd7 && b == 0x60,
            "parse 6-digit hex color");
    require(parseHexColor("#f3a", r, g, b) && r == 0xff && g == 0x33 && b == 0xaa,
            "parse 3-digit hex color");
    require(parseHexColor("fa233bff", r, g, b) && r == 0xfa && g == 0x23 && b == 0x3b,
            "parse 8-digit hex color");
    require(!parseHexColor("xyz", r, g, b) && !parseHexColor("#12", r, g, b),
            "reject invalid hex colors");

    const auto words = parseWordTimings("0,2,1000,1500;2,3,1500,2200;bad;99,2,3000,3500;4,9,2200,2600", 6);
    require(words.size() == 3, "parse valid word timings and skip invalid/out-of-range");
    require(words[0].startChar == 0 && words[0].charCount == 2 && words[0].startMs == 1000 && words[0].endMs == 1500,
            "first word timing matches");
    require(words[1].startChar == 2 && words[1].charCount == 3 && words[1].startMs == 1500 && words[1].endMs == 2200,
            "second word timing matches");
    require(words[2].startChar == 4 && words[2].charCount == 2 && words[2].startMs == 2200 && words[2].endMs == 2600,
            "third word timing clamps charCount to text length");

    // Verify per-word float-up motion physics.
    const WordMotion beforeWord = computeWordMotion(1000, 1500, 950.0, 32.0f);
    require(beforeWord.fill == 0.0f && beforeWord.lift == 0.0f && beforeWord.glow == 0.0f,
            "unsung word rests at baseline with zero fill and glow");
    const WordMotion midWord = computeWordMotion(1000, 1500, 1250.0, 32.0f);
    require(midWord.fill > 0.45f && midWord.fill < 0.55f && midWord.lift > 2.0f && midWord.glow > 0.5f,
            "active singing word fills halfway, lifts upward, and glows");
    const WordMotion afterWord = computeWordMotion(1000, 1500, 2000.0, 32.0f);
    require(afterWord.fill == 1.0f && afterWord.lift > 2.0f && afterWord.lift < midWord.lift && afterWord.glow == 0.0f,
            "completed word settles at elevated baseline without active peak glow");
    // Short syllable keeps gliding smoothly past endMs instead of snapping.
    const WordMotion shortAtEnd = computeWordMotion(1000, 1080, 1080.0, 32.0f);
    const WordMotion shortSettled = computeWordMotion(1000, 1080, 1300.0, 32.0f);
    require(shortAtEnd.fill == 1.0f && shortAtEnd.lift > 0.5f && shortSettled.lift > shortAtEnd.lift * 0.7f,
            "short syllable glides smoothly into lifted state");
    // Held note boosts peak lift and bloom.
    const WordMotion heldMid = computeWordMotion(1000, 2200, 1600.0, 32.0f);
    require(heldMid.glow > midWord.glow && heldMid.lift > midWord.lift,
            "held syllable gets stronger upward peak and bloom");

    State show;
    show.owner = 1001;
    show.sequence = 1;
    show.visible = true;
    show.playing = true;
    show.positionMs = 1250;
    show.rateMilli = 1000;
    show.locked = false;
    show.fontSize = 32;
    show.translation = true;
    show.dualLine = true;
    show.hasTranslation = true;
    show.theme = "apple";
    show.scheme = "dark";
    show.accent = "#fa233b";
    show.mainText = L"\x6D4B\x8BD5\x6B4C\x8BCD\x6548\x679C";
    show.subText = L"Test subtitle line";
    show.words = words;
    require(update(show), "show desktop lyrics overlay window");

    // Stale sequence must be rejected.
    State stale = show;
    stale.sequence = 1;
    require(!update(stale), "reject duplicate/stale sequence");

    // Simulate real toolbar hover + click (Toggle) on THIS process's overlay window.
    struct FindCtx { DWORD pid; HWND hwnd; } findCtx{GetCurrentProcessId(), nullptr};
    EnumWindows([](HWND hwnd, LPARAM lParam) -> BOOL {
        auto* ctx = reinterpret_cast<FindCtx*>(lParam);
        DWORD pid = 0;
        GetWindowThreadProcessId(hwnd, &pid);
        if (pid != ctx->pid) return TRUE;
        wchar_t cls[64]{};
        if (GetClassNameW(hwnd, cls, 64) > 0 && wcscmp(cls, L"NiceNCMDesktopLyricsOverlayV1") == 0) {
            ctx->hwnd = hwnd;
            return FALSE;
        }
        return TRUE;
    }, reinterpret_cast<LPARAM>(&findCtx));
    const HWND overlay = findCtx.hwnd;
    require(overlay != nullptr, "find current process overlay window");
    RECT rc{};
    require(GetWindowRect(overlay, &rc), "read overlay rect");
    using GetDpiFn = UINT(WINAPI*)(HWND);
    const auto getDpi = reinterpret_cast<GetDpiFn>(GetProcAddress(GetModuleHandleW(L"user32.dll"), "GetDpiForWindow"));
    const float scale = getDpi ? static_cast<float>(getDpi(overlay)) / 96.0f : 1.0f;
    const float dipW = static_cast<float>(rc.right - rc.left) / scale;
    // Button 1 (Toggle) center in DIPs: totalW = 10*28 + 7*4 + 2*11 = 330, left = (dipW-330)/2, index 1 starts at left + 32.
    const int clickX = static_cast<int>(std::lround(((dipW - 330.0f) * 0.5f + 32.0f + 14.0f) * scale));
    const int clickY = static_cast<int>(std::lround(19.0f * scale));
    const LPARAM pt = MAKELPARAM(clickX, clickY);
    // Run the synthetic gesture in one dispatch on the overlay's UI thread.
    // Otherwise a real WM_MOUSELEAVE can cancel the press between test calls.
    static const auto original = reinterpret_cast<WNDPROC>(GetWindowLongPtrW(overlay, GWLP_WNDPROC));
    require(original != nullptr, "read overlay window procedure");
    WNDPROC gesture = [](HWND window, UINT message, WPARAM w, LPARAM l) -> LRESULT {
        if (message != WM_APP + 700) return CallWindowProcW(original, window, message, w, l);
        SendMessageW(window, WM_MOUSEMOVE, 0, l);
        SendMessageW(window, WM_TIMER, 1, 0);
        SendMessageW(window, WM_LBUTTONDOWN, MK_LBUTTON, l);
        SendMessageW(window, WM_LBUTTONUP, 0, l);
        return 1;
    };
    require(SetWindowLongPtrW(overlay, GWLP_WNDPROC, reinterpret_cast<LONG_PTR>(gesture)) != 0,
            "install test gesture on this process's overlay");
    require(SendMessageW(overlay, WM_APP + 700, 0, pt) == 1, "dispatch toolbar gesture");
    require(SetWindowLongPtrW(overlay, GWLP_WNDPROC, reinterpret_cast<LONG_PTR>(original)) != 0,
            "restore overlay window procedure");
    require(poll(1001) == R"({"action":"toggle"})", "toolbar button click dispatches command through ReleaseCapture");

    // Lock + Spotify light scheme + font size update.
    State locked = show;
    locked.sequence = 2;
    locked.locked = true;
    locked.fontSize = 38;
    locked.theme = "spotify";
    locked.scheme = "light";
    locked.accent = "#0d8a3f";
    locked.romaText = L"ce shi ge ci";
    require(update(locked), "update locked state, font size, and romanization");

    // YouTube Music dark theme update (verifies fallback luminous red accent when hex is empty).
    State yt = locked;
    yt.sequence = 3;
    yt.locked = false;
    yt.theme = "youtube";
    yt.scheme = "dark";
    yt.accent = "";
    require(update(yt), "update YouTube Music theme state with fallback accent");

    // Custom typography, active/base colors, stroke strength extremes (0% and 200%), and monitor reset.
    State custom = yt;
    custom.sequence = 4;
    custom.fontFamily = L"Segoe UI";
    custom.activeColor = "#ff9500";
    custom.baseColor = "#e0f2fe";
    custom.strokeStrength = 200;
    custom.resetPosition = true;
    require(update(custom), "update custom font, active/base colors, 200% stroke, and monitor reset");

    custom.sequence = 5;
    custom.fontFamily = L"";
    custom.activeColor = "";
    custom.baseColor = "";
    custom.strokeStrength = 0;
    custom.resetPosition = false;
    require(update(custom), "update zero-stroke and default typography fallback");

    // Hide cleanly.
    State hide;
    hide.owner = 1001;
    hide.sequence = 6;
    hide.visible = false;
    require(update(hide), "hide desktop lyrics overlay window");
    require(poll(1001) == R"({"inactive":true})", "poll reports inactive after hide");

    // Regression: locking lyrics in Apple Music, switching to Spotify (pagehide -> hide -> show locked),
    // must re-arm kTimerLockProbe so hovering reveals the unlock pill and clicking it unlocks.
    State amLocked = show;
    amLocked.owner = 2001;
    amLocked.sequence = 1;
    amLocked.visible = true;
    amLocked.locked = true;
    amLocked.theme = "apple";
    amLocked.scheme = "dark";
    require(update(amLocked), "show locked desktop lyrics in Apple Music theme");

    State amHide = amLocked;
    amHide.sequence = 2;
    amHide.visible = false;
    require(update(amHide), "hide desktop lyrics during theme switch");

    State spLocked = amLocked;
    spLocked.owner = 2002;
    spLocked.sequence = 1;
    spLocked.visible = true;
    spLocked.locked = true;
    spLocked.theme = "spotify";
    spLocked.scheme = "dark";
    require(update(spLocked), "re-show locked desktop lyrics after switching to Spotify theme");
    require((GetWindowLongPtrW(overlay, GWL_EXSTYLE) & WS_EX_TRANSPARENT) != 0,
            "overlay remains click-through while locked in Spotify theme");

    WNDPROC probeTimer = [](HWND window, UINT message, WPARAM w, LPARAM l) -> LRESULT {
        if (message == WM_APP + 701) {
            return KillTimer(window, 2) ? 1 : 0;
        }
        return CallWindowProcW(original, window, message, w, l);
    };
    require(SetWindowLongPtrW(overlay, GWLP_WNDPROC, reinterpret_cast<LONG_PTR>(probeTimer)) != 0,
            "install timer probe on overlay");
    const LRESULT lockProbeActive = SendMessageW(overlay, WM_APP + 701, 0, 0);
    require(SetWindowLongPtrW(overlay, GWLP_WNDPROC, reinterpret_cast<LONG_PTR>(original)) != 0,
            "restore overlay window procedure after timer probe");
    require(lockProbeActive == 1,
            "kTimerLockProbe must be re-armed after hide() when re-showing locked lyrics across themes");

    // Verify unlock pill window exists for this process and clicking it emits unlock command.
    struct FindUnlockCtx { DWORD pid; HWND hwnd; } unlockCtx{GetCurrentProcessId(), nullptr};
    EnumWindows([](HWND hwnd, LPARAM lParam) -> BOOL {
        auto* ctx = reinterpret_cast<FindUnlockCtx*>(lParam);
        DWORD pid = 0;
        GetWindowThreadProcessId(hwnd, &pid);
        if (pid != ctx->pid) return TRUE;
        wchar_t cls[64]{};
        if (GetClassNameW(hwnd, cls, 64) > 0 && wcscmp(cls, L"NiceNCMDesktopLyricsUnlockV1") == 0) {
            ctx->hwnd = hwnd;
            return FALSE;
        }
        return TRUE;
    }, reinterpret_cast<LPARAM>(&unlockCtx));
    require(unlockCtx.hwnd != nullptr, "find current process unlock pill window");
    SendMessageW(unlockCtx.hwnd, WM_LBUTTONUP, 0, 0);
    require(poll(2002) == R"({"action":"lock","value":false})",
            "unlock pill click dispatches unlock command in Spotify theme");
    require((GetWindowLongPtrW(overlay, GWL_EXSTYLE) & WS_EX_TRANSPARENT) == 0,
            "unlocking clears click-through extended style");

    resetForTest();
    std::puts("Native desktop lyrics fixtures: color/timing parsing, layered Direct2D render, lock toggle, cross-theme lock probe and clean hide passed");
    return 0;
}
