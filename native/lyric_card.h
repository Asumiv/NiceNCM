#pragma once

#include <windows.h>
#include <shlobj.h>
#include <wincodec.h>
#include <wrl/client.h>
#include <string>
#include <string_view>

#pragma comment(lib, "windowscodecs.lib")

namespace nicencm::lyric_card {
using Microsoft::WRL::ComPtr;

// The renderer sends two little-endian dimensions followed by unpremultiplied
// RGBA pixels. Never accept a path, a file name or encoded file from the page.
constexpr size_t maxBytes = 8 + 1920 * 1080 * 4;
struct Image {
    UINT width{}, height{};
    const BYTE* rgba{};
};

inline bool parse(std::string_view body, Image& image) {
    if (body.size() < 8) return false;
    UINT w, h;
    memcpy(&w, body.data(), 4);
    memcpy(&h, body.data() + 4, 4);
    if (!((w == 1080 && (h == 1080 || h == 1440)) || (w == 1920 && h == 1080)) ||
        body.size() != 8u + w * h * 4u) return false;
    image = {w, h, reinterpret_cast<const BYTE*>(body.data() + 8)};
    return true;
}

inline bool encode(const Image& image, std::string& bitmap, std::string& png) {
    ComPtr<IWICImagingFactory> factory;
    ComPtr<IStream> stream;
    ComPtr<IWICBitmapEncoder> encoder;
    ComPtr<IWICBitmapFrameEncode> frame;
    auto format = GUID_WICPixelFormat32bppBGRA;
    const UINT stride = image.width * 4;
    STATSTG stat{};
    if (FAILED(CoCreateInstance(CLSID_WICImagingFactory, nullptr, CLSCTX_INPROC_SERVER, IID_PPV_ARGS(&factory))) ||
        FAILED(CreateStreamOnHGlobal(nullptr, TRUE, &stream)) ||
        FAILED(factory->CreateEncoder(GUID_ContainerFormatPng, nullptr, &encoder)) ||
        FAILED(encoder->Initialize(stream.Get(), WICBitmapEncoderNoCache)) ||
        FAILED(encoder->CreateNewFrame(&frame, nullptr)) || FAILED(frame->Initialize(nullptr)) ||
        FAILED(frame->SetSize(image.width, image.height)) || FAILED(frame->SetPixelFormat(&format)) ||
        format != GUID_WICPixelFormat32bppBGRA ||
        FAILED(frame->WritePixels(image.height, stride, stride * image.height,
                                  reinterpret_cast<BYTE*>(bitmap.data() + sizeof(BITMAPV5HEADER)))) ||
        FAILED(frame->Commit()) || FAILED(encoder->Commit()) ||
        FAILED(stream->Stat(&stat, STATFLAG_NONAME)) || stat.cbSize.QuadPart > maxBytes * 2 ||
        FAILED(stream->Seek({}, STREAM_SEEK_SET, nullptr))) return false;
    png.resize(stat.cbSize.LowPart);
    ULONG read{};
    return SUCCEEDED(stream->Read(png.data(), stat.cbSize.LowPart, &read)) && read == png.size();
}

inline std::string dib(const Image& image) {
    BITMAPV5HEADER header{};
    header.bV5Size = sizeof(header);
    header.bV5Width = static_cast<LONG>(image.width);
    header.bV5Height = -static_cast<LONG>(image.height); // top down
    header.bV5Planes = 1;
    header.bV5BitCount = 32;
    header.bV5Compression = BI_BITFIELDS;
    header.bV5SizeImage = image.width * image.height * 4;
    header.bV5RedMask = 0x00ff0000;
    header.bV5GreenMask = 0x0000ff00;
    header.bV5BlueMask = 0x000000ff;
    header.bV5AlphaMask = 0xff000000;
    header.bV5CSType = LCS_sRGB;
    std::string bytes(reinterpret_cast<const char*>(&header), sizeof(header));
    bytes.append(reinterpret_cast<const char*>(image.rgba), header.bV5SizeImage);
    for (size_t i = sizeof(header); i < bytes.size(); i += 4) std::swap(bytes[i], bytes[i + 2]);
    return bytes;
}

inline HGLOBAL clipboardBlock(const std::string& data) {
    HGLOBAL block = GlobalAlloc(GMEM_MOVEABLE, data.size());
    if (auto ptr = block ? GlobalLock(block) : nullptr) {
        memcpy(ptr, data.data(), data.size());
        GlobalUnlock(block);
        return block;
    }
    if (block) GlobalFree(block);
    return nullptr;
}

inline bool copy(const std::string& bitmap, const std::string& png) {
    const UINT format = RegisterClipboardFormatW(L"PNG");
    HGLOBAL encoded = clipboardBlock(png), pixels = clipboardBlock(bitmap);
    HWND owner = CreateWindowExW(0, L"STATIC", L"", 0, 0, 0, 0, 0, HWND_MESSAGE, nullptr, nullptr, nullptr);
    bool ok = false;
    if (owner && encoded && pixels && OpenClipboard(owner)) {
        if (EmptyClipboard()) {
            if (format && SetClipboardData(format, encoded)) encoded = nullptr;
            if (SetClipboardData(CF_DIBV5, pixels)) pixels = nullptr;
            ok = !encoded || !pixels;
        }
        CloseClipboard();
    }
    if (owner) DestroyWindow(owner);
    if (encoded) GlobalFree(encoded);
    if (pixels) GlobalFree(pixels);
    return ok;
}

inline bool save(const std::wstring& folder, const std::string& png) {
    SYSTEMTIME t{};
    GetLocalTime(&t);
    wchar_t name[80]{};
    swprintf_s(name, L"\\NiceNCM-%04u%02u%02u-%02u%02u%02u-%03u.png",
               t.wYear, t.wMonth, t.wDay, t.wHour, t.wMinute, t.wSecond, t.wMilliseconds);
    const auto path = folder + name;
    HANDLE file = CreateFileW(path.c_str(), GENERIC_WRITE | DELETE, 0, nullptr, CREATE_NEW, FILE_ATTRIBUTE_NORMAL, nullptr);
    if (file == INVALID_HANDLE_VALUE) return false;
    DWORD written{};
    const bool ok = WriteFile(file, png.data(), static_cast<DWORD>(png.size()), &written, nullptr) && written == png.size();
    if (!ok) {
        FILE_DISPOSITION_INFO remove{TRUE};
        SetFileInformationByHandle(file, FileDispositionInfo, &remove, sizeof(remove));
    }
    CloseHandle(file);
    return ok;
}

inline bool exportCard(std::string_view body, bool toClipboard) {
    Image image;
    if (!parse(body, image) || FAILED(CoInitializeEx(nullptr, COINIT_MULTITHREADED))) return false;
    struct Apartment { ~Apartment() { CoUninitialize(); } } apartment;
    std::string png;
    auto bitmap = dib(image);
    if (!encode(image, bitmap, png)) return false;
    if (toClipboard) return copy(bitmap, png);
    PWSTR path = nullptr;
    const auto result = SHGetKnownFolderPath(FOLDERID_Downloads, 0, nullptr, &path);
    const std::wstring folder = SUCCEEDED(result) && path ? path : L"";
    CoTaskMemFree(path);
    return !folder.empty() && save(folder, png);
}
} // namespace nicencm::lyric_card
