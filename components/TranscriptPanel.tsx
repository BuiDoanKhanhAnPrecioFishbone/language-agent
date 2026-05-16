"use client";

import { useEffect, useRef } from "react";
import { Volume2 } from "lucide-react";
import type { TranscriptEntry } from "@/types";
import { speak } from "@/lib/speech";

type Props = {
  entries: TranscriptEntry[];
  interim: string;
  listening: boolean;
};

export default function TranscriptPanel({ entries, interim, listening }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [entries.length, interim]);

  return (
    <div className="flex h-full flex-col gap-3 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      {entries.length === 0 && !interim && (
        <div className="flex h-full items-center justify-center text-center text-sm text-slate-400">
          {listening
            ? "Đang nghe... hãy nói gì đó bằng tiếng Anh hoặc Thuỵ Điển."
            : "Nhấn 'Bắt đầu nghe' để bắt đầu."}
        </div>
      )}

      {entries.map((e) => (
        <div key={e.id} className="rounded-xl bg-slate-50 p-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-medium text-slate-900">{e.source}</p>
            <button
              type="button"
              onClick={() => speak(e.source, e.sourceLang)}
              className="rounded-full p-1 text-slate-400 transition hover:bg-slate-200 hover:text-slate-700"
              aria-label="Nghe lại"
            >
              <Volume2 size={14} />
            </button>
          </div>
          {e.vietnamese === null ? (
            <p className="mt-1 text-sm italic text-slate-400">Đang dịch...</p>
          ) : e.vietnamese === "" ? null : (
            <p className="mt-1 text-sm text-blue-700">{e.vietnamese}</p>
          )}
        </div>
      ))}

      {interim && (
        <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/50 p-3">
          <p className="text-sm italic text-slate-500">{interim}</p>
        </div>
      )}

      <div ref={bottomRef} />
    </div>
  );
}
