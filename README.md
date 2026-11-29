# Open Captions

Free, open-source AI captions in your browser. Transcribe, style, and export animated word-by-word captions. Your video never leaves your device.

**Live demo:** https://raqami-sa.github.io/open-captions/

> Status: Phase 2 done (caption editor with live preview, undo/redo, autosave). See [docs/STUDY.md](docs/STUDY.md) and [docs/PLAN.md](docs/PLAN.md).

## Features
- [x] Local Whisper transcription (WebGPU, with CPU fallback), word-level timestamps
- [x] Language selector with auto-detect
- [x] Caption editor: fix words, split and merge lines, timeline, live preview
- [x] Undo/redo (Ctrl+Z / Ctrl+Y) and autosave in the browser
- [ ] Word-level animated styles: highlight, pop, karaoke
- [ ] First-class Arabic and RTL rendering
- [ ] Export MP4, SRT, VTT, ASS
- No account, no watermark, no length limit

## Development
```
npm install
npm run dev
```

## Roadmap
See [docs/PLAN.md](docs/PLAN.md).

## Contributing
Contributions are welcome, especially translations and caption styles.

## License
MIT

---

## نبذة بالعربي
أداة مجانية ومفتوحة المصدر لتوليد كابشن متحرك كلمة بكلمة داخل المتصفح، بدون رفع الفيديو لأي خادم، مع دعم كامل للعربية والكتابة من اليمين لليسار. المرحلة الأولى (التفريغ الصوتي المحلي بتوقيت كل كلمة) اكتملت.
