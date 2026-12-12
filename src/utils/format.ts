import type { SafetyTier } from "../types";

export function formatBytes(bytes: number, decimals = 2): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const k = 1024;
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(
    Math.floor(Math.log(bytes) / Math.log(k)),
    units.length - 1
  );
  const value = bytes / Math.pow(k, i);
  const d = i === 0 ? 0 : value >= 100 ? 1 : decimals;
  return `${value.toFixed(d)} ${units[i]}`;
}

export function formatPercent(part: number, total: number): string {
  if (total <= 0) return "0%";
  const pct = (part / total) * 100;
  if (pct > 0 && pct < 0.1) return "<0.1%";
  return `${pct.toFixed(1)}%`;
}

export function formatNumber(n: number): string {
  return n.toLocaleString("zh-CN");
}

export const TIER_META: Record<
  SafetyTier,
  {
    label: string;
    shortLabel: string;
    badgeClass: string;
    borderClass: string;
    accentText: string;
  }
> = {
  safe: {
    label: "零影响 · 推荐清理",
    shortLabel: "零影响",
    badgeClass:
      "bg-[#38C9A4]/15 text-[#5CE6C1] border border-[#38C9A4]/35",
    borderClass: "border-[#38C9A4]/25 hover:border-[#38C9A4]/50",
    accentText: "text-[#5CE6C1]",
  },
  optional: {
    label: "不影响游玩 · 按需选择",
    shortLabel: "按需可选",
    badgeClass:
      "bg-[#D3BC8E]/15 text-[#F4E7C5] border border-[#D3BC8E]/35",
    borderClass: "border-[#D3BC8E]/20 hover:border-[#D3BC8E]/45",
    accentText: "text-[#E6D3A8]",
  },
  advanced: {
    label: "进阶减负 · 校验将补回",
    shortLabel: "进阶选项",
    badgeClass:
      "bg-[#F59E56]/15 text-[#FDBA74] border border-[#F59E56]/35",
    borderClass: "border-[#F59E56]/20 hover:border-[#F59E56]/45",
    accentText: "text-[#FDBA74]",
  },
  caution: {
    label: "个人文件 · 谨慎清理",
    shortLabel: "个人文件",
    badgeClass:
      "bg-[#F26D7D]/15 text-[#FDA4AF] border border-[#F26D7D]/35",
    borderClass: "border-[#F26D7D]/20 hover:border-[#F26D7D]/45",
    accentText: "text-[#FDA4AF]",
  },
};
