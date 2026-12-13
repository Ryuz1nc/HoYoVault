import { useState } from "react";
import {
  Volume2,
  ShieldCheck,
  Trash2,
  ExternalLink,
  FileCode2,
  CheckCircle2,
  Loader2,
  AlertCircle,
} from "lucide-react";
import type { AnalysisReport, CleanupTarget } from "../types";
import { formatBytes, formatNumber } from "../utils/format";
import { openInExplorer, setActiveVoiceLang } from "../api";
import { useI18n } from "../i18n";

interface VoicesViewProps {
  report: AnalysisReport;
  onQuickCleanTargets: (targets: CleanupTarget[]) => void;
  onAfterVoiceSwitch: () => Promise<void> | void;
}

export function VoicesView({
  report,
  onQuickCleanTargets,
  onAfterVoiceSwitch,
}: VoicesViewProps) {
  const { m } = useI18n();
  const gInfo = m.games[report.installation.gameKind];
  const totalVoiceBytes = report.voicePacks.reduce((s, v) => s + v.sizeBytes, 0);
  const canDeleteAny = report.voicePacks.length > 1;

  const [switchingLang, setSwitchingLang] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const handleSwitchDefault = async (langCode: string, displayName: string) => {
    setSwitchingLang(langCode);
    setNotice(null);
    try {
      await setActiveVoiceLang(report.installation.path, langCode);
      await onAfterVoiceSwitch();
      setNotice({ kind: "ok", text: m.voiceSwitchSuccess(displayName) });
    } catch (err) {
      setNotice({ kind: "err", text: String(err) });
    } finally {
      setSwitchingLang(null);
    }
  };

  return (
    <div className="space-y-5 pb-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-[20px] font-bold text-white">
            {m.voicesTitle(gInfo.name)}
          </h2>
          <p className="text-[12.5px] text-[#A7ADB9] mt-0.5">{m.voicesSub}</p>
          <p className="text-[11.5px] text-[#8E95A5] mt-1">{m.voiceSwitchHint}</p>
        </div>
        <div className="text-right shrink-0">
          <div className="text-[11.5px] text-[#9EA4B3]">{m.voicesTotal}</div>
          <div className="text-[20px] font-bold tabular-nums text-[#FFE899]">
            {formatBytes(totalVoiceBytes)}
          </div>
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-2xl px-4 py-3 text-[12.5px] flex items-center gap-2.5 border ${
            notice.kind === "ok"
              ? "bg-[#38C9A4]/12 border-[#38C9A4]/35 text-[#7AEFD0]"
              : "bg-[#F26D7D]/14 border-[#F26D7D]/35 text-[#FDA4AF]"
          }`}
        >
          {notice.kind === "ok" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {report.voicePacks.length === 0 ? (
        <div className="glass-card rounded-2xl p-12 text-center text-[#9EA4B3]">
          {m.voicesEmpty}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {report.voicePacks.map((vp) => {
            const paths = [
              ...vp.dirPaths,
              ...(vp.manifestPath ? [vp.manifestPath] : []),
            ];
            const deletable = !vp.isActive && canDeleteAny;
            const isSwitchingThis = switchingLang === vp.langCode;

            return (
              <div
                key={vp.langCode}
                className={`glass-panel rounded-2xl p-5 flex flex-col justify-between gap-4 ${
                  vp.isActive ? "border-[#38C9A4]/45" : ""
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center border ${
                          vp.isActive
                            ? "bg-[#38C9A4]/15 border-[#38C9A4]/40 text-[#5CE6C1]"
                            : "bg-[#FFD43B]/12 border-[#FFD43B]/35 text-[#FFD43B]"
                        }`}
                      >
                        <Volume2 className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-[15.5px] font-bold text-white">
                          {vp.displayName}
                        </div>
                        <div className="text-[12px] text-[#9EA4B3] tabular-nums mt-0.5">
                          {formatNumber(vp.fileCount)} {m.filesUnit}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[22px] font-bold tabular-nums text-white">
                        {formatBytes(vp.sizeBytes)}
                      </div>
                      {vp.isActive ? (
                        <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-[#38C9A4]/20 text-[#5CE6C1] border border-[#38C9A4]/35 mt-1">
                          <ShieldCheck className="w-3 h-3" /> {m.voiceActiveBadge}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-[#FFD43B]/15 text-[#FFD43B] border border-[#FFD43B]/35 mt-1">
                          {m.voiceIdleBadge}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 space-y-1.5 text-[11px] text-[#9EA4B3] bg-black/30 rounded-xl p-3 border border-white/[0.05]">
                    {vp.dirPaths.map((dp) => (
                      <div key={dp} className="truncate font-mono" title={dp}>
                        {dp}
                      </div>
                    ))}
                    {vp.manifestPath && (
                      <div className="flex items-center gap-1.5 truncate font-mono text-[#FFD43B]/90">
                        <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                        {vp.manifestPath.split("\\").pop()}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() =>
                        vp.dirPaths[0] && openInExplorer(vp.dirPaths[0], true)
                      }
                      className="px-3.5 py-2 rounded-full text-[12px] font-medium bg-white/[0.07] hover:bg-white/[0.13] text-white/90 flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      {m.openFolder}
                    </button>

                    {!vp.isActive && (
                      <button
                        disabled={
                          report.installation.isGameRunning ||
                          switchingLang !== null
                        }
                        onClick={() =>
                          handleSwitchDefault(vp.langCode, vp.displayName)
                        }
                        className="px-3.5 py-2 rounded-full text-[12px] font-semibold bg-[#38C9A4]/14 hover:bg-[#38C9A4]/24 border border-[#38C9A4]/35 text-[#68ECC9] flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {isSwitchingThis ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        {isSwitchingThis ? m.voiceSwitching : m.voiceSetDefault}
                      </button>
                    )}
                  </div>

                  {deletable ? (
                    <button
                      disabled={
                        report.installation.isGameRunning ||
                        switchingLang !== null
                      }
                      onClick={() =>
                        onQuickCleanTargets([
                          {
                            id: `voice_pack:${vp.langCode}`,
                            title: vp.displayName,
                            paths,
                          },
                        ])
                      }
                      className="gold-btn px-4 py-2 text-[12.5px] font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {m.voiceSafeRemove(formatBytes(vp.sizeBytes))}
                    </button>
                  ) : (
                    <span className="text-[12px] text-[#5CE6C1] flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#38C9A4]/12 border border-[#38C9A4]/25">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {vp.isActive ? m.voiceActiveProtected : m.voiceOnlyOneProtected}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
