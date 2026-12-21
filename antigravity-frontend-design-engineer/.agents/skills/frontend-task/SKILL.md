---
name: frontend-task
description: End-to-end workflow for frontend tasks that require understanding, design decisions, implementation, and verification. Use for new screens, redesigns, and substantial UI changes. Don't use for purely backend tasks.
---

# Frontend Task

## Procedure

1. Restate the requested outcome in one sentence.
2. Inspect the relevant route, components, styles, tokens, package scripts, and requirements.
3. Classify the task: new screen, visual refinement, interaction change, component refactor, or bug fix.
4. Identify the main user, primary action, content hierarchy, and required states.
5. Inspect supplied references. If none exist, derive a visual direction from the product's current brand and content; do not invent a trendy aesthetic.
6. Write a short implementation plan for multi-step work.
7. Implement the smallest coherent change.
8. Run focused lint/type/test checks that exist in the project.
9. Run and inspect the browser if possible.
10. Fix visible issues and recheck.
11. Summarize files changed, behavior changed, checks run, and unverified items.

## Decision rules

- If requirements are ambiguous but low-risk, state an assumption and proceed.
- If ambiguity changes business behavior, ask one focused question.
- If the existing design system is coherent, extend it rather than replace it.
- Do not add packages or refactor unrelated code.
