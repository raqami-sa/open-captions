/** How the video sits inside the output frame (9:16, 1:1 or 16:9). */
export interface Framing {
  /** `cover` fills the frame and crops the overflow; `contain` shows the whole video over a blurred copy. */
  fit: 'cover' | 'contain'
  /** 1 = fill the frame, higher = zoom in (cover only). */
  zoom: number
  /** Centre of the visible area, 0..1 across the source (cover only). */
  cx: number
  cy: number
}

export const DEFAULT_FRAMING: Framing = { fit: 'cover', zoom: 1, cx: 0.5, cy: 0.5 }

export const MAX_ZOOM = 4

export interface Region {
  x: number
  y: number
  w: number
  h: number
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** The part of the source that is visible in the output frame when fitting with `cover`. */
export function coverRegion(srcW: number, srcH: number, outW: number, outH: number, f: Framing): Region {
  const outAspect = outW / outH
  let w: number
  let h: number
  if (srcW / srcH > outAspect) {
    h = srcH
    w = srcH * outAspect
  } else {
    w = srcW
    h = srcW / outAspect
  }
  const zoom = clamp(f.zoom, 1, MAX_ZOOM)
  w /= zoom
  h /= zoom
  return {
    x: clamp(f.cx * srcW - w / 2, 0, srcW - w),
    y: clamp(f.cy * srcH - h / 2, 0, srcH - h),
    w,
    h,
  }
}

// A tiny copy of the video, stretched up, gives a cheap blurred background.
let blurCanvas: HTMLCanvasElement | null = null

/** Draw one video frame into the output frame according to `framing`. */
export function drawFrame(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  outW: number,
  outH: number,
  framing: Framing,
) {
  if (!srcW || !srcH) return
  if (framing.fit === 'cover') {
    const r = coverRegion(srcW, srcH, outW, outH, framing)
    ctx.drawImage(source, r.x, r.y, r.w, r.h, 0, 0, outW, outH)
    return
  }

  const small = (blurCanvas ??= document.createElement('canvas'))
  small.width = 24
  small.height = Math.max(2, Math.round((24 * outH) / outW))
  const sctx = small.getContext('2d')
  if (sctx) {
    const r = coverRegion(srcW, srcH, outW, outH, { ...framing, zoom: 1, cx: 0.5, cy: 0.5 })
    sctx.drawImage(source, r.x, r.y, r.w, r.h, 0, 0, small.width, small.height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(small, 0, 0, outW, outH)
  }
  ctx.fillStyle = 'rgba(0,0,0,0.35)'
  ctx.fillRect(0, 0, outW, outH)
  const scale = Math.min(outW / srcW, outH / srcH)
  const dw = srcW * scale
  const dh = srcH * scale
  ctx.drawImage(source, (outW - dw) / 2, (outH - dh) / 2, dw, dh)
}
