/**
 * INPUT_ANALYSIS — deterministic. No model call: classifying input shape and language
 * does not need one, and doing it in code keeps it free, instant and testable.
 */

export type InputKind = "single_word" | "short_idea" | "detailed_request" | "existing_prompt" | "code";
export type InputLanguage = "en" | "ta" | "tanglish" | "mixed";

export type InputAnalysis = {
  kind: InputKind;
  language: InputLanguage;
  words: number;
  chars: number;
  urls: string[];
  signals: string[];
};

const TAMIL_SCRIPT = /[஀-௿]/g;
const LATIN_LETTER = /[A-Za-z]/g;

// Common romanised Tamil words. Matched as whole words; two or more hits signal Tanglish.
const TANGLISH_WORDS = new Set([
  "enna", "ennaku", "enaku", "venum", "vendum", "pannu", "pannunga", "panna", "pannanum", "irukku", "irukanum",
  "illa", "illai", "oru", "romba", "konjam", "nalla", "eppadi", "epdi", "yen", "sollu", "sollunga", "da", "di",
  "machi", "macha", "seri", "sari", "aana", "ana", "apram", "inga", "anga", "athu", "idhu", "ithu", "naan",
  "nee", "neenga", "unga", "enga", "kudu", "kodunga", "paaru", "paarunga", "vaa", "podu", "mudiyuma",
  "theriyum", "theriyala", "thevai", "vechu", "maari", "mathiri", "kooda", "ellam", "edhuku", "ethuku",
]);

const PROMPT_MARKERS = [
  /\byou are (a|an|the)\b/i,
  /\bact as\b/i,
  /^#{1,3}\s*(role|objective|context|instructions|constraints|output)/im,
  /\b(system prompt|instructions:|output format:|constraints:)/i,
  /\bdo not\b.*\b(include|use|mention)\b/i,
];

const CODE_MARKERS = [
  /```/,
  /\b(function|const|let|def|class|import|export|return)\b[^\n]*[({=:]/,
  /[;{}]\s*$/m,
  /<\/?[a-z][\w-]*[^>]*>/i,
];

const URL_PATTERN = /\bhttps?:\/\/[^\s<>"')]+/gi;

export function analyzeInput(raw: string): InputAnalysis {
  const text = raw.trim();
  const words = text ? text.split(/\s+/).length : 0;
  const tamilChars = (text.match(TAMIL_SCRIPT) ?? []).length;
  const latinChars = (text.match(LATIN_LETTER) ?? []).length;
  const tokens = text.toLowerCase().match(/[a-z]+/g) ?? [];
  const tanglishHits = tokens.filter((t) => TANGLISH_WORDS.has(t)).length;
  const signals: string[] = [];

  let language: InputLanguage = "en";
  if (tamilChars > 0 && latinChars > tamilChars * 0.5) {
    language = "mixed";
    signals.push("Tamil script mixed with English");
  } else if (tamilChars > 0) {
    language = "ta";
    signals.push("Tamil script");
  } else if (tanglishHits >= 2 || (words <= 6 && tanglishHits >= 1)) {
    language = "tanglish";
    signals.push(`${tanglishHits} romanised Tamil word${tanglishHits === 1 ? "" : "s"}`);
  }

  const urls = Array.from(new Set(text.match(URL_PATTERN) ?? []));
  if (urls.length) signals.push(`${urls.length} link${urls.length === 1 ? "" : "s"}`);

  const promptScore = PROMPT_MARKERS.filter((r) => r.test(text)).length;
  const codeScore = CODE_MARKERS.filter((r) => r.test(text)).length;

  let kind: InputKind;
  if (words <= 1) kind = "single_word";
  else if (codeScore >= 2) kind = "code";
  else if (promptScore >= 2 || (promptScore >= 1 && words > 60)) kind = "existing_prompt";
  else if (words < 25) kind = "short_idea";
  else kind = "detailed_request";

  if (kind === "existing_prompt") signals.push("reads like an existing prompt");
  if (kind === "code") signals.push("contains code");

  return { kind, language, words, chars: text.length, urls, signals };
}

export function describeKind(kind: InputKind): string {
  switch (kind) {
    case "single_word":
      return "a single word";
    case "short_idea":
      return "a short idea";
    case "detailed_request":
      return "a detailed request";
    case "existing_prompt":
      return "an existing prompt";
    case "code":
      return "code";
  }
}
