// Exercise the production startup decision in a standalone executable. None
// of the actual client, hooks, web runtime, plugins or services are linked.
#include "proxy.h"
#include "cef_hooks.h"
#include "log.h"
#include "now_playing.h"

namespace {
int forwards = 0, extensions = 0, services = 0;
}
namespace nicencm::proxy { bool initialize() { ++forwards; return true; } }
namespace nicencm::cef_hooks { bool install() { ++extensions; return true; } }
namespace nicencm::now_playing { void start(HMODULE) { ++services; } }
namespace nicencm::log { void line(const wchar_t*, ...) {} }

BOOL APIENTRY DllMain(HMODULE, DWORD, LPVOID);

int main() {
    if (!DllMain(GetModuleHandleW(nullptr), DLL_PROCESS_ATTACH, nullptr) ||
        forwards != 1) return 33;
    if (extensions == 0 && services == 0) return 22; // Stock client.
    if (extensions == 1 && services == 1) return 0; // Normal startup.
    return 44; // Partial initialization is not a valid recovery.
}
