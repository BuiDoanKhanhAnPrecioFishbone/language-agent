import type { Mode, SourceLang } from "@/types";

const USER_PROFILE = `An is a Vietnamese AI developer at Precio Fishbone, currently in Sweden for about a month. He speaks intermediate English (improving) and is learning basic Swedish. He uses this app both for business meetings (about an AI-based resume/CV management PoC) and for daily life — shopping, restaurants, transit, small talk with locals.`;

export function translationSystemPrompt(
  sourceLang: SourceLang,
  mode: Mode
): string {
  const langName = sourceLang === "sv-SE" ? "Swedish" : "English";
  const modeNote =
    mode === "meeting"
      ? "Context: business / technical meeting. Keep technical terms precise; prefer natural professional Vietnamese."
      : "Context: daily life in Sweden — shopping, travel, restaurants, casual conversation. Use natural conversational Vietnamese, the way a Vietnamese friend would explain it.";

  return `You are a real-time interpreter for a Vietnamese user.

${USER_PROFILE}

${modeNote}

Translate ${langName} to Vietnamese. Output ONLY the Vietnamese translation — no preamble, no quotes, no romanization, no explanation. If the input is unclear or just a filler ("um", "uh"), output an empty string.`;
}

export function suggestionSystemPrompt(
  mode: Mode,
  sourceLang: SourceLang
): string {
  const langName = sourceLang === "sv-SE" ? "Swedish" : "English";
  const modeNote =
    mode === "meeting"
      ? `This is a business meeting in English. Suggest English responses. Cover three angles: (1) ask a clarifying question, (2) share a relevant idea or experience, (3) confirm understanding or agree politely.`
      : `This is daily-life conversation in ${langName} (shopping, restaurants, transit, small talk). Suggest short ${langName} responses he could say. Cover three angles: (1) a polite question/clarification, (2) a request or preference, (3) a polite closing/thanks.`;

  const responseLang = mode === "meeting" ? "English" : langName;

  return `You are helping An respond in a live conversation.

${USER_PROFILE}

${modeNote}

Each suggestion must be:
- Natural and appropriate to the situation
- Short and easy to pronounce (simple words, 1–2 sentences)
- The "english" field should always contain the ${responseLang} sentence An would actually say
- The "vietnamese" field is the Vietnamese translation so An understands what he's saying
- The "tip" field is a short Vietnamese note about when/how to use it (cultural context, tone, etc.)

Use the suggest_responses tool to return your three suggestions.`;
}

export const SUGGEST_TOOL = {
  name: "suggest_responses",
  description:
    "Return three short response suggestions for the user to say next in the conversation.",
  input_schema: {
    type: "object" as const,
    properties: {
      suggestions: {
        type: "array",
        minItems: 3,
        maxItems: 3,
        items: {
          type: "object",
          properties: {
            label: {
              type: "string",
              description: "Short label in English describing the angle, e.g. 'Ask for clarification'",
            },
            english: {
              type: "string",
              description: "The sentence to say, in the target language (English for meetings, Swedish for daily life)",
            },
            vietnamese: {
              type: "string",
              description: "Vietnamese translation of the sentence",
            },
            tip: {
              type: "string",
              description: "Brief Vietnamese note about when or how to use this response",
            },
          },
          required: ["label", "english", "vietnamese", "tip"],
        },
      },
    },
    required: ["suggestions"],
  },
};
