/**
 * FINAL_VALIDATION — deterministic release gates. These checks run in code so their result
 * is reproducible and cannot be talked into passing. Critical gate failures override any
 * other signal.
 */

export type GateStatus = "pass" | "fail" | "warn";
export type Gate = { id: string; label: string; status: GateStatus; detail: string; critical: boolean };

export type GateInput = {
  body: string;
  requirements: { ref: string; section: string; classification: string; statement: string }[];
  coverage: { ref: string; covered: boolean }[];
  pendingDecisions: number;
  plannedSections: string[];
  /** Text the person supplied (input and answers). Links found only in the prompt are suspect. */
  userMaterial: string;
  traceIssues: string[];
};

const PLACEHOLDER = /\[(insert|your|placeholder|todo|tbd)[^\]]*\]|\bTODO\b|\bTBD\b|lorem ipsum|\{\{[^}]+\}\}|<placeholder>|\bXXX\b/i;
const URL = /\bhttps?:\/\/[^\s<>"')\]]+/gi;

/**
 * Phrases that usually signal generic AI writing. Reported as warnings with counts, not
 * auto-failed: "robust" is legitimate in an engineering spec, filler in a tagline.
 */
export const SLOP_PHRASES = [
  "cutting-edge", "state-of-the-art", "seamless", "seamlessly", "world-class", "best-in-class", "game-changer",
  "game-changing", "revolutionary", "unleash", "unlock the power", "elevate", "delve", "tapestry", "in today's",
  "fast-paced", "ever-evolving", "leverage the power", "harness the power", "look no further", "it's important to note",
  "in conclusion", "furthermore,", "moreover,", "a testament to", "synergy", "next-level", "supercharge",
];

export function findSlop(text: string): { phrase: string; count: number }[] {
  const lower = text.toLowerCase();
  return SLOP_PHRASES.map((phrase) => ({ phrase, count: lower.split(phrase).length - 1 })).filter((h) => h.count > 0);
}

function headings(body: string): string[] {
  return (body.match(/^#{1,4}\s+.+$/gm) ?? []).map((h) => h.replace(/^#+\s+/, "").trim().toLowerCase());
}

export function runReleaseGates(input: GateInput): { gates: Gate[]; passed: boolean } {
  const gates: Gate[] = [];
  const mandatory = input.requirements.filter((r) => r.classification === "mandatory");
  const covered = new Map(input.coverage.map((c) => [c.ref, c.covered]));
  const missing = mandatory.filter((r) => covered.get(r.ref) !== true);

  gates.push({
    id: "mandatory_coverage",
    label: "Mandatory requirements represented",
    critical: true,
    status: missing.length === 0 ? "pass" : "fail",
    detail: missing.length === 0 ? `${mandatory.length} of ${mandatory.length} covered` : `Not covered: ${missing.map((m) => m.ref).join(", ")}`,
  });

  gates.push({
    id: "decisions_resolved",
    label: "No unapproved major decisions",
    critical: true,
    status: input.pendingDecisions === 0 ? "pass" : "fail",
    detail: input.pendingDecisions === 0 ? "All decisions approved" : `${input.pendingDecisions} awaiting your decision`,
  });

  const placeholder = input.body.match(PLACEHOLDER);
  gates.push({
    id: "no_placeholders",
    label: "No placeholder content",
    critical: true,
    status: placeholder ? "fail" : "pass",
    detail: placeholder ? `Found “${placeholder[0]}”` : "None found",
  });

  const promptUrls = Array.from(new Set(input.body.match(URL) ?? []));
  const unknownUrls = promptUrls.filter((u) => !input.userMaterial.includes(u));
  gates.push({
    id: "no_unverified_links",
    label: "No links the person did not supply",
    critical: true,
    status: unknownUrls.length === 0 ? "pass" : "fail",
    detail: unknownUrls.length === 0 ? (promptUrls.length ? `${promptUrls.length} supplied link(s)` : "No links") : `Unverified: ${unknownUrls.slice(0, 3).join(", ")}`,
  });

  const hs = headings(input.body);
  const wantsFormat = input.plannedSections.includes("Output format");
  const hasFormat = hs.some((h) => h.includes("output") || h.includes("format") || h.includes("deliverable"));
  gates.push({
    id: "output_format",
    label: "Output format specified",
    critical: wantsFormat,
    status: !wantsFormat || hasFormat ? "pass" : "fail",
    detail: hasFormat ? "Present" : wantsFormat ? "Planned but missing" : "Not required for this prompt",
  });

  const acceptance = input.requirements.filter((r) => r.section === "acceptance");
  const hasAcceptanceHeading = hs.some((h) => h.includes("acceptance") || h.includes("definition of done") || h.includes("validation"));
  const acceptanceCovered = acceptance.every((r) => covered.get(r.ref) === true);
  gates.push({
    id: "acceptance_criteria",
    label: "Acceptance criteria present",
    critical: acceptance.length > 0,
    status: acceptance.length === 0 ? "warn" : hasAcceptanceHeading || acceptanceCovered ? "pass" : "fail",
    detail:
      acceptance.length === 0
        ? "No acceptance requirements were captured"
        : hasAcceptanceHeading || acceptanceCovered
          ? `${acceptance.length} criteria`
          : "Criteria were captured but not written into the prompt",
  });

  const slop = findSlop(input.body);
  gates.push({
    id: "generic_language",
    label: "Generic language",
    critical: false,
    status: slop.length === 0 ? "pass" : "warn",
    detail: slop.length === 0 ? "None of the tracked phrases" : slop.map((s) => `“${s.phrase}”${s.count > 1 ? ` ×${s.count}` : ""}`).join(", "),
  });

  gates.push({
    id: "checker_issues",
    label: "Issues raised by the coverage check",
    critical: false,
    status: input.traceIssues.length === 0 ? "pass" : "warn",
    detail: input.traceIssues.length === 0 ? "None" : input.traceIssues.join("; "),
  });

  const passed = gates.every((g) => !g.critical || g.status !== "fail");
  return { gates, passed };
}
