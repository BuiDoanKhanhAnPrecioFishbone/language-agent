import { NextRequest, NextResponse } from "next/server";
import { getAnthropic, MODEL } from "@/lib/anthropic";
import { suggestionSystemPrompt, SUGGEST_TOOL } from "@/lib/prompts";
import type { Mode, SourceLang, SuggestRequest, SuggestResponse, Suggestion, ApiError } from "@/types";

export const runtime = "nodejs";

const MAX_ENTRIES = 50;

export async function POST(req: NextRequest): Promise<NextResponse<SuggestResponse | ApiError>> {
  let body: SuggestRequest;
  try {
    body = (await req.json()) as SuggestRequest;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const transcript = Array.isArray(body.transcript) ? body.transcript.slice(-MAX_ENTRIES) : [];
  const mode: Mode = body.mode === "daily" ? "daily" : "meeting";
  const sourceLang: SourceLang = body.sourceLang === "sv-SE" ? "sv-SE" : "en-US";

  if (transcript.length === 0) {
    return NextResponse.json({ error: "Transcript is empty — say something first." }, { status: 400 });
  }

  const joined = transcript.join("\n");

  try {
    const client = getAnthropic();
    const msg = await client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system: [
        {
          type: "text",
          text: suggestionSystemPrompt(mode, sourceLang),
          cache_control: { type: "ephemeral" },
        },
      ],
      tools: [SUGGEST_TOOL],
      tool_choice: { type: "tool", name: SUGGEST_TOOL.name },
      messages: [
        {
          role: "user",
          content: `Recent conversation (what the other people said):\n"""\n${joined}\n"""\n\nSuggest three responses An could say next.`,
        },
      ],
    });

    const toolUse = msg.content.find(
      (b) => b.type === "tool_use" && b.name === SUGGEST_TOOL.name
    );

    if (!toolUse || toolUse.type !== "tool_use") {
      return NextResponse.json({ error: "Model did not return suggestions" }, { status: 502 });
    }

    const { suggestions } = toolUse.input as { suggestions: Suggestion[] };
    return NextResponse.json({ suggestions });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
