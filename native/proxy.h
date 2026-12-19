#pragma once

namespace nicencm::proxy {

// Loads the real System32\msimg32.dll and resolves every forwarded export.
// Called once from DllMain before the host can call any import of this module.
bool initialize();

}  // namespace nicencm::proxy
