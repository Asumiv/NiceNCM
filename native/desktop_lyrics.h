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
    std::string theme;   // "apple" | "spotify"
    std::string scheme;  // "dark" | "light"
    std::string accent;  // "#RRGGBB"
    std::wstring mainText;
    std::wstring subText;
    std::wstring romaText;
    std::vector<WordTiming> words;
};

// Parse compact "start,len,startMs,endMs;..." word timing encoding.
std::vector<WordTiming> parseWordTimings(const std::string& encoded, size_t maxTextLen);

// Parse "#RRGGBB" or "#RGB" hex color into 0..255 RGB channels.
bool parseHexColor(const std::string& hex, uint8_t& r, uint8_t& g, uint8_t& b);

// Apply the latest desktop lyrics state from an authenticated renderer.
bool update(State state);

// Long-poll for user interactions from the native desktop lyrics window.
std::string poll(long long owner);

// Hide and tear down active state for unit tests or clean shutdown.
void resetForTest();

}  // namespace nicencm::desktop_lyrics
