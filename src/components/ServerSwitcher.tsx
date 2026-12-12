import { Globe, RotateCcw, AlertTriangle } from "lucide-react";
import type { ServerChannel } from "../types";
import { SERVER_META } from "../utils/theme";
import { useI18n } from "../i18n";

interface ServerSwitcherProps {
  gameName: string;
  detectedServer: ServerChannel;
  selectedServer: ServerChannel;
  disabled?: boolean;
  compact?: boolean;
  onChange: (server: ServerChannel) => void;
}

const SERVERS: ServerChannel[] = ["cn_official", "cn_bilibili", "global"];

export function ServerSwitcher({
  gameName,
  detectedServer,
  selectedServer,
  disabled = false,
  compact = false,
  onChange,
}: ServerSwitcherProps) {
  const { m } = useI18n();
  const isOverridden = selectedServer !== detectedServer;

  return (
    <div className={compact ? "space-y-2" : "space-y-2.5"}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[12px] text-[#A7ADB9] flex items-center gap-1.5">
          <Globe className="w-3.5 h-3.5 text-[#FFD43B]" />
          {gameName} · {m.serverChannelTitle}
        </span>

        <div className="flex items-center gap-1 bg-black/35 p-1 rounded-full border border-white/[0.08]">
          {SERVERS.map((srv) => {
            const active = selectedServer === srv;
            const isDetected = detectedServer === srv;
            const meta = SERVER_META[srv];
            const localized = m.servers[srv];
            return (
              <button
                key={srv}
                disabled={disabled}
                onClick={() => onChange(srv)}
                className={`px-3 py-1 rounded-full text-[12px] font-medium border transition-all cursor-pointer disabled:opacity-45 flex items-center gap-1 ${
                  active
                    ? meta.badgeClass
                    : "border-transparent text-[#9EA4B3] hover:text-white hover:bg-white/[0.05]"
                }`}
              >
                <span>{localized.shortLabel}</span>
                {isDetected && (
                  <span className="text-[9.5px] opacity-80 px-1 rounded bg-white/[0.1]">
                    {m.serverLocalTag}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {isOverridden && (
          <button
            disabled={disabled}
            onClick={() => onChange(detectedServer)}
            className="text-[11.5px] text-[#FFD43B] hover:text-[#FFE899] flex items-center gap-1 cursor-pointer disabled:opacity-45"
          >
            <RotateCcw className="w-3 h-3" />
            {m.serverRestoreAuto}
          </button>
        )}
      </div>

      {isOverridden && (
        <div className="rounded-xl bg-[#F59E56]/12 border border-[#F59E56]/35 px-3 py-2 text-[11.5px] text-[#FDBA74] flex items-start gap-2">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>
            {m.serverOverrideNotice(
              gameName,
              m.servers[selectedServer].label,
              m.servers[detectedServer].label
            )}
          </span>
        </div>
      )}
    </div>
  );
}
