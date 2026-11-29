# TangTu brand assets

The app icon since 0.6.5: **option B, "the last day on the calendar"**, in the Pitch Black palette (owner,
2026-11-29, from five directions; see `docs/SPEC.md` §6.4). The SVGs here are the masters; the PNGs in
`assets/images/` and `public/` are rendered from them.

| File | Use |
|---|---|
| `icon.svg` | Full icon, square tile (iOS, Expo `icon`, Apple touch icon). Rounded tile (`rx="22"`) for web "any" icons and the splash. |
| `mark.svg` | The calendar alone on a clear background (Android adaptive foreground, inside the 66 dp safe circle). |
| `mark-mono.svg` | One colour, for Android themed icons (the system tints it). |
| `icon-small.svg` | Simplified for 16–48 px (favicon): card, header, rings, the last day. |

Colours (Pitch Black): tile `#1F1F1F`, card `#2E2E2E`, header `#C9A35E`, rings `#E6E6E6`, days `#4A4A4A`,
the last day `#E8C27A`.

Sizes rendered: `icon.png` 1024 (full bleed), `android-icon-foreground.png` / `-monochrome.png` 512 (mark at
0.66 scale), `android-icon-background.png` 512 (`#1F1F1F`), `public/icon-192.png` / `icon-512.png` (rounded),
`public/icon-maskable-512.png` (full bleed, mark at 0.84), `public/apple-touch-icon.png` 180 (full bleed),
`favicon.png` 48 (small), `splash-icon.png` 512 (rounded). Render each SVG at that size with any SVG renderer
(a browser screenshot with a transparent background works) and keep the clear corners where noted.
