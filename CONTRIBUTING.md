# Contributing

Thanks for helping! Open Captions runs entirely in the browser, so there is no server to set up.

## Run it locally
```
npm install
npm run dev
```
Before opening a pull request:
```
npm run lint
npm run build
```

## Add or improve a language
The interface text lives in [`src/i18n`](src/i18n).
1. Copy `en.json` to `<code>.json` (for example `fr.json`) and translate the values. Keep `{placeholders}` as they are.
2. Import it in `src/i18n/messages.ts` and add one line to `LOCALES` (set `dir` to `rtl` for right-to-left languages).
3. Run `npm run build`. TypeScript fails if a key is missing.

Spoken-language support comes from Whisper, so no change is needed for transcription.

## Add a caption style
Styles are drawn in [`src/lib/renderer.ts`](src/lib/renderer.ts). The same function renders the live preview and the exported video, so a new style appears in both. Add the id to `Preset` in `src/lib/style.ts`, a name under `preset.<id>` in each locale file, and a `case` in `drawWord`.

## Reporting bugs
Please include your browser and version, whether WebGPU is available (`navigator.gpu`), the file type, and the message under "Details" if one is shown.

## Principles
- Nothing is uploaded: no analytics on user files, no servers for processing.
- Arabic and right-to-left text must keep working. Test it when you touch rendering.
- Keep it simple and fast to load.
