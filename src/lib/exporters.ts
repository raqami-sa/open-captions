import { lineEnd, lineStart, lineText, type CaptionLine } from './captions'
import { ASPECTS, type AspectId, type CaptionStyle } from './style'

function stamp(seconds: number, comma: boolean) {
  const ms = Math.round(Math.max(0, seconds) * 1000)
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  const pad = (n: number, l = 2) => String(n).padStart(l, '0')
  return `${pad(h)}:${pad(m)}:${pad(s)}${comma ? ',' : '.'}${pad(ms % 1000, 3)}`
}

export function toSrt(lines: CaptionLine[]): string {
  return (
    lines
      .map(
        (line, i) =>
          `${i + 1}\n${stamp(lineStart(line), true)} --> ${stamp(lineEnd(line), true)}\n${lineText(line)}\n`,
      )
      .join('\n')
  )
}

export function toVtt(lines: CaptionLine[]): string {
  const body = lines
    .map((line) => `${stamp(lineStart(line), false)} --> ${stamp(lineEnd(line), false)}\n${lineText(line)}\n`)
    .join('\n')
  return `WEBVTT\n\n${body}`
}

// ASS colours are &HBBGGRR&.
function assColor(hex: string) {
  const v = hex.replace('#', '')
  return `&H${v.slice(4, 6)}${v.slice(2, 4)}${v.slice(0, 2)}&`.toUpperCase()
}

function assTime(seconds: number) {
  const cs = Math.round(Math.max(0, seconds) * 100)
  const h = Math.floor(cs / 360000)
  const m = Math.floor((cs % 360000) / 6000)
  const s = Math.floor((cs % 6000) / 100)
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`
}

/** ASS with word-by-word karaoke timing (`\k`), for editors like Aegisub or VLC. */
export function toAss(lines: CaptionLine[], style: CaptionStyle, aspect: AspectId): string {
  const { w, h } = ASPECTS[aspect]
  const fontSize = Math.round(Math.min(w, h) * style.size)
  const marginV = Math.round((style.position / 100) * h)
  const header = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${w}`,
    `PlayResY: ${h}`,
    'WrapStyle: 0',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Default,${style.font},${fontSize},${assColor(style.highlight)},${assColor(style.color)},&H00000000&,&H80000000&,-1,0,0,0,100,100,0,0,1,${style.outline ? Math.round(fontSize * 0.08) : 0},0,2,60,60,${marginV},1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ].join('\n')

  const events = lines.map((line) => {
    const text = line.words
      .map((word) => `{\\k${Math.max(1, Math.round((word.end - word.start) * 100))}}${word.text}`)
      .join(' ')
    return `Dialogue: 0,${assTime(lineStart(line))},${assTime(lineEnd(line))},Default,,0,0,0,,${text}`
  })
  return `${header}\n${events.join('\n')}\n`
}

export function downloadBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
