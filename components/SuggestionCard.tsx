"use client";

import { Volume2, Copy, Check } from "lucide-react";
import { useState } from "react";
import type { Suggestion, SourceLang } from "@/types";
import { speak } from "@/lib/speech";

type Props = {
  suggestion: Suggestion;
  speakLang: SourceLang;
};

export default function SuggestionCard({ suggestion, speakLang }: Props) {
  const [copied, setCopied] = useState(false);

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(suggestion.english);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="mb-2 inline-block rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
        {suggestion.label}
      </div>
      <p className="text-base font-medium text-slate-900">{suggestion.english}</p>
      <p className="mt-1 text-sm text-blue-700">{suggestion.vietnamese}</p>
      <p className="mt-2 text-xs italic text-slate-500">💡 {suggestion.tip}</p>

      <div className="mt-3 flex gap-2">
        <button
          type="button"
          onClick={() => speak(suggestion.english, speakLang)}
          className="flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800"
        >
          <Volume2 size={12} />
          Nghe
        </button>
        <button
          type="button"
          onClick={onCopy}
          className="flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
          {copied ? "Đã sao chép" : "Sao chép"}
        </button>
      </div>
    </div>
  );
}
