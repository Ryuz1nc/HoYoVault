use std::env;
use std::fs;
use std::io::Write;
use std::path::PathBuf;

fn build_embedded_webview2_shim() {
    let target_env = env::var("CARGO_CFG_TARGET_ENV").unwrap_or_default();
    if target_env != "gnu" {
        return;
    }

    let manifest_dir = PathBuf::from(env::var("CARGO_MANIFEST_DIR").unwrap());
    let dll_path = manifest_dir.join("vendor").join("WebView2Loader.dll");
    println!("cargo:rerun-if-changed={}", dll_path.display());

    let dll_bytes = fs::read(&dll_path)
        .expect("Failed to read vendor/WebView2Loader.dll for single-exe embedding");

    let out_dir = PathBuf::from(env::var("OUT_DIR").unwrap());
    let c_path = out_dir.join("webview2_embedded_shim.c");
    let mut f = fs::File::create(&c_path).expect("Failed to create shim C file");

    writeln!(
        f,
        r#"#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <stdint.h>

static const uint8_t WEBVIEW2_DLL_BYTES[] = {{"#
    )
    .unwrap();

    for chunk in dll_bytes.chunks(16) {
        write!(f, "    ").unwrap();
        for b in chunk {
            write!(f, "0x{:02X},", b).unwrap();
        }
        writeln!(f).unwrap();
    }

    writeln!(
        f,
        r#"}};
static const DWORD WEBVIEW2_DLL_SIZE = {size}u;

static volatile HMODULE g_wv2_mod = NULL;
static INIT_ONCE g_wv2_once = INIT_ONCE_STATIC_INIT;

static BOOL CALLBACK init_wv2_module(PINIT_ONCE once, PVOID param, PVOID *ctx) {{
    (void)once; (void)param; (void)ctx;
    WCHAR base_dir[MAX_PATH];
    DWORD len = GetEnvironmentVariableW(L"LOCALAPPDATA", base_dir, MAX_PATH);
    if (len == 0 || len >= MAX_PATH - 64) {{
        len = GetTempPathW(MAX_PATH, base_dir);
    }}
    if (len == 0) return FALSE;

    WCHAR dir_path[MAX_PATH];
    WCHAR dll_file[MAX_PATH];
    wsprintfW(dir_path, L"%s\\HoYoVault", base_dir);
    CreateDirectoryW(dir_path, NULL);
    wsprintfW(dll_file, L"%s\\WebView2Loader_%lu.dll", dir_path, (unsigned long)WEBVIEW2_DLL_SIZE);

    WIN32_FILE_ATTRIBUTE_DATA fad;
    BOOL need_write = TRUE;
    if (GetFileAttributesExW(dll_file, GetFileExInfoStandard, &fad)) {{
        if (fad.nFileSizeHigh == 0 && fad.nFileSizeLow == WEBVIEW2_DLL_SIZE) {{
            need_write = FALSE;
        }}
    }}

    if (need_write) {{
        HANDLE hFile = CreateFileW(dll_file, GENERIC_WRITE, FILE_SHARE_READ, NULL, CREATE_ALWAYS, FILE_ATTRIBUTE_NORMAL, NULL);
        if (hFile != INVALID_HANDLE_VALUE) {{
            DWORD written = 0;
            WriteFile(hFile, WEBVIEW2_DLL_BYTES, WEBVIEW2_DLL_SIZE, &written, NULL);
            CloseHandle(hFile);
        }}
    }}

    HMODULE hMod = LoadLibraryW(dll_file);
    if (!hMod) {{
        hMod = LoadLibraryW(L"WebView2Loader.dll");
    }}
    g_wv2_mod = hMod;
    return TRUE;
}}

static HMODULE get_wv2_mod(void) {{
    InitOnceExecuteOnce(&g_wv2_once, init_wv2_module, NULL, NULL);
    return g_wv2_mod;
}}

typedef HRESULT (WINAPI *PFN_CompareBrowserVersions)(LPCWSTR, LPCWSTR, int*);
typedef HRESULT (WINAPI *PFN_CreateEnv)(void*);
typedef HRESULT (WINAPI *PFN_CreateEnvOpts)(LPCWSTR, LPCWSTR, void*, void*);
typedef HRESULT (WINAPI *PFN_GetVer)(LPCWSTR, LPWSTR*);
typedef HRESULT (WINAPI *PFN_GetVerOpts)(LPCWSTR, void*, LPWSTR*);

HRESULT WINAPI CompareBrowserVersions(LPCWSTR v1, LPCWSTR v2, int* result) {{
    HMODULE m = get_wv2_mod();
    if (!m) return E_FAIL;
    PFN_CompareBrowserVersions fn = (PFN_CompareBrowserVersions)GetProcAddress(m, "CompareBrowserVersions");
    return fn ? fn(v1, v2, result) : E_NOTIMPL;
}}

HRESULT WINAPI CreateCoreWebView2Environment(void* handler) {{
    HMODULE m = get_wv2_mod();
    if (!m) return E_FAIL;
    PFN_CreateEnv fn = (PFN_CreateEnv)GetProcAddress(m, "CreateCoreWebView2Environment");
    return fn ? fn(handler) : E_NOTIMPL;
}}

HRESULT WINAPI CreateCoreWebView2EnvironmentWithOptions(LPCWSTR browserFolder, LPCWSTR userDataFolder, void* options, void* handler) {{
    HMODULE m = get_wv2_mod();
    if (!m) return E_FAIL;
    PFN_CreateEnvOpts fn = (PFN_CreateEnvOpts)GetProcAddress(m, "CreateCoreWebView2EnvironmentWithOptions");
    return fn ? fn(browserFolder, userDataFolder, options, handler) : E_NOTIMPL;
}}

HRESULT WINAPI GetAvailableCoreWebView2BrowserVersionString(LPCWSTR browserFolder, LPWSTR* versionInfo) {{
    HMODULE m = get_wv2_mod();
    if (!m) return E_FAIL;
    PFN_GetVer fn = (PFN_GetVer)GetProcAddress(m, "GetAvailableCoreWebView2BrowserVersionString");
    return fn ? fn(browserFolder, versionInfo) : E_NOTIMPL;
}}

HRESULT WINAPI GetAvailableCoreWebView2BrowserVersionStringWithOptions(LPCWSTR browserFolder, void* options, LPWSTR* versionInfo) {{
    HMODULE m = get_wv2_mod();
    if (!m) return E_FAIL;
    PFN_GetVerOpts fn = (PFN_GetVerOpts)GetProcAddress(m, "GetAvailableCoreWebView2BrowserVersionStringWithOptions");
    return fn ? fn(browserFolder, options, versionInfo) : E_NOTIMPL;
}}

void* __imp_CompareBrowserVersions = (void*)CompareBrowserVersions;
void* __imp_CreateCoreWebView2Environment = (void*)CreateCoreWebView2Environment;
void* __imp_CreateCoreWebView2EnvironmentWithOptions = (void*)CreateCoreWebView2EnvironmentWithOptions;
void* __imp_GetAvailableCoreWebView2BrowserVersionString = (void*)GetAvailableCoreWebView2BrowserVersionString;
void* __imp_GetAvailableCoreWebView2BrowserVersionStringWithOptions = (void*)GetAvailableCoreWebView2BrowserVersionStringWithOptions;
"#,
        size = dll_bytes.len()
    )
    .unwrap();
    drop(f);

    // Compile as static library named "WebView2Loader.dll" -> produces libWebView2Loader.dll.a in OUT_DIR
    // which shadows the import library from webview2-com-sys so the final exe has ZERO WebView2Loader.dll import!
    cc::Build::new()
        .file(&c_path)
        .opt_level(2)
        .warnings(false)
        .compile("WebView2Loader.dll");

    println!("cargo:rustc-link-search=native={}", out_dir.display());
}

fn main() {
    build_embedded_webview2_shim();
    tauri_build::build();
}
