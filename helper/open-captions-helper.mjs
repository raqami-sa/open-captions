#!/usr/bin/env node
/**
 * Open Captions local helper (optional).
 *
 * Browsers cannot download videos from sites like YouTube or X, so this small program runs
 * on YOUR computer, downloads the link with yt-dlp, and hands the file to the Open Captions
 * page in your browser. Nothing goes through any third-party server.
 *
 * Requirements: Node.js 18+ and yt-dlp (https://github.com/yt-dlp/yt-dlp) on your PATH.
 * Run:          node helper/open-captions-helper.mjs
 *
 * Only download content you have the right to use, and respect each site's terms.
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'

const PORT = Number(process.env.PORT || 8787)
const YTDLP = process.env.YTDLP_PATH || 'yt-dlp'
const MAX_FILESIZE = process.env.MAX_FILESIZE || '600M'
const TIMEOUT_MS = 10 * 60 * 1000

// Only these pages may talk to the helper. Add more with ALLOW_ORIGIN=https://a.com,https://b.com
const ALLOWED_ORIGINS = new Set([
  'https://raqami-sa.github.io',
  'http://localhost:5173',
  'http://localhost:4173',
  ...(process.env.ALLOW_ORIGIN ? process.env.ALLOW_ORIGIN.split(',').map((s) => s.trim()) : []),
])
const ALLOWED_HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`])

const MIME = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.mov': 'video/quicktime',
  '.m4a': 'audio/mp4',
  '.mp3': 'audio/mpeg',
  '.opus': 'audio/ogg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
}

/** yt-dlp may be a script (used by tests) or a real program. Never goes through a shell. */
function command(args) {
  return /\.(mjs|js)$/.test(YTDLP) ? [process.execPath, [YTDLP, ...args]] : [YTDLP, args]
}

function ytdlpVersion() {
  return new Promise((resolve) => {
    const [cmd, args] = command(['--version'])
    let out = ''
    let child
    try {
      child = spawn(cmd, args, { windowsHide: true })
    } catch {
      resolve(null)
      return
    }
    child.stdout.on('data', (d) => (out += d))
    child.on('error', () => resolve(null))
    child.on('close', (code) => resolve(code === 0 ? out.trim() : null))
  })
}

function cors(req, res) {
  const origin = req.headers.origin
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    // Chrome asks permission before a public page may reach a local program.
    res.setHeader('Access-Control-Allow-Private-Network', 'true')
    res.setHeader('Access-Control-Expose-Headers', 'X-Filename, Content-Length')
    return true
  }
  return !origin // requests without an Origin (curl, health checks) are fine
}

const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(body))
}

let busy = false

function download(req, res, target) {
  if (busy) return json(res, 429, { error: 'busy' })
  busy = true

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'open-captions-'))
  const cleanup = () => {
    busy = false
    fs.rm(dir, { recursive: true, force: true }, () => undefined)
  }

  const args = [
    '--no-playlist',
    '--no-warnings',
    '--max-filesize',
    MAX_FILESIZE,
    // One file with picture and sound, at most 720p, so no ffmpeg is needed and files stay small.
    '-f',
    'b[height<=720]/b',
    '-o',
    path.join(dir, 'media.%(ext)s'),
    '--',
    target,
  ]
  const [cmd, cmdArgs] = command(args)
  const child = spawn(cmd, cmdArgs, { windowsHide: true })
  let lastError = ''
  child.stderr.on('data', (d) => {
    lastError = String(d).trim().split('\n').pop() || lastError
  })
  const timer = setTimeout(() => child.kill(), TIMEOUT_MS)

  let finished = false
  res.on('close', () => {
    // The page gave up (cancel or reload): stop downloading and clean up.
    if (!finished) {
      clearTimeout(timer)
      child.kill()
      cleanup()
    }
  })

  child.on('error', () => {
    finished = true
    clearTimeout(timer)
    cleanup()
    json(res, 500, { error: 'ytdlp_missing' })
  })

  child.on('close', (code) => {
    clearTimeout(timer)
    if (res.destroyed) return
    const files = fs.readdirSync(dir).filter((f) => !/\.(part|ytdl|temp)$/i.test(f))
    if (code !== 0 || files.length === 0) {
      finished = true
      cleanup()
      return json(res, 502, { error: 'download_failed', detail: lastError.slice(0, 300) })
    }
    const file = path.join(dir, files[0])
    const ext = path.extname(file).toLowerCase()
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': fs.statSync(file).size,
      'X-Filename': `media${ext}`,
    })
    const stream = fs.createReadStream(file)
    stream.pipe(res)
    const done = () => {
      finished = true
      cleanup()
    }
    res.on('finish', done)
    stream.on('error', done)
  })
}

const server = http.createServer(async (req, res) => {
  if (!ALLOWED_HOSTS.has(req.headers.host || '')) return json(res, 403, { error: 'bad_host' })
  if (!cors(req, res)) return json(res, 403, { error: 'origin_not_allowed' })
  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    return res.end()
  }
  if (req.method !== 'GET') return json(res, 405, { error: 'method_not_allowed' })

  const url = new URL(req.url || '/', `http://${req.headers.host}`)
  if (url.pathname === '/health') {
    return json(res, 200, { ok: true, ytdlp: await ytdlpVersion() })
  }
  if (url.pathname === '/download') {
    const target = url.searchParams.get('url') || ''
    let parsed
    try {
      parsed = new URL(target)
    } catch {
      return json(res, 400, { error: 'bad_url' })
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return json(res, 400, { error: 'bad_url' })
    }
    return download(req, res, parsed.href)
  }
  return json(res, 404, { error: 'not_found' })
})

// Listen on the loopback address only, so other computers on the network cannot reach it.
server.listen(PORT, '127.0.0.1', async () => {
  const version = await ytdlpVersion()
  console.log(`Open Captions helper listening on http://127.0.0.1:${PORT}`)
  console.log(
    version
      ? `yt-dlp ${version} found.`
      : 'WARNING: yt-dlp was not found. Install it from https://github.com/yt-dlp/yt-dlp and restart.',
  )
  console.log(`Allowed pages: ${[...ALLOWED_ORIGINS].join(', ')}`)
  console.log('Press Ctrl+C to stop.')
})
