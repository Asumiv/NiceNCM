#pragma once

#include "desktop_lyrics.h"

#include <d2d1.h>

#include <cstdint>
#include <string>
#include <vector>

namespace nicencm::desktop_lyrics::detail {

float easeOutCubic(float t);
bool isSplittableCjkChar(wchar_t ch);
bool isAllWhitespace(const std::wstring& s);
uint64_t hashWordTimings(const std::vector<WordTiming>& words);
D2D1_COLOR_F makeLuminousAccent(const std::string& hex, const std::string& theme);
D2D1_COLOR_F makeHighlightTopColor(const D2D1_COLOR_F& accent, float alpha);
D2D1_COLOR_F makeHighlightBottomColor(const D2D1_COLOR_F& accent, float alpha);

}  // namespace nicencm::desktop_lyrics::detail
