import { useCallback, useEffect, useMemo, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { FolderOpen, Loader2, AlertCircle, Sparkles } from "lucide-react";
import {
  analyzeGame,
  checkAppUpdate,
  detectGames,
  executeCleanup,
  fetchGameVisuals,
  getCleanupHistory,
  pickGameDirectory,
} from "./api";
import type {
  AnalysisReport,
  CleanupHistoryEntry,
  CleanupProgressEvent,
  CleanupResult,
  CleanupTarget,
  GameInstallation,
  GameVisualAssets,
  NavTab,
  SafetyTier,
  ServerChannel,
  UpdateCheckResult,
} from "./types";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import { OverviewView } from "./components/OverviewView";
import { CleanerView } from "./components/CleanerView";
import { VoicesView } from "./components/VoicesView";
import { VideosView } from "./components/VideosView";
import { RepairView } from "./components/RepairView";
import { ExplorerView } from "./components/ExplorerView";
import { HistoryView } from "./components/HistoryView";
import { CleanupModal } from "./components/CleanupModal";
import { UpdateModal } from "./components/UpdateModal";
import { useI18n } from "./i18n";

const SERVER_STORAGE_KEY = "hoyovault_server_overrides_v1";
const WALLPAPER_STORAGE_KEY = "hoyovault_show_wallpaper_v1";

function loadSavedServers(): Record<string, ServerChannel> {
  try {
    const raw = localStorage.getItem(SERVER_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, ServerChannel>;
  } catch {
    return {};
  }
}

function loadShowWallpaper(): boolean {
  try {
    const raw = localStorage.getItem(WALLPAPER_STORAGE_KEY);
    return raw === null ? true : raw === "1";
  } catch {
    return true;
  }
}

export default function App() {
  const { m } = useI18n();
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [games, setGames] = useState<GameInstallation[]>([]);
  const [activeGamePath, setActiveGamePath] = useState<string | null>(null);
  const [reportsByPath, setReportsByPath] = useState<Record<string, AnalysisReport>>({});
  const [selectedByPath, setSelectedByPath] = useState<Record<string, Set<string>>>({});
  const [serverByPath, setServerByPath] = useState<Record<string, ServerChannel>>(loadSavedServers);
  const [visuals, setVisuals] = useState<Record<string, GameVisualAssets>>({});
  const [showWallpaper, setShowWallpaper] = useState<boolean>(loadShowWallpaper);
  const [history, setHistory] = useState<CleanupHistoryEntry[]>([]);
  const [isScanning, setIsScanning] = useState(true);
  const [scanError, setScanError] = useState<string | null>(null);
  const [useRecycleBin, setUseRecycleBin] = useState(true);

  // Cleanup Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalStage, setModalStage] = useState<"confirm" | "running" | "done">("confirm");
  const [pendingTargets, setPendingTargets] = useState<CleanupTarget[]>([]);
  const [pendingEstBytes, setPendingEstBytes] = useState(0);
  const [cleanupProgress, setCleanupProgress] = useState<CleanupProgressEvent | null>(null);
  const [cleanupResult, setCleanupResult] = useState<CleanupResult | null>(null);
  const [cleanupError, setCleanupError] = useState<string | null>(null);

  // Settings / Update Modal state
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<"general" | "update">("general");
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateResult, setUpdateResult] = useState<UpdateCheckResult | null>(null);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [isMaximized, setIsMaximized] = useState(false);

  // Sync frameless window maximize state
  useEffect(() => {
    const win = getCurrentWindow();
    let mounted = true;
    win.isMaximized().then((v) => {
      if (mounted) setIsMaximized(v);
    }).catch(() => {});
    const unlistenPromise = win.onResized(() => {
      win.isMaximized().then((v) => {
        if (mounted) setIsMaximized(v);
      }).catch(() => {});
    });
    return () => {
      mounted = false;
      unlistenPromise.then((fn) => fn()).catch(() => {});
    };
  }, []);

  const report = activeGamePath ? reportsByPath[activeGamePath] ?? null : null;
  const activeVisual = report ? visuals[report.installation.gameKind] : undefined;
  const activeSelectedServer: ServerChannel = report
    ? serverByPath[report.installation.path] ?? report.installation.detectedServer
    : "cn_official";

  const selectedIds = useMemo(
    () => (activeGamePath && selectedByPath[activeGamePath]) || new Set<string>(),
    [activeGamePath, selectedByPath]
  );

  const handleToggleWallpaper = (val: boolean) => {
    setShowWallpaper(val);
    try {
      localStorage.setItem(WALLPAPER_STORAGE_KEY, val ? "1" : "0");
    } catch {
      // ignore
    }
  };

  const handleCheckUpdate = useCallback(async () => {
    setCheckingUpdate(true);
    setUpdateError(null);
    try {
      const res = await checkAppUpdate();
      setUpdateResult(res);
    } catch (err) {
      setUpdateError(String(err));
    } finally {
      setCheckingUpdate(false);
    }
  }, []);

  const handleOpenSettings = (section: "general" | "update" = "general") => {
    setSettingsSection(section);
    setSettingsOpen(true);
    if (section === "update" && !updateResult && !checkingUpdate) {
      handleCheckUpdate();
    }
  };

  const handleChangeGameServer = useCallback(
    (server: ServerChannel) => {
      if (!activeGamePath) return;
      setServerByPath((prev) => {
        const next = { ...prev, [activeGamePath]: server };
        try {
          localStorage.setItem(SERVER_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
    },
    [activeGamePath]
  );

  const setActiveSelectedIds = useCallback(
    (updater: (prev: Set<string>) => Set<string>) => {
      if (!activeGamePath) return;
      setSelectedByPath((prev) => {
        const current = prev[activeGamePath] ?? new Set<string>();
        return { ...prev, [activeGamePath]: updater(current) };
      });
    },
    [activeGamePath]
  );

  const runAnalysis = useCallback(async (gamePath: string, setAsActive = true) => {
    if (setAsActive) {
      setIsScanning(true);
      setScanError(null);
    }
    try {
      const rep = await analyzeGame(gamePath);
      setReportsByPath((prev) => ({ ...prev, [rep.installation.path]: rep }));
      setGames((prev) => {
        const exists = prev.some(
          (g) => g.path.toLowerCase() === rep.installation.path.toLowerCase()
        );
        if (exists) {
          return prev.map((g) =>
            g.path.toLowerCase() === rep.installation.path.toLowerCase()
              ? rep.installation
              : g
          );
        }
        return [...prev, rep.installation];
      });
      const defaults = new Set<string>();
      rep.cleanupItems.forEach((item) => {
        if (item.defaultSelected) defaults.add(item.id);
      });
      setSelectedByPath((prev) => ({ ...prev, [rep.installation.path]: defaults }));
      if (setAsActive) {
        setActiveGamePath(rep.installation.path);
        const hist = await getCleanupHistory();
        setHistory(hist);
      }
    } catch (err) {
      if (setAsActive) setScanError(String(err));
    } finally {
      if (setAsActive) setIsScanning(false);
    }
  }, []);

  // Startup: detect games, fetch live HoYoPlay visuals, and silently check GitHub Releases
  useEffect(() => {
    let mounted = true;
    fetchGameVisuals()
      .then((v) => {
        if (mounted) setVisuals(v);
      })
      .catch(() => {});

    checkAppUpdate()
      .then((res) => {
        if (mounted) setUpdateResult(res);
      })
      .catch(() => {});

    (async () => {
      try {
        const installs = await detectGames();
        if (!mounted) return;
        setGames(installs);
        if (installs.length > 0) {
          setActiveGamePath(installs[0].path);
          await runAnalysis(installs[0].path, true);
          for (const extra of installs.slice(1)) {
            if (!mounted) break;
            runAnalysis(extra.path, false);
          }
        } else {
          setIsScanning(false);
        }
      } catch (err) {
        if (!mounted) return;
        setIsScanning(false);
        setScanError(String(err));
      }
    })();

    return () => {
      mounted = false;
    };
  }, [runAnalysis]);

  useEffect(() => {
    const unlistenPromise = listen<CleanupProgressEvent>("cleanup-progress", (e) => {
      setCleanupProgress(e.payload);
    });
    return () => {
      unlistenPromise.then((unlisten) => unlisten());
    };
  }, []);

  const handleSelectGame = async (path: string) => {
    setActiveGamePath(path);
    setScanError(null);
    if (!reportsByPath[path]) {
      await runAnalysis(path, true);
    }
  };

  const handlePickFolder = async () => {
    const dir = await pickGameDirectory();
    if (dir) await runAnalysis(dir, true);
  };

  const handleRescan = async () => {
    if (activeGamePath) await runAnalysis(activeGamePath, true);
  };

  const handleToggleId = (id: string) => {
    setActiveSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSelectTier = (tier: SafetyTier, select: boolean) => {
    if (!report) return;
    setActiveSelectedIds((prev) => {
      const next = new Set(prev);
      report.cleanupItems.forEach((item) => {
        if (item.safetyTier === tier) {
          if (select) next.add(item.id);
          else next.delete(item.id);
        }
      });
      return next;
    });
  };

  const handleApplyPreset = (preset: "safe" | "boy" | "girl") => {
    if (!report) return;
    const next = new Set<string>();
    report.cleanupItems.forEach((item) => {
      if (item.safetyTier === "safe") next.add(item.id);
    });
    if (preset === "boy" && report.cleanupItems.some((i) => i.id === "video_gender:girl")) {
      next.add("video_gender:girl");
    } else if (preset === "girl" && report.cleanupItems.some((i) => i.id === "video_gender:boy")) {
      next.add("video_gender:boy");
    }
    setActiveSelectedIds(() => next);
    setActiveTab("cleaner");
  };

  const selectedCleanupStats = useMemo(() => {
    if (!report) return { count: 0, bytes: 0 };
    let count = 0;
    let bytes = 0;
    for (const item of report.cleanupItems) {
      if (selectedIds.has(item.id)) {
        count += 1;
        bytes += item.sizeBytes;
      }
    }
    return { count, bytes };
  }, [report, selectedIds]);

  const openConfirmModal = (targets: CleanupTarget[], estimatedBytes: number) => {
    setPendingTargets(targets);
    setPendingEstBytes(estimatedBytes);
    setCleanupProgress(null);
    setCleanupResult(null);
    setCleanupError(null);
    setModalStage("confirm");
    setModalOpen(true);
  };

  const handleRequestCleanerExecute = () => {
    if (!report) return;
    const targets: CleanupTarget[] = report.cleanupItems
      .filter((i) => selectedIds.has(i.id))
      .map((i) => ({ id: i.id, title: i.title, paths: i.paths }));
    openConfirmModal(targets, selectedCleanupStats.bytes);
  };

  const handleQuickCleanTargets = (targets: CleanupTarget[]) => {
    if (!report) return;
    const videoMap = new Map(report.videos.map((v) => [v.fullPath, v.sizeBytes]));
    const voiceMap = new Map<string, number>();
    report.voicePacks.forEach((vp) => {
      if (vp.dirPaths[0]) voiceMap.set(vp.dirPaths[0], vp.sizeBytes);
    });
    let est = 0;
    for (const t of targets) {
      for (const p of t.paths) {
        if (videoMap.has(p)) est += videoMap.get(p)!;
        else if (voiceMap.has(p)) est += voiceMap.get(p)!;
      }
    }
    openConfirmModal(targets, est);
  };

  const handleConfirmExecute = async () => {
    if (!report) return;
    setModalStage("running");
    setCleanupError(null);
    try {
      const res = await executeCleanup({
        gamePath: report.installation.path,
        localLowPath: report.installation.localLowPath,
        targets: pendingTargets,
        useRecycleBin,
      });
      setCleanupResult(res);
      setModalStage("done");
    } catch (err) {
      setCleanupError(String(err));
      setModalStage("done");
    }
  };

  const handleCloseModal = async () => {
    const shouldRefresh = modalStage === "done" && cleanupResult !== null;
    setModalOpen(false);
    if (shouldRefresh && report) {
      await runAnalysis(report.installation.path, true);
    }
  };

  return (
    <div
      className={`relative flex h-screen w-screen overflow-hidden text-[#F4F5F7] bg-[#141519] ${
        isMaximized ? "" : "border border-white/[0.08]"
      }`}
    >
      {/* HoYoPlay Full-Bleed Live Official Game Artwork Backdrop */}
      {showWallpaper && activeVisual?.backgroundUrl && (
        <div
          key={activeVisual.backgroundUrl}
          className="pointer-events-none fixed inset-0 z-0 transition-opacity duration-500"
        >
          <img
            src={activeVisual.backgroundUrl}
            alt=""
            className="w-full h-full object-cover object-center opacity-72 scale-[1.01]"
            draggable={false}
          />
          {/* Cinematic HoYoPlay readability vignette */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#141519]/92 via-[#141519]/68 to-[#141519]/42" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#141519]/88 via-transparent to-[#141519]/62" />
        </div>
      )}

      {/* Left Slim HoYoPlay Game Avatar Icon Rail */}
      <Sidebar
        games={games}
        activeGamePath={activeGamePath}
        reportsByPath={reportsByPath}
        serverByPath={serverByPath}
        visuals={visuals}
        onSelectGame={handleSelectGame}
        isScanning={isScanning}
        onPickFolder={handlePickFolder}
      />

      {/* Right Main Workspace */}
      <div className="relative z-10 flex-1 h-full overflow-hidden flex flex-col min-w-0">
        <TopBar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          report={report}
          visual={activeVisual}
          selectedCleanupCount={selectedCleanupStats.count}
          selectedCleanupBytes={selectedCleanupStats.bytes}
          isScanning={isScanning}
          hasUpdate={Boolean(updateResult?.hasUpdate)}
          isMaximized={isMaximized}
          onRescan={handleRescan}
          onOpenSettings={handleOpenSettings}
        />

        <main className="flex-1 overflow-y-auto px-7 pt-5">
          {isScanning && !report ? (
            <div className="h-full flex flex-col items-center justify-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-[#FFD43B]/12 border border-[#FFD43B]/35 flex items-center justify-center">
                <Loader2 className="w-8 h-8 text-[#FFD43B] animate-spin" />
              </div>
              <div className="text-center">
                <div className="text-[17px] font-bold gold-gradient-text">
                  {m.scanningTitle}
                </div>
                <p className="text-[12.5px] text-[#A7ADB9] mt-1">{m.scanningSub}</p>
              </div>
            </div>
          ) : !report ? (
            <div className="h-full flex items-center justify-center">
              <div className="glass-panel rounded-2xl p-8 max-w-md text-center space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-[#FFD43B]/15 border border-[#FFD43B]/35 flex items-center justify-center mx-auto">
                  {scanError ? (
                    <AlertCircle className="w-7 h-7 text-[#FDBA74]" />
                  ) : (
                    <Sparkles className="w-7 h-7 text-[#FFD43B]" />
                  )}
                </div>
                <h2 className="text-[18px] font-bold text-white">
                  {m.locateGameTitle}
                </h2>
                <p className="text-[13px] text-[#A7ADB9] leading-relaxed">
                  {scanError ?? m.locateGameFallback}
                </p>
                <button
                  onClick={handlePickFolder}
                  className="gold-btn px-6 py-2.5 text-[13.5px] font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <FolderOpen className="w-4 h-4" />
                  {m.selectGameFolder}
                </button>
              </div>
            </div>
          ) : (
            <>
              {activeTab === "overview" && (
                <OverviewView
                  report={report}
                  selectedServer={activeSelectedServer}
                  onChangeServer={handleChangeGameServer}
                  onApplyPreset={handleApplyPreset}
                  onNavigate={setActiveTab}
                />
              )}
              {activeTab === "cleaner" && (
                <div className="h-full pb-5">
                  <CleanerView
                    report={report}
                    selectedIds={selectedIds}
                    onToggleId={handleToggleId}
                    onSelectTier={handleSelectTier}
                    onClearAll={() => setActiveSelectedIds(() => new Set())}
                    useRecycleBin={useRecycleBin}
                    onToggleRecycleBin={setUseRecycleBin}
                    onRequestCleanup={handleRequestCleanerExecute}
                  />
                </div>
              )}
              {activeTab === "voices" && (
                <VoicesView
                  report={report}
                  onQuickCleanTargets={handleQuickCleanTargets}
                  onAfterVoiceSwitch={handleRescan}
                />
              )}
              {activeTab === "videos" && (
                <div className="h-full pb-5">
                  <VideosView
                    report={report}
                    onQuickCleanTargets={handleQuickCleanTargets}
                  />
                </div>
              )}
              {activeTab === "repair" && (
                <div className="h-full pb-5">
                  <RepairView
                    report={report}
                    selectedServer={activeSelectedServer}
                    onChangeServer={handleChangeGameServer}
                    onAfterRepair={handleRescan}
                  />
                </div>
              )}
              {activeTab === "explorer" && (
                <div className="h-full pb-5">
                  <ExplorerView report={report} />
                </div>
              )}
              {activeTab === "history" && <HistoryView history={history} />}
            </>
          )}
        </main>
      </div>

      <CleanupModal
        open={modalOpen}
        stage={modalStage}
        targets={pendingTargets}
        estimatedBytes={pendingEstBytes}
        useRecycleBin={useRecycleBin}
        onToggleRecycleBin={setUseRecycleBin}
        progress={cleanupProgress}
        result={cleanupResult}
        error={cleanupError}
        onConfirm={handleConfirmExecute}
        onClose={handleCloseModal}
      />

      <UpdateModal
        open={settingsOpen}
        initialSection={settingsSection}
        showWallpaper={showWallpaper}
        onToggleWallpaper={handleToggleWallpaper}
        checking={checkingUpdate}
        result={updateResult}
        error={updateError}
        onRecheck={handleCheckUpdate}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
}
