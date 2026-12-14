import { z } from "zod";

/** Structured outputs for every model-backed agent role. Validated by the AI SDK at runtime. */

export const intentSchema = z.object({
  primaryObjective: z.string().describe("One sentence: what the person ultimately wants to achieve."),
  deliverables: z.array(z.string()).max(8).describe("Concrete outputs the final prompt should make an AI produce."),
  domain: z.string(),
  subdomain: z.string(),
  audience: z.string().describe("Who the end result is for. 'Unknown' if not stated or reasonably inferable."),
  targetPlatform: z.string().nullable().describe("The AI tool the prompt will run in, if stated (e.g. 'Claude Code', 'Midjourney'). Null if unknown."),
  complexity: z.enum(["low", "medium", "high"]),
  statedFacts: z.array(z.string()).max(12).describe("Requirements the person explicitly said. Quote or closely paraphrase."),
  inferences: z
    .array(z.object({ statement: z.string(), basis: z.string().describe("What in the input supports this inference.") }))
    .max(8),
  ambiguities: z.array(z.string()).max(8),
  missingInformation: z.array(z.string()).max(8).describe("Information that would materially change the prompt."),
  conflicts: z.array(z.string()).max(5).describe("Requirements that contradict each other."),
  constraints: z.array(z.string()).max(8),
  risks: z.array(z.string()).max(5),
  researchNeeded: z.object({ needed: z.boolean(), reason: z.string() }),
  replyLanguage: z.enum(["en", "ta", "tanglish"]).describe("Language to use when talking to the person."),
});
export type Intent = z.infer<typeof intentSchema>;

export const questionSchema = z.object({
  id: z.string().regex(/^q[0-9]+$/).describe("q1, q2, ... unique within the round."),
  question: z.string().max(240),
  why: z.string().max(200).describe("One line: how the answer changes the prompt."),
  options: z
    .array(z.object({ label: z.string().max(60), detail: z.string().max(160) }))
    .max(4)
    .describe("2–4 meaningful choices when the answer space is known. Empty for open questions."),
  optional: z.boolean().describe("True when a sensible default exists and skipping is fine."),
  defaultIfSkipped: z.string().max(200).describe("What will be assumed if the person skips or delegates. Empty if not optional."),
});
export type Question = z.infer<typeof questionSchema>;

export const interviewSchema = z.object({
  sufficient: z.boolean().describe("True when enough is known to write requirements without guessing on anything important."),
  rationale: z.string().max(300),
  questions: z.array(questionSchema).max(4),
});
export type InterviewRound = z.infer<typeof interviewSchema>;

export const REQUIREMENT_SECTIONS = [
  "objective",
  "background",
  "audience",
  "deliverable",
  "constraint",
  "reference",
  "technical",
  "functional",
  "non_functional",
  "design",
  "acceptance",
  "assumption",
  "out_of_scope",
  "unresolved",
] as const;

export const requirementsSchema = z.object({
  title: z.string().max(90).describe("Specific, professional title for the prompt. No marketing words."),
  objectiveSummary: z.string().max(400),
  requirements: z
    .array(
      z.object({
        section: z.enum(REQUIREMENT_SECTIONS),
        statement: z.string().max(400).describe("One testable requirement per entry."),
        classification: z.enum(["mandatory", "recommended", "optional", "assumed", "unresolved"]),
        source: z.enum(["user_stated", "user_answer", "inferred", "delegated"]),
      }),
    )
    .min(3)
    .max(40),
});
export type RequirementsDoc = z.infer<typeof requirementsSchema>;

export const TECHNIQUES = [
  "zero_shot",
  "few_shot",
  "context_engineering",
  "role_based",
  "structured_output",
  "task_decomposition",
  "prompt_chaining",
  "retrieval_aware",
  "tool_aware",
  "constraint_based",
  "example_driven",
  "scenario_based",
  "evaluation_driven",
  "iterative_refinement",
  "meta_prompting",
] as const;

export const PROMPT_SECTIONS = [
  "Role",
  "Objective",
  "Context",
  "Audience",
  "Requirements",
  "Input specifications",
  "Technical requirements",
  "Creative direction",
  "Constraints",
  "References",
  "Implementation strategy",
  "Output format",
  "Deliverables",
  "Security requirements",
  "Error handling",
  "Edge cases",
  "Validation requirements",
  "Acceptance criteria",
  "Definition of done",
] as const;

export const strategySchema = z.object({
  techniques: z.array(z.object({ technique: z.enum(TECHNIQUES), why: z.string().max(200) })).min(1).max(5),
  sections: z.array(z.enum(PROMPT_SECTIONS)).min(2).max(14).describe("Only sections that carry requirements. In order."),
  targetPlatform: z.string(),
  lengthGuidance: z.enum(["compact", "standard", "extensive"]),
  notes: z.string().max(400).describe("Platform-specific considerations the writer must respect."),
});
export type Strategy = z.infer<typeof strategySchema>;

export const traceSchema = z.object({
  coverage: z.array(
    z.object({
      ref: z.string().regex(/^R-[0-9]{3}$/),
      covered: z.boolean(),
      where: z.string().max(160).describe("Section heading or short quote where it is addressed. Empty if not covered."),
    }),
  ),
  executionStrategy: z.object({
    recommendedPlatform: z.string(),
    requiredInputs: z.array(z.string()).max(8),
    steps: z.array(z.string()).max(8),
  }),
  issues: z.array(z.string()).max(8).describe("Concrete problems found in the prompt: contradictions, placeholders, unsupported capability claims."),
});
export type Trace = z.infer<typeof traceSchema>;
