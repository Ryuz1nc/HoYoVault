import { useState } from "react";
import {
  CheckSquare,
  Square,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  ShieldCheck,
  Info,
  Trash2,
  RotateCcw,
  ExternalLink,
} from "lucide-react";
import type { AnalysisReport, CleanupItem, SafetyTier } from "../types";
import { formatBytes, formatNumber, TIER_META } from "../utils/format";
import { openInExplorer } from "../api";
import { useI18n } from "../i18n";

interface CleanerViewProps {
  report: AnalysisReport;
  selectedIds: Set<string>;
  onToggleId: (id: string) => void;
  onSelectTier: (tier: SafetyTier, select: boolean) => void;
  onClearAll: () => void;
  useRecycleBin: boolean;
  onToggleRecycleBin: (val: boolean) => void;
  onRequestCleanup: () => void;
}

export function CleanerView({
  report,
  selectedIds,
  onToggleId,
  onSelectTier,
  onClearAll,
  useRecycleBin,
  onToggleRecycleBin,
  onRequestCleanup,
}: CleanerViewProps) {
  const { m } = useI18n();
  const [filter, setFilter] = useState<"all" | SafetyTier>("all");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const gInfo = m.games[report.installation.gameKind];

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const filteredItems =
    filter === "all"
      ? report.cleanupItems
      : report.cleanupItems.filter((i) => i.safetyTier === filter);

  const selectedItems = report.cleanupItems.filter((i) => selectedIds.has(i.id));
  const selectedBytes = selectedItems.reduce((sum, i) => sum + i.sizeBytes, 0);
  const selectedFiles = selectedItems.reduce((sum, i) => sum + i.fileCount, 0);

  const bothGendersSelected =
    selectedIds.has("video_gender:boy") && selectedIds.has("video_gender:girl");

  const filterTabs: Array<{ id: "all" | SafetyTier; label: string; count: number }> = [
    { id: "all", label: m.filterAll, count: report.cleanupItems.length },
    {
      id: "safe",
      label: m.tiers.safe.shortLabel,
      count: report.cleanupItems.filter((i) => i.safetyTier === "safe").length,
    },
    {
      id: "optional",
      label: m.tiers.optional.shortLabel,
      count: report.cleanupItems.filter((i) => i.safetyTier === "optional").length,
    },
    {
      id: "advanced",
      label: m.tiers.advanced.shortLabel,
      count: report.cleanupItems.filter((i) => i.safetyTier === "advanced").length,
    },
    {
      id: "caution",
      label: m.tiers.caution.shortLabel,
      count: report.cleanupItems.filter((i) => i.safetyTier === "caution").length,
    },
  ];

  const renderItemCard = (item: CleanupItem) => {
    const checked = selectedIds.has(item.id);
    const expanded = expandedIds.has(item.id);
    const meta = TIER_META[item.safetyTier];
    const tierLocalized = m.tiers[item.safetyTier];

    return (
      <div
        key={item.id}
        className={`rounded-2xl p-4 transition-all duration-150 border ${
          checked
            ? "bg-[#24262E]/92 border-[#FFD43B]/55 shadow-[0_6px_22px_rgba(0,0,0,0.35)]"
            : `glass-card ${meta.borderClass}`
        }`}
      >
        <div className="flex items-start gap-3.5">
          <button
            onClick={() => onToggleId(item.id)}
            className="mt-0.5 shrink-0 text-[#FFD43B] hover:scale-105 transition-transform cursor-pointer"
          >
            {checked ? (
              <CheckSquare className="w-5 h-5 text-[#FFD43B]" />
            ) : (
              <Square className="w-5 h-5 text-[#757B8A]" />
            )}
          </button>

          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  onClick={() => onToggleId(item.id)}
                  className="text-[14.5px] font-semibold text-white text-left hover:text-[#FFE899] cursor-pointer"
                >
                  {item.title}
                </button>
                <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium ${meta.badgeClass}`}>
                  {tierLocalized.label}
                </span>
              </div>

              <div className="text-right shrink-0">
                <div className={`text-[17px] font-bold tabular-nums ${meta.accentText}`}>
                  {formatBytes(item.sizeBytes)}
                </div>
                <div className="text-[11px] text-[#8E94A2] tabular-nums">
                  {formatNumber(item.fileCount)} {m.filesUnit}
                </div>
              </div>
            </div>

            <p className="text-[12.5px] text-[#A7ADB9] mt-1">{item.subtitle}</p>

            <div className="mt-2.5 grid grid-cols-1 md:grid-cols-2 gap-2 text-[11.5px]">
              <div className="rounded-lg bg-black/28 px-3 py-2 border border-white/[0.05] flex items-start gap-2">
                <ShieldCheck className="w-3.5 h-3.5 text-[#38C9A4] shrink-0 mt-0.5" />
                <span className="text-[#CDD2DC] leading-relaxed">
                  <strong className="text-white">{m.gameplayImpact}</strong>
                  {item.impactNote}
                </span>
              </div>
              <div className="rounded-lg bg-black/28 px-3 py-2 border border-white/[0.05] flex items-start gap-2">
                <Info className="w-3.5 h-3.5 text-[#7CA8FF] shrink-0 mt-0.5" />
                <span className="text-[#BEC4D0] leading-relaxed">
                  <strong className="text-white">{m.updateIntegrity}</strong>
                  {item.updateNote}
                </span>
              </div>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                {item.tags.map((t) => (
                  <span
                    key={t}
                    className="text-[10.5px] px-2 py-0.5 rounded-full bg-white/[0.06] text-[#B4BAC6]"
                  >
                    #{t}
                  </span>
                ))}
              </div>
              <button
                onClick={() => toggleExpand(item.id)}
                className="text-[11.5px] text-[#A7ADB9] hover:text-[#FFD43B] flex items-center gap-1 cursor-pointer"
              >
                {expanded ? m.collapsePaths : m.expandPaths(item.paths.length)}
                {expanded ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {expanded && (
              <div className="mt-2.5 rounded-xl bg-black/45 border border-white/[0.07] p-3 max-h-44 overflow-y-auto space-y-1.5">
                {item.paths.slice(0, 60).map((p) => (
                  <div
                    key={p}
                    className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#A7ADB9] hover:text-white"
                  >
                    <span className="truncate" title={p}>
                      {p}
                    </span>
                    <button
                      onClick={() => openInExplorer(p, false)}
                      className="shrink-0 text-[#FFD43B] hover:underline flex items-center gap-0.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3 h-3" />
                      {m.locateItem}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col h-full">
      <div className="shrink-0 space-y-3 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-bold text-white">{m.cleanerTitle}</h2>
            <p className="text-[12.5px] text-[#A7ADB9] mt-0.5">{m.cleanerSub}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => onSelectTier("safe", true)}
              className="px-3.5 py-1.5 rounded-full text-[12px] font-medium bg-[#38C9A4]/15 hover:bg-[#38C9A4]/25 text-[#5CE6C1] border border-[#38C9A4]/30 transition-colors cursor-pointer"
            >
              {m.selectAllSafe}
            </button>
            <button
              onClick={onClearAll}
              className="px-3.5 py-1.5 rounded-full text-[12px] font-medium bg-white/[0.07] hover:bg-white/[0.13] text-white/90 border border-white/[0.08] transition-colors cursor-pointer"
            >
              {m.clearAllChecks}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {filterTabs.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                  active
                    ? "bg-[#FFD43B] text-[#18191D] font-bold"
                    : "bg-white/[0.06] text-[#B4BAC6] hover:bg-white/[0.11] hover:text-white"
                }`}
              >
                <span>{tab.label}</span>
                <span className="text-[11px] opacity-80 tabular-nums">
                  ({tab.count})
                </span>
              </button>
            );
          })}
        </div>

        {bothGendersSelected && (
          <div className="rounded-xl bg-[#F59E56]/15 border border-[#F59E56]/40 px-4 py-2.5 flex items-center gap-2.5 text-[12.5px] text-[#FDBA74]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{m.bothGenderWarn(gInfo.boy, gInfo.girl)}</span>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto space-y-3 pr-1 pb-4">
        {filteredItems.length === 0 ? (
          <div className="glass-card rounded-2xl p-12 text-center">
            <ShieldCheck className="w-10 h-10 text-[#38C9A4] mx-auto mb-3" />
            <div className="text-[15px] font-semibold text-white">
              {m.emptyCleanTitle}
            </div>
            <p className="text-[12.5px] text-[#9EA4B3] mt-1">{m.emptyCleanSub}</p>
          </div>
        ) : (
          filteredItems.map(renderItemCard)
        )}
      </div>

      {/* HoYoPlay Sticky Bottom Action Bar */}
      <div className="shrink-0 pt-3">
        <div className="glass-panel rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-5">
            <div>
              <div className="text-[11.5px] text-[#9EA4B3]">{m.selectedReclaimLabel}</div>
              <div className="text-[22px] font-bold tabular-nums gold-gradient-text leading-tight">
                {formatBytes(selectedBytes)}
              </div>
            </div>
            <div className="h-8 w-px bg-white/10" />
            <div className="text-[12px] text-[#B4BAC6] tabular-nums">
              {m.selectedStats(selectedItems.length, formatNumber(selectedFiles))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center rounded-full bg-black/40 p-1 border border-white/[0.08]">
              <button
                onClick={() => onToggleRecycleBin(true)}
                className={`px-3 py-1.5 rounded-full text-[12px] font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
                  useRecycleBin
                    ? "bg-[#38C9A4]/20 text-[#5CE6C1] border border-[#38C9A4]/35"
                    : "text-[#9EA4B3] hover:text-white"
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {m.modeRecycleBin}
              </button>
              <button
                onClick={() => onToggleRecycleBin(false)}
                className={`px-3 py-1.5 rounded-full text-[12px] font-medium flex items-center gap-1.5 transition-all cursor-pointer ${
                  !useRecycleBin
                    ? "bg-[#F26D7D]/20 text-[#FDA4AF] border border-[#F26D7D]/35"
                    : "text-[#9EA4B3] hover:text-white"
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                {m.modePermanent}
              </button>
            </div>

            <button
              onClick={onRequestCleanup}
              disabled={selectedItems.length === 0 || report.installation.isGameRunning}
              className="gold-btn px-6 py-2.5 text-[13.5px] font-bold flex items-center gap-2 transition-all cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              {report.installation.isGameRunning
                ? m.closeGameFirst
                : m.previewAndClean}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
