"use client";

import { Briefcase, ShoppingBag } from "lucide-react";
import type { Mode, SourceLang } from "@/types";

type Props = {
  mode: Mode;
  sourceLang: SourceLang;
  onModeChange: (m: Mode) => void;
  onLangChange: (l: SourceLang) => void;
  disabled?: boolean;
};

export default function ModeToggle({ mode, sourceLang, onModeChange, onLangChange, disabled }: Props) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
      <div className="inline-flex rounded-full border border-slate-200 bg-white p-1 shadow-sm">
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            onModeChange("meeting");
            onLangChange("en-US");
          }}
          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition ${
            mode === "meeting"
              ? "bg-slate-900 text-white"
              : "text-slate-600 hover:bg-slate-100"
          } disabled:opacity-50`}
        >
          <Briefcase size={14} />
          Họp
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => onModeChange("daily")}
          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition ${
            mode === "daily"
              ? "bg-slate-900 text-white"
              : "text-slate-600 hover:bg-slate-100"
          } disabled:opacity-50`}
        >
          <ShoppingBag size={14} />
          Hằng ngày
        </button>
      </div>

      {mode === "daily" && (
        <div className="inline-flex rounded-full border border-slate-200 bg-white p-1 shadow-sm">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onLangChange("sv-SE")}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
              sourceLang === "sv-SE"
                ? "bg-blue-600 text-white"
                : "text-slate-600 hover:bg-slate-100"
            } disabled:opacity-50`}
          >
            🇸🇪 Svenska
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onLangChange("en-US")}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
              sourceLang === "en-US"
                ? "bg-blue-600 text-white"
                : "text-slate-600 hover:bg-slate-100"
            } disabled:opacity-50`}
          >
            🇬🇧 English
          </button>
        </div>
      )}
    </div>
  );
}
