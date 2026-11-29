/** Address of the optional local helper (see docs/HELPER.md). */
export const HELPER_URL = 'http://127.0.0.1:8787'

export type LinkErrorCode =
  | 'badUrl'
  | 'platform'
  | 'cors'
  | 'notMedia'
  | 'helperFailed'
  | 'helperBusy'
  | 'aborted'

export class LinkError extends Error {
  readonly code: LinkErrorCode
  readonly detail: string
  constructor(code: LinkErrorCode, detail = '') {
    super(code)
    this.name = 'LinkError'
    this.code = code
    this.detail = detail
  }
}

// Sites whose videos a browser can never download on its own (no CORS, streaming formats).
const PLATFORMS = /(^|\.)(youtube\.com|youtu\.be|x\.com|twitter\.com|tiktok\.com|instagram\.com|facebook\.com|fb\.watch|vimeo\.com|twitch\.tv)$/i

export function isPlatformLink(url: URL) {
  return PLATFORMS.test(url.hostname)
}

/** Is the local helper running, with yt-dlp installed? */
export async function detectHelper(): Promise<boolean> {
  try {
    const response = await fetch(`${HELPER_URL}/health`, { signal: AbortSignal.timeout(1200) })
    const body = (await response.json()) as { ok?: boolean; ytdlp?: string | null }
    return Boolean(body.ok && body.ytdlp)
  } catch {
    return false
  }
}

export interface LinkResult {
  file: File
  via: 'helper' | 'direct'
}

interface Options {
  signal: AbortSignal
  /** 0..1, or null when the size is unknown */
  onProgress: (fraction: number | null) => void
  /** Called once we know which route is used */
  onRoute?: (via: 'helper' | 'direct') => void
}

const EXTENSION: Record<string, string> = {
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'audio/mpeg': '.mp3',
  'audio/mp4': '.m4a',
  'audio/wav': '.wav',
  'audio/ogg': '.ogg',
}

async function readWithProgress(response: Response, onProgress: Options['onProgress'], signal: AbortSignal) {
  const total = Number(response.headers.get('Content-Length')) || 0
  if (!response.body) return response.blob()
  const reader = response.body.getReader()
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let loaded = 0
  for (;;) {
    if (signal.aborted) throw new LinkError('aborted')
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value as Uint8Array<ArrayBuffer>)
    loaded += value.length
    onProgress(total ? Math.min(1, loaded / total) : null)
  }
  return new Blob(chunks, { type: response.headers.get('Content-Type') ?? '' })
}

function nameFor(url: URL, type: string, fallback?: string | null) {
  const last = decodeURIComponent(url.pathname.split('/').pop() ?? '')
  if (/\.[a-z0-9]{2,4}$/i.test(last)) return last
  return `${fallback?.replace(/\.[^.]+$/, '') || url.hostname.replace(/^www\./, '')}${EXTENSION[type] ?? fallback?.match(/\.[^.]+$/)?.[0] ?? '.mp4'}`
}

/**
 * Get media from a link without the user downloading it by hand.
 * 1. If the local helper is running, it downloads (YouTube, X and most sites).
 * 2. Otherwise try a direct download, which only works for plain media links on sites
 *    that allow cross-origin requests (CORS).
 */
export async function fetchLink(raw: string, { signal, onProgress, onRoute }: Options): Promise<LinkResult> {
  let url: URL
  try {
    url = new URL(raw.trim())
  } catch {
    throw new LinkError('badUrl')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new LinkError('badUrl')

  try {
    if (await detectHelper()) {
      onRoute?.('helper')
      onProgress(null)
      const response = await fetch(`${HELPER_URL}/download?url=${encodeURIComponent(url.href)}`, { signal })
      if (response.status === 429) throw new LinkError('helperBusy')
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as { detail?: string }
        throw new LinkError('helperFailed', body.detail ?? '')
      }
      const blob = await readWithProgress(response, onProgress, signal)
      const type = blob.type || 'video/mp4'
      const file = new File([blob], nameFor(url, type, response.headers.get('X-Filename')), { type })
      return { file, via: 'helper' }
    }

    if (isPlatformLink(url)) throw new LinkError('platform', url.hostname)

    onRoute?.('direct')
    let response: Response
    try {
      response = await fetch(url.href, { signal })
    } catch (error) {
      if (signal.aborted) throw new LinkError('aborted')
      // A blocked cross-origin request surfaces as a bare TypeError.
      throw new LinkError('cors', error instanceof Error ? error.message : '')
    }
    if (!response.ok) throw new LinkError('cors', `HTTP ${response.status}`)
    const contentType = (response.headers.get('Content-Type') ?? '').toLowerCase()
    if (contentType.startsWith('text/') || contentType.includes('json')) throw new LinkError('notMedia')
    const blob = await readWithProgress(response, onProgress, signal)
    const type = blob.type || 'video/mp4'
    return { file: new File([blob], nameFor(url, type), { type }), via: 'direct' }
  } catch (error) {
    if (error instanceof LinkError) throw error
    if (signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
      throw new LinkError('aborted')
    }
    throw new LinkError('helperFailed', error instanceof Error ? error.message : String(error))
  }
}
