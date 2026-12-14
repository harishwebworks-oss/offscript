import { describe, expect, it } from "vitest";
import { downstreamOf, HAPPY_PATH, STAGES, transition, WORKFLOW_STATES, type MachineSnapshot } from "@/lib/workflow/machine";

const limits = { maxInterviewRounds: 3 };
const at = (state: MachineSnapshot["state"], extra: Partial<MachineSnapshot> = {}): MachineSnapshot => ({ state, resumeState: null, interviewRound: 0, requirementVersion: 0, ...extra });

describe("workflow state machine", () => {
  it("covers every required state with stage metadata", () => {
    expect(WORKFLOW_STATES).toHaveLength(19);
    for (const s of WORKFLOW_STATES) expect(STAGES[s].label).toBeTruthy();
  });

  it("walks the automatic prefix of the happy path", () => {
    let snap = at("INPUT_RECEIVED");
    for (const expected of ["INPUT_ANALYSIS", "INTENT_ANALYSIS", "CONTEXT_RETRIEVAL", "RESEARCH", "REQUIREMENT_INTERVIEW"]) {
      const r = transition(snap, { type: "STEP_DONE" }, limits);
      expect(r.ok).toBe(true);
      if (r.ok) snap = r.next;
      expect(snap.state).toBe(expected);
    }
  });

  it("does not leave the interview on STEP_DONE; it needs an explicit outcome", () => {
    expect(transition(at("REQUIREMENT_INTERVIEW"), { type: "STEP_DONE" }, limits).ok).toBe(false);
    const r = transition(at("REQUIREMENT_INTERVIEW"), { type: "INTERVIEW_SUFFICIENT" }, limits);
    expect(r.ok && r.next.state).toBe("REQUIREMENT_REVIEW");
  });

  it("counts question rounds and stops interviewing at the limit", () => {
    const asked = transition(at("REQUIREMENT_INTERVIEW", { interviewRound: 2 }), { type: "QUESTIONS_ASKED" }, limits);
    expect(asked.ok && asked.next.interviewRound).toBe(3);
    const answered = transition(at("REQUIREMENT_INTERVIEW", { interviewRound: 3 }), { type: "ANSWERS_SUBMITTED" }, limits);
    expect(answered.ok && answered.next.state).toBe("REQUIREMENT_REVIEW");
    const early = transition(at("REQUIREMENT_INTERVIEW", { interviewRound: 1 }), { type: "ANSWERS_SUBMITTED" }, limits);
    expect(early.ok && early.next.state).toBe("REQUIREMENT_INTERVIEW");
  });

  it("never proceeds past approval without an explicit decision", () => {
    expect(transition(at("AWAITING_USER_APPROVAL"), { type: "STEP_DONE" }, limits).ok).toBe(false);
    const ok = transition(at("AWAITING_USER_APPROVAL"), { type: "APPROVED" }, limits);
    expect(ok.ok && ok.next.state).toBe("PROMPT_STRATEGY");
    expect(transition(at("REQUIREMENT_REVIEW"), { type: "APPROVED" }, limits).ok).toBe(false);
  });

  it("sends a rejection back to the interview and invalidates the requirements", () => {
    const r = transition(at("AWAITING_USER_APPROVAL"), { type: "REJECTED", note: "too broad" }, limits);
    expect(r.ok && r.next.state).toBe("REQUIREMENT_INTERVIEW");
    expect(r.ok && r.invalidateFrom).toBe("REQUIREMENT_REVIEW");
  });

  it("re-opens requirements on an edited answer and bumps the version", () => {
    const r = transition(at("COMPLETED" as never), { type: "REQUIREMENT_EDITED" }, limits);
    expect(r.ok).toBe(false); // terminal runs are immutable
    const r2 = transition(at("PROMPT_STRATEGY", { requirementVersion: 1 }), { type: "REQUIREMENT_EDITED" }, limits);
    expect(r2.ok && r2.next).toMatchObject({ state: "REQUIREMENT_INTERVIEW", requirementVersion: 2 });
    expect(r2.ok && r2.invalidateFrom).toBe("REQUIREMENT_REVIEW");
    expect(transition(at("INTENT_ANALYSIS"), { type: "REQUIREMENT_EDITED" }, limits).ok).toBe(false);
  });

  it("pauses and resumes to the exact state", () => {
    const p = transition(at("PROMPT_GENERATION"), { type: "PAUSE", reason: "budget" }, limits);
    expect(p.ok && p.next).toMatchObject({ state: "PAUSED", resumeState: "PROMPT_GENERATION" });
    if (!p.ok) return;
    expect(transition(p.next, { type: "PAUSE", reason: "again" }, limits).ok).toBe(false);
    const r = transition(p.next, { type: "RESUME" }, limits);
    expect(r.ok && r.next).toMatchObject({ state: "PROMPT_GENERATION", resumeState: null });
    expect(transition(at("RESEARCH"), { type: "RESUME" }, limits).ok).toBe(false);
  });

  it("treats terminal states as final", () => {
    for (const s of ["COMPLETED", "FAILED", "CANCELLED"] as const) {
      expect(transition(at(s), { type: "STEP_DONE" }, limits).ok).toBe(false);
      expect(transition(at(s), { type: "CANCEL" }, limits).ok).toBe(false);
    }
    const c = transition(at("REQUIREMENT_INTERVIEW"), { type: "CANCEL" }, limits);
    expect(c.ok && c.next.state).toBe("CANCELLED");
  });

  it("lists downstream states for invalidation", () => {
    expect(downstreamOf("PROMPT_GENERATION")[0]).toBe("PROMPT_GENERATION");
    expect(downstreamOf("PROMPT_GENERATION")).toContain("FINAL_VALIDATION");
    expect(downstreamOf("PROMPT_GENERATION")).not.toContain("REQUIREMENT_REVIEW");
    expect(HAPPY_PATH.at(-1)).toBe("COMPLETED");
  });

  it("marks unbuilt stages honestly", () => {
    expect(STAGES.INDEPENDENT_REVIEW.implemented).toBe(false);
    expect(STAGES.EXECUTION_TESTING.implemented).toBe(false);
    expect(STAGES.RESEARCH.implemented).toBe(false);
  });
});
