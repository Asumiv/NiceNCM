#include <windows.h>
#include <shlobj.h>
#include <cassert>
#include <iostream>
#include <string>

// Route the native data root to an isolated fixture directory.
static HRESULT fixtureFolder(HWND, int, HANDLE, DWORD, wchar_t* folder) {
    const auto n = GetTempPathW(MAX_PATH, folder);
    if (!n || n >= MAX_PATH) return E_FAIL;
    const auto name = std::wstring(folder) + L"NiceNCM-fixture-" + std::to_wstring(GetCurrentProcessId());
    if (wcscpy_s(folder, MAX_PATH, name.c_str())) return E_FAIL;
    CreateDirectoryW(folder, nullptr);
    return S_OK;
}
#define SHGetFolderPathW fixtureFolder
#include "plugins.cpp"
#undef SHGetFolderPathW

int main() {
    using namespace nicencm::plugins;
    auto query = [](std::string params) {
        return dispatch("{\"slug\":\"Demo\"," + params + "}");
    };
    const auto success = R"({"value":true})";
    const auto rejected = [](const auto& value) { return value.starts_with("{\"error\""); };
    assert(query(R"("op":"mkdir","path":"sub")") == success);
    assert(query(R"("op":"write","path":"sub/test","data":"AAH/")") == success);
    assert(query(R"("op":"read","path":"sub/test")") == R"({"value":"AAH/"})");
    assert(query(R"("op":"rename","path":"sub/test","to":"sub/ok")") == success);
    assert(query(R"("op":"list","path":"sub")").find("\"name\":\"ok\"") != std::string::npos);
    assert(query(R"("op":"exists","path":"sub/ok")") == success);
    assert(query(R"("op":"list","path":"sub/")").find("\"name\":\"ok\"") != std::string::npos);
    assert(query(R"("op":"write","path":"sub/comp.json","data":"e30=")") == success);
    assert(query(R"("op":"remove","path":"sub/comp.json")") == success);
    assert(rejected(query(R"("op":"write","path":"sub/COM1.txt","data":"AA==")")));
    assert(rejected(query(R"("op":"write","path":"sub/LPT9","data":"AA==")")));
    assert(rejected(query(R"("op":"rename","path":"sub/ok","to":"../bad")")));
    assert(rejected(query(R"("op":"write","path":"C:/bad","data":"AA==")")));
    assert(rejected(query(R"("op":"write","path":"../bad","data":"AA==")")));
    assert(rejected(query(R"("op":"remove","path":".")")));
    assert(rejected(query(R"("op":"call","name":"unknown")")));
    assert(!rejected(query(R"("op":"call","name":"system.uptime")")));
    assert(query(R"("op":"call","name":"system.platform")").find("\"os\":\"windows\"") != std::string::npos);
    assert(!rejected(query(R"("op":"call","name":"display.primary")")));
    assert(query(R"("op":"call","name":"display.all")").find("\"primary\":") != std::string::npos);
    assert(!rejected(query(R"("op":"call","name":"clipboard.readText")")));
    assert(query(R"("op":"apis")").find("\"display.all\"") != std::string::npos);
    const auto name = "market-test-" + std::to_string(GetCurrentProcessId()) + ".plugin";
    const auto filename = R"("filename":")" + name + R"(",)";
    const auto first = filename + R"("op":"importPackage","data":"UEsDBA==","previousDigest":"")";
    assert(!fs::exists(pluginsDirectory() / name));
    assert(query(first) == success);
    assert(rejected(query(first)));
    const auto currentHash = nicencm::sha256Hex("PK\x03\x04", 4);
    assert(query(filename + R"("op":"packageDigest")") == R"({"value":")" + currentHash + R"("})");
    const auto update = filename + R"("op":"importPackage","data":"UEsDBAE=","previousDigest":")" + currentHash + "\"";
    assert(query(update) == success);
    assert(rejected(query(update)));
    assert(query(R"("op":"removePlugin","name":")" + name + "\"") == success);
    assert(rejected(query(R"("op":"packageDigest","filename":"../bad.plugin")")));
    assert(rejected(query(R"("op":"packageDigest","filename":"msimg32.dll")")));
    assert(rejected(query(R"("op":"importPackage","filename":"../bad.zip","data":"UEsDBA==")")));
    assert(rejected(query(R"("op":"importPackage","filename":"bad.txt","data":"UEsDBA==")")));
    assert(rejected(query(R"("op":"importPackage","filename":"notzip.zip","data":"bm90emlw")")));
    assert(rejected(query(R"("op":"removePlugin","name":"../escape")")));
    assert(rejected(query(R"("op":"removePlugin","name":"..\u0000a")")));
    assert(rejected(query(R"("op":"importPackage","filename":"evil.exe\u0000.zip","data":"UEsDBA==")")));
    assert(rejected(query(R"("op":"packageDigest","filename":"msimg32.dll\u0000.plugin")")));
    assert(rejected(query(R"("op":"write","path":"sub/a\u0000b.txt","data":"AA==")")));
    assert(query(R"("op":"remove","path":"sub/ok")") == success);
    assert(query(R"("op":"remove","path":"sub")") == success);
    auto path = dataRoot(L"Demo");
    const auto package = path / L"fixture.plugin";
    writeBinary(package, L"UEsDBA==", maxPackage, true);
    HANDLE locked = CreateFileW(package.c_str(), GENERIC_READ, FILE_SHARE_READ,
        nullptr, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr);
    assert(locked != INVALID_HANDLE_VALUE);
    bool blocked = false;
    try { writeBinary(package, L"UEsDBAE=", maxPackage, true); }
    catch (const std::exception&) { blocked = true; }
    CloseHandle(locked);
    assert(blocked && fs::file_size(package) == 4);
    writeBinary(package, L"UEsDBAE=", maxPackage, true);
    assert(fs::file_size(package) == 5);
    fs::remove(package);
    for (int i = 0; i < 4; ++i) {
        fs::remove(path);
        path = path.parent_path();
    }
    std::cout << "Plugin native checks passed\n";
}
