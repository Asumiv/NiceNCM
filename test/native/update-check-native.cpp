// Standalone fixtures; run with node tools/build.mjs --check-updates.
#include <cassert>
#include <iostream>
#include <vector>

#include "update_check.cpp"

int main(int argc, char** argv) {
    using namespace nicencm::update_check;
    using nicencm::sha256Hex;
    using namespace std::literals;
    assert(marketPageUrl("Asumiv/NiceNCM-Plugins/blob/main/CONTRIBUTING.md") ==
           L"https://github.com/Asumiv/NiceNCM-Plugins/blob/main/CONTRIBUTING.md");
    assert(marketPageUrl("Artist/Tool") == L"https://github.com/Artist/Tool");
    assert(marketPageUrl("Artist/Tool/issues") == L"https://github.com/Artist/Tool/issues");
    assert(!marketPageUrl("Asumiv/NiceNCM-Plugins/tree/0123456789abcdef0123456789abcdef01234567/examples/ApiDemo").empty());
    for (const auto* bad : {"", "file:///C:/temp", "https://example.org", "Artist/../issues", "Artist/Tool?query",
                            "Artist/Tool/issues/1", "Artist/Tool/releases", "Artist/Tool/tree/main/examples/Test"})
        assert(marketPageUrl(bad).empty());
    if (argc == 2 && std::string_view(argv[1]) == "--market-live") {
        std::string request, response;
        while (std::getline(std::cin, request)) {
            if (!market(request, response)) return 1;
            std::cout << response.size() << " " << sha256Hex(response.data(), response.size()) << "\n";
        }
        return 0;
    }
    std::string payload;
    const auto pluginRequest = R"({"owner":"Artist","repo":"Tool","tag":"v1","asset":"Tool.zip","size":"3","sha256":")"s +
        sha256Hex("abc", 3) + R"("})";
    std::vector<std::wstring> urls;
    auto simulate = [&](const std::wstring& url, std::string& bytes, Payload kind) {
        urls.push_back(url);
        bytes = kind == Payload::index ? "{}" : url.starts_with(kMirrorPrefix) ? "bad" : "abc";
        return true;
    };
    assert(fetchMarket("index", payload, simulate));
    assert(urls.back() == L"https://raw.githubusercontent.com/Asumiv/NiceNCM-Plugins/main/index.json");
    assert(fetchMarket(pluginRequest, payload, simulate) && payload == "abc");
    assert(urls.size() == 3 && urls[1] == L"https://fastgit.cc/" + urls[2]);
    assert(urls[2] == L"https://github.com/Artist/Tool/releases/download/v1/Tool.zip");
    auto invalid = pluginRequest;
    invalid.replace(invalid.find("Artist"), 6, "../bad");
    assert(!fetchMarket(invalid, payload, simulate) && urls.size() == 3);
    invalid = pluginRequest;
    invalid.replace(invalid.find("Tool.zip"), 8, "Tool.exe");
    assert(!fetchMarket(invalid, payload, simulate) && urls.size() == 3);
    invalid = pluginRequest;
    invalid.replace(invalid.find("sha256") + 9, 64, std::string(64, '0'));
    assert(!fetchMarket(invalid, payload, simulate) && payload.empty());
    const auto exampleRequest = R"({"owner":"Asumiv","repo":"NiceNCM-Plugins","tag":"0123456789abcdef0123456789abcdef01234567","asset":"TrackPanel.zip","size":"3","sha256":")"s +
        sha256Hex("abc", 3) + R"("})";
    assert(fetchMarket(exampleRequest, payload, simulate) && payload == "abc");
    assert(urls.back() == L"https://raw.githubusercontent.com/Asumiv/NiceNCM-Plugins/"
                          L"0123456789abcdef0123456789abcdef01234567/examples/packages/TrackPanel.zip");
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
    assert(run(start).status == "metadata"sv);
    assert((calls == std::vector{Channel::api, Channel::page}));
    page = {}; page.timeout = true;
    assert(run(start).status == "unavailable"sv);
    page.status = 503; page.retry = 90;
    const auto limitedPage = run(start);
    assert(limitedPage.status == "limited"sv && limitedPage.ttl == 90);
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
    assert(releasePageUrl("v0.5.1", true) ==
           L"https://github.com/Asumiv/NiceNCM/releases/download/v0.5.1/NiceNCM-v0.5.1-Installer.exe");
    assert(releasePageUrl("v0.4.2+win.1", true) ==
           L"https://github.com/Asumiv/NiceNCM/releases/download/v0.4.2%2Bwin.1/NiceNCM-v0.4.2%2Bwin.1-Installer.exe");
    assert(releasePageUrl("", true).empty());
    for (const auto* tag : {"https://evil.test", "file:///C:/Windows", "../v0.4.2", "v0.4.2?x=1",
            "v0.4.2%2Bpayload", "v0.04.2", "v0.4.2#frag", "v0.4.2 && calc.exe"}) {
        assert(releasePageUrl(tag).empty());
        assert(releasePageUrl(tag, true).empty());
    }
    const auto release = Result{"metadata", "api", {}, "fixture", kReleaseTtl};
    const auto backedOff = Result{"limited", "page", {}, {}, 900};
    const auto staleAt = start + Seconds(kReleaseTtl);
    assert(reuseCached(release, false, start + Seconds(1), staleAt));
    assert(!reuseCached(release, true, start + Seconds(1), staleAt));
    assert(reuseCached(backedOff, true, start + Seconds(1), start + Seconds(900)));
    assert(!reuseCached(backedOff, true, start + Seconds(900), start + Seconds(900)));
    assert(json(release, 100, true, 25).find(R"("cached":true,"ageSeconds":25)") != std::string::npos);

    LatestCache warmed;
    auto clock = start;
    std::string latestTag = "v0.4.1";
    int outbound = 0;
    const auto transport = [&](Channel channel) {
        assert(channel == Channel::api);
        ++outbound;
        Reply response;
        response.status = 200;
        response.body = "{\"tag_name\":\"" + latestTag + "\"}";
        return response;
    };
    const auto check = [&](bool manual) {
        return checkWithCache(warmed, manual, transport, [&] { return clock; });
    };
    assert(check(false).find("v0.4.1") != std::string::npos && outbound == 1);
    latestTag = "v0.5.0";
    clock += Seconds(30);
    const auto scheduled = check(false);
    assert(scheduled.find("v0.4.1") != std::string::npos && scheduled.find(R"("cached":true)") != std::string::npos);
    assert(outbound == 1);
    const auto refreshed = check(true);
    assert(refreshed.find("v0.5.0") != std::string::npos && refreshed.find(R"("cached":false)") != std::string::npos);
    assert(outbound == 2);
    latestTag = "v0.5.1";
    const auto immediate = check(true);
    assert(immediate.find("v0.5.1") != std::string::npos && outbound == 3);
    warmed.result = {"unavailable", "page", {}, {}, 60};
    assert(check(true).find("v0.5.1") != std::string::npos && outbound == 4);
    warmed.result = backedOff;
    assert(check(true).find("limited") != std::string::npos && outbound == 4);

    // Mirror URL, host allowlist, GitHub asset SHA-256 extraction, and installer integrity verification.
    assert(installerDownloadUrl("v0.15.2", true) ==
           L"https://fastgit.cc/https://github.com/Asumiv/NiceNCM/releases/download/v0.15.2/NiceNCM-v0.15.2-Installer.exe");
    assert(installerDownloadUrl("v0.15.2", false) ==
           L"https://github.com/Asumiv/NiceNCM/releases/download/v0.15.2/NiceNCM-v0.15.2-Installer.exe");
    assert(installerDownloadUrl("../evil", true).empty());
    assert(trustedDownloadHost(L"fastgit.cc"));
    assert(trustedDownloadHost(L"FASTGIT.CC"));
    assert(trustedDownloadHost(L"github.com"));
    assert(trustedDownloadHost(L"objects.githubusercontent.com"));
    assert(trustedDownloadHost(L"release-assets.githubusercontent.com"));
    assert(!trustedDownloadHost(L"fastgit.cc.evil.test"));
    assert(!trustedDownloadHost(L"githubusercontent.com"));
    assert(!trustedDownloadHost(L"evil.test"));

    const std::string sampleApi = R"({"tag_name":"v0.15.2","assets":[{"id":1,"digest":"sha256:940CAECF349762F1677DEDC917707065A6986842CFC7374A159B86A62CD69424","name":"NiceNCM-v0.15.2-Installer.exe"}]})";
    const std::string expectedDigest = "940caecf349762f1677dedc917707065a6986842cfc7374a159b86a62cd69424";
    assert(extractAssetSha256(sampleApi, "NiceNCM-v0.15.2-Installer.exe") == expectedDigest);
    assert(extractAssetSha256(sampleApi, "Other.exe").empty());
    const std::string escapedBackslashApi = R"({"assets":[{"note":"ok\\","digest":"sha256:940caecf349762f1677dedc917707065a6986842cfc7374a159b86a62cd69424","name":"NiceNCM-v0.15.2-Installer.exe"}]})";
    assert(extractAssetSha256(escapedBackslashApi, "NiceNCM-v0.15.2-Installer.exe") == expectedDigest);
    const std::string nullDigestApi = R"({"assets":[{"digest":null,"label":"sha256:940caecf349762f1677dedc917707065a6986842cfc7374a159b86a62cd69424","name":"NiceNCM-v0.15.2-Installer.exe"}]})";
    assert(extractAssetSha256(nullDigestApi, "NiceNCM-v0.15.2-Installer.exe").empty());

    // Build a synthetic x64 PE payload with NiceNCM installer and version markers.
    std::string fakeExe(70 * 1024, '\0');
    fakeExe[0] = 'M'; fakeExe[1] = 'Z';
    const uint32_t peOff = 0x80;
    std::memcpy(fakeExe.data() + 0x3C, &peOff, sizeof(peOff));
    fakeExe[peOff] = 'P'; fakeExe[peOff + 1] = 'E';
    const uint16_t x64Machine = 0x8664;
    std::memcpy(fakeExe.data() + peOff + 4, &x64Machine, sizeof(x64Machine));
    const std::string idStr = "NiceNCM.Installer";
    const std::string verMarker = R"({"manifest_version":1,"name":"NiceNCM","slug":"NiceNCM","version":"0.15.2"})";
    std::memcpy(fakeExe.data() + 0x200, idStr.data(), idStr.size());
    std::memcpy(fakeExe.data() + 0x300, verMarker.data(), verMarker.size());
    const std::string fakeDigest = sha256Hex(fakeExe.data(), fakeExe.size());
    assert(fakeDigest.size() == 64);
    assert(verifyInstallerBytes(fakeExe, "v0.15.2", fakeDigest));
    assert(verifyInstallerBytes(fakeExe, "v0.15.2+win.1", fakeDigest));
    assert(!verifyInstallerBytes(fakeExe, "v0.15.3", fakeDigest));
    assert(!verifyInstallerBytes(fakeExe, "v0.15.2", expectedDigest));
    std::string htmlPage(70 * 1024, ' ');
    htmlPage.replace(0, 6, "<html>");
    assert(!verifyInstallerBytes(htmlPage, "v0.15.2", ""));

    std::cout << "Native update channel, manual refresh, mirror download verification, and browser URL fixtures passed\n";
}
