import { describe, expect, it } from "vitest";
import { findSlop, runReleaseGates, type GateInput } from "@/lib/agents/release-gates";

const base = (over: Partial<GateInput> = {}): GateInput => ({
  body: "## Role\nYou write landing pages.\n## Output format\nReturn HTML.\n## Acceptance criteria\n- Loads under 2s",
  requirements: [
    { ref: "R-001", section: "objective", classification: "mandatory", statement: "Landing page" },
    { ref: "R-002", section: "acceptance", classification: "mandatory", statement: "Loads fast" },
    { ref: "R-003", section: "design", classification: "assumed", statement: "Dark theme" },
  ],
  coverage: [
    { ref: "R-001", covered: true },
    { ref: "R-002", covered: true },
    { ref: "R-003", covered: false },
  ],
  pendingDecisions: 0,
  plannedSections: ["Role", "Output format", "Acceptance criteria"],
  userMaterial: "turf landing page",
  traceIssues: [],
  ...over,
});

describe("release gates", () => {
  it("passes a complete draft", () => {
    expect(runReleaseGates(base()).passed).toBe(true);
  });
  it("fails when a mandatory requirement is missing, whatever else passes", () => {
    const r = runReleaseGates(base({ coverage: [{ ref: "R-001", covered: true }] }));
    expect(r.passed).toBe(false);
    expect(r.gates.find((g) => g.id === "mandatory_coverage")?.detail).toMatch(/R-002/);
  });
  it("fails on placeholders and pending decisions", () => {
    expect(runReleaseGates(base({ body: base().body + "\n[INSERT company name]" })).passed).toBe(false);
    expect(runReleaseGates(base({ pendingDecisions: 1 })).passed).toBe(false);
  });
  it("flags links the person never supplied", () => {
    const r = runReleaseGates(base({ body: base().body + "\nSee https://made-up.example/docs" }));
    expect(r.passed).toBe(false);
    const ok = runReleaseGates(base({ body: base().body + "\nSee https://real.example", userMaterial: "ref https://real.example" }));
    expect(ok.passed).toBe(true);
  });
  it("requires a planned output format", () => {
    expect(runReleaseGates(base({ body: "## Role\nx\n## Acceptance criteria\n- y" })).passed).toBe(false);
  });
  it("reports generic language as advisory, not failure", () => {
    const r = runReleaseGates(base({ body: base().body + "\nCreate a seamless, cutting-edge experience. Seamless!" }));
    expect(r.passed).toBe(true);
    expect(r.gates.find((g) => g.id === "generic_language")?.status).toBe("warn");
    expect(findSlop("seamless seamless cutting-edge")).toEqual([
      { phrase: "cutting-edge", count: 1 },
      { phrase: "seamless", count: 2 },
    ]);
  });
});
