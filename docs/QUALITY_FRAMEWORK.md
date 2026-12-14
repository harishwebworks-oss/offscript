# Quality framework

## What runs today: release gates (deterministic)
`src/lib/agents/release-gates.ts`, unit-tested.

| Gate | Critical | Fails when |
| --- | --- | --- |
| Mandatory requirements represented | yes | Any mandatory requirement isn't marked covered by the coverage check |
| No unapproved major decisions | yes | A decision is still pending |
| No placeholder content | yes | `[INSERT…]`, TODO, TBD, lorem ipsum, `{{…}}`, XXX |
| No links the person did not supply | yes | A URL appears that isn't in the input or answers |
| Output format specified | if planned | Strategy planned an output-format section and the prompt has no such heading |
| Acceptance criteria present | if captured | Acceptance requirements exist but aren't in the prompt |
| Generic language | advisory | Counts tracked filler phrases, in context, without auto-failing |
| Issues raised by the coverage check | advisory | The coverage model listed contradictions, placeholders or unsupported claims |

A failed critical gate overrides everything else. In this build every prompt is labelled **Draft** even when the gates pass, because no independent cross-model review has happened. Testing status is **Static review only**.

## Coverage check
One model call per draft maps each requirement ref to where it's addressed. It's a model judgement, labelled as such in the UI, and it's the same family of models that may have written the prompt, so it is **not** independent review.

## Not yet implemented
- The 100-point Professional Quality Index. It isn't shown, because a number without calibrated reviewers would be misleading. It arrives with Phase 3's reviewers and Phase 5's benchmark calibration.
- Reviewers A/B/C on distinct model families, reconciliation, the editorial refinement loop (max 2 rounds; `budget_policies.max_refinement_rounds` already exists).
- Execution testing.
