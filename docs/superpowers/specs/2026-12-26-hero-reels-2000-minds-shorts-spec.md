# Spec: 5-Reel Split-Screen Fair-Use Hero Slider, 2,000-Minds Cited Debate Engine & 60s 9:16 Biography Shorts (`UTP-4`)

## 1. Objectives

1. **Hero Video Background Slider (`<HeroVideoReelSlider />` on `/`):**
   - Replace decorative 3D `<HeroCanvas />` with a 5-chapter asymmetric split-screen civic briefing slider adhering strictly to `DESIGN.md` civic glass-teal CSS variables.
   - **Reel 01:** Walkthrough of how to use Uniting the People (*Compare Independent Sides → Verify Fact Rigor → Vote by Cohort → Simulate 2,000-Mind Debates*).
   - **Reels 02–05:** Most consequential last-30-days humanity topics (*AI Compute vs. Baseload Grid*, *Ukraine · Russia Ceasefire & Frozen Reserves*, *Palestine · Israel · Iran Ceasefire, Aid Audits & IAEA Safeguards*, *Cost of Living, Sovereign Debt & Multipolar Trade*).
   - **Dual Fair-Use Architecture (`17 U.S.C. § 107`):**
     - Split-screen transformative commentary pairing UtP Civic Host (`civic-host-anchor.jpg` + live waveform + burned-in captions) with brief `4s` fair-use source excerpts/stills and structured primary record cards.
     - One-click **Fair-Use Timestamped Source Clips** modal embedding official privacy-enhanced `youtube-nocookie.com/embed/<id>?start=...&end=...` clips from *Lex Fridman*, *Dwarkesh Patel (Terence Tao)*, *All-In*, *Breaking Points*, *Firstpost*, *UnHerd*, and *CaspianReport*.
2. **2,000-Minds Avatar & Cited AI Debate Engine (`/minds`):**
   - Deterministic strongly-typed catalog (`src/data/mindsRosterData.ts`, `src/lib/minds/catalog.ts`) of **1,000 real Historical Most Influential Figures** + **1,000 real Contemporary Foremost Experts** across 8 disciplines.
   - Recreated high-contrast portrait avatars (`/api/minds/avatar?slug=...` + Nano Banana painterly portraits for flagship biographies).
   - Mandatory **`AI Simulation Grounded in Published Works — Not a Personal or Live Endorsement`** disclosure on every profile and simulated exchange (`/api/minds/debate`).
3. **1-Minute (`60.0s`, `9:16` `720×1280`) Painterly Chiaroscuro Biography Shorts (`scripts/video/render-biography-short.mjs`):**
   - Modeled on painterly chiaroscuro vertical explainer Shorts (`https://youtube.com/shorts/FFwbv8xdfZQ`): deep-indigo & warm golden-hour oil/ink panels, 8 chapter camera compositions, hand-drawn Canvas 2D motifs, golden dust particles, centered single-sentence lower-third captions, and `-14 LUFS` ambient piano/drone score + narration.
   - Supports `--slug <any-historical-1000-slug>` and ships 3 verified 60-second MP4s (`nikola-tesla-60s.mp4`, `mahatma-gandhi-60s.mp4`, `nelson-mandela-60s.mp4`) playable directly in `/minds`.

## 2. Verification Gates

- `ffprobe` stream audit on all 5 Hero Reels (`1280×720`, `15.00s`, H.264 + AAC) and all 3 Biography Shorts (`720×1280`, `60.00s`, H.264 + AAC).
- `npm run ci:fast` (standards check, ESLint, `tsc --noEmit`, Vitest web suites, 240 Hardhat contract tests).
- Production `next build` + Playwright headless verification of `/` and `/minds` on `:3012` with `0` `pageerror` events.
