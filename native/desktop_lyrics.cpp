#include "desktop_lyrics.h"
#include "desktop_lyrics_model.h"
#include "desktop_lyrics_render.h"
#include "log.h"

#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#include <windowsx.h>
#include <d2d1.h>
#include <dwrite.h>
#include <wrl/client.h>

#include <algorithm>
#include <charconv>
#include <chrono>
#include <cmath>
#include <condition_variable>
#include <cstring>
#include <deque>
#include <future>
#include <memory>
#include <mutex>
#include <string_view>
#include <thread>
#include <vector>

namespace nicencm::desktop_lyrics {
namespace {

using Microsoft::WRL::ComPtr;
using Clock = std::chrono::steady_clock;
using namespace std::chrono_literals;
using namespace nicencm::desktop_lyrics::detail;

constexpr wchar_t kMainClassName[] = L"NiceNCMDesktopLyricsOverlayV1";
constexpr wchar_t kUnlockClassName[] = L"NiceNCMDesktopLyricsUnlockV1";
constexpr UINT kMsgApplyState = WM_APP + 101;
constexpr UINT kMsgShutdownTest = WM_APP + 102;

constexpr UINT_PTR kTimerFrame = 1;
constexpr UINT_PTR kTimerLockProbe = 2;
constexpr UINT_PTR kTimerWatchdog = 3;

constexpr float kDefaultWidthDip = 820.0f;
constexpr float kToolbarHeightDip = 36.0f;
constexpr float kToolbarPillRadiusDip = 16.0f;
constexpr float kUnlockWidthDip = 92.0f;
constexpr float kUnlockHeightDip = 32.0f;

constexpr int kMinFontSize = 20;
constexpr int kMaxFontSize = 52;

struct Work {
    State state;
    std::promise<bool> done;
};

struct Bridge {
    std::mutex mutex;
    std::condition_variable outgoing;
    std::condition_variable readyCv;
    std::deque<std::shared_ptr<Work>> jobs;
    std::deque<std::string> commands;
    long long owner{};
    bool active{};
    Clock::time_point lastSeen{};
    bool waiting{};
    DWORD threadId{};
    HWND mainHwnd{};
    bool threadStarted{};
};

Bridge& bridge() {
    // Process-lifetime storage avoids COM/thread teardown under loader lock.
    static auto* instance = new Bridge;
    return *instance;
}

void pushCommand(const std::string& json) noexcept {
    try {
        auto& b = bridge();
        std::lock_guard lock(b.mutex);
        if (!b.active) return;
        if (b.commands.size() >= 24) b.commands.pop_front();
        b.commands.push_back(json);
        b.outgoing.notify_all();
    } catch (...) {}
}

class OverlayWindow {
public:
    bool init() {
        HRESULT hr = D2D1CreateFactory(D2D1_FACTORY_TYPE_SINGLE_THREADED, d2dFactory_.GetAddressOf());
        if (FAILED(hr)) return false;
        hr = DWriteCreateFactory(DWRITE_FACTORY_TYPE_SHARED, __uuidof(IDWriteFactory),
                                 reinterpret_cast<IUnknown**>(dwriteFactory_.GetAddressOf()));
        if (FAILED(hr)) return false;
        if (!createRenderTarget()) return false;

        HINSTANCE instance = GetModuleHandleW(nullptr);
        WNDCLASSEXW wc{};
        wc.cbSize = sizeof(wc);
        wc.style = CS_DBLCLKS;
        wc.lpfnWndProc = MainWndProc;
        wc.hInstance = instance;
        wc.hCursor = LoadCursorW(nullptr, IDC_ARROW);
        wc.lpszClassName = kMainClassName;
        RegisterClassExW(&wc);

        WNDCLASSEXW uwc{};
        uwc.cbSize = sizeof(uwc);
        uwc.lpfnWndProc = UnlockWndProc;
        uwc.hInstance = instance;
        uwc.hCursor = LoadCursorW(nullptr, IDC_HAND);
        uwc.lpszClassName = kUnlockClassName;
        RegisterClassExW(&uwc);

        hwnd_ = CreateWindowExW(
            WS_EX_LAYERED | WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE,
            kMainClassName, L"NiceNCM Desktop Lyrics", WS_POPUP,
            0, 0, 1, 1, nullptr, nullptr, instance, this);
        if (!hwnd_) return false;

        unlockHwnd_ = CreateWindowExW(
            WS_EX_LAYERED | WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE,
            kUnlockClassName, L"NiceNCM Unlock Lyrics", WS_POPUP,
            0, 0, 1, 1, nullptr, nullptr, instance, this);
        if (!unlockHwnd_) return false;

        dpiScale_ = windowDpiScale(hwnd_);
        SetTimer(hwnd_, kTimerWatchdog, 5000, nullptr);
        return true;
    }

    HWND hwnd() const { return hwnd_; }

    void shutdown() {
        hide();
        if (hwnd_) {
            KillTimer(hwnd_, kTimerFrame);
            KillTimer(hwnd_, kTimerLockProbe);
            KillTimer(hwnd_, kTimerWatchdog);
            frameTimerOn_ = false;
            lockProbeOn_ = false;
            DestroyWindow(hwnd_);
            hwnd_ = nullptr;
        }
        if (unlockHwnd_) {
            DestroyWindow(unlockHwnd_);
            unlockHwnd_ = nullptr;
        }
        mainSurface_.release();
        unlockSurface_.release();
        wordCache_.clear();
        renderTarget_.Reset();
        dwriteFactory_.Reset();
        d2dFactory_.Reset();
    }

    bool applyState(State next) {
        if (next.owner < lastOwner_ || (next.owner == lastOwner_ && next.sequence <= lastSequence_)) {
            return false;
        }
        const bool ownerChanged = (next.owner != lastOwner_);
        lastOwner_ = next.owner;
        lastSequence_ = next.sequence;
        lastUpdateAt_ = Clock::now();

        if (!next.visible) {
            state_ = std::move(next);
            hide();
            return true;
        }

        const bool wasVisible = visible_;
        const bool prevLocked = state_.locked;
        const int prevFont = state_.fontSize;
        const bool prevRoma = !state_.romaText.empty();
        const bool prevSub = !state_.subText.empty();
        const std::wstring prevMain = state_.mainText;
        const bool wantReset = next.resetPosition;
        const bool incomingPos = next.hasPosition;
        const int incomingX = next.posX;
        const int incomingY = next.posY;

        state_ = std::move(next);
        state_.fontSize = std::clamp(state_.fontSize, kMinFontSize, kMaxFontSize);
        anchorPosMs_ = state_.positionMs;
        anchorAt_ = Clock::now();
        if (!wasVisible || prevMain != state_.mainText) {
            lineChangedAt_ = Clock::now();
        }

        dpiScale_ = windowDpiScale(hwnd_);
        const int newWidthPx = computePixelWidth();
        const int newHeightPx = computePixelHeight();
        const bool sizeChanged = (newWidthPx != widthPx_ || newHeightPx != heightPx_);

        if (!wasVisible || wantReset) {
            widthPx_ = newWidthPx;
            heightPx_ = newHeightPx;
            if (!wantReset && incomingPos) {
                setClampedPosition(incomingX, incomingY);
            } else {
                placeDefaultBottomCenter();
            }
        } else if (ownerChanged && incomingPos && !dragging_) {
            widthPx_ = newWidthPx;
            heightPx_ = newHeightPx;
            setClampedPosition(incomingX, incomingY);
        } else if (sizeChanged && !dragging_) {
            // Keep bottom center stable when font size or line count changes.
            const int bottom = posY_ + heightPx_;
            const int centerX = posX_ + widthPx_ / 2;
            widthPx_ = newWidthPx;
            heightPx_ = newHeightPx;
            setClampedPosition(centerX - widthPx_ / 2, bottom - heightPx_);
        }

        const bool fontOrLinesChanged = (prevFont != state_.fontSize) ||
            (prevRoma != !state_.romaText.empty()) || (prevSub != !state_.subText.empty());
        (void)fontOrLinesChanged;

        applyLockStyle(state_.locked);
        if (!wasVisible || prevLocked != state_.locked) {
            if (state_.locked) {
                if (hwnd_ && GetCapture() == hwnd_) ReleaseCapture();
                hovered_ = false;
                trackingLeave_ = false;
                hoverAlpha_ = 0.0f;
                hoveredButton_ = ButtonId::None;
                pressedButton_ = ButtonId::None;
                dragging_ = false;
                dragMoved_ = false;
            }
        }

        visible_ = true;
        renderMain();
        if (!wasVisible) {
            ShowWindow(hwnd_, SW_SHOWNOACTIVATE);
            SetWindowPos(hwnd_, HWND_TOPMOST, posX_, posY_, widthPx_, heightPx_,
                         SWP_NOACTIVATE | SWP_SHOWWINDOW | SWP_NOOWNERZORDER);
        }
        if (state_.locked && unlockVisible_) {
            showUnlockPill();
        }
        updateTimers();
        return true;
    }

    void hide() {
        visible_ = false;
        hovered_ = false;
        trackingLeave_ = false;
        hoverAlpha_ = 0.0f;
        hoveredButton_ = ButtonId::None;
        pressedButton_ = ButtonId::None;
        dragging_ = false;
        dragMoved_ = false;
        lockLeaveTicks_ = 0;
        hideUnlockPill();
        if (hwnd_) {
            KillTimer(hwnd_, kTimerFrame);
            KillTimer(hwnd_, kTimerLockProbe);
            ShowWindow(hwnd_, SW_HIDE);
        }
        frameTimerOn_ = false;
        lockProbeOn_ = false;
    }

private:
    bool createRenderTarget() {
        renderTarget_.Reset();
        if (!d2dFactory_) return false;
        D2D1_RENDER_TARGET_PROPERTIES props = D2D1::RenderTargetProperties(
            D2D1_RENDER_TARGET_TYPE_DEFAULT,
            D2D1::PixelFormat(DXGI_FORMAT_B8G8R8A8_UNORM, D2D1_ALPHA_MODE_PREMULTIPLIED),
            96.0f, 96.0f,
            D2D1_RENDER_TARGET_USAGE_NONE,
            D2D1_FEATURE_LEVEL_DEFAULT);
        return SUCCEEDED(d2dFactory_->CreateDCRenderTarget(&props, renderTarget_.GetAddressOf()));
    }

    RECT primaryWorkArea() const {
        POINT origin{0, 0};
        HMONITOR monitor = MonitorFromPoint(origin, MONITOR_DEFAULTTOPRIMARY);
        MONITORINFO info{};
        info.cbSize = sizeof(info);
        if (GetMonitorInfoW(monitor, &info)) return info.rcWork;
        return RECT{0, 0, GetSystemMetrics(SM_CXSCREEN), GetSystemMetrics(SM_CYSCREEN)};
    }

    int computePixelWidth() const {
        RECT work = primaryWorkArea();
        if (hwnd_) {
            HMONITOR mon = MonitorFromWindow(hwnd_, MONITOR_DEFAULTTONEAREST);
            MONITORINFO info{};
            info.cbSize = sizeof(info);
            if (mon && GetMonitorInfoW(mon, &info)) work = info.rcWork;
        }
        const float maxDip = std::max(380.0f, static_cast<float>(work.right - work.left) / dpiScale_ - 32.0f);
        const float dipW = std::min(kDefaultWidthDip, maxDip);
        return std::max(320, static_cast<int>(std::lround(dipW * dpiScale_)));
    }

    int computePixelHeight() const {
        const float font = static_cast<float>(std::clamp(state_.fontSize, kMinFontSize, kMaxFontSize));
        const float romaH = state_.romaText.empty() ? 0.0f : (font * 0.46f + 6.0f);
        const float mainH = font * 1.42f + 8.0f;
        const float subH = font * 0.68f + 10.0f;  // Reserve steady 2nd-line space to prevent vertical jitter.
        const float dipH = kToolbarHeightDip + 6.0f + romaH + mainH + subH + 14.0f;
        return std::max(116, static_cast<int>(std::lround(dipH * dpiScale_)));
    }

    RECT activeMonitorWorkArea() const {
        POINT pt{};
        if (GetCursorPos(&pt)) {
            HMONITOR mon = MonitorFromPoint(pt, MONITOR_DEFAULTTONEAREST);
            MONITORINFO info{};
            info.cbSize = sizeof(info);
            if (mon && GetMonitorInfoW(mon, &info)) return info.rcWork;
        }
        return primaryWorkArea();
    }

    const wchar_t* activeFontFamily() const {
        if (state_.fontFamily.empty() || state_.fontFamily.size() > 64) {
            return L"Microsoft YaHei UI";
        }
        return state_.fontFamily.c_str();
    }

    static D2D1_COLOR_F makeBaseTextColor(const std::string& hex, float alpha) {
        uint8_t r = 0, g = 0, b = 0;
        if (!hex.empty() && parseHexColor(hex, r, g, b)) {
            return D2D1::ColorF(r / 255.0f, g / 255.0f, b / 255.0f, alpha);
        }
        return D2D1::ColorF(0.96f, 0.97f, 0.99f, alpha);
    }

    void placeDefaultBottomCenter() {
        const RECT work = activeMonitorWorkArea();
        const int marginBottom = static_cast<int>(std::lround(26.0f * dpiScale_));
        posX_ = work.left + ((work.right - work.left) - widthPx_) / 2;
        posY_ = work.bottom - heightPx_ - marginBottom;
        setClampedPosition(posX_, posY_);
    }

    void setClampedPosition(int x, int y) {
        RECT candidate{x, y, x + widthPx_, y + heightPx_};
        HMONITOR mon = MonitorFromRect(&candidate, MONITOR_DEFAULTTONEAREST);
        MONITORINFO info{};
        info.cbSize = sizeof(info);
        RECT work = primaryWorkArea();
        if (GetMonitorInfoW(mon, &info)) work = info.rcWork;

        const int margin = static_cast<int>(std::lround(48.0f * dpiScale_));
        const int minX = work.left - widthPx_ + margin;
        const int maxX = work.right - margin;
        const int minY = work.top;
        const int maxY = std::max(work.top, work.bottom - heightPx_);
        posX_ = std::clamp(x, minX, std::max(minX, maxX));
        posY_ = std::clamp(y, minY, maxY);
    }

    void applyLockStyle(bool locked) {
        if (!hwnd_) return;
        LONG_PTR ex = GetWindowLongPtrW(hwnd_, GWL_EXSTYLE);
        const LONG_PTR next = locked ? (ex | WS_EX_TRANSPARENT) : (ex & ~WS_EX_TRANSPARENT);
        if (next != ex) {
            SetWindowLongPtrW(hwnd_, GWL_EXSTYLE, next);
            SetWindowPos(hwnd_, HWND_TOPMOST, 0, 0, 0, 0,
                         SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_NOOWNERZORDER);
        }
        if (!locked) hideUnlockPill();
    }

    bool isLineEntering() const {
        if (lineChangedAt_ == Clock::time_point{}) return false;
        const auto elapsedMs = std::chrono::duration<double, std::milli>(Clock::now() - lineChangedAt_).count();
        return elapsedMs >= 0.0 && elapsedMs < 240.0;
    }

    float lineEnterProgress() const {
        if (lineChangedAt_ == Clock::time_point{}) return 1.0f;
        const auto elapsedMs = std::chrono::duration<double, std::milli>(Clock::now() - lineChangedAt_).count();
        return easeOutCubic(static_cast<float>(elapsedMs / 210.0));
    }

    void updateTimers() {
        if (!hwnd_ || !visible_) return;
        const bool animatingHover = (!state_.locked) &&
            ((hovered_ && hoverAlpha_ < 0.995f) || (!hovered_ && hoverAlpha_ > 0.005f));
        const bool animatingWords = state_.playing && !state_.words.empty();
        const bool animatingLine = isLineEntering();
        if (animatingHover || animatingWords || animatingLine) {
            if (!frameTimerOn_) {
                if (SetTimer(hwnd_, kTimerFrame, 16, nullptr) != 0) frameTimerOn_ = true;
            }
        } else if (frameTimerOn_) {
            KillTimer(hwnd_, kTimerFrame);
            frameTimerOn_ = false;
        }

        if (state_.locked) {
            if (!lockProbeOn_) {
                if (SetTimer(hwnd_, kTimerLockProbe, 100, nullptr) != 0) lockProbeOn_ = true;
            }
        } else if (lockProbeOn_) {
            KillTimer(hwnd_, kTimerLockProbe);
            lockProbeOn_ = false;
        }
    }

    double currentPositionMs() const {
        if (!state_.playing) return static_cast<double>(anchorPosMs_);
        const auto elapsed = std::chrono::duration<double, std::milli>(Clock::now() - anchorAt_).count();
        const double rate = std::clamp(static_cast<double>(state_.rateMilli) / 1000.0, 0.1, 8.0);
        return static_cast<double>(anchorPosMs_) + std::max(0.0, elapsed) * rate;
    }

    std::vector<ButtonDef> computeToolbarButtons(float dipW) const {
        constexpr float btnW = 28.0f;
        constexpr float btnH = 24.0f;
        constexpr float gap = 4.0f;
        constexpr float sepGap = 11.0f;
        const ButtonId ids[] = {
            ButtonId::Prev, ButtonId::Toggle, ButtonId::Next,
            ButtonId::FontDown, ButtonId::FontUp,
            ButtonId::Translation, ButtonId::Romanization, ButtonId::DualLine,
            ButtonId::Lock, ButtonId::Close
        };
        const float totalW = 10 * btnW + 7 * gap + 2 * sepGap;
        float x = (dipW - totalW) * 0.5f;
        const float y = 7.0f;
        std::vector<ButtonDef> out;
        out.reserve(10);
        for (size_t i = 0; i < 10; ++i) {
            out.push_back({ids[i], x, y, btnW, btnH});
            x += btnW;
            if (i == 2 || i == 7) x += sepGap;
            else if (i < 9) x += gap;
        }
        return out;
    }

    ButtonId hitTestButton(float dipX, float dipY) const {
        if (state_.locked || hoverAlpha_ < 0.05f) return ButtonId::None;
        const float dipW = static_cast<float>(widthPx_) / dpiScale_;
        for (const auto& btn : computeToolbarButtons(dipW)) {
            if (dipX >= btn.x && dipX <= btn.x + btn.w && dipY >= btn.y && dipY <= btn.y + btn.h) {
                return btn.id;
            }
        }
        return ButtonId::None;
    }

    bool createTextLayout(const std::wstring& text, float fontSize, DWRITE_FONT_WEIGHT weight,
                          float maxWidth, float maxHeight, bool autoShrink,
                          ComPtr<IDWriteTextLayout>& layoutOut, float& actualFontOut) {
        actualFontOut = fontSize;
        if (!dwriteFactory_ || text.empty()) return false;

        auto build = [&](float size) -> ComPtr<IDWriteTextLayout> {
            ComPtr<IDWriteTextFormat> fmt;
            const wchar_t* fontFamily = activeFontFamily();
            if (FAILED(dwriteFactory_->CreateTextFormat(
                    fontFamily, nullptr, weight, DWRITE_FONT_STYLE_NORMAL, DWRITE_FONT_STRETCH_NORMAL,
                    size, L"zh-CN", fmt.GetAddressOf()))) {
                return nullptr;
            }
            fmt->SetTextAlignment(DWRITE_TEXT_ALIGNMENT_CENTER);
            fmt->SetParagraphAlignment(DWRITE_PARAGRAPH_ALIGNMENT_NEAR);
            fmt->SetWordWrapping(DWRITE_WORD_WRAPPING_NO_WRAP);

            ComPtr<IDWriteTextLayout> layout;
            if (FAILED(dwriteFactory_->CreateTextLayout(
                    text.c_str(), static_cast<UINT32>(text.size()), fmt.Get(),
                    maxWidth, maxHeight, layout.GetAddressOf()))) {
                return nullptr;
            }
            return layout;
        };

        ComPtr<IDWriteTextLayout> layout = build(fontSize);
        if (!layout) return false;

        DWRITE_TEXT_METRICS metrics{};
        if (autoShrink && SUCCEEDED(layout->GetMetrics(&metrics)) && metrics.width > maxWidth && maxWidth > 40.0f) {
            const float ratio = maxWidth / metrics.width;
            const float shrunk = std::max(14.0f, std::max(fontSize * 0.58f, fontSize * ratio));
            if (shrunk < fontSize - 0.5f) {
                auto smaller = build(shrunk);
                if (smaller) {
                    layout = std::move(smaller);
                    actualFontOut = shrunk;
                }
            }
        }

        // Apply clean ellipsis trimming if still wider than maxWidth.
        ComPtr<IDWriteInlineObject> ellipsis;
        ComPtr<IDWriteTextFormat> fmt;
        if (SUCCEEDED(dwriteFactory_->CreateTextFormat(
                activeFontFamily(), nullptr, weight, DWRITE_FONT_STYLE_NORMAL,
                DWRITE_FONT_STRETCH_NORMAL, actualFontOut, L"zh-CN", fmt.GetAddressOf())) &&
            SUCCEEDED(dwriteFactory_->CreateEllipsisTrimmingSign(fmt.Get(), ellipsis.GetAddressOf()))) {
            DWRITE_TRIMMING trimming{DWRITE_TRIMMING_GRANULARITY_CHARACTER, 0, 0};
            layout->SetTrimming(&trimming, ellipsis.Get());
        }

        layoutOut = std::move(layout);
        return true;
    }

    struct CachedWordSegment {
        ComPtr<IDWriteTextLayout> layout;
        float left{};
        float width{};
        float baselineAdjust{};
        long long startMs{};
        long long endMs{};
        bool hasTiming{};
        bool whitespace{};
    };

    struct WordLineCache {
        std::wstring text;
        std::wstring fontFamily;
        float requestedFont{};
        float actualFont{};
        float maxWidth{};
        uint64_t wordsHash{};
        bool perWordReady{};
        ComPtr<IDWriteTextLayout> masterLayout;
        std::vector<CachedWordSegment> segments;

        void clear() {
            text.clear();
            fontFamily.clear();
            requestedFont = 0.0f;
            actualFont = 0.0f;
            maxWidth = 0.0f;
            wordsHash = 0;
            perWordReady = false;
            masterLayout.Reset();
            segments.clear();
        }
    };

    bool ensureWordLineCache(const std::wstring& text, float fontSize, float maxWidth) {
        const uint64_t wHash = hashWordTimings(state_.words);
        const std::wstring currentFamily = activeFontFamily();
        if (wordCache_.masterLayout &&
            wordCache_.text == text &&
            wordCache_.fontFamily == currentFamily &&
            std::abs(wordCache_.requestedFont - fontSize) < 0.01f &&
            std::abs(wordCache_.maxWidth - maxWidth) < 0.5f &&
            wordCache_.wordsHash == wHash) {
            return true;
        }

        wordCache_.clear();
        ComPtr<IDWriteTextLayout> master;
        float actualFont = fontSize;
        if (!createTextLayout(text, fontSize, DWRITE_FONT_WEIGHT_BOLD,
                              maxWidth, fontSize * 1.85f, true, master, actualFont)) {
            return false;
        }

        wordCache_.text = text;
        wordCache_.fontFamily = currentFamily;
        wordCache_.requestedFont = fontSize;
        wordCache_.actualFont = actualFont;
        wordCache_.maxWidth = maxWidth;
        wordCache_.wordsHash = wHash;
        wordCache_.masterLayout = master;

        if (state_.words.empty() || text.empty()) return true;

        DWRITE_TEXT_METRICS masterMetrics{};
        if (FAILED(master->GetMetrics(&masterMetrics)) || masterMetrics.width > maxWidth + 1.5f) {
            // Very long trimmed lines fall back cleanly to the single master layout.
            return true;
        }

        DWRITE_LINE_METRICS masterLine{};
        UINT32 lineCount = 0;
        const bool hasMasterBaseline = SUCCEEDED(master->GetLineMetrics(&masterLine, 1, &lineCount)) && lineCount >= 1;
        const float masterBaseline = hasMasterBaseline ? masterLine.baseline : 0.0f;

        ComPtr<IDWriteTextFormat> segFmt;
        if (FAILED(dwriteFactory_->CreateTextFormat(
                activeFontFamily(), nullptr, DWRITE_FONT_WEIGHT_BOLD,
                DWRITE_FONT_STYLE_NORMAL, DWRITE_FONT_STRETCH_NORMAL,
                actualFont, L"zh-CN", segFmt.GetAddressOf()))) {
            return true;
        }
        segFmt->SetTextAlignment(DWRITE_TEXT_ALIGNMENT_LEADING);
        segFmt->SetParagraphAlignment(DWRITE_PARAGRAPH_ALIGNMENT_NEAR);
        segFmt->SetWordWrapping(DWRITE_WORD_WRAPPING_NO_WRAP);

        std::vector<WordTiming> sorted = state_.words;
        std::stable_sort(sorted.begin(), sorted.end(), [](const WordTiming& a, const WordTiming& b) {
            return a.startChar < b.startChar;
        });

        struct RawSeg {
            size_t start;
            size_t len;
            long long startMs;
            long long endMs;
            bool hasTiming;
        };
        std::vector<RawSeg> rawSegs;
        rawSegs.reserve(sorted.size() + 4);

        size_t cursor = 0;
        long long lastStartMs = sorted.front().startMs;
        long long lastEndMs = sorted.front().endMs;
        for (const auto& w : sorted) {
            const size_t s = std::max(cursor, static_cast<size_t>(w.startChar));
            const size_t e = std::min(text.size(), static_cast<size_t>(w.startChar) + w.charCount);
            if (e <= s) continue;
            if (s > cursor) {
                rawSegs.push_back({cursor, s - cursor, lastStartMs, lastEndMs, true});
            }
            const size_t segLen = e - s;
            bool canSplitCjk = segLen > 1 && segLen <= 24;
            if (canSplitCjk) {
                for (size_t k = s; k < e; ++k) {
                    if (!isSplittableCjkChar(text[k])) {
                        canSplitCjk = false;
                        break;
                    }
                }
            }
            if (canSplitCjk) {
                const double totalDur = static_cast<double>(std::max<long long>(1, w.endMs - w.startMs));
                for (size_t k = 0; k < segLen; ++k) {
                    const long long subStart = w.startMs + static_cast<long long>(std::llround(totalDur * static_cast<double>(k) / static_cast<double>(segLen)));
                    const long long subEnd = std::max(
                        subStart + 1,
                        w.startMs + static_cast<long long>(std::llround(totalDur * static_cast<double>(k + 1) / static_cast<double>(segLen))));
                    rawSegs.push_back({s + k, 1, subStart, subEnd, true});
                }
            } else {
                rawSegs.push_back({s, segLen, w.startMs, w.endMs, true});
            }
            cursor = e;
            lastStartMs = w.startMs;
            lastEndMs = w.endMs;
        }
        if (cursor < text.size()) {
            rawSegs.push_back({cursor, text.size() - cursor, lastStartMs, lastEndMs, true});
        }

        wordCache_.segments.reserve(rawSegs.size());
        for (const auto& rs : rawSegs) {
            CachedWordSegment seg;
            seg.startMs = rs.startMs;
            seg.endMs = rs.endMs;
            seg.hasTiming = rs.hasTiming;
            const std::wstring piece = text.substr(rs.start, rs.len);
            seg.whitespace = isAllWhitespace(piece);
            if (seg.whitespace) {
                wordCache_.segments.push_back(std::move(seg));
                continue;
            }

            UINT32 hitCount = 0;
            master->HitTestTextRange(static_cast<UINT32>(rs.start), static_cast<UINT32>(rs.len),
                                     0.0f, 0.0f, nullptr, 0, &hitCount);
            if (hitCount == 0) continue;
            std::vector<DWRITE_HIT_TEST_METRICS> hits(hitCount);
            if (FAILED(master->HitTestTextRange(static_cast<UINT32>(rs.start), static_cast<UINT32>(rs.len),
                                                0.0f, 0.0f, hits.data(), hitCount, &hitCount)) || hitCount == 0) {
                continue;
            }
            float minLeft = hits[0].left;
            float maxRight = hits[0].left + hits[0].width;
            for (UINT32 i = 1; i < hitCount; ++i) {
                minLeft = std::min(minLeft, hits[i].left);
                maxRight = std::max(maxRight, hits[i].left + hits[i].width);
            }
            seg.left = minLeft;
            seg.width = std::max(1.0f, maxRight - minLeft);

            ComPtr<IDWriteTextLayout> segLayout;
            if (FAILED(dwriteFactory_->CreateTextLayout(
                    piece.c_str(), static_cast<UINT32>(piece.size()), segFmt.Get(),
                    seg.width + 64.0f, actualFont * 1.85f, segLayout.GetAddressOf()))) {
                wordCache_.segments.clear();
                return true;
            }
            if (hasMasterBaseline) {
                DWRITE_LINE_METRICS segLine{};
                UINT32 segLineCount = 0;
                if (SUCCEEDED(segLayout->GetLineMetrics(&segLine, 1, &segLineCount)) && segLineCount >= 1) {
                    seg.baselineAdjust = masterBaseline - segLine.baseline;
                }
            }
            seg.layout = std::move(segLayout);
            wordCache_.segments.push_back(std::move(seg));
        }
        wordCache_.perWordReady = !wordCache_.segments.empty();
        return true;
    }

    void renderMain() {
        if (!hwnd_ || !visible_ || widthPx_ <= 0 || heightPx_ <= 0) return;
        if (!renderTarget_ && !createRenderTarget()) return;
        if (!mainSurface_.ensure(widthPx_, heightPx_)) return;

        const RECT bindRect{0, 0, widthPx_, heightPx_};
        if (FAILED(renderTarget_->BindDC(mainSurface_.hdc, &bindRect))) return;

        const float dipW = static_cast<float>(widthPx_) / dpiScale_;
        const float dipH = static_cast<float>(heightPx_) / dpiScale_;
        const bool light = (state_.scheme == "light");
        const std::string& activeHex = !state_.activeColor.empty() ? state_.activeColor : state_.accent;
        const D2D1_COLOR_F accentColor = makeLuminousAccent(activeHex, state_.theme);
        const float shadowScale = std::clamp(state_.strokeStrength, 0, 200) / 100.0f;

        renderTarget_->BeginDraw();
        renderTarget_->SetTransform(D2D1::Matrix3x2F::Scale(dpiScale_, dpiScale_));
        renderTarget_->SetAntialiasMode(D2D1_ANTIALIAS_MODE_PER_PRIMITIVE);
        renderTarget_->SetTextAntialiasMode(D2D1_TEXT_ANTIALIAS_MODE_GRAYSCALE);
        renderTarget_->Clear(D2D1::ColorF(0.0f, 0.0f, 0.0f, 0.0f));

        if (!state_.locked) {
            // Keep an invisible 1/255 alpha hit-test surface when unlocked so hover/drag never flickers between letters.
            ComPtr<ID2D1SolidColorBrush> hitBrush;
            renderTarget_->CreateSolidColorBrush(D2D1::ColorF(0.0f, 0.0f, 0.0f, 1.0f / 255.0f), hitBrush.GetAddressOf());
            if (hitBrush) {
                renderTarget_->FillRoundedRectangle(
                    D2D1::RoundedRect(D2D1::RectF(0.0f, 0.0f, dipW, dipH), 20.0f, 20.0f), hitBrush.Get());
            }

            if (hoverAlpha_ > 0.01f) {
                const float h = easeOutCubic(hoverAlpha_);

                // Keep the lyrics completely borderless & banner-free on hover;
                // only add a soft all-edge radial mist while actively dragging so drag motion feels grounded.
                if (dragging_) {
                    D2D1_GRADIENT_STOP mistStops[2] = {
                        {0.0f, D2D1::ColorF(0.04f, 0.05f, 0.08f, 0.24f * h)},
                        {1.0f, D2D1::ColorF(0.04f, 0.05f, 0.08f, 0.0f)}
                    };
                    ComPtr<ID2D1GradientStopCollection> mistStopCol;
                    ComPtr<ID2D1RadialGradientBrush> mistBrush;
                    const float cy = (kToolbarHeightDip + dipH) * 0.5f;
                    const float rx = dipW * 0.44f;
                    const float ry = std::max(24.0f, (dipH - kToolbarHeightDip) * 0.48f);
                    if (SUCCEEDED(renderTarget_->CreateGradientStopCollection(mistStops, 2, mistStopCol.GetAddressOf()))) {
                        renderTarget_->CreateRadialGradientBrush(
                            D2D1::RadialGradientBrushProperties({dipW * 0.5f, cy}, {0.0f, 0.0f}, rx, ry),
                            mistStopCol.Get(), mistBrush.GetAddressOf());
                    }
                    if (mistBrush) {
                        renderTarget_->FillEllipse(D2D1::Ellipse({dipW * 0.5f, cy}, rx, ry), mistBrush.Get());
                    }
                }

                // Compact floating glass pill toolbar centered above the lyrics (no ugly outer frame around lyrics).
                const auto buttons = computeToolbarButtons(dipW);
                const float pillPadX = 12.0f;
                const float pillLeft = buttons.empty() ? (dipW - 354.0f) * 0.5f : (buttons.front().x - pillPadX);
                const float pillRight = buttons.empty() ? (dipW + 354.0f) * 0.5f : (buttons.back().x + buttons.back().w + pillPadX);
                const float pillSlide = (1.0f - h) * -1.8f;
                const D2D1_RECT_F pillBox = D2D1::RectF(pillLeft, 3.0f + pillSlide, pillRight, 35.0f + pillSlide);
                const D2D1_ROUNDED_RECT pillRect = D2D1::RoundedRect(pillBox, kToolbarPillRadiusDip, kToolbarPillRadiusDip);

                // Soft diffused shadow beneath the floating pill.
                ComPtr<ID2D1SolidColorBrush> pillShadowWide;
                renderTarget_->CreateSolidColorBrush(D2D1::ColorF(0.0f, 0.0f, 0.0f, 0.16f * h), pillShadowWide.GetAddressOf());
                if (pillShadowWide) {
                    renderTarget_->FillRoundedRectangle(
                        D2D1::RoundedRect(D2D1::RectF(pillBox.left - 1.5f, pillBox.top + 2.0f, pillBox.right + 1.5f, pillBox.bottom + 3.5f),
                                          kToolbarPillRadiusDip + 1.5f, kToolbarPillRadiusDip + 1.5f),
                        pillShadowWide.Get());
                }
                ComPtr<ID2D1SolidColorBrush> pillShadowTight;
                renderTarget_->CreateSolidColorBrush(D2D1::ColorF(0.0f, 0.0f, 0.0f, 0.22f * h), pillShadowTight.GetAddressOf());
                if (pillShadowTight) {
                    renderTarget_->FillRoundedRectangle(
                        D2D1::RoundedRect(D2D1::RectF(pillBox.left, pillBox.top + 1.0f, pillBox.right, pillBox.bottom + 1.5f),
                                          kToolbarPillRadiusDip, kToolbarPillRadiusDip),
                        pillShadowTight.Get());
                }

                // Frosted glass vertical gradient fill for the compact toolbar pill.
                D2D1_GRADIENT_STOP pillStops[2];
                pillStops[0].position = 0.0f;
                pillStops[1].position = 1.0f;
                if (light) {
                    pillStops[0].color = D2D1::ColorF(0.99f, 0.992f, 1.0f, 0.93f * h);
                    pillStops[1].color = D2D1::ColorF(0.93f, 0.94f, 0.965f, 0.90f * h);
                } else {
                    pillStops[0].color = D2D1::ColorF(0.16f, 0.17f, 0.21f, 0.86f * h);
                    pillStops[1].color = D2D1::ColorF(0.09f, 0.10f, 0.13f, 0.90f * h);
                }
                ComPtr<ID2D1GradientStopCollection> pillStopCol;
                ComPtr<ID2D1LinearGradientBrush> pillBgBrush;
                if (SUCCEEDED(renderTarget_->CreateGradientStopCollection(pillStops, 2, pillStopCol.GetAddressOf()))) {
                    renderTarget_->CreateLinearGradientBrush(
                        D2D1::LinearGradientBrushProperties({0.0f, pillBox.top}, {0.0f, pillBox.bottom}),
                        pillStopCol.Get(), pillBgBrush.GetAddressOf());
                }
                if (pillBgBrush) renderTarget_->FillRoundedRectangle(pillRect, pillBgBrush.Get());

                // Whisper-thin specular hairline rim on the compact pill only.
                ComPtr<ID2D1SolidColorBrush> rimBrush;
                const D2D1_COLOR_F rimCol = light
                    ? D2D1::ColorF(0.06f, 0.08f, 0.14f, 0.08f * h)
                    : D2D1::ColorF(1.0f, 1.0f, 1.0f, 0.11f * h);
                renderTarget_->CreateSolidColorBrush(rimCol, rimBrush.GetAddressOf());
                if (rimBrush) renderTarget_->DrawRoundedRectangle(pillRect, rimBrush.Get(), 0.75f);

                // Subtle group separators inside the pill.
                ComPtr<ID2D1SolidColorBrush> sepBrush;
                renderTarget_->CreateSolidColorBrush(
                    light ? D2D1::ColorF(0.1f, 0.11f, 0.16f, 0.14f * h)
                          : D2D1::ColorF(1.0f, 1.0f, 1.0f, 0.14f * h),
                    sepBrush.GetAddressOf());
                if (sepBrush && buttons.size() == 10) {
                    const float s1 = buttons[2].x + buttons[2].w + 5.5f;
                    const float s2 = buttons[7].x + buttons[7].w + 5.5f;
                    renderTarget_->DrawLine({s1, 13.0f + pillSlide}, {s1, 25.0f + pillSlide}, sepBrush.Get(), 0.9f);
                    renderTarget_->DrawLine({s2, 13.0f + pillSlide}, {s2, 25.0f + pillSlide}, sepBrush.Get(), 0.9f);
                }

                for (const auto& btn : buttons) {
                    ButtonDef visualBtn = btn;
                    visualBtn.y += pillSlide;
                    const bool isHovered = (btn.id == hoveredButton_);
                    const bool isClose = (btn.id == ButtonId::Close);
                    const bool isActiveToggle =
                        (btn.id == ButtonId::Translation && state_.translation) ||
                        (btn.id == ButtonId::Romanization && state_.romanization) ||
                        (btn.id == ButtonId::DualLine && state_.dualLine);
                    const bool isDimmed =
                        (btn.id == ButtonId::Translation && !state_.hasTranslation && !state_.translation) ||
                        (btn.id == ButtonId::Romanization && !state_.hasRomanization && !state_.romanization) ||
                        (btn.id == ButtonId::FontDown && state_.fontSize <= kMinFontSize) ||
                        (btn.id == ButtonId::FontUp && state_.fontSize >= kMaxFontSize);

                    if (isHovered || isActiveToggle) {
                        ComPtr<ID2D1SolidColorBrush> pillBrush;
                        D2D1_COLOR_F pillColor;
                        if (isHovered && isClose) {
                            pillColor = D2D1::ColorF(0.90f, 0.25f, 0.34f, 0.92f * h);
                        } else if (isActiveToggle) {
                            pillColor = D2D1::ColorF(accentColor.r, accentColor.g, accentColor.b,
                                                     (isHovered ? 0.28f : 0.17f) * h);
                        } else {
                            pillColor = light
                                ? D2D1::ColorF(0.08f, 0.09f, 0.14f, 0.09f * h)
                                : D2D1::ColorF(1.0f, 1.0f, 1.0f, 0.13f * h);
                        }
                        renderTarget_->CreateSolidColorBrush(pillColor, pillBrush.GetAddressOf());
                        if (pillBrush) {
                            renderTarget_->FillRoundedRectangle(
                                D2D1::RoundedRect(D2D1::RectF(visualBtn.x, visualBtn.y, visualBtn.x + visualBtn.w, visualBtn.y + visualBtn.h), 8.0f, 8.0f),
                                pillBrush.Get());
                        }
                    }

                    D2D1_COLOR_F fgColor;
                    if (isHovered && isClose) {
                        fgColor = D2D1::ColorF(1.0f, 1.0f, 1.0f, h);
                    } else if (isActiveToggle) {
                        fgColor = D2D1::ColorF(accentColor.r, accentColor.g, accentColor.b, h);
                    } else {
                        const float op = (isDimmed ? 0.38f : (isHovered ? 1.0f : 0.86f)) * h;
                        fgColor = light ? D2D1::ColorF(0.10f, 0.11f, 0.15f, op)
                                        : D2D1::ColorF(0.96f, 0.97f, 0.99f, op);
                    }
                    ComPtr<ID2D1SolidColorBrush> iconBrush;
                    renderTarget_->CreateSolidColorBrush(fgColor, iconBrush.GetAddressOf());
                    if (iconBrush) drawToolbarIcon(d2dFactory_.Get(), dwriteFactory_.Get(), renderTarget_.Get(), visualBtn, iconBrush.Get(), state_.playing, state_.dualLine);
                }
            }
        }

        // Layout lyric lines with smooth line-entry glide and dedicated headroom for word float-up.
        const float padX = 28.0f;
        const float maxTextW = std::max(120.0f, dipW - padX * 2.0f);
        const float font = static_cast<float>(state_.fontSize);
        const float enterEase = lineEnterProgress();
        const float enterY = (1.0f - enterEase) * 5.0f;
        const float enterAlpha = 0.48f + 0.52f * enterEase;
        float cursorY = kToolbarHeightDip + 8.0f;

        // Optional romanization line above main line.
        if (!state_.romaText.empty()) {
            const float romaSize = std::max(11.5f, font * 0.40f);
            ComPtr<IDWriteTextLayout> romaLayout;
            float actualRoma = romaSize;
            if (createTextLayout(state_.romaText, romaSize, DWRITE_FONT_WEIGHT_MEDIUM,
                                 maxTextW, romaSize * 1.6f, true, romaLayout, actualRoma)) {
                ComPtr<ID2D1SolidColorBrush> romaBrush;
                renderTarget_->CreateSolidColorBrush(
                    makeBaseTextColor(state_.baseColor, 0.88f * enterAlpha), romaBrush.GetAddressOf());
                drawSoftShadowText(renderTarget_.Get(), romaLayout.Get(), padX, cursorY + enterY * 0.65f,
                                   actualRoma, 0.92f * enterAlpha * shadowScale, romaBrush.Get());
                cursorY += actualRoma * 1.26f + 4.0f;
            }
        }

        // Reserve headroom so lifted words never crowd the toolbar pill or romanization.
        cursorY += 5.0f;

        // Main lyric line (per-word float-up + luminous theme-accent feathered sweep when word timings are present).
        const std::wstring mainDisplay = state_.mainText.empty() ? L"NiceNCM" : state_.mainText;
        if (ensureWordLineCache(mainDisplay, font, maxTextW)) {
            const float actualMain = wordCache_.actualFont;
            const D2D1_COLOR_F sungTop = makeHighlightTopColor(accentColor, 0.99f * enterAlpha);
            const D2D1_COLOR_F sungBottom = makeHighlightBottomColor(accentColor, 0.99f * enterAlpha);
            const D2D1_COLOR_F sungMid = D2D1::ColorF(
                (sungTop.r + sungBottom.r) * 0.5f,
                (sungTop.g + sungBottom.g) * 0.5f,
                (sungTop.b + sungBottom.b) * 0.5f,
                0.99f * enterAlpha);

            if (wordCache_.perWordReady) {
                const double nowMs = currentPositionMs();
                const D2D1_COLOR_F unsungColor = makeBaseTextColor(state_.baseColor, 0.94f * enterAlpha);
                ComPtr<ID2D1SolidColorBrush> unsungBrush;
                renderTarget_->CreateSolidColorBrush(unsungColor, unsungBrush.GetAddressOf());

                D2D1_GRADIENT_STOP sungVertStops[2] = {
                    {0.0f, sungTop},
                    {1.0f, sungBottom}
                };
                ComPtr<ID2D1GradientStopCollection> sungVertStopCol;
                renderTarget_->CreateGradientStopCollection(sungVertStops, 2, sungVertStopCol.GetAddressOf());

                for (const auto& seg : wordCache_.segments) {
                    if (seg.whitespace || !seg.layout) continue;
                    const WordMotion m = seg.hasTiming
                        ? computeWordMotion(seg.startMs, seg.endMs, nowMs, actualMain)
                        : WordMotion{1.0f, 0.0f, 0.0f};
                    const float segX = padX + seg.left;
                    const float segY = cursorY + enterY + seg.baselineAdjust - m.lift;

                    drawSoftShadow(renderTarget_.Get(), seg.layout.Get(), segX, segY,
                                   actualMain, (0.90f + 0.10f * m.fill) * enterAlpha * shadowScale);

                    if (m.glow > 0.02f && m.fill > 0.02f) {
                        const float bloomClipRight = segX + std::max(2.0f, seg.width * m.fill) + 4.0f;
                        renderTarget_->PushAxisAlignedClip(
                            D2D1::RectF(segX - 6.0f, segY - 8.0f, bloomClipRight, segY + actualMain * 1.6f),
                            D2D1_ANTIALIAS_MODE_PER_PRIMITIVE);
                        drawActiveWordBloom(renderTarget_.Get(), seg.layout.Get(), segX, segY,
                                            actualMain, accentColor, m.glow * enterAlpha);
                        renderTarget_->PopAxisAlignedClip();
                    }

                    if (m.fill <= 0.001f) {
                        if (unsungBrush) renderTarget_->DrawTextLayout({segX, segY}, seg.layout.Get(), unsungBrush.Get());
                    } else if (m.fill >= 0.999f) {
                        ComPtr<ID2D1LinearGradientBrush> sungBrush;
                        if (sungVertStopCol) {
                            renderTarget_->CreateLinearGradientBrush(
                                D2D1::LinearGradientBrushProperties({segX, segY}, {segX, segY + actualMain * 1.15f}),
                                sungVertStopCol.Get(), sungBrush.GetAddressOf());
                        }
                        if (sungBrush) {
                            renderTarget_->DrawTextLayout({segX, segY}, seg.layout.Get(), sungBrush.Get());
                        }
                    } else {
                        // Smooth 100-degree feathered sweep from luminous accent to crisp pearl-white unsung text.
                        const float stopA = std::clamp(m.fill * 1.24f - 0.24f, 0.0f, 1.0f);
                        const float stopB = std::clamp(m.fill * 1.24f, 0.0f, 1.0f);
                        D2D1_GRADIENT_STOP stops[2] = {
                            {stopA, sungMid},
                            {stopB, unsungColor}
                        };
                        ComPtr<ID2D1GradientStopCollection> stopCol;
                        ComPtr<ID2D1LinearGradientBrush> sweepBrush;
                        if (SUCCEEDED(renderTarget_->CreateGradientStopCollection(stops, 2, stopCol.GetAddressOf()))) {
                            renderTarget_->CreateLinearGradientBrush(
                                D2D1::LinearGradientBrushProperties(
                                    {segX, segY},
                                    {segX + std::max(1.0f, seg.width), segY + actualMain * 0.16f}),
                                stopCol.Get(), sweepBrush.GetAddressOf());
                        }
                        if (sweepBrush) {
                            renderTarget_->DrawTextLayout({segX, segY}, seg.layout.Get(), sweepBrush.Get());
                        } else if (unsungBrush) {
                            renderTarget_->DrawTextLayout({segX, segY}, seg.layout.Get(), unsungBrush.Get());
                        }
                    }
                }
            } else if (wordCache_.masterLayout) {
                // Non-word-timed lines also use the luminous theme-accent satin gradient so lyrics pop on all backgrounds.
                D2D1_GRADIENT_STOP mainStops[2] = {
                    {0.0f, sungTop},
                    {1.0f, sungBottom}
                };
                ComPtr<ID2D1GradientStopCollection> mainStopCol;
                ComPtr<ID2D1LinearGradientBrush> mainBrush;
                if (SUCCEEDED(renderTarget_->CreateGradientStopCollection(mainStops, 2, mainStopCol.GetAddressOf()))) {
                    renderTarget_->CreateLinearGradientBrush(
                        D2D1::LinearGradientBrushProperties({0.0f, cursorY + enterY}, {0.0f, cursorY + enterY + actualMain * 1.15f}),
                        mainStopCol.Get(), mainBrush.GetAddressOf());
                }
                drawSoftShadowText(renderTarget_.Get(), wordCache_.masterLayout.Get(),
                                   padX, cursorY + enterY, actualMain, enterAlpha * shadowScale, mainBrush.Get());
            }
            cursorY += actualMain * 1.32f + 6.0f;
        }

        // Secondary line (translation, romanization, or next lyric line).
        if (!state_.subText.empty()) {
            const float subSize = std::max(13.0f, font * 0.52f);
            ComPtr<IDWriteTextLayout> subLayout;
            float actualSub = subSize;
            if (createTextLayout(state_.subText, subSize, DWRITE_FONT_WEIGHT_SEMI_BOLD,
                                 maxTextW, subSize * 1.6f, true, subLayout, actualSub)) {
                ComPtr<ID2D1SolidColorBrush> subBrush;
                renderTarget_->CreateSolidColorBrush(
                    makeBaseTextColor(state_.baseColor, 0.92f * enterAlpha), subBrush.GetAddressOf());
                drawSoftShadowText(renderTarget_.Get(), subLayout.Get(), padX, cursorY + enterY * 0.75f,
                                   actualSub, 0.95f * enterAlpha * shadowScale, subBrush.Get());
            }
        }

        const HRESULT endHr = renderTarget_->EndDraw();
        if (endHr == D2DERR_RECREATE_TARGET) {
            if (!retryingRender_ && createRenderTarget()) {
                retryingRender_ = true;
                renderMain();
                retryingRender_ = false;
            }
            return;
        }

        POINT ptDst{posX_, posY_};
        SIZE sz{widthPx_, heightPx_};
        POINT ptSrc{0, 0};
        BLENDFUNCTION blend{AC_SRC_OVER, 0, 255, AC_SRC_ALPHA};
        UpdateLayeredWindow(hwnd_, nullptr, &ptDst, &sz, mainSurface_.hdc, &ptSrc, 0, &blend, ULW_ALPHA);
    }

    void showUnlockPill() {
        if (!unlockHwnd_ || !visible_ || !state_.locked) return;
        const int pw = std::max(64, static_cast<int>(std::lround(kUnlockWidthDip * dpiScale_)));
        const int ph = std::max(24, static_cast<int>(std::lround(kUnlockHeightDip * dpiScale_)));
        int px = posX_ + (widthPx_ - pw) / 2;
        int py = posY_ + static_cast<int>(std::lround(4.0f * dpiScale_));

        RECT candidate{px, py, px + pw, py + ph};
        HMONITOR mon = MonitorFromRect(&candidate, MONITOR_DEFAULTTONEAREST);
        MONITORINFO info{};
        info.cbSize = sizeof(info);
        if (GetMonitorInfoW(mon, &info)) {
            px = std::clamp(px, static_cast<int>(info.rcWork.left), static_cast<int>(info.rcWork.right) - pw);
            py = std::clamp(py, static_cast<int>(info.rcWork.top), static_cast<int>(info.rcWork.bottom) - ph);
        }

        unlockWidthPx_ = pw;
        unlockHeightPx_ = ph;
        unlockX_ = px;
        unlockY_ = py;
        unlockVisible_ = true;
        renderUnlockPill();
        SetWindowPos(unlockHwnd_, HWND_TOPMOST, unlockX_, unlockY_, unlockWidthPx_, unlockHeightPx_,
                     SWP_NOACTIVATE | SWP_SHOWWINDOW | SWP_NOOWNERZORDER);
    }

    void hideUnlockPill() {
        if (!unlockVisible_) return;
        unlockVisible_ = false;
        unlockHovered_ = false;
        unlockTrackingLeave_ = false;
        if (unlockHwnd_) ShowWindow(unlockHwnd_, SW_HIDE);
    }

    void renderUnlockPill() {
        if (!unlockHwnd_ || !unlockVisible_ || unlockWidthPx_ <= 0 || unlockHeightPx_ <= 0) return;
        if (!renderTarget_ && !createRenderTarget()) return;
        if (!unlockSurface_.ensure(unlockWidthPx_, unlockHeightPx_)) return;

        const RECT bindRect{0, 0, unlockWidthPx_, unlockHeightPx_};
        if (FAILED(renderTarget_->BindDC(unlockSurface_.hdc, &bindRect))) return;

        const float dipW = static_cast<float>(unlockWidthPx_) / dpiScale_;
        const float dipH = static_cast<float>(unlockHeightPx_) / dpiScale_;
        const bool light = (state_.scheme == "light");
        const D2D1_COLOR_F accent = makeLuminousAccent(state_.accent, state_.theme);

        renderTarget_->BeginDraw();
        renderTarget_->SetTransform(D2D1::Matrix3x2F::Scale(dpiScale_, dpiScale_));
        renderTarget_->SetAntialiasMode(D2D1_ANTIALIAS_MODE_PER_PRIMITIVE);
        renderTarget_->SetTextAntialiasMode(D2D1_TEXT_ANTIALIAS_MODE_GRAYSCALE);
        renderTarget_->Clear(D2D1::ColorF(0.0f, 0.0f, 0.0f, 0.0f));

        const D2D1_RECT_F pillBox = D2D1::RectF(2.0f, 1.5f, dipW - 2.0f, dipH - 3.5f);
        const float radius = (pillBox.bottom - pillBox.top) * 0.5f;
        const D2D1_ROUNDED_RECT pill = D2D1::RoundedRect(pillBox, radius, radius);

        ComPtr<ID2D1SolidColorBrush> shadowBrush;
        renderTarget_->CreateSolidColorBrush(D2D1::ColorF(0.0f, 0.0f, 0.0f, 0.24f), shadowBrush.GetAddressOf());
        if (shadowBrush) {
            renderTarget_->FillRoundedRectangle(
                D2D1::RoundedRect(D2D1::RectF(pillBox.left, pillBox.top + 1.5f, pillBox.right, pillBox.bottom + 2.0f), radius, radius),
                shadowBrush.Get());
        }

        if (unlockHovered_) {
            ComPtr<ID2D1SolidColorBrush> bgBrush;
            renderTarget_->CreateSolidColorBrush(D2D1::ColorF(accent.r, accent.g, accent.b, 0.94f), bgBrush.GetAddressOf());
            if (bgBrush) renderTarget_->FillRoundedRectangle(pill, bgBrush.Get());
        } else {
            D2D1_GRADIENT_STOP stops[2];
            stops[0].position = 0.0f;
            stops[1].position = 1.0f;
            if (light) {
                stops[0].color = D2D1::ColorF(0.99f, 0.992f, 1.0f, 0.93f);
                stops[1].color = D2D1::ColorF(0.93f, 0.94f, 0.965f, 0.90f);
            } else {
                stops[0].color = D2D1::ColorF(0.16f, 0.17f, 0.21f, 0.88f);
                stops[1].color = D2D1::ColorF(0.09f, 0.10f, 0.13f, 0.92f);
            }
            ComPtr<ID2D1GradientStopCollection> stopCol;
            ComPtr<ID2D1LinearGradientBrush> bgBrush;
            if (SUCCEEDED(renderTarget_->CreateGradientStopCollection(stops, 2, stopCol.GetAddressOf()))) {
                renderTarget_->CreateLinearGradientBrush(
                    D2D1::LinearGradientBrushProperties({0.0f, pillBox.top}, {0.0f, pillBox.bottom}),
                    stopCol.Get(), bgBrush.GetAddressOf());
            }
            if (bgBrush) renderTarget_->FillRoundedRectangle(pill, bgBrush.Get());
        }

        ComPtr<ID2D1SolidColorBrush> rimBrush;
        const D2D1_COLOR_F rimCol = (light && !unlockHovered_)
            ? D2D1::ColorF(0.06f, 0.08f, 0.14f, 0.09f)
            : D2D1::ColorF(1.0f, 1.0f, 1.0f, 0.14f);
        renderTarget_->CreateSolidColorBrush(rimCol, rimBrush.GetAddressOf());
        if (rimBrush) renderTarget_->DrawRoundedRectangle(pill, rimBrush.Get(), 0.75f);

        const D2D1_COLOR_F fgCol = (light && !unlockHovered_)
            ? D2D1::ColorF(0.10f, 0.11f, 0.15f, 0.94f)
            : D2D1::ColorF(1.0f, 1.0f, 1.0f, 0.98f);
        ComPtr<ID2D1SolidColorBrush> textBrush;
        renderTarget_->CreateSolidColorBrush(fgCol, textBrush.GetAddressOf());
        if (textBrush) {
            // Compact open-padlock icon on the left side of the pill.
            const float icx = pillBox.left + 19.0f;
            const float icy = (pillBox.top + pillBox.bottom) * 0.5f;
            renderTarget_->DrawRoundedRectangle(
                D2D1::RoundedRect(D2D1::RectF(icx - 3.8f, icy - 0.5f, icx + 3.8f, icy + 4.4f), 1.3f, 1.3f),
                textBrush.Get(), 1.35f);
            ComPtr<ID2D1PathGeometry> shackle;
            if (SUCCEEDED(d2dFactory_->CreatePathGeometry(shackle.GetAddressOf()))) {
                ComPtr<ID2D1GeometrySink> sink;
                if (SUCCEEDED(shackle->Open(sink.GetAddressOf()))) {
                    sink->BeginFigure({icx - 2.4f, icy - 0.5f}, D2D1_FIGURE_BEGIN_HOLLOW);
                    sink->AddLine({icx - 2.4f, icy - 2.6f});
                    sink->AddArc(D2D1::ArcSegment(
                        {icx + 2.4f, icy - 2.6f}, D2D1::SizeF(2.4f, 2.4f), 0.0f,
                        D2D1_SWEEP_DIRECTION_CLOCKWISE, D2D1_ARC_SIZE_SMALL));
                    sink->EndFigure(D2D1_FIGURE_END_OPEN);
                    sink->Close();
                    renderTarget_->DrawGeometry(shackle.Get(), textBrush.Get(), 1.35f);
                }
            }

            ComPtr<IDWriteTextFormat> fmt;
            if (SUCCEEDED(dwriteFactory_->CreateTextFormat(
                    L"Microsoft YaHei UI", nullptr, DWRITE_FONT_WEIGHT_SEMI_BOLD,
                    DWRITE_FONT_STYLE_NORMAL, DWRITE_FONT_STRETCH_NORMAL,
                    12.0f, L"zh-CN", fmt.GetAddressOf()))) {
                fmt->SetTextAlignment(DWRITE_TEXT_ALIGNMENT_CENTER);
                fmt->SetParagraphAlignment(DWRITE_PARAGRAPH_ALIGNMENT_CENTER);
                const wchar_t* label = L"\x89E3\x9501";  // Unlock
                renderTarget_->DrawTextW(label, 2, fmt.Get(),
                                         D2D1::RectF(pillBox.left + 26.0f, pillBox.top, pillBox.right - 8.0f, pillBox.bottom),
                                         textBrush.Get());
            }
        }

        const HRESULT endHr = renderTarget_->EndDraw();
        if (endHr == D2DERR_RECREATE_TARGET) {
            if (!retryingUnlockRender_ && createRenderTarget()) {
                retryingUnlockRender_ = true;
                renderUnlockPill();
                retryingUnlockRender_ = false;
            }
            return;
        }

        POINT ptDst{unlockX_, unlockY_};
        SIZE sz{unlockWidthPx_, unlockHeightPx_};
        POINT ptSrc{0, 0};
        BLENDFUNCTION blend{AC_SRC_OVER, 0, 255, AC_SRC_ALPHA};
        UpdateLayeredWindow(unlockHwnd_, nullptr, &ptDst, &sz, unlockSurface_.hdc, &ptSrc, 0, &blend, ULW_ALPHA);
    }

    void handleButtonClick(ButtonId id) {
        switch (id) {
            case ButtonId::Prev:
                pushCommand(R"({"action":"prev"})");
                break;
            case ButtonId::Toggle:
                pushCommand(R"({"action":"toggle"})");
                break;
            case ButtonId::Next:
                pushCommand(R"({"action":"next"})");
                break;
            case ButtonId::FontDown: {
                const int nextSize = std::max(kMinFontSize, state_.fontSize - 2);
                if (nextSize != state_.fontSize) {
                    state_.fontSize = nextSize;
                    const int bottom = posY_ + heightPx_;
                    const int centerX = posX_ + widthPx_ / 2;
                    heightPx_ = computePixelHeight();
                    setClampedPosition(centerX - widthPx_ / 2, bottom - heightPx_);
                    renderMain();
                    pushCommand("{\"action\":\"fontSize\",\"value\":" + std::to_string(nextSize) + "}");
                }
                break;
            }
            case ButtonId::FontUp: {
                const int nextSize = std::min(kMaxFontSize, state_.fontSize + 2);
                if (nextSize != state_.fontSize) {
                    state_.fontSize = nextSize;
                    const int bottom = posY_ + heightPx_;
                    const int centerX = posX_ + widthPx_ / 2;
                    heightPx_ = computePixelHeight();
                    setClampedPosition(centerX - widthPx_ / 2, bottom - heightPx_);
                    renderMain();
                    pushCommand("{\"action\":\"fontSize\",\"value\":" + std::to_string(nextSize) + "}");
                }
                break;
            }
            case ButtonId::Translation:
                state_.translation = !state_.translation;
                renderMain();
                pushCommand(std::string("{\"action\":\"translation\",\"value\":") +
                            (state_.translation ? "true}" : "false}"));
                break;
            case ButtonId::Romanization:
                state_.romanization = !state_.romanization;
                renderMain();
                pushCommand(std::string("{\"action\":\"romanization\",\"value\":") +
                            (state_.romanization ? "true}" : "false}"));
                break;
            case ButtonId::DualLine:
                state_.dualLine = !state_.dualLine;
                renderMain();
                pushCommand(std::string("{\"action\":\"dualLine\",\"value\":") +
                            (state_.dualLine ? "true}" : "false}"));
                break;
            case ButtonId::Lock:
                state_.locked = true;
                hovered_ = false;
                hoverAlpha_ = 0.0f;
                hoveredButton_ = ButtonId::None;
                applyLockStyle(true);
                renderMain();
                updateTimers();
                pushCommand(R"({"action":"lock","value":true})");
                break;
            case ButtonId::Close:
                hide();
                pushCommand(R"({"action":"close"})");
                break;
            default:
                break;
        }
    }

    LRESULT handleMainMessage(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
        switch (msg) {
            case WM_MOUSEACTIVATE:
                return MA_NOACTIVATE;
            case WM_SETCURSOR:
                if (LOWORD(lParam) == HTCLIENT && !state_.locked) {
                    SetCursor(LoadCursorW(nullptr, hoveredButton_ != ButtonId::None ? IDC_HAND : IDC_SIZEALL));
                    return TRUE;
                }
                break;
            case WM_MOUSEMOVE: {
                if (state_.locked) return 0;
                if (!trackingLeave_) {
                    TRACKMOUSEEVENT tme{sizeof(tme), TME_LEAVE, hwnd, 0};
                    if (TrackMouseEvent(&tme)) trackingLeave_ = true;
                }
                if (dragging_) {
                    POINT cur{};
                    if (GetCursorPos(&cur)) {
                        const int dx = cur.x - dragStartCursor_.x;
                        const int dy = cur.y - dragStartCursor_.y;
                        if (std::abs(dx) > 2 || std::abs(dy) > 2) dragMoved_ = true;
                        setClampedPosition(dragStartWin_.x + dx, dragStartWin_.y + dy);
                        SetWindowPos(hwnd_, HWND_TOPMOST, posX_, posY_, 0, 0,
                                     SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER);
                    }
                    return 0;
                }
                const float dipX = static_cast<float>(GET_X_LPARAM(lParam)) / dpiScale_;
                const float dipY = static_cast<float>(GET_Y_LPARAM(lParam)) / dpiScale_;
                const ButtonId nextBtn = hitTestButton(dipX, dipY);
                const bool needRepaint = (!hovered_) || (nextBtn != hoveredButton_);
                hovered_ = true;
                hoveredButton_ = nextBtn;
                if (needRepaint) renderMain();
                updateTimers();
                return 0;
            }
            case WM_MOUSELEAVE:
                trackingLeave_ = false;
                if (!dragging_) {
                    hovered_ = false;
                    hoveredButton_ = ButtonId::None;
                    pressedButton_ = ButtonId::None;
                    updateTimers();
                }
                return 0;
            case WM_LBUTTONDOWN: {
                if (state_.locked) return 0;
                const float dipX = static_cast<float>(GET_X_LPARAM(lParam)) / dpiScale_;
                const float dipY = static_cast<float>(GET_Y_LPARAM(lParam)) / dpiScale_;
                const ButtonId hit = hitTestButton(dipX, dipY);
                if (hit != ButtonId::None) {
                    pressedButton_ = hit;
                    SetCapture(hwnd);
                } else {
                    dragging_ = true;
                    dragMoved_ = false;
                    GetCursorPos(&dragStartCursor_);
                    dragStartWin_ = {posX_, posY_};
                    SetCapture(hwnd);
                    renderMain();
                }
                return 0;
            }
            case WM_LBUTTONUP: {
                // Capture state before ReleaseCapture(), which synchronously dispatches WM_CAPTURECHANGED.
                const bool wasDragging = dragging_;
                const bool wasDragMoved = dragMoved_;
                const ButtonId wasPressed = pressedButton_;
                dragging_ = false;
                dragMoved_ = false;
                pressedButton_ = ButtonId::None;
                if (GetCapture() == hwnd) ReleaseCapture();
                if (wasDragging) {
                    renderMain();
                    if (wasDragMoved) {
                        pushCommand("{\"action\":\"move\",\"x\":" + std::to_string(posX_) +
                                    ",\"y\":" + std::to_string(posY_) + "}");
                    }
                    return 0;
                }
                if (wasPressed != ButtonId::None) {
                    const float dipX = static_cast<float>(GET_X_LPARAM(lParam)) / dpiScale_;
                    const float dipY = static_cast<float>(GET_Y_LPARAM(lParam)) / dpiScale_;
                    const ButtonId hit = hitTestButton(dipX, dipY);
                    if (hit == wasPressed) handleButtonClick(wasPressed);
                }
                return 0;
            }
            case WM_LBUTTONDBLCLK: {
                if (state_.locked) return 0;
                const float dipX = static_cast<float>(GET_X_LPARAM(lParam)) / dpiScale_;
                const float dipY = static_cast<float>(GET_Y_LPARAM(lParam)) / dpiScale_;
                if (hitTestButton(dipX, dipY) == ButtonId::None) {
                    pushCommand(R"({"action":"main"})");
                }
                return 0;
            }
            case WM_CAPTURECHANGED:
                dragging_ = false;
                dragMoved_ = false;
                pressedButton_ = ButtonId::None;
                if (visible_) {
                    renderMain();
                    updateTimers();
                }
                return 0;
            case WM_TIMER:
                if (wParam == kTimerFrame) {
                    bool dirty = false;
                    if (!state_.locked) {
                        const float target = hovered_ ? 1.0f : 0.0f;
                        const float step = hovered_ ? 0.14f : 0.10f;
                        if (std::abs(hoverAlpha_ - target) <= step) {
                            if (hoverAlpha_ != target) { hoverAlpha_ = target; dirty = true; }
                        } else {
                            hoverAlpha_ += (target > hoverAlpha_ ? step : -step);
                            dirty = true;
                        }
                    }
                    if (state_.playing && !state_.words.empty()) dirty = true;
                    if (isLineEntering()) dirty = true;
                    if (dirty) renderMain();
                    updateTimers();
                } else if (wParam == kTimerLockProbe) {
                    if (visible_ && state_.locked) {
                        POINT pt{};
                        if (GetCursorPos(&pt)) {
                            const RECT mainRc{posX_, posY_, posX_ + widthPx_, posY_ + heightPx_};
                            const RECT pillRc{unlockX_, unlockY_, unlockX_ + unlockWidthPx_, unlockY_ + unlockHeightPx_};
                            const bool over = PtInRect(&mainRc, pt) || (unlockVisible_ && PtInRect(&pillRc, pt));
                            if (over) {
                                lockLeaveTicks_ = 0;
                                if (!unlockVisible_) showUnlockPill();
                            } else if (unlockVisible_) {
                                if (++lockLeaveTicks_ >= 3) hideUnlockPill();
                            }
                        }
                    }
                } else if (wParam == kTimerWatchdog) {
                    if (visible_ && Clock::now() - lastUpdateAt_ > 45s) {
                        bool expired = false;
                        {
                            auto& b = bridge();
                            std::lock_guard lock(b.mutex);
                            if (Clock::now() - b.lastSeen > 45s) {
                                b.active = false;
                                b.commands.clear();
                                b.outgoing.notify_all();
                                expired = true;
                            }
                        }
                        if (expired) hide();
                    }
                }
                return 0;
            case WM_DPICHANGED: {
                const float nextScale = std::clamp(static_cast<float>(HIWORD(wParam)) / 96.0f, 1.0f, 4.0f);
                if (std::abs(nextScale - dpiScale_) > 0.01f) {
                    dpiScale_ = nextScale;
                    widthPx_ = computePixelWidth();
                    heightPx_ = computePixelHeight();
                    setClampedPosition(posX_, posY_);
                    if (dragging_) {
                        GetCursorPos(&dragStartCursor_);
                        dragStartWin_ = {posX_, posY_};
                    }
                    if (visible_) {
                        renderMain();
                        if (state_.locked && unlockVisible_) showUnlockPill();
                    }
                }
                return 0;
            }
            case kMsgApplyState:
                drainJobs();
                return 0;
            case kMsgShutdownTest:
                lastOwner_ = 0;
                lastSequence_ = 0;
                hide();
                return 0;
            default:
                break;
        }
        return DefWindowProcW(hwnd, msg, wParam, lParam);
    }

    LRESULT handleUnlockMessage(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
        switch (msg) {
            case WM_MOUSEACTIVATE:
                return MA_NOACTIVATE;
            case WM_MOUSEMOVE:
                if (!unlockTrackingLeave_) {
                    TRACKMOUSEEVENT tme{sizeof(tme), TME_LEAVE, hwnd, 0};
                    if (TrackMouseEvent(&tme)) unlockTrackingLeave_ = true;
                }
                if (!unlockHovered_) {
                    unlockHovered_ = true;
                    renderUnlockPill();
                }
                return 0;
            case WM_MOUSELEAVE:
                unlockTrackingLeave_ = false;
                if (unlockHovered_) {
                    unlockHovered_ = false;
                    renderUnlockPill();
                }
                return 0;
            case WM_LBUTTONUP: {
                state_.locked = false;
                hideUnlockPill();
                applyLockStyle(false);
                POINT pt{};
                const RECT mainRc{posX_, posY_, posX_ + widthPx_, posY_ + heightPx_};
                const bool overMain = GetCursorPos(&pt) && PtInRect(&mainRc, pt);
                hovered_ = overMain;
                hoverAlpha_ = overMain ? 1.0f : 0.0f;
                trackingLeave_ = false;
                if (overMain && hwnd_) {
                    TRACKMOUSEEVENT tme{sizeof(tme), TME_LEAVE, hwnd_, 0};
                    if (TrackMouseEvent(&tme)) trackingLeave_ = true;
                }
                renderMain();
                updateTimers();
                pushCommand(R"({"action":"lock","value":false})");
                return 0;
            }
            default:
                break;
        }
        return DefWindowProcW(hwnd, msg, wParam, lParam);
    }

    void drainJobs() {
        auto& b = bridge();
        for (;;) {
            std::shared_ptr<Work> job;
            {
                std::lock_guard lock(b.mutex);
                if (b.jobs.empty()) break;
                job = std::move(b.jobs.front());
                b.jobs.pop_front();
            }
            bool ok = false;
            try {
                ok = applyState(std::move(job->state));
            } catch (...) {
                ok = false;
            }
            {
                std::lock_guard lock(b.mutex);
                if (ok) {
                    if (b.owner != lastOwner_) b.commands.clear();
                    b.owner = lastOwner_;
                    b.active = visible_;
                    b.lastSeen = Clock::now();
                    if (!visible_) b.commands.clear();
                    b.outgoing.notify_all();
                }
            }
            job->done.set_value(ok);
        }
    }

    static LRESULT CALLBACK MainWndProc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
        OverlayWindow* self = nullptr;
        if (msg == WM_NCCREATE) {
            const auto* cs = reinterpret_cast<const CREATESTRUCTW*>(lParam);
            self = static_cast<OverlayWindow*>(cs->lpCreateParams);
            SetWindowLongPtrW(hwnd, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(self));
        } else {
            self = reinterpret_cast<OverlayWindow*>(GetWindowLongPtrW(hwnd, GWLP_USERDATA));
        }
        return self ? self->handleMainMessage(hwnd, msg, wParam, lParam)
                    : DefWindowProcW(hwnd, msg, wParam, lParam);
    }

    static LRESULT CALLBACK UnlockWndProc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
        OverlayWindow* self = nullptr;
        if (msg == WM_NCCREATE) {
            const auto* cs = reinterpret_cast<const CREATESTRUCTW*>(lParam);
            self = static_cast<OverlayWindow*>(cs->lpCreateParams);
            SetWindowLongPtrW(hwnd, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(self));
        } else {
            self = reinterpret_cast<OverlayWindow*>(GetWindowLongPtrW(hwnd, GWLP_USERDATA));
        }
        return self ? self->handleUnlockMessage(hwnd, msg, wParam, lParam)
                    : DefWindowProcW(hwnd, msg, wParam, lParam);
    }

    ComPtr<ID2D1Factory> d2dFactory_;
    ComPtr<IDWriteFactory> dwriteFactory_;
    ComPtr<ID2D1DCRenderTarget> renderTarget_;
    DibSurface mainSurface_;
    DibSurface unlockSurface_;

    HWND hwnd_{};
    HWND unlockHwnd_{};
    float dpiScale_{1.0f};
    int posX_{0}, posY_{0}, widthPx_{0}, heightPx_{0};
    int unlockX_{0}, unlockY_{0}, unlockWidthPx_{0}, unlockHeightPx_{0};

    State state_;
    long long lastOwner_{};
    long long lastSequence_{};
    long long anchorPosMs_{};
    Clock::time_point anchorAt_{};
    Clock::time_point lineChangedAt_{};
    Clock::time_point lastUpdateAt_{};
    WordLineCache wordCache_;

    bool visible_{false};
    bool hovered_{false};
    bool trackingLeave_{false};
    float hoverAlpha_{0.0f};
    ButtonId hoveredButton_{ButtonId::None};
    ButtonId pressedButton_{ButtonId::None};
    bool dragging_{false};
    bool dragMoved_{false};
    POINT dragStartCursor_{};
    POINT dragStartWin_{};
    bool frameTimerOn_{false};
    bool lockProbeOn_{false};
    bool unlockVisible_{false};
    bool unlockHovered_{false};
    bool unlockTrackingLeave_{false};
    int lockLeaveTicks_{0};
    bool retryingRender_{false};
    bool retryingUnlockRender_{false};
};

void uiThreadMain() {
    const bool comInit = SUCCEEDED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED));
    {
        OverlayWindow overlay;
        if (!overlay.init()) {
            overlay.shutdown();
            auto& b = bridge();
            {
                std::lock_guard lock(b.mutex);
                b.mainHwnd = nullptr;
                b.threadId = 0;
                b.threadStarted = false;
            }
            b.readyCv.notify_all();
        } else {
            auto& b = bridge();
            {
                std::lock_guard lock(b.mutex);
                b.mainHwnd = overlay.hwnd();
                b.threadId = GetCurrentThreadId();
            }
            b.readyCv.notify_all();

            MSG msg{};
            while (GetMessageW(&msg, nullptr, 0, 0) > 0) {
                TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
            overlay.shutdown();
            {
                std::lock_guard lock(b.mutex);
                b.mainHwnd = nullptr;
                b.threadId = 0;
                b.threadStarted = false;
            }
            b.readyCv.notify_all();
        }
    }
    if (comInit) CoUninitialize();
}

HWND ensureUiWindow() {
    auto& b = bridge();
    std::unique_lock lock(b.mutex);
    if (b.mainHwnd) return b.mainHwnd;
    if (!b.threadStarted) {
        b.threadStarted = true;
        try {
            std::thread(uiThreadMain).detach();
        } catch (...) {
            b.threadStarted = false;
            b.readyCv.notify_all();
            return nullptr;
        }
    }
    b.readyCv.wait_for(lock, 5s, [&] { return b.mainHwnd != nullptr || !b.threadStarted; });
    return b.mainHwnd;
}

}  // namespace

bool update(State state) {
    HWND hwnd = ensureUiWindow();
    if (!hwnd) return false;

    auto job = std::make_shared<Work>();
    job->state = std::move(state);
    auto future = job->done.get_future();

    auto& b = bridge();
    {
        std::lock_guard lock(b.mutex);
        while (b.jobs.size() >= 8) {
            b.jobs.front()->done.set_value(false);
            b.jobs.pop_front();
        }
        b.jobs.push_back(job);
    }
    if (!PostMessageW(hwnd, kMsgApplyState, 0, 0)) {
        return false;
    }
    if (future.wait_for(3s) != std::future_status::ready) return false;
    return future.get();
}

std::string poll(long long owner) {
    auto& b = bridge();
    std::unique_lock lock(b.mutex);
    if (!b.active || b.owner != owner) return R"({"inactive":true})";
    b.lastSeen = Clock::now();
    if (b.commands.empty()) {
        if (b.waiting) return R"({"action":""})";
        b.waiting = true;
        b.outgoing.wait_for(lock, 15s, [&] {
            return !b.active || b.owner != owner || !b.commands.empty();
        });
        b.waiting = false;
    }
    if (!b.active || b.owner != owner) return R"({"inactive":true})";
    b.lastSeen = Clock::now();
    if (b.commands.empty()) return R"({"action":""})";
    auto next = std::move(b.commands.front());
    b.commands.pop_front();
    return next;
}

void resetForTest() {
    auto& b = bridge();
    HWND hwnd = nullptr;
    {
        std::lock_guard lock(b.mutex);
        b.active = false;
        b.owner = 0;
        b.commands.clear();
        b.outgoing.notify_all();
        hwnd = b.mainHwnd;
    }
    if (hwnd) {
        SendMessageW(hwnd, kMsgShutdownTest, 0, 0);
    }
}

}  // namespace nicencm::desktop_lyrics
