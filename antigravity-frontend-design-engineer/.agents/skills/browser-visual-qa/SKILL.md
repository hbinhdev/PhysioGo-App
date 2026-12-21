---
name: browser-visual-qa
description: Verify a running frontend in a browser after implementation. Inspect real rendering, interactions, console issues, and visual defects. Use when browser access and a runnable app are available.
---

# Browser Visual QA

## Procedure

1. Inspect project scripts and determine the correct start command.
2. Start the app using the existing development command. Do not kill unrelated processes or change ports without checking.
3. Open the target route in the available browser.
4. Verify the intended viewport and a narrow mobile viewport; add tablet/desktop when relevant.
5. Inspect:
   - Initial render and font loading
   - Heading and body wrapping
   - Content overflow and clipping
   - Alignment and spacing
   - Image sizing and crop
   - Sticky/fixed elements
   - Form states and validation
   - Navigation and primary interactions
   - Empty/error/loading states where reproducible
6. Inspect console and failed requests if tooling permits.
7. Fix defects and repeat the relevant checks.
8. Report what was actually tested and any limitations.

Never say "tested" if you only inspected source code. Never claim all breakpoints work after checking only one viewport.
