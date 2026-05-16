import type { SourceLang } from "@/types";

export interface Transcriber {
  start(): Promise<void>;
  stop(): void;
  setLanguage(lang: SourceLang): void;
  onFinal(cb: (text: string) => void): void;
  onInterim(cb: (text: string) => void): void;
  onError(cb: (err: string) => void): void;
  onLevel?(cb: (rms: number) => void): void;
}

type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
};

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function isWebSpeechSupported(): boolean {
  return getRecognitionCtor() !== null;
}

export class WebSpeechTranscriber implements Transcriber {
  private recog: SpeechRecognitionLike | null = null;
  private lang: SourceLang = "en-US";
  private wantRunning = false;
  private onFinalCb: ((t: string) => void) | null = null;
  private onInterimCb: ((t: string) => void) | null = null;
  private onErrorCb: ((e: string) => void) | null = null;

  async start(): Promise<void> {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      this.onErrorCb?.(
        "Trình duyệt này không hỗ trợ nhận dạng giọng nói. Hãy dùng Chrome hoặc Edge."
      );
      return;
    }
    // request mic permission explicitly so the user sees a clear prompt
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // immediately stop the explicit stream; Web Speech opens its own
      stream.getTracks().forEach((t) => t.stop());
    } catch {
      this.onErrorCb?.("Không truy cập được microphone. Hãy cấp quyền.");
      return;
    }
    this.wantRunning = true;
    this.spawn(Ctor);
  }

  private spawn(Ctor: SpeechRecognitionCtor) {
    const r = new Ctor();
    r.lang = this.lang;
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        const text = res[0].transcript;
        if (res.isFinal) {
          this.onFinalCb?.(text.trim());
        } else {
          interim += text;
        }
      }
      if (interim) this.onInterimCb?.(interim.trim());
    };
    r.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      this.onErrorCb?.(`Lỗi nhận dạng: ${e.error}`);
    };
    r.onend = () => {
      // browser auto-stops after ~60s — restart if user still wants it on
      if (this.wantRunning) {
        try {
          r.start();
        } catch {
          // brief retry
          setTimeout(() => {
            if (this.wantRunning) {
              try {
                r.start();
              } catch {
                /* give up silently */
              }
            }
          }, 250);
        }
      }
    };
    try {
      r.start();
      this.recog = r;
    } catch (err) {
      this.onErrorCb?.(`Không khởi động được: ${(err as Error).message}`);
    }
  }

  stop(): void {
    this.wantRunning = false;
    try {
      this.recog?.stop();
    } catch {
      /* ignore */
    }
    this.recog = null;
  }

  setLanguage(lang: SourceLang): void {
    this.lang = lang;
    if (this.recog) {
      // restart so language change takes effect
      const wasRunning = this.wantRunning;
      this.stop();
      if (wasRunning) void this.start();
    }
  }

  onFinal(cb: (text: string) => void): void {
    this.onFinalCb = cb;
  }
  onInterim(cb: (text: string) => void): void {
    this.onInterimCb = cb;
  }
  onError(cb: (err: string) => void): void {
    this.onErrorCb = cb;
  }
}

export type TranscriberKind = "webspeech" | "whisper";

export class WhisperTranscriber implements Transcriber {
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private lang: SourceLang = "en-US";
  private mimeType = "";
  private wantRunning = false;
  private onFinalCb: ((t: string) => void) | null = null;
  private onInterimCb: ((t: string) => void) | null = null;
  private onErrorCb: ((e: string) => void) | null = null;
  private onLevelCb: ((rms: number) => void) | null = null;

  // VAD-driven chunking: rotate when the speaker naturally pauses,
  // so Whisper always gets complete utterances (not mid-word fragments).
  private readonly RMS_THRESHOLD = 0.01;
  // Rotate after this much continuous silence (after speech was heard).
  private readonly SILENCE_MS = 700;
  // Minimum chunk length — don't rotate on micro-pauses.
  private readonly MIN_CHUNK_MS = 1500;
  // Hard cap — force rotate if someone monologues without pause.
  private readonly MAX_CHUNK_MS = 25000;

  private chunkStartedAt = 0;
  private silenceStartedAt: number | null = null;
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserBuf: Uint8Array<ArrayBuffer> | null = null;
  private rmsTimer: ReturnType<typeof setInterval> | null = null;
  private peakRms = 0;
  private chunkHadSpeech = false;
  private lastTranscript = "";

  async start(): Promise<void> {
    if (this.wantRunning) return;
    if (typeof navigator === "undefined" || !navigator.mediaDevices) {
      this.onErrorCb?.("Trình duyệt không hỗ trợ thu âm.");
      return;
    }
    if (typeof MediaRecorder === "undefined") {
      this.onErrorCb?.("Trình duyệt không hỗ trợ MediaRecorder.");
      return;
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch {
      this.onErrorCb?.("Không truy cập được microphone. Hãy cấp quyền.");
      return;
    }

    this.mimeType = pickMimeType();
    this.wantRunning = true;
    await this.setupAnalyser();
    this.startRecorder();
    // rotation is now driven by VAD in sampleRms(), not a fixed timer
  }

  private async setupAnalyser() {
    if (!this.stream) return;
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      // Chrome starts AudioContext in "suspended" state after an async gap.
      // Resume so the analyser actually receives samples.
      if (ctx.state === "suspended") {
        try {
          await ctx.resume();
        } catch {
          /* ignore */
        }
      }
      const src = ctx.createMediaStreamSource(this.stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      src.connect(analyser);
      this.audioCtx = ctx;
      this.analyser = analyser;
      this.analyserBuf = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      this.rmsTimer = setInterval(() => this.sampleRms(), 100);
      console.log("[Whisper] audio analyser ready, ctx.state =", ctx.state);
    } catch (err) {
      console.warn("[Whisper] analyser setup failed:", err);
    }
  }

  private sampleRms() {
    if (!this.analyser || !this.analyserBuf) return;
    this.analyser.getByteTimeDomainData(this.analyserBuf);
    let sumSq = 0;
    for (let i = 0; i < this.analyserBuf.length; i++) {
      const v = (this.analyserBuf[i] - 128) / 128;
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / this.analyserBuf.length);
    if (rms > this.peakRms) this.peakRms = rms;
    this.onLevelCb?.(rms);

    const now = Date.now();
    const chunkAge = now - this.chunkStartedAt;

    if (rms > this.RMS_THRESHOLD) {
      // speech detected
      this.chunkHadSpeech = true;
      this.silenceStartedAt = null;
    } else if (this.chunkHadSpeech) {
      // silence after speech — start (or continue) counting the pause
      if (this.silenceStartedAt === null) this.silenceStartedAt = now;
      const silenceFor = now - this.silenceStartedAt;
      if (silenceFor >= this.SILENCE_MS && chunkAge >= this.MIN_CHUNK_MS) {
        this.rotate();
        return;
      }
    }

    // hard cap — long monologue with no pause
    if (this.chunkHadSpeech && chunkAge >= this.MAX_CHUNK_MS) {
      this.rotate();
    }
  }

  private startRecorder() {
    if (!this.stream) return;
    const opts: MediaRecorderOptions = this.mimeType ? { mimeType: this.mimeType } : {};
    const r = new MediaRecorder(this.stream, opts);
    this.chunks = [];
    this.peakRms = 0;
    this.chunkHadSpeech = false;
    const hadSpeechRef = { value: false };
    const peakRef = { value: 0 };
    // capture VAD state at stop time, not in async onstop (which fires later)
    r.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) this.chunks.push(e.data);
    };
    r.onstop = () => {
      const blob = new Blob(this.chunks, { type: this.mimeType || "audio/webm" });
      this.chunks = [];
      const peak = peakRef.value.toFixed(3);
      if (blob.size <= 1500) {
        console.log(`[Whisper] skip: blob too small (${blob.size}B, peakRms=${peak})`);
        return;
      }
      if (!hadSpeechRef.value) {
        console.log(
          `[Whisper] skip: no speech detected (peakRms=${peak} < ${this.RMS_THRESHOLD}). If you spoke, lower RMS_THRESHOLD or check mic input.`
        );
        return;
      }
      console.log(`[Whisper] upload: ${blob.size}B, peakRms=${peak}`);
      void this.upload(blob);
    };
    r.start();
    this.recorder = r;
    this.chunkStartedAt = Date.now();
    this.silenceStartedAt = null;
    // expose refs so rotate() can snapshot them right before stopping
    (r as MediaRecorder & { __vad?: typeof hadSpeechRef }).__vad = hadSpeechRef;
    (r as MediaRecorder & { __peak?: typeof peakRef }).__peak = peakRef;
  }

  private rotate() {
    if (!this.wantRunning) return;
    const r = this.recorder;
    if (r && r.state === "recording") {
      const vad = (r as MediaRecorder & { __vad?: { value: boolean } }).__vad;
      const peak = (r as MediaRecorder & { __peak?: { value: number } }).__peak;
      if (vad) vad.value = this.chunkHadSpeech;
      if (peak) peak.value = this.peakRms;
      r.stop();
    }
    // reset for the next chunk
    this.peakRms = 0;
    this.chunkHadSpeech = false;
    if (this.wantRunning) this.startRecorder();
  }

  private async upload(blob: Blob) {
    this.onInterimCb?.("…");
    try {
      const form = new FormData();
      const ext = this.mimeType.includes("ogg")
        ? "ogg"
        : this.mimeType.includes("mp4")
          ? "mp4"
          : "webm";
      form.append("audio", blob, `chunk.${ext}`);
      form.append("language", this.lang === "sv-SE" ? "sv" : "en");
      if (this.lastTranscript) form.append("prompt", this.lastTranscript.slice(-200));
      const res = await fetch("/api/transcribe", { method: "POST", body: form });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok) {
        this.onErrorCb?.(data.error ?? "Whisper failed");
        return;
      }
      const text = (data.text ?? "").trim();
      if (text) {
        this.lastTranscript = text;
        this.onFinalCb?.(text);
      }
    } catch (err) {
      this.onErrorCb?.((err as Error).message);
    } finally {
      this.onInterimCb?.("");
    }
  }

  stop(): void {
    this.wantRunning = false;
    if (this.rmsTimer) {
      clearInterval(this.rmsTimer);
      this.rmsTimer = null;
    }
    try {
      if (this.recorder && this.recorder.state === "recording") this.recorder.stop();
    } catch {
      /* ignore */
    }
    this.recorder = null;
    try {
      this.audioCtx?.close();
    } catch {
      /* ignore */
    }
    this.audioCtx = null;
    this.analyser = null;
    this.analyserBuf = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
  }

  setLanguage(lang: SourceLang): void {
    this.lang = lang;
  }

  onFinal(cb: (text: string) => void): void {
    this.onFinalCb = cb;
  }
  onInterim(cb: (text: string) => void): void {
    this.onInterimCb = cb;
  }
  onError(cb: (err: string) => void): void {
    this.onErrorCb = cb;
  }
  onLevel(cb: (rms: number) => void): void {
    this.onLevelCb = cb;
  }
}

function pickMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/ogg;codecs=opus",
    "audio/mp4",
  ];
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c)) return c;
  }
  return "";
}

export function createTranscriber(kind: TranscriberKind): Transcriber {
  return kind === "whisper" ? new WhisperTranscriber() : new WebSpeechTranscriber();
}

export function defaultTranscriberKind(): TranscriberKind {
  const flag = process.env.NEXT_PUBLIC_TRANSCRIBER;
  if (flag === "whisper" || flag === "webspeech") return flag;
  return "whisper";
}

export function speak(text: string, lang: "en-US" | "sv-SE" | "vi-VN") {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  u.rate = 0.95;
  window.speechSynthesis.speak(u);
}
