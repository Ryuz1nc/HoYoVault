import { History, RotateCcw, Trash2, CheckCircle2 } from "lucide-react";
import type { CleanupHistoryEntry } from "../types";
import { formatBytes } from "../utils/format";
import { useI18n } from "../i18n";

interface HistoryViewProps {
  history: CleanupHistoryEntry[];
}

export function HistoryView({ history }: HistoryViewProps) {
  const { m } = useI18n();
  const totalSaved = history.reduce((sum, h) => sum + h.freedBytes, 0);

  return (
    <div className="space-y-5 pb-8">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-[20px] font-bold text-white">{m.historyTitle}</h2>
          <p className="text-[12.5px] text-[#A7ADB9] mt-0.5">{m.historySub}</p>
        </div>
        <div className="text-right">
          <div className="text-[11.5px] text-[#9EA4B3]">{m.historyTotalSaved}</div>
          <div className="text-[20px] font-bold tabular-nums text-[#5CE6C1]">
            {formatBytes(totalSaved)}
          </div>
        </div>
      </div>

      {history.length === 0 ? (
        <div className="glass-card rounded-2xl p-14 text-center">
          <History className="w-10 h-10 text-[#757B8A] mx-auto mb-3" />
          <div className="text-[15px] font-semibold text-white">
            {m.historyEmptyTitle}
          </div>
          <p className="text-[12.5px] text-[#9EA4B3] mt-1">{m.historyEmptySub}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {history.map((entry, idx) => (
            <div key={`${entry.timestamp}-${idx}`} className="glass-card rounded-2xl p-4.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-[#38C9A4]" />
                  <span className="text-[11.5px] px-2.5 py-0.5 rounded-full bg-[#FFD43B]/15 text-[#FFD43B] font-medium">
                    {entry.gameName || "HoYoverse"}
                  </span>
                  <span className="text-[13px] font-mono text-[#D2D6E0]">
                    {entry.timestamp}
                  </span>
                  <span
                    className={`text-[11px] px-2 py-0.5 rounded-full flex items-center gap-1 ${
                      entry.useRecycleBin
                        ? "bg-[#38C9A4]/15 text-[#5CE6C1]"
                        : "bg-[#F26D7D]/15 text-[#FDA4AF]"
                    }`}
                  >
                    {entry.useRecycleBin ? (
                      <>
                        <RotateCcw className="w-3 h-3" /> {m.modeRecycleBin}
                      </>
                    ) : (
                      <>
                        <Trash2 className="w-3 h-3" /> {m.modePermanent}
                      </>
                    )}
                  </span>
                </div>
                <div className="text-[17px] font-bold tabular-nums text-[#5CE6C1]">
                  +{formatBytes(entry.freedBytes)}
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {entry.itemTitles.map((t, i) => (
                  <span
                    key={i}
                    className="text-[11.5px] px-2.5 py-0.5 rounded-full bg-white/[0.06] text-white/90"
                  >
                    {t}
                  </span>
                ))}
              </div>
              <div className="mt-2 text-[11px] font-mono text-[#8E94A2]">
                {entry.gamePath} · {entry.deletedPaths} {m.filesUnit}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
