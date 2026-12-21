---
trigger: glob
globs: "*.tsx, *.jsx, *.ts, *.js"
description: Apply when implementing or editing React, Next.js, TypeScript, or JavaScript frontend files.
---

# React and Frontend Engineering

- Follow the project's installed framework and version. Inspect `package.json` and existing patterns before choosing APIs.
- Prefer existing components and utilities when they fit the requirement.
- Keep components cohesive and readable. Extract components for meaningful reuse, complexity, or independent behavior—not merely to reduce line count.
- Keep business logic out of purely presentational components where practical.
- Use semantic elements and accessible names; buttons perform actions and links navigate.
- Provide loading, empty, error, success, disabled, and focus states where relevant.
- Avoid fake interactions, dead controls, placeholder links, and invented backend behavior.
- Do not introduce new dependencies without a clear benefit.
- Preserve existing data contracts and API behavior.
- Avoid broad refactors during a focused visual task.
- Follow existing linting, formatting, naming, and test conventions.
