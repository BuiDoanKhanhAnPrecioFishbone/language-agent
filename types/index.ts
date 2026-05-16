export type Mode = "meeting" | "daily";

export type SourceLang = "en-US" | "sv-SE";

export type TranscriptEntry = {
  id: string;
  source: string;
  vietnamese: string | null;
  sourceLang: SourceLang;
  timestamp: number;
};

export type Suggestion = {
  label: string;
  english: string;
  vietnamese: string;
  tip: string;
};

export type SavedSession = {
  id: string;
  title: string;
  mode: Mode;
  sourceLang: SourceLang;
  savedAt: number;
  entries: TranscriptEntry[];
};

export type TranslateRequest = {
  text: string;
  sourceLang: SourceLang;
  mode: Mode;
};

export type TranslateResponse = {
  vietnamese: string;
};

export type SuggestRequest = {
  transcript: string[];
  mode: Mode;
  sourceLang: SourceLang;
};

export type SuggestResponse = {
  suggestions: Suggestion[];
};

export type ApiError = {
  error: string;
};
