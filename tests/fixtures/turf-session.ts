/**
 * Design specimen fixture: one complete Studio session, used only by /dev/specimen in
 * development to review layout and type. Never served in production builds.
 */
import type { Snapshot } from "@/components/studio/studio";

const t = (m: number) => new Date(Date.UTC(2026, 11, 14, 9, m)).toISOString();
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const body = `## Role
You are a front-end developer building a single-page marketing site for a local sports turf.

## Objective
Build a landing page for Urban Smashh Arena, a 5-a-side football and box-cricket turf in Saravanampatti, Coimbatore, that turns visitors into WhatsApp booking enquiries.

## Audience
College students and working professionals within 5 km, mostly on phones, deciding where to play this evening or weekend.

## Requirements
- Lead with the booking action: a WhatsApp button that opens a chat with the prefilled message "Hi, I'd like to book a slot".
- Show the slot price per hour for weekday and weekend, as plain numbers, near the top.
- Include a short facilities list: floodlights, changing room, parking, drinking water.
- Add a Google Maps embed and the written address.
- Copy in English; keep sentences short and local. No stock-photo clichés.

## Technical requirements
- Next.js App Router with static export; Tailwind CSS.
- Lighthouse performance score of 90 or more on mobile.
- All images served as WebP with explicit width and height.

## Output format
Return the full project as files: app/page.tsx, app/layout.tsx, tailwind config, and a README with deploy steps for Vercel.

## Acceptance criteria
- The WhatsApp button is visible without scrolling on a 360 × 640 screen.
- Prices, address and opening hours match the values supplied in the brief.
- No placeholder text remains; ask for any value that was not provided.`;

export const specimenComplete: Snapshot = {
  conversation: { id: id(1), title: "landing page for my turf booking business", isTemporary: false, outputLanguage: "en" },
  run: { id: id(2), state: "COMPLETED", resumeState: null, statusReason: null, interviewRound: 1, requirementVersion: 0, busy: false, isOwner: false },
  context: {
    input: "landing page for my turf booking business",
    inputAnalysis: { kind: "short_idea", language: "en", words: 7, chars: 42, urls: [], signals: [] },
    intent: null,
    rounds: [
      {
        round: 1,
        requirementVersion: 0,
        rationale: "Two choices change most of the page: how people book, and what the page is built with.",
        note: "",
        answeredAt: t(4),
        questions: [
          {
            id: "q1",
            question: "How should visitors book a slot?",
            why: "Decides the main button and whether the page needs a form.",
            options: [
              { label: "WhatsApp chat", detail: "Opens WhatsApp with a ready message. No backend needed." },
              { label: "Booking form", detail: "Collects name, date and time; needs somewhere to send it." },
              { label: "Phone call", detail: "A tap-to-call button." },
            ],
            optional: false,
            defaultIfSkipped: "",
          },
          {
            id: "q2",
            question: "What will the site be built with?",
            why: "The prompt names files and commands for that stack.",
            options: [
              { label: "Next.js + Tailwind", detail: "Matches your other client sites; deploys to Vercel." },
              { label: "Plain HTML and CSS", detail: "Simplest to host anywhere." },
            ],
            optional: true,
            defaultIfSkipped: "Next.js with Tailwind on Vercel",
          },
        ],
        answers: { q1: { value: "WhatsApp chat", skipped: false, delegated: false }, q2: { value: "Next.js + Tailwind", skipped: false, delegated: false } },
      },
    ],
    title: "Urban Smashh Arena landing page",
    objectiveSummary: "A mobile-first landing page for a Coimbatore sports turf whose one job is to start WhatsApp booking conversations.",
    strategy: null,
    issues: [],
    pause: null,
    memoryUsed: 1,
  },
  messages: [
    { id: id(10), role: "user", kind: "input", content: "landing page for my turf booking business", payload: {}, created_at: t(0) },
    {
      id: id(11),
      role: "assistant",
      kind: "analysis",
      content: "A landing page that gets people near your turf to book a slot.",
      payload: {
        statedFacts: ["It's for a turf booking business", "It should be a landing page"],
        inferences: [
          { statement: "Most visitors will be on phones", basis: "Local sports bookings are usually made on mobile" },
          { statement: "The page's job is to start a booking, not to inform", basis: "You described it as a booking business" },
        ],
        ambiguities: [],
        conflicts: [],
        domain: "Website design / local business",
        targetPlatform: "Claude Code",
      },
      created_at: t(1),
    },
    { id: id(12), role: "event", kind: "notice", content: "Research is not available in this build. Facts that need verification will be marked unresolved instead of guessed.", payload: {}, created_at: t(2) },
    { id: id(13), role: "assistant", kind: "questions", content: "", payload: { round: 1 }, created_at: t(3) },
    {
      id: id(14),
      role: "assistant",
      kind: "requirements",
      content: "A mobile-first landing page for a Coimbatore sports turf whose one job is to start WhatsApp booking conversations.",
      payload: { version: 0, count: 9 },
      created_at: t(5),
    },
    { id: id(15), role: "assistant", kind: "prompt", content: "Urban Smashh Arena landing page", payload: {}, created_at: t(9) },
  ],
  steps: [
    ...(["INPUT_RECEIVED", "INPUT_ANALYSIS", "CONTEXT_RETRIEVAL", "FINAL_VALIDATION"] as const).map((s, i) => ({ id: id(30 + i), state: s, status: "completed" as const, modelId: null, routing: {}, error: null, finishedAt: t(1), output: {} })),
    { id: id(40), state: "INTENT_ANALYSIS", status: "completed", modelId: "anthropic/claude-haiku-5.5", routing: { role: "intent", explanation: "Claude Haiku 5.5 for intent: preference #1 for this role, est. $0.0012.", attempts: [{ modelId: "anthropic/claude-haiku-5.5", outcome: "ok", costUsd: 0.00041, latencyMs: 2140 }] }, error: null, finishedAt: t(1), output: {} },
    { id: id(41), state: "RESEARCH", status: "skipped", modelId: null, routing: {}, error: null, finishedAt: t(2), output: { reason: "Not needed for this request." } },
    { id: id(42), state: "REQUIREMENT_INTERVIEW", status: "completed", modelId: "anthropic/claude-haiku-5.5", routing: { role: "interview", explanation: "Claude Haiku 5.5 for interview: preference #1 for this role, est. $0.0011.", attempts: [{ modelId: "anthropic/claude-haiku-5.5", outcome: "ok", costUsd: 0.00052, latencyMs: 2610 }] }, error: null, finishedAt: t(3), output: {} },
    { id: id(43), state: "REQUIREMENT_REVIEW", status: "completed", modelId: "anthropic/claude-haiku-5.5", routing: { role: "requirements", explanation: "Claude Haiku 5.5 for requirements: preference #1 for this role.", attempts: [{ modelId: "anthropic/claude-haiku-5.5", outcome: "ok", costUsd: 0.0009, latencyMs: 3900 }] }, error: null, finishedAt: t(5), output: {} },
    { id: id(44), state: "PROMPT_STRATEGY", status: "completed", modelId: "anthropic/claude-haiku-5.5", routing: { role: "strategy", explanation: "Claude Haiku 5.5 for strategy.", attempts: [{ modelId: "anthropic/claude-haiku-5.5", outcome: "ok", costUsd: 0.0003, latencyMs: 1800 }] }, error: null, finishedAt: t(6), output: {} },
    { id: id(45), state: "PROMPT_GENERATION", status: "completed", modelId: "anthropic/claude-sonnet-5.5", routing: { role: "generation", explanation: "Claude Sonnet 5.5 for generation: preference #1 for this role, est. $0.0840.", attempts: [{ modelId: "anthropic/claude-sonnet-5.5", outcome: "free_tier_ineligible", latencyMs: 300 }, { modelId: "openai/gpt-6-sol", outcome: "ok", costUsd: 0.0121, latencyMs: 18200 }] }, error: null, finishedAt: t(8), output: {} },
    ...(["INDEPENDENT_REVIEW", "ANTI_SLOP_REFINEMENT", "EXECUTION_TESTING"] as const).map((s, i) => ({
      id: id(50 + i),
      state: s,
      status: "skipped" as const,
      modelId: null,
      routing: {},
      error: null,
      finishedAt: t(9),
      output: {
        reason: [
          "Independent cross-model review is not available in this build, so this prompt has not been reviewed by separate models.",
          "The model-based editorial pass is not available in this build. Generic phrasing is checked deterministically at release.",
          "Execution testing is not available in this build. The prompt has not been run against sample inputs.",
        ][i],
      },
    })),
  ],
  requirements: [
    ["R-001", "objective", "Start WhatsApp booking conversations from mobile visitors", "mandatory", "user_stated"],
    ["R-002", "functional", "Primary button opens WhatsApp with a prefilled booking message", "mandatory", "user_answer"],
    ["R-003", "functional", "Show weekday and weekend hourly prices near the top", "mandatory", "inferred"],
    ["R-004", "functional", "List facilities and embed a map with the written address", "recommended", "inferred"],
    ["R-005", "technical", "Next.js App Router with Tailwind, deployable to Vercel", "mandatory", "user_answer"],
    ["R-006", "non_functional", "Mobile Lighthouse performance score of 90 or more", "recommended", "inferred"],
    ["R-007", "design", "Short, local English copy without stock clichés", "assumed", "inferred"],
    ["R-008", "acceptance", "Booking button visible without scrolling on a 360 × 640 screen", "mandatory", "inferred"],
    ["R-009", "unresolved", "Exact prices and opening hours have not been given yet", "unresolved", "inferred"],
  ].map(([ref, section, statement, classification, source], i) => ({
    id: id(60 + i),
    ref: ref!,
    version: 0,
    section: section!,
    statement: statement!,
    classification: classification as "mandatory",
    source: source as "inferred",
    status: "active" as const,
  })),
  decisions: [
    {
      id: id(70),
      run_id: id(2),
      kind: "requirements_baseline",
      title: "Approve requirements v1",
      proposal: "Write the prompt from these 9 requirements.",
      reason: "",
      alternatives: [],
      advantages: [],
      disadvantages: [],
      cost_implication: "",
      recommendation: "",
      status: "approved",
      workflow_version: 9,
      requirement_version: 0,
      created_at: t(5),
      resolved_at: t(6),
    },
  ],
  prompt: {
    id: id(80),
    version: 1,
    title: "Urban Smashh Arena landing page",
    objectiveSummary: "A mobile-first landing page for a Coimbatore sports turf whose one job is to start WhatsApp booking conversations.",
    body,
    executionStrategy:
      "Recommended platform: Claude Code\n\nInputs to have ready:\n- WhatsApp business number\n- Weekday and weekend hourly prices\n- Opening hours and address\n\nSteps:\n1. Paste the prompt into Claude Code in an empty folder.\n2. Supply the values it asks for.\n3. Run the build and check the page on a phone before deploying.",
    trace: [
      { ref: "R-001", covered: true, where: "Objective" },
      { ref: "R-002", covered: true, where: "Requirements" },
      { ref: "R-003", covered: true, where: "Show the slot price per hour" },
      { ref: "R-004", covered: true, where: "Include a short facilities list" },
      { ref: "R-005", covered: true, where: "Technical requirements" },
      { ref: "R-006", covered: true, where: "Lighthouse performance score" },
      { ref: "R-007", covered: true, where: "Copy in English" },
      { ref: "R-008", covered: true, where: "Acceptance criteria" },
      { ref: "R-009", covered: true, where: "ask for any value that was not provided" },
    ],
    validation: {
      passed: true,
      gates: [
        { id: "mandatory_coverage", label: "Mandatory requirements represented", status: "pass", detail: "5 of 5 covered", critical: true },
        { id: "decisions_resolved", label: "No unapproved major decisions", status: "pass", detail: "All decisions approved", critical: true },
        { id: "no_placeholders", label: "No placeholder content", status: "pass", detail: "None found", critical: true },
        { id: "no_unverified_links", label: "No links the person did not supply", status: "pass", detail: "No links", critical: true },
        { id: "output_format", label: "Output format specified", status: "pass", detail: "Present", critical: true },
        { id: "acceptance_criteria", label: "Acceptance criteria present", status: "pass", detail: "1 criteria", critical: true },
        { id: "generic_language", label: "Generic language", status: "pass", detail: "None of the tracked phrases", critical: false },
        { id: "checker_issues", label: "Issues raised by the coverage check", status: "pass", detail: "None", critical: false },
      ],
    },
    testingStatus: "static_review_only",
    releaseStatus: "draft",
    modelId: "openai/gpt-6-sol",
    createdAt: t(9),
  },
  usage: { spentUsd: 0.01413, calls: 5 },
};

/** Same session paused on its first question round, to review the interview form. */
export const specimenInterview: Snapshot = {
  ...specimenComplete,
  run: { ...specimenComplete.run, state: "REQUIREMENT_INTERVIEW", isOwner: true },
  context: {
    ...specimenComplete.context,
    title: null,
    rounds: specimenComplete.context.rounds.map((r) => ({ ...r, answers: null, answeredAt: null })),
  },
  messages: specimenComplete.messages.slice(0, 4),
  steps: specimenComplete.steps.slice(0, 6),
  requirements: [],
  decisions: [],
  prompt: null,
  usage: { spentUsd: 0.00093, calls: 2 },
};

/** Requirements written, waiting on approval. */
export const specimenApproval: Snapshot = {
  ...specimenComplete,
  run: { ...specimenComplete.run, state: "AWAITING_USER_APPROVAL", isOwner: true },
  messages: specimenComplete.messages.slice(0, 5),
  decisions: [
    {
      ...specimenComplete.decisions[0]!,
      status: "pending",
      resolved_at: null,
      proposal: "Write the prompt from these 9 requirements: 5 mandatory, 2 recommended, 1 assumed, 1 unresolved.",
      reason: "The prompt is written against this list. Approving it locks the baseline; editing an answer later re-opens it.",
      alternatives: ["Reject with a note to adjust the requirements", "Edit an earlier answer"],
      advantages: ["The prompt traces to requirements you approved"],
      disadvantages: ["Includes assumptions you have not confirmed"],
      cost_implication: "Writing uses the workspace AI budget. Each model call reserves its estimated cost first and the session pauses rather than go over the limit.",
      recommendation: "Review the unresolved items before approving.",
    },
  ],
  prompt: null,
};
