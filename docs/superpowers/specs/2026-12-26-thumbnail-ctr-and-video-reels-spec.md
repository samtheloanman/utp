# Podcast-CTR Thumbnail Engine, Hero Fair-Use Video Reels & 60s Biography Shorts — Stack Scout & Expert Research Brief

Date: 2026-12-26 · Skills Applied: `stack-scout`, `expert-research`, `stitch-design-taste`, `pro-ai-video-director`, `motion-reel`, `hand-drawn-canvas-animation`, `youtube/thumbnail`

## 1. Decision Question
For UTP (`Next.js 15.5.29` on Vercel + Supabase Postgres, strict zero-unapproved-dependency lockfile rule), how do we:
1. Recreate and relevance-verify high-CTR `16:9` (`1280×720`) thumbnails for every Regional Topic and News Post from source media;
2. Replace the fragile Three.js `HeroCanvas` HDR fetch with a 5-reel split-screen Fair-Use (`17 U.S.C. § 107`) video slider; and
3. Produce 1-minute (`60s`, `9:16`) painterly storybook biography Shorts (`YogaPal` aesthetic) across the Top 1,000 Most Influential Historical Minds?

## 2. Stack Scout Vetting Table

| Capability | Candidate | Fit & Health | Cost to Adopt / Remove | Verdict |
|---|---|---|---|---|
| Programmatic 1280×720 CTR Thumbnails | **`next/og` (`ImageResponse` / Vercel `satori`)** | Built into `next@15.5.29` (already in `package.json`), MIT, first-party Vercel, proven in `opengraph-image.tsx` | **0 new deps**, native App Router route `/api/news/thumbnail` | **ADOPT** |
| External Node Canvas / Sharp CLI | `canvas` / `puppeteer` runtime dep | Native C++ binaries bloat Vercel serverless >50MB | High serverless friction | **SKIP** |
| Deterministic 16:9 & 9:16 MP4 Video + Audio Mastering | **Installed `motion-reel` + `hand-drawn-canvas-animation` + `ffmpeg` + `image-generator` (Nano Banana)** | Local deterministic Canvas 2D + Playwright + two-pass FFmpeg `loudnorm=I=-14:TP=-1.0:LRA=6` (`-movflags +faststart`), 0 runtime npm deps | **0 runtime deps**, outputs pure H.264/AAC `.mp4` assets | **ADOPT** |

## 3. Expert-Research Thumbnail CTR Practices (Confidence-Graded)

| Practice | Why It Works | Source | Confidence |
|---|---|---|---|
| **Information-Split Rule** (1–3 word visual hook, never repeating the title) | Maximizes cognitive intake in `<1s` browse scan; avoids wasting one of two persuasion surfaces | YouTube Creator Academy; *Diary of a CEO* / *Johnny Harris* CTR benchmarks (`thumbnail-ctr-guide.md`) | **High** |
| **3-Element Cap** (Focal source frame/emblem + Bold 1–3 word hook + Region/Fact pill, 30–40% negative space) | Prevents cognitive overload when shrunk to mobile feed dimensions | vidIQ / Focus Digital 2025 CTR study; *Lex Fridman* & *Breaking Points* layouts | **High** |
| **`168×94px` Mobile Legibility Gate** | 70%+ of impressions occur on mobile feeds; `104px` display type on `1280×720` remains readable at `168×94` | YouTube Mobile Feed Spec (`thumbnail.md`) | **High** |
| **Source-Media Relevance Verification** | Rejects 1×1 tracking pixels, ad beacons, generic favicons/logos, and non-HTTP schemes before compositing | OWASP SSRF/Content Hygiene + Google AI Clickbait/Relevance Enforcement (`[2025]`) | **High** |
