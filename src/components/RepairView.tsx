import { useEffect, useMemo, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import {
  CloudDownload,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Search,
  CheckSquare,
  Square,
  Loader2,
  XCircle,
  ShieldCheck,
  ShieldAlert,
  Sparkles,
  Film,
} from "lucide-react";
import type {
  AnalysisReport,
  OnlineVerifyReport,
  RepairDownloadResult,
  RepairProgressEvent,
  ServerChannel,
} from "../types";
import {
  cancelRepairDownload,
  repairDownload,
  verifyOnlineManifest,
} from "../api";
import { formatBytes, formatNumber } from "../utils/format";
import { ServerSwitcher } from "./ServerSwitcher";
import { useI18n } from "../i18n";

interface RepairViewProps {
  report: AnalysisReport;
  selectedServer: ServerChannel;
  onChangeServer: (server: ServerChannel) => void;
  onAfterRepair: () => Promise<void>;
}

const DEFAULT_CATEGORIES: Array<{ id: string; label: string }> = [
  { id: "game", label: "game" },
  { id: "zh-cn", label: "zh-cn" },
  { id: "ja-jp", label: "ja-jp" },
  { id: "en-us", label: "en-us" },
  { id: "ko-kr", label: "ko-kr" },
];

function activeVoiceToField(active: string | null): string {
  switch ((active || "").toLowerCase()) {
    case "japanese":
      return "ja-jp";
    case "english":
      return "en-us";
    case "korean":
      return "ko-kr";
    default:
      return "zh-cn";
  }
}

export function RepairView({
  report,
  selectedServer,
  onChangeServer,
  onAfterRepair,
}: RepairViewProps) {
  const { m } = useI18n();
  const gInfo = m.games[report.installation.gameKind];
  const gamePath = report.installation.path;

  const [selectedCats, setSelectedCats] = useState<Set<string>>(
    () => new Set(["game", activeVoiceToField(report.installation.activeVoiceLang)])
  );
  const [deepMd5, setDeepMd5] = useState(false);

  const [verifying, setVerifying] = useState(false);
  const [verifyReport, setVerifyReport] = useState<OnlineVerifyReport | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [priorityTab, setPriorityTab] = useState<"all" | "required" | "optional">("all");
  const [groupFilter, setGroupFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [selectedAssets, setSelectedAssets] = useState<Set<string>>(new Set());

  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState<RepairProgressEvent | null>(null);
  const [downloadResult, setDownloadResult] = useState<RepairDownloadResult | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedCats(
      new Set(["game", activeVoiceToField(report.installation.activeVoiceLang)])
    );
    setVerifyReport(null);
    setVerifyError(null);
    setSelectedAssets(new Set());
    setPriorityTab("all");
    setGroupFilter("all");
    setSearch("");
    setDownloadResult(null);
    setDownloadError(null);
  }, [gamePath, report.installation.activeVoiceLang, selectedServer]);

  useEffect(() => {
    const unlistenPromise = listen<RepairProgressEvent>("repair-progress", (e) => {
      setProgress(e.payload);
    });
    return () => {
      unlistenPromise.then((u) => u());
    };
  }, []);

  const toggleCat = (cat: string) => {
    setSelectedCats((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) {
        if (next.size > 1) next.delete(cat);
      } else {
        next.add(cat);
      }
      return next;
    });
  };

  const runVerify = async () => {
    setVerifying(true);
    setVerifyError(null);
    setDownloadResult(null);
    setDownloadError(null);
    try {
      const rep = await verifyOnlineManifest(
        gamePath,
        Array.from(selectedCats),
        deepMd5,
        selectedServer
      );
      setVerifyReport(rep);
      setGroupFilter("all");
      if (rep.requiredMissingCount > 0) setPriorityTab("required");
      else if (rep.optionalMissingCount > 0) setPriorityTab("optional");
      else setPriorityTab("all");

      const defaults = new Set<string>();
      rep.missingFiles.forEach((f) => {
        if (f.priority === "required") defaults.add(f.assetName);
      });
      setSelectedAssets(defaults);
    } catch (err) {
      setVerifyError(String(err));
    } finally {
      setVerifying(false);
    }
  };

  const priorityScopedFiles = useMemo(() => {
    if (!verifyReport) return [];
    if (priorityTab === "all") return verifyReport.missingFiles;
    return verifyReport.missingFiles.filter((f) => f.priority === priorityTab);
  }, [verifyReport, priorityTab]);

  const groups = useMemo(() => {
    const map = new Map<string, { count: number; bytes: number }>();
    for (const f of priorityScopedFiles) {
      const cur = map.get(f.groupLabel) ?? { count: 0, bytes: 0 };
      cur.count += 1;
      cur.bytes += f.expectedSize;
      map.set(f.groupLabel, cur);
    }
    return Array.from(map.entries()).map(([label, stats]) => ({ label, ...stats }));
  }, [priorityScopedFiles]);

  const filteredMissing = useMemo(() => {
    const q = search.trim().toLowerCase();
    return priorityScopedFiles.filter((f) => {
      if (groupFilter !== "all" && f.groupLabel !== groupFilter) return false;
      if (
        q &&
        !f.assetName.toLowerCase().includes(q) &&
        !f.groupLabel.toLowerCase().includes(q) &&
        !f.priorityReason.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [priorityScopedFiles, groupFilter, search]);

  const toggleAsset = (name: string) => {
    setSelectedAssets((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const toggleAllFiltered = () => {
    const allSel =
      filteredMissing.length > 0 &&
      filteredMissing.every((f) => selectedAssets.has(f.assetName));
    setSelectedAssets((prev) => {
      const next = new Set(prev);
      if (allSel) filteredMissing.forEach((f) => next.delete(f.assetName));
      else filteredMissing.forEach((f) => next.add(f.assetName));
      return next;
    });
  };

  const selectOnlyRequired = () => {
    if (!verifyReport) return;
    const next = new Set<string>();
    verifyReport.missingFiles.forEach((f) => {
      if (f.priority === "required") next.add(f.assetName);
    });
    setSelectedAssets(next);
    setPriorityTab("required");
    setGroupFilter("all");
  };

  const selectedList = useMemo(() => {
    if (!verifyReport) return [];
    return verifyReport.missingFiles.filter((f) => selectedAssets.has(f.assetName));
  }, [verifyReport, selectedAssets]);

  const selectedRequiredCount = selectedList.filter((f) => f.priority === "required").length;
  const selectedOptionalCount = selectedList.length - selectedRequiredCount;
  const selectedBytes = selectedList.reduce((s, f) => s + f.expectedSize, 0);

  const startDownload = async (customAssets?: string[], customBytes?: number) => {
    const targetNames = customAssets ?? selectedList.map((f) => f.assetName);
    const estBytes = customBytes ?? selectedBytes;
    if (targetNames.length === 0) return;

    setDownloading(true);
    setDownloadResult(null);
    setDownloadError(null);
    setProgress({
      currentFile: "Sophon CDN…",
      completedFiles: 0,
      totalFiles: targetNames.length,
      downloadedBytes: 0,
      totalBytes: estBytes,
      speedBytesPerSec: 0,
      stage: "downloading",
    });

    try {
      const res = await repairDownload({
        gamePath,
        assetNames: targetNames,
        categories: Array.from(selectedCats),
        server: selectedServer,
      });
      setDownloadResult(res);
      await onAfterRepair();
      const updated = await verifyOnlineManifest(
        gamePath,
        Array.from(selectedCats),
        false,
        selectedServer
      );
      setVerifyReport(updated);
      const nextDefaults = new Set<string>();
      updated.missingFiles.forEach((f) => {
        if (f.priority === "required") nextDefaults.add(f.assetName);
      });
      setSelectedAssets(nextDefaults);
    } catch (err) {
      setDownloadError(String(err));
    } finally {
      setDownloading(false);
    }
  };

  const startRequiredOnlyDownload = () => {
    if (!verifyReport) return;
    const reqList = verifyReport.missingFiles.filter((f) => f.priority === "required");
    if (reqList.length === 0) return;
    const names = reqList.map((f) => f.assetName);
    const bytes = reqList.reduce((s, f) => s + f.expectedSize, 0);
    setSelectedAssets(new Set(names));
    startDownload(names, bytes);
  };

  const progressPct =
    progress && progress.totalBytes > 0
      ? Math.min(100, Math.round((progress.downloadedBytes / progress.totalBytes) * 100))
      : 0;

  return (
    <div className="flex flex-col h-full">
      <div className="shrink-0 space-y-3 pb-3.5">
        <div className="glass-panel rounded-2xl p-5 space-y-3.5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-[20px] font-bold text-white">
                  {m.repairTitle(gInfo.name)}
                </h2>
                <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-[#4F8EF7]/15 text-[#93C5FD] border border-[#4F8EF7]/30">
                  Sophon CDN
                </span>
                {verifyReport && (
                  <span
                    className={`text-[11px] px-2.5 py-0.5 rounded-full font-mono ${
                      verifyReport.versionMatched
                        ? "bg-[#38C9A4]/15 text-[#5CE6C1] border border-[#38C9A4]/30"
                        : "bg-[#F59E56]/15 text-[#FDBA74] border border-[#F59E56]/30"
                    }`}
                  >
                    v{verifyReport.localVersion} / v{verifyReport.onlineVersion} ·{" "}
                    {verifyReport.versionMatched ? m.versionSynced : m.versionOutdated}
                  </span>
                )}
              </div>
              <p className="text-[12.5px] text-[#A7ADB9] mt-1">{m.repairSub}</p>
            </div>

            <button
              onClick={runVerify}
              disabled={verifying || downloading}
              className="gold-btn px-5 py-2.5 text-[13px] font-bold flex items-center gap-2 shrink-0 cursor-pointer"
            >
              {verifying ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {m.verifyingBtn}
                </>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4" />
                  {m.fetchAndVerify}
                </>
              )}
            </button>
          </div>

          <div className="pt-2 border-t border-white/[0.07]">
            <ServerSwitcher
              gameName={gInfo.name}
              detectedServer={report.installation.detectedServer}
              selectedServer={selectedServer}
              disabled={verifying || downloading}
              compact
              onChange={onChangeServer}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.07]">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[12px] text-[#9EA4B3] mr-1">{m.verifyScope}</span>
              {DEFAULT_CATEGORIES.map((cat) => {
                const active = selectedCats.has(cat.id);
                return (
                  <button
                    key={cat.id}
                    disabled={verifying || downloading}
                    onClick={() => toggleCat(cat.id)}
                    className={`px-3 py-1 rounded-full text-[12px] font-medium border transition-colors cursor-pointer ${
                      active
                        ? "bg-[#FFD43B] text-[#18191D] border-[#FFD43B] font-bold"
                        : "bg-white/[0.04] text-[#A7ADB9] border-white/[0.08] hover:text-white"
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            <label className="flex items-center gap-2 text-[12px] text-[#C9CDD6] cursor-pointer">
              <input
                type="checkbox"
                checked={deepMd5}
                disabled={verifying || downloading}
                onChange={(e) => setDeepMd5(e.target.checked)}
                className="accent-[#FFD43B] rounded"
              />
              <span>{m.deepMd5Label}</span>
            </label>
          </div>

          {verifyReport && (
            <div className="grid grid-cols-2 gap-3.5 pt-1">
              {/* Required Card */}
              <div
                className={`rounded-xl p-4 border ${
                  verifyReport.requiredMissingCount > 0
                    ? "bg-[#F59E56]/[0.1] border-[#F59E56]/45"
                    : "bg-[#38C9A4]/[0.08] border-[#38C9A4]/35"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {verifyReport.requiredMissingCount > 0 ? (
                      <ShieldAlert className="w-5 h-5 text-[#FDBA74] shrink-0" />
                    ) : (
                      <ShieldCheck className="w-5 h-5 text-[#5CE6C1] shrink-0" />
                    )}
                    <div>
                      <div className="text-[14px] font-bold text-white">
                        {m.reqCardTitle}
                      </div>
                      <div className="text-[11.5px] text-[#A7ADB9] mt-0.5">
                        {m.reqCardSub}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`text-[18px] font-bold tabular-nums ${
                        verifyReport.requiredMissingCount > 0
                          ? "text-[#FDBA74]"
                          : "text-[#5CE6C1]"
                      }`}
                    >
                      {verifyReport.requiredMissingCount > 0
                        ? formatBytes(verifyReport.requiredMissingBytes)
                        : m.reqHealthy}
                    </div>
                    <div className="text-[11px] text-[#9EA4B3] tabular-nums">
                      {verifyReport.requiredMissingCount > 0
                        ? m.reqMissingCount(formatNumber(verifyReport.requiredMissingCount))
                        : `${formatNumber(verifyReport.healthyFiles)} OK`}
                    </div>
                  </div>
                </div>

                {verifyReport.requiredMissingCount > 0 && (
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      disabled={downloading || report.installation.isGameRunning}
                      onClick={startRequiredOnlyDownload}
                      className="gold-btn px-4 py-1.5 text-[12px] font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <CloudDownload className="w-3.5 h-3.5" />
                      {m.reqOneClickBtn}
                    </button>
                    <button
                      onClick={selectOnlyRequired}
                      className="px-3 py-1.5 rounded-full text-[12px] bg-white/[0.08] hover:bg-white/[0.14] text-white cursor-pointer"
                    >
                      {m.viewDetailsBtn}
                    </button>
                  </div>
                )}
              </div>

              {/* Optional Card */}
              <div className="rounded-xl p-4 border bg-[#A879FF]/[0.08] border-[#A879FF]/30">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Film className="w-5 h-5 text-[#D6C2FF] shrink-0" />
                    <div>
                      <div className="text-[14px] font-bold text-white">
                        {m.optCardTitle}
                      </div>
                      <div className="text-[11.5px] text-[#A7ADB9] mt-0.5">
                        {m.optCardSub}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[18px] font-bold tabular-nums text-[#D6C2FF]">
                      {verifyReport.optionalMissingCount > 0
                        ? formatBytes(verifyReport.optionalMissingBytes)
                        : "0 B"}
                    </div>
                    <div className="text-[11px] text-[#9EA4B3] tabular-nums">
                      {m.optMissingCount(formatNumber(verifyReport.optionalMissingCount))}
                    </div>
                  </div>
                </div>

                {verifyReport.optionalMissingCount > 0 && (
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-[11.5px] text-[#BFB4DA]">{m.optSafeHint}</span>
                    <button
                      onClick={() => {
                        setPriorityTab("optional");
                        setGroupFilter("all");
                      }}
                      className="px-3 py-1.5 rounded-full text-[12px] bg-[#A879FF]/20 hover:bg-[#A879FF]/30 text-[#E5DAFF] border border-[#A879FF]/35 cursor-pointer shrink-0"
                    >
                      {m.optBrowseBtn}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Download Progress */}
        {downloading && progress && (
          <div className="glass-panel rounded-2xl p-4 border-[#FFD43B]/45 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Loader2 className="w-4.5 h-4.5 text-[#FFD43B] animate-spin shrink-0" />
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-white truncate">
                    {m.downloadingNow}
                    {progress.currentFile}
                  </div>
                  <div className="text-[11.5px] text-[#9EA4B3] tabular-nums">
                    {progress.completedFiles} / {progress.totalFiles} ·{" "}
                    {formatBytes(progress.downloadedBytes)} / {formatBytes(progress.totalBytes)} ·{" "}
                    <strong className="text-[#FFD43B]">
                      {formatBytes(progress.speedBytesPerSec)}/s
                    </strong>
                  </div>
                </div>
              </div>
              <button
                onClick={() => cancelRepairDownload()}
                className="px-3.5 py-1.5 rounded-full text-[12px] bg-[#F26D7D]/15 hover:bg-[#F26D7D]/25 text-[#FDA4AF] border border-[#F26D7D]/35 flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" />
                {m.cancelDownloadBtn}
              </button>
            </div>
            <div className="h-2 rounded-full bg-black/45 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#FFD43B] to-[#38C9A4] transition-all duration-150"
                style={{ width: `${Math.max(progressPct, 2)}%` }}
              />
            </div>
          </div>
        )}

        {downloadResult && !downloading && (
          <div className="rounded-xl bg-[#38C9A4]/15 border border-[#38C9A4]/35 px-4 py-2.5 flex items-center gap-2 text-[12.5px] text-[#8DE6CE]">
            <CheckCircle2 className="w-4.5 h-4.5 text-[#38C9A4] shrink-0" />
            <span>
              {downloadResult.repairedFiles} {m.filesUnit} · {formatBytes(downloadResult.downloadedBytes)} (
              {(downloadResult.durationMs / 1000).toFixed(1)}s)
            </span>
          </div>
        )}

        {(verifyError || downloadError) && (
          <div className="rounded-xl bg-[#F26D7D]/15 border border-[#F26D7D]/40 px-4 py-2.5 flex items-start gap-2.5 text-[12.5px] text-[#FDA4AF]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{verifyError || downloadError}</span>
          </div>
        )}

        {verifyReport && verifyReport.missingFiles.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1 bg-black/35 p-1 rounded-full border border-white/[0.08]">
                <button
                  onClick={() => {
                    setPriorityTab("all");
                    setGroupFilter("all");
                  }}
                  className={`px-3 py-1 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                    priorityTab === "all"
                      ? "bg-[#FFD43B] text-[#18191D] font-bold"
                      : "text-[#A7ADB9] hover:text-white"
                  }`}
                >
                  {m.tabAllMissing} ({verifyReport.missingFiles.length})
                </button>
                <button
                  onClick={() => {
                    setPriorityTab("required");
                    setGroupFilter("all");
                  }}
                  className={`px-3 py-1 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                    priorityTab === "required"
                      ? "bg-[#F59E56] text-[#18191D] font-bold"
                      : "text-[#A7ADB9] hover:text-[#FDBA74]"
                  }`}
                >
                  {m.tabRequired} ({verifyReport.requiredMissingCount})
                </button>
                <button
                  onClick={() => {
                    setPriorityTab("optional");
                    setGroupFilter("all");
                  }}
                  className={`px-3 py-1 rounded-full text-[12px] font-medium transition-colors cursor-pointer ${
                    priorityTab === "optional"
                      ? "bg-[#A879FF] text-[#18191D] font-bold"
                      : "text-[#A7ADB9] hover:text-[#D8C4FF]"
                  }`}
                >
                  {m.tabOptional} ({verifyReport.optionalMissingCount})
                </button>
              </div>

              <div className="flex items-center gap-2 flex-1 min-w-[260px] justify-end">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-3.5 h-3.5 text-[#8E94A2] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={m.repairSearchPlaceholder}
                    className="w-full pl-8.5 pr-3 py-1.5 rounded-full bg-black/35 border border-white/[0.1] focus:border-[#FFD43B]/55 outline-none text-[12px] text-white placeholder:text-[#7A808E]"
                  />
                </div>
                <button
                  onClick={toggleAllFiltered}
                  className="px-3.5 py-1.5 rounded-full text-[12px] bg-white/[0.07] hover:bg-white/[0.13] text-white border border-white/[0.08] cursor-pointer shrink-0"
                >
                  {m.toggleAllCurrent(filteredMissing.length)}
                </button>
              </div>
            </div>

            {groups.length > 1 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  onClick={() => setGroupFilter("all")}
                  className={`px-2.5 py-0.5 rounded-full text-[11.5px] transition-colors cursor-pointer ${
                    groupFilter === "all"
                      ? "bg-white/[0.15] text-white"
                      : "bg-white/[0.04] text-[#9EA4B3] hover:bg-white/[0.08]"
                  }`}
                >
                  {m.allGroups}
                </button>
                {groups.map((g) => (
                  <button
                    key={g.label}
                    onClick={() => setGroupFilter(g.label)}
                    className={`px-2.5 py-0.5 rounded-full text-[11.5px] transition-colors cursor-pointer ${
                      groupFilter === g.label
                        ? "bg-[#FFD43B]/20 text-[#FFD43B] border border-[#FFD43B]/40"
                        : "bg-white/[0.04] text-[#9EA4B3] hover:bg-white/[0.08]"
                    }`}
                  >
                    {g.label} ({g.count} · {formatBytes(g.bytes, 1)})
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Missing Files Table */}
      <div className="flex-1 overflow-y-auto glass-card rounded-2xl border border-white/[0.08]">
        {!verifyReport ? (
          <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center p-8 space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-[#FFD43B]/12 border border-[#FFD43B]/35 flex items-center justify-center">
              <Sparkles className="w-7 h-7 text-[#FFD43B]" />
            </div>
            <div className="text-[16px] font-bold text-white">{m.repairIdleTitle}</div>
            <p className="text-[12.5px] text-[#A7ADB9] max-w-lg leading-relaxed">
              {m.repairIdleDesc}
            </p>
          </div>
        ) : filteredMissing.length === 0 ? (
          <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center p-8 space-y-2.5">
            <ShieldCheck className="w-11 h-11 text-[#38C9A4]" />
            <div className="text-[15.5px] font-bold text-[#5CE6C1]">
              {priorityTab === "required"
                ? m.repairAllReqHealthy
                : m.repairNoFilterMatch}
            </div>
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-[#1B1C22]/95 backdrop-blur-md border-b border-white/[0.08] text-[11.5px] text-[#9EA4B3]">
              <tr>
                <th className="py-2.5 pl-4 w-10">{m.colSelect}</th>
                <th className="py-2.5 px-2 w-20">{m.colPriority}</th>
                <th className="py-2.5 px-2">{m.colAssetPath}</th>
                <th className="py-2.5 px-2 w-40">{m.colCategory}</th>
                <th className="py-2.5 px-2 w-24">{m.colStatus}</th>
                <th className="py-2.5 pr-4 text-right w-28">{m.colNeedDownload}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] text-[12px]">
              {filteredMissing.slice(0, 500).map((f) => {
                const checked = selectedAssets.has(f.assetName);
                return (
                  <tr
                    key={f.assetName}
                    onClick={() => !downloading && toggleAsset(f.assetName)}
                    className={`transition-colors cursor-pointer ${
                      checked ? "bg-[#FFD43B]/[0.1]" : "hover:bg-white/[0.04]"
                    }`}
                  >
                    <td className="py-2.5 pl-4">
                      {checked ? (
                        <CheckSquare className="w-4 h-4 text-[#FFD43B]" />
                      ) : (
                        <Square className="w-4 h-4 text-[#6B717F]" />
                      )}
                    </td>
                    <td className="py-2.5 px-2">
                      {f.priority === "required" ? (
                        <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-[#F59E56]/20 text-[#FDBA74] border border-[#F59E56]/40">
                          {m.badgeRequired}
                        </span>
                      ) : (
                        <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-[#A879FF]/15 text-[#D6C2FF] border border-[#A879FF]/30">
                          {m.badgeOptional}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 max-w-[340px]">
                      <div className="font-mono text-white/92 truncate" title={f.assetName}>
                        {f.assetName}
                      </div>
                      <div className="text-[10.5px] text-[#8E94A2] truncate">
                        {f.priorityReason}
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-[#C9CDD6]">{f.groupLabel}</td>
                    <td className="py-2.5 px-2">
                      {f.status === "missing" ? (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/[0.08] text-[#D2D6E0]">
                          {m.statusMissing}
                        </span>
                      ) : (
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#F26D7D]/15 text-[#FDA4AF] border border-[#F26D7D]/30">
                          {m.statusCorrupted}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-semibold tabular-nums text-[#FFE899]">
                      {formatBytes(f.expectedSize)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {verifyReport && verifyReport.missingFiles.length > 0 && (
        <div className="shrink-0 pt-3">
          <div className="glass-panel rounded-2xl px-5 py-3 flex flex-wrap items-center justify-between gap-4">
            <div className="text-[12.5px] text-[#C9CDD6] tabular-nums flex items-center gap-3 flex-wrap">
              <span>
                <strong className="text-white">{selectedList.length}</strong> (
                {m.badgeRequired} <strong className="text-[#FDBA74]">{selectedRequiredCount}</strong> ·{" "}
                {m.badgeOptional} <strong className="text-[#D6C2FF]">{selectedOptionalCount}</strong>)
              </span>
              <span className="text-white/20">|</span>
              <strong className="text-[18px] gold-gradient-text">
                {formatBytes(selectedBytes)}
              </strong>
            </div>
            <div className="flex items-center gap-2.5">
              {verifyReport.requiredMissingCount > 0 && !downloading && (
                <button
                  onClick={selectOnlyRequired}
                  className="px-3.5 py-2 rounded-full text-[12px] bg-[#F59E56]/15 hover:bg-[#F59E56]/25 text-[#FDBA74] border border-[#F59E56]/35 cursor-pointer"
                >
                  {m.selectOnlyRequiredBtn(verifyReport.requiredMissingCount)}
                </button>
              )}
              {selectedList.length > 0 && !downloading && (
                <button
                  onClick={() => setSelectedAssets(new Set())}
                  className="px-3.5 py-2 rounded-full text-[12px] bg-white/[0.07] hover:bg-white/[0.13] text-white cursor-pointer"
                >
                  {m.clearSelection}
                </button>
              )}
              <button
                disabled={
                  selectedList.length === 0 ||
                  downloading ||
                  report.installation.isGameRunning
                }
                onClick={() => startDownload()}
                className="gold-btn px-5 py-2 text-[13px] font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <CloudDownload className="w-4 h-4" />
                {report.installation.isGameRunning
                  ? m.closeGameFirst
                  : downloading
                  ? m.repairingBtn
                  : m.startRepairBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
