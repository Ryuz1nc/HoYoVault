use std::collections::HashSet;
use std::fs::{self, OpenOptions};
use std::io::Read;
use std::os::windows::fs::OpenOptionsExt;
use std::path::{Path, PathBuf};

use regex::Regex;
use sysinfo::{Disks, System};
use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};
use winreg::RegKey;

use crate::models::{GameInstallation, GameKind, ServerChannel};

const FILE_SHARE_READ: u32 = 0x00000001;
const FILE_SHARE_WRITE: u32 = 0x00000002;
const FILE_SHARE_DELETE: u32 = 0x00000004;

pub fn is_game_kind_running(kind: GameKind) -> bool {
    let mut sys = System::new();
    sys.refresh_processes(sysinfo::ProcessesToUpdate::All, true);
    sys.processes().values().any(|p| {
        let name = p.name().to_string_lossy().to_lowercase();
        match kind {
            GameKind::Genshin => name == "yuanshen.exe" || name == "genshinimpact.exe",
            GameKind::StarRail => name == "starrail.exe",
            GameKind::Zzz => name == "zenlesszonezero.exe",
        }
    })
}

pub fn get_disk_space_for_path(path: &Path) -> (u64, u64) {
    let disks = Disks::new_with_refreshed_list();
    let canonical = fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
    let path_str = canonical
        .to_string_lossy()
        .trim_start_matches(r"\\?\")
        .to_lowercase();

    let mut best_match_len = 0usize;
    let mut best = (0u64, 0u64);
    for disk in disks.list() {
        let mount = disk.mount_point().to_string_lossy().to_lowercase();
        if path_str.starts_with(&mount) && mount.len() > best_match_len {
            best_match_len = mount.len();
            best = (disk.total_space(), disk.available_space());
        }
    }
    best
}

fn parse_config_ini(game_dir: &Path) -> (String, ServerChannel) {
    let config_path = game_dir.join("config.ini");
    let mut version = "未知版本".to_string();
    let mut server = ServerChannel::CnOfficial;
    if let Ok(content) = fs::read_to_string(&config_path) {
        let lower = content.to_lowercase();
        if lower.contains("_global")
            || lower.contains("cognosphere")
            || lower.contains("hoyoverse")
            || lower.contains("osrel")
        {
            server = ServerChannel::Global;
        } else if lower.contains("channel=14") || lower.contains("bilibili") {
            server = ServerChannel::CnBilibili;
        }
        for line in content.lines() {
            let trimmed = line.trim();
            if let Some(rest) = trimmed.strip_prefix("game_version=") {
                let ver = rest.trim();
                if !ver.is_empty() {
                    version = ver.to_string();
                }
            }
        }
    }
    (version, server)
}

pub fn normalize_voice_code(raw: &str) -> String {
    let lower = raw.trim().to_lowercase();
    if lower.starts_with("cn") || lower.starts_with("zh") || lower.contains("chinese") {
        "Chinese".to_string()
    } else if lower.starts_with("jp") || lower.starts_with("ja") || lower.contains("japanese") {
        "Japanese".to_string()
    } else if lower.starts_with("en") || lower.contains("english") {
        "English".to_string()
    } else if lower.starts_with("kr") || lower.starts_with("ko") || lower.contains("korean") {
        "Korean".to_string()
    } else {
        raw.trim().to_string()
    }
}

fn read_active_voice_lang(game_dir: &Path, kind: GameKind, data_dir_name: &str) -> Option<String> {
    let persistent = game_dir.join(data_dir_name).join("Persistent");
    match kind {
        GameKind::Genshin => {
            if let Ok(entries) = fs::read_dir(&persistent) {
                for entry in entries.flatten() {
                    let fname = entry.file_name().to_string_lossy().to_string();
                    if fname.starts_with("audio_lang_") {
                        if let Ok(content) = fs::read_to_string(entry.path()) {
                            let lang = content.trim();
                            if !lang.is_empty() {
                                return Some(normalize_voice_code(lang));
                            }
                        }
                    }
                }
            }
            None
        }
        GameKind::StarRail => {
            for fname in ["AudioLaucherRecord.txt", "AudioLauncherRecord.txt"] {
                if let Ok(content) = fs::read_to_string(persistent.join(fname)) {
                    let lang = content.trim();
                    if !lang.is_empty() {
                        return Some(normalize_voice_code(lang));
                    }
                }
            }
            None
        }
        GameKind::Zzz => {
            for fname in ["audio_lang", "audio_lang_launcher"] {
                if let Ok(content) = fs::read_to_string(persistent.join(fname)) {
                    let lang = content.trim();
                    if !lang.is_empty() {
                        return Some(normalize_voice_code(lang));
                    }
                }
            }
            None
        }
    }
}

pub fn inspect_installation(game_dir: &Path) -> Option<GameInstallation> {
    if !game_dir.is_dir() {
        return None;
    }

    let (version, cfg_server) = parse_config_ini(game_dir);

    let (game_kind, exe_name, data_dir_name, detected_server, local_low_candidates): (
        GameKind,
        &str,
        &str,
        ServerChannel,
        Vec<&str>,
    ) = if game_dir.join("YuanShen.exe").is_file() || game_dir.join("YuanShen_Data").is_dir() {
        let srv = if cfg_server == ServerChannel::CnBilibili
            || game_dir.join(r"YuanShen_Data\Plugins\PCGameSDK.dll").is_file()
        {
            ServerChannel::CnBilibili
        } else {
            ServerChannel::CnOfficial
        };
        (
            GameKind::Genshin,
            "YuanShen.exe",
            "YuanShen_Data",
            srv,
            vec![r"AppData\LocalLow\miHoYo\原神"],
        )
    } else if game_dir.join("GenshinImpact.exe").is_file()
        || game_dir.join("GenshinImpact_Data").is_dir()
    {
        (
            GameKind::Genshin,
            "GenshinImpact.exe",
            "GenshinImpact_Data",
            ServerChannel::Global,
            vec![r"AppData\LocalLow\Cognosphere\Genshin Impact"],
        )
    } else if game_dir.join("StarRail.exe").is_file() || game_dir.join("StarRail_Data").is_dir() {
        let srv = if cfg_server == ServerChannel::Global {
            ServerChannel::Global
        } else if cfg_server == ServerChannel::CnBilibili
            || game_dir.join(r"StarRail_Data\Plugins\PCGameSDK.dll").is_file()
        {
            ServerChannel::CnBilibili
        } else {
            ServerChannel::CnOfficial
        };
        (
            GameKind::StarRail,
            "StarRail.exe",
            "StarRail_Data",
            srv,
            if srv != ServerChannel::Global {
                vec![
                    r"AppData\LocalLow\miHoYo\崩坏：星穹铁道",
                    r"AppData\LocalLow\Cognosphere\Star Rail",
                ]
            } else {
                vec![
                    r"AppData\LocalLow\Cognosphere\Star Rail",
                    r"AppData\LocalLow\miHoYo\崩坏：星穹铁道",
                ]
            },
        )
    } else if game_dir.join("ZenlessZoneZero.exe").is_file()
        || game_dir.join("ZenlessZoneZero_Data").is_dir()
    {
        let srv = if cfg_server == ServerChannel::Global {
            ServerChannel::Global
        } else if cfg_server == ServerChannel::CnBilibili
            || game_dir.join(r"ZenlessZoneZero_Data\Plugins\PCGameSDK.dll").is_file()
        {
            ServerChannel::CnBilibili
        } else {
            ServerChannel::CnOfficial
        };
        (
            GameKind::Zzz,
            "ZenlessZoneZero.exe",
            "ZenlessZoneZero_Data",
            srv,
            if srv != ServerChannel::Global {
                vec![
                    r"AppData\LocalLow\miHoYo\绝区零",
                    r"AppData\LocalLow\HoYoverse\ZenlessZoneZero",
                ]
            } else {
                vec![
                    r"AppData\LocalLow\HoYoverse\ZenlessZoneZero",
                    r"AppData\LocalLow\miHoYo\绝区零",
                ]
            },
        )
    } else {
        return None;
    };

    let region = detected_server.display_name().to_string();

    let active_voice_lang = read_active_voice_lang(game_dir, game_kind, data_dir_name);

    let local_low_path = std::env::var("USERPROFILE").ok().and_then(|home| {
        local_low_candidates
            .iter()
            .map(|sub| PathBuf::from(&home).join(sub))
            .find(|p| p.is_dir())
            .map(|p| p.to_string_lossy().to_string())
    });

    let (disk_total_bytes, disk_available_bytes) = get_disk_space_for_path(game_dir);

    Some(GameInstallation {
        game_kind,
        game_name: game_kind.display_name().to_string(),
        english_name: game_kind.english_name().to_string(),
        boy_label: game_kind.boy_protagonist().to_string(),
        girl_label: game_kind.girl_protagonist().to_string(),
        path: game_dir.to_string_lossy().to_string(),
        data_dir_name: data_dir_name.to_string(),
        exe_name: exe_name.to_string(),
        region,
        detected_server,
        version,
        active_voice_lang,
        local_low_path,
        disk_total_bytes,
        disk_available_bytes,
        is_game_running: is_game_kind_running(game_kind),
    })
}

pub fn detect_installations() -> Vec<GameInstallation> {
    let mut candidate_paths: Vec<PathBuf> = Vec::new();

    // 1. Parse HoYoPlay gamedata.dat (supports locked file via Windows share flags)
    if let Ok(appdata) = std::env::var("APPDATA") {
        let hyp_files = [
            PathBuf::from(&appdata).join(r"miHoYo\HYP\1_1\data\gamedata.dat"),
            PathBuf::from(&appdata).join(r"Cognosphere\HYP\1_1\data\gamedata.dat"),
        ];
        if let Ok(re) = Regex::new(r#"[A-Za-z]:(?:\\\\|[/\\])[^"\x00-\x1f]{3,160}"#) {
            for hyp_file in &hyp_files {
                if let Ok(mut file) = OpenOptions::new()
                    .read(true)
                    .share_mode(FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE)
                    .open(hyp_file)
                {
                    let mut buf = Vec::new();
                    if file.read_to_end(&mut buf).is_ok() {
                        let text = String::from_utf8_lossy(&buf);
                        for m in re.find_iter(&text) {
                            let cleaned = m
                                .as_str()
                                .replace(r"\\", r"\")
                                .replace('/', r"\")
                                .trim_end_matches('\\')
                                .to_string();
                            let lower = cleaned.to_lowercase();
                            if lower.contains("genshin")
                                || lower.contains("yuanshen")
                                || lower.contains("gicn")
                                || lower.contains("star rail")
                                || lower.contains("starrail")
                                || lower.contains("srcn")
                                || lower.contains("zenless")
                                || lower.contains("zzz")
                            {
                                let p = PathBuf::from(&cleaned);
                                candidate_paths.push(p.clone());
                                candidate_paths.push(p.join("Genshin Impact Game"));
                                candidate_paths.push(p.join("Star Rail Game"));
                                candidate_paths.push(p.join("ZenlessZoneZero Game"));
                            }
                        }
                    }
                }
            }
        }
    }

    // 2. Check Windows Registry uninstall entries
    for (root, sub) in [
        (HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
        (HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"),
        (HKEY_CURRENT_USER, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
    ] {
        if let Ok(uninstall) = RegKey::predef(root).open_subkey(sub) {
            for name in uninstall.enum_keys().flatten() {
                if let Ok(key) = uninstall.open_subkey(&name) {
                    let display: String = key.get_value("DisplayName").unwrap_or_default();
                    let lower = display.to_lowercase();
                    if lower.contains("genshin")
                        || display.contains("原神")
                        || lower.contains("star rail")
                        || display.contains("星穹铁道")
                        || lower.contains("zenless")
                        || display.contains("绝区零")
                    {
                        if let Ok(loc) = key.get_value::<String, _>("InstallLocation") {
                            let p = PathBuf::from(&loc);
                            candidate_paths.push(p.clone());
                            candidate_paths.push(p.join("Genshin Impact Game"));
                            candidate_paths.push(p.join("Star Rail Game"));
                            candidate_paths.push(p.join("ZenlessZoneZero Game"));
                            candidate_paths.push(p.join("games").join("Genshin Impact game"));
                            candidate_paths.push(p.join("games").join("Star Rail Games"));
                            candidate_paths.push(p.join("games").join("ZenlessZoneZero Game"));
                        }
                    }
                }
            }
        }
    }

    // 3. Scan common paths across all drives
    let common_rel_paths = [
        // Genshin
        r"Genshin Impact\Genshin Impact Game",
        r"Program Files\Genshin Impact\Genshin Impact Game",
        r"Program Files\HoYoPlay\games\Genshin Impact game",
        r"HoYoPlay\games\Genshin Impact game",
        r"miHoYo\GICN\Genshin Impact Game",
        r"Games\Genshin Impact\Genshin Impact Game",
        // Star Rail
        r"Star Rail\Games",
        r"Star Rail\Star Rail Game",
        r"Program Files\Star Rail\Games",
        r"Program Files\HoYoPlay\games\Star Rail Games",
        r"HoYoPlay\games\Star Rail Games",
        r"miHoYo\SRCN\Star Rail Game",
        r"Games\Star Rail\Star Rail Game",
        // ZZZ
        r"ZenlessZoneZero\ZenlessZoneZero Game",
        r"Program Files\HoYoPlay\games\ZenlessZoneZero Game",
        r"HoYoPlay\games\ZenlessZoneZero Game",
        r"miHoYo\ZZZCN\ZenlessZoneZero Game",
        r"Games\ZenlessZoneZero Game",
    ];
    let disks = Disks::new_with_refreshed_list();
    for disk in disks.list() {
        let root = disk.mount_point();
        for rel in &common_rel_paths {
            candidate_paths.push(root.join(rel));
        }
    }

    // Deduplicate and validate
    let mut seen = HashSet::new();
    let mut installations = Vec::new();
    for path in candidate_paths {
        if !path.is_dir() {
            continue;
        }
        let norm = fs::canonicalize(&path)
            .unwrap_or(path)
            .to_string_lossy()
            .trim_start_matches(r"\\?\")
            .to_string();
        let key = norm.to_lowercase();
        if seen.insert(key) {
            if let Some(inst) = inspect_installation(Path::new(&norm)) {
                installations.push(inst);
            }
        }
    }

    // Consistent order: Genshin -> StarRail -> Zzz
    installations.sort_by_key(|i| match i.game_kind {
        GameKind::Genshin => 0,
        GameKind::StarRail => 1,
        GameKind::Zzz => 2,
    });

    installations
}
