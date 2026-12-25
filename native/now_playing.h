#pragma once

#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>
#include <string>

namespace nicencm::now_playing {

// Starts the loopback-only internal bridge and optional NowPlaying Web API
// helper for this process. The internal bridge binds an ephemeral loopback
// port (127.0.0.1:0) so it never collides with port 9863; the external
// NowPlaying Web API only binds its configured port when enabled.
void start(HMODULE module);
void stop();
// Ephemeral loopback port bound for authenticated /nicencm/* internal requests,
// or 0 if the internal bridge did not start.
unsigned short bridgePort();
// Random per-process capability embedded in the injected runtime. It guards
// the internal configure/publish/log endpoints against cross-site requests.
std::wstring token();

}  // namespace nicencm::now_playing
