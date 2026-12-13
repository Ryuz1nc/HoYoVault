use std::fs;
use std::path::PathBuf;

use reqwest::Client;
use serde::{Deserialize, Serialize};

pub const DEFAULT_GITHUB_REPO: &str = "Ryuz1nc/HoYoVault";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
    pub current_version: String,
    pub latest_version: String,
    pub has_update: bool,
    pub release_name: String,
    pub release_notes: String,
    pub published_at: String,
    pub html_url: String,
    pub download_url: Option<String>,
    pub asset_name: Option<String>,
    pub asset_size: u64,
    pub repo: String,
}

#[derive(Deserialize)]
struct GhRelease {
    tag_name: String,
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    body: Option<String>,
    #[serde(default)]
    published_at: Option<String>,
    html_url: String,
    #[serde(default)]
    assets: Vec<GhAsset>,
}

#[derive(Deserialize)]
struct GhAsset {
    name: String,
    browser_download_url: String,
    size: u64,
}

fn parse_semver(v: &str) -> Vec<u32> {
    v.trim()
        .trim_start_matches(['v', 'V'])
        .split(['.', '-', '+'])
        .take(3)
        .map(|s| s.parse::<u32>().unwrap_or(0))
        .collect()
}

pub fn is_newer_version(current: &str, latest: &str) -> bool {
    let mut c = parse_semver(current);
    let mut l = parse_semver(latest);
    while c.len() < 3 {
        c.push(0);
    }
    while l.len() < 3 {
        l.push(0);
    }
    l > c
}

#[derive(Deserialize)]
struct GhWebLatest {
    tag_name: String,
}

async fn check_github_web_fallback(
    client: &Client,
    repo: &str,
    current_version: &str,
) -> Result<UpdateCheckResult, String> {
    let web_url = format!("https://github.com/{}/releases/latest", repo);
    let resp = client
        .get(&web_url)
        .header("Accept", "application/json")
        .send()
        .await
        .map_err(|e| format!("Failed to reach GitHub: {}", e))?;

    if resp.status().as_u16() == 404 {
        return Ok(UpdateCheckResult {
            current_version: current_version.to_string(),
            latest_version: current_version.to_string(),
            has_update: false,
            release_name: "No published release yet".to_string(),
            release_notes: String::new(),
            published_at: String::new(),
            html_url: format!("https://github.com/{}/releases", repo),
            download_url: None,
            asset_name: None,
            asset_size: 0,
            repo: repo.to_string(),
        });
    }

    if !resp.status().is_success() {
        return Err(format!("GitHub returned HTTP {}", resp.status()));
    }

    let web_rel: GhWebLatest = resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse GitHub release metadata: {}", e))?;

    let tag = web_rel.tag_name.trim().to_string();
    let latest_clean = tag.trim_start_matches(['v', 'V']).to_string();
    let has_update = is_newer_version(current_version, &latest_clean);
    let html_url = format!("https://github.com/{}/releases/tag/{}", repo, tag);

    // Probe direct EXE download URL without consuming GitHub REST API quota
    let candidate_dl = format!(
        "https://github.com/{}/releases/download/{}/HoYoVault.exe",
        repo, tag
    );
    let (download_url, asset_name, asset_size) = match client.head(&candidate_dl).send().await {
        Ok(head_resp) if head_resp.status().is_success() => {
            let size = head_resp
                .headers()
                .get(reqwest::header::CONTENT_LENGTH)
                .and_then(|v| v.to_str().ok())
                .and_then(|s| s.parse::<u64>().ok())
                .unwrap_or(0);
            (Some(candidate_dl), Some("HoYoVault.exe".to_string()), size)
        }
        _ => (None, None, 0),
    };

    Ok(UpdateCheckResult {
        current_version: current_version.to_string(),
        latest_version: latest_clean,
        has_update,
        release_name: format!("HoYoVault {}", tag),
        release_notes: String::new(),
        published_at: String::new(),
        html_url,
        download_url,
        asset_name,
        asset_size,
        repo: repo.to_string(),
    })
}

pub async fn check_github_update(repo_override: Option<String>) -> Result<UpdateCheckResult, String> {
    let repo = repo_override
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(|| DEFAULT_GITHUB_REPO.to_string());
    let current_version = env!("CARGO_PKG_VERSION").to_string();

    let client = Client::builder()
        .user_agent(format!("HoYoVault/{}", current_version))
        .connect_timeout(std::time::Duration::from_secs(12))
        .timeout(std::time::Duration::from_secs(20))
        .build()
        .map_err(|e| format!("HTTP client error: {}", e))?;

    let url = format!("https://api.github.com/repos/{}/releases/latest", repo);
    match client
        .get(&url)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
    {
        Ok(resp) if resp.status().is_success() => {
            if let Ok(rel) = resp.json::<GhRelease>().await {
                let latest_clean = rel
                    .tag_name
                    .trim()
                    .trim_start_matches(['v', 'V'])
                    .to_string();
                let has_update = is_newer_version(&current_version, &latest_clean);

                let exe_asset = rel
                    .assets
                    .iter()
                    .find(|a| a.name.to_lowercase().ends_with(".exe"))
                    .or_else(|| rel.assets.first());

                return Ok(UpdateCheckResult {
                    current_version,
                    latest_version: latest_clean,
                    has_update,
                    release_name: rel.name.unwrap_or_else(|| rel.tag_name.clone()),
                    release_notes: rel.body.unwrap_or_default(),
                    published_at: rel.published_at.unwrap_or_default(),
                    html_url: rel.html_url,
                    download_url: exe_asset.map(|a| a.browser_download_url.clone()),
                    asset_name: exe_asset.map(|a| a.name.clone()),
                    asset_size: exe_asset.map(|a| a.size).unwrap_or(0),
                    repo,
                });
            }
        }
        Ok(resp) if resp.status().as_u16() == 404 => {
            return Ok(UpdateCheckResult {
                current_version: current_version.clone(),
                latest_version: current_version,
                has_update: false,
                release_name: "No published release yet".to_string(),
                release_notes: String::new(),
                published_at: String::new(),
                html_url: format!("https://github.com/{}/releases", repo),
                download_url: None,
                asset_name: None,
                asset_size: 0,
                repo,
            });
        }
        _ => {
            // Fall through to rate-limit-free GitHub web fallback (handles 403/429 rate limit)
        }
    }

    check_github_web_fallback(&client, &repo, &current_version).await
}

pub async fn download_update_asset(
    download_url: String,
    version: String,
) -> Result<String, String> {
    let client = Client::builder()
        .user_agent(format!("HoYoVault/{}", env!("CARGO_PKG_VERSION")))
        .connect_timeout(std::time::Duration::from_secs(15))
        .timeout(std::time::Duration::from_secs(180))
        .build()
        .map_err(|e| format!("HTTP client error: {}", e))?;

    let resp = client
        .get(&download_url)
        .send()
        .await
        .map_err(|e| format!("Download failed: {}", e))?;
    if !resp.status().is_success() {
        return Err(format!("Download returned HTTP {}", resp.status()));
    }
    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("Read stream failed: {}", e))?;

    let target_dir = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.to_path_buf()))
        .unwrap_or_else(|| PathBuf::from("."));
    let out_path = target_dir.join(format!("HoYoVault-v{}.exe", version));
    fs::write(&out_path, &bytes).map_err(|e| format!("Write file failed: {}", e))?;
    Ok(out_path.to_string_lossy().to_string())
}
