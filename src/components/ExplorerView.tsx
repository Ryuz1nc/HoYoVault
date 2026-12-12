import { useEffect, useState } from "react";
import {
  Folder,
  File,
  ChevronRight,
  ArrowUp,
  ExternalLink,
  Lock,
  ShieldCheck,
  SlidersHorizontal,
  Image as ImageIcon,
  Loader2,
} from "lucide-react";
import type { AnalysisReport, DirEntryNode } from "../types";
import { exploreDir, openInExplorer } from "../api";
import { formatBytes, formatNumber, formatPercent } from "../utils/format";
import { useI18n } from "../i18n";

interface ExplorerViewProps {
  report: AnalysisReport;
}

export function ExplorerView({ report }: ExplorerViewProps) {
  const { m } = useI18n();
  const rootPath = report.installation.path;
  const [currentPath, setCurrentPath] = useState(rootPath);
  const [nodes, setNodes] = useState<DirEntryNode[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCurrentPath(rootPath);
  }, [rootPath]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    exploreDir(rootPath, currentPath)
      .then((res) => {
        if (!cancelled) setNodes(res);
      })
      .catch((err) => {
        if (!cancelled) setError(String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [rootPath, currentPath]);

  const totalInDir = nodes.reduce((s, n) => s + n.sizeBytes, 0);
  const canGoUp = currentPath.toLowerCase() !== rootPath.toLowerCase();

  const goUp = () => {
    if (!canGoUp) return;
    const idx = currentPath.lastIndexOf("\\");
    if (idx > rootPath.length - 1) setCurrentPath(currentPath.slice(0, idx));
    else setCurrentPath(rootPath);
  };

  const relParts = currentPath.slice(rootPath.length).split("\\").filter(Boolean);

  const badgeForProtection = (p: DirEntryNode["protection"]) => {
    switch (p) {
      case "safe":
        return (
          <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-[#38C9A4]/15 text-[#5CE6C1] border border-[#38C9A4]/30">
            <ShieldCheck className="w-3 h-3" /> {m.tiers.safe.shortLabel}
          </span>
        );
      case "optional":
        return (
          <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-[#FFD43B]/15 text-[#FFD43B] border border-[#FFD43B]/35">
            <SlidersHorizontal className="w-3 h-3" /> {m.tiers.optional.shortLabel}
          </span>
        );
      case "user":
        return (
          <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-[#F26D7D]/15 text-[#FDA4AF] border border-[#F26D7D]/30">
            <ImageIcon className="w-3 h-3" /> {m.tiers.caution.shortLabel}
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full bg-[#4F8EF7]/15 text-[#93C5FD] border border-[#4F8EF7]/25">
            <Lock className="w-3 h-3" /> {m.badgeProtected}
          </span>
        );
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="shrink-0 space-y-3 pb-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-bold text-white">{m.explorerTitle}</h2>
            <p className="text-[12.5px] text-[#A7ADB9] mt-0.5">{m.explorerSub}</p>
          </div>
          <button
            onClick={() => openInExplorer(currentPath, true)}
            className="px-4 py-2 rounded-full text-[12px] font-medium bg-white/[0.08] hover:bg-white/[0.14] text-white border border-white/[0.09] flex items-center gap-1.5 cursor-pointer"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[#FFD43B]" />
            {m.openCurrentInExplorer}
          </button>
        </div>

        <div className="glass-card rounded-xl px-3.5 py-2.5 flex items-center gap-1.5 text-[12.5px] flex-wrap">
          <button
            onClick={goUp}
            disabled={!canGoUp}
            className="p-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-30 text-[#FFD43B] mr-1 cursor-pointer"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setCurrentPath(rootPath)}
            className="text-[#FFD43B] hover:underline font-medium cursor-pointer"
          >
            {rootPath.split("\\").pop() || m.games[report.installation.gameKind].name}
          </button>
          {relParts.map((part, i) => {
            const target = `${rootPath}\\${relParts.slice(0, i + 1).join("\\")}`;
            return (
              <span key={target} className="flex items-center gap-1.5">
                <ChevronRight className="w-3.5 h-3.5 text-[#757B8A]" />
                <button
                  onClick={() => setCurrentPath(target)}
                  className="text-white/90 hover:text-[#FFD43B] cursor-pointer"
                >
                  {part}
                </button>
              </span>
            );
          })}
          <span className="ml-auto text-[11.5px] text-[#A7ADB9] tabular-nums">
            {m.levelTotal}
            {formatBytes(totalInDir)}
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto glass-card rounded-2xl border border-white/[0.08]">
        {loading ? (
          <div className="h-48 flex items-center justify-center gap-2 text-[#FFD43B]">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>{m.computingDirs}</span>
          </div>
        ) : error ? (
          <div className="p-6 text-[#FDA4AF] text-[13px]">{error}</div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-[#1B1C22]/95 backdrop-blur-md border-b border-white/[0.08] text-[11.5px] text-[#9EA4B3]">
              <tr>
                <th className="py-2.5 pl-4">{m.colName}</th>
                <th className="py-2.5 px-2 w-28">{m.colSafety}</th>
                <th className="py-2.5 px-2 w-44">{m.colRatio}</th>
                <th className="py-2.5 px-2 text-right w-24">{m.colFileCount}</th>
                <th className="py-2.5 px-3 text-right w-28">{m.colSize}</th>
                <th className="py-2.5 pr-4 text-right w-14">{m.colOpen}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] text-[12.5px]">
              {nodes.map((n) => {
                const pctNum = totalInDir > 0 ? (n.sizeBytes / totalInDir) * 100 : 0;
                return (
                  <tr
                    key={n.fullPath}
                    onClick={() => n.isDir && setCurrentPath(n.fullPath)}
                    className={`transition-colors ${
                      n.isDir
                        ? "hover:bg-white/[0.05] cursor-pointer"
                        : "hover:bg-white/[0.02]"
                    }`}
                  >
                    <td className="py-2.5 pl-4">
                      <div className="flex items-center gap-2.5">
                        {n.isDir ? (
                          <Folder className="w-4 h-4 text-[#FFD43B] shrink-0" />
                        ) : (
                          <File className="w-4 h-4 text-[#8E94A2] shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="font-medium text-white truncate max-w-[300px]">
                            {n.name}
                          </div>
                          <div className="text-[11px] text-[#8E94A2] truncate">
                            {n.note}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-2">{badgeForProtection(n.protection)}</td>
                    <td className="py-2.5 px-2">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full bg-black/45 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#FFD43B] to-[#38C9A4]"
                            style={{ width: `${Math.min(pctNum, 100)}%` }}
                          />
                        </div>
                        <span className="text-[11px] text-[#9EA4B3] tabular-nums w-11 text-right">
                          {formatPercent(n.sizeBytes, totalInDir)}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-2 text-right text-[#B4BAC6] tabular-nums">
                      {formatNumber(n.fileCount)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold text-[#FFE899] tabular-nums">
                      {formatBytes(n.sizeBytes)}
                    </td>
                    <td
                      className="py-2.5 pr-4 text-right"
                      onClick={(e) => {
                        e.stopPropagation();
                        openInExplorer(n.fullPath, n.isDir);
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
        )}
      </div>
    </div>
  );
}
