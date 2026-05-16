# Meeting Assistant — Project Brief

## Goal

Build a desktop web app that helps a non-native English speaker (Vietnamese, intermediate English) participate in business meetings held in English. The app must:

1. **Listen** to the meeting audio via the microphone and transcribe speech to English text in real time.
2. **Translate** the English transcript to Vietnamese live, with low latency (translate after each sentence-level pause).
3. **Suggest responses** on demand: the user clicks a button, and the app analyzes the last 5–10 minutes of conversation and proposes 3 things the user could say next, each with an English version, a Vietnamese translation, and a short note in Vietnamese about when to use it.
4. **Speak aloud** suggested responses so the user can hear pronunciation before speaking.

The first real use case is a meeting in Sweden about building a PoC for an AI-based resume/CV management system.

## Tech Stack

- **Framework:** Next.js 14+ (App Router, TypeScript)
- **Styling:** Tailwind CSS
- **Icons:** lucide-react
- **AI:** Anthropic SDK (`@anthropic-ai/sdk`) — server-side only
- **Speech-to-text:** Browser Web Speech API (free, no backend cost)
- **Text-to-speech:** Browser SpeechSynthesis API
- **Model:** `claude-sonnet-4-5` (or latest Sonnet) for translation and suggestions

## Architecture

```
┌──────────────────────────┐         ┌───────────────────────────┐
│   Browser (React)        │         │  Next.js API Routes       │
│   - Web Speech API       │         │  - /api/translate         │
│   - SpeechSynthesis API  │ ──────► │  - /api/suggest           │
│   - UI                   │         │  - Calls Anthropic SDK    │
└──────────────────────────┘         │  - API key in .env.local  │
                                     └───────────────────────────┘
```

**Critical:** The Anthropic API key must NEVER be exposed in the frontend. All Claude API calls go through Next.js API routes on the server.

## File Structure

```
meeting-assistant/
├── app/
│   ├── page.tsx                    # Main UI (the meeting assistant page)
│   ├── layout.tsx                  # Root layout with Tailwind
│   ├── globals.css                 # Tailwind directives
│   └── api/
│       ├── translate/route.ts      # POST: English text → Vietnamese
│       └── suggest/route.ts        # POST: conversation → 3 response suggestions
├── components/
│   ├── MeetingAssistant.tsx        # Main component (use existing JSX as reference)
│   ├── TranscriptPanel.tsx         # Dual-column transcript display
│   ├── SuggestionCard.tsx          # Individual suggestion with copy/speak buttons
│   └── ControlBar.tsx              # Start/Stop/Suggest/Clear buttons
├── lib/
│   ├── speech.ts                   # Web Speech API wrapper
│   └── anthropic.ts                # Server-side Anthropic client
├── types/
│   └── index.ts                    # TranscriptEntry, Suggestion, etc.
├── .env.local                      # ANTHROPIC_API_KEY=sk-ant-...
├── .env.example
├── package.json
├── tailwind.config.ts
├── tsconfig.json
└── README.md
```

## Build Plan (in order)

### Phase 1 — Foundation
1. Initialize Next.js project with TypeScript + Tailwind
2. Set up `.env.local` with `ANTHROPIC_API_KEY` placeholder, add `.env.example`
3. Install `@anthropic-ai/sdk` and `lucide-react`
4. Create types in `types/index.ts`:
   ```ts
   export type TranscriptEntry = {
     id: string;
     english: string;
     vietnamese: string | null;
     timestamp: string;
   };
   export type Suggestion = {
     label: string;
     english: string;
     vietnamese: string;
     tip: string;
   };
   ```

### Phase 2 — Backend API routes
5. Create `/api/translate/route.ts`:
   - Accepts `{ text: string, context: string }`
   - Calls Claude with a translation prompt
   - Returns `{ vietnamese: string }`
6. Create `/api/suggest/route.ts`:
   - Accepts `{ transcript: string[], context: string }`
   - Calls Claude asking for 3 JSON-formatted suggestions
   - Returns `{ suggestions: Suggestion[] }`
7. Both routes: validate input, handle errors, return proper HTTP status codes

### Phase 3 — Speech wrapper
8. Create `lib/speech.ts` with a `SpeechRecognizer` class:
   - Wraps `window.SpeechRecognition` / `webkitSpeechRecognition`
   - Continuous mode, interim results enabled
   - Auto-restarts on end (Web Speech API stops itself after ~60s)
   - Exposes `start()`, `stop()`, `onFinalResult(callback)`, `onInterimResult(callback)`
   - Handles permission errors gracefully

### Phase 4 — UI
9. Build `MeetingAssistant.tsx` based on the existing prototype (`meeting_assistant.jsx`) but:
   - Refactor to TypeScript
   - Use the new API routes instead of calling Claude API directly
   - Split into smaller components: `TranscriptPanel`, `SuggestionCard`, `ControlBar`
   - Add a header with app title in English + Vietnamese
10. Wire up state with proper TypeScript types
11. Debounce translation: wait 1.5s after the last final result before sending to `/api/translate`

### Phase 5 — Enhancements (add these as features)
12. **Persist transcripts** — save to localStorage so users don't lose meetings on refresh; add "Export to .txt" button
13. **Personal glossary** — a settings panel where the user adds terms they care about (project names, technical jargon, colleagues' names). Inject this into the translation/suggestion prompts so Claude handles them correctly.
14. **Language toggle** — switch input language to Swedish (`sv-SE`) for when colleagues speak Swedish among themselves
15. **"What did I miss?" button** — summarizes the last 5 minutes in Vietnamese
16. **Self-intro practice mode** — separate page where the user types their introduction in Vietnamese, gets a polished English version, and can practice with TTS

## API Prompts

### Translation prompt (`/api/translate`)
```
You are a translator helping a Vietnamese AI developer attend a meeting in Sweden.

Meeting context: {context}

Translate the following English text to natural, conversational Vietnamese. Output ONLY the Vietnamese translation. No preamble, no quotes, no explanation.

Text: {text}
```

### Suggestion prompt (`/api/suggest`)
```
You are helping a Vietnamese AI developer named An attend a business meeting in Sweden. An's English is intermediate but improving.

Meeting context: {context}

Recent conversation (what An's colleagues said):
"""
{transcript joined by newlines}
"""

Suggest 3 different responses An could say next. Cover different angles:
1. One that asks a clarifying question
2. One that shares a relevant idea or experience
3. One that confirms understanding or agrees

Each response must be:
- Natural and professional
- Easy to pronounce (short, simple words — avoid complex vocabulary)
- 1–3 sentences maximum

Respond with ONLY a JSON object, no markdown, no preamble:
{
  "suggestions": [
    {
      "label": "Short English label (e.g. 'Ask for clarification')",
      "english": "The sentence to say",
      "vietnamese": "Vietnamese translation",
      "tip": "Brief tip in Vietnamese about when/how to use this"
    }
  ]
}
```

## Coding Conventions

- TypeScript strict mode on
- Functional React components with hooks
- Tailwind utility classes only (no inline styles, no separate CSS files except globals)
- Error handling: every API call wrapped in try/catch, user-facing errors shown via toast or inline message
- All async functions in API routes must return proper `Response` objects with status codes
- No `any` types — use proper interfaces from `types/index.ts`
- Component files use PascalCase, utility files use camelCase

## Security

- API key in `.env.local` only, never committed (already in `.gitignore` via Next.js defaults — verify)
- API routes do input validation (limit text length, sanitize)
- Rate limit consideration: add a simple in-memory rate limiter to API routes (e.g. max 60 requests/minute per session) — important since Web Speech API can fire frequently

## Reference

A working prototype exists at `reference/meeting_assistant.jsx`. It calls the Anthropic API directly from the browser (only works in Claude artifacts). Use it for UI ideas and logic flow, but the architecture must change as described above for the real app.
