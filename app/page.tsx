"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Languages } from "lucide-react";
import type {
  Mode,
  SavedSession,
  SourceLang,
  Suggestion,
  TranscriptEntry,
  TranslateResponse,
  SuggestResponse,
  ApiError,
} from "@/types";
import {
  createTranscriber,
  defaultTranscriberKind,
  isWebSpeechSupported,
  type Transcriber,
  type TranscriberKind,
} from "@/lib/speech";
import {
  deleteSession as deleteStoredSession,
  downloadSession,
  listSessions,
  saveSession,
} from "@/lib/sessions";
import ModeToggle from "@/components/ModeToggle";
import ControlBar from "@/components/ControlBar";
import TranscriptPanel from "@/components/TranscriptPanel";
import SuggestionCard from "@/components/SuggestionCard";
import SavedSessions from "@/components/SavedSessions";

const TRANSLATE_DEBOUNCE_MS = 800;
const STORAGE_KEY = "language-agent.transcript.v1";

export default function Page() {
  const [mode, setMode] = useState<Mode>("meeting");
  const [sourceLang, setSourceLang] = useState<SourceLang>("en-US");
  const [listening, setListening] = useState(false);
  const [entries, setEntries] = useState<TranscriptEntry[]>([]);
  const [interim, setInterim] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [supported, setSupported] = useState(true);
  const [transcriberKind] = useState<TranscriberKind>(() => defaultTranscriberKind());
  const [micLevel, setMicLevel] = useState(0);
  const [sessions, setSessions] = useState<SavedSession[]>([]);
  const [savedFlash, setSavedFlash] = useState<string | null>(null);

  const transcriberRef = useRef<Transcriber | null>(null);
  const pendingFinalRef = useRef<string>("");
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const modeRef = useRef(mode);
  const sourceLangRef = useRef(sourceLang);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  useEffect(() => {
    sourceLangRef.current = sourceLang;
  }, [sourceLang]);

  // hydrate from localStorage
  useEffect(() => {
    // Whisper works everywhere with MediaRecorder; Web Speech needs the browser API
    if (transcriberKind === "webspeech") setSupported(isWebSpeechSupported());
    else setSupported(typeof MediaRecorder !== "undefined");
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as TranscriptEntry[];
        if (Array.isArray(parsed)) setEntries(parsed);
      }
    } catch {
      /* ignore */
    }
    setSessions(listSessions());
  }, [transcriberKind]);

  // persist transcript
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(-100)));
    } catch {
      /* ignore quota errors */
    }
  }, [entries]);

  const translateEntry = useCallback(
    async (id: string, text: string, lang: SourceLang, m: Mode) => {
      try {
        const res = await fetch("/api/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, sourceLang: lang, mode: m }),
        });
        const data = (await res.json()) as TranslateResponse | ApiError;
        if (!res.ok || "error" in data) {
          const msg = "error" in data ? data.error : "Translation failed";
          setError(msg);
          setEntries((prev) =>
            prev.map((e) => (e.id === id ? { ...e, vietnamese: "" } : e))
          );
          return;
        }
        setEntries((prev) =>
          prev.map((e) => (e.id === id ? { ...e, vietnamese: data.vietnamese } : e))
        );
      } catch (err) {
        setError((err as Error).message);
        setEntries((prev) =>
          prev.map((e) => (e.id === id ? { ...e, vietnamese: "" } : e))
        );
      }
    },
    []
  );

  const flushFinalToEntry = useCallback(() => {
    const text = pendingFinalRef.current.trim();
    pendingFinalRef.current = "";
    if (!text) return;
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const lang = sourceLangRef.current;
    const m = modeRef.current;
    const entry: TranscriptEntry = {
      id,
      source: text,
      vietnamese: null,
      sourceLang: lang,
      timestamp: Date.now(),
    };
    setEntries((prev) => [...prev, entry]);
    void translateEntry(id, text, lang, m);
  }, [translateEntry]);

  const scheduleFlush = useCallback(() => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      flushFinalToEntry();
    }, TRANSLATE_DEBOUNCE_MS);
  }, [flushFinalToEntry]);

  // build the transcriber once
  const ensureTranscriber = useCallback((): Transcriber => {
    if (transcriberRef.current) return transcriberRef.current;
    const t = createTranscriber(transcriberKind);
    t.onFinal((text) => {
      pendingFinalRef.current = (pendingFinalRef.current + " " + text).trim();
      setInterim("");
      scheduleFlush();
    });
    t.onInterim((text) => setInterim(text));
    t.onError((err) => {
      setError(err);
      setListening(false);
    });
    t.onLevel?.((rms) => setMicLevel(rms));
    t.setLanguage(sourceLangRef.current);
    transcriberRef.current = t;
    return t;
  }, [scheduleFlush, transcriberKind]);

  // keep transcriber language in sync
  useEffect(() => {
    transcriberRef.current?.setLanguage(sourceLang);
  }, [sourceLang]);

  const toggleListen = useCallback(async () => {
    setError(null);
    if (listening) {
      transcriberRef.current?.stop();
      setListening(false);
      flushFinalToEntry();
      return;
    }
    const t = ensureTranscriber();
    await t.start();
    setListening(true);
  }, [listening, ensureTranscriber, flushFinalToEntry]);

  const onSuggest = useCallback(async () => {
    setError(null);
    setSuggestLoading(true);
    try {
      const lastN = entries.slice(-20).map((e) => e.source);
      const res = await fetch("/api/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: lastN, mode, sourceLang }),
      });
      const data = (await res.json()) as SuggestResponse | ApiError;
      if (!res.ok || "error" in data) {
        setError("error" in data ? data.error : "Suggestion failed");
        setSuggestions([]);
      } else {
        setSuggestions(data.suggestions);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSuggestLoading(false);
    }
  }, [entries, mode, sourceLang]);

  const onClear = useCallback(() => {
    setEntries([]);
    setSuggestions([]);
    setInterim("");
    pendingFinalRef.current = "";
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }, []);

  const onSave = useCallback(() => {
    if (entries.length === 0) return;
    const session = saveSession({ entries, mode, sourceLang });
    downloadSession(session);
    setSessions(listSessions());
    setSavedFlash(`Đã lưu "${session.title}"`);
    setTimeout(() => setSavedFlash(null), 2500);
  }, [entries, mode, sourceLang]);

  const onLoadSession = useCallback((s: SavedSession) => {
    setEntries(s.entries);
    setMode(s.mode);
    setSourceLang(s.sourceLang);
    setSuggestions([]);
    setInterim("");
    setError(null);
  }, []);

  const onDeleteSession = useCallback((id: string) => {
    deleteStoredSession(id);
    setSessions(listSessions());
  }, []);

  const canSuggest = useMemo(() => entries.length > 0, [entries.length]);
  const canSave = entries.length > 0;

  return (
    <main className="mx-auto flex h-full w-full max-w-4xl flex-1 flex-col gap-4 overflow-hidden p-4 sm:p-6">
      <header className="flex flex-col gap-1">
        <div className="flex items-center gap-2 text-slate-900">
          <Languages size={22} />
          <h1 className="text-xl font-bold sm:text-2xl">Trợ lý ngôn ngữ</h1>
          <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-600">
            {transcriberKind === "whisper" ? "Whisper" : "Web Speech"}
          </span>
        </div>
        <p className="text-sm text-slate-500">
          Phiên dịch trực tiếp · Gợi ý câu trả lời ·{" "}
          <span className="italic">Live translation & response suggestions</span>
        </p>
        {listening && (
          <div className="mt-1 flex items-center gap-2">
            <span className="text-xs text-slate-500">Mic:</span>
            <div className="h-2 w-40 overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full transition-[width] duration-100 ${
                  micLevel > 0.01 ? "bg-emerald-500" : "bg-slate-300"
                }`}
                style={{ width: `${Math.min(100, micLevel * 400)}%` }}
              />
            </div>
            <span className="font-mono text-[10px] text-slate-400">
              {micLevel.toFixed(3)}
            </span>
          </div>
        )}
      </header>

      {!supported && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>
            {transcriberKind === "whisper"
              ? "Trình duyệt này không hỗ trợ MediaRecorder. Hãy dùng Chrome, Edge, Safari hoặc Firefox mới."
              : "Trình duyệt này không hỗ trợ Web Speech API. Hãy mở bằng Chrome hoặc Edge."}
          </span>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <ModeToggle
          mode={mode}
          sourceLang={sourceLang}
          onModeChange={setMode}
          onLangChange={setSourceLang}
          disabled={listening}
        />
        <ControlBar
          listening={listening}
          suggestLoading={suggestLoading}
          onToggleListen={toggleListen}
          onSuggest={onSuggest}
          onSave={onSave}
          onClear={onClear}
          canSuggest={canSuggest}
          canSave={canSave}
        />
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {savedFlash && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          ✓ {savedFlash}
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
        <section className="flex min-h-0 flex-col">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
            Hội thoại
          </h2>
          <div className="min-h-0 flex-1">
            <TranscriptPanel entries={entries} interim={interim} listening={listening} />
          </div>
        </section>

        <section className="flex min-h-0 flex-col gap-3 overflow-y-auto">
          <div className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
              Gợi ý câu trả lời
            </h2>
            <div className="flex flex-col gap-3">
              {suggestions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-400">
                  Nhấn <span className="font-medium text-slate-600">Gợi ý câu trả lời</span>{" "}
                  khi bạn muốn xem 3 câu có thể nói tiếp.
                </div>
              ) : (
                suggestions.map((s, i) => (
                  <SuggestionCard
                    key={`${i}-${s.label}`}
                    suggestion={s}
                    speakLang={mode === "meeting" ? "en-US" : sourceLang}
                  />
                ))
              )}
            </div>
          </div>

          <SavedSessions
            sessions={sessions}
            onLoad={onLoadSession}
            onDelete={onDeleteSession}
          />
        </section>
      </div>
    </main>
  );
}
