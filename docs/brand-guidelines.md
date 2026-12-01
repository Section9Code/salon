# Brand Guidelines v1.1 — Salon Manager

> Last updated: 2026-12-01
> Status: Draft

## Quick Reference

| Element | Value |
|---------|-------|
| Theme | Fresh Blowout — light, cheerful, calm |
| Primary Color | #D6336C |
| Secondary Color | #7048E8 |
| Accent Color | #12B886 |
| Primary Font | Nunito |
| Voice | Friendly, Upbeat, Clear |

**Concept:** The salon floor is busy and noisy. The app should feel like the calm, happy front desk: a faint blush page, soft pastel tints, one confident pink for actions, and big, obvious controls. A student who has never used it should book a customer in under a minute.

---

## 1. Color Palette

### Primary Colors

| Name | Hex | RGB | Usage |
|------|-----|-----|-------|
| Petal Pink | #D6336C | rgb(214,51,108) | Primary buttons, active nav, selected slot |
| Petal Pink Dark | #A61E4D | rgb(166,30,77) | Hover, links and pink text on light tints |
| Petal Pink Light | #FFE3EC | rgb(255,227,236) | Selected rows, chips, today highlight |

### Secondary Colors

| Name | Hex | RGB | Usage |
|------|-----|-----|-------|
| Lavender | #7048E8 | rgb(112,72,232) | Secondary buttons, class/recurring badges |
| Lavender Light | #EEE8FF | rgb(238,232,255) | Recurring-class blocks, info panels |

### Accent Colors

| Name | Hex | RGB | Usage |
|------|-----|-----|-------|
| Mint | #12B886 | rgb(18,184,134) | Decorative only: dots, icons, illustrations |
| Mint Dark | #0B7A5A | rgb(11,122,90) | Mint text, "confirmed" labels |
| Mint Light | #E3FAF2 | rgb(227,250,242) | Free-slot hints, success panels |

### Neutral Palette

| Name | Hex | RGB | Usage |
|------|-----|-----|-------|
| Blush (Background) | #FFF8FA | rgb(255,248,250) | Page background |
| Surface | #FFFFFF | rgb(255,255,255) | Cards, tables, dialogs, toolbar |
| Ink (Text Primary) | #2B2233 | rgb(43,34,51) | Headings, body text |
| Text Muted | #6B6274 | rgb(107,98,116) | Hints, captions, time labels |
| Border | #F0E4E8 | rgb(240,228,232) | Dividers, card and grid lines |

### Semantic Colors

| State | Hex | Usage |
|-------|-----|-------|
| Success | #237032 | Saved, booked |
| Warning | #A65500 | Clashes, double-booking warnings (on #FFF4E5, 4.9:1) |
| Error | #C92A2A | Errors, cancel/delete actions |
| Info | #1971C2 | Informational messages |

### Accessibility

Contrast (WCAG 2.1), checked:

- Ink on Blush 14.5:1 (AAA). Text Muted on Blush 5.5:1 (AA). Petal Pink Dark on Blush 6.9:1, on Petal Pink Light 6.0:1.
- White text on Petal Pink 4.6:1 (AA) — fine for buttons. **Petal Pink as text on Blush is 4.41:1: use Petal Pink Dark for text.**
- Lavender on white 5.6:1 (AA). Mint Dark on white 5.3:1 (AA). Error 5.5:1, Warning 5.4:1.
- Mint (2.5:1) is decorative only — never text, never the only signal. Always pair status colour with a word or icon.
- Light tints (Pink/Lavender/Mint Light) are backgrounds only; put Ink or the matching Dark on them.

---

## 2. Typography

### Font Stack

```css
--font-heading: 'Nunito', system-ui, sans-serif;
--font-body: 'Nunito', system-ui, sans-serif;
```

Nunito's rounded terminals read friendly without being childish, and stay legible at small sizes on the booking grid.

### Type Scale (app UI — keep it compact)

| Element | Size | Weight | Line Height |
|---------|------|--------|-------------|
| Page title (H1) | 28px | 800 | 1.2 |
| Section (H2) | 20px | 700 | 1.3 |
| Card title (H3) | 17px | 700 | 1.35 |
| Body | 16px | 400 | 1.5 |
| Small / table | 14px | 400 | 1.45 |
| Caption / grid labels | 12px | 600 | 1.3 |

### Font Loading

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;800&display=swap" rel="stylesheet">
```

---

## 3. Logo Usage

No logo yet. Until one exists, the wordmark is **"Salon Manager"** in Nunito 800, Ink, with a ✂ or small Petal Pink dot before it. Minimum clear space = the cap height. Never stretch, recolour outside the palette, or place on a busy photo.

---

## 4. Voice & Tone

### Brand Personality

| Trait | Description |
|-------|-------------|
| **Friendly** | Talks like a good receptionist: warm, first names, no jargon |
| **Upbeat** | A little fun — the odd ✨ on success, never in errors |
| **Clear** | Short labels, verbs on buttons, one idea per message |
| **Reassuring** | Mistakes are fixable; say how |

### Voice Chart

| Trait | We Are | We Are Not |
|-------|--------|------------|
| Friendly | Warm, personal | Gushing, over-familiar |
| Upbeat | Light, positive | Silly, emoji-spam |
| Clear | Direct, plain | Technical, wordy |
| Reassuring | Calm, helpful | Blaming, alarming |

### Tone by Context

| Context | Tone | Example |
|---------|------|---------|
| Buttons | Verb first, short | "Book appointment", "Add customer" |
| Empty states | Encouraging | "No bookings today — time for a coffee ☕" |
| Success | Brief, celebratory | "Booked! Sam with Priya at 2:30 ✨" |
| Warnings | Calm, specific | "Priya already has a booking at 2:30. Book anyway?" |
| Errors | Calm, solution-focused | "Couldn't save. Check your connection and try again." |

### Prohibited Terms

| Avoid | Use instead |
|-------|-------------|
| Entity, record, resource | Customer, booking, student |
| Invalid input | Say what's wrong: "Add a phone number" |
| Oops! / Uh oh! | Just state the problem and the fix |
| Seamless, leverage, synergy | Plain words |

---

## 5. Imagery Guidelines

- **Photography:** Bright, natural light; real salon moments (blow-dries, colour bowls, laughter at the mirror). Cream and pastel backgrounds.
- **Illustrations:** Simple flat line art (combs, scissors, hairdryers) in palette colours, 2px stroke, rounded caps.
- **Icons:** Material Symbols *Rounded*, outlined, 24px. Matches Nunito's soft corners.

---

## 6. Design Components

### Buttons

| Type | Background | Text | Border Radius |
|------|------------|------|---------------|
| Primary | #D6336C | #FFFFFF | 9999px (pill) |
| Secondary | #EEE8FF | #7048E8 | 9999px |
| Tertiary | Transparent | #A61E4D | 9999px |
| Danger | Transparent | #C92A2A | 9999px |

Minimum touch target 44×44px — staff tap with busy hands.

### Spacing Scale

| Token | Value | Usage |
|-------|-------|-------|
| xs | 4px | Tight spacing |
| sm | 8px | Compact elements |
| md | 16px | Standard spacing |
| lg | 24px | Section spacing |
| xl | 32px | Large gaps |

### Border Radius

| Element | Radius |
|---------|--------|
| Buttons, chips | 9999px |
| Cards, grid | 16px |
| Inputs | 12px |
| Booking blocks | 8px |
| Dialogs | 24px |

### Shadows

Soft and warm, never grey-heavy: `0 2px 8px rgb(214 51 108 / 0.08)` for cards; `0 8px 24px rgb(43 34 51 / 0.12)` for dialogs.

### Booking Grid Colours

| Block | Background | Border/Text |
|-------|-----------|-------------|
| Existing booking (taken) | #F3EEF1 | #E4DAE0 border, #5E5566 text (6.2:1) |
| Recurring class | #EEE8FF | #7048E8 |
| New selection | rgb(214 51 108 / 0.2) | #D6336C 2px |
| Selection that clashes | #FFF4E5 | #A65500 2px dashed, plus the word "Clash" |
| Today header, just-saved row | #FFE3EC | Ink |

Taken blocks stay neutral so the pink selection is the only pink thing on the grid.

---

## AI Image Generation

### Base Prompt Template

```
Bright, airy hair salon, soft natural daylight, pale blush (#FFF8FA) and blush pink (#FFE3EC) tones with lavender (#7048E8) and mint (#12B886) accents, friendly and cheerful, clean modern interior, shallow depth of field
```

### Style Keywords

| Category | Keywords |
|----------|----------|
| **Lighting** | soft daylight, airy, high-key |
| **Mood** | cheerful, welcoming, relaxed |
| **Composition** | uncluttered, centred subject, negative space |
| **Treatment** | pastel, light, low contrast |
| **Aesthetic** | modern, playful, clean |

### Visual Mood Descriptors

- Fresh blow-dry Saturday morning
- Pastel, sunny, unhurried
- Friendly front desk

### Visual Don'ts

| Avoid | Reason |
|-------|--------|
| Dark, moody salons | Clashes with light brand |
| Neon / saturated gradients | Too loud next to UI pastels |
| Stock "model pose" glamour | We're a friendly college salon |

---

## Changelog

| Version | Date | Changes |
|---------|------|---------|
| 1.0 | 2026-12-01 | Initial guidelines |
| 1.1 | 2026-12-01 | Page background cream to blush; darker warning; neutral taken blocks and a clash state on the booking grid |
