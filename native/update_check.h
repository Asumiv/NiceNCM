#pragma once

#include <string>
#include <string_view>

namespace nicencm::update_check {

// Reads metadata from the fixed public GitHub release endpoint.
std::string latestReleaseJson(bool manual);
std::string releaseNotesJson();
const char* openRelease(std::string_view tag, bool installer = false);
std::string startInstall(std::string_view tag);
std::string installStatusJson();
bool market(const std::string& request, std::string& output);
const char* openMarketPage(std::string_view path);

}  // namespace nicencm::update_check
