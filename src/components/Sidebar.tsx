import { FolderPlus } from "lucide-react";
import type {
  AnalysisReport,
  GameInstallation,
  GameVisualAssets,
  ServerChannel,
} from "../types";
import { formatBytes } from "../utils/format";
import { GAME_THEMES } from "../utils/theme";
import { useI18n } from "../i18n";

interface SidebarProps {
  games: GameInstallation[];
  activeGamePath: string | null;
  reportsByPath: Record<string, AnalysisReport>;
  serverByPath: Record<string, ServerChannel>;
  visuals: Record<string, GameVisualAssets>;
  onSelectGame: (path: string) => void;
  isScanning: boolean;
  onPickFolder: () => void;
}

export function Sidebar({
  games,
  activeGamePath,
  reportsByPath,
  serverByPath,
  visuals,
  onSelectGame,
  isScanning,
  onPickFolder,
}: SidebarProps) {
  const { m } = useI18n();

  return (
    <aside
      data-tauri-drag-region
      className="w-[72px] shrink-0 h-full flex flex-col items-center justify-between pt-2 pb-3.5 bg-[#14151A]/82 backdrop-blur-2xl border-r border-white/[0.07] z-20"
    >
      {/* Top Brand Emblem (HoYoPlay style top-left emblem, draggable) */}
      <div
        data-tauri-drag-region
        className="w-10 h-10 rounded-xl bg-[#22242B]/90 border border-white/[0.12] flex items-center justify-center shadow-lg cursor-default"
        title={`${m.brandName} · ${m.brandSub}`}
      >
        <svg viewBox="0 0 36 36" className="w-6.5 h-6.5 pointer-events-none">
          <defs>
            <linearGradient id="nexusStarRail" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFF7CC" />
              <stop offset="100%" stopColor="#FFD43B" />
            </linearGradient>
          </defs>
          <circle
            cx="18"
            cy="18"
            r="14"
            fill="none"
            stroke="#FFD43B"
            strokeWidth="2.2"
            strokeDasharray="24 66"
            strokeDashoffset="14"
            strokeLinecap="round"
          />
          <circle
            cx="18"
            cy="18"
            r="14"
            fill="none"
            stroke="#60A5FA"
            strokeWidth="2.2"
            strokeDasharray="24 66"
            strokeDashoffset="-16"
            strokeLinecap="round"
          />
          <circle
            cx="18"
            cy="18"
            r="14"
            fill="none"
            stroke="#C9F23B"
            strokeWidth="2.2"
            strokeDasharray="24 66"
            strokeDashoffset="-46"
            strokeLinecap="round"
          />
          <polygon
            points="18,6.5 21,15 29.5,18 21,21 18,29.5 15,21 6.5,18 15,15"
            fill="url(#nexusStarRail)"
          />
        </svg>
      </div>

      {/* Flexible draggable spacer matching HoYoPlay's clean left rail */}
      <div data-tauri-drag-region className="flex-1 w-full" />

      {/* Bottom-aligned HoYoPlay Game Avatar Rail + Add Button */}
      <div className="flex flex-col items-center gap-3 w-full px-2">
        <div className="flex flex-col items-center gap-3">
          {games.map((g) => {
            const theme = GAME_THEMES[g.gameKind];
            const isSelected = activeGamePath === g.path;
            const cachedReport = reportsByPath[g.path];
            const activeServer = serverByPath[g.path] ?? g.detectedServer;
            const vis = visuals[g.gameKind];
            const gameLocalized = m.games[g.gameKind];
            const srvLocalized = m.servers[activeServer];

            return (
              <div key={g.path} className="relative group">
                <button
                  onClick={() => onSelectGame(g.path)}
                  className={`w-[46px] h-[46px] rounded-[13px] overflow-hidden relative flex items-center justify-center transition-all duration-200 cursor-pointer ${
                    isSelected
                      ? "ring-2 ring-white ring-offset-2 ring-offset-[#14151A] scale-105 shadow-[0_0_20px_rgba(255,255,255,0.25)]"
                      : "opacity-75 hover:opacity-100 hover:scale-105 ring-1 ring-white/15"
                  }`}
                >
                  {vis?.iconUrl ? (
                    <img
                      src={vis.iconUrl}
                      alt={gameLocalized.name}
                      className="w-full h-full object-cover"
                      draggable={false}
                    />
                  ) : (
                    <div
                      className={`w-full h-full bg-gradient-to-br flex items-center justify-center font-bold text-[16px] ${theme.badgeBg}`}
                    >
                      {theme.badgeLetter}
                    </div>
                  )}
                  {g.isGameRunning && (
                    <span
                      className="absolute top-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-[#F26D7D] ring-2 ring-[#14151A]"
                      title={m.gameRunningLocked}
                    />
                  )}
                </button>

                {/* Sleek HoYoPlay Hover Tooltip */}
                <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute left-[60px] top-1/2 -translate-y-1/2 z-50 whitespace-nowrap rounded-xl bg-[#1E1F23]/96 border border-white/[0.12] px-3.5 py-2 shadow-2xl">
                  <div className="text-[13px] font-bold text-white flex items-center gap-2">
                    <span>{gameLocalized.name}</span>
                    <span className="text-[10.5px] font-mono px-1.5 py-0.5 rounded bg-white/[0.08] text-[#FFD43B]">
                      v{g.version}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#9EA4B3] mt-0.5 flex items-center gap-2 tabular-nums">
                    <span>{srvLocalized.label}</span>
                    {cachedReport && (
                      <>
                        <span>·</span>
                        <span className="text-white/90 font-medium">
                          {formatBytes(cachedReport.totalSizeBytes, 1)}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="w-7 h-px bg-white/[0.1] my-0.5" />

        {/* Add Game Directory Button (matches HoYoPlay bottom-left grid icon) */}
        <button
          onClick={onPickFolder}
          disabled={isScanning}
          title={m.addFolder}
          className="w-11 h-11 rounded-xl bg-white/[0.06] hover:bg-white/[0.13] border border-white/[0.08] flex items-center justify-center text-[#C9CDD6] hover:text-white transition-all cursor-pointer disabled:opacity-40"
        >
          <FolderPlus className="w-5 h-5" />
        </button>
      </div>
    </aside>
  );
}
