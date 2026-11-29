import { useEffect, useMemo, useRef, useState } from 'react'
import {
  deleteWord,
  editWord,
  findActive,
  lineEnd,
  lineStart,
  lineText,
  mergeWithNext,
  splitLine,
  type CaptionLine,
} from '../lib/captions'

interface Props {
  file: File
  lines: CaptionLine[]
  commit: (update: (current: CaptionLine[]) => CaptionLine[]) => void
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
}

const fmt = (s: number) => {
  const m = Math.floor(s / 60)
  return `${m}:${(s - m * 60).toFixed(1).padStart(4, '0')}`
}

const hasRtl = (text: string) => /[֐-ࣿ]/.test(text)

export function Editor({ file, lines, commit, undo, redo, canUndo, canRedo }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const activeRowRef = useRef<HTMLLIElement>(null)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const url = useMemo(() => URL.createObjectURL(file), [file])
  useEffect(() => () => URL.revokeObjectURL(url), [url])

  // Smooth caption sync: read the playhead every frame (timeupdate only fires ~4x/s).
  useEffect(() => {
    let frame = 0
    const tick = () => {
      const video = videoRef.current
      if (video) setTime(video.currentTime)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return
      const key = e.key.toLowerCase()
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault()
        undo()
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        e.preventDefault()
        redo()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo])

  const active = useMemo(() => findActive(lines, time), [lines, time])
  const activeLineId = active?.line.id

  useEffect(() => {
    activeRowRef.current?.scrollIntoView({ block: 'nearest' })
  }, [activeLineId])

  const seek = (t: number) => {
    if (videoRef.current) videoRef.current.currentTime = Math.max(0, t)
  }

  const total = duration || (lines.length ? lineEnd(lines[lines.length - 1]) : 1)

  return (
    <section className="editor">
      <div className="preview">
        <video
          ref={videoRef}
          src={url}
          controls
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        />
        {active && (
          <div className="overlay" dir={hasRtl(lineText(active.line)) ? 'rtl' : 'ltr'}>
            {active.line.words.map((w) => (
              <span key={w.id} className={w.id === active.word?.id ? 'word active' : 'word'}>
                {w.text}{' '}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="timeline" aria-label="Timeline">
        {lines.map((line) => (
          <button
            key={line.id}
            className={line.id === activeLineId ? 'segment on' : 'segment'}
            style={{
              left: `${(lineStart(line) / total) * 100}%`,
              width: `${Math.max(((lineEnd(line) - lineStart(line)) / total) * 100, 0.4)}%`,
            }}
            title={lineText(line)}
            onClick={() => seek(lineStart(line))}
          />
        ))}
        <div className="playhead" style={{ left: `${Math.min(time / total, 1) * 100}%` }} />
      </div>

      <div className="toolbar">
        <button onClick={undo} disabled={!canUndo} title="Ctrl+Z">
          Undo
        </button>
        <button onClick={redo} disabled={!canRedo} title="Ctrl+Y">
          Redo
        </button>
        <small>{lines.length} lines · edits are saved automatically on this device</small>
      </div>

      <ol className="lines">
        {lines.map((line, li) => (
          <li
            key={line.id}
            ref={line.id === activeLineId ? activeRowRef : undefined}
            className={line.id === activeLineId ? 'line on' : 'line'}
          >
            <button className="time" onClick={() => seek(lineStart(line))} title="Jump to line">
              {fmt(lineStart(line))}
            </button>
            <div className="words">
              {line.words.map((w, wi) => (
                <span key={`${w.id}:${w.text}`} className="chip">
                  {wi > 0 && (
                    <button
                      className="tiny"
                      title="Start a new line here"
                      aria-label="Split line before this word"
                      onClick={() => commit((c) => splitLine(c, line.id, w.id))}
                    >
                      ↵
                    </button>
                  )}
                  <input
                    dir="auto"
                    defaultValue={w.text}
                    size={Math.max(w.text.length, 2)}
                    aria-label="Word"
                    onFocus={() => seek(w.start)}
                    onBlur={(e) => {
                      const text = e.target.value
                      if (text.trim() !== w.text) commit((c) => editWord(c, line.id, w.id, text))
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                  />
                  <button
                    className="tiny"
                    title="Delete word"
                    aria-label="Delete word"
                    onClick={() => commit((c) => deleteWord(c, line.id, w.id))}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            {li < lines.length - 1 && (
              <button
                className="merge"
                title="Merge with the next line"
                onClick={() => commit((c) => mergeWithNext(c, line.id))}
              >
                Merge ↓
              </button>
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}
