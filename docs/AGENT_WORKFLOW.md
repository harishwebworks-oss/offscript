# Agent workflow

## States
`INPUT_RECEIVED → INPUT_ANALYSIS → INTENT_ANALYSIS → CONTEXT_RETRIEVAL → RESEARCH → REQUIREMENT_INTERVIEW ⟲ → REQUIREMENT_REVIEW → AWAITING_USER_APPROVAL → PROMPT_STRATEGY → PROMPT_GENERATION → INDEPENDENT_REVIEW → REVIEW_RECONCILIATION → ANTI_SLOP_REFINEMENT → EXECUTION_TESTING → FINAL_VALIDATION → COMPLETED`, plus `PAUSED`, `FAILED`, `CANCELLED`.

| Stage | Executor | Built | Notes |
| --- | --- | --- | --- |
| Input analysis | code | yes | Kind (single word, short idea, detailed, existing prompt, code), language (en/ta/tanglish/mixed), links |
| Intent analysis | model | yes | Stated facts vs inferences with basis, ambiguities, conflicts, research need, reply language |
| Context retrieval | code | yes | Preferences + keyword-ranked memory, top 8, only if memory is on |
| Research | none | **no** | Recorded as skipped. If intent says research is needed, the person is told and the gap is marked unresolved |
| Requirement interview | model | yes | 2–4 questions max per round, options with consequences, skip/delegate, stops when sufficient; round cap per workspace |
| Requirement review | model | yes | Requirements with stable IDs R-001…, classified mandatory/recommended/optional/assumed/unresolved, with source |
| Approval | person | yes | `requirements_baseline` decision. Approve, or request changes with a required note |
| Strategy | model | yes | Smallest technique set, sections, target platform notes |
| Generation | model | yes | Streamed; cancellable; replayed if already written for this requirement version |
| Coverage trace | model | yes | Part of generation stage: per-requirement coverage + location, execution steps, issues |
| Independent review, reconciliation, refinement, execution testing | none | **no** | Recorded as skipped with reasons shown in the output |
| Final validation | code | yes | Release gates (QUALITY_FRAMEWORK.md) |

"Logical agents" here are roles: several share models, and nothing in the UI claims separately running agents.

## Idempotency and concurrency
- Step key: `run:STATE:v{requirementVersion}:r{interviewRound}[:suffix]` (unique in `workflow_steps`). A completed step is reused, not rerun.
- Usage key: `stepKey:modelId` (unique in `usage_events`). A released reservation is archived so a retry can reserve again.
- Every transition is a compare-and-swap on `workflow_runs.version`. `advance` and `generate` hold a 150 s lease.
- One `advance` call runs at most 24 stages, so loops are bounded.

## Interruptions
Closing the tab mid-stage leaves the run in that state; reopening the session resumes it. Model failures fall back up to 3 models, then pause the run with a reason. Budget exhaustion, a rejected key, or an empty credit balance pause immediately. Paused runs resume to the exact state.

## Editing answers
Editing an answered round after the interview: requirement version +1, steps from REQUIREMENT_REVIEW onwards invalidated, requirements superseded, pending decisions superseded, prompt versions marked stale, later rounds retired. The interview then decides if more questions are needed.

## Approval records
`approvals` rows are immutable (no update policy), unique per decision, store user, verdict, scope, note, workflow version and timestamp, and are mirrored to `audit_events`.
