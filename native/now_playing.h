#pragma once

#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>
#include <string>

namespace nicencm::now_playing {

// Starts the loopback-only NowPlaying helper for this process. The server is
// optional: if the install folder is not writable or port 9863 is already in
// use, the music client keeps working normally and the failure is only logged.
void start(HMODULE module);
void stop();
// Random per-process capability embedded in the injected runtime. It guards
// the internal configure/publish/log endpoints against cross-site requests.
std::wstring token();

}  // namespace nicencm::now_playing
