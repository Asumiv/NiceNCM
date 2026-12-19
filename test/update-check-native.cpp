// Standalone fixtures; run with node tools/build.mjs --check-updates.
#include <cassert>
#include <iostream>
#include <vector>

#include "../native/update_check.cpp"

int main() {
    using namespace nicencm::update_check;
    using namespace std::literals;
    const auto start = Clock::time_point{} + Seconds(1000);
    Clock::time_point blocked;
    std::vector<Channel> calls;
    Reply api, page;
    auto run = [&](Clock::time_point now) {
        calls.clear();
        return lookup([&](Channel channel) {
            calls.push_back(channel);
            assert(channel != Channel::atom);
            return channel == Channel::api ? api : page;
        }, now, blocked);
    };

    api.status = 200; api.body = R"({"tag_name":"v0.4.1"})";
    assert(run(start).status == "metadata"sv);
    assert((calls == std::vector{Channel::api}));

    api = {}; api.status = 429; api.retry = 3600;
    page.status = 302; page.location = L"https://github.com/Asumiv/NiceNCM/releases/tag/v0.4.2";
    assert(run(start).tag == "v0.4.2");
    assert((calls == std::vector{Channel::api, Channel::page}));
    assert(blocked == start + Seconds(3600));
    assert(run(start + Seconds(1800)).source == "page"sv);
    assert((calls == std::vector{Channel::page}));

    api.status = 403; blocked = {};
    assert(run(start).status == "release"sv);
    assert((calls == std::vector{Channel::api, Channel::page}));

    api = {}; api.status = 503; blocked = {};
    page.location = L"/Asumiv/NiceNCM/releases";
    assert(run(start).status == "not-found"sv);
    assert((calls == std::vector{Channel::api, Channel::page}));

    api = {};
    page = {}; page.status = 200; page.body = R"({"tag_name":"v0.4.2"})";
    assert(run(start).status == "metadata"sv);
    assert((calls == std::vector{Channel::api, Channel::page}));

    api.timeout = true;
    assert(run(start).status == "unavailable"sv);
    assert((calls == std::vector{Channel::api}));

    api = {}; api.status = 404;
    assert(run(start).status == "not-found"sv);
    assert((calls == std::vector{Channel::api}));

    for (const auto* href : {L"https://github.com.evil.test/Asumiv/NiceNCM/releases/tag/v0.4.2",
            L"https://github.com@evil.test/Asumiv/NiceNCM/releases/tag/v0.4.2",
            L"http://github.com/Asumiv/NiceNCM/releases/tag/v0.4.2",
            L"https://github.com/Other/NiceNCM/releases/tag/v0.4.2",
            L"https://github.com/Asumiv/NiceNCM/releases/tag/v0.4.2?q=1",
            L"//github.com/Asumiv/NiceNCM/releases/tag/v0.4.2",
            L"https://github.com/Asumiv/NiceNCM/releases/tag/v0.4.2-rc.1"}) {
        page.status = 302; page.location = href;
        assert(pageResult(page).status == "unexpected"sv);
    }
    assert(releaseTag(L"/Asumiv/NiceNCM/releases/tag/v0.4.2%2Bfoo.1") == "v0.4.2+foo.1");
    assert(releasePageUrl("") == L"https://github.com/Asumiv/NiceNCM/releases");
    assert(releasePageUrl("v0.4.2+win.1") == L"https://github.com/Asumiv/NiceNCM/releases/tag/v0.4.2%2Bwin.1");
    for (const auto* tag : {"https://evil.test", "file:///C:/Windows", "../v0.4.2", "v0.4.2?x=1",
            "v0.4.2%2Bpayload", "v0.04.2", "v0.4.2#frag", "v0.4.2 && calc.exe"}) {
        assert(releasePageUrl(tag).empty());
    }
    std::cout << "Native update channel and browser URL fixtures passed\n";
}
