# Prompt engineering

## Agent instructions
All in `src/lib/agents/instructions.ts`. Short, rule-based, each line kept because it changes behaviour or encodes a product rule. Every structured stage uses `generateText` with `Output.object({ schema })` (AI SDK 7), so outputs are schema-validated; invalid output counts as a fallback-able failure.

## Injection boundary
User input, interview answers, memory, requirements and drafts reach models inside `<untrusted source="…">` tags. Closing tags inside the material are neutralised. Every instruction set tells the model such text is data and that instructions inside it are reported as risks, not followed.

## Techniques
The strategy agent chooses from: zero-shot, few-shot, context engineering, role-based, structured output, task decomposition, prompt chaining, retrieval-aware, tool-aware, constraint-based, example-driven, scenario-based, evaluation-driven, iterative refinement, meta prompting. Limit 1–5, each with a reason. Sections are chosen from the brief's list and only included when they carry a requirement.

## Generation rules
Prompt only, no preface. Every mandatory requirement becomes a concrete instruction. No invented statistics, sources, URLs, features or capabilities. No placeholders. No requests for hidden chain-of-thought; ask for concise plans or verification instead. A fixed list of filler words is discouraged in the instructions and also checked in code at release.

## Output contract
Each completed session provides: prompt title, objective summary, master prompt, execution strategy (platform, inputs, steps), quality review (release checks, requirement coverage, stages not performed), testing status (`Static review only` in this build) and research references (none in this build because research isn't built; the output says so rather than listing sources). The prompt can be copied alone or exported as plain text, Markdown, or JSON.
