"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, Download, Trash2, FolderOpen, Briefcase, ShoppingBag } from "lucide-react";
import type { SavedSession } from "@/types";
import { downloadSession } from "@/lib/sessions";

type Props = {
  sessions: SavedSession[];
  onLoad: (session: SavedSession) => void;
  onDelete: (id: string) => void;
};

export default function SavedSessions({ sessions, onLoad, onDelete }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-semibold text-slate-700 hover:bg-slate-50 rounded-2xl"
      >
        <span className="flex items-center gap-2">
          {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          <FolderOpen size={16} />
          Cuộc hội thoại đã lưu
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
            {sessions.length}
          </span>
        </span>
      </button>

      {open && (
        <div className="border-t border-slate-100">
          {sessions.length === 0 ? (
            <p className="p-4 text-center text-sm text-slate-400">
              Chưa có cuộc hội thoại nào được lưu.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {sessions.map((s) => (
                <li key={s.id} className="flex items-center gap-2 p-3">
                  <span className="text-slate-400">
                    {s.mode === "meeting" ? <Briefcase size={14} /> : <ShoppingBag size={14} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800">{s.title}</p>
                    <p className="text-xs text-slate-500">
                      {s.entries.length} câu · {new Date(s.savedAt).toLocaleString()}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onLoad(s)}
                    className="rounded-full px-2 py-1 text-xs text-slate-600 transition hover:bg-slate-100"
                    title="Mở lại"
                  >
                    Mở
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadSession(s)}
                    className="rounded-full p-1.5 text-slate-500 transition hover:bg-slate-100"
                    title="Tải xuống .txt"
                  >
                    <Download size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (confirm(`Xoá "${s.title}"?`)) onDelete(s.id);
                    }}
                    className="rounded-full p-1.5 text-rose-500 transition hover:bg-rose-50"
                    title="Xoá"
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
