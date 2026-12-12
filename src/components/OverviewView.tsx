import {
  HardDrive,
  ShieldCheck,
  Sparkles,
  Zap,
  Lock,
  SlidersHorizontal,
  ArrowRight,
  ExternalLink,
  UserCheck,
  Play,
} from "lucide-react";
import type { AnalysisReport, NavTab, ServerChannel } from "../types";
import { formatBytes, formatNumber, formatPercent } from "../utils/format";
import { GAME_THEMES } from "../utils/theme";
import { openInExplorer } from "../api";
import { ServerSwitcher } from "./ServerSwitcher";
import { useI18n } from "../i18n";

interface OverviewViewProps {
  report: AnalysisReport;
  selectedServer: ServerChannel;
  onChangeServer: (server: ServerChannel) => void;
  onApplyPreset: (preset: "safe" | "boy" | "girl") => void;
  onNavigate: (tab: NavTab) => void;
}

export function OverviewView({
  report,
  selectedServer,
  onChangeServer,
  onApplyPreset,
  onNavigate,
}: OverviewViewProps) {
  const { m } = useI18n();
  const { installation } = report;
  const theme = GAME_THEMES[installation.gameKind];
  const gInfo = m.games[installation.gameKind];
  const srvInfo = m.servers[selectedServer];

  const diskUsedBytes =
    installation.diskTotalBytes - installation.diskAvailableBytes;
  const diskUsedPct =
    installation.diskTotalBytes > 0
      ? (diskUsedBytes / installation.diskTotalBytes) * 100
      : 0;
  const gameDiskPct =
    installation.diskTotalBytes > 0
      ? (report.totalSizeBytes / installation.diskTotalBytes) * 100
      : 0;

  return (
    <div className="space-y-5 pb-8">
      {/* HoYoPlay Hero Header Card */}
      <div className="glass-panel rounded-2xl p-6 relative overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-[11.5px] font-bold bg-[#FFD43B]/15 text-[#FFD43B] border border-[#FFD43B]/35">
                {gInfo.name} · {srvInfo.label}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11.5px] font-mono bg-white/[0.08] text-white/90 border border-white/[0.1]">
                {m.versionPrefix} {installation.version}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11.5px] bg-[#38C9A4]/15 text-[#5CE6C1] border border-[#38C9A4]/30 flex items-center gap-1">
                <Zap className="w-3 h-3" />
                {m.scanCost(report.scanDurationMs)}
              </span>
            </div>

            <h2 className="text-[23px] font-bold text-white tracking-tight drop-shadow-sm">
              {m.overviewTitle(gInfo.name)}
            </h2>

            <div className="flex items-center gap-2.5 text-[12.5px] text-[#B4BAC6] flex-wrap">
              <span className="font-mono text-white/80">{installation.path}</span>
              <button
                onClick={() => openInExplorer(installation.path, true)}
                className="inline-flex items-center gap-1 text-[#FFD43B] hover:text-[#FFE899] transition-colors cursor-pointer font-medium"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {m.openFolder}
              </button>
            </div>
          </div>

          {/* Right Quick Action & Active Voice */}
          <div className="flex flex-col items-end gap-2.5">
            <button
              onClick={() => onApplyPreset("safe")}
              className="gold-btn px-5 py-2.5 text-[13.5px] font-bold flex items-center gap-2.5 cursor-pointer"
            >
              <span className="w-5 h-5 rounded-full bg-[#18191D] text-[#FFD43B] flex items-center justify-center">
                <Play className="w-2.5 h-2.5 fill-current ml-0.5" />
              </span>
              <span>{m.navCleaner}</span>
            </button>

            <div className="text-right text-[12px] text-[#A7ADB9]">
              {m.activeVoiceTitle}：
              <strong className="text-white ml-1">
                {installation.activeVoiceLang
                  ? m.activeVoiceProtected(installation.activeVoiceLang)
                  : m.activeVoiceUnknown}
              </strong>
              <span className="mx-2 text-white/20">|</span>
              <span className="tabular-nums">
                {m.indexedFiles(formatNumber(report.totalFileCount))}
              </span>
            </div>
          </div>
        </div>

        {/* Per-Game Server Switcher */}
        <div className="mt-4 pt-3.5 border-t border-white/[0.07]">
          <ServerSwitcher
            gameName={gInfo.name}
            detectedServer={installation.detectedServer}
            selectedServer={selectedServer}
            compact
            onChange={onChangeServer}
          />
        </div>

        {/* Disk Usage Bar */}
        {installation.diskTotalBytes > 0 && (
          <div className="mt-4 pt-3.5 border-t border-white/[0.07]">
            <div className="flex items-center justify-between text-[12px] mb-1.5">
              <span className="text-[#B4BAC6] flex items-center gap-1.5">
                <HardDrive className="w-3.5 h-3.5 text-[#FFD43B]" />
                {m.diskUsageTitle(gInfo.name, gameDiskPct.toFixed(1))}
              </span>
              <span className="tabular-nums text-white/85">
                {m.diskFree}{" "}
                <strong className="text-[#5CE6C1]">
                  {formatBytes(installation.diskAvailableBytes)}
                </strong>{" "}
                / {formatBytes(installation.diskTotalBytes)}
              </span>
            </div>
            <div className="h-2 rounded-full bg-black/45 overflow-hidden flex border border-white/[0.07]">
              <div
                className="h-full transition-all duration-500"
                style={{
                  width: `${Math.min(gameDiskPct, 100)}%`,
                  background: `linear-gradient(90deg, #FFD43B, ${theme.secondaryHex})`,
                }}
              />
              <div
                className="h-full bg-white/20 transition-all duration-500"
                style={{
                  width: `${Math.max(0, Math.min(diskUsedPct - gameDiskPct, 100 - gameDiskPct))}%`,
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* 4 KPI Stat Cards */}
      <div className="grid grid-cols-4 gap-4">
        <div className="glass-card rounded-2xl p-4.5">
          <div className="text-[12px] text-[#A7ADB9] mb-1.5">{m.kpiTotalSpace}</div>
          <div className="text-[26px] font-bold tabular-nums text-white tracking-tight">
            {formatBytes(report.totalSizeBytes)}
          </div>
          <div className="text-[11.5px] text-[#8E94A2] mt-1 tabular-nums">
            {m.kpiTotalSub(formatNumber(report.totalFileCount))}
          </div>
        </div>

        <button
          onClick={() => onApplyPreset("safe")}
          className="glass-card rounded-2xl p-4.5 text-left border-[#38C9A4]/30 hover:border-[#38C9A4]/60 transition-all group cursor-pointer"
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[12px] text-[#5CE6C1] font-medium flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              {m.kpiSafeReclaim}
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-[#38C9A4] group-hover:translate-x-0.5 transition-transform" />
          </div>
          <div className="text-[26px] font-bold tabular-nums text-[#5CE6C1] tracking-tight">
            {formatBytes(report.safeReclaimableBytes)}
          </div>
          <div className="text-[11.5px] text-[#8CC5B7] mt-1">{m.kpiSafeSub}</div>
        </button>

        <button
          onClick={() => onNavigate("videos")}
          className="glass-card rounded-2xl p-4.5 text-left border-[#FFD43B]/28 hover:border-[#FFD43B]/60 transition-all group cursor-pointer"
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[12px] text-[#FFD43B] font-medium flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              {m.kpiOptReclaim}
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-[#FFD43B] group-hover:translate-x-0.5 transition-transform" />
          </div>
          <div className="text-[26px] font-bold tabular-nums text-[#FFE899] tracking-tight">
            {formatBytes(report.optionalReclaimableBytes)}
          </div>
          <div className="text-[11.5px] text-[#C5B98F] mt-1">{m.kpiOptSub}</div>
        </button>

        <button
          onClick={() => onNavigate("cleaner")}
          className="glass-card rounded-2xl p-4.5 text-left border-[#F59E56]/25 hover:border-[#F59E56]/55 transition-all group cursor-pointer"
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[12px] text-[#FDBA74] font-medium flex items-center gap-1">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {m.kpiMaxReclaim}
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-[#F59E56] group-hover:translate-x-0.5 transition-transform" />
          </div>
          <div className="text-[26px] font-bold tabular-nums text-[#FDBA74] tracking-tight">
            {formatBytes(
              report.safeReclaimableBytes +
                report.optionalReclaimableBytes +
                report.advancedReclaimableBytes
            )}
          </div>
          <div className="text-[11.5px] text-[#C2A085] mt-1">{m.kpiMaxSub}</div>
        </button>
      </div>

      {/* Quick Smart Action Presets */}
      <div className="glass-panel rounded-2xl p-5">
        <div className="mb-3.5">
          <h3 className="text-[15px] font-semibold text-white flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#FFD43B]" />
            {m.quickPresetTitle(gInfo.name)}
          </h3>
          <p className="text-[12px] text-[#9EA4B3] mt-0.5">{m.quickPresetSub}</p>
        </div>
        <div className="grid grid-cols-3 gap-3.5">
          <button
            onClick={() => onApplyPreset("safe")}
            className="p-4 rounded-xl bg-[#38C9A4]/[0.08] hover:bg-[#38C9A4]/[0.15] border border-[#38C9A4]/25 hover:border-[#38C9A4]/50 text-left transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13.5px] font-semibold text-[#5CE6C1]">
                {m.presetSafeTitle}
              </span>
              <span className="text-[12px] font-bold tabular-nums text-[#5CE6C1] shrink-0">
                {formatBytes(report.safeReclaimableBytes)}
              </span>
            </div>
            <p className="text-[11.5px] text-[#A2BAB4] mt-1.5 leading-relaxed">
              {m.presetSafeDesc}
            </p>
          </button>

          <button
            onClick={() => onApplyPreset("boy")}
            className="p-4 rounded-xl bg-[#FFD43B]/[0.07] hover:bg-[#FFD43B]/[0.14] border border-[#FFD43B]/25 hover:border-[#FFD43B]/50 text-left transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13.5px] font-semibold text-[#FFE899]">
                {m.presetBoyTitle(gInfo.boy)}
              </span>
              <span className="text-[12px] font-bold tabular-nums text-[#FFD43B] shrink-0">
                {formatBytes(report.safeReclaimableBytes + report.videoGirlBytes)}
              </span>
            </div>
            <p className="text-[11.5px] text-[#BCB59D] mt-1.5 leading-relaxed">
              {m.presetBoyDesc(report.videoGirlCount, gInfo.girl, formatBytes(report.videoGirlBytes))}
            </p>
          </button>

          <button
            onClick={() => onApplyPreset("girl")}
            className="p-4 rounded-xl bg-[#A879FF]/[0.08] hover:bg-[#A879FF]/[0.15] border border-[#A879FF]/25 hover:border-[#A879FF]/50 text-left transition-all cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[13.5px] font-semibold text-[#D6C2FF]">
                {m.presetGirlTitle(gInfo.girl)}
              </span>
              <span className="text-[12px] font-bold tabular-nums text-[#CBB0FF] shrink-0">
                {formatBytes(report.safeReclaimableBytes + report.videoBoyBytes)}
              </span>
            </div>
            <p className="text-[11.5px] text-[#B0A7C7] mt-1.5 leading-relaxed">
              {m.presetGirlDesc(report.videoBoyCount, gInfo.boy, formatBytes(report.videoBoyBytes))}
            </p>
          </button>
        </div>
      </div>

      {/* Visual Resource Structure Breakdown */}
      <div className="glass-panel rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-[15px] font-semibold text-white">{m.breakdownTitle}</h3>
            <p className="text-[12px] text-[#9EA4B3] mt-0.5">{theme.worldSubtitle}</p>
          </div>
          <button
            onClick={() => onNavigate("explorer")}
            className="text-[12px] text-[#FFD43B] hover:text-[#FFE899] flex items-center gap-1 cursor-pointer font-medium"
          >
            {m.viewFullExplorer}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Segmented Proportional Bar */}
        <div className="h-4 rounded-full bg-black/45 overflow-hidden flex gap-[2px] p-[2px] border border-white/[0.08]">
          {report.storageSlices.map((slice) => {
            const pct = (slice.sizeBytes / Math.max(report.totalSizeBytes, 1)) * 100;
            if (pct < 0.25) return null;
            return (
              <div
                key={slice.id}
                style={{ width: `${pct}%`, backgroundColor: slice.color }}
                className="h-full first:rounded-l-full last:rounded-r-full transition-all duration-300 hover:brightness-115"
                title={`${slice.label}: ${formatBytes(slice.sizeBytes)} (${pct.toFixed(1)}%)`}
              />
            );
          })}
        </div>

        {/* Breakdown Cards Grid */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          {report.storageSlices.map((slice) => {
            const pct = formatPercent(slice.sizeBytes, report.totalSizeBytes);
            return (
              <div
                key={slice.id}
                className="rounded-xl bg-black/28 border border-white/[0.07] hover:border-white/[0.16] p-3.5 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: slice.color }}
                    />
                    <span className="text-[13px] font-semibold text-white/92 truncate">
                      {slice.label}
                    </span>
                  </div>
                  <span
                    className={`shrink-0 text-[10.5px] px-2 py-0.5 rounded-full flex items-center gap-1 ${
                      slice.protected
                        ? "bg-[#4F8EF7]/15 text-[#93C5FD] border border-[#4F8EF7]/25"
                        : "bg-[#38C9A4]/15 text-[#5CE6C1] border border-[#38C9A4]/25"
                    }`}
                  >
                    {slice.protected ? (
                      <>
                        <Lock className="w-2.5 h-2.5" /> {m.badgeProtected}
                      </>
                    ) : (
                      m.badgeManageable
                    )}
                  </span>
                </div>
                <div className="mt-2.5 flex items-baseline justify-between">
                  <span className="text-[18px] font-bold tabular-nums text-white">
                    {formatBytes(slice.sizeBytes)}
                  </span>
                  <span className="text-[12px] tabular-nums text-[#9EA4B3]">
                    {pct} · {formatNumber(slice.fileCount)} {m.filesUnit}
                  </span>
                </div>
                <p className="text-[11.5px] text-[#8E94A2] mt-1.5 leading-relaxed">
                  {slice.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
