---
trigger: model_decision
description: Use before substantial UI work, new screens, redesigns, or changes to existing frontend flows. Inspect product context, current architecture, and references before editing.
---

# Project Discovery Before UI Changes

1. Identify the target route, screen, component, and user role.
2. Read the relevant requirements and nearby implementation.
3. Inspect existing design tokens, shared components, typography, icons, and responsive conventions.
4. Check whether the requested behavior already exists elsewhere in the product.
5. Identify the primary user action and any secondary actions.
6. Record constraints, unknowns, and acceptance criteria.
7. Inspect only relevant files. Exclude `node_modules`, `.next`, `dist`, `build`, coverage, generated output, and lockfiles unless directly needed.
8. Do not start implementation if a missing business rule would change the flow materially. Ask one focused question.
9. For complex tasks, produce a concise plan before editing. For small tasks, proceed without unnecessary ceremony.
