#include "smtc.h"
#include "log.h"

#include <windows.h>
#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Media.h>
#include <winrt/Windows.Media.Playback.h>
#include <winrt/Windows.Storage.Streams.h>
#include <algorithm>
#include <chrono>
#include <condition_variable>
#include <deque>
#include <future>
#include <mutex>
#include <thread>

namespace nicencm::smtc {
namespace {
using namespace winrt::Windows::Media;
using namespace std::chrono_literals;
using Clock = std::chrono::steady_clock;
using Ms = std::chrono::milliseconds;
using Status = MediaPlaybackStatus;
using Button = SystemMediaTransportControlsButton;

// A single apartment owns all WinRT objects. Request threads and OS event
// callbacks only exchange values. Never wait for a renderer from a WinRT callback.
struct Work {
    State state;
    std::promise<bool> done;
};
struct Bridge {
    std::mutex mutex;
    std::condition_variable incoming, outgoing;
    std::deque<std::shared_ptr<Work>> jobs;
    std::deque<std::string> commands;
    long long owner{}, track{};
    Clock::time_point lastSeen{};
    bool waiting{};
    bool transitioning{};
};

Bridge& bridge() {
    // Process-lifetime storage: no COM releases or thread joins under loader lock.
    static auto* instance = new Bridge;
    return *instance;
}

void send(const char* action, long long position = 0) noexcept {
    try {
        auto& b = bridge();
        std::lock_guard lock(b.mutex);
        if (!b.track || b.transitioning) return;
        if (b.commands.size() >= 16) b.commands.pop_front();
        b.commands.push_back("{\"action\":\"" + std::string(action) +
            "\",\"track\":" + std::to_string(b.track) +
            ",\"positionMs\":" + std::to_string(position) + "}");
        b.outgoing.notify_all();
    } catch (...) {}
}

struct Session {
    Playback::MediaPlayer player{nullptr};
    SystemMediaTransportControls controls{nullptr};
    winrt::event_token buttons{}, seek{};
    State last;

    void open() {
        player = Playback::MediaPlayer();
        // No source is assigned. CloudMusic remains the only audio renderer.
        player.CommandManager().IsEnabled(false);
        controls = player.SystemMediaTransportControls();
        controls.IsPlayEnabled(true);
        controls.IsPauseEnabled(true);
        controls.IsNextEnabled(true);
        controls.IsPreviousEnabled(true);
        buttons = controls.ButtonPressed([](auto&&, auto&& args) noexcept {
            try {
                switch (args.Button()) {
                case Button::Play: send("play"); break;
                case Button::Pause: send("pause"); break;
                case Button::Previous: send("prev"); break;
                case Button::Next: send("next"); break;
                default: break;
                }
            } catch (...) {}
        });
        seek = controls.PlaybackPositionChangeRequested([](auto&&, auto&& args) noexcept {
            try { send("seek", std::chrono::duration_cast<Ms>(args.RequestedPlaybackPosition()).count()); }
            catch (...) {}
        });
        controls.IsEnabled(true);
    }

    void close() noexcept {
        if (controls) {
            try { controls.ButtonPressed(buttons); } catch (...) {}
            try { controls.PlaybackPositionChangeRequested(seek); } catch (...) {}
            try { controls.PlaybackStatus(Status::Closed); controls.IsEnabled(false); } catch (...) {}
            controls = nullptr;
        }
        if (player) {
            try { player.Close(); } catch (...) {}
            player = nullptr;
        }
        last.track = 0;
    }

    void apply(const State& s) {
        if (!s.track) { close(); return; }
        if (!controls) open();
        if (s.owner != last.owner || s.track != last.track || s.title != last.title ||
            s.artist != last.artist || s.album != last.album || s.cover != last.cover) {
            auto display = controls.DisplayUpdater();
            display.ClearAll();
            display.Type(MediaPlaybackType::Music);
            auto music = display.MusicProperties();
            music.Title(s.title);
            music.Artist(s.artist);
            music.AlbumTitle(s.album);
            if (!s.cover.empty()) {
                try {
                    winrt::Windows::Foundation::Uri uri(s.cover);
                    const auto uriHost = uri.Host();
                    std::wstring_view host = uriHost;
                    constexpr std::wstring_view suffix = L".music.126.net";
                    if (uri.SchemeName() == L"https" && (host == L"nos.netease.com" ||
                        (host.size() > suffix.size() && host.substr(host.size() - suffix.size()) == suffix))) {
                        display.Thumbnail(winrt::Windows::Storage::Streams::RandomAccessStreamReference::CreateFromUri(uri));
                    }
                } catch (...) {} // A missing cover must not stop playback controls.
            }
            display.Update();
        }
        controls.PlaybackStatus(s.playing ? Status::Playing : Status::Paused);
        controls.PlaybackRate(s.rateMilli / 1000.0);
        SystemMediaTransportControlsTimelineProperties timeline;
        timeline.StartTime(0ms);
        timeline.MinSeekTime(0ms);
        timeline.EndTime(Ms(s.durationMs));
        timeline.MaxSeekTime(Ms(s.durationMs));
        timeline.Position(Ms(std::clamp(s.positionMs, 0LL, s.durationMs)));
        controls.UpdateTimelineProperties(timeline);
    }
};

void worker() {
    auto& b = bridge();
    bool initialized = false;
    Session session;
    for (;;) {
        std::unique_lock lock(b.mutex);
        if (!b.incoming.wait_for(lock, 10s, [&] { return !b.jobs.empty(); })) {
            if (b.track && Clock::now() - b.lastSeen > 45s) {
                b.track = 0;
                b.commands.clear();
                b.outgoing.notify_all();
                lock.unlock();
                session.close();
            }
            continue;
        }
        auto job = b.jobs.front();
        b.jobs.pop_front();
        auto& state = job->state;
        if (state.owner < session.last.owner || (state.owner == session.last.owner &&
            state.sequence <= session.last.sequence)) {
            job->done.set_value(false);
            continue;
        }
        if (b.owner != state.owner || b.track != state.track) {
            b.commands.clear();
            b.transitioning = true;
            if (b.owner != state.owner || state.track == 0) {
                b.track = 0;
            }
        }
        lock.unlock();
        bool ok = false;
        try {
            if (!initialized) { winrt::init_apartment(); initialized = true; }
            session.apply(state);
            ok = true;
        } catch (const winrt::hresult_error& e) {
            log::line(L"[NiceNCM] SMTC: 0x%08x %ls", static_cast<unsigned>(e.code().value), e.message().c_str());
        } catch (...) {}
        if (!ok) session.close();
        lock.lock();
        b.transitioning = false;
        b.owner = state.owner;
        b.track = ok ? state.track : 0;
        b.lastSeen = Clock::now();
        if (ok) {
            session.last = std::move(state);
        } else {
            session.last = {};
            session.last.owner = state.owner;
            session.last.sequence = state.sequence;
        }
        b.outgoing.notify_all();
        job->done.set_value(ok);
    }
}
}  // namespace

bool update(State state) {
    if (state.owner <= 0 || state.sequence <= 0 || state.track < 0 || state.durationMs < 0 ||
        state.durationMs > 604800000 || state.rateMilli < 100 || state.rateMilli > 8000) return false;
    auto& b = bridge();
    auto job = std::make_shared<Work>();
    job->state = std::move(state);
    auto result = job->done.get_future();
    static std::once_flag once;
    std::call_once(once, [] { std::thread(worker).detach(); });
    {
        std::lock_guard lock(b.mutex);
        if (b.jobs.size() >= 8) return false;
        b.jobs.push_back(job);
    }
    b.incoming.notify_one();
    return result.wait_for(3s) == std::future_status::ready && result.get();
}

std::string poll(long long owner) {
    auto& b = bridge();
    std::unique_lock lock(b.mutex);
    if (owner != b.owner || !b.track || b.waiting) return R"({"inactive":true})";
    b.waiting = true;
    b.lastSeen = Clock::now();
    b.outgoing.wait_for(lock, 12s, [&] {
        return b.owner != owner || !b.track || !b.commands.empty();
    });
    b.waiting = false;
    if (b.owner != owner || !b.track) return R"({"inactive":true})";
    if (b.commands.empty()) return "{}";
    auto command = std::move(b.commands.front());
    b.commands.pop_front();
    return command;
}
}  // namespace nicencm::smtc
