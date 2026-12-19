#pragma once

#include <string>
#include <string_view>

namespace nicencm::update_check {

// Reads metadata from the fixed public GitHub release endpoint.
std::string latestReleaseJson();
std::string releaseNotesJson();
const char* openRelease(std::string_view tag);

}  // namespace nicencm::update_check
