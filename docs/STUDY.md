# Study: Open Captions

An open-source, browser-based AI caption studio. The video never leaves the user's device.

## 1. Problem
Animated word-by-word captions (the TikTok/Reels style) are now standard in short videos. The tools that do this well (Submagic, Kapwing, Descript, VEED) charge a monthly subscription, limit export length, add watermarks on the free tier, and upload the user's video to their servers.

## 2. Existing alternatives (verify before launch)
| Tool | Type | Gap |
|---|---|---|
| Submagic, Kapwing, VEED, Descript | Paid SaaS | Subscription, upload, watermark, limits |
| CapCut | Free, closed | Closed, account required, weak Arabic styling |
| Subtitle Edit, Aegisub | Open source, desktop | Dated UI, no animated word-level styles |
| Buzz, whisper-web demos | Open source, transcription only | No styling, no video export |

**Open gap:** a free, private tool that does the whole chain (transcribe, edit, style, export video) with strong RTL/Arabic support.

## 3. Value proposition
1. 100% local: Whisper runs in the browser (WebGPU, with WASM fallback).
2. No account, no watermark, no length limit.
3. Word-level animated styles (highlight, pop, karaoke).
4. First-class Arabic and RTL, plus 90+ Whisper languages.
5. Export MP4 and also SRT/VTT/ASS.

## 4. Target users
Short-form creators, educators, podcasters, and journalists, especially those who do not use English as their main language.

## 5. Technical decisions
| Area | Choice | Reason |
|---|---|---|
| App | Vite + React + TypeScript | Fast to build, easy for contributors |
| Transcription | `@huggingface/transformers` (Whisper, word timestamps, WebGPU) | Runs locally, no server |
| Rendering | Canvas 2D | The browser shapes Arabic text correctly; ffmpeg + libass is risky for Arabic shaping |
| Encoding | WebCodecs + MP4 muxer, ffmpeg.wasm as fallback | Fast, no server |
| i18n | i18next, with `dir="rtl"` support | Arabic UI from day one |
| Hosting | GitHub Pages / Cloudflare Pages | Free, static |
| License | MIT | Lowest barrier to adoption |

## 6. Risks
- Large model download on first run: show progress, cache it, offer a small model by default.
- Browsers without WebGPU: WASM fallback is slower, so warn the user.
- Long videos on mobile: limit memory use and process in chunks.
- Competition: win on Arabic quality, privacy, and polish.

## 7. Success metrics
- GitHub stars, weekly active users (privacy-friendly analytics only), languages used, issues and PRs from outside contributors.
- Anthropic's Claude for Open Source program asks for an active public project; check the official page for current thresholds before applying.
