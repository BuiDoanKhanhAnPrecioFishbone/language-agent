import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";

const MAX_AUDIO_BYTES = 25 * 1024 * 1024; // OpenAI's limit

type WhisperResponse = { text?: string; error?: { message?: string } };

// Known Whisper hallucinations on silent / low-signal audio.
// Normalized: lowercased, punctuation/whitespace stripped.
const HALLUCINATIONS = new Set([
  "you",
  "thankyou",
  "thanks",
  "thanksforwatching",
  "thankyouforwatching",
  "thankyousomuch",
  "bye",
  "byebye",
  "okay",
  "ok",
  "uh",
  "um",
  "hmm",
  "mm",
  "yeah",
  "yes",
  "no",
  "music",
  "applause",
  "laughter",
  "silence",
  "subtitlesbytheamaraorgcommunity",
  "subtitlesbytheamaracommunity",
  "amaraorg",
  "wwwamaraorg",
  "transcriptionbyestabblanche",
]);

function isLikelyHallucination(text: string): boolean {
  const normalized = text
    .toLowerCase()
    .replace(/[\p{P}\p{S}\s♪♫]/gu, "");
  if (!normalized) return true;
  return HALLUCINATIONS.has(normalized);
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey || apiKey === "sk-your-openai-key-here") {
    return NextResponse.json({ error: "OPENAI_API_KEY is not configured" }, { status: 500 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }

  const audio = form.get("audio");
  const language = (form.get("language") as string | null) ?? undefined;
  const prompt = (form.get("prompt") as string | null) ?? undefined;

  if (!(audio instanceof Blob)) {
    return NextResponse.json({ error: "Missing audio blob" }, { status: 400 });
  }
  if (audio.size === 0) {
    return NextResponse.json({ text: "" });
  }
  if (audio.size > MAX_AUDIO_BYTES) {
    return NextResponse.json({ error: "Audio too large" }, { status: 413 });
  }

  const model = process.env.OPENAI_WHISPER_MODEL || "whisper-1";

  const outbound = new FormData();
  outbound.append("file", audio, audio instanceof File ? audio.name : "chunk.webm");
  outbound.append("model", model);
  if (language) outbound.append("language", language);
  if (prompt) outbound.append("prompt", prompt);
  outbound.append("response_format", "json");
  outbound.append("temperature", "0");

  try {
    const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: outbound,
    });
    const data = (await res.json()) as WhisperResponse;
    if (!res.ok) {
      return NextResponse.json(
        { error: data.error?.message ?? `Whisper error (${res.status})` },
        { status: res.status }
      );
    }
    const text = (data.text ?? "").trim();
    if (isLikelyHallucination(text)) {
      return NextResponse.json({ text: "" });
    }
    return NextResponse.json({ text });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 502 });
  }
}
