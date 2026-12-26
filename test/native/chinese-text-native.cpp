#include "chinese_text.h"

#include <cstdio>
#include <cstdlib>
#include <cwchar>
#include <string>

namespace {
void require(bool condition, const char* reason) {
    if (condition) return;
    std::fprintf(stderr, "FAIL: %s\n", reason);
    std::exit(1);
}

std::string utf8(const wchar_t* wide) {
    const int len = static_cast<int>(std::wcslen(wide));
    if (len == 0) return std::string();
    const int needed = WideCharToMultiByte(CP_UTF8, WC_ERR_INVALID_CHARS, wide, len,
                                           nullptr, 0, nullptr, nullptr);
    require(needed > 0, "encode fixture UTF-8");
    std::string out(static_cast<size_t>(needed), '\0');
    require(WideCharToMultiByte(CP_UTF8, WC_ERR_INVALID_CHARS, wide, len,
                                out.data(), needed, nullptr, nullptr) == needed,
            "write fixture UTF-8");
    return out;
}
}  // namespace

int main() {
    using nicencm::chinese_text::kMaxInputBytes;
    using nicencm::chinese_text::simplify;

    std::string out = "stale";
    require(simplify("", out) && out.empty(), "empty input succeeds with empty output");

    const std::string traditionalLrc = utf8(
        L"[00:01.50]\u611B\u8207\u5922\u60F3\n[00:03.25]\u97F3\u6A02\u8207\u6B4C\u8A5E");
    const std::string simplifiedLrc = utf8(
        L"[00:01.50]\u7231\u4E0E\u68A6\u60F3\n[00:03.25]\u97F3\u4E50\u4E0E\u6B4C\u8BCD");
    require(simplify(traditionalLrc, out) && out == simplifiedLrc,
            "Traditional Chinese LRC maps to Simplified Chinese while preserving timestamps");

    const std::string mixedTrad = utf8(
        L"Hello \u81FA\u7063\uFF01\u767C\u73FE\u9019\u9996\u570B\u8A9E\u6B4C - \u5468\u6770\u502B");
    const std::string mixedSimp = utf8(
        L"Hello \u53F0\u6E7E\uFF01\u53D1\u73B0\u8FD9\u9996\u56FD\u8BED\u6B4C - \u5468\u6770\u4F26");
    require(simplify(mixedTrad, out) && out == mixedSimp,
            "Mixed ASCII, punctuation and Traditional Chinese convert accurately");

    const std::string alreadySimplified = utf8(
        L"\u542C\u89C1\u4E0B\u96E8\u7684\u58F0\u97F3 (\u65F6\u95F4\u8BF4)");
    require(simplify(alreadySimplified, out) && out == alreadySimplified,
            "Simplified Chinese input is idempotent");

    const std::string invalidUtf8("\xff\xfe", 2);
    require(!simplify(invalidUtf8, out), "invalid UTF-8 is rejected");

    const std::string embeddedNull("abc\0def", 7);
    require(!simplify(embeddedNull, out), "embedded NUL byte is rejected");

    const std::string oversized(kMaxInputBytes + 1, 'a');
    require(!simplify(oversized, out), "oversized input is rejected");

    std::puts("Native Chinese text fixtures: Traditional-to-Simplified, timestamps, idempotency and validation passed");
    return 0;
}
