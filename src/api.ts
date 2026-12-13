import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import type {
  AnalysisReport,
  CleanupHistoryEntry,
  CleanupRequest,
  CleanupResult,
  DirEntryNode,
  GameInstallation,
  GameKind,
  GameVisualAssets,
  OnlineVerifyReport,
  RepairDownloadRequest,
  RepairDownloadResult,
  ServerChannel,
  UpdateCheckResult,
} from "./types";

export async function detectGames(): Promise<GameInstallation[]> {
  return invoke<GameInstallation[]>("detect_games");
}

export async function analyzeGame(gamePath: string): Promise<AnalysisReport> {
  return invoke<AnalysisReport>("analyze_game", { gamePath });
}

export async function exploreDir(
  gamePath: string,
  targetPath: string
): Promise<DirEntryNode[]> {
  return invoke<DirEntryNode[]>("explore_dir", { gamePath, targetPath });
}

export async function executeCleanup(
  request: CleanupRequest
): Promise<CleanupResult> {
  return invoke<CleanupResult>("execute_cleanup_cmd", { request });
}

export async function checkGameRunning(gameKind: GameKind): Promise<boolean> {
  return invoke<boolean>("check_game_running", { gameKind });
}

export async function getCleanupHistory(): Promise<CleanupHistoryEntry[]> {
  return invoke<CleanupHistoryEntry[]>("get_cleanup_history");
}

export async function verifyOnlineManifest(
  gamePath: string,
  categories: string[],
  deepMd5: boolean,
  server?: ServerChannel
): Promise<OnlineVerifyReport> {
  return invoke<OnlineVerifyReport>("verify_online_manifest_cmd", {
    gamePath,
    categories,
    deepMd5,
    server: server ?? null,
  });
}

export async function repairDownload(
  request: RepairDownloadRequest
): Promise<RepairDownloadResult> {
  return invoke<RepairDownloadResult>("repair_download_cmd", { request });
}

export async function cancelRepairDownload(): Promise<void> {
  return invoke<void>("cancel_repair_download");
}

export async function checkAppUpdate(repo?: string): Promise<UpdateCheckResult> {
  return invoke<UpdateCheckResult>("check_app_update_cmd", { repo: repo ?? null });
}

export async function downloadAppUpdate(
  downloadUrl: string,
  version: string
): Promise<string> {
  return invoke<string>("download_app_update_cmd", { downloadUrl, version });
}

export async function openExternalUrl(url: string): Promise<void> {
  await openUrl(url);
}

export async function fetchGameVisuals(): Promise<Record<string, GameVisualAssets>> {
  return invoke<Record<string, GameVisualAssets>>("fetch_game_visuals_cmd");
}

export async function pickGameDirectory(): Promise<string | null> {
  const selected = await open({
    directory: true,
    multiple: false,
    title: "选择游戏根目录（支持原神 / 崩坏：星穹铁道 / 绝区零）",
  });
  if (typeof selected === "string") {
    return selected;
  }
  return null;
}

export async function openInExplorer(path: string, isDir = true): Promise<void> {
  return invoke<void>("open_in_explorer", { path, isDir });
}

export async function setActiveVoiceLang(
  gamePath: string,
  langCode: string
): Promise<string> {
  return invoke<string>("set_active_voice_lang_cmd", { gamePath, langCode });
}
