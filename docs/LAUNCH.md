# Launch Plan: Open Captions

Goal: get the first real users and feedback, then grow stars and contributors from that. Nothing here is posted automatically; each post is yours to send.

## 0. Reality check
- **Stars are not guaranteed.** A good launch can bring hundreds; reaching thousands usually takes months of fixes and word of mouth.
- **Anthropic's Claude for Open Source program** does not run on star counts. Its official page lists dependency-based thresholds (500+ dependent repos, 100+ dependent packages, or 200,000+ combined monthly downloads on registries like npm and PyPI) and a discretionary "Ecosystem Impact" track. A web app that people use through a URL does not collect dependents. Check the current terms before applying: https://claude.com/open-source-max and https://www.anthropic.com/claude-for-oss-terms
- To build dependents over time, publish the reusable parts as npm packages (see section 7).

## 1. Before you post (do these first)
- [ ] Test with **real Arabic speech** (a 1-2 minute clip) and fix anything wrong. This is the main selling point, so it must be good.
- [ ] Test an English clip and one more language you can judge.
- [ ] Try the live site on a second computer and in Edge. Note any problem in the README "Browser support" section.
- [ ] Record a **30-45 second screen video** (upload file, transcribe, pick style, export). Without audio is fine.
- [ ] Add a **social preview image** (1280x640): repo Settings > Social preview. It controls how the link looks on X, Reddit and Slack.
- [ ] Create a release `v0.1.0` with short notes.
- [ ] Enable **Discussions** and add 3-5 issues labelled `good first issue` (for example: add a language, add a caption style, test on Firefox).
- [ ] Pin the live demo link at the top of the README (done) and add the repo "About" text (done).
- [ ] Read each community's rules about self-promotion before posting.

## 2. Timeline
| When | What |
|---|---|
| Day -3 to -1 | Finish section 1. Ask 3-5 friends to try it and report problems. |
| Day 0, Tue-Thu, about 8-10 AM US Eastern | Post **Show HN**. Stay online for the first 3 hours and answer every comment. |
| Day 0, same day | Post on X (English thread). |
| Day 1 | Reddit: one subreddit per day, never the same text twice. |
| Day 1-2 | Arabic communities (section 4). |
| Day 3-14 | Ship fixes from feedback, reply to every issue within 24 hours, post a short "what changed" update. |

## 3. Posts (English)

### Show HN
**Title:** `Show HN: Open Captions – private AI captions in the browser, Arabic/RTL support`

**Link:** the live demo (not the repo), so people can try it immediately.

**First comment:**
> I make short videos and wanted animated word-by-word captions without uploading my footage to a paid service. Open Captions runs Whisper in your browser (WebGPU, CPU fallback), lets you fix the transcript, pick a style (highlight, pop, karaoke, boxed) and exports an MP4 with captions burned in, plus SRT/VTT/ASS. Nothing is uploaded; the only download is the Whisper model on first use, which the browser caches.
>
> I put extra work into Arabic and right-to-left text, which most caption tools render badly (letters not joined, wrong word order). Captions are drawn on a canvas so the browser's own text engine shapes them, and the same renderer produces the preview and the export.
>
> Limits: it works best in current Chrome or Edge (WebGPU + WebCodecs). I have not tested Firefox or Safari yet, and very long videos can use a lot of memory. Feedback on transcription quality in your language is very welcome.
>
> Code (MIT): https://github.com/raqami-sa/open-captions

### X / Twitter thread
1. `I built Open Captions: free, open-source AI captions that run entirely in your browser. No upload, no watermark, no account. [demo GIF]`
2. `Whisper runs locally (WebGPU). Fix the words, pick a style, export an MP4 with animated word-by-word captions, or SRT/VTT/ASS.`
3. `Arabic and RTL text is drawn properly: joined letters, correct order, bundled fonts (Cairo, Tajawal, Almarai).`
4. `Try it: https://raqami-sa.github.io/open-captions/  Code (MIT): https://github.com/raqami-sa/open-captions  Feedback and translations welcome.`

### Reddit (adapt each time, follow the subreddit's rules)
Suggested order: r/SideProject, r/opensource, r/videoediting or r/NewTubers (check whether self-promotion is allowed), r/webdev (use a "Showoff Saturday" thread if required).

> **Title:** I made a free open-source alternative to paid caption tools that runs 100% in your browser
>
> Body: what it does (3 bullets), the demo GIF, the live link, one honest limitation (Chrome/Edge recommended), and a direct question such as "Which language should I test next?"

## 4. Posts (Arabic)
> **أطلقت أداة مجانية ومفتوحة المصدر لإضافة كابشن متحرك للفيديو، تعمل كلها داخل المتصفح.**
>
> بدون رفع الفيديو لأي موقع، بدون حساب وبدون علامة مائية. تفرّغ الصوت بـ Whisper على جهازك، تعدّل الكلمات، تختار نمطاً (تمييز الكلمة، كاريوكي، بوب…) وتصدّر MP4 أو SRT أو VTT.
>
> اشتغلت بشكل خاص على جودة الخط العربي واتجاه الكتابة من اليمين لليسار.
> جرّبها: https://raqami-sa.github.io/open-captions/
> الكود مفتوح: https://github.com/raqami-sa/open-captions
>
> أحتاج ملاحظاتكم، خصوصاً على دقة التفريغ للهجات العربية.

Where: your account on X, LinkedIn, Arabic developer and creator groups you already belong to (Telegram, Discord, Facebook). Read each group's rules first.

## 5. Reply templates
- **How is it different from CapCut or Submagic?** "Those upload your video and many limit or watermark the free tier. This runs locally, is MIT licensed, and focuses on Arabic/RTL."
- **Is anything uploaded?** "No. The only network download is the Whisper model on first use (cached afterwards). The code is open so you can check."
- **It is slow.** "Without WebGPU it falls back to the CPU. Try Chrome or Edge, and the Tiny or Base model."
- **Does it work on mobile?** "Not tested yet. Desktop Chrome or Edge is recommended."
- **Dialect accuracy?** "Whisper handles Arabic but dialects vary. The editor exists so you can fix words quickly. Examples that fail are very useful as issues."
- **Will you add X?** "Thanks, I opened an issue to track it." (Then actually open it.)

## 6. Metrics to watch
- Live demo visits (GitHub Pages has no analytics; use the repo's Insights > Traffic).
- Stars, forks, issues opened by other people, first outside pull request.
- Languages people report using.
- Do not add analytics that touch user files; it would contradict the privacy promise.

## 7. After launch: build dependents (long term)
The reusable parts can become npm packages that other projects install, which is what dependency-based programs measure:
- `captions-core`: word grouping, line editing, SRT/VTT/ASS exporters.
- `caption-renderer`: the canvas renderer with Arabic/RTL support and the five styles.
Only do this if people ask for it; it adds maintenance work.
