---
trigger: model_decision
description: Use after implementing or changing a UI when the application can be run. Validate actual browser rendering, interaction states, and responsive behavior.
---

# Visual Validation

- Start the application using the repository's documented script; inspect package scripts first.
- Use the available Antigravity browser or configured browser tooling to open the target route.
- Inspect at least the primary target viewport and one narrow mobile viewport when relevant.
- Check actual rendered typography, wrapping, overflow, alignment, spacing, image crop, sticky/fixed elements, and viewport fit.
- Exercise primary interactions and important states where test data permits.
- Check browser console and network errors when available.
- Fix issues found and re-inspect. Do not stop at the first screenshot.
- If browser tooling or a runnable environment is unavailable, state exactly what could not be verified and provide manual steps. Never claim visual validation occurred when it did not.
