// Exercise the production startup decision in a standalone executable. None
// of the actual client, hooks, web runtime, plugins or services are linked.
#include "proxy.h"
#include "cef_hooks.h"
#include "log.h"
#include "now_playing.h"
#include <cstring>

namespace {
int forwards = 0, extensions = 0, services = 0;
}
namespace nicencm::proxy { bool initialize() { ++forwards; return true; } }
namespace nicencm::cef_hooks { bool install() { ++extensions; return true; } }
namespace nicencm::now_playing { void start(HMODULE) { ++services; } }
namespace nicencm::log { void line(const wchar_t*, ...) {} }

BOOL APIENTRY DllMain(HMODULE, DWORD, LPVOID);

int main(int argc, char** argv) {
    // A windowless client for testing the installer's automatic close timeout.
    // Exit on our own if the test harness fails.
    if (argc == 2 && std::strcmp(argv[1], "--wait-installer") == 0) {
        Sleep(8000);
        return 0;
    }
    if (!DllMain(GetModuleHandleW(nullptr), DLL_PROCESS_ATTACH, nullptr) ||
        forwards != 1) return 33;
    if (extensions == 0 && services == 0) return 22; // Stock client.
    if (extensions == 1 && services == 1) return 0; // Normal startup.
    return 44; // Partial initialization is not a valid recovery.
}
