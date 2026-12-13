import React, { createContext, useContext, useEffect, useState } from "react";
import type { GameKind, Locale, SafetyTier, ServerChannel } from "./types";

const LANG_STORAGE_KEY = "hoyovault_lang_v1";

function detectInitialLocale(): Locale {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === "zh" || saved === "ja" || saved === "ko" || saved === "en") {
      return saved;
    }
  } catch {
    // ignore
  }
  const nav = (navigator.language || "zh").toLowerCase();
  if (nav.startsWith("ja")) return "ja";
  if (nav.startsWith("ko")) return "ko";
  if (nav.startsWith("en")) return "en";
  return "zh";
}

export const LOCALE_BUTTONS: Array<{ id: Locale; label: string; native: string }> = [
  { id: "zh", label: "中", native: "简体中文" },
  { id: "ja", label: "日", native: "日本語" },
  { id: "ko", label: "한", native: "한국어" },
  { id: "en", label: "EN", native: "English" },
];

export interface Messages {
  brandName: string;
  brandSub: string;
  detectedGames: string;
  totalLabel: string;
  navOverview: string;
  navCleaner: string;
  navVoices: string;
  navVideos: string;
  navRepair: string;
  navExplorer: string;
  navHistory: string;
  gameRunningLocked: string;
  coreShieldReady: string;
  rescan: string;
  addFolder: string;
  checkUpdate: string;
  updateAvailableShort: string;
  winMinimize: string;
  winMaximize: string;
  winRestore: string;
  winClose: string;
  scanningTitle: string;
  scanningSub: string;
  locateGameTitle: string;
  locateGameFallback: string;
  selectGameFolder: string;

  // Games & Servers
  games: Record<GameKind, { name: string; shortName: string; boy: string; girl: string }>;
  servers: Record<ServerChannel, { label: string; shortLabel: string }>;
  serverChannelTitle: string;
  serverLocalTag: string;
  serverRestoreAuto: string;
  serverOverrideNotice: (game: string, selected: string, detected: string) => string;

  // Overview
  overviewTitle: (game: string) => string;
  versionPrefix: string;
  scanCost: (ms: number) => string;
  openFolder: string;
  activeVoiceTitle: string;
  activeVoiceProtected: (lang: string) => string;
  activeVoiceUnknown: string;
  indexedFiles: (n: string) => string;
  diskUsageTitle: (game: string, pct: string) => string;
  diskFree: string;
  kpiTotalSpace: string;
  kpiTotalSub: (n: string) => string;
  kpiSafeReclaim: string;
  kpiSafeSub: string;
  kpiOptReclaim: string;
  kpiOptSub: string;
  kpiMaxReclaim: string;
  kpiMaxSub: string;
  quickPresetTitle: (game: string) => string;
  quickPresetSub: string;
  presetSafeTitle: string;
  presetSafeDesc: string;
  presetBoyTitle: (boy: string) => string;
  presetBoyDesc: (count: number, girl: string, size: string) => string;
  presetGirlTitle: (girl: string) => string;
  presetGirlDesc: (count: number, boy: string, size: string) => string;
  breakdownTitle: string;
  viewFullExplorer: string;
  badgeProtected: string;
  badgeManageable: string;
  filesUnit: string;

  // Cleaner
  cleanerTitle: string;
  cleanerSub: string;
  selectAllSafe: string;
  clearAllChecks: string;
  filterAll: string;
  tiers: Record<SafetyTier, { label: string; shortLabel: string }>;
  bothGenderWarn: (boy: string, girl: string) => string;
  emptyCleanTitle: string;
  emptyCleanSub: string;
  gameplayImpact: string;
  updateIntegrity: string;
  expandPaths: (n: number) => string;
  collapsePaths: string;
  locateItem: string;
  selectedReclaimLabel: string;
  selectedStats: (items: number, files: string) => string;
  modeRecycleBin: string;
  modePermanent: string;
  closeGameFirst: string;
  previewAndClean: string;

  // Voices
  voicesTitle: (game: string) => string;
  voicesSub: string;
  voicesTotal: string;
  voicesEmpty: string;
  voiceActiveBadge: string;
  voiceIdleBadge: string;
  voiceSafeRemove: (size: string) => string;
  voiceActiveProtected: string;
  voiceOnlyOneProtected: string;
  voiceSetDefault: string;
  voiceSwitching: string;
  voiceSwitchSuccess: (lang: string) => string;
  voiceSwitchHint: string;

  // Videos
  videosTitle: (game: string) => string;
  videosSub: (count: string) => string;
  pickBoyCleanGirl: (boy: string, girl: string, size: string) => string;
  pickGirlCleanBoy: (girl: string, boy: string, size: string) => string;
  videoSearchPlaceholder: string;
  videoAllCats: string;
  toggleAllCurrent: (n: number) => string;
  colSelect: string;
  colVideoName: string;
  colProtagonist: string;
  colCategory: string;
  colType: string;
  colSize: string;
  colLocate: string;
  sharedTag: string;
  cleanSelectedVideos: string;
  clearSelection: string;
  selectedVideosBar: (n: number) => string;

  // Repair / Redownload
  repairTitle: (game: string) => string;
  repairSub: string;
  fetchAndVerify: string;
  verifyingBtn: string;
  verifyScope: string;
  deepMd5Label: string;
  versionSynced: string;
  versionOutdated: string;
  reqCardTitle: string;
  reqCardSub: string;
  reqHealthy: string;
  reqMissingCount: (n: string) => string;
  reqOneClickBtn: string;
  viewDetailsBtn: string;
  optCardTitle: string;
  optCardSub: string;
  optMissingCount: (n: string) => string;
  optSafeHint: string;
  optBrowseBtn: string;
  tabAllMissing: string;
  tabRequired: string;
  tabOptional: string;
  allGroups: string;
  repairSearchPlaceholder: string;
  repairIdleTitle: string;
  repairIdleDesc: string;
  repairAllReqHealthy: string;
  repairNoFilterMatch: string;
  colPriority: string;
  colAssetPath: string;
  colStatus: string;
  colNeedDownload: string;
  badgeRequired: string;
  badgeOptional: string;
  statusMissing: string;
  statusCorrupted: string;
  selectOnlyRequiredBtn: (n: number) => string;
  startRepairBtn: string;
  repairingBtn: string;
  cancelDownloadBtn: string;
  downloadingNow: string;

  // Explorer
  explorerTitle: string;
  explorerSub: string;
  openCurrentInExplorer: string;
  levelTotal: string;
  computingDirs: string;
  colName: string;
  colSafety: string;
  colRatio: string;
  colFileCount: string;
  colOpen: string;

  // History
  historyTitle: string;
  historySub: string;
  historyTotalSaved: string;
  historyEmptyTitle: string;
  historyEmptySub: string;

  // Cleanup Modal
  modalConfirmTitle: string;
  modalRunningTitle: string;
  modalDoneTitle: string;
  modalFailTitle: string;
  modalEstFreed: (paths: number) => string;
  modalChooseMode: string;
  modalRecycleTitle: string;
  modalRecycleDesc: string;
  modalPermTitle: string;
  modalPermDesc: string;
  modalCancel: string;
  modalConfirmRecycle: string;
  modalConfirmPerm: string;
  modalDoneBtn: string;
  modalFreedLabel: string;

  // Update Modal
  updateTitle: string;
  updateChecking: string;
  updateCurrentVer: string;
  updateLatestVer: string;
  updateUpToDate: string;
  updateFoundNew: string;
  updateReleaseNotes: string;
  updateOpenGithub: string;
  updateDirectDownload: string;
  updateDownloading: string;
  updateDownloadedSaved: (path: string) => string;
  updateOpenSaved: string;
  updateRetry: string;
  close: string;
}

const ZH: Messages = {
  brandName: "星枢仓",
  brandSub: "HOYOVAULT · v2.1",
  detectedGames: "已检测游戏",
  totalLabel: "共",
  navOverview: "资源总览",
  navCleaner: "智能清理",
  navVoices: "语音包管理",
  navVideos: "剧情动画库",
  navRepair: "校验与补全",
  navExplorer: "目录透视",
  navHistory: "清理记录",
  gameRunningLocked: "运行中 · 清理锁定",
  coreShieldReady: "核心安全保护已就绪",
  rescan: "重新扫描",
  addFolder: "添加目录",
  checkUpdate: "检查更新",
  updateAvailableShort: "有新版",
  winMinimize: "最小化",
  winMaximize: "最大化",
  winRestore: "向下还原",
  winClose: "关闭",
  scanningTitle: "正在高速扫描本地米哈游资源结构…",
  scanningSub: "Rust 多线程引擎正在解析原神 / 崩坏：星穹铁道 / 绝区零资源清单与缓存",
  locateGameTitle: "定位游戏安装目录",
  locateGameFallback: "请选择《原神》《崩坏：星穹铁道》或《绝区零》的游戏根目录。",
  selectGameFolder: "选择游戏目录",

  games: {
    genshin: { name: "原神", shortName: "原神", boy: "男主「空」", girl: "女主「荧」" },
    star_rail: { name: "崩坏：星穹铁道", shortName: "星穹铁道", boy: "男开拓者「穹」", girl: "女开拓者「星」" },
    zzz: { name: "绝区零", shortName: "绝区零", boy: "哥哥「哲」", girl: "妹妹「铃」" },
  },
  servers: {
    cn_official: { label: "国服 · 官服", shortLabel: "官服" },
    cn_bilibili: { label: "国服 · B站服", shortLabel: "B站服" },
    global: { label: "国际服 (Global)", shortLabel: "国际服" },
  },
  serverChannelTitle: "服务器渠道：",
  serverLocalTag: "本地",
  serverRestoreAuto: "恢复本地识别",
  serverOverrideNotice: (g, sel, det) =>
    `当前为《${g}》单独指定了 ${sel}（本地识别为 ${det}）。在线校验与补全将拉取 ${sel} 官方清单，不影响其他游戏。`,

  overviewTitle: (g) => `《${g}》本地资源结构分析报告`,
  versionPrefix: "版本",
  scanCost: (ms) => `扫描耗时 ${ms} ms`,
  openFolder: "打开目录",
  activeVoiceTitle: "当前游戏内配音",
  activeVoiceProtected: (l) => `${l}（受保护）`,
  activeVoiceUnknown: "未检测到配置",
  indexedFiles: (n) => `共索引 ${n} 个本地文件`,
  diskUsageTitle: (g, pct) => `所在磁盘空间占用（《${g}》占该盘 ${pct}%）`,
  diskFree: "剩余",
  kpiTotalSpace: "游戏总占用空间",
  kpiTotalSub: (n) => `含 AppData 数据 · ${n} 文件`,
  kpiSafeReclaim: "零影响可立即释放",
  kpiSafeSub: "闲置语音包 + 旧缓存 + 日志残留",
  kpiOptReclaim: "按需可额外释放",
  kpiOptSub: "另一性别主角 CG + 可选组件",
  kpiMaxReclaim: "极限减负潜力合计",
  kpiMaxSub: "含教学短片 / 进阶可选资源包",
  quickPresetTitle: (g) => `快速清理方案（按《${g}》账号一键勾选）`,
  quickPresetSub: "点击方案将自动跳转到「智能清理」并勾选对应项目，确认预览后才会执行删除",
  presetSafeTitle: "稳健零影响方案",
  presetSafeDesc: "仅清理闲置语音包、历史旧网页缓存、SDK 缓存与运行日志，100% 不触发文件校验补下。",
  presetBoyTitle: (b) => `${b}玩家瘦身方案`,
  presetBoyDesc: (c, g, s) => `零影响项 + 清理 ${c} 个${g}专属剧情动画（${s}），日常游玩零影响。`,
  presetGirlTitle: (g) => `${g}玩家瘦身方案`,
  presetGirlDesc: (c, b, s) => `零影响项 + 清理 ${c} 个${b}专属剧情动画（${s}），日常游玩零影响。`,
  breakdownTitle: "资源结构占比分布",
  viewFullExplorer: "查看完整目录透视",
  badgeProtected: "核心保护",
  badgeManageable: "可按需管理",
  filesUnit: "文件",

  cleanerTitle: "智能分类清理",
  cleanerSub: "按安全等级精准分级，核心游戏文件已强制锁定保护，绝不误删",
  selectAllSafe: "全选零影响项",
  clearAllChecks: "取消全部勾选",
  filterAll: "全部项目",
  tiers: {
    safe: { label: "零影响 · 推荐清理", shortLabel: "零影响" },
    optional: { label: "不影响游玩 · 按需选择", shortLabel: "按需可选" },
    advanced: { label: "进阶减负 · 校验将补回", shortLabel: "进阶选项" },
    caution: { label: "个人文件 · 谨慎清理", shortLabel: "个人文件" },
  },
  bothGenderWarn: (b, g) =>
    `你同时勾选了${b}和${g}的专属剧情动画！正常情况下只需清理另一性别的动画。`,
  emptyCleanTitle: "当前分类非常干净，没有发现可清理项目",
  emptyCleanSub: "可切换到其他分类查看按需减负项",
  gameplayImpact: "游玩影响：",
  updateIntegrity: "更新校验：",
  expandPaths: (n) => `查看路径明细 (${n})`,
  collapsePaths: "收起路径列表",
  locateItem: "定位",
  selectedReclaimLabel: "已选释放空间",
  selectedStats: (i, f) => `已选 ${i} 项 · 共 ${f} 个文件`,
  modeRecycleBin: "移入回收站",
  modePermanent: "彻底删除",
  closeGameFirst: "请先关闭游戏",
  previewAndClean: "预览并执行清理",

  voicesTitle: (g) => `《${g}》语音包管理`,
  voicesSub: "自动整合 StreamingAssets 与 Persistent 热更语音目录，移除闲置语音包时同步清理清单",
  voicesTotal: "语音包总占用",
  voicesEmpty: "未检测到独立多语言语音包目录",
  voiceActiveBadge: "当前游戏中启用",
  voiceIdleBadge: "闲置 · 可安全移除",
  voiceSafeRemove: (s) => `安全移除（释放 ${s}）`,
  voiceActiveProtected: "正在使用 · 禁止删除",
  voiceOnlyOneProtected: "仅剩唯一语音包 · 受保护",
  voiceSetDefault: "设为默认配音",
  voiceSwitching: "切换中…",
  voiceSwitchSuccess: (lang) => `已将默认配音切换为 ${lang}，下次启动游戏生效，原语音包现已解锁可清理。`,
  voiceSwitchHint: "无需启动游戏即可切换默认配音；切换前请确保游戏已完全关闭。",

  videosTitle: (g) => `《${g}》过场剧情动画库 (.usm)`,
  videosSub: (c) => `共 ${c} 个过场与演出视频，总占用`,
  pickBoyCleanGirl: (b, g, s) => `我选了${b} → 勾选${g}动画 (${s})`,
  pickGirlCleanBoy: (g, b, s) => `我选了${g} → 勾选${b}动画 (${s})`,
  videoSearchPlaceholder: "搜索动画文件名、章节/地区或视频分类...",
  videoAllCats: "全部分类",
  toggleAllCurrent: (n) => `全选/取消当前 (${n})`,
  colSelect: "选",
  colVideoName: "动画文件名 (.usm)",
  colProtagonist: "主角版本",
  colCategory: "章节 / 分类",
  colType: "类型",
  colSize: "文件大小",
  colLocate: "定位",
  sharedTag: "通用",
  cleanSelectedVideos: "清理所选动画",
  clearSelection: "清空选择",
  selectedVideosBar: (n) => `已勾选 ${n} 个剧情动画 · 可释放`,

  repairTitle: (g) => `《${g}》在线校验与补全下载`,
  repairSub: "智能区分「必要补全（运行必备组件）」与「可选补全（动画 / 闲置语音 / 扩展资源）」",
  fetchAndVerify: "拉取最新清单并校验",
  verifyingBtn: "正在校验官方清单…",
  verifyScope: "校验范围：",
  deepMd5Label: "深度 MD5 校验",
  versionSynced: "最新同步",
  versionOutdated: "官方有新版",
  reqCardTitle: "必要补全 · 运行必备组件",
  reqCardSub: "主程序 / 引擎库 / 核心场景块 / 基础音效 / 当前启用语音",
  reqHealthy: "完全健康",
  reqMissingCount: (n) => `缺失 ${n} 项`,
  reqOneClickBtn: "一键补全全部必要组件",
  viewDetailsBtn: "查看明细",
  optCardTitle: "可选补全 · 非必需扩展资源",
  optCardSub: "过场动画 (.usm) / 闲置语音 / 扩展音频 / 过往任务资源",
  optMissingCount: (n) => `可按需回补 ${n} 项`,
  optSafeHint: "缺失不影响日常游玩，默认不自动勾选",
  optBrowseBtn: "按需挑选可选资源",
  tabAllMissing: "全部缺失",
  tabRequired: "必要补全",
  tabOptional: "可选补全",
  allGroups: "全部分组",
  repairSearchPlaceholder: "搜索文件名、分类或路径...",
  repairIdleTitle: "必要补全 + 可选补全 · 官方 Sophon 直连协议",
  repairIdleDesc: "点击上方「拉取最新清单并校验」，自动将缺失资源划分为必要组件与可选动画，支持高速多线程补回任意文件。",
  repairAllReqHealthy: "所有运行必备核心组件 100% 完整，无需必要补全！",
  repairNoFilterMatch: "当前筛选条件下没有缺失文件",
  colPriority: "级别",
  colAssetPath: "相对路径与说明",
  colStatus: "状态",
  colNeedDownload: "需下载大小",
  badgeRequired: "必要",
  badgeOptional: "可选",
  statusMissing: "本地缺失",
  statusCorrupted: "损坏/异常",
  selectOnlyRequiredBtn: (n) => `仅选必要项 (${n})`,
  startRepairBtn: "开始补全下载",
  repairingBtn: "补全下载中…",
  cancelDownloadBtn: "取消下载",
  downloadingNow: "正在补全：",

  explorerTitle: "目录结构透视",
  explorerSub: "多线程实时统计任意子目录占用排行，清晰辨别核心保护区与可清理目录",
  openCurrentInExplorer: "在资源管理器打开当前目录",
  levelTotal: "本级合计：",
  computingDirs: "正在并行计算子目录占用…",
  colName: "名称",
  colSafety: "安全级别",
  colRatio: "占用比例",
  colFileCount: "文件数",
  colOpen: "打开",

  historyTitle: "清理审计记录",
  historySub: "每次清理操作都会记录时间、删除模式与释放空间，便于追溯",
  historyTotalSaved: "累计已释放空间",
  historyEmptyTitle: "暂无清理记录",
  historyEmptySub: "当你执行首次清理后，详细操作日志将自动保存在此处",

  modalConfirmTitle: "确认清理计划",
  modalRunningTitle: "正在执行安全清理…",
  modalDoneTitle: "清理任务完成",
  modalFailTitle: "清理未能执行",
  modalEstFreed: (p) => `预计释放磁盘空间（共 ${p} 个目标路径）`,
  modalChooseMode: "删除方式选择：",
  modalRecycleTitle: "移入回收站（推荐）",
  modalRecycleDesc: "随时可从 Windows 回收站一键还原",
  modalPermTitle: "彻底永久删除",
  modalPermDesc: "立即释放硬盘空间，不可撤销",
  modalCancel: "取消",
  modalConfirmRecycle: "确认移入回收站",
  modalConfirmPerm: "确认彻底删除",
  modalDoneBtn: "完成并刷新分析",
  modalFreedLabel: "本次成功释放空间",

  updateTitle: "检查版本更新",
  updateChecking: "正在连接 GitHub Releases 检查最新版本…",
  updateCurrentVer: "当前版本",
  updateLatestVer: "最新版本",
  updateUpToDate: "当前已是最新版本！",
  updateFoundNew: "发现新版本可供升级",
  updateReleaseNotes: "更新说明",
  updateOpenGithub: "前往 GitHub 发布页",
  updateDirectDownload: "一键下载新版 EXE",
  updateDownloading: "正在下载新版程序…",
  updateDownloadedSaved: (p) => `新版已下载并保存到：${p}`,
  updateOpenSaved: "在文件夹中显示",
  updateRetry: "重新检查",
  close: "关闭",
};

const JA: Messages = {
  brandName: "星枢倉",
  brandSub: "HOYOVAULT · v2.1",
  detectedGames: "検出済みゲーム",
  totalLabel: "合計",
  navOverview: "ストレージ概要",
  navCleaner: "スマート削除",
  navVoices: "ボイス管理",
  navVideos: "ムービー管理",
  navRepair: "整合性・補完",
  navExplorer: "フォルダ解析",
  navHistory: "削除履歴",
  gameRunningLocked: "起動中 · 削除ロック",
  coreShieldReady: "コア保護アクティブ",
  rescan: "再スキャン",
  addFolder: "フォルダ追加",
  checkUpdate: "更新確認",
  updateAvailableShort: "更新あり",
  winMinimize: "最小化",
  winMaximize: "最大化",
  winRestore: "元に戻す",
  winClose: "閉じる",
  scanningTitle: "ローカルの HoYoverse リソースを高速解析中…",
  scanningSub: "Rust マルチスレッドエンジンで原神 / スターレイル / ゼンゼロを分析しています",
  locateGameTitle: "ゲームフォルダを選択",
  locateGameFallback: "原神・崩壊：スターレイル・ゼンレスゾーンゼロのインストール先を選択してください。",
  selectGameFolder: "フォルダを選択",

  games: {
    genshin: { name: "原神", shortName: "原神", boy: "空 (男主人公)", girl: "蛍 (女主人公)" },
    star_rail: { name: "崩壊：スターレイル", shortName: "スターレイル", boy: "穹 (男開拓者)", girl: "星 (女開拓者)" },
    zzz: { name: "ゼンレスゾーンゼロ", shortName: "ゼンゼロ", boy: "アキラ (兄)", girl: "リン (妹)" },
  },
  servers: {
    cn_official: { label: "中国公式 (CN)", shortLabel: "中国公式" },
    cn_bilibili: { label: "Bilibili (CN)", shortLabel: "Bilibili" },
    global: { label: "グローバル (Global)", shortLabel: "グローバル" },
  },
  serverChannelTitle: "サーバー：",
  serverLocalTag: "ローカル",
  serverRestoreAuto: "自動検出に戻す",
  serverOverrideNotice: (g, sel, det) =>
    `${g} のサーバーを「${sel}」に手動指定中（ローカル検出：${det}）。補完DLは ${sel} の公式マニフェストを使用します。`,

  overviewTitle: (g) => `${g} リソース構造分析レポート`,
  versionPrefix: "Ver.",
  scanCost: (ms) => `解析時間 ${ms} ms`,
  openFolder: "フォルダを開く",
  activeVoiceTitle: "使用中の音声言語",
  activeVoiceProtected: (l) => `${l}（保護中）`,
  activeVoiceUnknown: "未検出",
  indexedFiles: (n) => `合計 ${n} ファイルを解析`,
  diskUsageTitle: (g, pct) => `ドライブ占有率（${g} が ${pct}% 使用）`,
  diskFree: "空き容量",
  kpiTotalSpace: "総使用容量",
  kpiTotalSub: (n) => `AppData 含む · ${n} ファイル`,
  kpiSafeReclaim: "安全に削減可能",
  kpiSafeSub: "未使用ボイス + 旧キャッシュ + ログ",
  kpiOptReclaim: "任意で追加削減",
  kpiOptSub: "反対性別の主人公CG + 任意機能",
  kpiMaxReclaim: "最大削減ポテンシャル",
  kpiMaxSub: "チュートリアル動画・拡張音声含む",
  quickPresetTitle: (g) => `クイック削減プリセット（${g}）`,
  quickPresetSub: "選択すると「スマート削除」へ移動して自動チェックします（確認後に実行）",
  presetSafeTitle: "ゼロ影響・安全プラン",
  presetSafeDesc: "未使用ボイス・旧Webキャッシュ・ログのみ削除。整合性チェックでも再DLされません。",
  presetBoyTitle: (b) => `${b} プレイヤー向け`,
  presetBoyDesc: (c, g, s) => `安全項目 + ${g}専用ムービー ${c} 件（${s}）を削減。`,
  presetGirlTitle: (g) => `${g} プレイヤー向け`,
  presetGirlDesc: (c, b, s) => `安全項目 + ${b}専用ムービー ${c} 件（${s}）を削減。`,
  breakdownTitle: "ストレージ内訳",
  viewFullExplorer: "フォルダ詳細を見る",
  badgeProtected: "コア保護",
  badgeManageable: "管理可能",
  filesUnit: "件",

  cleanerTitle: "スマート削除",
  cleanerSub: "安全ランク別に分類。コアファイルは強力に保護されます",
  selectAllSafe: "安全項目を全選択",
  clearAllChecks: "すべて解除",
  filterAll: "すべて",
  tiers: {
    safe: { label: "影響ゼロ · 推奨", shortLabel: "安全" },
    optional: { label: "プレイ影響なし · 任意", shortLabel: "任意" },
    advanced: { label: "上級者向け · 整合性で再DL", shortLabel: "上級" },
    caution: { label: "個人ファイル · 注意", shortLabel: "個人" },
  },
  bothGenderWarn: (b, g) =>
    `${b} と ${g} の両方のムービーが選択されています！通常は選んでいない性別のみ削除してください。`,
  emptyCleanTitle: "このカテゴリはクリーンです",
  emptyCleanSub: "他のカテゴリを確認してください",
  gameplayImpact: "プレイ影響：",
  updateIntegrity: "更新・整合性：",
  expandPaths: (n) => `パス詳細を表示 (${n})`,
  collapsePaths: "パスを閉じる",
  locateItem: "表示",
  selectedReclaimLabel: "削減予定容量",
  selectedStats: (i, f) => `${i} 項目 · 計 ${f} ファイル`,
  modeRecycleBin: "ごみ箱へ移動",
  modePermanent: "完全削除",
  closeGameFirst: "ゲームを終了してください",
  previewAndClean: "確認して削除",

  voicesTitle: (g) => `${g} ボイスパック管理`,
  voicesSub: "StreamingAssets と Persistent を統合管理し、未使用ボイス削除時にマニフェストも整理",
  voicesTotal: "ボイス総容量",
  voicesEmpty: "独立したボイスパックが見つかりません",
  voiceActiveBadge: "現在使用中",
  voiceIdleBadge: "未使用 · 安全に削除可",
  voiceSafeRemove: (s) => `安全に削除 (${s})`,
  voiceActiveProtected: "使用中 · 削除保護",
  voiceOnlyOneProtected: "唯一のボイス · 保護中",
  voiceSetDefault: "デフォルトに設定",
  voiceSwitching: "切替中…",
  voiceSwitchSuccess: (lang) => `デフォルト音声を ${lang} に切り替えました。次回起動時に反映され、旧音声は削除可能になりました。`,
  voiceSwitchHint: "ゲームを起動せずにデフォルト音声を切り替えられます（実行中は不可）。",

  videosTitle: (g) => `${g} ムービーライブラリ (.usm)`,
  videosSub: (c) => `全 ${c} 件のカットシーン・動画、合計`,
  pickBoyCleanGirl: (b, g, s) => `${b}を使用 → ${g}動画を選択 (${s})`,
  pickGirlCleanBoy: (g, b, s) => `${g}を使用 → ${b}動画を選択 (${s})`,
  videoSearchPlaceholder: "ファイル名・章・カテゴリを検索...",
  videoAllCats: "すべてのカテゴリ",
  toggleAllCurrent: (n) => `表示中を全選択/解除 (${n})`,
  colSelect: "選",
  colVideoName: "ファイル名 (.usm)",
  colProtagonist: "主人公",
  colCategory: "章 / カテゴリ",
  colType: "種別",
  colSize: "サイズ",
  colLocate: "場所",
  sharedTag: "共通",
  cleanSelectedVideos: "選択動画を削除",
  clearSelection: "選択解除",
  selectedVideosBar: (n) => `${n} 件選択中 · 削減予定`,

  repairTitle: (g) => `${g} オンライン整合性確認・補完DL`,
  repairSub: "「必須補完（起動・動作に必須）」と「任意補完（ムービー・未使用ボイス等）」を自動分類",
  fetchAndVerify: "最新マニフェストで検証",
  verifyingBtn: "公式マニフェスト検証中…",
  verifyScope: "検証対象：",
  deepMd5Label: "MD5 完全検証",
  versionSynced: "最新同期",
  versionOutdated: "最新版あり",
  reqCardTitle: "必須補完 · 動作必須コンポーネント",
  reqCardSub: "本体 / エンジン / コアアセット / 基本SE / 使用中ボイス",
  reqHealthy: "完全正常",
  reqMissingCount: (n) => `${n} 件不足`,
  reqOneClickBtn: "必須ファイルを一括補完",
  viewDetailsBtn: "詳細を見る",
  optCardTitle: "任意補完 · ムービー等の拡張リソース",
  optCardSub: "カットシーン (.usm) / 未使用ボイス / 拡張音声 / 過去任務",
  optMissingCount: (n) => `任意補完 ${n} 件`,
  optSafeHint: "不足してもプレイ可能（自動選択されません）",
  optBrowseBtn: "任意リソースを選ぶ",
  tabAllMissing: "不足すべて",
  tabRequired: "必須補完",
  tabOptional: "任意補完",
  allGroups: "すべて",
  repairSearchPlaceholder: "パス・ファイル名で検索...",
  repairIdleTitle: "必須補完 + 任意補完 · 公式 Sophon 直結",
  repairIdleDesc: "「最新マニフェストで検証」を押すと公式CDNから最新構成を取得し、必須ファイルと任意動画を分類して高速補完できます。",
  repairAllReqHealthy: "必須コアファイルは 100% 正常です！",
  repairNoFilterMatch: "該当する不足ファイルはありません",
  colPriority: "区分",
  colAssetPath: "相対パスと説明",
  colStatus: "状態",
  colNeedDownload: "DLサイズ",
  badgeRequired: "必須",
  badgeOptional: "任意",
  statusMissing: "未存在",
  statusCorrupted: "破損/不一致",
  selectOnlyRequiredBtn: (n) => `必須のみ選択 (${n})`,
  startRepairBtn: "補完ダウンロード開始",
  repairingBtn: "ダウンロード中…",
  cancelDownloadBtn: "キャンセル",
  downloadingNow: "補完中：",

  explorerTitle: "フォルダ構造エクスプローラー",
  explorerSub: "サブフォルダ容量を並列計算し、保護対象と削減可能領域を可視化",
  openCurrentInExplorer: "エクスプローラーで開く",
  levelTotal: "合計：",
  computingDirs: "容量を並列計算中…",
  colName: "名前",
  colSafety: "保護区分",
  colRatio: "割合",
  colFileCount: "ファイル数",
  colOpen: "開く",

  historyTitle: "削除履歴ログ",
  historySub: "実行した削除操作の日時・方式・削減容量を記録",
  historyTotalSaved: "累計削減容量",
  historyEmptyTitle: "履歴はまだありません",
  historyEmptySub: "削除を実行するとここに記録されます",

  modalConfirmTitle: "削除内容の確認",
  modalRunningTitle: "安全に削除を実行中…",
  modalDoneTitle: "削除が完了しました",
  modalFailTitle: "削除を実行できませんでした",
  modalEstFreed: (p) => `削減予定容量（${p} パス）`,
  modalChooseMode: "削除方式：",
  modalRecycleTitle: "ごみ箱へ移動（推奨）",
  modalRecycleDesc: "Windows ごみ箱からいつでも復元可能",
  modalPermTitle: "完全削除",
  modalPermDesc: "即時ディスク解放（復元不可）",
  modalCancel: "キャンセル",
  modalConfirmRecycle: "ごみ箱へ移動",
  modalConfirmPerm: "完全削除を実行",
  modalDoneBtn: "完了して再スキャン",
  modalFreedLabel: "今回解放した容量",

  updateTitle: "アップデート確認",
  updateChecking: "GitHub Releases から最新バージョンを確認中…",
  updateCurrentVer: "現在バージョン",
  updateLatestVer: "最新バージョン",
  updateUpToDate: "最新バージョンを使用中です！",
  updateFoundNew: "新しいバージョンが利用可能です",
  updateReleaseNotes: "リリースノート",
  updateOpenGithub: "GitHub リリースページを開く",
  updateDirectDownload: "最新版 EXE を直接ダウンロード",
  updateDownloading: "ダウンロード中…",
  updateDownloadedSaved: (p) => `保存先：${p}`,
  updateOpenSaved: "フォルダで表示",
  updateRetry: "再確認",
  close: "閉じる",
};

const KO: Messages = {
  brandName: "성추창",
  brandSub: "HOYOVAULT · v2.1",
  detectedGames: "감지된 게임",
  totalLabel: "합계",
  navOverview: "리소스 개요",
  navCleaner: "스마트 정리",
  navVoices: "음성 팩 관리",
  navVideos: "컷신 영상함",
  navRepair: "무결성·보완",
  navExplorer: "폴더 분석",
  navHistory: "정리 기록",
  gameRunningLocked: "실행 중 · 정리 잠금",
  coreShieldReady: "핵심 보호 활성화됨",
  rescan: "다시 스캔",
  addFolder: "폴더 추가",
  checkUpdate: "업데이트 확인",
  updateAvailableShort: "새 버전",
  winMinimize: "최소화",
  winMaximize: "최대화",
  winRestore: "이전 크기로 복원",
  winClose: "닫기",
  scanningTitle: "로컬 HoYoverse 리소스 고속 분석 중…",
  scanningSub: "Rust 멀티스레드 엔진으로 원신 / 스타레일 / 젠레스 존 제로를 분석합니다",
  locateGameTitle: "게임 설치 폴더 선택",
  locateGameFallback: "원신, 붕괴: 스타레일 또는 젠레스 존 제로의 루트 폴더를 선택해 주세요.",
  selectGameFolder: "폴더 선택",

  games: {
    genshin: { name: "원신", shortName: "원신", boy: "아이테르(남)", girl: "루미네(여)" },
    star_rail: { name: "붕괴: 스타레일", shortName: "스타레일", boy: "카일루스(남)", girl: "스텔레(여)" },
    zzz: { name: "젠레스 존 제로", shortName: "젠레스 존 제로", boy: "와이즈(오빠)", girl: "벨(여동생)" },
  },
  servers: {
    cn_official: { label: "중국 공식 (CN)", shortLabel: "중국 공식" },
    cn_bilibili: { label: "Bilibili (CN)", shortLabel: "Bilibili" },
    global: { label: "글로벌 (Global)", shortLabel: "글로벌" },
  },
  serverChannelTitle: "서버 채널:",
  serverLocalTag: "로컬",
  serverRestoreAuto: "자동 감지로 복원",
  serverOverrideNotice: (g, sel, det) =>
    `${g} 서버가 [${sel}]로 개별 지정되었습니다 (로컬 감지: ${det}). 온라인 검증 및 보완은 ${sel} 공식 매니페스트를 사용합니다.`,

  overviewTitle: (g) => `${g} 로컬 리소스 분석 리포트`,
  versionPrefix: "버전",
  scanCost: (ms) => `스캔 ${ms} ms`,
  openFolder: "폴더 열기",
  activeVoiceTitle: "사용 중인 음성 언어",
  activeVoiceProtected: (l) => `${l} (보호됨)`,
  activeVoiceUnknown: "미감지",
  indexedFiles: (n) => `총 ${n}개 파일 색인됨`,
  diskUsageTitle: (g, pct) => `드라이브 점유율 (${g} ${pct}% 사용)`,
  diskFree: "남은 공간",
  kpiTotalSpace: "총 점유 용량",
  kpiTotalSub: (n) => `AppData 포함 · ${n} 파일`,
  kpiSafeReclaim: "안전 정리 가능",
  kpiSafeSub: "미사용 음성 + 구 캐시 + 로그",
  kpiOptReclaim: "선택 추가 정리",
  kpiOptSub: "반대 성별 컷신 + 선택 모듈",
  kpiMaxReclaim: "최대 절약 잠재력",
  kpiMaxSub: "튜토리얼 영상 / 확장 오디오 포함",
  quickPresetTitle: (g) => `빠른 정리 프리셋 (${g})`,
  quickPresetSub: "클릭 시 '스마트 정리'로 이동해 자동 선택됩니다 (확인 후 삭제)",
  presetSafeTitle: "무영향 안전 플랜",
  presetSafeDesc: "미사용 음성, 이전 웹 캐시, 로그만 정리하며 무결성 검사에도 재다운로드되지 않습니다.",
  presetBoyTitle: (b) => `${b} 플레이어 플랜`,
  presetBoyDesc: (c, g, s) => `안전 항목 + ${g} 전용 컷신 ${c}개 (${s}) 정리.`,
  presetGirlTitle: (g) => `${g} 플레이어 플랜`,
  presetGirlDesc: (c, b, s) => `안전 항목 + ${b} 전용 컷신 ${c}개 (${s}) 정리.`,
  breakdownTitle: "스토리지 구성 비율",
  viewFullExplorer: "전체 폴더 탐색",
  badgeProtected: "핵심 보호",
  badgeManageable: "관리 가능",
  filesUnit: "파일",

  cleanerTitle: "스마트 정리",
  cleanerSub: "안전 등급별 분류 · 핵심 게임 파일은 절대 삭제되지 않습니다",
  selectAllSafe: "안전 항목 전체 선택",
  clearAllChecks: "선택 모두 해제",
  filterAll: "전체",
  tiers: {
    safe: { label: "영향 없음 · 추천", shortLabel: "안전" },
    optional: { label: "플레이 무관 · 선택", shortLabel: "선택" },
    advanced: { label: "고급 절약 · 검증 시 재DL", shortLabel: "고급" },
    caution: { label: "개인 파일 · 주의", shortLabel: "개인" },
  },
  bothGenderWarn: (b, g) =>
    `${b} 및 ${g} 컷신이 모두 선택되었습니다! 일반적으로 선택하지 않은 성별의 컷신만 정리하세요.`,
  emptyCleanTitle: "이 분류는 매우 깨끗합니다",
  emptyCleanSub: "다른 분류를 확인해 보세요",
  gameplayImpact: "플레이 영향: ",
  updateIntegrity: "업데이트/검증: ",
  expandPaths: (n) => `경로 상세 보기 (${n})`,
  collapsePaths: "경로 접기",
  locateItem: "위치",
  selectedReclaimLabel: "예상 확보 공간",
  selectedStats: (i, f) => `${i}개 항목 · 총 ${f}개 파일`,
  modeRecycleBin: "휴지통 이동",
  modePermanent: "영구 삭제",
  closeGameFirst: "게임을 종료하세요",
  previewAndClean: "미리보기 및 정리",

  voicesTitle: (g) => `${g} 음성 팩 관리`,
  voicesSub: "StreamingAssets와 Persistent 음성 폴더를 통합 관리하며 매니페스트도 함께 정리합니다",
  voicesTotal: "음성 팩 총 용량",
  voicesEmpty: "별도 음성 팩 폴더가 감지되지 않았습니다",
  voiceActiveBadge: "현재 사용 중",
  voiceIdleBadge: "미사용 · 안전 삭제 가능",
  voiceSafeRemove: (s) => `안전 제거 (${s} 확보)`,
  voiceActiveProtected: "사용 중 · 삭제 금지",
  voiceOnlyOneProtected: "유일한 음성 · 보호됨",
  voiceSetDefault: "기본 음성으로 설정",
  voiceSwitching: "변경 중…",
  voiceSwitchSuccess: (lang) => `기본 음성을 ${lang}(으)로 변경했습니다. 다음 실행 시 적용되며 이전 음성 팩을 정리할 수 있습니다.`,
  voiceSwitchHint: "게임을 실행하지 않고도 기본 음성을 변경할 수 있습니다(게임 종료 필요).",

  videosTitle: (g) => `${g} 컷신 영상 라이브러리 (.usm)`,
  videosSub: (c) => `총 ${c}개 영상, 합계`,
  pickBoyCleanGirl: (b, g, s) => `${b} 선택 중 → ${g} 영상 선택 (${s})`,
  pickGirlCleanBoy: (g, b, s) => `${g} 선택 중 → ${b} 영상 선택 (${s})`,
  videoSearchPlaceholder: "파일명, 챕터 또는 분류 검색...",
  videoAllCats: "전체 분류",
  toggleAllCurrent: (n) => `현재 목록 전체 선택/해제 (${n})`,
  colSelect: "선",
  colVideoName: "영상 파일명 (.usm)",
  colProtagonist: "주인공",
  colCategory: "지역 / 분류",
  colType: "유형",
  colSize: "크기",
  colLocate: "위치",
  sharedTag: "공통",
  cleanSelectedVideos: "선택 영상 정리",
  clearSelection: "선택 초기화",
  selectedVideosBar: (n) => `${n}개 영상 선택 · 확보 예정`,

  repairTitle: (g) => `${g} 온라인 무결성 검증 및 보완 다운로드`,
  repairSub: "「필수 보완(실행 필수 컴포넌트)」과 「선택 보완(컷신/미사용 음성/확장 리소스)」을 자동 구분",
  fetchAndVerify: "최신 매니페스트 검증",
  verifyingBtn: "공식 매니페스트 검증 중…",
  verifyScope: "검증 범위:",
  deepMd5Label: "정밀 MD5 검증",
  versionSynced: "최신 동기화",
  versionOutdated: "새 버전 있음",
  reqCardTitle: "필수 보완 · 게임 실행 필수 요소",
  reqCardSub: "실행 파일 / 엔진 / 핵심 에셋 / 기본 사운드 / 현재 음성",
  reqHealthy: "완벽 정상",
  reqMissingCount: (n) => `${n}개 누락`,
  reqOneClickBtn: "필수 컴포넌트 일괄 보완",
  viewDetailsBtn: "상세 보기",
  optCardTitle: "선택 보완 · 컷신 등 비필수 리소스",
  optCardSub: "컷신 영상 (.usm) / 미사용 음성 / 확장 오디오 / 지난 임무",
  optMissingCount: (n) => `선택 복구 ${n}개`,
  optSafeHint: "누락되어도 플레이 가능 (기본 미선택)",
  optBrowseBtn: "선택 리소스 보기",
  tabAllMissing: "전체 누락",
  tabRequired: "필수 보완",
  tabOptional: "선택 보완",
  allGroups: "전체 그룹",
  repairSearchPlaceholder: "파일명 또는 경로 검색...",
  repairIdleTitle: "필수 보완 + 선택 보완 · 공식 Sophon 직결",
  repairIdleDesc: "'최신 매니페스트 검증'을 누르면 공식 CDN에서 최신 목록을 받아 필수 파일과 선택 영상을 구분해 고속 복구합니다.",
  repairAllReqHealthy: "실행 필수 핵심 컴포넌트가 100% 정상입니다!",
  repairNoFilterMatch: "해당 조건의 누락 파일이 없습니다",
  colPriority: "구분",
  colAssetPath: "상대 경로 및 설명",
  colStatus: "상태",
  colNeedDownload: "다운로드 크기",
  badgeRequired: "필수",
  badgeOptional: "선택",
  statusMissing: "누락",
  statusCorrupted: "손상/불일치",
  selectOnlyRequiredBtn: (n) => `필수 항목만 (${n})`,
  startRepairBtn: "보완 다운로드 시작",
  repairingBtn: "다운로드 중…",
  cancelDownloadBtn: "취소",
  downloadingNow: "보완 중: ",

  explorerTitle: "폴더 구조 탐색기",
  explorerSub: "하위 폴더 용량을 병렬 계산하고 보호 구역을 시각화합니다",
  openCurrentInExplorer: "탐색기에서 열기",
  levelTotal: "합계: ",
  computingDirs: "하위 폴더 크기 계산 중…",
  colName: "이름",
  colSafety: "보호 등급",
  colRatio: "비율",
  colFileCount: "파일 수",
  colOpen: "열기",

  historyTitle: "정리 기록 로그",
  historySub: "정리 일시, 삭제 방식 및 확보한 용량을 기록합니다",
  historyTotalSaved: "누적 확보 공간",
  historyEmptyTitle: "정리 기록이 없습니다",
  historyEmptySub: "정리를 실행하면 기록이 여기에 표시됩니다",

  modalConfirmTitle: "정리 계획 확인",
  modalRunningTitle: "안전 정리 진행 중…",
  modalDoneTitle: "정리 완료",
  modalFailTitle: "정리 실행 실패",
  modalEstFreed: (p) => `예상 확보 용량 (${p}개 경로)`,
  modalChooseMode: "삭제 방식:",
  modalRecycleTitle: "휴지통으로 이동 (권장)",
  modalRecycleDesc: "Windows 휴지통에서 언제든 복원 가능",
  modalPermTitle: "영구 삭제",
  modalPermDesc: "즉시 디스크 확보 (복구 불가)",
  modalCancel: "취소",
  modalConfirmRecycle: "휴지통으로 이동",
  modalConfirmPerm: "영구 삭제 확인",
  modalDoneBtn: "완료 및 재스캔",
  modalFreedLabel: "확보된 디스크 공간",

  updateTitle: "업데이트 확인",
  updateChecking: "GitHub Releases에서 최신 버전을 확인하는 중…",
  updateCurrentVer: "현재 버전",
  updateLatestVer: "최신 버전",
  updateUpToDate: "현재 최신 버전을 사용 중입니다!",
  updateFoundNew: "새로운 버전이 있습니다",
  updateReleaseNotes: "릴리스 노트",
  updateOpenGithub: "GitHub 릴리스 열기",
  updateDirectDownload: "최신 EXE 바로 다운로드",
  updateDownloading: "다운로드 중…",
  updateDownloadedSaved: (p) => `저장됨: ${p}`,
  updateOpenSaved: "폴더에서 보기",
  updateRetry: "다시 확인",
  close: "닫기",
};

const EN: Messages = {
  brandName: "HoYoVault",
  brandSub: "HOYOVAULT · v2.1",
  detectedGames: "Detected Games",
  totalLabel: "Total",
  navOverview: "Overview",
  navCleaner: "Smart Cleaner",
  navVoices: "Voice Packs",
  navVideos: "Cutscenes",
  navRepair: "Verify & Repair",
  navExplorer: "Disk Explorer",
  navHistory: "History",
  gameRunningLocked: "Running · Locked",
  coreShieldReady: "Core Protection Ready",
  rescan: "Rescan",
  addFolder: "Add Dir",
  checkUpdate: "Check Updates",
  updateAvailableShort: "New",
  winMinimize: "Minimize",
  winMaximize: "Maximize",
  winRestore: "Restore",
  winClose: "Close",
  scanningTitle: "Analyzing Local HoYoverse Resources…",
  scanningSub: "Rust parallel engine is indexing Genshin Impact, Honkai: Star Rail & Zenless Zone Zero",
  locateGameTitle: "Locate Game Directory",
  locateGameFallback: "Select the root folder of Genshin Impact, Honkai: Star Rail, or Zenless Zone Zero.",
  selectGameFolder: "Select Game Folder",

  games: {
    genshin: { name: "Genshin Impact", shortName: "Genshin", boy: "Aether", girl: "Lumine" },
    star_rail: { name: "Honkai: Star Rail", shortName: "Star Rail", boy: "Caelus", girl: "Stelle" },
    zzz: { name: "Zenless Zone Zero", shortName: "ZZZ", boy: "Wise", girl: "Belle" },
  },
  servers: {
    cn_official: { label: "CN Official", shortLabel: "CN Official" },
    cn_bilibili: { label: "CN Bilibili", shortLabel: "Bilibili" },
    global: { label: "Global (OS)", shortLabel: "Global" },
  },
  serverChannelTitle: "Server Channel:",
  serverLocalTag: "Local",
  serverRestoreAuto: "Restore Auto",
  serverOverrideNotice: (g, sel, det) =>
    `Server for ${g} is manually set to ${sel} (local client detected as ${det}). Online verify & repair will use ${sel} official Sophon manifests without affecting other games.`,

  overviewTitle: (g) => `${g} Local Storage Analysis`,
  versionPrefix: "v",
  scanCost: (ms) => `Scanned in ${ms} ms`,
  openFolder: "Open Folder",
  activeVoiceTitle: "Active Voice Language",
  activeVoiceProtected: (l) => `${l} (Protected)`,
  activeVoiceUnknown: "Not Detected",
  indexedFiles: (n) => `${n} local files indexed`,
  diskUsageTitle: (g, pct) => `Drive Footprint (${g} uses ${pct}% of drive)`,
  diskFree: "Free",
  kpiTotalSpace: "Total Game Size",
  kpiTotalSub: (n) => `Incl. AppData · ${n} files`,
  kpiSafeReclaim: "Safe to Reclaim",
  kpiSafeSub: "Unused voices + old caches + logs",
  kpiOptReclaim: "Optional Reclaim",
  kpiOptSub: "Opposite-gender CGs + modules",
  kpiMaxReclaim: "Max Reclaim Potential",
  kpiMaxSub: "Incl. tutorial videos & optional audio",
  quickPresetTitle: (g) => `Quick Cleanup Presets (${g})`,
  quickPresetSub: "Select a preset to jump to Smart Cleaner with pre-checked items (requires confirmation)",
  presetSafeTitle: "Zero-Impact Safe Plan",
  presetSafeDesc: "Only cleans unused voice packs, legacy webCaches, SDKCaches & logs. 100% update-safe.",
  presetBoyTitle: (b) => `${b} Player Plan`,
  presetBoyDesc: (c, g, s) => `Safe items + ${c} ${g}-only cutscenes (${s}). Zero daily gameplay impact.`,
  presetGirlTitle: (g) => `${g} Player Plan`,
  presetGirlDesc: (c, b, s) => `Safe items + ${c} ${b}-only cutscenes (${s}). Zero daily gameplay impact.`,
  breakdownTitle: "Storage Breakdown",
  viewFullExplorer: "Open Disk Explorer",
  badgeProtected: "Protected",
  badgeManageable: "Manageable",
  filesUnit: "files",

  cleanerTitle: "Smart Resource Cleaner",
  cleanerSub: "Categorized by safety tier — core game binaries and assets are strictly locked",
  selectAllSafe: "Select All Safe",
  clearAllChecks: "Clear Selection",
  filterAll: "All Items",
  tiers: {
    safe: { label: "Zero Impact · Safe", shortLabel: "Safe" },
    optional: { label: "Gameplay-Safe · Optional", shortLabel: "Optional" },
    advanced: { label: "Advanced · Re-DL on Verify", shortLabel: "Advanced" },
    caution: { label: "User Files · Caution", shortLabel: "User" },
  },
  bothGenderWarn: (b, g) =>
    `Both ${b} and ${g} cutscenes are selected! Usually you only want to clean the opposite protagonist's cutscenes.`,
  emptyCleanTitle: "This category is completely clean",
  emptyCleanSub: "Switch tabs to inspect optional savings",
  gameplayImpact: "Gameplay Impact: ",
  updateIntegrity: "Updates & Verify: ",
  expandPaths: (n) => `Inspect paths (${n})`,
  collapsePaths: "Hide paths",
  locateItem: "Reveal",
  selectedReclaimLabel: "Selected to Reclaim",
  selectedStats: (i, f) => `${i} items · ${f} files`,
  modeRecycleBin: "Recycle Bin",
  modePermanent: "Permanent",
  closeGameFirst: "Close Game First",
  previewAndClean: "Preview & Clean",

  voicesTitle: (g) => `${g} Voice Pack Manager`,
  voicesSub: "Manages both StreamingAssets and Persistent voice folders and cleans associated pkg_version manifests",
  voicesTotal: "Total Voice Size",
  voicesEmpty: "No separate language voice packs detected",
  voiceActiveBadge: "Active In-Game",
  voiceIdleBadge: "Unused · Safe to Remove",
  voiceSafeRemove: (s) => `Remove Safely (${s})`,
  voiceActiveProtected: "In Use · Protected",
  voiceOnlyOneProtected: "Last Voice · Protected",
  voiceSetDefault: "Set as Default",
  voiceSwitching: "Switching…",
  voiceSwitchSuccess: (lang) => `Default voice switched to ${lang}. Takes effect on next launch; previous pack is now unlocked for cleanup.`,
  voiceSwitchHint: "Switch the default in-game voice pack without launching the game (game must be closed).",

  videosTitle: (g) => `${g} Cutscene Library (.usm)`,
  videosSub: (c) => `${c} cutscene & video files totaling`,
  pickBoyCleanGirl: (b, g, s) => `I play ${b} → Select ${g} CGs (${s})`,
  pickGirlCleanBoy: (g, b, s) => `I play ${g} → Select ${b} CGs (${s})`,
  videoSearchPlaceholder: "Search cutscene filename, region, or category...",
  videoAllCats: "All Categories",
  toggleAllCurrent: (n) => `Toggle Visible (${n})`,
  colSelect: "Sel",
  colVideoName: "Filename (.usm)",
  colProtagonist: "Protagonist",
  colCategory: "Region / Category",
  colType: "Type",
  colSize: "Size",
  colLocate: "Open",
  sharedTag: "Shared",
  cleanSelectedVideos: "Clean Selected",
  clearSelection: "Clear",
  selectedVideosBar: (n) => `${n} videos selected · Reclaim`,

  repairTitle: (g) => `${g} Online Verify & Repair`,
  repairSub: "Separates Required Repair (essential runtime components) from Optional Redownload (cutscenes, unused voices, extra audio)",
  fetchAndVerify: "Fetch Latest & Verify",
  verifyingBtn: "Verifying Sophon Manifest…",
  verifyScope: "Verify Scope:",
  deepMd5Label: "Deep MD5 Check",
  versionSynced: "Up to Date",
  versionOutdated: "Update Ready",
  reqCardTitle: "Required Repair · Essential Runtime",
  reqCardSub: "Executables / Engine / Core Assets / Core SFX / Active Voice",
  reqHealthy: "100% Healthy",
  reqMissingCount: (n) => `${n} missing`,
  reqOneClickBtn: "Repair All Required",
  viewDetailsBtn: "Inspect",
  optCardTitle: "Optional Redownload · Non-Essential",
  optCardSub: "Cutscenes (.usm) / Unused Voices / Extra Audio / Past Quests",
  optMissingCount: (n) => `${n} optional available`,
  optSafeHint: "Not required to launch or play (unchecked by default)",
  optBrowseBtn: "Browse Optional",
  tabAllMissing: "All Missing",
  tabRequired: "Required Repair",
  tabOptional: "Optional",
  allGroups: "All Groups",
  repairSearchPlaceholder: "Search missing asset path or group...",
  repairIdleTitle: "Required + Optional Repair · Official Sophon CDN",
  repairIdleDesc: "Click 'Fetch Latest & Verify' to pull official manifests from HoYoPlay Sophon CDN and repair core components or restore deleted cutscenes/voices on demand.",
  repairAllReqHealthy: "All essential runtime components are 100% intact!",
  repairNoFilterMatch: "No missing files match the current filter",
  colPriority: "Priority",
  colAssetPath: "Asset Path & Reason",
  colStatus: "Status",
  colNeedDownload: "Download Size",
  badgeRequired: "Required",
  badgeOptional: "Optional",
  statusMissing: "Missing",
  statusCorrupted: "Corrupted",
  selectOnlyRequiredBtn: (n) => `Required Only (${n})`,
  startRepairBtn: "Start Download",
  repairingBtn: "Downloading…",
  cancelDownloadBtn: "Cancel",
  downloadingNow: "Downloading: ",

  explorerTitle: "Disk Structure Explorer",
  explorerSub: "Parallel folder size analysis with core protection indicators",
  openCurrentInExplorer: "Open in Explorer",
  levelTotal: "Total: ",
  computingDirs: "Computing folder sizes in parallel…",
  colName: "Name",
  colSafety: "Protection",
  colRatio: "Share",
  colFileCount: "Files",
  colOpen: "Open",

  historyTitle: "Cleanup Audit Log",
  historySub: "Tracks cleanup timestamps, deletion mode, and reclaimed storage",
  historyTotalSaved: "Total Reclaimed",
  historyEmptyTitle: "No cleanup history yet",
  historyEmptySub: "Completed cleanup actions will be recorded here",

  modalConfirmTitle: "Confirm Cleanup Plan",
  modalRunningTitle: "Cleaning Safely…",
  modalDoneTitle: "Cleanup Completed",
  modalFailTitle: "Cleanup Blocked",
  modalEstFreed: (p) => `Estimated space to reclaim (${p} targets)`,
  modalChooseMode: "Deletion Mode:",
  modalRecycleTitle: "Recycle Bin (Recommended)",
  modalRecycleDesc: "Recoverable anytime from Windows Recycle Bin",
  modalPermTitle: "Permanent Delete",
  modalPermDesc: "Frees disk space immediately (irreversible)",
  modalCancel: "Cancel",
  modalConfirmRecycle: "Move to Recycle Bin",
  modalConfirmPerm: "Delete Permanently",
  modalDoneBtn: "Done & Rescan",
  modalFreedLabel: "Space Reclaimed",

  updateTitle: "Check for Updates",
  updateChecking: "Checking latest release on GitHub…",
  updateCurrentVer: "Current Version",
  updateLatestVer: "Latest Version",
  updateUpToDate: "You are on the latest version!",
  updateFoundNew: "A new release is available",
  updateReleaseNotes: "Release Notes",
  updateOpenGithub: "Open GitHub Release",
  updateDirectDownload: "Download New EXE",
  updateDownloading: "Downloading update…",
  updateDownloadedSaved: (p) => `Saved to: ${p}`,
  updateOpenSaved: "Reveal in Folder",
  updateRetry: "Check Again",
  close: "Close",
};

const DICT: Record<Locale, Messages> = { zh: ZH, ja: JA, ko: KO, en: EN };

interface I18nContextValue {
  locale: Locale;
  setLocale: (l: Locale) => void;
  m: Messages;
}

const I18nContext = createContext<I18nContextValue>({
  locale: "zh",
  setLocale: () => {},
  m: ZH,
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(detectInitialLocale);

  const setLocale = (l: Locale) => {
    setLocaleState(l);
    try {
      localStorage.setItem(LANG_STORAGE_KEY, l);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    document.documentElement.lang =
      locale === "zh" ? "zh-CN" : locale === "ja" ? "ja" : locale === "ko" ? "ko" : "en";
  }, [locale]);

  return (
    <I18nContext.Provider value={{ locale, setLocale, m: DICT[locale] }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
