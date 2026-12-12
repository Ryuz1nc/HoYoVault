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
} from "lucide-react";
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
  onRescan,
  onOpenSettings,
}: TopBarProps) {
  const { locale, setLocale, m } = useI18n();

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
    <header className="shrink-0 h-[62px] px-5 flex items-center justify-between gap-3 bg-[#14151A]/78 backdrop-blur-2xl border-b border-white/[0.08] z-10">
      {/* Left: Brand/Game Logo + HoYoPlay Horizontal Underline Nav Tabs */}
      <div className="flex items-center gap-3.5 min-w-0">
        <div className="flex items-center gap-2 shrink-0">
          {visual?.logoUrl ? (
            <img
              src={visual.logoUrl}
              alt={m.brandName}
              className="h-8 max-w-[100px] object-contain drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)]"
              draggable={false}
            />
          ) : (
            <span className="text-[15.5px] font-bold tracking-wide text-white">
              {m.brandName}
            </span>
          )}
        </div>

        <div className="h-4.5 w-px bg-white/[0.12] shrink-0" />

        <nav className="flex items-center gap-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`relative px-2.5 py-2 rounded-xl text-[12.5px] font-medium flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                  active
                    ? "text-white bg-white/[0.1]"
                    : "text-[#B4BAC6] hover:text-white hover:bg-white/[0.05]"
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 ${
                    active ? "text-[#FFD43B]" : "text-[#8B919E]"
                  }`}
                />
                <span>{item.label}</span>
                {item.badge && (
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums font-semibold ${
                      item.badgeAccent
                        ? "bg-[#FFD43B]/20 text-[#FFD43B]"
                        : "bg-white/[0.09] text-[#C9CDD6]"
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

      {/* Right: Compact Shield Dot + Language Switcher + Rescan + HoYoPlay Gear Settings */}
      <div className="flex items-center gap-2 shrink-0">
        {report && (
          <div
            title={
              report.installation.isGameRunning
                ? m.gameRunningLocked
                : m.coreShieldReady
            }
            className={`hidden 2xl:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] border ${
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
        <div className="flex items-center bg-black/35 p-0.5 rounded-full border border-white/[0.09]">
          {LOCALE_BUTTONS.map((btn) => {
            const active = locale === btn.id;
            return (
              <button
                key={btn.id}
                onClick={() => setLocale(btn.id)}
                title={btn.native}
                className={`px-2 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                  active
                    ? "bg-[#FFD43B] text-[#18191D]"
                    : "text-[#A7ADB9] hover:text-white"
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>

        <button
          onClick={onRescan}
          disabled={isScanning || !report}
          title={m.rescan}
          className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.13] border border-white/[0.08] flex items-center justify-center text-[#D4D8E0] hover:text-white transition-colors disabled:opacity-40 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${isScanning ? "animate-spin" : ""}`} />
        </button>

        <button
          onClick={() => onOpenSettings(hasUpdate ? "update" : "general")}
          title={m.checkUpdate}
          className="relative w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.13] border border-white/[0.08] flex items-center justify-center text-[#D4D8E0] hover:text-white transition-colors cursor-pointer"
        >
          <Settings className="w-4 h-4" />
          {hasUpdate && (
            <span className="absolute top-1 right-1 w-2.5 h-2.5 rounded-full bg-[#FF4D4F] ring-2 ring-[#14151A]" />
          )}
        </button>
      </div>
    </header>
  );
}
