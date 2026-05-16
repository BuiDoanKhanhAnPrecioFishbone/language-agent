import type { Mode, SavedSession, SourceLang, TranscriptEntry } from "@/types";

const SESSIONS_KEY = "language-agent.sessions.v1";
const MAX_SESSIONS = 50;

function safeParse(raw: string | null): SavedSession[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedSession[]) : [];
  } catch {
    return [];
  }
}

export function listSessions(): SavedSession[] {
  if (typeof window === "undefined") return [];
  return safeParse(localStorage.getItem(SESSIONS_KEY)).sort(
    (a, b) => b.savedAt - a.savedAt
  );
}

export function saveSession(input: {
  entries: TranscriptEntry[];
  mode: Mode;
  sourceLang: SourceLang;
  title?: string;
}): SavedSession {
  const session: SavedSession = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: input.title?.trim() || autoTitle(input.entries),
    mode: input.mode,
    sourceLang: input.sourceLang,
    savedAt: Date.now(),
    entries: input.entries,
  };
  const existing = listSessions();
  const next = [session, ...existing].slice(0, MAX_SESSIONS);
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(next));
  return session;
}

export function deleteSession(id: string): void {
  const next = listSessions().filter((s) => s.id !== id);
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(next));
}

export function autoTitle(entries: TranscriptEntry[]): string {
  const ts = entries[0]?.timestamp ?? Date.now();
  const d = new Date(ts);
  const pad = (n: number) => n.toString().padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function sessionToText(session: SavedSession): string {
  const lines: string[] = [];
  lines.push(`# ${session.title}`);
  lines.push(
    `Mode: ${session.mode === "meeting" ? "Họp" : "Hằng ngày"} · Lang: ${session.sourceLang}`
  );
  lines.push(`Saved: ${new Date(session.savedAt).toLocaleString()}`);
  lines.push("=".repeat(60));
  lines.push("");
  for (const e of session.entries) {
    const ts = new Date(e.timestamp);
    const pad = (n: number) => n.toString().padStart(2, "0");
    const stamp = `${pad(ts.getHours())}:${pad(ts.getMinutes())}:${pad(ts.getSeconds())}`;
    lines.push(`[${stamp}] ${e.source}`);
    if (e.vietnamese) lines.push(`           → ${e.vietnamese}`);
    lines.push("");
  }
  return lines.join("\n");
}

export function downloadSession(session: SavedSession): void {
  const text = sessionToText(session);
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${session.title.replace(/[^\w\s.-]/g, "_")}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
