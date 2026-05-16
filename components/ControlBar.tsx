"use client";

import { Mic, MicOff, Sparkles, Trash2, Loader2, Save } from "lucide-react";

type Props = {
  listening: boolean;
  suggestLoading: boolean;
  onToggleListen: () => void;
  onSuggest: () => void;
  onSave: () => void;
  onClear: () => void;
  canSuggest: boolean;
  canSave: boolean;
};

export default function ControlBar({
  listening,
  suggestLoading,
  onToggleListen,
  onSuggest,
  onSave,
  onClear,
  canSuggest,
  canSave,
}: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={onToggleListen}
        className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold shadow-sm transition ${
          listening
            ? "bg-rose-600 text-white hover:bg-rose-700"
            : "bg-slate-900 text-white hover:bg-slate-800"
        }`}
      >
        {listening ? <MicOff size={16} /> : <Mic size={16} />}
        {listening ? "Dừng nghe" : "Bắt đầu nghe"}
      </button>

      <button
        type="button"
        onClick={onSuggest}
        disabled={!canSuggest || suggestLoading}
        className="flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {suggestLoading ? (
          <Loader2 size={16} className="animate-spin" />
        ) : (
          <Sparkles size={16} />
        )}
        Gợi ý câu trả lời
      </button>

      <button
        type="button"
        onClick={onSave}
        disabled={!canSave}
        className="flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Save size={14} />
        Lưu
      </button>

      <button
        type="button"
        onClick={onClear}
        className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 transition hover:bg-slate-50"
      >
        <Trash2 size={14} />
        Xoá
      </button>
    </div>
  );
}
