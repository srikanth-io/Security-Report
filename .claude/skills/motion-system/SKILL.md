---
name: motion-system
description: Motion, animation, transition and transform rules for the Security.Report web app (React + Vite + Tailwind + Radix). Use whenever adding or changing any frontend screen, component or user action — buttons, links, cards, tables, tabs, dialogs, sheets, dropdowns, popovers, tooltips, selects, accordions, collapsibles, form fields, errors, toasts, loaders, stat numbers, theme switching or route changes — so every action gets a consistent, accessible motion. Also use when asked to "add animation", "make it feel smooth", "add transitions", or fix janky or missing motion.
---

# Motion system — Security.Report web app

Every frontend action has a matching motion. Motion lives in **one place**:
`frontend/src/styles/motion.css` (tokens, keyframes, global rules), plus the
older entry/modal/toast rules at the bottom of `frontend/src/styles/globals.css`.
Components opt in with a `data-motion` attribute or an `m-*` class — never
write one-off `@keyframes` inside a component.

## Principles

1. **Only animate `transform` and `opacity`** (colour, border and shadow may
   *transition*). Never animate `width`, `top`, `margin` — the one exception is
   the Radix height variables for accordion / collapsible.
2. **Enter slow, leave fast.** Enter 180–480 ms with `--ease-out` / `--ease-spring`;
   exit ~60% of that with `--ease-in`.
3. **Grow from the trigger.** Popups use Radix `--radix-*-transform-origin`.
4. **Small distances.** Rise 6–10 px, scale 0.94–0.97. This is a calm,
   matte-black work tool — no bounces bigger than `--ease-bounce` on a checkbox.
5. **Reduced motion wins.** `prefers-reduced-motion: reduce` zeroes every
   animation and transition (bottom of `motion.css`); JS motion
   (`CountUp`, theme reveal) checks `matchMedia` itself.
6. CSS first. The only motion libraries are `lenis` (wheel scrolling) and
   `three` (the globe, loaded on demand) — user request 2026-12-28. Do not add
   GSAP or framer-motion: `--ease-fluid` gives the same spring feel.
7. **One clock per gesture.** Parts that move together (a hover name's pill,
   icon and text) are computed from one registered custom property (`--rv-p`),
   never from separate transitions that can drift apart.

## Tokens (`:root` in motion.css)

| Token | Value | Use |
|---|---|---|
| `--ease-out` | `cubic-bezier(.2,.7,.2,1)` | default enter |
| `--ease-spring` | `cubic-bezier(.22,1,.36,1)` | popups, underlines, icons |
| `--ease-fluid` | sampled spring, `linear(…)` | anything that travels: hover names, tab pills, dialogs, sheets, toasts |
| `--ease-bounce` | `cubic-bezier(.34,1.56,.64,1)` | checkbox / switch / radio only |
| `--ease-in` | `cubic-bezier(.4,0,1,1)` | exits |
| `--dur-fast` / `--dur` / `--dur-slow` | 140 / 220 / 420 ms | hover / standard / entry |
| `--dur-hover` | 420 ms, with `--ease-smooth` | every hover colour, icon and name |
| `--stagger` | 45 ms | delay between staggered children |

## Action → motion map

| Action / element | How it is wired |
|---|---|
| Route change | `PageTransition` (`lib/page-transition.tsx`, View Transitions cross-fade); the old page stays until the new screen's file is loaded |
| Page blocks | `<Page>` content has `.m-stagger` — each block rises in turn |
| Button / link hover & press | every shared `Button` turns towards the pointer, is lit from it and sinks when pressed (`lib/tilt.ts`, `data-flat` opts out); a ripple from the click point (`lib/press.ts`); colours ease over `--dur-hover`. No lift |
| Icon inside a button | Icons are animated Hugeicons from `components/icons` (never an icon package directly): each plays its own animation when its button / link / tab / menu item is hovered or keyboard-focused. Missing icon: add it from the `@hugeicons-animated` registry into `components/icons/animated` and export it from `components/icons/index.tsx` |
| Clickable card | `a.surface`, `.surface[role=button]` or add `.m-lift` → lifts 2px + deeper shadow |
| Navbar link, tabs, toggle group | one `[data-slide]` highlight glides to the active item (`useSlidingIndicator`); `[role=tabpanel]` rises in |
| Small display card (stat, empty state) | `data-tilt="degrees"` turns it towards the pointer (`lib/tilt.ts`); `.tilt-pop` floats a child |
| Security map | `SecurityMap` / `Globe` (three.js); stops drawing off screen, still picture under reduced motion |
| Skeleton | `.sk` — a band of light crosses it |
| Page scrolling | `SmoothScroll` (Lenis); never add `scroll-behavior: smooth` on top |
| Dialog / AlertDialog | `data-motion="modal"` + `data-motion="backdrop"` |
| Sheet | `data-motion="sheet"` — a bottom sheet: rises from the bottom edge (every sheet is a bottom sheet, user decision 2026-12-21) |
| Dropdown / Popover / Tooltip | `data-motion="pop"` on the Radix Content |
| Custom Select / date list | `data-floating-list` attribute → pops in |
| Menu item highlight | padding-left slide + background fade |
| Accordion | `data-motion="accordion"` on Content (height via Radix var) |
| Collapsible | `CollapsibleContent` from `components/ui/collapsible.tsx` (already wired) |
| Chevron in an open trigger | rotates automatically (`[data-state=open] > .icon-chevron-*`) |
| Table rows | `tbody > tr` rise in with a short row stagger |
| Input / textarea | border transition, darker on hover and focus; no focus ring |
| Validation error | `[aria-invalid=true]` shakes; `[role=alert]` rises in |
| Checkbox / switch / radio | bump, spring thumb, pop-in dot |
| File upload | `toast.upload(name, bytes)` with `api.upload(…, onProgress)`: live progress in the toast |
| Toast / snackbar | `.toast-enter` / `.snackbar-enter` (globals.css) |
| Global API loader | `data-motion="progress"` — 2px line along the top edge, after 140 ms |
| Stat numbers | `<StatCard value={number}>` counts up via `components/ui/count-up.tsx` |
| Empty-state icon | `.plates` — a stack that floats and opens on hover |
| Theme toggle | View Transitions circular reveal from the button + icon `.m-spin-in` |

## Utilities you can use in JSX

`m-fade-in` · `m-rise` · `m-pop` · `m-shake` · `m-bump` ·
`m-spin-in` · `m-stagger` (on a parent) · `m-lift` (hover lift).

Re-trigger a one-shot animation by changing the element's React `key`
(e.g. `<span key={count} className="m-bump">`).

## Checklist for a new component or screen

- [ ] Uses the shared UI kit (`components/ui/*`) so popups/dialogs are already wired.
- [ ] Any new Radix popup Content gets `data-motion="pop"` (or `modal`/`sheet`).
- [ ] Clickable cards get `.m-lift` (or are an `<a>`/`role=button` `.surface`).
- [ ] Lists that appear at once sit in a `.m-stagger` parent.
- [ ] Success / count changes use `m-bump` or `CountUp`, errors use `aria-invalid` / `role=alert`.
- [ ] No inline `transition: all`; no animating layout properties.
- [ ] Checked with OS "reduce motion" on — nothing moves, nothing breaks.
- [ ] `tsc --noEmit` and `vite build` pass.
