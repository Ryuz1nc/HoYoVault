export type GameKind = "genshin" | "star_rail" | "zzz";

export type ServerChannel = "cn_official" | "cn_bilibili" | "global";

export type SafetyTier = "safe" | "optional" | "advanced" | "caution";

export interface GameInstallation {
  gameKind: GameKind;
  gameName: string;
  englishName: string;
  boyLabel: string;
  girlLabel: string;
  path: string;
  dataDirName: string;
  exeName: string;
  region: string;
  detectedServer: ServerChannel;
  version: string;
  activeVoiceLang: string | null;
  localLowPath: string | null;
  diskTotalBytes: number;
  diskAvailableBytes: number;
  isGameRunning: boolean;
}

export interface StorageSlice {
  id: string;
  label: string;
  sizeBytes: number;
  fileCount: number;
  color: string;
  protected: boolean;
  description: string;
}

export interface VoicePackInfo {
  langCode: string;
  displayName: string;
  dirPaths: string[];
  manifestPath: string | null;
  sizeBytes: number;
  fileCount: number;
  isActive: boolean;
}

export interface VideoItem {
  id: string;
  fileName: string;
  fullPath: string;
  sizeBytes: number;
  gender: "boy" | "girl" | "shared";
  regionTag: string;
  questType: string;
  inPkgVersion: boolean;
}

export interface CleanupItem {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  safetyTier: SafetyTier;
  impactNote: string;
  updateNote: string;
  sizeBytes: number;
  fileCount: number;
  paths: string[];
  defaultSelected: boolean;
  tags: string[];
}

export interface AnalysisReport {
  installation: GameInstallation;
  totalSizeBytes: number;
  totalFileCount: number;
  safeReclaimableBytes: number;
  optionalReclaimableBytes: number;
  advancedReclaimableBytes: number;
  scanDurationMs: number;
  storageSlices: StorageSlice[];
  voicePacks: VoicePackInfo[];
  videos: VideoItem[];
  videoBoyBytes: number;
  videoBoyCount: number;
  videoGirlBytes: number;
  videoGirlCount: number;
  videoSharedBytes: number;
  videoSharedCount: number;
  cleanupItems: CleanupItem[];
}

export interface DirEntryNode {
  name: string;
  fullPath: string;
  relativePath: string;
  isDir: boolean;
  sizeBytes: number;
  fileCount: number;
  protection: "protected" | "safe" | "optional" | "user";
  note: string;
}

export interface CleanupTarget {
  id: string;
  title: string;
  paths: string[];
}

export interface CleanupRequest {
  gamePath: string;
  localLowPath: string | null;
  targets: CleanupTarget[];
  useRecycleBin: boolean;
}

export interface CleanupProgressEvent {
  currentItem: string;
  completedPaths: number;
  totalPaths: number;
  freedBytes: number;
}

export interface CleanupFailure {
  path: string;
  reason: string;
}

export interface CleanupResult {
  freedBytes: number;
  deletedPaths: number;
  useRecycleBin: boolean;
  failures: CleanupFailure[];
  durationMs: number;
}

export interface CleanupHistoryEntry {
  timestamp: string;
  gameName: string;
  gamePath: string;
  itemTitles: string[];
  freedBytes: number;
  deletedPaths: number;
  useRecycleBin: boolean;
}

export interface SophonCategorySummary {
  matchingField: string;
  displayName: string;
  fileCount: number;
  totalSizeBytes: number;
  isAudio: boolean;
}

export interface MissingFileEntry {
  assetName: string;
  fullPath: string;
  categoryField: string;
  groupLabel: string;
  priority: "required" | "optional";
  priorityReason: string;
  status: "missing" | "corrupted";
  expectedSize: number;
  actualSize: number;
  expectedMd5: string;
  chunkCount: number;
  chunkUrlPrefix: string;
  chunkUrlSuffix: string;
  chunkCompressed: boolean;
}

export interface OnlineVerifyReport {
  gameName: string;
  gamePath: string;
  server: ServerChannel;
  serverLabel: string;
  localVersion: string;
  onlineVersion: string;
  versionMatched: boolean;
  manifestSource: string;
  checkedCategories: string[];
  availableCategories: SophonCategorySummary[];
  totalManifestFiles: number;
  totalManifestBytes: number;
  healthyFiles: number;
  missingFiles: MissingFileEntry[];
  missingTotalBytes: number;
  requiredMissingCount: number;
  requiredMissingBytes: number;
  optionalMissingCount: number;
  optionalMissingBytes: number;
  verifyDurationMs: number;
}

export interface RepairDownloadRequest {
  gamePath: string;
  assetNames: string[];
  categories: string[];
  server?: ServerChannel;
}

export interface RepairProgressEvent {
  currentFile: string;
  completedFiles: number;
  totalFiles: number;
  downloadedBytes: number;
  totalBytes: number;
  speedBytesPerSec: number;
  stage: "fetching_manifest" | "downloading" | "done" | "cancelled";
}

export interface RepairFailure {
  assetName: string;
  reason: string;
}

export interface RepairDownloadResult {
  repairedFiles: number;
  downloadedBytes: number;
  cancelled: boolean;
  failures: RepairFailure[];
  durationMs: number;
}

export interface GameVisualAssets {
  iconUrl: string;
  backgroundUrl: string;
  logoUrl: string;
}

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseName: string;
  releaseNotes: string;
  publishedAt: string;
  htmlUrl: string;
  downloadUrl: string | null;
  assetName: string | null;
  assetSize: number;
  repo: string;
}

export type Locale = "zh" | "ja" | "ko" | "en";

export type NavTab =
  | "overview"
  | "cleaner"
  | "voices"
  | "videos"
  | "repair"
  | "explorer"
  | "history";
