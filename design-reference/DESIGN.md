# Trainer site: design handoff

This folder is the source of truth for how the site looks and moves. Build the real Next.js pages to match these screens: layout, spacing, type, color, copy and motion. Do not copy the files in as-is. They are design mockups in a canvas format, not production code.

Design canvas (owner-only link, for the developer): https://claude.ai/artifact/V7viVjLgvjtK5mmy3FaBXg

## Screens and where they go

| File | Screen | Next.js route | Notes |
| --- | --- | --- | --- |
| screens/Main.dc.html | Homepage | `/` | Fluid page, 1440 design width, must work at 375 px |
| screens/Book.dc.html | Book & pay flow | `/book` | 4 steps: service, time, details & pay, confirmation. One client component with step state |
| screens/Portal.dc.html | Client portal, today's workout | `/portal` | Designed at phone size (390 x 844). On desktop, center it in a max-width column |
| screens/AdminPricing.dc.html | Coach admin: pricing & packages | `/admin/pricing` | Table + editor + live preview + promo codes |
| screens/AdminAvailability.dc.html | Coach admin: availability | `/admin/availability` | Weekly hours with toggles, booking rules, time off |
| screens/AdminContent.dc.html | Coach admin: site content | `/admin/content` | Section tabs, fields with character counters, phone preview |

The admin screens share a sidebar. Build it once as `app/admin/layout.tsx`. Nav items with no screen yet (Dashboard, Bookings, Clients, Workout plans, Payments & payouts, Settings) get placeholder pages.

## How to read a .dc.html file

- **Markup** sits inside `<x-dc>`. Inline `style="..."` attributes hold the real values: copy the numbers, then convert them to Tailwind classes or CSS.
- **`<helmet><style>`** holds fonts, shared classes (`.d` display type, `.m` mono labels) and all keyframes and motion rules.
- **`{{name}}`** is a value computed in the `renderVals()` script at the bottom. In React it becomes a prop, state or derived value.
- **`<sc-for list="{{items}}" as="item">`** is a loop, so `.map()` in React. **`<sc-if value="{{cond}}">`** is conditional rendering.
- **`onClick="{{fn}}"`** is an event handler defined in `renderVals()`. The script shows the intended state logic (step changes, toggles, selection).
- **`data-props`** on the script tag declares an `accent` color tweak. Ignore it and use the token.
- **`data-picture-slot`** marks where a real photo goes. Render `next/image` with the same aspect ratio, falling back to the tinted box until the coach uploads a photo.
- **`.dc.html` links** (`href="Book.dc.html"`) map to the routes in the table above.
- **`./support.js`** is canvas tooling. Ignore it.

## Content rules

- **Bracketed text** (`[Brand]`, `[Price]`, `[Trainer name]`, `[Gym name]`, `[Result]`, `[X] yrs`) is a placeholder. It comes from the database (services, site_content, testimonials) that the coach edits in admin. Never hard-code it.
- **Sample data** in admin and portal scripts (the $75, $95 and $680 prices, the exercises, the hours) is demo seed data. Put it in the seed script, not in components.
- All other copy is final. Use it word for word unless the coach changes it in admin.
- Never invent testimonials, results or stats.

## Design tokens

| Token | Value | Use |
| --- | --- | --- |
| bg | #0D0D0B | Page background |
| bg-sunken | #0A0A08 | Admin sidebar |
| surface | #161613 | Cards, featured items, panels |
| surface-2 | #1C1C18 | Selected rows, image slots, hover fill |
| line | #2A2A25 | Borders, dividers |
| line-strong | #3A3A33 | Inputs, secondary button borders |
| text | #EDE8DF | Primary text |
| text-2 | #C9C3B8 | Body copy on dark |
| muted | #A39E93 | Labels, secondary text |
| faint | #8A857B | Fine print |
| disabled | #848076 | Placeholders, unavailable items |
| accent | #FF5A1F | Primary buttons, highlights, active states (text on accent is #0D0D0B) |
| success | #3DDC84 | Saved / live / open-slot dot |
| warning | #F2B134 | Unsaved changes, near character limit |

Radius is 2 px on buttons and inputs, square on cards, 14 px pill on toggles, and 20 px on the admin phone preview.

## Type

| Role | Font | Style |
| --- | --- | --- |
| Display (`.d`) | Big Shoulders Display 700/800/900 | Uppercase, line-height 0.9. Hero clamp(64px, 9vw, 144px); section h2 clamp(48px, 6vw, 88px); card titles 36–56 px |
| Body | Archivo 400/500/600/700 | 15–19 px, line-height 1.55–1.65 |
| Labels (`.m`) | JetBrains Mono 500 | 11–12 px, uppercase, letter-spacing 0.08em |

Load all three with `next/font/google`, Latin subset, `display: swap`.

## Layout

- Content max-width is 1280 px, with side padding of clamp(20px, 4vw, 48px).
- Sections are separated by 112–128 px vertically.
- Grids use `repeat(auto-fit, minmax(300px, 1fr))` with a 16 px gap, so they stack on phones.
- Two-column blocks use flex-wrap with `flex: 1 1 560px` / `1 1 400px`.
- Admin uses a sidebar (220 px) plus main content (`flex: 999 1 560px`) and wraps on phones.

## Motion spec

One easing everywhere: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`. Strong in-out for reveals: `cubic-bezier(0.77, 0, 0.175, 1)`.

| Where | Effect | Timing |
| --- | --- | --- |
| Hero (once on load) | Headline lines rise out of a clip mask (`ln`), staggered 60/140/220 ms | 900 ms ease-out |
| Hero | Kicker, paragraph, buttons and stats fade up 16 px (`up`), staggered to 560 ms | 700 ms ease-out |
| Hero photo | Wipes up with clip-path inset (`rv`) | 1100 ms in-out, 200 ms delay |
| Open-slot dot | Soft pulse ring (`pl`) | 2.4 s loop |
| Marquee band | Two copies scroll left, linear, infinite (`mq`) | 38 s |
| Section headings and card grids | Fade up on scroll with CSS `animation-timeline: view()` inside `@supports` (`sr`) | entry 0–30% |
| Portal preview progress bar | scaleX grows on scroll (`gr`) | entry 20% to cover 45% |
| FAQ `<details>` open | Answer fades up | 260 ms |
| Buttons and links | `scale(0.97)` on `:active` | 160 ms ease-out |
| Card hover (mouse only) | Border color to #5A564E; arrow nudges 4 px | 220–240 ms |
| Booking step change | h1 + intro fade up; options stagger in 40 ms apart (`.stg`) | 380–420 ms |
| Booking confirmation | Check circle pops from scale(0.9); checkmark draws (stroke-dashoffset) | 420 ms, 240 ms delay |
| Admin toggles | Knob slides with translateX | 220 ms ease-out |
| Portal set buttons | Press scale(0.95); background color change | 140 ms / 180 ms |
| Portal progress bar | scaleX transition to the new fraction | 420 ms ease-out |

Rules:
- Animate only `transform`, `opacity` and `clip-path`.
- Hover effects go inside `@media (hover: hover) and (pointer: fine)`.
- Every animation has a `prefers-reduced-motion: reduce` fallback (no movement; color and opacity changes are fine).
- Page-level motion (hero, marquee, scroll reveals) stays in CSS. Use `motion/react` (LazyMotion + `m`) only where state drives the animation: booking step transitions, layout changes in admin lists, portal set completion.

The exact keyframes are in the `<helmet><style>` block of each screen. Port them into `globals.css`.

## Accessibility

- Real `<button>`, `<a>`, `<label>` + `<input>` everywhere, as in the mockups.
- Icon-only buttons have an `aria-label`. Decorative SVGs have `aria-hidden`.
- Toggles use `aria-pressed`. Tabs use `role="tablist"` / `role="tab"` / `aria-selected`.
- Touch targets are at least 44 px.
- Text contrast is at least 4.5:1. The tokens above pass on #0D0D0B; don't introduce lighter greys.
- Build dialogs, popovers, selects, tabs and toggles from ui-sdk behaviors, styled with these tokens.
