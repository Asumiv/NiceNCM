#pragma once

namespace nicencm::log {

// Writes one UTF-8 line to the file named by NICENCM_LOG, if that variable is
// set. Logging is always optional and never affects the host process.
void line(const wchar_t* format, ...);

}  // namespace nicencm::log
