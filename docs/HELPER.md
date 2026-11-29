# Local helper (optional): transcribe YouTube, X and other links

Browsers are not allowed to download videos from YouTube, X and most sites, so the web page cannot do it alone. The helper is a small program that runs **on your own computer**, downloads the link with [yt-dlp](https://github.com/yt-dlp/yt-dlp), and hands the file to the Open Captions page. No third-party server is involved, and nothing is uploaded anywhere.

You do not need it for local files, direct media links, or the **Tab audio** option.

## Set up
1. Install **Node.js 18 or newer**: https://nodejs.org
2. Install **yt-dlp** and make sure `yt-dlp --version` works in a terminal.
   - Windows: `winget install yt-dlp.yt-dlp`
   - macOS: `brew install yt-dlp`
   - Linux: see the yt-dlp install guide.
3. Download [`helper/open-captions-helper.mjs`](../helper/open-captions-helper.mjs) (or clone this repository) and run:
   ```
   node helper/open-captions-helper.mjs
   ```
4. Leave that terminal open, open the app, choose **Link**, paste the link and press **Get file**. The app detects the helper automatically.

Stop the helper with Ctrl+C when you are done.

## Safety
- It listens on `127.0.0.1` only, so other computers on your network cannot reach it.
- It only answers requests from the Open Captions site (`https://raqami-sa.github.io`) and local development addresses. Add another origin with `ALLOW_ORIGIN=https://example.com`.
- It only accepts `http` and `https` links, never runs a shell, and deletes each download after sending it.
- Chrome may ask permission to let the page connect to a program on your computer. Allow it for the Open Captions site.

## Options (environment variables)
| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `8787` | Port to listen on (the app expects 8787) |
| `YTDLP_PATH` | `yt-dlp` | Path to yt-dlp |
| `MAX_FILESIZE` | `600M` | Largest download allowed |
| `ALLOW_ORIGIN` | none | Extra allowed page origins, comma separated |

## Notes
- Videos are downloaded at up to 720p as a single file, so ffmpeg is not required.
- Only download content you have the right to use, and follow each site's terms of service.
- Sites change often. If a link stops working, update yt-dlp (`yt-dlp -U`).
