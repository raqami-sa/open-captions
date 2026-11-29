import { findActive, type CaptionLine, type CaptionWord } from './captions'
import type { CaptionStyle } from './style'

const RTL = /[֐-ࣿ]/

interface Placed {
  word: CaptionWord
  index: number
  x: number
  width: number
}

const easeOutBack = (t: number) => {
  const c = 1.70158
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2)
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** Draw the video frame scaled to fill the canvas, cropping the overflow (like CSS `cover`). */
export function drawCover(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sw: number,
  sh: number,
  w: number,
  h: number,
) {
  if (!sw || !sh) return
  const scale = Math.max(w / sw, h / sh)
  const dw = sw * scale
  const dh = sh * scale
  ctx.drawImage(source, (w - dw) / 2, (h - dh) / 2, dw, dh)
}

/**
 * Draw the caption for time `t`. The same function renders the live preview and the
 * exported video, so what you see is exactly what you get. Arabic is drawn by the
 * browser's own text engine, which gives correct letter shaping and RTL order.
 */
export function drawCaption(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  lines: CaptionLine[],
  t: number,
  style: CaptionStyle,
) {
  const active = findActive(lines, t)
  if (!active) return
  const { line, word: activeWord } = active
  const unit = Math.min(w, h)
  const px = Math.round(unit * style.size)
  const rtl = RTL.test(line.words.map((x) => x.text).join(' '))

  ctx.save()
  ctx.font = `800 ${px}px "${style.font}", "Cairo", sans-serif`
  ctx.textBaseline = 'alphabetic'
  ctx.direction = rtl ? 'rtl' : 'ltr'
  ctx.textAlign = 'left'
  ctx.lineJoin = 'round'

  const space = ctx.measureText(' ').width || px * 0.28
  const maxWidth = w * 0.84

  // Greedy wrap into rows.
  const rows: { items: Placed[]; width: number }[] = []
  let row: { items: Placed[]; width: number } = { items: [], width: 0 }
  line.words.forEach((word, index) => {
    const width = ctx.measureText(word.text).width
    const needed = row.items.length ? row.width + space + width : width
    if (row.items.length && needed > maxWidth) {
      rows.push(row)
      row = { items: [], width: 0 }
    }
    row.width = row.items.length ? row.width + space + width : width
    row.items.push({ word, index, x: 0, width })
  })
  rows.push(row)

  const rowHeight = px * 1.4
  const bottom = h - (style.position / 100) * h
  const top = bottom - rows.length * rowHeight

  // Where is the playhead among the words of this line?
  const activeIndex = activeWord ? line.words.indexOf(activeWord) : -1

  rows.forEach((r, ri) => {
    const baseline = top + (ri + 1) * rowHeight - px * 0.32
    const left = (w - r.width) / 2
    // Place words visually: LTR from the left, RTL from the right.
    let cursor = rtl ? left + r.width : left
    for (const item of r.items) {
      if (rtl) {
        cursor -= item.width
        item.x = cursor
        cursor -= space
      } else {
        item.x = cursor
        cursor += item.width + space
      }
    }

    if (style.preset === 'boxed') {
      const pad = px * 0.35
      ctx.fillStyle = 'rgba(0,0,0,0.68)'
      roundRect(ctx, left - pad, baseline - px * 1.0, r.width + pad * 2, rowHeight * 0.95, px * 0.3)
      ctx.fill()
    }

    for (const item of r.items) {
      const spoken = activeIndex >= 0 ? item.index < activeIndex : item.word.end <= t
      const isActive = item.index === activeIndex
      drawWord(ctx, item, baseline, px, style, { spoken, isActive, t, rtl })
    }
  })
  ctx.restore()
}

function drawWord(
  ctx: CanvasRenderingContext2D,
  item: Placed,
  baseline: number,
  px: number,
  style: CaptionStyle,
  state: { spoken: boolean; isActive: boolean; t: number; rtl: boolean },
) {
  const { word, x, width } = item
  const { spoken, isActive, t, rtl } = state
  const paint = (fill: string, alpha = 1) => {
    if (style.outline && style.preset !== 'boxed') {
      ctx.globalAlpha = alpha
      ctx.lineWidth = px * 0.14
      ctx.strokeStyle = '#000'
      ctx.strokeText(word.text, x, baseline)
    }
    ctx.globalAlpha = alpha
    ctx.fillStyle = fill
    ctx.fillText(word.text, x, baseline)
    ctx.globalAlpha = 1
  }

  switch (style.preset) {
    case 'classic':
      paint(style.color)
      break
    case 'highlight':
    case 'boxed':
      paint(isActive ? style.highlight : style.color)
      break
    case 'pop': {
      if (!isActive) {
        paint(style.color)
        break
      }
      const progress = Math.min(1, Math.max(0, (t - word.start) / 0.14))
      const scale = 1 + 0.22 * easeOutBack(progress)
      ctx.save()
      ctx.translate(x + width / 2, baseline - px * 0.3)
      ctx.scale(scale, scale)
      ctx.translate(-(x + width / 2), -(baseline - px * 0.3))
      paint(style.highlight)
      ctx.restore()
      break
    }
    case 'karaoke': {
      if (spoken) {
        paint(style.highlight)
      } else if (!isActive) {
        paint(style.color, 0.55)
      } else {
        const p = Math.min(1, Math.max(0, (t - word.start) / Math.max(0.05, word.end - word.start)))
        paint(style.color, 0.55)
        ctx.save()
        ctx.beginPath()
        const fillW = width * p
        // RTL words fill from the right edge.
        ctx.rect(rtl ? x + width - fillW : x, baseline - px * 1.3, fillW, px * 1.8)
        ctx.clip()
        paint(style.highlight)
        ctx.restore()
      }
      break
    }
  }
}

/** Dashed guide showing where platform UI usually covers a short-form video. */
export function drawSafeArea(ctx: CanvasRenderingContext2D, w: number, h: number, vertical: boolean) {
  ctx.save()
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'
  ctx.setLineDash([10, 8])
  ctx.lineWidth = 2
  const left = w * 0.06
  const right = w * (vertical ? 0.14 : 0.06)
  const topEdge = h * (vertical ? 0.1 : 0.06)
  const bottomEdge = h * (vertical ? 0.22 : 0.08)
  ctx.strokeRect(left, topEdge, w - left - right, h - topEdge - bottomEdge)
  ctx.restore()
}
