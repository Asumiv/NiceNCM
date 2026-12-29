#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace nicencm::desktop_lyrics {

struct WordTiming {
    uint32_t startChar{};
    uint32_t charCount{};
    long long startMs{};
    long long endMs{};
};

struct WordMotion {
    float fill{};  // 0..1 fill progress across the word
    float lift{};  // 0..N upward float offset in DIPs
    float glow{};  // 0..1 active singing bloom intensity
};

struct State {
    long long owner{};
    long long sequence{};
    bool visible{};
    bool playing{};
    long long positionMs{};
    long long rateMilli{1000};
    bool locked{};
    int fontSize{32};
    bool translation{true};
    bool romanization{};
    bool dualLine{true};
    bool hasTranslation{};
    bool hasRomanization{};
    bool hasPosition{};
    bool resetPosition{};
    int posX{};
    int posY{};
    std::string theme;   // "apple" | "spotify" | "youtube"
    std::string scheme;  // "dark" | "light"
    std::string accent;  // "#RRGGBB"
    std::wstring fontFamily;  // Empty -> "Microsoft YaHei UI"
    std::string activeColor;  // Optional custom sung color "#RRGGBB", empty -> follow accent
    std::string baseColor;    // Optional custom unsung/secondary color "#RRGGBB", empty -> pearl white
    int strokeStrength{100};  // 0..200 (% of default contour & shadow strength)
    std::wstring mainText;
    std::wstring subText;
    std::wstring romaText;
    std::vector<WordTiming> words;
};

// Parse compact "start,len,startMs,endMs;..." word timing encoding.
std::vector<WordTiming> parseWordTimings(const std::string& encoded, size_t maxTextLen);

// Compute per-word fill sweep, upward float (DIPs), and soft active glow at nowMs.
WordMotion computeWordMotion(long long startMs, long long endMs, double nowMs, float fontSize);

// Parse "#RRGGBB" or "#RGB" hex color into 0..255 RGB channels.
bool parseHexColor(const std::string& hex, uint8_t& r, uint8_t& g, uint8_t& b);

// Apply the latest desktop lyrics state from an authenticated renderer.
bool update(State state);

// Long-poll for user interactions from the native desktop lyrics window.
std::string poll(long long owner);

// Hide and tear down active state for unit tests or clean shutdown.
void resetForTest();

}  // namespace nicencm::desktop_lyrics
