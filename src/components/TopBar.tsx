import {
  LayoutDashboard,
  Sparkles,
  Volume2,
  Film,
  CloudDownload,
  FolderTree,
  History,
  RefreshCw,
  Settings,
  AlertTriangle,
  ShieldCheck,
  Minus,
  Square,
  Copy,
  X,
} from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { AnalysisReport, GameVisualAssets, NavTab } from "../types";
import { formatBytes } from "../utils/format";
import { LOCALE_BUTTONS, useI18n } from "../i18n";

interface TopBarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  report: AnalysisReport | null;
  visual?: GameVisualAssets;
  selectedCleanupCount: number;
  selectedCleanupBytes: number;
  isScanning: boolean;
  hasUpdate: boolean;
  isMaximized: boolean;
  onRescan: () => void;
  onOpenSettings: (tab?: "general" | "update") => void;
}

export function TopBar({
  activeTab,
  onSelectTab,
  report,
  visual,
  selectedCleanupCount,
  selectedCleanupBytes,
  isScanning,
  hasUpdate,
  isMaximized,
  onRescan,
  onOpenSettings,
}: TopBarProps) {
  const { locale, setLocale, m } = useI18n();

  const handleMinimize = () => {
    getCurrentWindow().minimize().catch(() => {});
  };

  const handleToggleMaximize = () => {
    getCurrentWindow().toggleMaximize().catch(() => {});
  };

  const handleClose = () => {
    getCurrentWindow().close().catch(() => {});
  };

  const navItems: Array<{
    id: NavTab;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: string;
    badgeAccent?: boolean;
  }> = [
    { id: "overview", label: m.navOverview, icon: LayoutDashboard },
    {
      id: "cleaner",
      label: m.navCleaner,
      icon: Sparkles,
      badge:
        selectedCleanupCount > 0
          ? formatBytes(selectedCleanupBytes, 1)
          : undefined,
      badgeAccent: true,
    },
    {
      id: "voices",
      label: m.navVoices,
      icon: Volume2,
      badge: report ? `${report.voicePacks.length}` : undefined,
    },
    {
      id: "videos",
      label: m.navVideos,
      icon: Film,
      badge: report ? `${report.videos.length}` : undefined,
    },
    { id: "repair", label: m.navRepair, icon: CloudDownload },
    { id: "explorer", label: m.navExplorer, icon: FolderTree },
    { id: "history", label: m.navHistory, icon: History },
  ];

  return (
    <header
      data-tauri-drag-region
      className="shrink-0 h-[56px] pl-5 pr-3.5 flex items-center justify-between gap-2 bg-gradient-to-b from-[#0E1015]/82 via-[#14151A]/62 to-[#14151A]/38 backdrop-blur-md border-b border-white/[0.06] z-10 select-none"
    >
      {/* Left: Brand/Game Logo + HoYoPlay Horizontal Underline Nav Tabs */}
      <div data-tauri-drag-region className="flex items-center gap-3 min-w-0">
        <div
          data-tauri-drag-region
          className="flex items-center gap-2 shrink-0 py-1 cursor-default"
        >
          {visual?.logoUrl ? (
            <img
              src={visual.logoUrl}
              alt={m.brandName}
              className="h-10 max-w-[108px] object-contain drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] pointer-events-none"
              draggable={false}
            />
          ) : (
            <span className="text-[15px] font-bold tracking-wide text-white pointer-events-none">
              {m.brandName}
            </span>
          )}
        </div>

        <div className="h-4 w-px bg-white/[0.12] shrink-0 pointer-events-none" />

        <nav className="flex items-center gap-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`relative px-2.5 py-1.5 rounded-xl text-[12.5px] font-medium flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                  active
                    ? "text-white bg-white/[0.11]"
                    : "text-[#BCC2CE] hover:text-white hover:bg-white/[0.06]"
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 ${
                    active ? "text-[#FFD43B]" : "text-[#9298A6]"
                  }`}
                />
                <span>{item.label}</span>
                {item.badge && (
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums font-semibold ${
                      item.badgeAccent
                        ? "bg-[#FFD43B]/20 text-[#FFD43B]"
                        : "bg-white/[0.1] text-[#D0D4DD]"
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
                {active && (
                  <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-5 h-[2.5px] rounded-full bg-[#FFD43B]" />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Flexible Native Drag Spacer (drag to move, double-click to maximize/restore) */}
      <div
        data-tauri-drag-region
        className="flex-1 self-stretch min-w-[20px]"
      />

      {/* Right: Tools + HoYoPlay Frameless Window Controls (⚙ — □ ×) */}
      <div className="flex items-center gap-1.5 shrink-0">
        {report && (
          <div
            title={
              report.installation.isGameRunning
                ? m.gameRunningLocked
                : m.coreShieldReady
            }
            className={`hidden 2xl:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] border mr-0.5 ${
              report.installation.isGameRunning
                ? "bg-[#F26D7D]/15 text-[#FDA4AF] border-[#F26D7D]/35"
                : "bg-[#38C9A4]/12 text-[#5CE6C1] border-[#38C9A4]/25"
            }`}
          >
            {report.installation.isGameRunning ? (
              <>
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{m.gameRunningLocked}</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>{m.coreShieldReady}</span>
              </>
            )}
          </div>
        )}

        {/* Quick 4-Language Switcher (ZH / JA / KO / EN) */}
        <div className="flex items-center bg-black/32 p-0.5 rounded-full border border-white/[0.1] mr-0.5">
          {LOCALE_BUTTONS.map((btn) => {
            const active = locale === btn.id;
            return (
              <button
                key={btn.id}
                onClick={() => setLocale(btn.id)}
                title={btn.native}
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                  active
                    ? "bg-[#FFD43B] text-[#18191D]"
                    : "text-[#B4BAC6] hover:text-white"
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>

        {/* Rescan */}
        <button
          onClick={onRescan}
          disabled={isScanning || !report}
          title={m.rescan}
          className="w-8 h-8 rounded-lg hover:bg-white/[0.12] flex items-center justify-center text-[#D8DCE4] hover:text-white transition-colors disabled:opacity-35 cursor-pointer"
        >
          <RefreshCw className={`w-[15px] h-[15px] ${isScanning ? "animate-spin" : ""}`} />
        </button>

        {/* HoYoPlay Settings Gear (matches launcher top-right icon style) */}
        <button
          onClick={() => onOpenSettings(hasUpdate ? "update" : "general")}
          title={m.checkUpdate}
          className="relative w-8 h-8 rounded-lg hover:bg-white/[0.12] flex items-center justify-center text-[#D8DCE4] hover:text-white transition-colors cursor-pointer"
        >
          <Settings className="w-[16px] h-[16px]" strokeWidth={1.8} />
          {hasUpdate && (
            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#FF4D4F] ring-2 ring-[#14151A]" />
          )}
        </button>

        <div className="h-4 w-px bg-white/[0.14] mx-0.5 pointer-events-none" />

        {/* Frameless Window Controls: Minimize / Maximize-Restore / Close */}
        <div className="flex items-center gap-0.5">
          <button
            onClick={handleMinimize}
            title={m.winMinimize}
            aria-label={m.winMinimize}
            className="w-8 h-8 rounded-lg hover:bg-white/[0.12] flex items-center justify-center text-[#D8DCE4] hover:text-white transition-colors cursor-pointer"
          >
            <Minus className="w-[16px] h-[16px]" strokeWidth={1.85} />
          </button>
          <button
            onClick={handleToggleMaximize}
            title={isMaximized ? m.winRestore : m.winMaximize}
            aria-label={isMaximized ? m.winRestore : m.winMaximize}
            className="w-8 h-8 rounded-lg hover:bg-white/[0.12] flex items-center justify-center text-[#D8DCE4] hover:text-white transition-colors cursor-pointer"
          >
            {isMaximized ? (
              <Copy className="w-[13.5px] h-[13.5px] -scale-x-100" strokeWidth={1.9} />
            ) : (
              <Square className="w-[13px] h-[13px]" strokeWidth={1.9} />
            )}
          </button>
          <button
            onClick={handleClose}
            title={m.winClose}
            aria-label={m.winClose}
            className="w-8 h-8 rounded-lg hover:bg-[#E81123]/90 flex items-center justify-center text-[#D8DCE4] hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-[17px] h-[17px]" strokeWidth={1.85} />
          </button>
        </div>
      </div>
    </header>
  );
}
