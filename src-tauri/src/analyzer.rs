use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Instant;

use rayon::prelude::*;
use walkdir::WalkDir;

use crate::detector::{inspect_installation, normalize_voice_code};
use crate::models::{
    AnalysisReport, CleanupItem, DirEntryNode, GameKind, SafetyTier, StorageSlice, VideoItem,
    VoicePackInfo,
};

pub fn measure_path(path: &Path) -> (u64, usize) {
    if !path.exists() {
        return (0, 0);
    }
    if path.is_file() {
        let len = fs::metadata(path).map(|m| m.len()).unwrap_or(0);
        return (len, 1);
    }

    let entries: Vec<PathBuf> = match fs::read_dir(path) {
        Ok(rd) => rd.flatten().map(|e| e.path()).collect(),
        Err(_) => return (0, 0),
    };

    entries
        .into_par_iter()
        .map(|entry| {
            if entry.is_file() {
                (fs::metadata(&entry).map(|m| m.len()).unwrap_or(0), 1usize)
            } else {
                let mut bytes = 0u64;
                let mut count = 0usize;
                for item in WalkDir::new(&entry).into_iter().flatten() {
                    if item.file_type().is_file() {
                        bytes += item.metadata().map(|m| m.len()).unwrap_or(0);
                        count += 1;
                    }
                }
                (bytes, count)
            }
        })
        .reduce(|| (0, 0), |a, b| (a.0 + b.0, a.1 + b.1))
}

fn load_manifest_set(manifest_path: &Path) -> HashSet<String> {
    let mut set = HashSet::new();
    let Ok(content) = fs::read_to_string(manifest_path) else {
        return set;
    };
    for line in content.lines() {
        if let Ok(val) = serde_json::from_str::<serde_json::Value>(line) {
            if let Some(rn) = val.get("remoteName").and_then(|v| v.as_str()) {
                set.insert(rn.replace('/', r"\").to_lowercase());
            }
        }
    }
    set
}

fn voice_display_name(canonical: &str) -> String {
    match canonical {
        "Chinese" => "中文配音 (Chinese)".to_string(),
        "Japanese" => "日语配音 (Japanese)".to_string(),
        "English" => "英语配音 (English)".to_string(),
        "Korean" => "韩语配音 (Korean)".to_string(),
        other => format!("语音包 ({})", other),
    }
}

fn is_voice_folder_name(name: &str) -> bool {
    let lower = name.to_lowercase();
    matches!(
        lower.as_str(),
        "chinese"
            | "chinese(prc)"
            | "cn"
            | "zh"
            | "japanese"
            | "jp"
            | "ja"
            | "english"
            | "english(us)"
            | "en"
            | "korean"
            | "kr"
            | "ko"
    )
}

fn find_voice_manifest(game_dir: &Path, canonical: &str, raw_dir_name: &str) -> Option<PathBuf> {
    let candidates = [
        format!("Audio_{}_pkg_version", canonical),
        format!("Audio_{}_pkg_version", raw_dir_name),
        format!("Audio_{}(US)_pkg_version", canonical),
        format!("Audio_{}(PRC)_pkg_version", canonical),
    ];
    for c in candidates {
        let p = game_dir.join(c);
        if p.is_file() {
            return Some(p);
        }
    }
    None
}

fn parse_semver_key(name: &str) -> Vec<u32> {
    name.split('.')
        .map(|part| part.parse::<u32>().unwrap_or(0))
        .collect()
}

fn classify_genshin_video(name: &str) -> (String, String) {
    let u = name.to_uppercase();
    let region = if u.contains("MONSTADT") || u.contains("MONDSTADT") || u.contains("MENGDE") || u.contains("AMBOR") || u.contains("VENTI") || u.contains("DVALIN") {
        "蒙德"
    } else if u.contains("LIYUE") || u.contains("SHENHE") || u.contains("XIAO") || u.contains("ZHONGLI") || u.contains("YUNJIN") {
        "璃月"
    } else if u.contains("INAZUMA") || u.contains("DAOQI") || u.contains("RAIDEN") || u.contains("AYAKA") || u.contains("KAZUHA") {
        "稻妻"
    } else if u.contains("SUMERU") || u.contains("XUMI") || u.contains("NAHIDA") || u.contains("SCARAMOUCHE") {
        "须弥"
    } else if u.contains("FONTAINE") || u.contains("FENGDAN") || u.contains("FURINA") || u.contains("NEUVILLETTE") || u.contains("ARLECCHINO") {
        "枫丹"
    } else if u.contains("NATLAN") || u.contains("NATA") || u.contains("MAVUIKA") {
        "纳塔"
    } else if u.contains("NODKRAI") || u.contains("_NK_") || u.contains("_ZD_") || u.contains("SNEZHNAYA") {
        "挪德卡莱 / 至冬"
    } else {
        "通用 / 活动 / 其他"
    };

    let quest = if u.contains("_AQ") || u.contains("AQ_") || u.contains("ARCHON") {
        "魔神任务 (AQ)"
    } else if u.contains("_LQ") || u.contains("LQ_") || u.contains("_LD") {
        "传说任务 (LQ)"
    } else if u.contains("_WQ") || u.contains("WQ_") || u.contains("_EQ") || u.contains("EVENT") {
        "世界 / 活动任务"
    } else {
        "过场 / 系统动画"
    };
    (region.to_string(), quest.to_string())
}

fn classify_hsr_video(name: &str, rel_path: &str) -> (String, String) {
    let u = name.to_uppercase();
    let rel_u = rel_path.to_uppercase();
    if rel_u.contains(r"\GUIDE\") {
        return ("玩法引导 (Guide)".to_string(), "教学 / 活动引导".to_string());
    }
    let region = if u.contains("CHAP00") {
        "空间站「黑塔」"
    } else if u.contains("CHAP01") {
        "雅利洛-VI"
    } else if u.contains("CHAP02") {
        "仙舟「罗浮」"
    } else if u.contains("CHAP03") {
        "匹诺康尼"
    } else if u.contains("CHAP04") {
        "翁法罗斯"
    } else if u.contains("CHAP05") {
        "第五章主线"
    } else if u.contains("CHAP") {
        "开拓主线章节"
    } else {
        "通用 / 活动 / 其他"
    };

    let quest = if u.starts_with("CS_") {
        "主线 / 剧情过场 (CS)"
    } else if u.contains("ACTIVITY") || u.contains("EVENT") {
        "活动剧情"
    } else if u.contains("GACHA") {
        "跃迁动画"
    } else {
        "系统 / 其他动画"
    };
    (region.to_string(), quest.to_string())
}

fn classify_zzz_video(rel_path: &str) -> (String, String) {
    let norm = rel_path.replace('/', r"\");
    let lower = norm.to_lowercase();
    if lower.contains(r"\procedure\") {
        ("主线过场 (Procedure)".to_string(), "主线剧情动画".to_string())
    } else if lower.contains(r"\allroundgeneraltutorial\") || lower.contains(r"\strategyguide\") {
        ("新手教学 (Tutorial)".to_string(), "玩法教学动画".to_string())
    } else if lower.contains(r"\weapon\") {
        ("音擎 / 武器展示".to_string(), "角色武器动画".to_string())
    } else if lower.contains(r"\loginbangumi\") {
        ("登录番剧 (Login)".to_string(), "启动 / 登录视频".to_string())
    } else if lower.contains(r"\yorozuya\") {
        ("绳网委托 (Yorozuya)".to_string(), "委托 / 场景视频".to_string())
    } else if lower.contains(r"\battle\") {
        ("战斗演出 (Battle)".to_string(), "战斗 / 机制动画".to_string())
    } else if lower.contains(r"\mainstory\") {
        ("主线界面 (MainStory)".to_string(), "主线章节视频".to_string())
    } else if lower.contains(r"\gacha\") {
        ("调频动画 (Gacha)".to_string(), "抽卡演出视频".to_string())
    } else if lower.contains(r"\activity\") {
        ("活动视频 (Activity)".to_string(), "限时 / 常驻活动".to_string())
    } else if lower.contains(r"\arcade\") {
        ("电玩城 (Arcade)".to_string(), "小游戏视频".to_string())
    } else if lower.contains(r"\transfer\") {
        ("空洞转场 (Transfer)".to_string(), "加载 / 切层动画".to_string())
    } else {
        ("其他视频资源".to_string(), "系统 / 界面动画".to_string())
    }
}

pub fn analyze_installation(game_path_str: &str) -> Result<AnalysisReport, String> {
    let start = Instant::now();
    let game_dir = PathBuf::from(game_path_str);
    let installation = inspect_installation(&game_dir).ok_or_else(|| {
        "所选目录不是有效的米哈游游戏目录（未找到 YuanShen.exe / GenshinImpact.exe / StarRail.exe / ZenlessZoneZero.exe）".to_string()
    })?;

    let kind = installation.game_kind;
    let data_dir = game_dir.join(&installation.data_dir_name);
    let streaming_dir = data_dir.join("StreamingAssets");
    let persistent_dir = data_dir.join("Persistent");
    let web_caches_dir = data_dir.join("webCaches");
    let sdk_caches_dir = data_dir.join("SDKCaches");
    let local_low_dir = installation.local_low_path.as_ref().map(PathBuf::from);

    // Parallel measurement of manifests & total game size
    let (pkg_set, (beyond_set, (total_game_bytes, total_game_files))) = rayon::join(
        || load_manifest_set(&game_dir.join("pkg_version")),
        || {
            rayon::join(
                || load_manifest_set(&game_dir.join("beyond_pkg_version")),
                || measure_path(&game_dir),
            )
        },
    );

    let (local_low_bytes, local_low_files) = local_low_dir
        .as_ref()
        .map(|p| measure_path(p))
        .unwrap_or((0, 0));

    let total_size_bytes = total_game_bytes + local_low_bytes;
    let total_file_count = total_game_files + local_low_files;

    // --- 1. Measure Core Game Assets (Protected) ---
    let (mut core_assets_bytes, mut core_assets_files, core_assets_label, core_assets_desc) = match kind {
        GameKind::Genshin => {
            let (b, c) = measure_path(&streaming_dir.join("AssetBundles"));
            (
                b,
                c,
                "核心场景与角色包 (AssetBundles)".to_string(),
                "地图、角色模型、贴图与动画核心块文件，受保护不可删除".to_string(),
            )
        }
        GameKind::StarRail => {
            let dirs = [
                streaming_dir.join("Asb"),
                streaming_dir.join("RawRes"),
                streaming_dir.join("Lua"),
                streaming_dir.join("DesignData"),
            ];
            let res: Vec<(u64, usize)> = dirs.par_iter().map(|p| measure_path(p)).collect();
            let b = res.iter().map(|x| x.0).sum();
            let c = res.iter().map(|x| x.1).sum();
            (
                b,
                c,
                "核心场景与角色包 (Asb / RawRes)".to_string(),
                "星球场景、角色模型、贴图与脚本核心包，受保护不可删除".to_string(),
            )
        }
        GameKind::Zzz => {
            let (b, c) = measure_path(&streaming_dir.join("Blocks"));
            (
                b,
                c,
                "核心场景与代理人资源块 (Blocks)".to_string(),
                "新艾利都地图、代理人模型与战斗特效核心块，受保护不可删除".to_string(),
            )
        }
    };

    // --- 2. Measure Audio & Voice Packs across StreamingAssets + Persistent ---
    let mut voice_map: HashMap<String, VoicePackInfo> = HashMap::new();
    let mut audio_manifest_sets: HashSet<String> = HashSet::new();
    let mut audio_core_bytes = 0u64;
    let mut audio_core_files = 0usize;
    let mut beyond_ugc_audio: Option<(PathBuf, u64, usize)> = None;
    let mut music_game_audio: Option<(PathBuf, u64, usize)> = None;

    let audio_roots: Vec<(PathBuf, bool)> = match kind {
        GameKind::Genshin => vec![
            (streaming_dir.join("AudioAssets"), false),
            (persistent_dir.join("AudioAssets"), true),
        ],
        GameKind::StarRail => vec![
            (streaming_dir.join(r"Audio\AudioPackage\Windows"), false),
            (persistent_dir.join(r"Audio\AudioPackage\Windows"), true),
        ],
        GameKind::Zzz => vec![
            (streaming_dir.join(r"Audio\Windows\Full"), false),
            (persistent_dir.join(r"Audio\Windows\Full"), true),
        ],
    };

    // Also include ZZZ Min audio folder in core audio
    if kind == GameKind::Zzz {
        let (mb, mc) = measure_path(&streaming_dir.join(r"Audio\Windows\Min"));
        audio_core_bytes += mb;
        audio_core_files += mc;
    }

    for (root, _is_persist) in &audio_roots {
        if let Ok(entries) = fs::read_dir(root) {
            let items: Vec<PathBuf> = entries.flatten().map(|e| e.path()).collect();
            let measured: Vec<(PathBuf, bool, u64, usize)> = items
                .into_par_iter()
                .map(|p| {
                    let is_dir = p.is_dir();
                    let (b, c) = measure_path(&p);
                    (p, is_dir, b, c)
                })
                .collect();

            for (p, is_dir, bytes, count) in measured {
                let name = p.file_name().unwrap_or_default().to_string_lossy().to_string();
                if is_dir && is_voice_folder_name(&name) {
                    if bytes == 0 && count == 0 {
                        continue;
                    }
                    let canonical = normalize_voice_code(&name);
                    let is_active = installation
                        .active_voice_lang
                        .as_deref()
                        .map(|a| a.eq_ignore_ascii_case(&canonical))
                        .unwrap_or(false);
                    let manifest_opt = find_voice_manifest(&game_dir, &canonical, &name);
                    if let Some(ref mf) = manifest_opt {
                        audio_manifest_sets.extend(load_manifest_set(mf));
                    }

                    let entry = voice_map.entry(canonical.clone()).or_insert_with(|| VoicePackInfo {
                        lang_code: canonical.clone(),
                        display_name: voice_display_name(&canonical),
                        dir_paths: Vec::new(),
                        manifest_path: manifest_opt.map(|m| m.to_string_lossy().to_string()),
                        size_bytes: 0,
                        file_count: 0,
                        is_active,
                    });
                    entry.dir_paths.push(p.to_string_lossy().to_string());
                    entry.size_bytes += bytes;
                    entry.file_count += count;
                } else if is_dir && kind == GameKind::Genshin && name == "BeyondUGC" {
                    beyond_ugc_audio = Some((p, bytes, count));
                } else if is_dir && kind == GameKind::Genshin && name == "MusicGame" {
                    music_game_audio = Some((p, bytes, count));
                } else {
                    audio_core_bytes += bytes;
                    audio_core_files += count;
                }
            }
        }
    }

    let mut voice_packs: Vec<VoicePackInfo> = voice_map.into_values().collect();
    voice_packs.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));
    let voice_total_bytes: u64 = voice_packs.iter().map(|v| v.size_bytes).sum();
    let voice_total_files: usize = voice_packs.iter().map(|v| v.file_count).sum();
    let audio_optional_bytes = beyond_ugc_audio.as_ref().map(|x| x.1).unwrap_or(0)
        + music_game_audio.as_ref().map(|x| x.1).unwrap_or(0);
    let audio_optional_files = beyond_ugc_audio.as_ref().map(|x| x.2).unwrap_or(0)
        + music_game_audio.as_ref().map(|x| x.2).unwrap_or(0);

    // --- 3. Analyze VideoAssets / Video (.usm) ---
    let video_roots: Vec<PathBuf> = match kind {
        GameKind::Genshin => vec![
            streaming_dir.join(r"VideoAssets\StandaloneWindows64"),
            persistent_dir.join(r"VideoAssets\StandaloneWindows64"),
        ],
        GameKind::StarRail => vec![
            streaming_dir.join("Video"),
            persistent_dir.join("Video"),
        ],
        GameKind::Zzz => vec![
            streaming_dir.join("Video"),
            persistent_dir.join("Video"),
        ],
    };

    let mut raw_videos: Vec<(PathBuf, String, u64)> = Vec::new();
    for vr in &video_roots {
        if !vr.is_dir() {
            continue;
        }
        for entry in WalkDir::new(vr).into_iter().flatten() {
            if !entry.file_type().is_file() {
                continue;
            }
            let p = entry.path().to_path_buf();
            let fname = entry.file_name().to_string_lossy().to_string();
            if !fname.to_lowercase().ends_with(".usm") {
                continue;
            }
            let size = entry.metadata().map(|m| m.len()).unwrap_or(0);
            raw_videos.push((p, fname, size));
        }
    }

    // For ZZZ exact symmetric gender pairing, pre-build baseName lookup set
    let zzz_base_set: HashSet<String> = if kind == GameKind::Zzz {
        raw_videos
            .iter()
            .filter_map(|(p, _, _)| {
                p.file_stem()
                    .map(|s| s.to_string_lossy().to_lowercase())
            })
            .collect()
    } else {
        HashSet::new()
    };

    let mut videos: Vec<VideoItem> = Vec::with_capacity(raw_videos.len());
    let mut video_boy_bytes = 0u64;
    let mut video_boy_count = 0usize;
    let mut video_boy_paths = Vec::new();
    let mut video_girl_bytes = 0u64;
    let mut video_girl_count = 0usize;
    let mut video_girl_paths = Vec::new();
    let mut video_shared_bytes = 0u64;
    let mut video_shared_count = 0usize;

    // Optional tutorial/guide video buckets for HSR & ZZZ
    let mut guide_video_paths: Vec<String> = Vec::new();
    let mut guide_video_bytes = 0u64;
    let mut guide_video_count = 0usize;

    for (p, file_name, size_bytes) in raw_videos {
        let lower = file_name.to_lowercase();
        let stem_lower = p
            .file_stem()
            .map(|s| s.to_string_lossy().to_lowercase())
            .unwrap_or_default();
        let rel = p
            .strip_prefix(&game_dir)
            .map(|r| r.to_string_lossy().to_string())
            .unwrap_or_else(|_| file_name.clone());
        let rel_lower = rel.to_lowercase();

        // Protect ZZZ startup/login/UI videos (missing Launch/LoginBangumi causes black screen on boot)
        if kind == GameKind::Zzz
            && (rel_lower.contains(r"\video\hd\launch\")
                || rel_lower.contains(r"\video\hd\loginbangumi\")
                || rel_lower.contains(r"\video\hd\ui\")
                || rel_lower.contains(r"\video\launch\")
                || rel_lower.contains(r"\video\loginbangumi\")
                || rel_lower.contains(r"\video\ui\"))
        {
            core_assets_bytes += size_bytes;
            core_assets_files += 1;
            continue;
        }

        let gender = match kind {
            GameKind::Genshin => {
                if lower.ends_with("_boy.usm") {
                    "boy"
                } else if lower.ends_with("_girl.usm") {
                    "girl"
                } else {
                    "shared"
                }
            }
            GameKind::StarRail => {
                if stem_lower.ends_with("_m") {
                    "boy"
                } else if stem_lower.ends_with("_f") {
                    "girl"
                } else {
                    "shared"
                }
            }
            GameKind::Zzz => {
                if let Some(prefix) = stem_lower.strip_suffix('b') {
                    if zzz_base_set.contains(&format!("{}g", prefix)) {
                        "boy"
                    } else if zzz_base_set.contains(&format!("{}f", stem_lower)) {
                        "boy"
                    } else {
                        "shared"
                    }
                } else if let Some(prefix) = stem_lower.strip_suffix('g') {
                    if zzz_base_set.contains(&format!("{}b", prefix)) {
                        "girl"
                    } else if zzz_base_set.contains(&format!("{}f", stem_lower)) {
                        "boy"
                    } else {
                        "shared"
                    }
                } else if let Some(prefix) = stem_lower.strip_suffix('f') {
                    if zzz_base_set.contains(prefix) {
                        "girl"
                    } else {
                        "shared"
                    }
                } else if zzz_base_set.contains(&format!("{}f", stem_lower)) {
                    "boy"
                } else {
                    "shared"
                }
            }
        };

        let full_str = p.to_string_lossy().to_string();
        match gender {
            "boy" => {
                video_boy_bytes += size_bytes;
                video_boy_count += 1;
                video_boy_paths.push(full_str.clone());
            }
            "girl" => {
                video_girl_bytes += size_bytes;
                video_girl_count += 1;
                video_girl_paths.push(full_str.clone());
            }
            _ => {
                video_shared_bytes += size_bytes;
                video_shared_count += 1;
            }
        }

        if kind == GameKind::StarRail && rel_lower.contains(r"\guide\") {
            guide_video_bytes += size_bytes;
            guide_video_count += 1;
            guide_video_paths.push(full_str.clone());
        } else if kind == GameKind::Zzz
            && (rel_lower.contains(r"\allroundgeneraltutorial\")
                || rel_lower.contains(r"\strategyguide\"))
        {
            guide_video_bytes += size_bytes;
            guide_video_count += 1;
            guide_video_paths.push(full_str.clone());
        }

        let (region_tag, quest_type) = match kind {
            GameKind::Genshin => classify_genshin_video(&file_name),
            GameKind::StarRail => classify_hsr_video(&file_name, &rel),
            GameKind::Zzz => classify_zzz_video(&rel),
        };

        videos.push(VideoItem {
            id: format!("video:{}", rel_lower),
            file_name,
            full_path: full_str,
            size_bytes,
            gender: gender.to_string(),
            region_tag,
            quest_type,
            in_pkg_version: pkg_set.contains(&rel_lower),
        });
    }

    videos.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));
    let video_total_bytes = video_boy_bytes + video_girl_bytes + video_shared_bytes;
    let video_total_files = videos.len();

    // --- 4. Measure Persistent Hotfix (excluding audio/video already counted!) & Optional Modules ---
    let (persistent_raw_bytes, persistent_raw_files) = measure_path(&persistent_dir);
    let persist_audio_sub = match kind {
        GameKind::Genshin => measure_path(&persistent_dir.join("AudioAssets")),
        GameKind::StarRail => measure_path(&persistent_dir.join("Audio")),
        GameKind::Zzz => measure_path(&persistent_dir.join("Audio")),
    };
    let persist_video_sub = match kind {
        GameKind::Genshin => measure_path(&persistent_dir.join("VideoAssets")),
        GameKind::StarRail | GameKind::Zzz => measure_path(&persistent_dir.join("Video")),
    };
    let persistent_hotfix_bytes = persistent_raw_bytes
        .saturating_sub(persist_audio_sub.0)
        .saturating_sub(persist_video_sub.0);
    let persistent_hotfix_files = persistent_raw_files
        .saturating_sub(persist_audio_sub.1)
        .saturating_sub(persist_video_sub.1);

    let beyond_assets_dir = game_dir.join("BeyondAssets");
    let (beyond_bytes, beyond_files) = if kind == GameKind::Genshin {
        measure_path(&beyond_assets_dir)
    } else {
        (0, 0)
    };

    let (sdk_bytes, sdk_files) = measure_path(&sdk_caches_dir);

    let screenshot_dir = [
        game_dir.join("ScreenShot"),
        game_dir.join("ScreenShots"),
        data_dir.join("ScreenShots"),
    ]
    .into_iter()
    .find(|p| p.is_dir());
    let (screenshot_bytes, screenshot_files) = screenshot_dir
        .as_ref()
        .map(|p| measure_path(p))
        .unwrap_or((0, 0));

    // --- 5. Analyze webCaches (separate old versions vs latest version) ---
    let mut web_cache_versions: Vec<(String, PathBuf, u64, usize)> = Vec::new();
    if let Ok(entries) = fs::read_dir(&web_caches_dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() {
                let name = entry.file_name().to_string_lossy().to_string();
                let (b, c) = measure_path(&p);
                web_cache_versions.push((name, p, b, c));
            }
        }
    }
    web_cache_versions.sort_by(|a, b| parse_semver_key(&b.0).cmp(&parse_semver_key(&a.0)));
    let latest_web_cache = web_cache_versions.first().cloned();
    let old_web_caches: Vec<_> = web_cache_versions.iter().skip(1).cloned().collect();
    let old_web_bytes: u64 = old_web_caches.iter().map(|x| x.2).sum();
    let old_web_files: usize = old_web_caches.iter().map(|x| x.3).sum();
    let latest_web_bytes = latest_web_cache.as_ref().map(|x| x.2).unwrap_or(0);
    let latest_web_files = latest_web_cache.as_ref().map(|x| x.3).unwrap_or(0);

    // --- 6. Logs, Crashes, APM/LogDir & LocalLow ---
    let mut log_and_crash_paths: Vec<String> = Vec::new();
    let mut log_and_crash_bytes = 0u64;
    let mut log_and_crash_files = 0usize;

    let persist_log_candidates = match kind {
        GameKind::Genshin => vec!["DownloadError.log"],
        GameKind::StarRail => vec!["Apm", "DownloadError.log"],
        GameKind::Zzz => vec!["LogDir", "astrolabe"],
    };
    for sub in persist_log_candidates {
        let candidate = persistent_dir.join(sub);
        if candidate.exists() {
            let (b, c) = measure_path(&candidate);
            if b > 0 || c > 0 {
                log_and_crash_bytes += b;
                log_and_crash_files += c;
                log_and_crash_paths.push(candidate.to_string_lossy().to_string());
            }
        }
    }

    if let Some(ref ll_dir) = local_low_dir {
        for sub in [
            "webres",
            "act-webstatic.mihoyo.com",
            "logs",
            "Crashes",
            "LocalLog.log",
            "output_log.txt",
            "Player.log",
            "Player-prev.log",
        ] {
            let candidate = ll_dir.join(sub);
            if candidate.exists() {
                let (b, c) = measure_path(&candidate);
                if c > 0 || b > 0 {
                    log_and_crash_bytes += b;
                    log_and_crash_files += c;
                    log_and_crash_paths.push(candidate.to_string_lossy().to_string());
                }
            }
        }
    }

    // Root temp/log files & empty leftover dirs
    let mut temp_paths: Vec<String> = Vec::new();
    let mut temp_bytes = 0u64;
    let mut temp_files = 0usize;
    if let Ok(entries) = fs::read_dir(&game_dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            let name = entry.file_name().to_string_lossy().to_string();
            let lower = name.to_lowercase();
            if p.is_file() {
                if lower.ends_with(".tmp")
                    || lower.ends_with(".dmp")
                    || lower.ends_with(".log")
                    || lower.ends_with(".hdiff")
                    || lower.ends_with(".zip")
                    || lower.ends_with(".7z")
                    || lower.ends_with(".001")
                    || lower.ends_with("_tmp")
                {
                    let (b, c) = measure_path(&p);
                    temp_bytes += b;
                    temp_files += c;
                    temp_paths.push(p.to_string_lossy().to_string());
                }
            } else if p.is_dir()
                && matches!(
                    lower.as_str(),
                    "chunk_collapse" | "ldiff" | "d3d12_optiscaler" | "screenshots" | "plugins"
                )
            {
                let (b, c) = measure_path(&p);
                if c == 0 {
                    temp_bytes += b;
                    temp_paths.push(p.to_string_lossy().to_string());
                }
            }
        }
    }

    // Genshin-specific orphan check in StreamingAssets against pkg_version
    let mut orphan_blk_paths: Vec<String> = Vec::new();
    let mut orphan_blk_bytes = 0u64;
    let mut orphan_blk_files = 0usize;
    if kind == GameKind::Genshin && !pkg_set.is_empty() && streaming_dir.is_dir() {
        let mut all_tracked = HashSet::new();
        all_tracked.extend(pkg_set.iter().cloned());
        all_tracked.extend(audio_manifest_sets.iter().cloned());
        all_tracked.extend(beyond_set.iter().cloned());
        for entry in WalkDir::new(&streaming_dir).into_iter().flatten() {
            if !entry.file_type().is_file() {
                continue;
            }
            let p = entry.path();
            let fname = entry.file_name().to_string_lossy().to_lowercase();
            if fname == "ctable.dat" || fname.ends_with("_revision") || fname.ends_with("_streaming") {
                continue;
            }
            if let Ok(rel) = p.strip_prefix(&game_dir) {
                let rel_key = rel.to_string_lossy().to_lowercase();
                if !all_tracked.contains(&rel_key) {
                    let len = entry.metadata().map(|m| m.len()).unwrap_or(0);
                    orphan_blk_bytes += len;
                    orphan_blk_files += 1;
                    orphan_blk_paths.push(p.to_string_lossy().to_string());
                }
            }
        }
    }

    // --- 7. Build Structured Cleanup Items ---
    let mut cleanup_items: Vec<CleanupItem> = Vec::new();

    // 7a. Unused Voice Packs (SAFE)
    let has_multiple_voices = voice_packs.len() > 1;
    for vp in &voice_packs {
        if !vp.is_active && has_multiple_voices && vp.size_bytes > 0 {
            let mut paths = vp.dir_paths.clone();
            if let Some(ref mp) = vp.manifest_path {
                paths.push(mp.clone());
            }
            cleanup_items.push(CleanupItem {
                id: format!("voice_pack:{}", vp.lang_code),
                title: format!("未使用语音包 · {}", vp.display_name),
                subtitle: format!(
                    "当前游戏启用 {} 配音，该语音包未被使用",
                    installation.active_voice_lang.as_deref().unwrap_or("其他语言")
                ),
                category: "voice_pack".to_string(),
                safety_tier: SafetyTier::Safe,
                impact_note: "零游戏影响。同时清理热更目录中的对应语音与 Audio_*_pkg_version 清单，后续可随时重新下载。".to_string(),
                update_note: "版本更新与文件校验均不会重新下载该语音包。".to_string(),
                size_bytes: vp.size_bytes,
                file_count: vp.file_count + usize::from(vp.manifest_path.is_some()),
                paths,
                default_selected: true,
                tags: vec!["零影响".to_string(), "释放最大".to_string(), "同步清理清单".to_string()],
            });
        }
    }

    // 7b. Old webCaches versions (SAFE)
    if !old_web_caches.is_empty() && old_web_bytes > 0 {
        let versions_str = old_web_caches
            .iter()
            .map(|x| x.0.as_str())
            .collect::<Vec<_>>()
            .join(" / ");
        cleanup_items.push(CleanupItem {
            id: "cache:old_web_caches".to_string(),
            title: format!("历史版本网页缓存（{} 个旧版本）", old_web_caches.len()),
            subtitle: format!("保留当前最新版本，清理历史残留：{}", versions_str),
            category: "cache".to_string(),
            safety_tier: SafetyTier::Safe,
            impact_note: "100% 安全，旧版本公告与活动页缓存已失效，并保留最新抽卡/跃迁/调频记录缓存。".to_string(),
            update_note: "完全不影响更新与文件校验。".to_string(),
            size_bytes: old_web_bytes,
            file_count: old_web_files,
            paths: old_web_caches
                .iter()
                .map(|x| x.1.to_string_lossy().to_string())
                .collect(),
            default_selected: true,
            tags: vec!["零影响".to_string(), "历史残留".to_string()],
        });
    }

    // 7c. SDKCaches (SAFE)
    if sdk_bytes > 0 {
        cleanup_items.push(CleanupItem {
            id: "cache:sdk_caches".to_string(),
            title: "米哈游 SDK 运行缓存 (SDKCaches)".to_string(),
            subtitle: "登录器与内嵌 SDK 产生的临时网页与资源缓存".to_string(),
            category: "cache".to_string(),
            safety_tier: SafetyTier::Safe,
            impact_note: "零影响，下次启动游戏时按需自动重建。".to_string(),
            update_note: "完全不影响更新与文件校验。".to_string(),
            size_bytes: sdk_bytes,
            file_count: sdk_files,
            paths: vec![sdk_caches_dir.to_string_lossy().to_string()],
            default_selected: true,
            tags: vec!["零影响".to_string(), "自动重建".to_string()],
        });
    }

    // 7d. Logs / Crashes / LocalLow (SAFE)
    if !log_and_crash_paths.is_empty() && log_and_crash_bytes > 0 {
        cleanup_items.push(CleanupItem {
            id: "logs:game_logs_and_locallow".to_string(),
            title: "运行日志、APM 遥测与 AppData 缓存".to_string(),
            subtitle: "包含游戏日志文件、崩溃转储、网页静态缓存与性能日志".to_string(),
            category: "logs".to_string(),
            safety_tier: SafetyTier::Safe,
            impact_note: "零影响，不会删除任何游戏画质设置或账号配置。".to_string(),
            update_note: "完全不影响更新与文件校验。".to_string(),
            size_bytes: log_and_crash_bytes,
            file_count: log_and_crash_files,
            paths: log_and_crash_paths,
            default_selected: true,
            tags: vec!["零影响".to_string(), "日志/缓存".to_string()],
        });
    }

    // 7e. Root Temp / Log files & Empty Leftover Dirs (SAFE)
    if !temp_paths.is_empty() {
        cleanup_items.push(CleanupItem {
            id: "orphan:temp_and_empty_dirs".to_string(),
            title: "根目录日志、临时残留与空目录".to_string(),
            subtitle: "包含 .log / .tmp / .dmp 残留及空文件夹（如 chunk_collapse / ldiff）".to_string(),
            category: "orphan".to_string(),
            safety_tier: SafetyTier::Safe,
            impact_note: "零影响，仅清理日志文件与空残留目录。".to_string(),
            update_note: "完全不影响更新与文件校验。".to_string(),
            size_bytes: temp_bytes,
            file_count: temp_files.max(temp_paths.len()),
            paths: temp_paths,
            default_selected: true,
            tags: vec!["零影响".to_string(), "残留清理".to_string()],
        });
    }

    // 7f. Opposite-Gender Cutscenes (OPTIONAL)
    let boy_name = kind.boy_protagonist();
    let girl_name = kind.girl_protagonist();
    if video_boy_count > 0 {
        cleanup_items.push(CleanupItem {
            id: "video_gender:boy".to_string(),
            title: format!("{}专属剧情动画（{} 个 .usm）", boy_name, video_boy_count),
            subtitle: format!("如果你选择的是{}，这些{}版本过场动画永远不会被播放", girl_name, boy_name),
            category: "video_gender".to_string(),
            safety_tier: SafetyTier::Optional,
            impact_note: format!("对{}玩家日常游玩零影响！请确认你的主角选择后再勾选，切勿误删当前主角动画。", girl_name),
            update_note: "动画登记在资源清单中：日常游玩无异常，仅手动点击启动器「文件校验」时会将其补回。".to_string(),
            size_bytes: video_boy_bytes,
            file_count: video_boy_count,
            paths: video_boy_paths,
            default_selected: false,
            tags: vec![format!("{}玩家推荐", girl_name), "成对精确匹配".to_string()],
        });
    }
    if video_girl_count > 0 {
        cleanup_items.push(CleanupItem {
            id: "video_gender:girl".to_string(),
            title: format!("{}专属剧情动画（{} 个 .usm）", girl_name, video_girl_count),
            subtitle: format!("如果你选择的是{}，这些{}版本过场动画永远不会被播放", boy_name, girl_name),
            category: "video_gender".to_string(),
            safety_tier: SafetyTier::Optional,
            impact_note: format!("对{}玩家日常游玩零影响！请确认你的主角选择后再勾选，切勿误删当前主角动画。", boy_name),
            update_note: "动画登记在资源清单中：日常游玩无异常，仅手动点击启动器「文件校验」时会将其补回。".to_string(),
            size_bytes: video_girl_bytes,
            file_count: video_girl_count,
            paths: video_girl_paths,
            default_selected: false,
            tags: vec![format!("{}玩家推荐", boy_name), "成对精确匹配".to_string()],
        });
    }

    // 7g. Latest webCache (OPTIONAL)
    if let Some((ver, path, bytes, count)) = latest_web_cache {
        if bytes > 0 {
            let gacha_term = match kind {
                GameKind::Genshin => "祈愿历史",
                GameKind::StarRail => "跃迁记录",
                GameKind::Zzz => "调频记录",
            };
            cleanup_items.push(CleanupItem {
                id: "cache:latest_web_cache".to_string(),
                title: format!("当前版本网页缓存 (webCaches/{})", ver),
                subtitle: format!("游戏内公告、活动页与{}浏览器缓存", gacha_term),
                category: "cache".to_string(),
                safety_tier: SafetyTier::Optional,
                impact_note: format!("不影响游玩，但会清除抽卡导出工具依赖的 data_2 缓存（下次在游戏内打开{}即可重新生成）。", gacha_term),
                update_note: "完全不影响更新与文件校验。".to_string(),
                size_bytes: bytes,
                file_count: count,
                paths: vec![path.to_string_lossy().to_string()],
                default_selected: false,
                tags: vec!["含抽卡链接缓存".to_string(), "可自动重建".to_string()],
            });
        }
    }

    // 7h. Genshin BeyondAssets Editor (OPTIONAL)
    if beyond_bytes > 0 {
        let mut paths = vec![beyond_assets_dir.to_string_lossy().to_string()];
        let beyond_manifest = game_dir.join("beyond_pkg_version");
        if beyond_manifest.is_file() {
            paths.push(beyond_manifest.to_string_lossy().to_string());
        }
        cleanup_items.push(CleanupItem {
            id: "optional_module:beyond_assets".to_string(),
            title: "千星奇域辅助编辑器 (BeyondAssets)".to_string(),
            subtitle: format!("含 BeyondAssistEditor 等 {} 个独立编辑器组件文件", beyond_files),
            category: "optional_module".to_string(),
            safety_tier: SafetyTier::Optional,
            impact_note: "仅用于千星奇域 UGC 关卡创作，不游玩编辑器模式时删除不影响大世界。".to_string(),
            update_note: "独立记录于 beyond_pkg_version，不登记在主 pkg_version 中。".to_string(),
            size_bytes: beyond_bytes,
            file_count: beyond_files,
            paths,
            default_selected: false,
            tags: vec!["独立模块".to_string(), "仅编辑器用".to_string()],
        });
    }

    // 7i. HSR / ZZZ Tutorial & Guide Videos (ADVANCED)
    if guide_video_count > 0 && guide_video_bytes > 0 {
        let (title, sub) = match kind {
            GameKind::StarRail => (
                format!("玩法与活动引导视频（Guide · {} 个 .usm）", guide_video_count),
                "老玩家已熟悉的新手教程与往期活动玩法演示短片".to_string(),
            ),
            _ => (
                format!("新手通用教学视频（Tutorial · {} 个 .usm）", guide_video_count),
                "AllroundGeneralTutorial 与 StrategyGuide 玩法教学短片".to_string(),
            ),
        };
        cleanup_items.push(CleanupItem {
            id: "advanced:guide_videos".to_string(),
            title,
            subtitle: sub,
            category: "optional_module".to_string(),
            safety_tier: SafetyTier::Advanced,
            impact_note: "进阶减负：不影响主线剧情与战斗，但查看对应玩法教学弹窗时视频将无法播放。".to_string(),
            update_note: "登记在官方资源清单中，手动执行文件校验时会补回。".to_string(),
            size_bytes: guide_video_bytes,
            file_count: guide_video_count,
            paths: guide_video_paths,
            default_selected: false,
            tags: vec!["老玩家可选".to_string(), "教学短片".to_string()],
        });
    }

    // 7j. Untracked / Orphan StreamingAssets (OPTIONAL)
    if !orphan_blk_paths.is_empty() && orphan_blk_bytes > 0 {
        cleanup_items.push(CleanupItem {
            id: "orphan:untracked_streaming".to_string(),
            title: format!("未登记在官方清单中的冗余数据块（{} 个文件）", orphan_blk_files),
            subtitle: "比对 pkg_version 与语音包清单后发现的孤立 .blk / 残留文件".to_string(),
            category: "orphan".to_string(),
            safety_tier: SafetyTier::Optional,
            impact_note: "未出现在当前版本官方清单中的旧版本残余块文件，建议使用回收站模式清理。".to_string(),
            update_note: "不在 pkg_version 中，校验不会重下。".to_string(),
            size_bytes: orphan_blk_bytes,
            file_count: orphan_blk_files,
            paths: orphan_blk_paths,
            default_selected: false,
            tags: vec!["清单比对".to_string(), "孤立文件".to_string()],
        });
    }

    // 7k. Genshin Advanced Optional Audio
    if let Some((path, bytes, count)) = beyond_ugc_audio {
        if bytes > 0 {
            cleanup_items.push(CleanupItem {
                id: "advanced:audio_beyond_ugc".to_string(),
                title: "千星奇域扩展音频包 (AudioAssets/BeyondUGC)".to_string(),
                subtitle: format!("{} 个 UGC 模式专用音频包 (.pck)", count),
                category: "optional_module".to_string(),
                safety_tier: SafetyTier::Advanced,
                impact_note: "进阶选项：不玩千星奇域模式时不影响大世界探索。".to_string(),
                update_note: "登记在主 pkg_version 中，文件校验时会补回。".to_string(),
                size_bytes: bytes,
                file_count: count,
                paths: vec![path.to_string_lossy().to_string()],
                default_selected: false,
                tags: vec!["进阶减负".to_string(), "pkg_version 登记".to_string()],
            });
        }
    }
    if let Some((path, bytes, count)) = music_game_audio {
        if bytes > 0 {
            cleanup_items.push(CleanupItem {
                id: "advanced:audio_music_game".to_string(),
                title: "千音雅集音游音频包 (AudioAssets/MusicGame)".to_string(),
                subtitle: format!("{} 个音游模式专用曲库包 (.pck)", count),
                category: "optional_module".to_string(),
                safety_tier: SafetyTier::Advanced,
                impact_note: "进阶选项：不玩「千音雅集」常驻音游玩法时不影响提瓦特主线与大世界。".to_string(),
                update_note: "登记在主 pkg_version 中，文件校验时会补回。".to_string(),
                size_bytes: bytes,
                file_count: count,
                paths: vec![path.to_string_lossy().to_string()],
                default_selected: false,
                tags: vec!["进阶减负".to_string(), "pkg_version 登记".to_string()],
            });
        }
    }

    // 7l. Screenshots (CAUTION)
    if let Some(ref sdir) = screenshot_dir {
        if screenshot_bytes > 0 {
            cleanup_items.push(CleanupItem {
                id: "screenshot:user_screenshots".to_string(),
                title: format!("游戏截图相册（{} 张）", screenshot_files),
                subtitle: "你在游戏中拍摄的个人纪念截图".to_string(),
                category: "screenshot".to_string(),
                safety_tier: SafetyTier::Caution,
                impact_note: "属于你的个人纪念图片！默认绝不勾选，建议先打开文件夹备份后再决定是否清理。".to_string(),
                update_note: "与游戏更新无关。".to_string(),
                size_bytes: screenshot_bytes,
                file_count: screenshot_files,
                paths: vec![sdir.to_string_lossy().to_string()],
                default_selected: false,
                tags: vec!["个人文件".to_string(), "请先备份".to_string()],
            });
        }
    }

    // --- 8. Build Storage Breakdown Slices ---
    let web_and_cache_bytes = old_web_bytes + latest_web_bytes + sdk_bytes + log_and_crash_bytes + temp_bytes;
    let web_and_cache_files = old_web_files + latest_web_files + sdk_files + log_and_crash_files + temp_files;

    let accounted = core_assets_bytes
        + voice_total_bytes
        + audio_core_bytes
        + audio_optional_bytes
        + video_total_bytes
        + persistent_hotfix_bytes
        + beyond_bytes
        + web_and_cache_bytes
        + screenshot_bytes;
    let core_other_bytes = total_size_bytes.saturating_sub(accounted);
    let core_other_files = total_file_count.saturating_sub(
        core_assets_files
            + voice_total_files
            + audio_core_files
            + audio_optional_files
            + video_total_files
            + persistent_hotfix_files
            + beyond_files
            + web_and_cache_files
            + screenshot_files,
    );

    let mut storage_slices = vec![
        StorageSlice {
            id: "core_assets".to_string(),
            label: core_assets_label,
            size_bytes: core_assets_bytes,
            file_count: core_assets_files,
            color: "#4F8EF7".to_string(),
            protected: true,
            description: core_assets_desc,
        },
        StorageSlice {
            id: "video_cutscenes".to_string(),
            label: "过场剧情与演出视频 (Video)".to_string(),
            size_bytes: video_total_bytes,
            file_count: video_total_files,
            color: "#A879FF".to_string(),
            protected: false,
            description: format!("包含{}/{}双份剧情 CG（.usm），可按主角选择减负", boy_name, girl_name),
        },
        StorageSlice {
            id: "audio_voice".to_string(),
            label: "角色配音语音包 (Voice Packs)".to_string(),
            size_bytes: voice_total_bytes,
            file_count: voice_total_files,
            color: "#D3BC8E".to_string(),
            protected: false,
            description: "多语言语音包（含热更语音），未使用的语言包可 100% 安全移除".to_string(),
        },
        StorageSlice {
            id: "audio_core".to_string(),
            label: "核心音乐与音效 (BGM / SFX)".to_string(),
            size_bytes: audio_core_bytes,
            file_count: audio_core_files,
            color: "#38C9A4".to_string(),
            protected: true,
            description: "HOYO-MiX 背景音乐、战斗与环境音效，受保护".to_string(),
        },
        StorageSlice {
            id: "audio_optional".to_string(),
            label: "扩展模式音频 (BeyondUGC / MusicGame)".to_string(),
            size_bytes: audio_optional_bytes,
            file_count: audio_optional_files,
            color: "#F59E56".to_string(),
            protected: false,
            description: "千星奇域与千音雅集专属音频资源，进阶可选".to_string(),
        },
        StorageSlice {
            id: "persistent".to_string(),
            label: "热更新资源包 (Persistent)".to_string(),
            size_bytes: persistent_hotfix_bytes,
            file_count: persistent_hotfix_files,
            color: "#57B8FF".to_string(),
            protected: true,
            description: "在线热更补丁包，删除后登录游戏会自动重新下载".to_string(),
        },
        StorageSlice {
            id: "core_exec".to_string(),
            label: "程序本体与引擎库 (Exe / DLL / 插件)".to_string(),
            size_bytes: core_other_bytes + beyond_bytes,
            file_count: core_other_files + beyond_files,
            color: "#6B7A99".to_string(),
            protected: true,
            description: "游戏主程序、Unity/IL2CPP 运行库、驱动与辅助组件".to_string(),
        },
        StorageSlice {
            id: "caches_and_logs".to_string(),
            label: "网页缓存、日志与截图".to_string(),
            size_bytes: web_and_cache_bytes + screenshot_bytes,
            file_count: web_and_cache_files + screenshot_files,
            color: "#F26D7D".to_string(),
            protected: false,
            description: "webCaches 缓存、SDKCaches、LocalLow 日志与截图".to_string(),
        },
    ];
    storage_slices.retain(|s| s.size_bytes > 0);
    storage_slices.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));

    let safe_reclaimable_bytes: u64 = cleanup_items
        .iter()
        .filter(|i| i.safety_tier == SafetyTier::Safe)
        .map(|i| i.size_bytes)
        .sum();
    let max_one_gender = video_boy_bytes.max(video_girl_bytes);
    let other_optional: u64 = cleanup_items
        .iter()
        .filter(|i| i.safety_tier == SafetyTier::Optional && i.category != "video_gender")
        .map(|i| i.size_bytes)
        .sum();
    let optional_reclaimable_bytes = max_one_gender + other_optional;

    let advanced_reclaimable_bytes: u64 = cleanup_items
        .iter()
        .filter(|i| i.safety_tier == SafetyTier::Advanced)
        .map(|i| i.size_bytes)
        .sum();

    Ok(AnalysisReport {
        installation,
        total_size_bytes,
        total_file_count,
        safe_reclaimable_bytes,
        optional_reclaimable_bytes,
        advanced_reclaimable_bytes,
        scan_duration_ms: start.elapsed().as_millis() as u64,
        storage_slices,
        voice_packs,
        videos,
        video_boy_bytes,
        video_boy_count,
        video_girl_bytes,
        video_girl_count,
        video_shared_bytes,
        video_shared_count,
        cleanup_items,
    })
}

pub fn explore_directory(
    game_path_str: &str,
    target_path_str: &str,
) -> Result<Vec<DirEntryNode>, String> {
    let game_dir = PathBuf::from(game_path_str);
    let target_dir = PathBuf::from(target_path_str);

    if !target_dir.is_dir() {
        return Err(format!("目录不存在：{}", target_path_str));
    }

    let entries: Vec<PathBuf> = fs::read_dir(&target_dir)
        .map_err(|e| format!("无法读取目录：{}", e))?
        .flatten()
        .map(|e| e.path())
        .collect();

    let mut nodes: Vec<DirEntryNode> = entries
        .into_par_iter()
        .map(|p| {
            let is_dir = p.is_dir();
            let (size_bytes, file_count) = measure_path(&p);
            let name = p.file_name().unwrap_or_default().to_string_lossy().to_string();
            let relative_path = p
                .strip_prefix(&game_dir)
                .map(|r| r.to_string_lossy().to_string())
                .unwrap_or_else(|_| name.clone());
            let (protection, note) = classify_entry_protection(&relative_path);
            DirEntryNode {
                name,
                full_path: p.to_string_lossy().to_string(),
                relative_path,
                is_dir,
                size_bytes,
                file_count,
                protection: protection.to_string(),
                note: note.to_string(),
            }
        })
        .collect();

    nodes.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));
    Ok(nodes)
}

fn classify_entry_protection(rel: &str) -> (&'static str, &'static str) {
    let lower = rel.replace('/', r"\").to_lowercase();
    if lower.contains("assetbundles")
        || lower.ends_with(r"\asb")
        || lower.contains(r"\asb\")
        || lower.ends_with(r"\blocks")
        || lower.contains(r"\blocks\")
        || lower.ends_with(r"\rawres")
        || lower.ends_with(r"\lua")
        || lower.ends_with(r"\designdata")
        || lower.ends_with(".exe")
        || lower.ends_with(".dll")
        || lower.ends_with(".sys")
        || lower.contains(r"\managed")
        || lower.contains(r"\il2cpp_data")
        || lower.contains(r"\plugins")
        || lower.contains(r"\native")
        || lower.contains("globalgamemanagers")
        || lower.contains("resources.assets")
        || lower.contains("sharedassets")
    {
        ("protected", "游戏核心运行资源，受保护")
    } else if lower.contains("webcaches")
        || lower.contains("sdkcaches")
        || lower.contains(r"\logdir")
        || lower.contains(r"\apm")
        || lower.ends_with(".log")
        || lower.ends_with(".dmp")
        || lower.ends_with(".tmp")
        || lower.contains("chunk_collapse")
        || lower.contains("ldiff")
    {
        ("safe", "缓存或日志残留，可安全清理")
    } else if lower.contains("videoassets")
        || lower.contains(r"\video")
        || lower.contains("audioassets")
        || lower.contains(r"\audio")
        || lower.contains("beyondassets")
    {
        ("optional", "音视频或扩展模块，按需管理")
    } else if lower.contains("screenshot") {
        ("user", "玩家个人截图文件")
    } else {
        ("protected", "系统或配置文件")
    }
}
