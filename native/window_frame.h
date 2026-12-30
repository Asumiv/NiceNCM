#pragma once

#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#include <windows.h>

#include <cstdint>
#include <string_view>

namespace nicencm::window_frame {

// Associate the real, in-process CEF main window with this document only.
// Zero means nothing was bound. No window handle is exposed to JavaScript.
std::uint64_t bind(HWND browserWindow);
void refreshFullscreen(HWND window);
void watchTray(HWND browserWindow);
void detachMini(HWND browserWindow);
bool setCorners(std::string_view request);
const char* systemTheme();

}  // namespace nicencm::window_frame
