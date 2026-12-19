#pragma once

namespace nicencm::cef_hooks {

// Installs hooks in the CEF browser process. Safe to call more than once.
bool install();

}  // namespace nicencm::cef_hooks
