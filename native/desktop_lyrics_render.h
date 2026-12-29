#pragma once

#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#include <d2d1.h>
#include <dwrite.h>
#include <wrl/client.h>

#include <algorithm>
#include <cwchar>

namespace nicencm::desktop_lyrics::detail {

enum class ButtonId {
    None = -1,
    Prev = 0,
    Toggle,
    Next,
    FontDown,
    FontUp,
    Translation,
    Romanization,
    DualLine,
    Lock,
    Close
};

struct ButtonDef {
    ButtonId id;
    float x;
    float y;
    float w;
    float h;
};

inline float windowDpiScale(HWND hwnd) {
    using GetDpiFn = UINT(WINAPI*)(HWND);
    static const auto getDpi = reinterpret_cast<GetDpiFn>(
        GetProcAddress(GetModuleHandleW(L"user32.dll"), "GetDpiForWindow"));
    if (getDpi && hwnd) {
        const UINT dpi = getDpi(hwnd);
        if (dpi >= 96 && dpi <= 480) return static_cast<float>(dpi) / 96.0f;
    }
    HDC hdc = GetDC(hwnd);
    const int dpi = hdc ? GetDeviceCaps(hdc, LOGPIXELSX) : 96;
    if (hdc) ReleaseDC(hwnd, hdc);
    return std::clamp(static_cast<float>(dpi) / 96.0f, 1.0f, 4.0f);
}

struct DibSurface {
    HDC hdc{};
    HBITMAP bitmap{};
    HBITMAP oldBitmap{};
    void* bits{};
    int width{};
    int height{};

    ~DibSurface() { release(); }

    void release() {
        if (hdc) {
            if (oldBitmap) SelectObject(hdc, oldBitmap);
            if (bitmap) DeleteObject(bitmap);
            DeleteDC(hdc);
        }
        hdc = nullptr;
        bitmap = nullptr;
        oldBitmap = nullptr;
        bits = nullptr;
        width = 0;
        height = 0;
    }

    bool ensure(int w, int h) {
        if (w <= 0 || h <= 0) return false;
        if (hdc && width == w && height == h) return true;
        release();
        HDC screen = GetDC(nullptr);
        hdc = CreateCompatibleDC(screen);
        if (screen) ReleaseDC(nullptr, screen);
        if (!hdc) return false;

        BITMAPINFO bmi{};
        bmi.bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
        bmi.bmiHeader.biWidth = w;
        bmi.bmiHeader.biHeight = -h;  // Top-down DIB.
        bmi.bmiHeader.biPlanes = 1;
        bmi.bmiHeader.biBitCount = 32;
        bmi.bmiHeader.biCompression = BI_RGB;

        bitmap = CreateDIBSection(hdc, &bmi, DIB_RGB_COLORS, &bits, nullptr, 0);
        if (!bitmap || !bits) {
            release();
            return false;
        }
        oldBitmap = static_cast<HBITMAP>(SelectObject(hdc, bitmap));
        width = w;
        height = h;
        return true;
    }
};

inline void drawSoftShadow(ID2D1RenderTarget* rt, IDWriteTextLayout* layout,
                           float x, float y, float fontSize, float shadowAlpha) {
    using Microsoft::WRL::ComPtr;
    if (!layout || shadowAlpha <= 0.01f) return;
    const float s = std::clamp(fontSize / 32.0f, 0.70f, 1.32f);

    // Tier 1: Wide soft ambient shadow for separation over busy/colorful wallpapers.
    ComPtr<ID2D1SolidColorBrush> wideBrush;
    rt->CreateSolidColorBrush(D2D1::ColorF(0.02f, 0.03f, 0.05f, std::clamp(0.11f * shadowAlpha, 0.0f, 0.65f)), wideBrush.GetAddressOf());
    if (wideBrush) {
        const float rx = 1.95f * s;
        const float dy = 1.45f * s;
        const float ry = 1.35f * s;
        const D2D1_POINT_2F ring[6] = {
            {-rx, dy}, {rx, dy},
            {-rx * 0.62f, dy - ry * 0.78f}, {rx * 0.62f, dy - ry * 0.78f},
            {-rx * 0.62f, dy + ry * 0.95f}, {rx * 0.62f, dy + ry * 0.95f}
        };
        for (const auto& o : ring) {
            rt->DrawTextLayout(D2D1::Point2F(x + o.x, y + o.y), layout, wideBrush.Get());
        }
    }

    // Tier 2: Subpixel-tight dark charcoal contour around all edges so bright text stays crisp on pure white pages
    // without creating a chunky blocky black outline.
    ComPtr<ID2D1SolidColorBrush> contourBrush;
    rt->CreateSolidColorBrush(D2D1::ColorF(0.03f, 0.04f, 0.07f, std::clamp(0.27f * shadowAlpha, 0.0f, 0.88f)), contourBrush.GetAddressOf());
    if (contourBrush) {
        const float r = 0.85f * s;
        const float d = r * 0.71f;
        const D2D1_POINT_2F contour[8] = {
            {-r, 0.0f}, {r, 0.0f}, {0.0f, -r}, {0.0f, r},
            {-d, -d}, {d, -d}, {-d, d}, {d, d}
        };
        for (const auto& o : contour) {
            rt->DrawTextLayout(D2D1::Point2F(x + o.x, y + o.y), layout, contourBrush.Get());
        }
    }

    // Tier 3: Grounded downward drop shadow for floating depth.
    ComPtr<ID2D1SolidColorBrush> contactBrush;
    rt->CreateSolidColorBrush(D2D1::ColorF(0.01f, 0.02f, 0.04f, std::clamp(0.42f * shadowAlpha, 0.0f, 0.95f)), contactBrush.GetAddressOf());
    if (contactBrush) {
        rt->DrawTextLayout(D2D1::Point2F(x, y + 1.45f * s), layout, contactBrush.Get());
    }
}

inline void drawSoftShadowText(ID2D1RenderTarget* rt, IDWriteTextLayout* layout,
                               float x, float y, float fontSize, float shadowAlpha,
                               ID2D1Brush* fillBrush) {
    drawSoftShadow(rt, layout, x, y, fontSize, shadowAlpha);
    if (fillBrush) {
        rt->DrawTextLayout(D2D1::Point2F(x, y), layout, fillBrush);
    }
}

inline void drawActiveWordBloom(ID2D1RenderTarget* rt, IDWriteTextLayout* layout,
                                float x, float y, float fontSize,
                                const D2D1_COLOR_F& accentColor, float glowAlpha) {
    using Microsoft::WRL::ComPtr;
    if (!layout || glowAlpha <= 0.015f) return;
    const float s = std::clamp(fontSize / 32.0f, 0.72f, 1.32f);
    const float br = accentColor.r + (1.0f - accentColor.r) * 0.35f;
    const float bg = accentColor.g + (1.0f - accentColor.g) * 0.35f;
    const float bb = accentColor.b + (1.0f - accentColor.b) * 0.35f;
    ComPtr<ID2D1SolidColorBrush> bloomBrush;
    rt->CreateSolidColorBrush(D2D1::ColorF(br, bg, bb, 0.14f * glowAlpha), bloomBrush.GetAddressOf());
    if (!bloomBrush) return;
    const float d = 1.35f * s;
    const D2D1_POINT_2F offsets[4] = {{-d, -d * 0.65f}, {d, -d * 0.65f}, {-d, d * 0.65f}, {d, d * 0.65f}};
    for (const auto& o : offsets) {
        rt->DrawTextLayout(D2D1::Point2F(x + o.x, y + o.y), layout, bloomBrush.Get());
    }
}

inline void drawToolbarIcon(ID2D1Factory* d2dFactory, IDWriteFactory* dwriteFactory,
                            ID2D1RenderTarget* rt, const ButtonDef& btn,
                            ID2D1Brush* brush, bool playing, bool dualLine) {
    using Microsoft::WRL::ComPtr;
    const float cx = btn.x + btn.w * 0.5f;
    const float cy = btn.y + btn.h * 0.5f;
    const float sw = 1.6f;

    auto drawLabel = [&](const wchar_t* text, float size) {
        ComPtr<IDWriteTextFormat> fmt;
        if (FAILED(dwriteFactory->CreateTextFormat(
                L"Microsoft YaHei UI", nullptr, DWRITE_FONT_WEIGHT_SEMI_BOLD,
                DWRITE_FONT_STYLE_NORMAL, DWRITE_FONT_STRETCH_NORMAL,
                size, L"zh-CN", fmt.GetAddressOf()))) return;
        fmt->SetTextAlignment(DWRITE_TEXT_ALIGNMENT_CENTER);
        fmt->SetParagraphAlignment(DWRITE_PARAGRAPH_ALIGNMENT_CENTER);
        const D2D1_RECT_F r = D2D1::RectF(btn.x, btn.y, btn.x + btn.w, btn.y + btn.h);
        rt->DrawTextW(text, static_cast<UINT32>(wcslen(text)), fmt.Get(), r, brush);
    };

    auto drawTriangle = [&](D2D1_POINT_2F p0, D2D1_POINT_2F p1, D2D1_POINT_2F p2) {
        ComPtr<ID2D1PathGeometry> path;
        if (FAILED(d2dFactory->CreatePathGeometry(path.GetAddressOf()))) return;
        ComPtr<ID2D1GeometrySink> sink;
        if (FAILED(path->Open(sink.GetAddressOf()))) return;
        sink->BeginFigure(p0, D2D1_FIGURE_BEGIN_FILLED);
        sink->AddLine(p1);
        sink->AddLine(p2);
        sink->EndFigure(D2D1_FIGURE_END_CLOSED);
        sink->Close();
        rt->FillGeometry(path.Get(), brush);
    };

    switch (btn.id) {
        case ButtonId::Prev:
            rt->FillRectangle(D2D1::RectF(cx - 5.5f, cy - 5.0f, cx - 3.7f, cy + 5.0f), brush);
            drawTriangle({cx + 5.0f, cy - 5.0f}, {cx - 2.6f, cy}, {cx + 5.0f, cy + 5.0f});
            break;
        case ButtonId::Next:
            rt->FillRectangle(D2D1::RectF(cx + 3.7f, cy - 5.0f, cx + 5.5f, cy + 5.0f), brush);
            drawTriangle({cx - 5.0f, cy - 5.0f}, {cx + 2.6f, cy}, {cx - 5.0f, cy + 5.0f});
            break;
        case ButtonId::Toggle:
            if (playing) {
                rt->FillRoundedRectangle(D2D1::RoundedRect(D2D1::RectF(cx - 4.5f, cy - 5.2f, cx - 1.5f, cy + 5.2f), 1.0f, 1.0f), brush);
                rt->FillRoundedRectangle(D2D1::RoundedRect(D2D1::RectF(cx + 1.5f, cy - 5.2f, cx + 4.5f, cy + 5.2f), 1.0f, 1.0f), brush);
            } else {
                drawTriangle({cx - 3.5f, cy - 5.5f}, {cx + 5.5f, cy}, {cx - 3.5f, cy + 5.5f});
            }
            break;
        case ButtonId::FontDown:
            drawLabel(L"A-", 11.5f);
            break;
        case ButtonId::FontUp:
            drawLabel(L"A+", 11.5f);
            break;
        case ButtonId::Translation:
            drawLabel(L"\x8BD1", 12.0f);  // Translation
            break;
        case ButtonId::Romanization:
            drawLabel(L"\x97F3", 12.0f);  // Romanization
            break;
        case ButtonId::DualLine:
            drawLabel(dualLine ? L"\x53CC" : L"\x5355", 12.0f);  // Dual / Single
            break;
        case ButtonId::Lock: {
            // Padlock body + shackle.
            rt->DrawRoundedRectangle(D2D1::RoundedRect(D2D1::RectF(cx - 4.5f, cy - 0.5f, cx + 4.5f, cy + 5.2f), 1.5f, 1.5f), brush, sw);
            ComPtr<ID2D1PathGeometry> arc;
            if (SUCCEEDED(d2dFactory->CreatePathGeometry(arc.GetAddressOf()))) {
                ComPtr<ID2D1GeometrySink> sink;
                if (SUCCEEDED(arc->Open(sink.GetAddressOf()))) {
                    sink->BeginFigure({cx - 2.8f, cy - 0.5f}, D2D1_FIGURE_BEGIN_HOLLOW);
                    sink->AddLine({cx - 2.8f, cy - 2.8f});
                    sink->AddArc(D2D1::ArcSegment(
                        {cx + 2.8f, cy - 2.8f}, D2D1::SizeF(2.8f, 2.8f), 0.0f,
                        D2D1_SWEEP_DIRECTION_CLOCKWISE, D2D1_ARC_SIZE_SMALL));
                    sink->AddLine({cx + 2.8f, cy - 0.5f});
                    sink->EndFigure(D2D1_FIGURE_END_OPEN);
                    sink->Close();
                    rt->DrawGeometry(arc.Get(), brush, sw);
                }
            }
            break;
        }
        case ButtonId::Close:
            rt->DrawLine({cx - 4.2f, cy - 4.2f}, {cx + 4.2f, cy + 4.2f}, brush, sw);
            rt->DrawLine({cx + 4.2f, cy - 4.2f}, {cx - 4.2f, cy + 4.2f}, brush, sw);
            break;
        default:
            break;
    }
}

}  // namespace nicencm::desktop_lyrics::detail
