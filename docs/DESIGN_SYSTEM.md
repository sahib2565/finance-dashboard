# Design System — Umbrel-Inspired

> The visual language for the dashboard: how to recreate the *feel* of Umbrel Pro as a dark, premium
> finance command center. Owner: **Design System agent**. Companion to [../MASTER_PLAN.md](../MASTER_PLAN.md).

> **IP note:** we recreate an *aesthetic*, not Umbrel's property. Original copy, icons, and imagery only —
> no Umbrel logos, screenshots, marketing text, or trademarked assets are copied into this project.

---

## 1. What "the Umbrel feel" actually is

Grounded in an analysis of the Umbrel Pro page, the brand's design language reads as **premium
minimalism**: confident and high-craft, but calm and approachable. The defining traits:

- **Premium minimal mood** — sophistication and trust over flash; nothing decorative without a job.
- **Restrained, neutral palette** — matte blacks and natural, warm material tones (think American
  walnut) rather than saturated brand colors. Color is used sparingly and meaningfully.
- **Dramatic type hierarchy** — big, bold, confident headlines paired with quiet regular-weight body.
  The *contrast in size/weight* carries the design.
- **Abundant whitespace** — generous breathing room; each idea gets its own space.
- **Refined, subtle separation** — hairline borders and gentle surfaces, never heavy boxes or loud shadows.
- **Material craft** — surfaces feel physical and considered; micro-interactions are smooth, not bouncy.

**Our adaptation for a data dashboard:** the marketing site leans light/product; a finance *command
center* reads better **dark-first** (legibility of dense numbers, the "cockpit" feel that matches
umbrelOS's own dashboard). We keep all of Umbrel's premium-minimal language and apply it to a dark
canvas, with a warm walnut-derived accent and strict green/red reserved for money up/down. A light
theme is a secondary variant.

---

## 2. Color tokens

Defined as CSS variables / Tailwind theme. Values below are the **dark theme** (primary). All UI reads
from tokens — never hard-coded hex in components.

### Surfaces & text (dark)
| Token | Value (hex/rgba) | Use |
|---|---|---|
| `--bg` | `#0A0A0B` | App canvas (matte near-black). |
| `--surface` | `#121214` | Page sections. |
| `--surface-elevated` | `#1A1A1D` | Cards, panels. |
| `--surface-glass` | `rgba(255,255,255,0.04)` | Elevated/glassy cards (with blur). |
| `--border` | `rgba(255,255,255,0.08)` | Hairline borders, dividers. |
| `--border-strong` | `rgba(255,255,255,0.14)` | Hover/active edges. |
| `--text` | `#FAFAFA` | Primary text / headlines. |
| `--text-secondary` | `#A1A1AA` | Body / labels. |
| `--text-muted` | `#71717A` | Captions, "as of" stamps, axis labels. |

### Accent & semantic
| Token | Value | Use |
|---|---|---|
| `--accent` | `#C68A5E` (warm walnut) | Primary actions, active nav, focus, key highlights. |
| `--accent-hover` | `#D89B6E` | Accent hover. |
| `--accent-subtle` | `rgba(198,138,94,0.12)` | Accent backgrounds (active chip, selected row). |
| `--positive` | `#34D399` | Gains, income, credits. **Only** for financial up. |
| `--negative` | `#F87171` | Losses, spend, debt. **Only** for financial down. |
| `--warning` | `#FBBF24` | Stale price, validation warnings. |
| `--info` | `#60A5FA` | Neutral informational accents. |

### Chart palette (categorical)
A muted, premium set that sits calmly on the dark canvas (avoid neon):
`#C68A5E` · `#7C9CBF` · `#A3B18A` · `#C99CB4` · `#E0B589` · `#8FB3A6` · `#B0A6C9` · `#D49A8A`.
Sequential (for heat/intensity) derives from `--accent`. Positive/negative series always use
`--positive`/`--negative`.

### Light theme (secondary)
Invert to the marketing feel: `--bg #FAFAF9`, `--surface #FFFFFF`, charcoal text `#1C1C1E`,
the same walnut accent, the same positive/negative. Implemented as a `.light` token set; dark is default.

---

## 3. Typography

- **Font family:** `Inter` or `Geist` for UI (clean, modern sans). **Monospace** (`Geist Mono` /
  `JetBrains Mono`) for raw figures where a "techy/precise" feel helps (e.g. large KPI numbers, tables).
- **Tabular figures everywhere numbers align.** Use `font-variant-numeric: tabular-nums` on all
  amounts, tables, and axes so digits don't jitter. This is non-negotiable for financial data.
- **Dramatic hierarchy** (the Umbrel signature):

| Role | Size / weight | Notes |
|---|---|---|
| Display (hero KPI) | 40–56px / 700 | Net worth, big totals. Tight leading, tabular. |
| H1 page title | 28–32px / 700 | |
| H2 section | 20–22px / 600 | |
| H3 card title | 15–16px / 600 | |
| Body | 14–15px / 400 | `--text-secondary` for supporting copy. |
| Label / caption | 12–13px / 500 | Uppercase tracking optional for section eyebrows; `--text-muted`. |

Letter-spacing: slightly negative on large display headers (`-0.02em`), default elsewhere.

---

## 4. Spacing, radius, depth

- **Spacing scale (px):** 2, 4, 8, 12, 16, 20, 24, 32, 40, 56, 72. Lean to the larger end between
  sections — whitespace is part of the brand.
- **Radius:** `--radius-sm 8px`, `--radius 12px`, `--radius-lg 16px`, `--radius-xl 20px`. Cards use
  `--radius-lg`/`--radius-xl` (soft, premium). Inputs/buttons `--radius`/`--radius-sm`.
- **Depth (use sparingly):**
  - `--shadow-card`: very soft, low-opacity (`0 1px 0 rgba(255,255,255,0.04) inset, 0 8px 24px rgba(0,0,0,0.35)`).
  - `--blur-glass`: `backdrop-filter: blur(12px)` for `--surface-glass` cards.
  - Prefer **border + faint inner highlight** over heavy drop shadows; depth comes from subtlety.
- **Layout:** max content width ~1280–1440px, comfortable gutters; responsive grid (1 col mobile → 2–4 col desktop for KPI cards).

---

## 5. Component styling guidance

| Component | Styling notes |
|---|---|
| **App shell** | Left sidebar (icon + label nav, active item uses `--accent-subtle` bg + `--accent` text); slim top bar with page title + global actions (refresh prices, date range, account filter). |
| **StatCard (KPI)** | `--surface-elevated`, `--radius-xl`, hairline border; eyebrow label (muted) + big tabular value + delta chip (positive/negative) + tiny sparkline. The dashboard's signature element. |
| **Card / Panel** | `--surface-elevated` or `--surface-glass` with blur for "floating" panels; generous padding (20–24px); title row with optional action on the right. |
| **Table** | Dense but airy; tabular-nums; right-align numeric columns; positive/negative coloring on change columns; sticky header; row hover `--accent-subtle`. Used for transactions and holdings. |
| **Badge / chip** | Pill, subtle bg; semantic variants (positive/negative/warning/neutral). Used for category tags, deltas, "stale" flags. |
| **Buttons** | Primary = `--accent` solid; secondary = bordered/ghost on `--surface`; destructive = `--negative`. Calm hover (bg/elevation), 150ms. |
| **Tabs / SegmentedControl** | For switching ranges/views; active segment uses accent text + subtle bg. |
| **Inputs / forms** | `--surface` bg, hairline border, accent focus ring; used in settings, rules, debt, projection controls. |
| **Sliders** | Projection controls — accent track/thumb; live value readout in tabular mono. |
| **Empty / loading** | Skeletons mirror final layout (no spinners-only); empty states have a short prompt + a CTA (e.g. "Import your transactions"). |
| **Tooltips** | Dark, hairline-bordered, small; chart tooltips show formatted currency + period. |

---

## 6. Charts (the data-viz spec)

The Data-Viz agent themes every chart from this spec (task [T6.1](TASK_BOARD.md)):

- **Palette:** §2 chart palette; positive/negative series always semantic.
- **Grid & axes:** very faint gridlines (`--border`), `--text-muted` axis labels, minimal ticks,
  tabular-nums, compact currency formatting on axes (e.g. `$12k`).
- **No chart junk:** no heavy legends when labels can sit inline; no 3D; no drop shadows on series.
- **Tooltips:** themed per §5; show full formatted values.
- **Motion:** subtle enter animation (≤300ms), no continuous animation.
- **Chart inventory:** category donut + ranked bars, spend trend area/line, net-worth-over-time area,
  portfolio allocation donut, portfolio performance line, projection curve (+ optional p10/p50/p90 fan).
- **States:** every chart has loading (skeleton) and empty ("no data yet") variants.

---

## 7. Motion & interaction

- **Durations:** 120–250ms; default 180ms. **Easing:** ease-out (`cubic-bezier(0.16,1,0.3,1)` for
  emphasized entrances).
- **Hover:** subtle — slight bg/border lift on cards and rows; never large scale or bounce.
- **Page/route transitions:** quick cross-fade or content fade-in; avoid heavy layout animation.
- **Number transitions:** optional count-up on KPI values (respect `prefers-reduced-motion`).
- **Reduced motion:** honor `prefers-reduced-motion` — drop non-essential animation entirely.

---

## 8. Accessibility (non-negotiables)

- Text contrast ≥ WCAG AA on the dark canvas (primary text ~`#FAFAFA` on `#0A0A0B` is ample; verify
  muted text + accent combinations with a checker).
- **Never encode meaning by color alone** — gains/losses also carry a sign and/or arrow icon (important
  for color-blind users, since green/red is our core semantic).
- Visible focus rings (accent) on all interactive elements; full keyboard navigation.
- Proper roles/labels on nav, tables, dialogs, and form inputs; charts have text/table fallbacks where feasible.
- Hit targets ≥ 40px on touch.

---

## 9. Implementation notes for agents

- Tokens live in one place (Tailwind theme + CSS variables); **components consume tokens only**.
- shadcn/ui components are themed via the token layer, then composed — don't fork shadcn internals to restyle.
- Ship a **primitive gallery page** (task [T4.2](TASK_BOARD.md)) that renders every component/state in
  the dark theme; it's the visual contract QA and Design check against.
- The Frontend agent **requests** new tokens from Design rather than inventing values inline.
