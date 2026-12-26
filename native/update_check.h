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

}  // namespace nicencm::update_check
