# Open Captions

Free, open-source AI captions in your browser. Transcribe with Whisper, edit, style, and export animated word-by-word captions. **Your video never leaves your device.**

**Live demo:** https://raqami-sa.github.io/open-captions/

<p align="center">
  <img src="docs/images/demo.gif" alt="Exported 9:16 video with animated word-by-word captions" width="220">
</p>

| English interface | واجهة عربية (RTL) |
|---|---|
| ![Editor with live caption preview](docs/images/editor-en.jpg) | ![Arabic interface](docs/images/editor-ar.jpg) |

## Features
- **Local transcription:** Whisper runs in your browser (WebGPU, with a slower CPU fallback). No account, no upload, no watermark, no length limit.
- **90+ spoken languages** supported by Whisper, with auto-detect. Four model sizes; for Arabic use **Large v3 Turbo** (selected automatically when you choose Arabic). See [Accuracy](#accuracy).
- **Framing:** fill the frame (drag and zoom to choose what is visible) or show the whole video over a blurred background. Useful for tab recordings with page borders.
- **Caption editor:** fix words, split and merge lines, timeline, live preview, undo/redo (Ctrl+Z / Ctrl+Y), autosave on your device.
- **5 caption styles:** classic, word highlight, pop, karaoke, boxed.
- **Arabic and right-to-left text** drawn correctly (letter shaping and word order), with 3 bundled fonts: Cairo, Tajawal, Almarai.
- **Formats:** 9:16, 1:1, 16:9, with a safe-area guide for Reels, TikTok and Shorts.
- **Export:** MP4 with captions burned in (encoded in the browser), plus SRT, VTT and ASS (with word-level karaoke timing).
- **Three ways to add media:** a local file, a **link**, or the **audio of another browser tab**. Direct media links work in the browser alone; YouTube, X and similar links need the optional [local helper](docs/HELPER.md) (runs on your computer with yt-dlp, no third-party server). Use only content you have the right to use.
- **Interface:** English and Arabic. [Add your language](CONTRIBUTING.md#add-or-improve-a-language) with one JSON file.

## Browser support
Chrome and Edge (current versions) are recommended: they have WebGPU for fast transcription and WebCodecs for MP4 export. It was developed and tested in a Chromium browser. Firefox and Safari have not been tested; without WebGPU transcription falls back to the CPU and is slower.

## Accuracy
Arabic transcription depends heavily on the model size. Measured here as word error rate (lower is better) on 8 clean, read Arabic clips (Egyptian Arabic, FLEURS validation set, about 86 seconds), in a Chromium browser with WebGPU:

| Model | Word error rate | Download |
|---|---|---|
| Base | 51% | about 120 MB |
| Small | 26% | about 590 MB |
| Large v3 Turbo | 11% | about 760 MB |

Real videos with dialect, background music or noise will score worse than clean read speech, and this is a small test, so treat the numbers as a guide to the differences between models. Large v3 Turbo needs WebGPU; without it the app uses Small. The editor is there to fix the remaining mistakes quickly.

## How your data is handled
Files are processed in your browser. The only network requests are the app itself and the Whisper model download from Hugging Face on first use; the model is then cached by your browser. If you paste a link, the browser (or your local helper) downloads that link directly; nothing goes through a server of ours. Your last project (file and captions) is kept in your browser's storage so a reload does not lose work. "Start over" deletes it.

## Development
```
npm install
npm run dev
npm run lint
npm run build
```
Stack: Vite, React, TypeScript, [transformers.js](https://github.com/huggingface/transformers.js) (Whisper), [mediabunny](https://github.com/Vanilagy/mediabunny) (MP4 encoding).

## Roadmap
- [x] Local transcription with word timestamps
- [x] Caption editor, styles, Arabic/RTL rendering, exports
- [x] Transcribe from a link: direct media links, tab audio capture, optional local helper
- [ ] Test tab audio capture and the helper on more browsers and operating systems
- [ ] Caption translation, emoji and sticker overlays, batch export, silence removal

See [docs/STUDY.md](docs/STUDY.md) for the market study and [docs/PLAN.md](docs/PLAN.md) for the build plan.

## Contributing
Contributions are welcome, especially translations, caption styles and testing on other browsers. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License
MIT

---

## نبذة بالعربي
أداة مجانية ومفتوحة المصدر لتفريغ الصوت وتوليد كابشن متحرك كلمة بكلمة داخل المتصفح، **بدون رفع الفيديو لأي خادم**. تدعم العربية والكتابة من اليمين لليسار في الرسم والواجهة، وتصدّر MP4 وSRT وVTT وASS. المشاركة والترجمة إلى لغات أخرى مرحّب بها.
