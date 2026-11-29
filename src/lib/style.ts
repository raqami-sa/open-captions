import type { FontName } from './fonts'

export type Preset = 'classic' | 'highlight' | 'pop' | 'karaoke' | 'boxed'
export type AspectId = '9:16' | '1:1' | '16:9'

export interface CaptionStyle {
  preset: Preset
  font: FontName
  /** Font size as a share of the shorter canvas side (0.04 to 0.11). */
  size: number
  color: string
  highlight: string
  /** Distance of the caption block from the bottom edge, in percent of height. */
  position: number
  outline: boolean
}

export const PRESETS: { id: Preset; label: string }[] = [
  { id: 'classic', label: 'Classic' },
  { id: 'highlight', label: 'Word highlight' },
  { id: 'pop', label: 'Pop' },
  { id: 'karaoke', label: 'Karaoke' },
  { id: 'boxed', label: 'Boxed' },
]

/** Export resolution for each aspect ratio. */
export const ASPECTS: Record<AspectId, { w: number; h: number; position: number }> = {
  '9:16': { w: 1080, h: 1920, position: 24 },
  '1:1': { w: 1080, h: 1080, position: 12 },
  '16:9': { w: 1920, h: 1080, position: 10 },
}

export const DEFAULT_STYLE: CaptionStyle = {
  preset: 'highlight',
  font: 'Cairo',
  size: 0.07,
  color: '#ffffff',
  highlight: '#ffd600',
  position: ASPECTS['9:16'].position,
  outline: true,
}

const STORAGE_KEY = 'open-captions:style'

// Per-viewer convenience only: the app works fine when storage is unavailable.
export function loadStyle(): { style: CaptionStyle; aspect: AspectId } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as { style?: Partial<CaptionStyle>; aspect?: AspectId }
      return {
        style: { ...DEFAULT_STYLE, ...parsed.style },
        aspect: parsed.aspect && parsed.aspect in ASPECTS ? parsed.aspect : '9:16',
      }
    }
  } catch {
    /* ignore */
  }
  return { style: DEFAULT_STYLE, aspect: '9:16' }
}

export function saveStyle(style: CaptionStyle, aspect: AspectId) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ style, aspect }))
  } catch {
    /* ignore */
  }
}
