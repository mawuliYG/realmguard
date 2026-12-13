---
name: "RealmGuard AI"
description: "A precision dark-mode Web3 security and Gno.land smart contract auditing design system with crisp purple accents and developer-first clarity."
---

## Overview

RealmGuard AI is built for smart contract engineers, protocol security researchers, and Gno.land builders who need immediate clarity on code risk without visual noise. The interface pairs a deep slate-obsidian canvas with deliberate purple accents, high-legibility monospaced code surfaces, and disciplined tonal layering so severity signals and on-chain verification details stand out at a glance.

The design style blends **Minimalism** with **Modern Developer Tooling**: structured grids, restrained ghost borders, tabular numerals for audit metrics and block heights, and zero decorative clutter.

## Colors

The palette is dark-first, anchored by a deep neutral obsidian surface (`#13131A`) and a vibrant violet primary container (`#7C3AED`) reserved for primary actions, active navigation states, and key focus rings. Semantic status colors—red for critical vulnerabilities, amber for high/medium warnings, and emerald for verified/low-risk states—carry meaning exclusively and are never used decoratively.

- **Primary & Primary Container:** Violet-purple accents (`#D2BBFF` and `#7C3AED`) guide primary analysis actions and active workspace states.
- **Surfaces:** Layered neutral containers (`#0D0E14` through `#34343C`) separate the code editor, sidebar, overview cards, and data tables without pure `#000000` halation.
- **Semantic Status:** Error (`#FFB3AD` / `#930013`), Warning (`#FFB95F` / `#653E00`), and Success (`#4EDEA3` / `#005236`) communicate vulnerability severity and Gno.land verification status alongside explicit labels and icons.

```yaml
colors:
  primary: "#D2BBFF"
  on-primary: "#3F008E"
  primary-container: "#7C3AED"
  on-primary-container: "#EDE0FF"
  secondary: "#CEBDFF"
  on-secondary: "#381385"
  secondary-container: "#4F319C"
  on-secondary-container: "#BEA8FF"
  tertiary: "#7BD0FF"
  on-tertiary: "#00354A"
  tertiary-container: "#006E95"
  on-tertiary-container: "#CAEAFF"
  error: "#FFB3AD"
  on-error: "#68000A"
  error-container: "#930013"
  on-error-container: "#FFDAD7"
  warning: "#FFB95F"
  on-warning: "#472A00"
  warning-container: "#653E00"
  on-warning-container: "#FFDDB8"
  success: "#4EDEA3"
  on-success: "#003824"
  success-container: "#005236"
  on-success-container: "#6FFBBE"
  background: "#13131A"
  on-background: "#E4E1EB"
  surface: "#13131A"
  surface-dim: "#13131A"
  surface-bright: "#393840"
  surface-container-lowest: "#0D0E14"
  surface-container-low: "#1B1B22"
  surface-container: "#1F1F26"
  surface-container-high: "#2A2931"
  surface-container-highest: "#34343C"
  on-surface: "#E4E1EB"
  surface-variant: "#4A4455"
  on-surface-variant: "#CCC3D8"
  outline: "#958DA1"
  outline-variant: "#4A4455"
  inverse-surface: "#E4E1EB"
  inverse-on-surface: "#303037"
  inverse-primary: "#732EE4"
  shadow: "#000000"
  scrim: "#000000"
```

## Typography

RealmGuard AI uses **Alatsi** for authoritative display and page headings, **Instrument Sans** for clean UI controls, tables, and body copy, and **Spline Sans Mono** for `.gno` contract source code, realm paths, report fingerprints, and tabular metrics.

```yaml
typography:
  display-lg:
    fontFamily: "Alatsi"
    fontSize: 40px
    fontWeight: 400
    lineHeight: 48px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Alatsi"
    fontSize: 28px
    fontWeight: 400
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Alatsi"
    fontSize: 28px
    fontWeight: 400
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Alatsi"
    fontSize: 22px
    fontWeight: 400
    lineHeight: 28px
    letterSpacing: 0px
  title-lg:
    fontFamily: "Instrument Sans"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  title-md:
    fontFamily: "Instrument Sans"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.3px
  mono-md:
    fontFamily: "Spline Sans Mono"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Spline Sans Mono"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

The desktop dashboard uses a persistent `240px` left navigation sidebar paired with a fluid main workspace (`max-w-[1360px]`) organized on a 12-column CSS Grid with `24px` gutters. All spacing values derive from a strict `4px` / `8px` base scale. On smaller viewports (`< 1024px`), multi-column grids collapse to a single column and the sidebar tucks behind a toggleable drawer.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy is conveyed through **tonal surface layering** and **low-contrast ghost borders** (`outline-variant` at subtle opacity) rather than drop shadows or neon glow effects. The code editor sits in the deepest recessed layer (`surface-container-lowest`), cards and panels sit on `surface-container-low` or `surface-container`, and interactive hover states step up to `surface-container-high`.

## Shapes

Corners are crisp and technical—never overly pill-heavy for containers, while status badges and compact chips use full pill radii for instant scannability. Nested elements step their radius down by one tier relative to their parent container.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 10px
  lg: 12px
  xl: 16px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp, deterministic, and understated. Interactive state changes (button presses, tab switches, row hovers) resolve within `120ms`. Panel transitions and drawers enter with an ease-out curve (`200ms`) and exit slightly faster (`150ms`). All animations respect `prefers-reduced-motion` and animate only `opacity`, `transform`, and color.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Direct, technical, and verifiable. Avoid marketing buzzwords; state exact findings, realm paths, and verification hashes.
- **Capitalisation:** Sentence case for headings, labels, and table headers; exact casing for `.gno` file extensions, `gno.land/r/...` realm paths, and severity levels (`Critical`, `High`, `Medium`, `Low`).
- **Action Labels:** Verb-first action labels (`Start Analysis`, `Upload .gno File`, `View Report`, `Copy Fingerprint`).
- **Metrics & Timestamps:** Always use `tabular-nums` for vulnerability counts, block heights, dates, and SHA-256 fingerprints.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
