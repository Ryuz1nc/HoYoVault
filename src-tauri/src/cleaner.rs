use std::fs;
use std::path::{Path, PathBuf};
use std::time::Instant;

use chrono::Local;
use tauri::{AppHandle, Emitter, Manager};

use crate::analyzer::measure_path;
use crate::detector::{inspect_installation, is_game_kind_running};
use crate::models::{
    CleanupFailure, CleanupHistoryEntry, CleanupProgressEvent, CleanupRequest, CleanupResult,
};

fn normalize_path_lower(p: &Path) -> String {
    let resolved = fs::canonicalize(p).unwrap_or_else(|_| p.to_path_buf());
    resolved
        .to_string_lossy()
        .trim_start_matches(r"\\?\")
        .replace('/', r"\")
        .trim_end_matches('\\')
        .to_lowercase()
}

fn active_voice_aliases(canonical: &str) -> Vec<&'static str> {
    match canonical.to_lowercase().as_str() {
        "chinese" => vec!["chinese", "chinese(prc)", "cn", "zh"],
        "japanese" => vec!["japanese", "jp", "ja"],
        "english" => vec!["english", "english(us)", "en"],
        "korean" => vec!["korean", "kr", "ko"],
        _ => vec![],
    }
}

pub fn validate_target_path(
    target: &Path,
    game_root: &Path,
    local_low_root: Option<&Path>,
    active_voice_lang: Option<&str>,
) -> Result<(), String> {
    if !target.exists() {
        return Err("路径不存在（可能已被清理）".to_string());
    }

    let norm_target = normalize_path_lower(target);
    let norm_game = normalize_path_lower(game_root);
    let norm_ll = local_low_root.map(normalize_path_lower);

    let in_game = norm_target.starts_with(&format!(r"{}\", norm_game));
    let in_ll = norm_ll
        .as_ref()
        .map(|ll| norm_target.starts_with(&format!(r"{}\", ll)))
        .unwrap_or(false);

    if !in_game && !in_ll {
        return Err("安全拦截：目标路径不在当前游戏目录或 AppData 目录内".to_string());
    }

    // Never allow deleting game roots or primary asset parent directories
    let blocked_suffixes = [
        r"\yuanshen_data",
        r"\genshinimpact_data",
        r"\starrail_data",
        r"\zenlesszonezero_data",
        r"\streamingassets",
        r"\streamingassets\audioassets",
        r"\streamingassets\audio",
        r"\streamingassets\videoassets",
        r"\streamingassets\video",
        r"\streamingassets\assetbundles",
        r"\streamingassets\asb",
        r"\streamingassets\blocks",
        r"\persistent",
        r"\persistent\audioassets",
        r"\persistent\audio",
        r"\persistent\videoassets",
        r"\persistent\video",
    ];
    if norm_target == norm_game || blocked_suffixes.iter().any(|s| norm_target.ends_with(s)) {
        return Err("安全拦截：禁止删除核心根目录".to_string());
    }

    // Protected core executables, DLLs, drivers, and bundle trees across Genshin / HSR / ZZZ
    let protected_segments = [
        r"\yuanshen.exe",
        r"\genshinimpact.exe",
        r"\starrail.exe",
        r"\zenlesszonezero.exe",
        r"\gameassembly.dll",
        r"\unityplayer.dll",
        r"\mhypbase.dll",
        r"\hoyokprotect.sys",
        r"\rtlbase.dll",
        r"\config.ini",
        r"\pkg_version",
        r"\managed",
        r"\il2cpp_data",
        r"\plugins",
        r"\native",
        r"\resources",
        r"\globalgamemanagers",
        r"\resources.assets",
        r"\sharedassets",
        r"\data.unity3d",
        r"\streamingassets\asb",
        r"\streamingassets\blocks",
        r"\streamingassets\rawres",
        r"\streamingassets\lua",
        r"\streamingassets\designdata",
        r"\persistent\assetbundles",
        r"\persistent\asb",
        r"\persistent\blocks",
        r"\persistent\designdata",
        r"\persistent\lua",
        r"\persistent\rawres",
        r"\video\hd\launch",
        r"\video\hd\loginbangumi",
        r"\video\hd\ui",
        r"\video\launch",
        r"\video\loginbangumi",
        r"\video\ui",
    ];
    for seg in protected_segments {
        if norm_target.ends_with(seg) || norm_target.contains(&format!(r"{}\", seg)) {
            return Err("安全拦截：该文件属于游戏核心保护区，禁止删除".to_string());
        }
    }

    // Protect active voice pack across StreamingAssets, Persistent, and manifest
    if let Some(active) = active_voice_lang {
        for alias in active_voice_aliases(active) {
            let patterns = [
                format!(r"\audioassets\{}", alias),
                format!(r"\audiopackage\windows\{}", alias),
                format!(r"\audio\windows\full\{}", alias),
                format!(r"\audio_{}_pkg_version", alias),
            ];
            for pat in &patterns {
                if norm_target.ends_with(pat) || norm_target.contains(&format!(r"{}\", pat)) {
                    return Err(format!(
                        "安全拦截：{} 是当前游戏正在使用的语音包，已阻止删除以防止游戏静音或报错",
                        active
                    ));
                }
            }
        }
    }

    Ok(())
}

pub fn execute_cleanup(
    app: Option<&AppHandle>,
    req: CleanupRequest,
) -> Result<CleanupResult, String> {
    let start = Instant::now();
    let game_root = PathBuf::from(&req.game_path);
    let inst = inspect_installation(&game_root)
        .ok_or_else(|| "无效的游戏安装目录".to_string())?;

    if is_game_kind_running(inst.game_kind) {
        return Err(format!(
            "检测到《{}》正在运行！请先完全关闭游戏后再执行清理操作，以免文件被占用或损坏。",
            inst.game_name
        ));
    }

    let local_low_root = req
        .local_low_path
        .as_ref()
        .map(PathBuf::from)
        .or_else(|| inst.local_low_path.as_ref().map(PathBuf::from));

    let total_paths: usize = req.targets.iter().map(|t| t.paths.len()).sum();
    let mut completed_paths = 0usize;
    let mut deleted_paths = 0usize;
    let mut freed_bytes = 0u64;
    let mut failures: Vec<CleanupFailure> = Vec::new();
    let mut item_titles: Vec<String> = Vec::new();

    for target in &req.targets {
        item_titles.push(target.title.clone());
        for raw_path in &target.paths {
            let path = PathBuf::from(raw_path);
            if let Some(handle) = app {
                let _ = handle.emit(
                    "cleanup-progress",
                    CleanupProgressEvent {
                        current_item: target.title.clone(),
                        completed_paths,
                        total_paths,
                        freed_bytes,
                    },
                );
            }

            if let Err(reason) = validate_target_path(
                &path,
                &game_root,
                local_low_root.as_deref(),
                inst.active_voice_lang.as_deref(),
            ) {
                failures.push(CleanupFailure {
                    path: raw_path.clone(),
                    reason,
                });
                completed_paths += 1;
                continue;
            }

            let (size_before, _) = measure_path(&path);
            let op_res = if req.use_recycle_bin {
                trash::delete(&path).map_err(|e| format!("移入回收站失败：{}", e))
            } else if path.is_dir() {
                fs::remove_dir_all(&path).map_err(|e| format!("彻底删除目录失败：{}", e))
            } else {
                fs::remove_file(&path).map_err(|e| format!("彻底删除文件失败：{}", e))
            };

            match op_res {
                Ok(()) => {
                    freed_bytes += size_before;
                    deleted_paths += 1;
                }
                Err(reason) => {
                    failures.push(CleanupFailure {
                        path: raw_path.clone(),
                        reason,
                    });
                }
            }
            completed_paths += 1;
        }
    }

    if let Some(handle) = app {
        let _ = handle.emit(
            "cleanup-progress",
            CleanupProgressEvent {
                current_item: "清理完成".to_string(),
                completed_paths: total_paths,
                total_paths,
                freed_bytes,
            },
        );

        if deleted_paths > 0 {
            let entry = CleanupHistoryEntry {
                timestamp: Local::now().format("%Y-%m-%d %H:%M:%S").to_string(),
                game_name: inst.game_name.clone(),
                game_path: req.game_path.clone(),
                item_titles,
                freed_bytes,
                deleted_paths,
                use_recycle_bin: req.use_recycle_bin,
            };
            let _ = append_history(handle, entry);
        }
    }

    Ok(CleanupResult {
        freed_bytes,
        deleted_paths,
        use_recycle_bin: req.use_recycle_bin,
        failures,
        duration_ms: start.elapsed().as_millis() as u64,
    })
}

fn history_file_path(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_local_data_dir()
        .ok()
        .map(|d| d.join("cleanup_history.json"))
}

pub fn load_history(app: &AppHandle) -> Vec<CleanupHistoryEntry> {
    let Some(path) = history_file_path(app) else {
        return Vec::new();
    };
    let Ok(content) = fs::read_to_string(&path) else {
        return Vec::new();
    };
    serde_json::from_str(&content).unwrap_or_default()
}

fn append_history(app: &AppHandle, entry: CleanupHistoryEntry) -> Result<(), String> {
    let Some(path) = history_file_path(app) else {
        return Ok(());
    };
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let mut history = load_history(app);
    history.insert(0, entry);
    history.truncate(80);
    let json = serde_json::to_string_pretty(&history).map_err(|e| e.to_string())?;
    fs::write(&path, json).map_err(|e| e.to_string())?;
    Ok(())
}
