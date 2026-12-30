# AGENTS.md — Repository Guide & Project Context

> For deeper product details see `PRODUCT.md` (product), `DESIGN.md` (visual system), `TODO.md` (backlog), and `docs/decisions/` (ADRs).

Keep this guide focused on project-wide conventions. Consult the relevant code and documentation
for specific flows. Ask the user when a product decision remains unclear.

## What This Project Is

**ClientGameHub** is the frontend ("GameHub"), a Vue 3 + TypeScript + Vite web client for an
online games platform. It lets people create an account (or join as a guest), browse a game
catalogue, create/join matches (manual matchmaking), and wait in a real-time match lobby.
In the future it will also host live gameplay and a quick matchmaking queue.

- **Backend**: an external .NET API (`http://localhost:5045/api` by default) with JWT + an HttpOnly
  refresh cookie (very long duration), plus SignalR for real time. It is found in (/home/nacho/dev/GameHub/src/GameHub.Api).
- **Product principles**: keep the next social/play action within reach; make game info scannable,
  not decorative; carry a quiet game-culture energy; treat responsive behavior and theme support as
  first-class product behavior; ship accessible UI (semantic controls, visible focus, contrast,
  reflowing layouts).

## Structural rules

- Each feature defines `routes.ts`, spread into the root router. Route-level pages go in `pages/`,
  feature-only components in `components/`, HTTP calls in `api/`, state in `stores/`.
- `src/shared/` must stay generic: never import feature-specific code into it, and it must not know
  about concrete games or game states (ADR-001).
- Game-specific gameplay assets live within their game module. Global static assets belong in `src/assets/` or `public/`.
- Unit tests are colocated in `src/**/__tests__/`; browser journeys live in `e2e/`.
- Respect API permissions and protect private data, credentials and invitation codes.
- Update and run the relevant tests when changing behavior.

## Browser verification

- Verify visible frontend changes in Playwright at desktop and mobile widths.
- Use Vite on `127.0.0.1`. If the sandbox denies the loopback bind, request execution outside the
  sandbox for the local server and browser run.
- On this Ubuntu workspace, run headless Chromium checks from the repo root through
  `.playwright-runtime.local/with-libs` when the system libraries are unavailable.

## Design System (Summary of DESIGN.md)

- **Look**: a compact, contemporary game room; an operational product UI — neither a game-launcher
  fantasy nor a generic SaaS dashboard. Avoid gradients, uniform tile grids, decorative glass, and
  fake game-console UI.
- **Typography**: Red Hat Display (headings) + DM Sans (reading/controls). **Palette**: moss green
  - near-black; lime = high-attention action/online signal; coral = social/caution states.
    Four user-selectable palettes × light/dark (`useTheme` + `shared/theme/palettes.ts`), exposed as
    color swatches. Light mode is a soft warm white, not a washed-out dark mode.
- **Layout**: a 64px top navigation persists across product routes and collapses to a menu on small
  screens; every route is wrapped by the layout resolved from `meta.layout` (`src/app/layouts`) —
  the header/chrome lives there so pages never do. Content width capped at `max-w-7xl`; compact
  12px corners; responsive padding 16px/24px. Dashboard flow: next-play context → catalogue →
  community/friends. Forms use a split composition on wide screens and collapse on mobile.
- **Components**: prefer installed shadcn-vue components (`Button`, `Input`, `Dialog`, `Select`,
  `Table`, `DataTable`, `Sonner`) and semantic token variants before adding local styles. Lucide
  icons only where they add meaning; icon-only controls need an accessible label. Forms pair
  visible labels with inputs, validation text, and `aria-invalid` (use `useZodForm` with each
  feature's zod schemas). Toasts via vue-sonner (`Toaster` in App.vue). Use `cn()` for conditional
  classes; no inline styles.
- **Accessibility is first-class**: preserve every action at mobile widths, visible focus rings,
  semantic headings/buttons/links, and contrast-aware tokens in both themes. Theme switching
  (palette + light/dark behind one appearance button) stays visible and is persisted.

### Player-facing language

- Follow [the GameHub glossary](docs/glosario.md). A partida covers the whole play session. Use sala
  de espera for its waiting view and tablero final for the completed board.
- Write concise, natural Rioplatense Spanish with voseo in all UI text, including dialogs,
  notifications, errors and accessible labels. Explain what the player can do and the direct
  consequences that matter for the decision at hand.
- Keep server-only information out of the player interface, including internal IDs, engine versions,
  hosting details and routine request or confirmation states. Show feedback when it helps the
  player act or understand an error or a meaningful change.
- Omit hypothetical edge cases, redundant explanations and private data. Describe consequences
  when they matter for the current decision. During play, say “Si abandonás, podrías perder la partida.”
- Translate known errors into plain language and suggest a useful next step when available.
  Never display raw exceptions, server diagnostics, internal codes or revision numbers.

## Coding Style & Naming Conventions

- Prettier: two-space indentation, **no semicolons**, single quotes, 100-character lines, trailing
  commas.
- Use TypeScript in Vue SFCs. `const` for all variables unless reassignment is required; use `let`
  only when necessary and never `var`. Use `===`/`!==`. Prefer `for...of` over traditional loops.
  Use `async/await` instead of `.then()` for promises.
- No `any` or `unknown`: prefer explicit types or generics. Prefix intentionally unused variables
  or parameters with `_`.
- Vue components in PascalCase (`BaseInput.vue`, `LoginPage.vue`), composables with a `use` prefix
  (`useTheme.ts`, `useMatchLobby.ts`), feature folders in lowercase.
- Comments must be purposeful and concise; avoid redundant or obvious comments — explain the
  "why". Use JSDoc for public APIs and `@internal` for private APIs.
- Keep shared UI generic; never import feature-specific code into `src/shared/`.
- The app uses shadcn components and Tailwind CSS. Before creating a new component from scratch,
  check if a suitable one can be installed with `npx shadcn-vue add <component>` (or use the
  shadcn-vue skill).
- Prefer simple, explicit and maintainable code. Avoid unnecessary dependencies and abstractions.
