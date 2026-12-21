---
name: visual-implementation
description: Implement an approved visual direction or Figma/screenshot reference in the existing frontend codebase with high visual fidelity and maintainable code. Use when the design direction is known. Don't use to decide unresolved product workflows.
---

# Visual Implementation

## Before coding

- Read the relevant project rules and inspect existing implementation.
- Identify the target route, viewport, reference, tokens, and available assets.
- Determine the composition and responsive behavior.
- Reuse existing components only when they support the intended visual result.

## During coding

- Match hierarchy, proportions, spacing, typography, color, and image treatment deliberately.
- Use design tokens or establish a small local token set consistent with the product.
- Use real assets supplied by the project or user. Do not fabricate logos, product screenshots, certifications, or trust claims.
- Avoid generic AI patterns: unnecessary card wrappers, gradients, decorative blobs, repeated icon tiles, excessive pills, and identical section templates.
- Keep semantic structure and interactions correct.
- Do not use placeholder text or fake controls in production paths.
- Keep the diff focused.

## After coding

- Run the app and inspect the actual rendered page when possible.
- Compare the result against the reference and acceptance criteria.
- Correct line wrapping, spacing, alignment, overflow, image crop, and responsive defects.
- Report any unavoidable deviations.
