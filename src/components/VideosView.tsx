import { useEffect, useMemo, useState } from "react";
import {
  Search,
  Film,
  CheckSquare,
  Square,
  Trash2,
  UserCheck,
  ExternalLink,
} from "lucide-react";
import type { AnalysisReport, CleanupTarget } from "../types";
import { formatBytes, formatNumber } from "../utils/format";
import { openInExplorer } from "../api";
import { useI18n } from "../i18n";

interface VideosViewProps {
  report: AnalysisReport;
  onQuickCleanTargets: (targets: CleanupTarget[]) => void;
}

export function VideosView({ report, onQuickCleanTargets }: VideosViewProps) {
  const { m } = useI18n();
  const [search, setSearch] = useState("");
  const [genderFilter, setGenderFilter] = useState<"all" | "boy" | "girl" | "shared">("all");
  const [regionFilter, setRegionFilter] = useState<string>("all");
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());

  useEffect(() => {
    setSearch("");
    setGenderFilter("all");
    setRegionFilter("all");
    setSelectedPaths(new Set());
  }, [report.installation.path]);

  const gInfo = m.games[report.installation.gameKind];

  const regions = useMemo(() => {
    const set = new Set<string>();
    report.videos.forEach((v) => set.add(v.regionTag));
    return ["all", ...Array.from(set)];
  }, [report.videos]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return report.videos.filter((v) => {
      if (genderFilter !== "all" && v.gender !== genderFilter) return false;
      if (regionFilter !== "all" && v.regionTag !== regionFilter) return false;
      if (
        q &&
        !v.fileName.toLowerCase().includes(q) &&
        !v.regionTag.toLowerCase().includes(q) &&
        !v.questType.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [report.videos, search, genderFilter, regionFilter]);

  const togglePath = (p: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(p)) next.delete(p);
      else next.add(p);
      return next;
    });
  };

  const selectOppositeGender = (myProtagonist: "boy" | "girl") => {
    const targetGender = myProtagonist === "boy" ? "girl" : "boy";
    setGenderFilter(targetGender);
    const next = new Set<string>();
    report.videos.forEach((v) => {
      if (v.gender === targetGender) next.add(v.fullPath);
    });
    setSelectedPaths(next);
  };

  const toggleAllFiltered = () => {
    const allSelected =
      filtered.length > 0 && filtered.every((v) => selectedPaths.has(v.fullPath));
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        filtered.forEach((v) => next.delete(v.fullPath));
      } else {
        filtered.forEach((v) => next.add(v.fullPath));
      }
      return next;
    });
  };

  const selectedList = useMemo(
    () => report.videos.filter((v) => selectedPaths.has(v.fullPath)),
    [report.videos, selectedPaths]
  );
  const selectedBytes = selectedList.reduce((sum, v) => sum + v.sizeBytes, 0);
  const totalVideoBytes =
    report.videoBoyBytes + report.videoGirlBytes + report.videoSharedBytes;

  return (
    <div className="flex flex-col h-full">
      <div className="shrink-0 space-y-3 pb-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-bold text-white">
              {m.videosTitle(gInfo.name)}
            </h2>
            <p className="text-[12.5px] text-[#A7ADB9] mt-0.5">
              {m.videosSub(formatNumber(report.videos.length))}{" "}
              <strong className="text-[#FFD43B] tabular-nums">
                {formatBytes(totalVideoBytes)}
              </strong>
            </p>
          </div>

          {(report.videoBoyCount > 0 || report.videoGirlCount > 0) && (
            <div className="flex items-center gap-2 flex-wrap">
              <button
                onClick={() => selectOppositeGender("boy")}
                className="px-3.5 py-2 rounded-full text-[12px] font-semibold bg-[#FFD43B]/15 hover:bg-[#FFD43B]/25 text-[#FFE899] border border-[#FFD43B]/35 flex items-center gap-1.5 cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5" />
                {m.pickBoyCleanGirl(gInfo.boy, gInfo.girl, formatBytes(report.videoGirlBytes))}
              </button>
              <button
                onClick={() => selectOppositeGender("girl")}
                className="px-3.5 py-2 rounded-full text-[12px] font-semibold bg-[#A879FF]/15 hover:bg-[#A879FF]/25 text-[#D8C4FF] border border-[#A879FF]/35 flex items-center gap-1.5 cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5" />
                {m.pickGirlCleanBoy(gInfo.girl, gInfo.boy, formatBytes(report.videoBoyBytes))}
              </button>
            </div>
          )}
        </div>

        {/* Search & Filter Row */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-[#8E94A2] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={m.videoSearchPlaceholder}
              className="w-full pl-9 pr-3 py-2 rounded-full bg-black/35 border border-white/[0.1] focus:border-[#FFD43B]/55 outline-none text-[12.5px] text-white placeholder:text-[#7A808E]"
            />
          </div>

          <div className="flex items-center gap-1 bg-black/35 p-1 rounded-full border border-white/[0.08]">
            {(
              [
                ["all", m.filterAll],
                ["boy", `${gInfo.boy} (${report.videoBoyCount})`],
                ["girl", `${gInfo.girl} (${report.videoGirlCount})`],
                ["shared", `${m.sharedTag} (${report.videoSharedCount})`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setGenderFilter(k)}
                className={`px-2.5 py-1 rounded-full text-[12px] transition-colors cursor-pointer ${
                  genderFilter === k
                    ? "bg-[#FFD43B] text-[#18191D] font-bold"
                    : "text-[#A7ADB9] hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <select
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value)}
            className="px-3.5 py-2 rounded-full bg-black/40 border border-white/[0.1] text-[12px] text-white outline-none cursor-pointer"
          >
            {regions.map((r) => (
              <option key={r} value={r} className="bg-[#1E1F23]">
                {r === "all" ? m.videoAllCats : r}
              </option>
            ))}
          </select>

          <button
            onClick={toggleAllFiltered}
            className="px-3.5 py-2 rounded-full text-[12px] bg-white/[0.07] hover:bg-white/[0.13] text-white border border-white/[0.08] cursor-pointer"
          >
            {m.toggleAllCurrent(filtered.length)}
          </button>
        </div>
      </div>

      {/* Video Table */}
      <div className="flex-1 overflow-y-auto glass-card rounded-2xl border border-white/[0.08]">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 bg-[#1B1C22]/95 backdrop-blur-md border-b border-white/[0.08] text-[11.5px] text-[#9EA4B3]">
            <tr>
              <th className="py-2.5 pl-4 w-10">{m.colSelect}</th>
              <th className="py-2.5 px-2">{m.colVideoName}</th>
              <th className="py-2.5 px-2 w-28">{m.colProtagonist}</th>
              <th className="py-2.5 px-2 w-36">{m.colCategory}</th>
              <th className="py-2.5 px-2 w-32">{m.colType}</th>
              <th className="py-2.5 px-3 text-right w-28">{m.colSize}</th>
              <th className="py-2.5 pr-4 text-right w-16">{m.colLocate}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05] text-[12.5px]">
            {filtered.slice(0, 500).map((v) => {
              const checked = selectedPaths.has(v.fullPath);
              return (
                <tr
                  key={v.fullPath}
                  onClick={() => togglePath(v.fullPath)}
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
                  <td
                    className="py-2.5 px-2 font-mono text-white/92 truncate max-w-[300px]"
                    title={v.fileName}
                  >
                    <div className="flex items-center gap-2">
                      <Film className="w-3.5 h-3.5 text-[#CBB0FF] shrink-0" />
                      <span className="truncate">{v.fileName}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-2">
                    {v.gender === "boy" ? (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#4F8EF7]/15 text-[#93C5FD] border border-[#4F8EF7]/30">
                        {gInfo.boy}
                      </span>
                    ) : v.gender === "girl" ? (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#A879FF]/15 text-[#D8C4FF] border border-[#A879FF]/30">
                        {gInfo.girl}
                      </span>
                    ) : (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/[0.07] text-[#B4BAC6]">
                        {m.sharedTag}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-2 text-[#D2D6E0]">{v.regionTag}</td>
                  <td className="py-2.5 px-2 text-[#9EA4B3]">{v.questType}</td>
                  <td className="py-2.5 px-3 text-right font-semibold tabular-nums text-[#FFE899]">
                    {formatBytes(v.sizeBytes)}
                  </td>
                  <td
                    className="py-2.5 pr-4 text-right"
                    onClick={(e) => {
                      e.stopPropagation();
                      openInExplorer(v.fullPath, false);
                    }}
                  >
                    <button className="text-[#9EA4B3] hover:text-[#FFD43B] p-1 cursor-pointer">
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Bottom Action Bar */}
      <div className="shrink-0 pt-3">
        <div className="glass-panel rounded-2xl px-5 py-3 flex items-center justify-between gap-4">
          <div className="text-[13px] text-[#C9CDD6] tabular-nums">
            {m.selectedVideosBar(selectedList.length)}{" "}
            <strong className="text-[18px] gold-gradient-text ml-1">
              {formatBytes(selectedBytes)}
            </strong>
          </div>
          <div className="flex items-center gap-2.5">
            {selectedList.length > 0 && (
              <button
                onClick={() => setSelectedPaths(new Set())}
                className="px-3.5 py-2 rounded-full text-[12px] bg-white/[0.07] hover:bg-white/[0.13] text-white cursor-pointer"
              >
                {m.clearSelection}
              </button>
            )}
            <button
              disabled={selectedList.length === 0 || report.installation.isGameRunning}
              onClick={() =>
                onQuickCleanTargets([
                  {
                    id: "video:custom_selection",
                    title: `${m.navVideos} (${selectedList.length})`,
                    paths: selectedList.map((v) => v.fullPath),
                  },
                ])
              }
              className="gold-btn px-5 py-2 text-[13px] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              {m.cleanSelectedVideos}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
