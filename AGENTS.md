<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

## UI SDK

Before using ui-sdk, follow the ui-sdk skill if it's installed, and read node_modules/@ui-sdk/react/docs/llms.txt. To build a new component, also search node_modules/@ui-sdk/react/docs/core.md by heading, and read rendering.md next to it.

## Project rules

Design source of truth: design-reference/DESIGN.md and design-reference/screens/*.dc.html. Match their layout, spacing, type, color, copy and motion. Bracketed text like [Price] or [Brand] is database content, never hard-coded. Sample numbers in the mockup scripts belong in the seed script. Where the motion rules below and DESIGN.md differ, DESIGN.md wins.

### Design

- Dark athletic theme. Tokens: bg #0D0D0B, surface #161613, line #2A2A25, text #EDE8DF, muted #A39E93, accent #FF5A1F.
- Fonts via next/font: Big Shoulders Display (headings), Archivo (body), JetBrains Mono (labels). Google Fonts now ships Big Shoulders Display as `Big_Shoulders` with the `opsz` axis; `globals.css` locks it to the display cut.
- No gradients, no emoji, no left-border cards, no stock-photo look.

### Motion

- One easing: cubic-bezier(0.23,1,0.32,1).
- Presses scale(0.97) at 160ms or less. UI animations under 300ms.
- Animate only transform and opacity.
- Gate hover effects behind (hover:hover) and (pointer:fine).
- Always support prefers-reduced-motion.
- Use `motion/react` with LazyMotion and the `m` component only, never the full `motion` import, and only in client components that need interaction (booking steps, toggles, portal set logging). Page entrances and scroll reveals stay in CSS.

### Performance budget

- LCP ≤ 1.8s, INP ≤ 150ms, CLS ≤ 0.05, homepage JS ≤ 150 KB gzipped, Lighthouse mobile ≥ 95.
- Server components by default.

### Security

- The Supabase service-role key is only used in files that `import "server-only"`.
- RLS goes on every table in the same migration that creates it.
- Prices are always read server-side.
- Every server action and route validates input with a strict Zod schema.
- Never use dangerouslySetInnerHTML with user or coach text.

### Components

- Build interactive primitives (dialogs, popovers, selects, tabs, toggles) with ui-sdk behaviors and style them with Tailwind and the tokens above.

### Data and dependencies

- Store all times in UTC and show them in America/Phoenix.
- Re-encode image uploads with sharp and strip EXIF.
- Stripe is server only: use Stripe Checkout, with no client Stripe package.
- Do not install a full component kit (MUI, Chakra, Mantine), GSAP, Lenis or other smooth-scroll libraries, moment, axios or lodash. Ask before adding any dependency.
