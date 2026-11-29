import type { Word } from './types'

export interface CaptionWord {
  id: string
  text: string
  /** seconds */
  start: number
  /** seconds */
  end: number
}

export interface CaptionLine {
  id: string
  words: CaptionWord[]
}

const newId = () => crypto.randomUUID()

const MAX_WORDS_PER_LINE = 7
const MAX_GAP_SECONDS = 0.8
const SENTENCE_END = /[.!?؟。！？…]$/

/** Group Whisper words into caption lines (pauses, sentence ends, max length). */
export function groupWords(words: Word[]): CaptionLine[] {
  const lines: CaptionLine[] = []
  let current: CaptionWord[] = []
  const flush = () => {
    if (current.length) lines.push({ id: newId(), words: current })
    current = []
  }
  for (const word of words) {
    if (!word.text) continue
    const previous = current[current.length - 1]
    if (previous) {
      const gap = word.start - previous.end
      if (
        current.length >= MAX_WORDS_PER_LINE ||
        gap > MAX_GAP_SECONDS ||
        SENTENCE_END.test(previous.text)
      ) {
        flush()
      }
    }
    current.push({ id: newId(), text: word.text, start: word.start, end: word.end })
  }
  flush()
  return lines
}

export const lineStart = (line: CaptionLine) => line.words[0].start
export const lineEnd = (line: CaptionLine) => line.words[line.words.length - 1].end
export const lineText = (line: CaptionLine) => line.words.map((w) => w.text).join(' ')

export function editWord(lines: CaptionLine[], lineId: string, wordId: string, text: string) {
  const clean = text.trim()
  if (!clean) return deleteWord(lines, lineId, wordId)
  return lines.map((line) =>
    line.id !== lineId
      ? line
      : { ...line, words: line.words.map((w) => (w.id === wordId ? { ...w, text: clean } : w)) },
  )
}

export function deleteWord(lines: CaptionLine[], lineId: string, wordId: string) {
  return lines
    .map((line) =>
      line.id !== lineId ? line : { ...line, words: line.words.filter((w) => w.id !== wordId) },
    )
    .filter((line) => line.words.length > 0)
}

/** Start a new line at the given word. */
export function splitLine(lines: CaptionLine[], lineId: string, wordId: string) {
  return lines.flatMap((line) => {
    if (line.id !== lineId) return [line]
    const index = line.words.findIndex((w) => w.id === wordId)
    if (index <= 0) return [line]
    return [
      { id: line.id, words: line.words.slice(0, index) },
      { id: newId(), words: line.words.slice(index) },
    ]
  })
}

/** Merge a line with the line after it. */
export function mergeWithNext(lines: CaptionLine[], lineId: string) {
  const index = lines.findIndex((l) => l.id === lineId)
  if (index < 0 || index >= lines.length - 1) return lines
  const merged = { id: lines[index].id, words: [...lines[index].words, ...lines[index + 1].words] }
  return [...lines.slice(0, index), merged, ...lines.slice(index + 2)]
}

export function findActive(lines: CaptionLine[], time: number) {
  for (const line of lines) {
    if (time >= lineStart(line) - 0.05 && time <= lineEnd(line) + 0.3) {
      const word = line.words.find((w) => time >= w.start && time < w.end) ?? null
      return { line, word }
    }
  }
  return null
}
