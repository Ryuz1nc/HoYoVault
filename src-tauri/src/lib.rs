pub mod analyzer;
pub mod cleaner;
pub mod detector;
pub mod models;
pub mod sophon;
pub mod updater;

use models::{
    AnalysisReport, CleanupHistoryEntry, CleanupRequest, CleanupResult, DirEntryNode,
    GameInstallation, GameKind, OnlineVerifyReport, RepairDownloadRequest, RepairDownloadResult,
    ServerChannel,
};

#[tauri::command]
async fn detect_games() -> Result<Vec<GameInstallation>, String> {
    tauri::async_runtime::spawn_blocking(detector::detect_installations)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn analyze_game(game_path: String) -> Result<AnalysisReport, String> {
    tauri::async_runtime::spawn_blocking(move || analyzer::analyze_installation(&game_path))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn explore_dir(
    game_path: String,
    target_path: String,
) -> Result<Vec<DirEntryNode>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        analyzer::explore_directory(&game_path, &target_path)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn execute_cleanup_cmd(
    app: tauri::AppHandle,
    request: CleanupRequest,
) -> Result<CleanupResult, String> {
    tauri::async_runtime::spawn_blocking(move || cleaner::execute_cleanup(Some(&app), request))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
async fn check_game_running(game_kind: GameKind) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || detector::is_game_kind_running(game_kind))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn get_cleanup_history(app: tauri::AppHandle) -> Vec<CleanupHistoryEntry> {
    cleaner::load_history(&app)
}

#[tauri::command]
async fn verify_online_manifest_cmd(
    game_path: String,
    categories: Vec<String>,
    deep_md5: bool,
    server: Option<ServerChannel>,
) -> Result<OnlineVerifyReport, String> {
    sophon::verify_online_manifest(&game_path, categories, deep_md5, server).await
}

#[tauri::command]
async fn repair_download_cmd(
    app: tauri::AppHandle,
    request: RepairDownloadRequest,
) -> Result<RepairDownloadResult, String> {
    sophon::repair_download_files(Some(&app), request).await
}

#[tauri::command]
fn cancel_repair_download() {
    sophon::request_cancel_download();
}

#[tauri::command]
async fn check_app_update_cmd(repo: Option<String>) -> Result<updater::UpdateCheckResult, String> {
    updater::check_github_update(repo).await
}

#[tauri::command]
async fn download_app_update_cmd(
    download_url: String,
    version: String,
) -> Result<String, String> {
    updater::download_update_asset(download_url, version).await
}

#[tauri::command]
async fn fetch_game_visuals_cmd(
) -> Result<std::collections::HashMap<String, sophon::GameVisualAssets>, String> {
    sophon::fetch_hoyoplay_visuals().await
}

#[tauri::command]
async fn set_active_voice_lang_cmd(
    game_path: String,
    lang_code: String,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        detector::set_active_voice_lang(&game_path, &lang_code)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn open_in_explorer(path: String, is_dir: bool) -> Result<(), String> {
    use std::path::Path;
    use std::process::Command;

    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err("路径为空".to_string());
    }

    let p = Path::new(trimmed);
    let target = if p.exists() {
        p.to_path_buf()
    } else if let Some(parent) = p.parent().filter(|pp| pp.exists()) {
        parent.to_path_buf()
    } else {
        return Err(format!("路径不存在：{}", trimmed));
    };

    let clean = std::fs::canonicalize(&target)
        .unwrap_or(target)
        .to_string_lossy()
        .trim_start_matches(r"\\?\")
        .replace('/', r"\");

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        if is_dir && Path::new(&clean).is_dir() {
            Command::new("explorer.exe")
                .arg(&clean)
                .spawn()
                .map_err(|e| format!("打开资源管理器失败：{}", e))?;
        } else {
            Command::new("explorer.exe")
                .raw_arg(format!("/select,\"{}\"", clean))
                .spawn()
                .map_err(|e| format!("定位文件失败：{}", e))?;
        }
    }

    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            detect_games,
            analyze_game,
            explore_dir,
            execute_cleanup_cmd,
            check_game_running,
            get_cleanup_history,
            verify_online_manifest_cmd,
            repair_download_cmd,
            cancel_repair_download,
            check_app_update_cmd,
            download_app_update_cmd,
            fetch_game_visuals_cmd,
            open_in_explorer,
            set_active_voice_lang_cmd
        ])
        .run(tauri::generate_context!())
        .expect("error while running HoYoVault application");
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    #[test]
    fn test_guardrails_all_three_games() {
        let gi = Path::new(r"E:\miHoYo\GICN\Genshin Impact Game");
        if gi.exists() {
            assert!(cleaner::validate_target_path(&gi.join("YuanShen.exe"), gi, None, Some("Chinese")).is_err());
            assert!(cleaner::validate_target_path(&gi.join(r"YuanShen_Data\StreamingAssets\AudioAssets\Chinese"), gi, None, Some("Chinese")).is_err());
        }
        let sr = Path::new(r"E:\miHoYo\SRCN\Star Rail Game");
        if sr.exists() {
            assert!(cleaner::validate_target_path(&sr.join("StarRail.exe"), sr, None, Some("Chinese")).is_err());
            assert!(cleaner::validate_target_path(&sr.join(r"StarRail_Data\StreamingAssets\Asb"), sr, None, Some("Chinese")).is_err());
        }
        let zzz = Path::new(r"E:\miHoYo\ZZZCN\ZenlessZoneZero Game");
        if zzz.exists() {
            assert!(cleaner::validate_target_path(&zzz.join("ZenlessZoneZero.exe"), zzz, None, Some("Chinese")).is_err());
            assert!(cleaner::validate_target_path(&zzz.join(r"ZenlessZoneZero_Data\StreamingAssets\Blocks"), zzz, None, Some("Chinese")).is_err());
            let launch_vid = zzz.join(r"ZenlessZoneZero_Data\StreamingAssets\Video\HD\Launch\LogoPerform_CHS.usm");
            if launch_vid.exists() {
                assert!(cleaner::validate_target_path(&launch_vid, zzz, None, Some("Chinese")).is_err());
            }
            let login_vid = zzz.join(r"ZenlessZoneZero_Data\StreamingAssets\Video\HD\LoginBangumi\TV_TurnOff.usm");
            if login_vid.exists() {
                assert!(cleaner::validate_target_path(&login_vid, zzz, None, Some("Chinese")).is_err());
            }
            let ui_vid = zzz.join(r"ZenlessZoneZero_Data\StreamingAssets\Video\HD\UI\ReverseSwitch_SettingVideo1.usm");
            if ui_vid.exists() {
                assert!(cleaner::validate_target_path(&ui_vid, zzz, None, Some("Chinese")).is_err());
            }
            let rep = analyzer::analyze_installation(zzz.to_str().unwrap())
                .expect("ZZZ analyze should succeed");
            for v in &rep.videos {
                let p = v.full_path.to_lowercase();
                assert!(
                    !p.contains(r"\video\hd\launch\")
                        && !p.contains(r"\video\hd\loginbangumi\")
                        && !p.contains(r"\video\hd\ui\"),
                    "Protected startup video should never appear in deletable video list: {}",
                    v.full_path
                );
            }
        }
    }

    #[test]
    fn test_genshin_persistent_voice_detection() {
        let gi = Path::new(r"E:\miHoYo\GICN\Genshin Impact Game");
        if gi.join(r"YuanShen_Data\Persistent\AudioAssets\Japanese").is_dir() {
            let report = analyzer::analyze_installation(gi.to_str().unwrap())
                .expect("analyze_installation should succeed");
            let langs: Vec<&str> = report
                .voice_packs
                .iter()
                .map(|v| v.lang_code.as_str())
                .collect();
            println!(
                "Detected GI voices: {:?}, active={:?}",
                langs, report.installation.active_voice_lang
            );
            assert!(
                langs.contains(&"Japanese"),
                "Expected Japanese voice pack in Persistent\\AudioAssets to be detected, got: {:?}",
                langs
            );
            assert!(
                langs.contains(&"Chinese"),
                "Expected Chinese voice pack in StreamingAssets\\AudioAssets to be detected, got: {:?}",
                langs
            );
            // Guardrail: never allow deleting Persistent\AudioAssets root itself
            assert!(cleaner::validate_target_path(
                &gi.join(r"YuanShen_Data\Persistent\AudioAssets"),
                gi,
                None,
                report.installation.active_voice_lang.as_deref()
            )
            .is_err());
            // Guardrail: never allow switching to an uninstalled voice pack
            assert!(detector::set_active_voice_lang(gi.to_str().unwrap(), "Korean").is_err());
        }
    }

    #[test]
    fn test_updater_fallback_when_api_rate_limited() {
        let rt = tokio::runtime::Runtime::new().unwrap();
        let res = rt
            .block_on(updater::check_github_update(None))
            .expect("check_github_update should succeed even if api.github.com is 403");
        println!(
            "Updater result: current={} latest={} has_update={} asset={:?} size={}",
            res.current_version, res.latest_version, res.has_update, res.asset_name, res.asset_size
        );
        assert_eq!(res.current_version, "1.1.0");
        assert!(!res.latest_version.is_empty());
        assert!(res.download_url.is_some());
        assert!(res.asset_size > 1_000_000);
    }

    #[test]
    fn test_sophon_online_manifest_verify_readonly() {
        let rt = tokio::runtime::Runtime::new().unwrap();
        let gi = r"E:\miHoYo\GICN\Genshin Impact Game";
        if Path::new(gi).exists() {
            for srv in [
                ServerChannel::CnOfficial,
                ServerChannel::CnBilibili,
                ServerChannel::Global,
            ] {
                let rep = rt
                    .block_on(sophon::verify_online_manifest(
                        gi,
                        vec!["zh-cn".to_string()],
                        false,
                        Some(srv),
                    ))
                    .unwrap_or_else(|e| panic!("Sophon verify failed for {:?}: {}", srv, e));
                println!(
                    "Server test [{} / {}] online=v{} | {} ms | files={} | req={} opt={}",
                    rep.game_name,
                    rep.server_label,
                    rep.online_version,
                    rep.verify_duration_ms,
                    rep.total_manifest_files,
                    rep.required_missing_count,
                    rep.optional_missing_count
                );
                assert!(rep.total_manifest_files > 10);
            }
        }
    }
}
