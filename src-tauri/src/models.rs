use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum GameKind {
    Genshin,
    StarRail,
    Zzz,
}

impl GameKind {
    pub fn display_name(self) -> &'static str {
        match self {
            GameKind::Genshin => "原神",
            GameKind::StarRail => "崩坏：星穹铁道",
            GameKind::Zzz => "绝区零",
        }
    }

    pub fn english_name(self) -> &'static str {
        match self {
            GameKind::Genshin => "Genshin Impact",
            GameKind::StarRail => "Honkai: Star Rail",
            GameKind::Zzz => "Zenless Zone Zero",
        }
    }

    pub fn boy_protagonist(self) -> &'static str {
        match self {
            GameKind::Genshin => "男主「空」",
            GameKind::StarRail => "男开拓者「穹」",
            GameKind::Zzz => "哥哥「哲」",
        }
    }

    pub fn girl_protagonist(self) -> &'static str {
        match self {
            GameKind::Genshin => "女主「荧」",
            GameKind::StarRail => "女开拓者「星」",
            GameKind::Zzz => "妹妹「铃」",
        }
    }
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum ServerChannel {
    CnOfficial,
    CnBilibili,
    Global,
}

impl ServerChannel {
    pub fn display_name(self) -> &'static str {
        match self {
            ServerChannel::CnOfficial => "国服 · 官服",
            ServerChannel::CnBilibili => "国服 · B站服",
            ServerChannel::Global => "国际服 (Global)",
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameInstallation {
    pub game_kind: GameKind,
    pub game_name: String,
    pub english_name: String,
    pub boy_label: String,
    pub girl_label: String,
    pub path: String,
    pub data_dir_name: String,
    pub exe_name: String,
    pub region: String,
    pub detected_server: ServerChannel,
    pub version: String,
    pub active_voice_lang: Option<String>,
    pub local_low_path: Option<String>,
    pub disk_total_bytes: u64,
    pub disk_available_bytes: u64,
    pub is_game_running: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageSlice {
    pub id: String,
    pub label: String,
    pub size_bytes: u64,
    pub file_count: usize,
    pub color: String,
    pub protected: bool,
    pub description: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VoicePackInfo {
    pub lang_code: String,
    pub display_name: String,
    pub dir_paths: Vec<String>,
    pub manifest_path: Option<String>,
    pub size_bytes: u64,
    pub file_count: usize,
    pub is_active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VideoItem {
    pub id: String,
    pub file_name: String,
    pub full_path: String,
    pub size_bytes: u64,
    pub gender: String,     // "boy" | "girl" | "shared"
    pub region_tag: String, // region / chapter / folder category
    pub quest_type: String, // quest / video type
    pub in_pkg_version: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum SafetyTier {
    Safe,     // 零影响 · 推荐清理
    Optional, // 不影响日常游玩 · 按需选择
    Advanced, // 进阶减负 · 文件校验将重新下载
    Caution,  // 用户个人文件 · 请先核对
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanupItem {
    pub id: String,
    pub title: String,
    pub subtitle: String,
    pub category: String,
    pub safety_tier: SafetyTier,
    pub impact_note: String,
    pub update_note: String,
    pub size_bytes: u64,
    pub file_count: usize,
    pub paths: Vec<String>,
    pub default_selected: bool,
    pub tags: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalysisReport {
    pub installation: GameInstallation,
    pub total_size_bytes: u64,
    pub total_file_count: usize,
    pub safe_reclaimable_bytes: u64,
    pub optional_reclaimable_bytes: u64,
    pub advanced_reclaimable_bytes: u64,
    pub scan_duration_ms: u64,
    pub storage_slices: Vec<StorageSlice>,
    pub voice_packs: Vec<VoicePackInfo>,
    pub videos: Vec<VideoItem>,
    pub video_boy_bytes: u64,
    pub video_boy_count: usize,
    pub video_girl_bytes: u64,
    pub video_girl_count: usize,
    pub video_shared_bytes: u64,
    pub video_shared_count: usize,
    pub cleanup_items: Vec<CleanupItem>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DirEntryNode {
    pub name: String,
    pub full_path: String,
    pub relative_path: String,
    pub is_dir: bool,
    pub size_bytes: u64,
    pub file_count: usize,
    pub protection: String, // "protected" | "safe" | "optional" | "user"
    pub note: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanupTarget {
    pub id: String,
    pub title: String,
    pub paths: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanupRequest {
    pub game_path: String,
    pub local_low_path: Option<String>,
    pub targets: Vec<CleanupTarget>,
    pub use_recycle_bin: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanupProgressEvent {
    pub current_item: String,
    pub completed_paths: usize,
    pub total_paths: usize,
    pub freed_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanupFailure {
    pub path: String,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanupResult {
    pub freed_bytes: u64,
    pub deleted_paths: usize,
    pub use_recycle_bin: bool,
    pub failures: Vec<CleanupFailure>,
    pub duration_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanupHistoryEntry {
    pub timestamp: String,
    pub game_name: String,
    pub game_path: String,
    pub item_titles: Vec<String>,
    pub freed_bytes: u64,
    pub deleted_paths: usize,
    pub use_recycle_bin: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SophonCategorySummary {
    pub matching_field: String,
    pub display_name: String,
    pub file_count: usize,
    pub total_size_bytes: u64,
    pub is_audio: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MissingFileEntry {
    pub asset_name: String,
    pub full_path: String,
    pub category_field: String,
    pub group_label: String,
    pub priority: String, // "required" | "optional"
    pub priority_reason: String,
    pub status: String, // "missing" | "corrupted"
    pub expected_size: u64,
    pub actual_size: u64,
    pub expected_md5: String,
    pub chunk_count: usize,
    pub chunk_url_prefix: String,
    pub chunk_url_suffix: String,
    pub chunk_compressed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OnlineVerifyReport {
    pub game_name: String,
    pub game_path: String,
    pub server: ServerChannel,
    pub server_label: String,
    pub local_version: String,
    pub online_version: String,
    pub version_matched: bool,
    pub manifest_source: String,
    pub checked_categories: Vec<String>,
    pub available_categories: Vec<SophonCategorySummary>,
    pub total_manifest_files: usize,
    pub total_manifest_bytes: u64,
    pub healthy_files: usize,
    pub missing_files: Vec<MissingFileEntry>,
    pub missing_total_bytes: u64,
    pub required_missing_count: usize,
    pub required_missing_bytes: u64,
    pub optional_missing_count: usize,
    pub optional_missing_bytes: u64,
    pub verify_duration_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RepairDownloadRequest {
    pub game_path: String,
    pub asset_names: Vec<String>,
    pub categories: Vec<String>,
    pub server: Option<ServerChannel>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RepairProgressEvent {
    pub current_file: String,
    pub completed_files: usize,
    pub total_files: usize,
    pub downloaded_bytes: u64,
    pub total_bytes: u64,
    pub speed_bytes_per_sec: u64,
    pub stage: String, // "fetching_manifest" | "downloading" | "done" | "cancelled"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RepairFailure {
    pub asset_name: String,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RepairDownloadResult {
    pub repaired_files: usize,
    pub downloaded_bytes: u64,
    pub cancelled: bool,
    pub failures: Vec<RepairFailure>,
    pub duration_ms: u64,
}
