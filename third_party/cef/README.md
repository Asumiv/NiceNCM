# CEF 91 C API headers

These headers are vendored from the CEF 91.1.23 C API (`include/capi`,
`include/internal`, and the small `include/base` subset they require).
The copy in this repository came from the reference Chromatic/BetterNCM
project (`E:\Project\chromatic\src\3rd\libcef\include` at development time,
`CEF_VERSION` = `91.1.23+g04c8d56+chromium-91.0.4472.164`).

Only the C ABI declarations needed by `native/cef_hooks.cpp` are used, so that
the `cef_client_t`, `cef_load_handler_t`, and `cef_frame_t` layouts match the
CEF build shipped with NetEase Cloud Music. Each header retains its original
BSD-style copyright notice.
