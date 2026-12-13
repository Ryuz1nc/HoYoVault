use std::collections::{HashMap, HashSet};
use std::fs::{self, File, OpenOptions};
use std::io::{Cursor, Read, Seek, SeekFrom, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Instant;

use md5::{Digest, Md5};
use reqwest::Client;
use serde::Deserialize;
use tauri::{AppHandle, Emitter};
use tokio::sync::Semaphore;

use crate::detector::{inspect_installation, is_game_kind_running};
use crate::models::{
    GameInstallation, GameKind, MissingFileEntry, OnlineVerifyReport, RepairDownloadRequest,
    RepairDownloadResult, RepairFailure, RepairProgressEvent, ServerChannel, SophonCategorySummary,
};

// ======================== Global State (Cache & Cancel Flag) ========================

#[derive(Debug, Clone)]
pub struct AssetChunk {
    pub chunk_name: String,
    pub chunk_decompressed_md5: String,
    pub offset: u64,
    pub chunk_size: u64,
    pub chunk_size_decompressed: u64,
}

#[derive(Debug, Clone)]
pub struct AssetRecord {
    pub asset_name: String,
    pub asset_size: u64,
    pub asset_md5: String,
    pub asset_type: i32,
    pub category_field: String,
    pub chunk_url_prefix: String,
    pub chunk_url_suffix: String,
    pub chunk_compressed: bool,
    pub chunks: Vec<AssetChunk>,
}

#[derive(Debug, Clone)]
struct CachedGameAssets {
    online_version: String,
    assets_by_name: HashMap<String, AssetRecord>,
    assets_by_category: HashMap<String, Vec<String>>,
}

static ASSET_CACHE: OnceLock<Mutex<HashMap<String, CachedGameAssets>>> = OnceLock::new();
static CANCEL_FLAG: OnceLock<Arc<AtomicBool>> = OnceLock::new();

fn asset_cache() -> &'static Mutex<HashMap<String, CachedGameAssets>> {
    ASSET_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

fn cancel_flag() -> &'static Arc<AtomicBool> {
    CANCEL_FLAG.get_or_init(|| Arc::new(AtomicBool::new(false)))
}

pub fn request_cancel_download() {
    cancel_flag().store(true, Ordering::SeqCst);
}

// ======================== HoYoPlay / Sophon JSON Schemas ========================

#[derive(Deserialize)]
struct ApiEnvelope<T> {
    retcode: i32,
    message: String,
    data: Option<T>,
}

#[derive(Deserialize)]
struct BranchesData {
    game_branches: Vec<GameBranchItem>,
}

#[derive(Deserialize)]
struct GameBranchItem {
    game: BranchGameInfo,
    main: BranchMain,
}

#[derive(Deserialize)]
struct BranchGameInfo {
    biz: String,
}

#[derive(Deserialize)]
struct BranchMain {
    package_id: String,
    branch: String,
    password: String,
}

#[derive(Deserialize)]
struct SophonBuildData {
    tag: String,
    manifests: Vec<SophonManifestEntry>,
}

#[derive(Deserialize)]
struct SophonManifestEntry {
    matching_field: String,
    manifest: SophonManifestMeta,
    manifest_download: SophonDownloadInfo,
    chunk_download: SophonDownloadInfo,
    stats: SophonStats,
}

#[derive(Deserialize)]
struct SophonManifestMeta {
    id: String,
}

#[derive(Deserialize)]
struct SophonDownloadInfo {
    compression: i32,
    url_prefix: String,
    #[serde(default)]
    url_suffix: String,
}

#[derive(Deserialize)]
struct SophonStats {
    #[serde(default)]
    uncompressed_size: String,
    #[serde(default)]
    file_count: String,
}

// ======================== Pure-Rust Protobuf Wire Decoder ========================

fn read_varint(buf: &[u8], pos: &mut usize) -> Option<u64> {
    let mut result = 0u64;
    let mut shift = 0u32;
    while *pos < buf.len() {
        let b = buf[*pos];
        *pos += 1;
        result |= ((b & 0x7F) as u64) << shift;
        if (b & 0x80) == 0 {
            return Some(result);
        }
        shift += 7;
        if shift >= 64 {
            return None;
        }
    }
    None
}

fn read_bytes<'a>(buf: &'a [u8], pos: &mut usize) -> Option<&'a [u8]> {
    let len = read_varint(buf, pos)? as usize;
    if *pos + len > buf.len() {
        return None;
    }
    let slice = &buf[*pos..*pos + len];
    *pos += len;
    Some(slice)
}

fn skip_field(buf: &[u8], pos: &mut usize, wire_type: u64) -> Option<()> {
    match wire_type {
        0 => {
            read_varint(buf, pos)?;
            Some(())
        }
        1 => {
            if *pos + 8 > buf.len() {
                return None;
            }
            *pos += 8;
            Some(())
        }
        2 => {
            read_bytes(buf, pos)?;
            Some(())
        }
        5 => {
            if *pos + 4 > buf.len() {
                return None;
            }
            *pos += 4;
            Some(())
        }
        _ => None,
    }
}

fn decode_asset_chunk(buf: &[u8]) -> AssetChunk {
    let mut chunk = AssetChunk {
        chunk_name: String::new(),
        chunk_decompressed_md5: String::new(),
        offset: 0,
        chunk_size: 0,
        chunk_size_decompressed: 0,
    };
    let mut pos = 0usize;
    while pos < buf.len() {
        let Some(tag) = read_varint(buf, &mut pos) else {
            break;
        };
        let field = tag >> 3;
        let wire = tag & 7;
        match (field, wire) {
            (1, 2) => {
                if let Some(b) = read_bytes(buf, &mut pos) {
                    chunk.chunk_name = String::from_utf8_lossy(b).to_string();
                }
            }
            (2, 2) => {
                if let Some(b) = read_bytes(buf, &mut pos) {
                    chunk.chunk_decompressed_md5 = String::from_utf8_lossy(b).to_string();
                }
            }
            (3, 0) => {
                if let Some(v) = read_varint(buf, &mut pos) {
                    chunk.offset = v;
                }
            }
            (4, 0) => {
                if let Some(v) = read_varint(buf, &mut pos) {
                    chunk.chunk_size = v;
                }
            }
            (5, 0) => {
                if let Some(v) = read_varint(buf, &mut pos) {
                    chunk.chunk_size_decompressed = v;
                }
            }
            _ => {
                if skip_field(buf, &mut pos, wire).is_none() {
                    break;
                }
            }
        }
    }
    chunk
}

fn decode_asset_property(
    buf: &[u8],
    category_field: &str,
    chunk_prefix: &str,
    chunk_suffix: &str,
    chunk_compressed: bool,
) -> AssetRecord {
    let mut rec = AssetRecord {
        asset_name: String::new(),
        asset_size: 0,
        asset_md5: String::new(),
        asset_type: 0,
        category_field: category_field.to_string(),
        chunk_url_prefix: chunk_prefix.to_string(),
        chunk_url_suffix: chunk_suffix.to_string(),
        chunk_compressed,
        chunks: Vec::new(),
    };
    let mut pos = 0usize;
    while pos < buf.len() {
        let Some(tag) = read_varint(buf, &mut pos) else {
            break;
        };
        let field = tag >> 3;
        let wire = tag & 7;
        match (field, wire) {
            (1, 2) => {
                if let Some(b) = read_bytes(buf, &mut pos) {
                    rec.asset_name = String::from_utf8_lossy(b).to_string();
                }
            }
            (2, 2) => {
                if let Some(b) = read_bytes(buf, &mut pos) {
                    rec.chunks.push(decode_asset_chunk(b));
                }
            }
            (3, 0) => {
                if let Some(v) = read_varint(buf, &mut pos) {
                    rec.asset_type = v as i32;
                }
            }
            (4, 0) => {
                if let Some(v) = read_varint(buf, &mut pos) {
                    rec.asset_size = v;
                }
            }
            (5, 2) => {
                if let Some(b) = read_bytes(buf, &mut pos) {
                    rec.asset_md5 = String::from_utf8_lossy(b).to_string();
                }
            }
            _ => {
                if skip_field(buf, &mut pos, wire).is_none() {
                    break;
                }
            }
        }
    }
    rec
}

pub fn decode_sophon_manifest(
    raw_proto: &[u8],
    category_field: &str,
    chunk_prefix: &str,
    chunk_suffix: &str,
    chunk_compressed: bool,
) -> Vec<AssetRecord> {
    let mut assets = Vec::new();
    let mut pos = 0usize;
    while pos < raw_proto.len() {
        let Some(tag) = read_varint(raw_proto, &mut pos) else {
            break;
        };
        let field = tag >> 3;
        let wire = tag & 7;
        if field == 1 && wire == 2 {
            if let Some(sub) = read_bytes(raw_proto, &mut pos) {
                let rec = decode_asset_property(
                    sub,
                    category_field,
                    chunk_prefix,
                    chunk_suffix,
                    chunk_compressed,
                );
                if !rec.asset_name.is_empty() {
                    assets.push(rec);
                }
            }
        } else if skip_field(raw_proto, &mut pos, wire).is_none() {
            break;
        }
    }
    assets
}

fn decompress_zstd(data: &[u8]) -> Result<Vec<u8>, String> {
    let mut decoder = ruzstd::StreamingDecoder::new(Cursor::new(data))
        .map_err(|e| format!("ZSTD 解码器初始化失败：{}", e))?;
    let mut out = Vec::new();
    decoder
        .read_to_end(&mut out)
        .map_err(|e| format!("ZSTD 解压失败：{}", e))?;
    Ok(out)
}

fn md5_hex(bytes: &[u8]) -> String {
    let mut hasher = Md5::new();
    hasher.update(bytes);
    let digest = hasher.finalize();
    format!("{:x}", digest)
}

fn file_md5_hex(path: &Path) -> Result<String, String> {
    let mut file = File::open(path).map_err(|e| e.to_string())?;
    let mut hasher = Md5::new();
    let mut buf = vec![0u8; 256 * 1024];
    loop {
        let n = file.read(&mut buf).map_err(|e| e.to_string())?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(format!("{:x}", hasher.finalize()))
}

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameVisualAssets {
    pub icon_url: String,
    pub background_url: String,
    pub logo_url: String,
}

#[derive(Deserialize)]
struct HypGamesData {
    games: Vec<HypGameEntry>,
}

#[derive(Deserialize)]
struct HypGameEntry {
    biz: String,
    display: HypGameDisplay,
}

#[derive(Deserialize)]
struct HypGameDisplay {
    icon: HypUrlObj,
    background: HypUrlObj,
    logo: HypUrlObj,
}

#[derive(Deserialize)]
struct HypBasicInfoData {
    game_info_list: Vec<HypBasicInfoItem>,
}

#[derive(Deserialize)]
struct HypBasicInfoItem {
    game: BranchGameInfo,
    #[serde(default)]
    backgrounds: Vec<HypBgEntry>,
}

#[derive(Deserialize)]
struct HypBgEntry {
    background: HypUrlObj,
}

#[derive(Deserialize, Default)]
struct HypUrlObj {
    #[serde(default)]
    url: String,
}

pub async fn fetch_hoyoplay_visuals() -> Result<HashMap<String, GameVisualAssets>, String> {
    let client = build_http_client()?;
    let games_url =
        "https://hyp-api.mihoyo.com/hyp/hyp-connect/api/getGames?launcher_id=jGHBHlcOq1";
    let basic_url =
        "https://hyp-api.mihoyo.com/hyp/hyp-connect/api/getAllGameBasicInfo?launcher_id=jGHBHlcOq1";

    let games_res = client.get(games_url).send().await;
    let basic_res = client.get(basic_url).send().await;

    let mut result: HashMap<String, GameVisualAssets> = HashMap::new();

    if let Ok(resp) = games_res {
        if let Ok(env) = resp.json::<ApiEnvelope<HypGamesData>>().await {
            if let Some(data) = env.data {
                for g in data.games {
                    let key = match g.biz.as_str() {
                        "hk4e_cn" => Some("genshin"),
                        "hkrpg_cn" => Some("star_rail"),
                        "nap_cn" => Some("zzz"),
                        _ => None,
                    };
                    if let Some(k) = key {
                        result.insert(
                            k.to_string(),
                            GameVisualAssets {
                                icon_url: g.display.icon.url,
                                background_url: g.display.background.url,
                                logo_url: g.display.logo.url,
                            },
                        );
                    }
                }
            }
        }
    }

    // Prefer the richer active version key-visual from getAllGameBasicInfo when available
    if let Ok(resp) = basic_res {
        if let Ok(env) = resp.json::<ApiEnvelope<HypBasicInfoData>>().await {
            if let Some(data) = env.data {
                for item in data.game_info_list {
                    let key = match item.game.biz.as_str() {
                        "hk4e_cn" => Some("genshin"),
                        "hkrpg_cn" => Some("star_rail"),
                        "nap_cn" => Some("zzz"),
                        _ => None,
                    };
                    if let (Some(k), Some(bg)) = (key, item.backgrounds.first()) {
                        if !bg.background.url.is_empty() {
                            if let Some(entry) = result.get_mut(k) {
                                entry.background_url = bg.background.url.clone();
                            }
                        }
                    }
                }
            }
        }
    }

    Ok(result)
}

// ======================== Helpers ========================

fn build_http_client() -> Result<Client, String> {
    Client::builder()
        .user_agent("HoYoVault/2.0")
        .connect_timeout(std::time::Duration::from_secs(15))
        .timeout(std::time::Duration::from_secs(120))
        .pool_max_idle_per_host(12)
        .build()
        .map_err(|e| format!("初始化 HTTP 客户端失败：{}", e))
}

fn sophon_endpoints(
    kind: GameKind,
    server: ServerChannel,
) -> (&'static str, &'static str, &'static str, &'static str) {
    match (kind, server) {
        (GameKind::Genshin, ServerChannel::CnOfficial) => (
            "https://hyp-api.mihoyo.com/hyp/hyp-connect/api/getGameBranches?launcher_id=jGHBHlcOq1",
            "https://api-takumi.mihoyo.com/downloader/sophon_chunk/api/getBuild",
            "ddxf5qt290cg",
            "hk4e_cn",
        ),
        (GameKind::Genshin, ServerChannel::CnBilibili) => (
            "https://hyp-api.mihoyo.com/hyp/hyp-connect/api/getGameBranches?launcher_id=umfgRO5gh5",
            "https://api-takumi.mihoyo.com/downloader/sophon_chunk/api/getBuild",
            "ddxf5qt290cg",
            "hk4e_cn",
        ),
        (GameKind::Genshin, ServerChannel::Global) => (
            "https://sg-hyp-api.hoyoverse.com/hyp/hyp-connect/api/getGameBranches?launcher_id=VYTpXlbWo8",
            "https://sg-public-api.hoyoverse.com/downloader/sophon_chunk/api/getBuild",
            "ddxf6vlr1reo",
            "hk4e_global",
        ),
        (GameKind::StarRail, ServerChannel::CnOfficial) => (
            "https://hyp-api.mihoyo.com/hyp/hyp-connect/api/getGameBranches?launcher_id=jGHBHlcOq1",
            "https://api-takumi.mihoyo.com/downloader/sophon_chunk/api/getBuild",
            "ddxf5qt290cg",
            "hkrpg_cn",
        ),
        (GameKind::StarRail, ServerChannel::CnBilibili) => (
            "https://hyp-api.mihoyo.com/hyp/hyp-connect/api/getGameBranches?launcher_id=6P5gHMNyK3",
            "https://api-takumi.mihoyo.com/downloader/sophon_chunk/api/getBuild",
            "ddxf5qt290cg",
            "hkrpg_cn",
        ),
        (GameKind::StarRail, ServerChannel::Global) => (
            "https://sg-hyp-api.hoyoverse.com/hyp/hyp-connect/api/getGameBranches?launcher_id=VYTpXlbWo8",
            "https://sg-public-api.hoyoverse.com/downloader/sophon_chunk/api/getBuild",
            "ddxf6vlr1reo",
            "hkrpg_global",
        ),
        (GameKind::Zzz, ServerChannel::CnOfficial) => (
            "https://hyp-api.mihoyo.com/hyp/hyp-connect/api/getGameBranches?launcher_id=jGHBHlcOq1",
            "https://api-takumi.mihoyo.com/downloader/sophon_chunk/api/getBuild",
            "ddxf5qt290cg",
            "nap_cn",
        ),
        (GameKind::Zzz, ServerChannel::CnBilibili) => (
            "https://hyp-api.mihoyo.com/hyp/hyp-connect/api/getGameBranches?launcher_id=xV0f4r1GT0",
            "https://api-takumi.mihoyo.com/downloader/sophon_chunk/api/getBuild",
            "ddxf5qt290cg",
            "nap_cn",
        ),
        (GameKind::Zzz, ServerChannel::Global) => (
            "https://sg-hyp-api.hoyoverse.com/hyp/hyp-connect/api/getGameBranches?launcher_id=VYTpXlbWo8",
            "https://sg-public-api.hoyoverse.com/downloader/sophon_chunk/api/getBuild",
            "ddxf6vlr1reo",
            "nap_global",
        ),
    }
}

fn cache_key(path: &str, server: ServerChannel) -> String {
    format!("{}::{:?}", path.to_lowercase(), server)
}

fn category_display_name(field: &str) -> (String, bool) {
    match field {
        "game" => ("游戏本体资源 (game)".to_string(), false),
        "zh-cn" => ("中文语音包 (zh-cn)".to_string(), true),
        "ja-jp" => ("日语语音包 (ja-jp)".to_string(), true),
        "en-us" => ("英语语音包 (en-us)".to_string(), true),
        "ko-kr" => ("韩语语音包 (ko-kr)".to_string(), true),
        other => (format!("扩展模块 ({})", other), false),
    }
}

fn voice_code_to_sophon_field(active_voice: Option<&str>) -> &'static str {
    match active_voice.map(|s| s.to_lowercase()).as_deref() {
        Some("japanese") => "ja-jp",
        Some("english") => "en-us",
        Some("korean") => "ko-kr",
        _ => "zh-cn",
    }
}

fn sophon_field_to_pkg_manifest_name(field: &str) -> Option<&'static str> {
    match field {
        "zh-cn" => Some("Audio_Chinese_pkg_version"),
        "ja-jp" => Some("Audio_Japanese_pkg_version"),
        "en-us" => Some("Audio_English(US)_pkg_version"),
        "ko-kr" => Some("Audio_Korean_pkg_version"),
        _ => None,
    }
}

fn load_in_game_deleted_blacklist(game_dir: &Path, data_dir_name: &str) -> HashSet<String> {
    let mut set = HashSet::new();
    let bl_path = game_dir
        .join(data_dir_name)
        .join("Persistent")
        .join("DownloadBlacklist.json");
    if let Ok(content) = fs::read_to_string(&bl_path) {
        for line in content.lines() {
            if let Ok(v) = serde_json::from_str::<serde_json::Value>(line) {
                if let Some(fname) = v.get("fileName").and_then(|s| s.as_str()) {
                    let norm = fname.replace('\\', "/").to_lowercase();
                    set.insert(norm.clone());
                    // Also index by bare filename for cross-StreamingAssets/Persistent matching
                    if let Some(base) = norm.rsplit('/').next() {
                        set.insert(base.to_string());
                    }
                }
            }
        }
    }
    set
}

fn classify_missing_entry(
    asset_name: &str,
    category_field: &str,
    active_voice_field: &str,
    in_game_blacklist: &HashSet<String>,
) -> (String, &'static str, &'static str) {
    let norm = asset_name.replace('\\', "/").to_lowercase();
    let base_name = norm.rsplit('/').next().unwrap_or(&norm);

    // 1. Cutscene & tutorial videos (.usm) -> OPTIONAL, EXCEPT ZZZ startup/login/UI videos which are REQUIRED
    if norm.ends_with(".usm") {
        if norm.contains("/video/hd/launch/")
            || norm.contains("/video/hd/loginbangumi/")
            || norm.contains("/video/hd/ui/")
            || norm.contains("/video/launch/")
            || norm.contains("/video/loginbangumi/")
            || norm.contains("/video/ui/")
        {
            return (
                "启动 / 登录界面必需视频 (.usm)".to_string(),
                "required",
                "《绝区零》启动开屏与登录界面的必备视频资源，缺失会导致启动黑屏卡死",
            );
        }
        let group = if norm.contains("/guide/") || norm.contains("tutorial") {
            "教学 / 引导动画 (.usm)".to_string()
        } else if norm.ends_with("_boy.usm") || norm.ends_with("_m.usm") {
            "剧情过场动画 · 男主版 (.usm)".to_string()
        } else if norm.ends_with("_girl.usm") || norm.ends_with("_f.usm") {
            "剧情过场动画 · 女主版 (.usm)".to_string()
        } else {
            "剧情过场 / 演出动画 (.usm)".to_string()
        };
        return (
            group,
            "optional",
            "过场或教学动画资源，缺失不影响游戏启动与大世界运行",
        );
    }

    // 2. Voice packs
    if matches!(category_field, "zh-cn" | "ja-jp" | "en-us" | "ko-kr") {
        if in_game_blacklist.contains(&norm)
            || in_game_blacklist.contains(base_name)
            || base_name.contains("external_del_")
        {
            return (
                format!("过往任务语音 ({})", category_field),
                "optional",
                "已在游戏内主动清理的过往剧情语音，不影响正常游玩",
            );
        }
        if category_field == active_voice_field {
            return (
                format!("当前启用语音包 ({})", category_field),
                "required",
                "当前游戏启用语言的必备配音资源，建议保持完整",
            );
        } else {
            return (
                format!("闲置语音包 ({})", category_field),
                "optional",
                "非当前启用语言的语音包，按需选择是否下载",
            );
        }
    }

    // 3. Past quest resources intentionally deleted in-game (HSR DownloadBlacklist)
    if in_game_blacklist.contains(&norm) || in_game_blacklist.contains(base_name) {
        return (
            "过往任务资源（游戏内已清理）".to_string(),
            "optional",
            "通过游戏内置「过往任务资源管理」删除的旧剧情数据，不影响游玩",
        );
    }

    // 4. Optional expansion audio & editors (Genshin BeyondAssets / BeyondUGC / MusicGame)
    if norm.contains("beyondassets") {
        return (
            "千星奇域编辑器 (BeyondAssets)".to_string(),
            "optional",
            "独立 UGC 编辑器组件，不创作关卡时非运行必需",
        );
    }
    if norm.contains("beyondugc") || norm.contains("musicgame") {
        return (
            "扩展玩法音频 (BeyondUGC / MusicGame)".to_string(),
            "optional",
            "千星奇域与千音雅集专属音频包，不影响主世界探索",
        );
    }

    // 5. Non-essential auxiliary tools / RGB Chroma / crash reporter
    if norm.contains("/chroma/")
        || norm.contains("upload_crash")
        || norm.contains("crashhandler")
        || norm.contains("apmcrashreporter")
    {
        return (
            "崩溃上报 / 外设灯效等辅助组件".to_string(),
            "optional",
            "外设灯效或崩溃上报等辅助文件，不影响游戏运行",
        );
    }

    // 6. Core required runtime components
    if norm.ends_with(".exe")
        || norm.ends_with(".dll")
        || norm.ends_with(".sys")
        || norm.contains("/managed/")
        || norm.contains("/il2cpp_data/")
        || norm.contains("/plugins/")
        || norm.contains("/native/")
        || norm.contains("/resources/")
        || norm.contains("globalgamemanagers")
        || norm.contains("resources.assets")
        || norm.contains("sharedassets")
        || norm.contains("data.unity3d")
    {
        return (
            "主程序、引擎库与运行组件".to_string(),
            "required",
            "支撑游戏启动与运行的核心程序或引擎库，必须保持完整",
        );
    }

    if norm.contains("audioassets") || norm.contains("/audio/") {
        return (
            "核心背景音乐与基础音效".to_string(),
            "required",
            "游戏核心 BGM 与战斗/环境音效，保障正常视听体验",
        );
    }

    (
        "核心场景与角色资源块".to_string(),
        "required",
        "地图、角色模型、贴图与界面等核心数据块，支撑游戏正常运行",
    )
}

async fn fetch_sophon_build(
    client: &Client,
    inst: &GameInstallation,
    server: ServerChannel,
) -> Result<(SophonBuildData, String), String> {
    let (branches_url, build_base, plat_app, biz) = sophon_endpoints(inst.game_kind, server);

    let b_env: ApiEnvelope<BranchesData> = client
        .get(branches_url)
        .send()
        .await
        .map_err(|e| format!("无法连接米哈游官方分支接口：{}", e))?
        .json()
        .await
        .map_err(|e| format!("解析分支接口响应失败：{}", e))?;

    if b_env.retcode != 0 {
        return Err(format!("分支接口返回错误：{} ({})", b_env.message, b_env.retcode));
    }
    let branches = b_env.data.ok_or("分支接口未返回数据")?;
    let branch_item = branches
        .game_branches
        .into_iter()
        .find(|b| b.game.biz == biz)
        .ok_or_else(|| format!("未在官方分支列表中找到 {}", biz))?;

    let build_url = format!(
        "{}?branch={}&package_id={}&password={}&plat_app={}",
        build_base,
        branch_item.main.branch,
        branch_item.main.package_id,
        branch_item.main.password,
        plat_app
    );

    let build_env: ApiEnvelope<SophonBuildData> = client
        .get(&build_url)
        .send()
        .await
        .map_err(|e| format!("无法连接官方 Sophon 构建清单接口：{}", e))?
        .json()
        .await
        .map_err(|e| format!("解析 Sophon 构建响应失败：{}", e))?;

    if build_env.retcode != 0 {
        return Err(format!(
            "Sophon 构建接口返回错误：{} ({})",
            build_env.message, build_env.retcode
        ));
    }
    let build_data = build_env.data.ok_or("Sophon 构建接口未返回清单数据")?;
    let source_label = format!("HoYoPlay 官方 Sophon CDN ({} · {})", server.display_name(), biz);
    Ok((build_data, source_label))
}

async fn download_and_parse_manifest(
    client: &Client,
    entry: &SophonManifestEntry,
) -> Result<Vec<AssetRecord>, String> {
    let url = format!(
        "{}/{}{}",
        entry.manifest_download.url_prefix.trim_end_matches('/'),
        entry.manifest.id,
        entry.manifest_download.url_suffix
    );
    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("下载官方清单 [{}] 失败：{}", entry.matching_field, e))?;
    if !resp.status().is_success() {
        return Err(format!(
            "下载官方清单 [{}] 返回 HTTP {}",
            entry.matching_field,
            resp.status()
        ));
    }
    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("读取清单字节流失败：{}", e))?;

    let raw_proto = if entry.manifest_download.compression == 1 {
        decompress_zstd(&bytes)?
    } else {
        bytes.to_vec()
    };

    Ok(decode_sophon_manifest(
        &raw_proto,
        &entry.matching_field,
        &entry.chunk_download.url_prefix,
        &entry.chunk_download.url_suffix,
        entry.chunk_download.compression == 1,
    ))
}

// ======================== Public Commands Logic ========================

pub async fn verify_online_manifest(
    game_path_str: &str,
    requested_categories: Vec<String>,
    deep_md5: bool,
    server_override: Option<ServerChannel>,
) -> Result<OnlineVerifyReport, String> {
    let start = Instant::now();
    let game_dir = PathBuf::from(game_path_str);
    let inst = inspect_installation(&game_dir)
        .ok_or_else(|| "无效的游戏目录".to_string())?;
    let effective_server = server_override.unwrap_or(inst.detected_server);

    let client = build_http_client()?;
    let (build_data, manifest_source) = fetch_sophon_build(&client, &inst, effective_server).await?;

    // Collect top-level standard categories (game + 4 audio packs)
    let standard_fields = ["game", "zh-cn", "ja-jp", "en-us", "ko-kr"];
    let mut available_categories: Vec<SophonCategorySummary> = build_data
        .manifests
        .iter()
        .filter(|m| standard_fields.contains(&m.matching_field.as_str()))
        .map(|m| {
            let (display_name, is_audio) = category_display_name(&m.matching_field);
            SophonCategorySummary {
                matching_field: m.matching_field.clone(),
                display_name,
                file_count: m.stats.file_count.parse().unwrap_or(0),
                total_size_bytes: m.stats.uncompressed_size.parse().unwrap_or(0),
                is_audio,
            }
        })
        .collect();
    available_categories.sort_by_key(|c| match c.matching_field.as_str() {
        "game" => 0,
        "zh-cn" => 1,
        "ja-jp" => 2,
        "en-us" => 3,
        "ko-kr" => 4,
        _ => 9,
    });

    // Determine which categories to verify
    let checked_categories: Vec<String> = if requested_categories.is_empty() {
        let active_field = voice_code_to_sophon_field(inst.active_voice_lang.as_deref());
        vec!["game".to_string(), active_field.to_string()]
    } else {
        requested_categories
    };
    let checked_set: HashSet<&str> = checked_categories.iter().map(|s| s.as_str()).collect();

    // Fetch & parse requested manifests concurrently
    let selected_entries: Vec<&SophonManifestEntry> = build_data
        .manifests
        .iter()
        .filter(|m| checked_set.contains(m.matching_field.as_str()))
        .collect();

    let mut all_assets: Vec<AssetRecord> = Vec::new();
    for entry in selected_entries {
        let parsed = download_and_parse_manifest(&client, entry).await?;
        all_assets.extend(parsed);
    }

    // Update in-memory cache keyed by (path, server) so switching servers never mixes manifests
    let ckey = cache_key(&inst.path, effective_server);
    {
        let mut cache_guard = asset_cache().lock().unwrap();
        let cached = cache_guard
            .entry(ckey)
            .or_insert_with(|| CachedGameAssets {
                online_version: build_data.tag.clone(),
                assets_by_name: HashMap::new(),
                assets_by_category: HashMap::new(),
            });
        cached.online_version = build_data.tag.clone();
        for a in &all_assets {
            cached
                .assets_by_name
                .insert(a.asset_name.clone(), a.clone());
            cached
                .assets_by_category
                .entry(a.category_field.clone())
                .or_default()
                .push(a.asset_name.clone());
        }
    }

    // Verify local files on blocking thread pool (rayon-friendly)
    let game_dir_clone = game_dir.clone();
    let data_dir_name = inst.data_dir_name.clone();
    let active_voice_field = voice_code_to_sophon_field(inst.active_voice_lang.as_deref()).to_string();
    let verify_result = tokio::task::spawn_blocking(move || {
        let in_game_blacklist = load_in_game_deleted_blacklist(&game_dir_clone, &data_dir_name);
        let mut total_manifest_files = 0usize;
        let mut total_manifest_bytes = 0u64;
        let mut healthy_files = 0usize;
        let mut missing_files: Vec<MissingFileEntry> = Vec::new();
        let mut missing_total_bytes = 0u64;
        let mut required_missing_count = 0usize;
        let mut required_missing_bytes = 0u64;
        let mut optional_missing_count = 0usize;
        let mut optional_missing_bytes = 0u64;

        for a in all_assets {
            // Skip pure directory markers (asset_type 64 or 0-byte no-chunk folder entries)
            if a.asset_type == 64 || (a.asset_size == 0 && a.chunks.is_empty()) {
                continue;
            }
            total_manifest_files += 1;
            total_manifest_bytes += a.asset_size;

            let rel_os = a.asset_name.replace('/', r"\");
            let full_path = game_dir_clone.join(&rel_os);

            let (status, actual_size) = if !full_path.is_file() {
                (Some("missing"), 0u64)
            } else {
                let sz = fs::metadata(&full_path).map(|m| m.len()).unwrap_or(0);
                if sz != a.asset_size {
                    (Some("corrupted"), sz)
                } else if deep_md5 && !a.asset_md5.is_empty() {
                    match file_md5_hex(&full_path) {
                        Ok(actual_md5) if actual_md5.eq_ignore_ascii_case(&a.asset_md5) => {
                            (None, sz)
                        }
                        _ => (Some("corrupted"), sz),
                    }
                } else {
                    (None, sz)
                }
            };

            if let Some(st) = status {
                let (group_label, priority, priority_reason) = classify_missing_entry(
                    &a.asset_name,
                    &a.category_field,
                    &active_voice_field,
                    &in_game_blacklist,
                );
                missing_total_bytes += a.asset_size;
                if priority == "required" {
                    required_missing_count += 1;
                    required_missing_bytes += a.asset_size;
                } else {
                    optional_missing_count += 1;
                    optional_missing_bytes += a.asset_size;
                }
                missing_files.push(MissingFileEntry {
                    group_label,
                    priority: priority.to_string(),
                    priority_reason: priority_reason.to_string(),
                    asset_name: a.asset_name,
                    full_path: full_path.to_string_lossy().to_string(),
                    category_field: a.category_field,
                    status: st.to_string(),
                    expected_size: a.asset_size,
                    actual_size,
                    expected_md5: a.asset_md5,
                    chunk_count: a.chunks.len(),
                    chunk_url_prefix: a.chunk_url_prefix,
                    chunk_url_suffix: a.chunk_url_suffix,
                    chunk_compressed: a.chunk_compressed,
                });
            } else {
                healthy_files += 1;
            }
        }

        // Sort: required first, then descending by size
        missing_files.sort_by(|a, b| {
            let pa = if a.priority == "required" { 0 } else { 1 };
            let pb = if b.priority == "required" { 0 } else { 1 };
            pa.cmp(&pb).then_with(|| b.expected_size.cmp(&a.expected_size))
        });
        (
            total_manifest_files,
            total_manifest_bytes,
            healthy_files,
            missing_files,
            missing_total_bytes,
            required_missing_count,
            required_missing_bytes,
            optional_missing_count,
            optional_missing_bytes,
        )
    })
    .await
    .map_err(|e| format!("校验线程执行异常：{}", e))?;

    let version_matched = inst.version.trim() == build_data.tag.trim();

    Ok(OnlineVerifyReport {
        game_name: inst.game_name,
        game_path: inst.path,
        server: effective_server,
        server_label: effective_server.display_name().to_string(),
        local_version: inst.version,
        online_version: build_data.tag,
        version_matched,
        manifest_source,
        checked_categories,
        available_categories,
        total_manifest_files: verify_result.0,
        total_manifest_bytes: verify_result.1,
        healthy_files: verify_result.2,
        missing_files: verify_result.3,
        missing_total_bytes: verify_result.4,
        required_missing_count: verify_result.5,
        required_missing_bytes: verify_result.6,
        optional_missing_count: verify_result.7,
        optional_missing_bytes: verify_result.8,
        verify_duration_ms: start.elapsed().as_millis() as u64,
    })
}

async fn download_single_chunk(
    client: &Client,
    url: &str,
    compressed: bool,
    expected_md5: &str,
) -> Result<Vec<u8>, String> {
    let mut last_err = String::new();
    for attempt in 0..3 {
        if cancel_flag().load(Ordering::SeqCst) {
            return Err("用户已取消下载".to_string());
        }
        match client.get(url).send().await {
            Ok(resp) if resp.status().is_success() => match resp.bytes().await {
                Ok(raw) => {
                    let data = if compressed {
                        decompress_zstd(&raw)?
                    } else {
                        raw.to_vec()
                    };
                    if !expected_md5.is_empty() {
                        let actual = md5_hex(&data);
                        if !actual.eq_ignore_ascii_case(expected_md5) {
                            last_err = format!(
                                "分块 MD5 校验失败（期望 {}，实际 {}）",
                                expected_md5, actual
                            );
                            continue;
                        }
                    }
                    return Ok(data);
                }
                Err(e) => last_err = format!("读取分块数据失败：{}", e),
            },
            Ok(resp) => last_err = format!("CDN 返回 HTTP {}", resp.status()),
            Err(e) => last_err = format!("网络请求失败：{}", e),
        }
        tokio::time::sleep(std::time::Duration::from_millis(400 * (attempt + 1) as u64)).await;
    }
    Err(last_err)
}

pub async fn repair_download_files(
    app: Option<&AppHandle>,
    req: RepairDownloadRequest,
) -> Result<RepairDownloadResult, String> {
    cancel_flag().store(false, Ordering::SeqCst);
    let start = Instant::now();

    let game_dir = PathBuf::from(&req.game_path);
    let inst = inspect_installation(&game_dir).ok_or("无效的游戏目录")?;

    if is_game_kind_running(inst.game_kind) {
        return Err(format!(
            "检测到《{}》正在运行！请先关闭游戏后再执行补全下载。",
            inst.game_name
        ));
    }

    let effective_server = req.server.unwrap_or(inst.detected_server);
    let ckey = cache_key(&inst.path, effective_server);
    let client = build_http_client()?;

    // Retrieve asset records from cache (or re-fetch if missing)
    let mut records: Vec<AssetRecord> = {
        let guard = asset_cache().lock().unwrap();
        if let Some(cached) = guard.get(&ckey) {
            req.asset_names
                .iter()
                .filter_map(|name| cached.assets_by_name.get(name).cloned())
                .collect()
        } else {
            Vec::new()
        }
    };

    if records.len() < req.asset_names.len() {
        if let Some(h) = app {
            let _ = h.emit(
                "repair-progress",
                RepairProgressEvent {
                    current_file: format!("正在同步 {} 最新 Sophon 清单…", effective_server.display_name()),
                    completed_files: 0,
                    total_files: req.asset_names.len(),
                    downloaded_bytes: 0,
                    total_bytes: 0,
                    speed_bytes_per_sec: 0,
                    stage: "fetching_manifest".to_string(),
                },
            );
        }
        let _ = verify_online_manifest(&req.game_path, req.categories.clone(), false, Some(effective_server)).await?;
        let guard = asset_cache().lock().unwrap();
        if let Some(cached) = guard.get(&ckey) {
            records = req
                .asset_names
                .iter()
                .filter_map(|name| cached.assets_by_name.get(name).cloned())
                .collect();
        }
    }

    if records.is_empty() {
        return Err("未在官方清单中找到可补全的文件记录，请先执行一次「在线清单校验」。".to_string());
    }

    let total_files = records.len();
    let total_bytes: u64 = records.iter().map(|r| r.asset_size).sum();
    let downloaded_bytes_atomic = Arc::new(AtomicU64::new(0));
    let mut repaired_files = 0usize;
    let mut failures: Vec<RepairFailure> = Vec::new();
    let mut touched_audio_categories: HashSet<String> = HashSet::new();

    let chunk_semaphore = Arc::new(Semaphore::new(6));

    for (file_idx, record) in records.into_iter().enumerate() {
        if cancel_flag().load(Ordering::SeqCst) {
            break;
        }

        let rel_os = record.asset_name.replace('/', r"\");
        let target_path = game_dir.join(&rel_os);
        let tmp_path = game_dir.join(format!("{}.hvtmp", rel_os));

        if let Some(parent) = target_path.parent() {
            if let Err(e) = fs::create_dir_all(parent) {
                failures.push(RepairFailure {
                    asset_name: record.asset_name,
                    reason: format!("创建目录失败：{}", e),
                });
                continue;
            }
        }

        // Pre-allocate staging file
        let staging_file = match OpenOptions::new()
            .create(true)
            .write(true)
            .truncate(true)
            .open(&tmp_path)
        {
            Ok(f) => {
                if let Err(e) = f.set_len(record.asset_size) {
                    let _ = fs::remove_file(&tmp_path);
                    failures.push(RepairFailure {
                        asset_name: record.asset_name,
                        reason: format!("预分配磁盘空间失败（请检查磁盘剩余空间）：{}", e),
                    });
                    continue;
                }
                Arc::new(Mutex::new(f))
            }
            Err(e) => {
                failures.push(RepairFailure {
                    asset_name: record.asset_name,
                    reason: format!("创建临时文件失败：{}", e),
                });
                continue;
            }
        };

        // Download all chunks for this file concurrently (up to 6 streams)
        let mut join_set = tokio::task::JoinSet::new();
        let mut file_err: Option<String> = None;

        for chunk in record.chunks {
            let sem = chunk_semaphore.clone();
            let cli = client.clone();
            let url = format!(
                "{}/{}{}",
                record.chunk_url_prefix.trim_end_matches('/'),
                chunk.chunk_name,
                record.chunk_url_suffix
            );
            let compressed = record.chunk_compressed;
            let file_handle = staging_file.clone();
            let dl_counter = downloaded_bytes_atomic.clone();

            join_set.spawn(async move {
                let _permit = sem.acquire_owned().await.map_err(|e| e.to_string())?;
                if cancel_flag().load(Ordering::SeqCst) {
                    return Err("用户已取消下载".to_string());
                }
                let data = download_single_chunk(
                    &cli,
                    &url,
                    compressed,
                    &chunk.chunk_decompressed_md5,
                )
                .await?;
                let written_len = data.len() as u64;
                // Write at exact offset
                {
                    let mut guard = file_handle.lock().map_err(|_| "文件锁异常".to_string())?;
                    guard
                        .seek(SeekFrom::Start(chunk.offset))
                        .map_err(|e| format!("文件定位失败：{}", e))?;
                    guard
                        .write_all(&data)
                        .map_err(|e| format!("写入分块失败：{}", e))?;
                }
                dl_counter.fetch_add(written_len, Ordering::Relaxed);
                Ok::<(), String>(())
            });
        }

        // Wait for chunks while emitting smooth progress updates
        let mut last_emit = Instant::now();
        while let Some(res) = join_set.join_next().await {
            match res {
                Ok(Ok(())) => {}
                Ok(Err(e)) => {
                    if file_err.is_none() {
                        file_err = Some(e);
                    }
                    join_set.abort_all();
                }
                Err(e) => {
                    if file_err.is_none() {
                        file_err = Some(format!("下载任务异常：{}", e));
                    }
                    join_set.abort_all();
                }
            }
            if let Some(h) = app {
                if last_emit.elapsed().as_millis() >= 140 {
                    let dl = downloaded_bytes_atomic.load(Ordering::Relaxed);
                    let elapsed = start.elapsed().as_secs_f64().max(0.05);
                    let _ = h.emit(
                        "repair-progress",
                        RepairProgressEvent {
                            current_file: record.asset_name.clone(),
                            completed_files: file_idx,
                            total_files,
                            downloaded_bytes: dl,
                            total_bytes,
                            speed_bytes_per_sec: (dl as f64 / elapsed) as u64,
                            stage: "downloading".to_string(),
                        },
                    );
                    last_emit = Instant::now();
                }
            }
        }

        drop(staging_file);

        if let Some(reason) = file_err {
            let _ = fs::remove_file(&tmp_path);
            if cancel_flag().load(Ordering::SeqCst) {
                break;
            }
            failures.push(RepairFailure {
                asset_name: record.asset_name,
                reason,
            });
            continue;
        }

        // Atomically replace target file
        if target_path.exists() {
            let _ = fs::remove_file(&target_path);
        }
        if let Err(e) = fs::rename(&tmp_path, &target_path) {
            let _ = fs::remove_file(&tmp_path);
            failures.push(RepairFailure {
                asset_name: record.asset_name,
                reason: format!("落盘重命名失败：{}", e),
            });
            continue;
        }

        repaired_files += 1;
        if matches!(
            record.category_field.as_str(),
            "zh-cn" | "ja-jp" | "en-us" | "ko-kr"
        ) {
            touched_audio_categories.insert(record.category_field.clone());
        }

        if let Some(h) = app {
            let dl = downloaded_bytes_atomic.load(Ordering::Relaxed);
            let elapsed = start.elapsed().as_secs_f64().max(0.05);
            let _ = h.emit(
                "repair-progress",
                RepairProgressEvent {
                    current_file: record.asset_name,
                    completed_files: repaired_files,
                    total_files,
                    downloaded_bytes: dl,
                    total_bytes,
                    speed_bytes_per_sec: (dl as f64 / elapsed) as u64,
                    stage: "downloading".to_string(),
                },
            );
        }
    }

    // Reconstruct missing Audio_*_pkg_version manifest if a voice pack was restored
    if !touched_audio_categories.is_empty() && !cancel_flag().load(Ordering::SeqCst) {
        let guard = asset_cache().lock().unwrap();
        if let Some(cached) = guard.get(&ckey) {
            for cat in &touched_audio_categories {
                if let Some(mf_name) = sophon_field_to_pkg_manifest_name(cat) {
                    let mf_path = game_dir.join(mf_name);
                    if !mf_path.is_file() {
                        if let Some(names) = cached.assets_by_category.get(cat) {
                            let mut lines = Vec::new();
                            for n in names {
                                if let Some(a) = cached.assets_by_name.get(n) {
                                    if a.asset_size > 0 {
                                        lines.push(format!(
                                            "{{\"remoteName\":\"{}\",\"md5\":\"{}\",\"fileSize\":{}}}",
                                            a.asset_name, a.asset_md5, a.asset_size
                                        ));
                                    }
                                }
                            }
                            if !lines.is_empty() {
                                let _ = fs::write(&mf_path, lines.join("\n"));
                            }
                        }
                    }
                }
            }
        }
    }

    let cancelled = cancel_flag().load(Ordering::SeqCst);
    let final_dl = downloaded_bytes_atomic.load(Ordering::Relaxed);
    if let Some(h) = app {
        let _ = h.emit(
            "repair-progress",
            RepairProgressEvent {
                current_file: if cancelled {
                    "已取消下载".to_string()
                } else {
                    "补全下载完成".to_string()
                },
                completed_files: repaired_files,
                total_files,
                downloaded_bytes: final_dl,
                total_bytes,
                speed_bytes_per_sec: 0,
                stage: if cancelled { "cancelled" } else { "done" }.to_string(),
            },
        );
    }

    Ok(RepairDownloadResult {
        repaired_files,
        downloaded_bytes: final_dl,
        cancelled,
        failures,
        duration_ms: start.elapsed().as_millis() as u64,
    })
}
