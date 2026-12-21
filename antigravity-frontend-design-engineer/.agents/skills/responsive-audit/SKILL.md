---
name: responsive-audit
description: Audit and improve responsive behavior across mobile, tablet, and desktop without simply shrinking a desktop layout. Use for responsive bugs or final UI verification.
---

# Responsive Audit

1. Identify the project's supported breakpoints and layout conventions.
2. Inspect the target at narrow mobile, common mobile, tablet, and desktop widths where relevant.
3. Check navigation collapse, column changes, content order, spacing, typography, media crop, and touch targets.
4. Look for horizontal scrolling, clipped text, overlapping fixed elements, awkward line breaks, and excessive empty space.
5. Ensure mobile hierarchy remains intentional and primary actions remain reachable.
6. Prefer content-driven breakpoints and existing tokens; avoid arbitrary breakpoint proliferation.
7. Fix the root layout cause rather than adding one-off overrides.
8. Recheck the affected widths and summarize remaining limitations.
