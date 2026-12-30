# Failoria — Project & Design Guidelines

## 1. Tech Stack & Infrastructure
- **Backend:** Laravel (PHP), Laravel Sanctum (API auth), Laravel Reverb (WebSockets on `127.0.0.1:8080`, proxied via Nginx `/app`).
- **Frontend:** React, Vite, `animejs`, `lucide-react`.
- **Domains:**
  - `https://failoria.sbs` — public game portal (visual novel / fantasy RPG).
  - `https://admin.failoria.sbs` — utilitarian admin dashboard.
  - `https://api.failoria.sbs` — API endpoints (CORS & Sanctum stateful domains configured for `.failoria.sbs`).
- **Locales:** Українська (`uk`), Русский (`ru`), English (`en`).

## 2. Visual & UI Rules
- **Style:** Solid, clean dark UI inspired by the game's fantasy interface.
- **No heavy UI frameworks:** Do NOT install MUI, Chakra, Ant Design, Bootstrap, etc. Build lightweight custom React components using CSS variables from `resources/css/tokens.css`.
- **No glassmorphism:** Avoid `backdrop-filter: blur()` and heavy drop shadows on web surfaces. Use solid backgrounds with crisp `1px` borders.
- **Icons:** Use `lucide-react` exclusively.
- **Animations:** Use `animejs` for subtle entrance/hover micro-interactions.

## 3. Color Palette (from `resources/css/tokens.css`)
- Background: `#0E1022` (Night Indigo)
- Surface / Cards: `#171933`
- Elevated / Hover / Inputs: `#212447`
- Primary Accent: `#D9B86C` (Antique Gold — headings, primary borders, CTA)
- Secondary Accent: `#56CCF2` (Crystal Cyan — links, diamond dividers `◆`, active states)
- Danger / Alert: `#E84A6F` (Carmine)
- Text Primary: `#F3F2EC`
- Text Muted: `#9A9BB8`
- Border Subtle: `rgba(217, 184, 108, 0.28)`

## 4. Typography & Surface Split
- **Public Portal (`failoria.sbs`):**
  - Headings & Brand: `Cormorant Garamond`, serif (Cyrillic supported).
  - Body & UI: `Manrope`, sans-serif.
  - Layout: Full-bleed Hero section with left dark gradient over the game banner, followed by modular sections (Characters, News, Mods, Download/Play, Language switcher). Subtle `1px` gold borders and `◆` accents.
- **Admin Panel (`admin.failoria.sbs`):**
  - Font: `Manrope`, sans-serif only (no serif decorative headings).
  - Layout: Compact, high-density tables, sidebar navigation, mobile-friendly controls, clear status badges (cyan/gold/carmine).

## 5. Build & Permissions
- After frontend changes, run `npm run build`.
- Keep `storage/` and `bootstrap/cache/` owned by `www-data:www-data`.
