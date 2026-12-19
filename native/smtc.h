#pragma once
#include <string>

namespace nicencm::smtc {
// Only called from authenticated loopback requests, never from DllMain.
struct State {
    long long owner{}, sequence{}, track{}, positionMs{}, durationMs{}, rateMilli{1000};
    bool playing{};
    std::wstring title, artist, album, cover;
};
bool update(State state);
std::string poll(long long owner);
}
