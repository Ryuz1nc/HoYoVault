use std::collections::HashSet;
use std::fs::{self, OpenOptions};
use std::io::Read;
use std::os::windows::fs::OpenOptionsExt;
use std::path::{Path, PathBuf};

use regex::Regex;
use sysinfo::{Disks, System};
use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_READ, KEY_WRITE, REG_BINARY};
use winreg::{RegKey, RegValue};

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

fn genshin_reg_subkey(data_dir_name: &str) -> &'static str {
    if data_dir_name.eq_ignore_ascii_case("GenshinImpact_Data") {
        r"Software\Cognosphere\Genshin Impact"
    } else {
        r"Software\miHoYo\原神"
    }
}

fn hsr_reg_subkey(server: ServerChannel) -> &'static str {
    if server == ServerChannel::Global {
        r"Software\Cognosphere\Star Rail"
    } else {
        r"Software\miHoYo\崩坏：星穹铁道"
    }
}

fn read_genshin_registry_voice_lang(data_dir_name: &str) -> Option<String> {
    let subkey = genshin_reg_subkey(data_dir_name);
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let key = hkcu.open_subkey(subkey).ok()?;
    let re = Regex::new(r#""deviceVoiceLanguageType"\s*:\s*(\d+)"#).ok()?;
    for (name, val) in key.enum_values().flatten() {
        if name.starts_with("GENERAL_DATA") {
            let text = String::from_utf8_lossy(&val.bytes);
            if let Some(caps) = re.captures(&text) {
                if let Some(m) = caps.get(1) {
                    let lang = match m.as_str() {
                        "0" => "Chinese",
                        "1" => "English",
                        "2" => "Japanese",
                        "3" => "Korean",
                        _ => continue,
                    };
                    return Some(lang.to_string());
                }
            }
        }
    }
    None
}

fn read_hsr_registry_voice_lang(server: ServerChannel) -> Option<String> {
    let subkey = hsr_reg_subkey(server);
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let key = hkcu.open_subkey(subkey).ok()?;
    for (name, val) in key.enum_values().flatten() {
        if name.starts_with("LanguageSettings_LocalAudioLanguage") {
            let text = String::from_utf8_lossy(&val.bytes)
                .trim_end_matches('\0')
                .trim()
                .to_string();
            if !text.is_empty() {
                return Some(normalize_voice_code(&text));
            }
        }
    }
    None
}

fn read_active_voice_lang(
    game_dir: &Path,
    kind: GameKind,
    data_dir_name: &str,
    server: ServerChannel,
) -> Option<String> {
    let persistent = game_dir.join(data_dir_name).join("Persistent");
    match kind {
        GameKind::Genshin => {
            if let Some(reg_lang) = read_genshin_registry_voice_lang(data_dir_name) {
                return Some(reg_lang);
            }
            if let Ok(entries) = fs::read_dir(&persistent) {
                for entry in entries.flatten() {
                    let fname = entry.file_name().to_string_lossy().to_string();
                    if fname.starts_with("audio_lang_") {
                        if let Ok(content) = fs::read_to_string(entry.path()) {
                            if let Some(first_lang) = content
                                .lines()
                                .map(str::trim)
                                .find(|l| !l.is_empty())
                            {
                                return Some(normalize_voice_code(first_lang));
                            }
                        }
                    }
                }
            }
            None
        }
        GameKind::StarRail => {
            if let Some(reg_lang) = read_hsr_registry_voice_lang(server) {
                return Some(reg_lang);
            }
            for fname in ["AudioLaucherRecord.txt", "AudioLauncherRecord.txt"] {
                if let Ok(content) = fs::read_to_string(persistent.join(fname)) {
                    if let Some(first_lang) = content
                        .lines()
                        .map(str::trim)
                        .find(|l| !l.is_empty())
                    {
                        return Some(normalize_voice_code(first_lang));
                    }
                }
            }
            None
        }
        GameKind::Zzz => {
            for fname in ["audio_lang", "audio_lang_launcher"] {
                if let Ok(content) = fs::read_to_string(persistent.join(fname)) {
                    if let Some(first_lang) = content
                        .lines()
                        .map(str::trim)
                        .find(|l| !l.is_empty())
                    {
                        return Some(normalize_voice_code(first_lang));
                    }
                }
            }
            None
        }
    }
}

/// Safely update the game's default/active voice pack outside the game client.
/// Requires the game to be closed and the target voice pack to be installed locally.
pub fn set_active_voice_lang(game_path: &str, lang_code: &str) -> Result<String, String> {
    let game_dir = PathBuf::from(game_path);
    let inst = inspect_installation(&game_dir)
        .ok_or_else(|| "无效的游戏安装目录".to_string())?;

    if is_game_kind_running(inst.game_kind) {
        return Err(format!(
            "检测到《{}》正在运行！请先完全关闭游戏后再切换默认语音包，否则退出游戏时配置会被覆盖。",
            inst.game_name
        ));
    }

    let canonical = normalize_voice_code(lang_code);
    if !matches!(
        canonical.as_str(),
        "Chinese" | "Japanese" | "English" | "Korean"
    ) {
        return Err(format!("不支持的语音包语言：{}", lang_code));
    }

    // Verify target voice pack actually exists locally and is non-empty
    let data_dir = game_dir.join(&inst.data_dir_name);
    let streaming_dir = data_dir.join("StreamingAssets");
    let persistent_dir = data_dir.join("Persistent");
    let roots: Vec<PathBuf> = match inst.game_kind {
        GameKind::Genshin => vec![
            streaming_dir.join("AudioAssets"),
            persistent_dir.join("AudioAssets"),
        ],
        GameKind::StarRail => vec![
            streaming_dir.join(r"Audio\AudioPackage\Windows"),
            persistent_dir.join(r"Audio\AudioPackage\Windows"),
        ],
        GameKind::Zzz => vec![
            streaming_dir.join(r"Audio\Windows\Full"),
            persistent_dir.join(r"Audio\Windows\Full"),
        ],
    };

    let mut installed = false;
    for root in &roots {
        if let Ok(entries) = fs::read_dir(root) {
            for entry in entries.flatten() {
                let p = entry.path();
                if p.is_dir() {
                    let name = entry.file_name().to_string_lossy().to_string();
                    if normalize_voice_code(&name).eq_ignore_ascii_case(&canonical) {
                        if let Ok(mut rd) = fs::read_dir(&p) {
                            if rd.next().is_some() {
                                installed = true;
                                break;
                            }
                        }
                    }
                }
            }
        }
        if installed {
            break;
        }
    }

    if !installed {
        return Err(format!(
            "本地未检测到 {} 语音包文件，请先下载后再设为默认语音。",
            canonical
        ));
    }

    match inst.game_kind {
        GameKind::Genshin => {
            let voice_num = match canonical.as_str() {
                "Chinese" => "0",
                "English" => "1",
                "Japanese" => "2",
                "Korean" => "3",
                _ => unreachable!(),
            };
            let subkey = genshin_reg_subkey(&inst.data_dir_name);
            let hkcu = RegKey::predef(HKEY_CURRENT_USER);
            let key = hkcu
                .open_subkey_with_flags(subkey, KEY_READ | KEY_WRITE)
                .map_err(|e| format!("无法打开《原神》注册表配置（请确认至少启动过一次游戏）：{}", e))?;

            let mut target_val_name: Option<String> = None;
            let mut raw_bytes: Option<Vec<u8>> = None;
            for (name, val) in key.enum_values().flatten() {
                if name.starts_with("GENERAL_DATA") {
                    target_val_name = Some(name);
                    raw_bytes = Some(val.bytes);
                    break;
                }
            }

            let (val_name, bytes) = match (target_val_name, raw_bytes) {
                (Some(n), Some(b)) => (n, b),
                _ => {
                    return Err("未在注册表中找到《原神》的 GENERAL_DATA 配置项，请先启动一次游戏。".to_string());
                }
            };

            let had_nul = bytes.last().copied() == Some(0);
            let slice = if had_nul {
                &bytes[..bytes.len() - 1]
            } else {
                &bytes[..]
            };
            let json_str = std::str::from_utf8(slice)
                .map_err(|_| "《原神》GENERAL_DATA 配置编码异常，已中止修改以防损坏设置。".to_string())?;

            let re = Regex::new(r#"("deviceVoiceLanguageType"\s*:\s*)\d+"#)
                .map_err(|e| e.to_string())?;
            if !re.is_match(json_str) {
                return Err("未在 GENERAL_DATA 中找到 deviceVoiceLanguageType 字段，已中止修改。".to_string());
            }

            let updated = re.replace(json_str, format!("${{1}}{}", voice_num));
            let mut out_bytes = updated.as_bytes().to_vec();
            if had_nul {
                out_bytes.push(0);
            }

            key.set_raw_value(
                &val_name,
                &RegValue {
                    bytes: out_bytes,
                    vtype: REG_BINARY,
                },
            )
            .map_err(|e| format!("写入《原神》注册表失败：{}", e))?;
        }
        GameKind::StarRail => {
            let short_code = match canonical.as_str() {
                "Chinese" => "cn",
                "English" => "en",
                "Japanese" => "jp",
                "Korean" => "kr",
                _ => unreachable!(),
            };
            let subkey = hsr_reg_subkey(inst.detected_server);
            let hkcu = RegKey::predef(HKEY_CURRENT_USER);
            let (key, _) = hkcu
                .create_subkey(subkey)
                .map_err(|e| format!("无法打开《崩坏：星穹铁道》注册表配置：{}", e))?;

            let mut existing_name = "LanguageSettings_LocalAudioLanguage_h882585060".to_string();
            for (name, _) in key.enum_values().flatten() {
                if name.starts_with("LanguageSettings_LocalAudioLanguage") {
                    existing_name = name;
                    break;
                }
            }
            let mut out_bytes = short_code.as_bytes().to_vec();
            out_bytes.push(0);
            key.set_raw_value(
                &existing_name,
                &RegValue {
                    bytes: out_bytes,
                    vtype: REG_BINARY,
                },
            )
            .map_err(|e| format!("写入《崩坏：星穹铁道》注册表失败：{}", e))?;

            // Keep AudioLaucherRecord.txt synced with active language first
            for fname in ["AudioLaucherRecord.txt", "AudioLauncherRecord.txt"] {
                let rec = persistent_dir.join(fname);
                if rec.is_file() {
                    let mut lines: Vec<String> = fs::read_to_string(&rec)
                        .unwrap_or_default()
                        .lines()
                        .map(|l| l.trim().to_string())
                        .filter(|l| !l.is_empty() && !normalize_voice_code(l).eq_ignore_ascii_case(&canonical))
                        .collect();
                    lines.insert(0, canonical.clone());
                    let _ = fs::write(&rec, format!("{}\r\n", lines.join("\r\n")));
                    break;
                }
            }
        }
        GameKind::Zzz => {
            let zzz_short = match canonical.as_str() {
                "Chinese" => "Cn",
                "English" => "En",
                "Japanese" => "Jp",
                "Korean" => "Kr",
                _ => unreachable!(),
            };
            fs::create_dir_all(&persistent_dir)
                .map_err(|e| format!("创建 Persistent 目录失败：{}", e))?;
            fs::write(persistent_dir.join("audio_lang"), format!("{}\r\n", zzz_short))
                .map_err(|e| format!("写入《绝区零》audio_lang 失败：{}", e))?;
            fs::write(
                persistent_dir.join("audio_lang_launcher"),
                format!("{}\r\n", canonical),
            )
            .map_err(|e| format!("写入《绝区零》audio_lang_launcher 失败：{}", e))?;
        }
    }

    Ok(canonical)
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

    let active_voice_lang =
        read_active_voice_lang(game_dir, game_kind, data_dir_name, detected_server);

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
