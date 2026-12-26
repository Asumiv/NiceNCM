// Opt-in integration test. Only sends commands to this process's synthetic track.
#include "smtc.h"
#include <windows.h>
#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Foundation.Collections.h>
#include <winrt/Windows.Media.Control.h>
#include <chrono>
#include <cstdio>
#include <thread>
#include <stdexcept>

using namespace winrt::Windows::Media::Control;
using namespace std::chrono_literals;
using Ms = std::chrono::milliseconds;
using Session = GlobalSystemMediaTransportControlsSession;
using Status = GlobalSystemMediaTransportControlsSessionPlaybackStatus;

void check(bool value, const char* message) {
    if (!value) throw std::runtime_error(message);
}

int main() {
    try {
        winrt::init_apartment();
        auto manager = GlobalSystemMediaTransportControlsSessionManager::RequestAsync().get();
        nicencm::smtc::State state{1, 1, 1, 12345, 240123, 1000, true,
            L"NiceNCM test " + std::to_wstring(GetCurrentProcessId()), L"NiceNCM", L"Test", L""};
        check(nicencm::smtc::update(state), "SMTC activation failed");
        Session mine{nullptr};
        for (int i = 0; !mine && i < 50; ++i) {
            std::this_thread::sleep_for(100ms);
            for (auto&& item : manager.GetSessions()) {
                if (std::wstring_view(item.SourceAppUserModelId()).find(L"smtc-check") == std::wstring::npos) continue;
                if (item.TryGetMediaPropertiesAsync().get().Title() == state.title) mine = item;
            }
        }
        check(mine != nullptr, "Windows did not expose smtc-check session");
        state.sequence++;
        state.playing = false;
        state.positionMs = 76543;
        check(nicencm::smtc::update(state), "Pause failed");
        std::this_thread::sleep_for(500ms);
        auto t = mine.GetTimelineProperties();
        auto ms = [](auto value) { return std::chrono::duration_cast<Ms>(value).count(); };
        std::printf("Position %lld ms, end %lld ms\n", ms(t.Position()), ms(t.EndTime()));
        check(mine.GetPlaybackInfo().PlaybackStatus() == Status::Paused, "Wrong playback status");
        check(ms(t.Position()) == state.positionMs && ms(t.MaxSeekTime()) == state.durationMs &&
              ms(t.EndTime()) == state.durationMs, "Incorrect timeline");
        check(mine.TryChangePlaybackPositionAsync(45678LL * 10000).get(), "Windows rejected seek");
        check(nicencm::smtc::poll(1).find("\"positionMs\":45678") != std::string::npos, "Incorrect seek");
        check(mine.TryPlayAsync().get(), "Windows rejected play");
        check(nicencm::smtc::poll(1).find("\"action\":\"play\"") != std::string::npos, "Play not delivered");
        state.sequence++;
        state.track = 0;
        check(nicencm::smtc::update(state), "Close failed");
        std::puts("SMTC timeline / seek / play / close OK");
    } catch (const winrt::hresult_error& e) {
        std::fprintf(stderr, "WinRT: %ls\n", e.message().c_str());
        return 1;
    } catch (const std::exception& e) {
        std::fprintf(stderr, "%s\n", e.what());
        return 1;
    }
}
