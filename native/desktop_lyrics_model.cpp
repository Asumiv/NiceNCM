#include "desktop_lyrics_model.h"

#include <algorithm>
#include <charconv>
#include <cmath>
#include <string_view>

namespace nicencm::desktop_lyrics {

namespace detail {

float easeOutCubic(float t) {
    const float c = std::clamp(t, 0.0f, 1.0f);
    const float inv = 1.0f - c;
    return 1.0f - inv * inv * inv;
}

bool isSplittableCjkChar(wchar_t ch) {
    return (ch >= 0x3400 && ch <= 0x4DBF) ||
           (ch >= 0x4E00 && ch <= 0x9FFF) ||
           (ch >= 0xF900 && ch <= 0xFAFF) ||
           (ch >= 0x3040 && ch <= 0x30FF) ||
           (ch >= 0xAC00 && ch <= 0xD7AF);
}

bool isAllWhitespace(const std::wstring& s) {
    for (wchar_t ch : s) {
        if (ch != L' ' && ch != L'\t' && ch != L'\r' && ch != L'\n' && ch != 0x3000) return false;
    }
    return true;
}

uint64_t hashWordTimings(const std::vector<WordTiming>& words) {
    uint64_t h = 14695981039346656037ULL;
    auto mix = [&](uint64_t v) {
        h ^= v;
        h *= 1099511628211ULL;
    };
    mix(static_cast<uint64_t>(words.size()));
    for (const auto& w : words) {
        mix(static_cast<uint64_t>(w.startChar));
        mix(static_cast<uint64_t>(w.charCount));
        mix(static_cast<uint64_t>(w.startMs));
        mix(static_cast<uint64_t>(w.endMs));
    }
    return h;
}

D2D1_COLOR_F makeLuminousAccent(const std::string& hex, const std::string& theme) {
    uint8_t r = 30, g = 215, b = 96;
    if (!parseHexColor(hex, r, g, b)) {
        if (theme == "apple") {
            r = 250; g = 56; b = 88;
        } else if (theme == "youtube") {
            r = 255; g = 0; b = 51;
        } else {
            r = 30; g = 215; b = 96;
        }
    }
    float rf = r / 255.0f;
    float gf = g / 255.0f;
    float bf = b / 255.0f;
    // Keep dark accents luminous on dark wallpapers while preserving rich saturation on pure white pages.
    const float lum = 0.2126f * rf + 0.7152f * gf + 0.0722f * bf;
    if (lum < 0.34f) {
        const float lift = std::clamp((0.38f - lum) * 0.92f, 0.0f, 0.42f);
        rf = rf + (1.0f - rf) * lift;
        gf = gf + (1.0f - gf) * lift;
        bf = bf + (1.0f - bf) * lift;
    } else if (lum > 0.80f) {
        // Slightly deepen near-white accents so sung lyrics still contrast clearly against white unsung text.
        const float shade = std::clamp((lum - 0.78f) * 1.1f, 0.0f, 0.24f);
        rf *= (1.0f - shade);
        gf *= (1.0f - shade);
        bf *= (1.0f - shade);
    }
    return D2D1::ColorF(rf, gf, bf, 1.0f);
}

D2D1_COLOR_F makeHighlightTopColor(const D2D1_COLOR_F& accent, float alpha) {
    return D2D1::ColorF(
        accent.r + (1.0f - accent.r) * 0.26f,
        accent.g + (1.0f - accent.g) * 0.26f,
        accent.b + (1.0f - accent.b) * 0.26f,
        alpha);
}

D2D1_COLOR_F makeHighlightBottomColor(const D2D1_COLOR_F& accent, float alpha) {
    return D2D1::ColorF(
        std::clamp(accent.r * 0.94f, 0.0f, 1.0f),
        std::clamp(accent.g * 0.94f, 0.0f, 1.0f),
        std::clamp(accent.b * 0.94f, 0.0f, 1.0f),
        alpha);
}

}  // namespace detail

std::vector<WordTiming> parseWordTimings(const std::string& encoded, size_t maxTextLen) {
    std::vector<WordTiming> out;
    if (encoded.empty() || maxTextLen == 0) return out;
    std::string_view sv(encoded);
    while (!sv.empty() && out.size() < 256) {
        const size_t sep = sv.find(';');
        std::string_view item = (sep == std::string_view::npos) ? sv : sv.substr(0, sep);
        sv = (sep == std::string_view::npos) ? std::string_view{} : sv.substr(sep + 1);
        if (item.empty()) continue;

        long long nums[4]{};
        size_t pos = 0;
        bool valid = true;
        for (int i = 0; i < 4; ++i) {
            const size_t comma = item.find(',', pos);
            const std::string_view part = (i == 3)
                ? item.substr(pos)
                : (comma == std::string_view::npos ? std::string_view{} : item.substr(pos, comma - pos));
            if (part.empty()) { valid = false; break; }
            const auto res = std::from_chars(part.data(), part.data() + part.size(), nums[i]);
            if (res.ec != std::errc{} || res.ptr != part.data() + part.size()) { valid = false; break; }
            if (i < 3) pos = comma + 1;
        }
        if (!valid) continue;
        if (nums[0] < 0 || nums[1] <= 0 || nums[2] < 0 || nums[3] < nums[2]) continue;
        if (static_cast<size_t>(nums[0]) >= maxTextLen) continue;
        const size_t clampedLen = std::min(static_cast<size_t>(nums[1]), maxTextLen - static_cast<size_t>(nums[0]));
        out.push_back({
            static_cast<uint32_t>(nums[0]),
            static_cast<uint32_t>(clampedLen),
            nums[2],
            std::max(nums[2] + 1, nums[3])
        });
    }
    return out;
}

WordMotion computeWordMotion(long long startMs, long long endMs, double nowMs, float fontSize) {
    WordMotion m{};
    const double start = static_cast<double>(startMs);
    const double end = std::max(start + 1.0, static_cast<double>(endMs));
    if (nowMs <= start) return m;

    const double duration = end - start;
    const double fillRaw = std::clamp((nowMs - start) / duration, 0.0, 1.0);
    m.fill = static_cast<float>(fillRaw);

    const float baseLift = std::clamp(fontSize * 0.11f, 2.4f, 5.4f);
    const float heldBoost = duration > 520.0
        ? std::clamp(static_cast<float>((duration - 520.0) / 900.0), 0.0f, 1.0f)
        : 0.0f;
    const float peakLift = std::clamp(fontSize * (0.032f + 0.022f * heldBoost), 0.7f, 2.4f);

    // Ensure short syllables glide smoothly upward instead of snapping.
    const double liftDuration = std::clamp(duration * 1.15, 220.0, 460.0);
    const float liftEase = detail::easeOutCubic(static_cast<float>((nowMs - start) / liftDuration));

    const double peakDuration = std::max(duration, 180.0);
    const double peakRaw = std::clamp((nowMs - start) / peakDuration, 0.0, 1.0);
    const float peak = (peakRaw > 0.0 && peakRaw < 1.0)
        ? static_cast<float>(std::sin(peakRaw * 3.14159265358979323846))
        : 0.0f;

    m.lift = baseLift * liftEase + peakLift * peak;
    m.glow = peak * (0.68f + 0.32f * heldBoost);
    return m;
}

bool parseHexColor(const std::string& hex, uint8_t& r, uint8_t& g, uint8_t& b) {
    std::string_view s(hex);
    if (!s.empty() && s.front() == '#') s.remove_prefix(1);
    auto nib = [](char c) -> int {
        if (c >= '0' && c <= '9') return c - '0';
        if (c >= 'a' && c <= 'f') return c - 'a' + 10;
        if (c >= 'A' && c <= 'F') return c - 'A' + 10;
        return -1;
    };
    if (s.size() == 3) {
        int r0 = nib(s[0]), g0 = nib(s[1]), b0 = nib(s[2]);
        if (r0 < 0 || g0 < 0 || b0 < 0) return false;
        r = static_cast<uint8_t>(r0 * 17);
        g = static_cast<uint8_t>(g0 * 17);
        b = static_cast<uint8_t>(b0 * 17);
        return true;
    }
    if (s.size() == 6 || s.size() == 8) {
        int vals[6];
        for (int i = 0; i < 6; ++i) {
            vals[i] = nib(s[static_cast<size_t>(i)]);
            if (vals[i] < 0) return false;
        }
        r = static_cast<uint8_t>((vals[0] << 4) | vals[1]);
        g = static_cast<uint8_t>((vals[2] << 4) | vals[3]);
        b = static_cast<uint8_t>((vals[4] << 4) | vals[5]);
        return true;
    }
    return false;
}

}  // namespace nicencm::desktop_lyrics
