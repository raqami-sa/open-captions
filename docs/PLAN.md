# Build Plan: Open Captions

Goal: public MVP in about 3 weeks, launched on GitHub with a live demo.

## Phase 0: Setup (day 1)
1. Vite + React + TypeScript project, ESLint, Prettier.
2. GitHub Actions: lint, build, deploy to GitHub Pages.
3. README, LICENSE (MIT), CONTRIBUTING, issue templates.
Check: `npm run build` passes and the site deploys.

## Phase 1: Transcription (days 2-5)
1. Upload video/audio, extract audio with Web Audio.
2. Whisper in a Web Worker with word timestamps and progress bar.
3. Language selector with auto-detect.
Check: a 1-minute Arabic clip and a 1-minute English clip give usable word timings.

## Phase 2: Caption editor (days 6-9)
1. Transcript editor: fix words, split and merge lines, timeline.
2. Video preview synced with the transcript.
3. Undo/redo, auto-save to IndexedDB.
Check: edits update the preview instantly.

## Phase 3: Styles and render (days 10-15)
1. Canvas renderer with 5 styles: Classic, Word Highlight, Pop, Karaoke, Boxed.
2. Font, color, position, 9:16 / 1:1 / 16:9 safe areas.
3. Correct RTL shaping for Arabic, with 3 bundled Arabic-friendly fonts.
4. Export MP4 (WebCodecs) with original audio; export SRT/VTT/ASS.
Check: exported Arabic caption matches the preview exactly; plays in common players.

## Phase 4: Polish (days 16-19)
1. Interface languages: Arabic, English first; translation files for contributors.
2. Model cache and progress UX, WASM fallback, error messages.
3. Demo video (30 seconds) and screenshots for the README.
Check: works on current Chrome and Edge; tested on a mid-range laptop.

## Phase 5: Launch (days 20-21)
1. Publish repo and live demo.
2. Posts: Hacker News (Show HN), Reddit (r/opensource, r/SideProject, r/videoediting), X, Arabic dev communities.
3. Respond to issues within 24 hours for the first two weeks.
4. Apply to Claude for Open Source when the project meets the current criteria.

## After MVP
Translate captions, emoji/sticker overlays, batch export, silence removal, plugin styles.

### Transcribe from a link (no upload)
Requested feature: paste a YouTube / X link and get captions without uploading a file.
A static browser app cannot download those videos (CORS, and the platforms block it), so it needs one of:
1. **Direct media links** (`.mp4`, `.mp3`, `.webm`) fetched in the browser. Works only when the host sends CORS headers.
2. **Tab / system audio capture** (`getDisplayMedia`): play the video in another tab and capture its audio locally. No download, no server.
3. **Optional local helper** (`yt-dlp` behind a small localhost server the user runs themselves). Keeps files on the user's machine. Only for content the user has the right to use; subject to each platform's terms.
A public hosted downloader is out of scope: it is costly, breaks the "nothing leaves your device" promise and carries legal risk.

## Rule for each phase
Do not start the next phase until the check passes.
