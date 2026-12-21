---
name: refactor-ui-components
description: Improve frontend component structure, styling reuse, and maintainability while preserving appearance and behavior. Use when component complexity or duplication is a real problem. Don't use for a visual redesign.
---

# Refactor UI Components

1. Identify the concrete maintainability problem before refactoring.
2. Inspect all relevant usages and variants.
3. Record current behavior and appearance to preserve.
4. Prefer the smallest useful abstraction.
5. Avoid extracting components solely to reduce line count.
6. Preserve public props, accessibility, state behavior, and responsive styling unless change is required.
7. Avoid introducing new dependencies or design-system layers without demonstrated reuse.
8. Run focused tests, type checks, and lint checks available in the project.
9. Compare browser rendering before and after when possible.
10. Explain the benefit and any behavior changes.
