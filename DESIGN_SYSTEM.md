# MarketPulse AI: Design System Specification

## Brand Identity
- **Name**: MarketPulse AI
- **Tagline**: *See the signal. Understand the market.*
- **Direction**: Financial terminal meets financial newspaper. Flat surfaces, 1px hairline rules, tight 4 to 8px radii, strong serif/mono size contrast, generous whitespace, and a visible 12-column grid rhythm. Zero glass blur, zero glow shadows, zero gradient borders or gradient text.

## Colour Tokens
### Dark Theme (Default: Warm Charcoal)
- Canvas (`--bg-canvas`): `#141311`
- Navigation Rail / Alternate Band (`--bg-rail`): `#1A1815`
- Panel Surface (`--bg-surface`): `#201E1A`
- Elevated Surface (`--bg-elevated`): `#282520`
- Hover Surface (`--bg-hover`): `#312D27`
- Subtle Hairline Border (`--border-hairline`): `rgba(244, 239, 229, 0.12)`
- Primary Text (`--text-primary`): `#F4EFE5`
- Secondary Text (`--text-secondary`): `#C6BEB0`
- Muted Text (`--text-muted`): `#9D9587` (AA contrast on dark surfaces)

### Light Theme (Warm Off-White Paper)
- Canvas (`--bg-canvas`): `#F6F3EC`
- Navigation Rail / Alternate Band (`--bg-rail`): `#EFECE3`
- Panel Surface (`--bg-surface`): `#FCFBF7`
- Elevated Surface (`--bg-elevated`): `#EBE6DA`
- Hover Surface (`--bg-hover`): `#E2DCCE`
- Subtle Hairline Border (`--border-hairline`): `rgba(28, 25, 21, 0.14)`
- Primary Text (`--text-primary`): `#1C1915`
- Secondary Text (`--text-secondary`): `#474139`
- Muted Text (`--text-muted`): `#635B50` (AA contrast on paper surfaces)

### Semantic Accents
- **Blue (`#1D4ED8` / `#2563EB` light; `#3B82F6` / `#60A5FA` dark)**: Navigation active rule, interactive controls, selected instruments, and primary historical price series.
- **Pink (`#A91E73` light; `#EC72C5` dark)**: Strictly reserved for AI forecast layers, model insight annotations, divergence markers, and Signal Sweep highlights. Never used for ordinary market up/down returns.
- **Cyan (`#0E7490` light; `#4CC9D6` dark)**: Secondary analytical overlays and technical levels.
- **Gold (`--brand-gold`: `#9A7420` light; `#D9B15C` dark; hover/bright `#E8C773`)**: Restrained brand highlight only (~5% of surface). Used strictly for numbered section markers (`01`, `02`, `03`, `04`), short hairline rules under section titles, primary CTA border/underline accent, the `"Top match"` badge and `#1` rank indicator in StockMatch, key landing stat highlights, and the active nav indicator dot (always paired with the blue active bar/icon so gold is never the only signal). Clearly distinct from Amber (`#F59E0B`) used for risk and model disagreement. Never used for market up/down movement, AI forecast layers, gradients, glows, or large backgrounds.
- **Market Movement (Always paired with directional icon or sign)**: Emerald Green (`#047857` light / `#10B981` dark) for gains, Crimson Red (`#B91C1C` light / `#EF4444` dark) for declines, Amber (`#B45309` light / `#F59E0B` dark) for elevated risk and model disagreement.

## Typography
- Display Headlines: `'Fraunces'`, Georgia, `'Times New Roman'`, serif (`opsz`, weights 400 to 700)
- UI & Body Prose: `'Hanken Grotesk'`, system-ui, `-apple-system`, sans-serif (weights 400 to 700)
- Financial Numbers, Tickers & Editorial Indexes: `'IBM Plex Mono'`, ui-monospace, monospace (`tabular-nums`)

## Layout & Surface Rules
- Radii: 4px (`rounded`), 6px (`rounded-md`), 8px (`rounded-lg`) maximum for panels and controls.
- Elevation: Flat surfaces separated by 1px hairline borders and surface tone shifts; no `backdrop-blur`, no `shadow-2xl`, no glow effects.
- Metadata: Unboxed inline text with typographic separators (`·`, `/`), not stacked pill capsules above headings.
- Copy: Plain, specific, verifiable numbers (counts, horizons, data sources). No em dashes.
