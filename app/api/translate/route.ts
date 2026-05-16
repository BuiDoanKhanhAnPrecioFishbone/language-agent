import { NextRequest, NextResponse } from "next/server";
import { getAnthropic, MODEL } from "@/lib/anthropic";
import { translationSystemPrompt } from "@/lib/prompts";
import type { Mode, SourceLang, TranslateRequest, TranslateResponse, ApiError } from "@/types";

export const runtime = "nodejs";

const MAX_TEXT = 2000;

export async function POST(req: NextRequest): Promise<NextResponse<TranslateResponse | ApiError>> {
  let body: TranslateRequest;
  try {
    body = (await req.json()) as TranslateRequest;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const text = (body.text ?? "").toString().trim();
  const sourceLang: SourceLang = body.sourceLang === "sv-SE" ? "sv-SE" : "en-US";
  const mode: Mode = body.mode === "daily" ? "daily" : "meeting";

  if (!text) return NextResponse.json({ vietnamese: "" });
  if (text.length > MAX_TEXT) {
    return NextResponse.json({ error: `Text too long (max ${MAX_TEXT})` }, { status: 400 });
  }

  try {
    const client = getAnthropic();
    const msg = await client.messages.create({
      model: MODEL,
      max_tokens: 512,
      system: [
        {
          type: "text",
          text: translationSystemPrompt(sourceLang, mode),
          cache_control: { type: "ephemeral" },
        },
      ],
      messages: [{ role: "user", content: text }],
    });

    const out = msg.content
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("")
      .trim();

    return NextResponse.json({ vietnamese: out });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
