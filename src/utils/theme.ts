import type { GameKind, ServerChannel } from "../types";

export const SERVER_META: Record<
  ServerChannel,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  cn_official: {
    label: "国服 · 官服",
    shortLabel: "官服",
    badgeClass: "bg-[#D3BC8E]/15 text-[#F4E7C5] border-[#D3BC8E]/40",
  },
  cn_bilibili: {
    label: "国服 · B站服",
    shortLabel: "B站服",
    badgeClass: "bg-[#FB7299]/15 text-[#FDA4C0] border-[#FB7299]/40",
  },
  global: {
    label: "国际服 (Global)",
    shortLabel: "国际服",
    badgeClass: "bg-[#4F8EF7]/15 text-[#93C5FD] border-[#4F8EF7]/40",
  },
};

export interface GameTheme {
  shortName: string;
  badgeLetter: string;
  accentHex: string;
  secondaryHex: string;
  badgeBg: string;
  activeBorder: string;
  glowBg: string;
  worldSubtitle: string;
}

export const GAME_THEMES: Record<GameKind, GameTheme> = {
  genshin: {
    shortName: "原神",
    badgeLetter: "原",
    accentHex: "#D3BC8E",
    secondaryHex: "#38C9A4",
    badgeBg: "from-[#352C1B] to-[#1A1D2B] border-[#D3BC8E]/45 text-[#F6E9CE]",
    activeBorder: "border-[#D3BC8E]/50 bg-gradient-to-r from-[#D3BC8E]/18 to-[#D3BC8E]/4",
    glowBg: "bg-[#D3BC8E]/10",
    worldSubtitle: "提瓦特大陆 · StreamingAssets / AudioAssets / VideoAssets",
  },
  star_rail: {
    shortName: "星穹铁道",
    badgeLetter: "铁",
    accentHex: "#7FB3FF",
    secondaryHex: "#E6C67C",
    badgeBg: "from-[#1A2A4A] to-[#15182B] border-[#7FB3FF]/45 text-[#BBD7FF]",
    activeBorder: "border-[#7FB3FF]/50 bg-gradient-to-r from-[#7FB3FF]/18 to-[#7FB3FF]/4",
    glowBg: "bg-[#7FB3FF]/12",
    worldSubtitle: "星穹列车 · Asb / AudioPackage / Video / Persistent",
  },
  zzz: {
    shortName: "绝区零",
    badgeLetter: "绝",
    accentHex: "#C9F23B",
    secondaryHex: "#FF7A38",
    badgeBg: "from-[#283014] to-[#191B24] border-[#C9F23B]/45 text-[#DCF975]",
    activeBorder: "border-[#C9F23B]/45 bg-gradient-to-r from-[#C9F23B]/15 to-[#FF7A38]/5",
    glowBg: "bg-[#C9F23B]/10",
    worldSubtitle: "新艾利都 · Blocks / Audio / Video HD / Persistent",
  },
};
