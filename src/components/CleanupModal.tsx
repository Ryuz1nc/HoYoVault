import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import type {
  CleanupProgressEvent,
  CleanupResult,
  CleanupTarget,
} from "../types";
import { formatBytes } from "../utils/format";
import { useI18n } from "../i18n";

interface CleanupModalProps {
  open: boolean;
  stage: "confirm" | "running" | "done";
  targets: CleanupTarget[];
  estimatedBytes: number;
  useRecycleBin: boolean;
  onToggleRecycleBin: (val: boolean) => void;
  progress: CleanupProgressEvent | null;
  result: CleanupResult | null;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
}

export function CleanupModal({
  open,
  stage,
  targets,
  estimatedBytes,
  useRecycleBin,
  onToggleRecycleBin,
  progress,
  result,
  error,
  onConfirm,
  onClose,
}: CleanupModalProps) {
  const { m } = useI18n();
  if (!open) return null;

  const totalPaths = targets.reduce((s, t) => s + t.paths.length, 0);
  const progressPct =
    progress && progress.totalPaths > 0
      ? Math.round((progress.completedPaths / progress.totalPaths) * 100)
      : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 backdrop-blur-sm p-4">
      <div className="hoyo-modal rounded-2xl w-full max-w-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.07] flex items-center justify-between">
          <h3 className="text-[16px] font-bold text-white">
            {stage === "confirm" && m.modalConfirmTitle}
            {stage === "running" && m.modalRunningTitle}
            {stage === "done" && (error ? m.modalFailTitle : m.modalDoneTitle)}
          </h3>
          {stage !== "running" && (
            <button
              onClick={onClose}
              className="text-[#8E94A2] hover:text-white p-1 rounded-lg hover:bg-white/[0.06] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="p-6 space-y-4">
          {stage === "confirm" && (
            <>
              <div className="hoyo-setting-card rounded-xl p-4 max-h-48 overflow-y-auto space-y-2">
                {targets.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between text-[13px] text-white/90"
                  >
                    <span className="truncate pr-2">• {t.title}</span>
                    <span className="text-[11.5px] text-[#9EA4B3] shrink-0 tabular-nums">
                      {t.paths.length}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between rounded-xl bg-[#FFD43B]/12 border border-[#FFD43B]/35 px-4 py-3">
                <span className="text-[13px] text-[#FFE899]">
                  {m.modalEstFreed(totalPaths)}
                </span>
                <span className="text-[19px] font-bold tabular-nums gold-gradient-text">
                  {formatBytes(estimatedBytes)}
                </span>
              </div>

              <div className="space-y-2">
                <div className="text-[12px] text-[#A7ADB9] font-medium">
                  {m.modalChooseMode}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    onClick={() => onToggleRecycleBin(true)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      useRecycleBin
                        ? "bg-[#38C9A4]/15 border-[#38C9A4]/50 text-[#5CE6C1]"
                        : "hoyo-setting-card text-[#A7ADB9]"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-[13px] font-semibold">
                      <RotateCcw className="w-3.5 h-3.5" />
                      {m.modalRecycleTitle}
                    </div>
                    <div className="text-[11px] opacity-80 mt-1">
                      {m.modalRecycleDesc}
                    </div>
                  </button>
                  <button
                    onClick={() => onToggleRecycleBin(false)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      !useRecycleBin
                        ? "bg-[#F26D7D]/15 border-[#F26D7D]/50 text-[#FDA4AF]"
                        : "hoyo-setting-card text-[#A7ADB9]"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-[13px] font-semibold">
                      <Trash2 className="w-3.5 h-3.5" />
                      {m.modalPermTitle}
                    </div>
                    <div className="text-[11px] opacity-80 mt-1">
                      {m.modalPermDesc}
                    </div>
                  </button>
                </div>
              </div>
            </>
          )}

          {stage === "running" && (
            <div className="py-4 space-y-4">
              <div className="flex items-center gap-3 text-white">
                <Loader2 className="w-6 h-6 animate-spin text-[#FFD43B]" />
                <div className="min-w-0">
                  <div className="text-[14px] font-semibold truncate">
                    {progress?.currentItem ?? m.modalRunningTitle}
                  </div>
                  <div className="text-[12px] text-[#9EA4B3] tabular-nums mt-0.5">
                    {progress?.completedPaths ?? 0} / {progress?.totalPaths ?? totalPaths} ·{" "}
                    {formatBytes(progress?.freedBytes ?? 0)}
                  </div>
                </div>
              </div>
              <div className="h-2 rounded-full bg-black/45 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#FFD43B] to-[#38C9A4] transition-all duration-200"
                  style={{ width: `${Math.max(progressPct, 4)}%` }}
                />
              </div>
            </div>
          )}

          {stage === "done" && error && (
            <div className="rounded-xl bg-[#F26D7D]/15 border border-[#F26D7D]/40 p-4 flex items-start gap-3 text-[#FDA4AF]">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="text-[13px] leading-relaxed">{error}</div>
            </div>
          )}

          {stage === "done" && result && !error && (
            <div className="space-y-4">
              <div className="text-center py-2">
                <CheckCircle2 className="w-12 h-12 text-[#38C9A4] mx-auto mb-2.5" />
                <div className="text-[13px] text-[#A7ADB9]">{m.modalFreedLabel}</div>
                <div className="text-[32px] font-bold tabular-nums text-[#5CE6C1] mt-0.5">
                  {formatBytes(result.freedBytes)}
                </div>
                <div className="text-[12px] text-[#9EA4B3] mt-1 tabular-nums">
                  {result.deletedPaths} {m.filesUnit} · {result.durationMs} ms
                </div>
              </div>

              {result.failures.length > 0 && (
                <div className="rounded-xl bg-[#F59E56]/12 border border-[#F59E56]/35 p-3 max-h-36 overflow-y-auto space-y-1">
                  {result.failures.map((f, idx) => (
                    <div key={idx} className="text-[11px] text-[#F1CBA1] font-mono">
                      {f.path} — {f.reason}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-white/[0.07] flex justify-end gap-2.5 bg-[#18191D]">
          {stage === "confirm" && (
            <>
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-full text-[13px] bg-white/[0.07] hover:bg-white/[0.13] text-white cursor-pointer"
              >
                {m.modalCancel}
              </button>
              <button
                onClick={onConfirm}
                className={`px-5 py-2 text-[13px] font-bold flex items-center gap-1.5 cursor-pointer ${
                  useRecycleBin
                    ? "gold-btn"
                    : "rounded-full bg-[#E25567] hover:bg-[#F06476] text-white"
                }`}
              >
                {useRecycleBin ? (
                  <>
                    <RotateCcw className="w-4 h-4" /> {m.modalConfirmRecycle}
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" /> {m.modalConfirmPerm}
                  </>
                )}
              </button>
            </>
          )}

          {stage === "done" && (
            <button
              onClick={onClose}
              className="gold-btn px-5 py-2 text-[13px] font-bold cursor-pointer"
            >
              {m.modalDoneBtn}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
