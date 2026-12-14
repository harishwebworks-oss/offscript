import { z } from "zod";
import { intentSchema, questionSchema, strategySchema, traceSchema } from "@/lib/agents/schemas";

/** Typed view of workflow_runs.context. Parsed on every read. */

export const answerSchema = z.object({
  value: z.string().max(4000).default(""),
  skipped: z.boolean().default(false),
  delegated: z.boolean().default(false),
});
export type Answer = z.infer<typeof answerSchema>;

export const roundSchema = z.object({
  round: z.number().int().min(1),
  requirementVersion: z.number().int(),
  rationale: z.string().default(""),
  questions: z.array(questionSchema),
  answers: z.record(z.string(), answerSchema).nullable(),
  /** Free-text direction, e.g. the note left when requirements were rejected. */
  note: z.string().default(""),
  answeredAt: z.string().nullable().default(null),
});
export type Round = z.infer<typeof roundSchema>;

export const runContextSchema = z.object({
  input: z.string(),
  outputLanguage: z.string().default("en"),
  inputAnalysis: z
    .object({
      kind: z.string(),
      language: z.string(),
      words: z.number(),
      chars: z.number(),
      urls: z.array(z.string()),
      signals: z.array(z.string()),
    })
    .optional(),
  intent: intentSchema.optional(),
  memory: z.array(z.object({ kind: z.string(), content: z.string() })).default([]),
  rounds: z.array(roundSchema).default([]),
  title: z.string().optional(),
  objectiveSummary: z.string().optional(),
  strategy: strategySchema.optional(),
  trace: traceSchema.optional(),
  promptId: z.string().optional(),
  promptVersionId: z.string().optional(),
  pause: z.object({ kind: z.string(), message: z.string(), at: z.string() }).optional(),
});
export type RunContext = z.infer<typeof runContextSchema>;

export function parseContext(raw: unknown): RunContext {
  return runContextSchema.parse(raw);
}

/** Answers from every round, flattened for prompts: what was asked and what the person said. */
export function interviewTranscript(rounds: Round[]): string {
  const lines: string[] = [];
  for (const r of rounds) {
    for (const q of r.questions) {
      const a = r.answers?.[q.id];
      const answer = !a
        ? "(not answered yet)"
        : a.skipped
          ? `(skipped — assume: ${q.defaultIfSkipped || "use professional judgement"})`
          : a.delegated
            ? `(delegated — decide sensibly${q.defaultIfSkipped ? `; default: ${q.defaultIfSkipped}` : ""})`
            : a.value;
      lines.push(`Round ${r.round} ${q.id}: ${q.question}\nAnswer: ${answer}`);
    }
    if (r.note) lines.push(`Round ${r.round} note from the person: ${r.note}`);
  }
  return lines.join("\n\n");
}
