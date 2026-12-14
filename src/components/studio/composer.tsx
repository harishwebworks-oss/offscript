"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button, Notice, TextArea } from "@/components/ui";
import { api } from "@/lib/api-client";

const DRAFT_KEY = "offscript-draft";
const LANGUAGES = [
  { value: "en", label: "English" },
  { value: "ta", label: "Tamil" },
  { value: "hi", label: "Hindi" },
  { value: "es", label: "Spanish" },
  { value: "fr", label: "French" },
  { value: "de", label: "German" },
  { value: "ja", label: "Japanese" },
];

export function Composer() {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [language, setLanguage] = useState("en");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);

  // Offline draft recovery: whatever was typed survives reloads, crashes and lost connections.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) {
        setInput(saved);
        setRestored(true);
      }
    } catch {}
    ref.current?.focus();
  }, []);
  useEffect(() => {
    try {
      if (input) localStorage.setItem(DRAFT_KEY, input);
      else localStorage.removeItem(DRAFT_KEY);
    } catch {}
  }, [input]);

  async function start() {
    if (!input.trim() || pending) return;
    setPending(true);
    setError(null);
    try {
      const { conversationId } = await api<{ conversationId: string }>("/api/sessions", { body: { input, outputLanguage: language } });
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {}
      router.push(`/studio/${conversationId}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start the session.");
      setPending(false);
    }
  }

  return (
    <div className="h-full overflow-y-auto">
      <div className="mx-auto flex min-h-full max-w-[44rem] flex-col justify-center px-5 py-12 sm:px-8">
        <h1 className="font-display text-[2.1rem] leading-tight tracking-[-0.01em] text-ink sm:text-[2.6rem]">What should the AI do?</h1>
        <p className="mt-3 max-w-[34rem] text-ink-2">
          Start anywhere: one word, a rough idea, a full brief, or a prompt that isn't working. English, Tamil and Tanglish all work.
        </p>

        <div className="mt-8 rounded-[var(--radius-lg)] border border-rule-strong bg-surface focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/20">
          <label htmlFor="input" className="sr-only">
            Your idea or prompt
          </label>
          <TextArea
            id="input"
            ref={ref}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setRestored(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                void start();
              }
            }}
            rows={7}
            maxLength={20000}
            placeholder="e.g. landing page for my turf booking business"
            className="border-0 bg-transparent px-4 py-4 text-[1rem] leading-7 focus:ring-0 min-h-[10rem]"
          />
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-rule px-3 py-2.5">
            <label className="flex items-center gap-2 text-sm text-ink-2">
              Prompt language
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="h-8 rounded-[var(--radius-sm)] border border-rule-strong bg-surface px-2 text-sm text-ink"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-center gap-3">
              <span className="hidden text-xs text-ink-3 sm:inline">Ctrl or ⌘ + Enter</span>
              <Button variant="primary" onClick={start} pending={pending} disabled={!input.trim()}>
                Start session
              </Button>
            </div>
          </div>
        </div>

        {restored ? <p className="mt-3 text-sm text-ink-3">Restored your unsent draft from this device.</p> : null}
        {error ? (
          <div className="mt-4">
            <Notice tone="danger">{error}</Notice>
          </div>
        ) : null}

        <ol className="mt-12 grid gap-6 text-sm sm:grid-cols-3">
          {[
            ["It reads your request", "and separates what you said from what it's guessing."],
            ["It asks what matters", "only questions whose answers change the prompt."],
            ["You approve, then it writes", "against requirements you can trace line by line."],
          ].map(([head, rest], i) => (
            <li key={head} className="flex gap-3">
              <span className="font-display text-xl leading-5 text-accent">{i + 1}</span>
              <p className="text-ink-2">
                <span className="text-ink">{head}</span> {rest}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
