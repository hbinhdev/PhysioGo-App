# Antigravity Frontend Design Engineer

Reusable Antigravity configuration for building distinctive, production-quality frontend interfaces.

## What this package does

- Encourages deliberate visual design instead of generic AI-generated layouts.
- Separates persistent rules from task-specific Skills.
- Makes the agent inspect the existing product and codebase before editing.
- Requires browser-based visual validation when the project can be run.
- Keeps the default workflow single-agent and token-conscious.
- Supports Next.js, React, TypeScript, Tailwind CSS and shadcn/ui without forcing them on projects that use another stack.

## Package structure

```text
AGENTS.md                         # Workspace-level operating contract
.agents/
  rules/
    00-frontend-craft.md          # Always-on visual craft principles
    10-project-discovery.md      # Project inspection rules
    20-react-frontend.md         # React/Next implementation constraints
    30-visual-validation.md      # Browser and screenshot QA
    40-performance-accessibility.md
  skills/
    frontend-task/SKILL.md
    visual-reference-analysis/SKILL.md
    ux-and-screen-planning/SKILL.md
    visual-implementation/SKILL.md
    design-critique/SKILL.md
    browser-visual-qa/SKILL.md
    responsive-audit/SKILL.md
    refactor-ui-components/SKILL.md
    handoff-and-summary/SKILL.md
prompts/
  new-screen.md
  improve-existing-screen.md
  implement-from-figma.md
  fix-visual-regression.md
```

## Install into a project (Windows)

1. Extract this package.
2. Copy `AGENTS.md` and the `.agents` folder into the root of the target repository.
3. If the repository already has `AGENTS.md`, merge the package's sections rather than replacing project-specific instructions.
4. Open the repository in Antigravity.
5. In the Agent panel, open Customizations and confirm the Rules and Skills are discovered.
6. Run `/frontend-task` or `/visual-implementation` for a relevant task.

PowerShell copy example (run from the extracted package directory):

```powershell
Copy-Item .\AGENTS.md D:\path\to\your-project\AGENTS.md
Copy-Item .\.agents D:\path\to\your-project\.agents -Recurse
```

If `.agents` already exists, merge folders carefully; do not overwrite existing rules or skills with the same names.

## Global preference (optional)

The `global/AGENTS.md` file contains cross-project preferences. Add its contents to:

```text
%USERPROFILE%\.gemini\AGENTS.md
```

If that file already exists, append the content instead of replacing it. Global preferences should stay concise; keep project-specific requirements in the repository.

## How to use

- New screen: `/frontend-task` then provide the screen goal and requirements.
- Visual reference: `/visual-reference-analysis` and attach the screenshot or Figma frame.
- Plan UX before UI: `/ux-and-screen-planning`.
- Implement approved design: `/visual-implementation`.
- Review visual quality: `/design-critique`.
- Inspect the running app: `/browser-visual-qa`.
- Check breakpoints: `/responsive-audit`.
- Improve existing components: `/refactor-ui-components`.

Use the prompt templates in `prompts/` as starting points.

## Important operating rules

- Do not claim a design is "10/10" or production-ready based on subjective scoring.
- Do not invent product behavior, content, data, testimonials, credentials, or business claims.
- Do not add packages or redesign architecture without a reason.
- Do not scan dependency/build folders (`node_modules`, `.next`, `dist`, `build`, coverage) unless a task specifically requires it.
- Do not create multiple agents for work that one agent can complete.
- Do not stop after the first screenshot if visible problems remain.
- Browser validation is required when the app can be run and browser tooling is available. If unavailable, state the limitation and provide the exact manual verification steps.

## Recommended task contract

Every implementation task should state:
1. Goal and target screen/flow.
2. Required behavior and business rules.
3. Reference images/Figma links, if any.
4. Constraints and out-of-scope items.
5. Acceptance criteria.

The agent should inspect the project first, plan only when the task is complex, implement in small steps, validate, and summarize changed files and remaining risks.
