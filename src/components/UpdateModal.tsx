import { useEffect, useState } from "react";
import {
  CheckCircle2,
  CloudDownload,
  ExternalLink,
  Loader2,
  RefreshCw,
  Sparkles,
  AlertTriangle,
  X,
  Globe,
  Image as ImageIcon,
} from "lucide-react";
import type { UpdateCheckResult } from "../types";
import { downloadAppUpdate, openExternalUrl, openInExplorer } from "../api";
import { formatBytes } from "../utils/format";
import { LOCALE_BUTTONS, useI18n } from "../i18n";

interface UpdateModalProps {
  open: boolean;
  initialSection?: "general" | "update";
  showWallpaper: boolean;
  onToggleWallpaper: (val: boolean) => void;
  checking: boolean;
  result: UpdateCheckResult | null;
  error: string | null;
  onRecheck: () => void;
  onClose: () => void;
}

export function UpdateModal({
  open,
  initialSection = "general",
  showWallpaper,
  onToggleWallpaper,
  checking,
  result,
  error,
  onRecheck,
  onClose,
}: UpdateModalProps) {
  const { locale, setLocale, m } = useI18n();
  const [section, setSection] = useState<"general" | "update">(initialSection);
  const [downloading, setDownloading] = useState(false);
  const [savedPath, setSavedPath] = useState<string | null>(null);
  const [dlError, setDlError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setSection(initialSection);
    }
  }, [open, initialSection]);

  if (!open) return null;

  const handleDirectDownload = async () => {
    if (!result?.downloadUrl) return;
    setDownloading(true);
    setDlError(null);
    setSavedPath(null);
    try {
      const path = await downloadAppUpdate(result.downloadUrl, result.latestVersion);
      setSavedPath(path);
    } catch (e) {
      setDlError(String(e));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 backdrop-blur-sm p-4">
      {/* Authentic HoYoPlay 2-Column Matte Charcoal Settings Dialog */}
      <div className="hoyo-modal rounded-2xl w-full max-w-[680px] h-[480px] flex overflow-hidden">
        {/* Left Nav Column */}
        <div className="w-[180px] shrink-0 bg-[#18191D] border-r border-white/[0.06] p-4 flex flex-col">
          <div className="text-[16px] font-semibold text-white px-2.5 pt-1 pb-4">
            {locale === "zh"
              ? "设置"
              : locale === "ja"
              ? "設定"
              : locale === "ko"
              ? "설정"
              : "Settings"}
          </div>
          <div className="space-y-1">
            <button
              onClick={() => setSection("general")}
              className={`w-full text-left px-3 py-2.5 rounded-xl text-[13.5px] font-medium transition-colors cursor-pointer ${
                section === "general"
                  ? "bg-white/[0.11] text-white"
                  : "text-[#9EA4B3] hover:text-white hover:bg-white/[0.04]"
              }`}
            >
              {locale === "zh"
                ? "通用与语言"
                : locale === "ja"
                ? "一般・言語"
                : locale === "ko"
                ? "일반 및 언어"
                : "General & Language"}
            </button>
            <button
              onClick={() => {
                setSection("update");
                if (!result && !checking) onRecheck();
              }}
              className={`w-full text-left px-3 py-2.5 rounded-xl text-[13.5px] font-medium transition-colors flex items-center justify-between cursor-pointer ${
                section === "update"
                  ? "bg-white/[0.11] text-white"
                  : "text-[#9EA4B3] hover:text-white hover:bg-white/[0.04]"
              }`}
            >
              <span>{m.checkUpdate}</span>
              {result?.hasUpdate && (
                <span className="w-2 h-2 rounded-full bg-[#FF4D4F]" />
              )}
            </button>
          </div>

          <div className="mt-auto px-2.5 pt-3 border-t border-white/[0.06] text-[11px] text-[#777D8A]">
            <div>{m.brandName}</div>
            <div className="font-mono mt-0.5">v{result?.currentVersion ?? "1.1.1"}</div>
          </div>
        </div>

        {/* Right Content Column */}
        <div className="flex-1 flex flex-col min-w-0 bg-[#1E1F23]">
          <div className="px-6 pt-5 pb-3 flex items-center justify-between">
            <h3 className="text-[18px] font-semibold text-white">
              {section === "general"
                ? locale === "zh"
                  ? "通用与语言"
                  : locale === "ja"
                  ? "一般・言語"
                  : locale === "ko"
                  ? "일반 및 언어"
                  : "General & Language"
                : m.updateTitle}
            </h3>
            <button
              onClick={onClose}
              className="text-[#8E94A2] hover:text-white p-1.5 rounded-lg hover:bg-white/[0.06] cursor-pointer"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 pb-6 space-y-4">
            {section === "general" ? (
              <>
                {/* Language Card */}
                <div className="space-y-2">
                  <div className="text-[12px] text-[#9EA4B3] flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-[#FFD43B]" />
                    {locale === "zh"
                      ? "界面语言（中 / 日 / 韩 / 英）"
                      : locale === "ja"
                      ? "表示言語 (ZH / JA / KO / EN)"
                      : locale === "ko"
                      ? "인터페이스 언어 (ZH / JA / KO / EN)"
                      : "Interface Language (ZH / JA / KO / EN)"}
                  </div>
                  <div className="hoyo-setting-card rounded-xl p-3 grid grid-cols-2 gap-2.5">
                    {LOCALE_BUTTONS.map((btn) => {
                      const active = locale === btn.id;
                      return (
                        <button
                          key={btn.id}
                          onClick={() => setLocale(btn.id)}
                          className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                            active
                              ? "bg-white/[0.07] border-[#FFD43B]/60 text-white"
                              : "bg-transparent border-white/[0.05] text-[#B4BAC6] hover:bg-white/[0.04]"
                          }`}
                        >
                          {/* HoYoPlay signature yellow radio indicator */}
                          <span
                            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                              active ? "border-[#FFD43B]" : "border-[#666C7A]"
                            }`}
                          >
                            {active && (
                              <span className="w-2 h-2 rounded-full bg-[#FFD43B]" />
                            )}
                          </span>
                          <span className="text-[13.5px] font-medium">
                            {btn.native}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* HoYoPlay Live Background Toggle Card */}
                <div className="space-y-2">
                  <div className="text-[12px] text-[#9EA4B3] flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-[#FFD43B]" />
                    {locale === "zh"
                      ? "外观显示"
                      : locale === "ja"
                      ? "外観設定"
                      : locale === "ko"
                      ? "외관 설정"
                      : "Appearance"}
                  </div>
                  <div className="hoyo-setting-card rounded-xl px-4 py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[13.5px] font-medium text-white">
                        {locale === "zh"
                          ? "显示官方实时版本背景立绘"
                          : locale === "ja"
                          ? "公式バージョンの背景アートを表示"
                          : locale === "ko"
                          ? "공식 최신 버전 배경 일러스트 표시"
                          : "Show Official Live HoYoPlay Key Visual Backdrop"}
                      </div>
                      <div className="text-[11.5px] text-[#8E94A2] mt-0.5">
                        {locale === "zh"
                          ? "自动同步米哈游启动器当前版本的主题壁纸与图标"
                          : locale === "ja"
                          ? "HoYoPlay 公式の最新キービジュアルとアイコンを自動取得"
                          : locale === "ko"
                          ? "HoYoPlay 공식 최신 버전 배경화면과 아이콘을 자동 동기화"
                          : "Automatically syncs live artwork and icons from HoYoPlay"}
                      </div>
                    </div>
                    {/* HoYoPlay signature yellow toggle switch */}
                    <button
                      onClick={() => onToggleWallpaper(!showWallpaper)}
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 flex items-center ${
                        showWallpaper
                          ? "bg-[#FFD43B] justify-end"
                          : "bg-[#43464F] justify-start"
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full bg-[#1E1F23] shadow flex items-center justify-center">
                        {showWallpaper && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#FFD43B]" />
                        )}
                      </span>
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <>
                {checking ? (
                  <div className="py-12 flex flex-col items-center justify-center gap-3 text-[#FFD43B]">
                    <Loader2 className="w-7 h-7 animate-spin" />
                    <span className="text-[13px] text-[#B4BAC6]">{m.updateChecking}</span>
                  </div>
                ) : error ? (
                  <div className="rounded-xl bg-[#F26D7D]/12 border border-[#F26D7D]/35 p-4 flex items-start gap-2.5 text-[13px] text-[#FDA4AF]">
                    <AlertTriangle className="w-4.5 h-4.5 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                ) : result ? (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="hoyo-setting-card rounded-xl p-3.5">
                        <div className="text-[11.5px] text-[#8E94A2]">{m.updateCurrentVer}</div>
                        <div className="text-[19px] font-bold font-mono text-white mt-0.5">
                          v{result.currentVersion}
                        </div>
                      </div>
                      <div className="hoyo-setting-card rounded-xl p-3.5">
                        <div className="text-[11.5px] text-[#8E94A2]">{m.updateLatestVer}</div>
                        <div
                          className={`text-[19px] font-bold font-mono mt-0.5 ${
                            result.hasUpdate ? "text-[#FFD43B]" : "text-[#5CE6C1]"
                          }`}
                        >
                          v{result.latestVersion}
                        </div>
                      </div>
                    </div>

                    {result.hasUpdate ? (
                      <div className="rounded-xl bg-[#FFD43B]/12 border border-[#FFD43B]/40 px-4 py-3 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-[#FFD43B] text-[13px] font-semibold">
                          <Sparkles className="w-4 h-4 shrink-0" />
                          <span>{m.updateFoundNew} · {result.releaseName}</span>
                        </div>
                        {result.assetSize > 0 && (
                          <span className="text-[12px] text-[#FFE899] tabular-nums">
                            {formatBytes(result.assetSize)}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="rounded-xl bg-[#38C9A4]/12 border border-[#38C9A4]/30 px-4 py-3 flex items-center gap-2 text-[#5CE6C1] text-[13px] font-medium">
                        <CheckCircle2 className="w-4.5 h-4.5 shrink-0" />
                        <span>{m.updateUpToDate}</span>
                      </div>
                    )}

                    {result.releaseNotes && (
                      <div className="space-y-1.5">
                        <div className="text-[12px] text-[#9EA4B3] font-medium">
                          {m.updateReleaseNotes}
                        </div>
                        <div className="hoyo-setting-card rounded-xl p-3.5 max-h-36 overflow-y-auto text-[12px] text-[#D2D6E0] whitespace-pre-wrap leading-relaxed font-mono">
                          {result.releaseNotes}
                        </div>
                      </div>
                    )}

                    {savedPath && (
                      <div className="rounded-xl bg-[#38C9A4]/12 border border-[#38C9A4]/35 p-3 text-[12px] text-[#8DE6CE] space-y-2">
                        <div className="break-all">{m.updateDownloadedSaved(savedPath)}</div>
                        <button
                          onClick={() => openInExplorer(savedPath, false)}
                          className="px-3 py-1 rounded-full bg-[#38C9A4]/20 hover:bg-[#38C9A4]/30 text-[#5CE6C1] text-[12px] font-medium cursor-pointer"
                        >
                          {m.updateOpenSaved}
                        </button>
                      </div>
                    )}

                    {dlError && (
                      <div className="rounded-xl bg-[#F26D7D]/12 border border-[#F26D7D]/35 p-3 text-[12px] text-[#FDA4AF]">
                        {dlError}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                      <button
                        onClick={onRecheck}
                        disabled={checking || downloading}
                        className="px-3.5 py-2 rounded-full text-[12.5px] bg-white/[0.07] hover:bg-white/[0.13] text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${checking ? "animate-spin" : ""}`} />
                        {m.updateRetry}
                      </button>

                      <div className="flex items-center gap-2">
                        {result.htmlUrl && (
                          <button
                            onClick={() => openExternalUrl(result.htmlUrl)}
                            className="px-3.5 py-2 rounded-full text-[12.5px] bg-white/[0.07] hover:bg-white/[0.13] text-[#F4F5F7] flex items-center gap-1.5 cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            {m.updateOpenGithub}
                          </button>
                        )}
                        {result.hasUpdate && result.downloadUrl && (
                          <button
                            onClick={handleDirectDownload}
                            disabled={downloading}
                            className="gold-btn px-4 py-2 text-[12.5px] font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            {downloading ? (
                              <>
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                {m.updateDownloading}
                              </>
                            ) : (
                              <>
                                <CloudDownload className="w-3.5 h-3.5" />
                                {m.updateDirectDownload}
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </>
                ) : null}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
