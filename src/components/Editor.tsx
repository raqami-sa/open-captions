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
import { downloadBlob, toAss, toSrt, toVtt } from '../lib/exporters'
import { ensureFonts, FONTS, type FontName } from '../lib/fonts'
import { drawCaption, drawCover, drawSafeArea } from '../lib/renderer'
import {
  ASPECTS,
  PRESETS,
  loadStyle,
  saveStyle,
  type AspectId,
  type CaptionStyle,
  type Preset,
} from '../lib/style'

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

const PREVIEW_SHORT_SIDE = 540

export function Editor({ file, lines, commit, undo, redo, canUndo, canRedo }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const activeRowRef = useRef<HTMLLIElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [fontsReady, setFontsReady] = useState(false)
  const [showSafe, setShowSafe] = useState(false)
  const [initial] = useState(loadStyle)
  const [style, setStyle] = useState<CaptionStyle>(initial.style)
  const [aspect, setAspect] = useState<AspectId>(initial.aspect)
  const [exporting, setExporting] = useState<number | null>(null)
  const [exportError, setExportError] = useState<string | null>(null)
  const url = useMemo(() => URL.createObjectURL(file), [file])
  useEffect(() => () => URL.revokeObjectURL(url), [url])

  useEffect(() => {
    void ensureFonts().then(() => setFontsReady(true))
  }, [])

  useEffect(() => saveStyle(style, aspect), [style, aspect])

  const { w: outW, h: outH } = ASPECTS[aspect]
  const scale = PREVIEW_SHORT_SIDE / Math.min(outW, outH)
  const previewW = Math.round(outW * scale)
  const previewH = Math.round(outH * scale)

  // One loop drives both the canvas preview and the playhead. Reading currentTime every
  // frame keeps captions in sync (the video `timeupdate` event only fires ~4 times a second).
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    let frame = 0
    const tick = () => {
      const video = videoRef.current
      const t = video?.currentTime ?? 0
      setTime(t)
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, previewW, previewH)
      if (video && video.videoWidth) {
        drawCover(ctx, video, video.videoWidth, video.videoHeight, previewW, previewH)
      }
      drawCaption(ctx, previewW, previewH, lines, t, style)
      if (showSafe) drawSafeArea(ctx, previewW, previewH, aspect === '9:16')
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [lines, style, aspect, showSafe, previewW, previewH, fontsReady])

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

  const togglePlay = () => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) void video.play()
    else video.pause()
  }

  const total = duration || (lines.length ? lineEnd(lines[lines.length - 1]) : 1)
  const baseName = file.name.replace(/\.[^.]+$/, '')

  const patch = (change: Partial<CaptionStyle>) => setStyle((s) => ({ ...s, ...change }))

  async function runExport() {
    const controller = new AbortController()
    abortRef.current = controller
    setExportError(null)
    setExporting(0)
    try {
      // Loaded on demand so the encoder library does not slow the first page load.
      const { exportMp4 } = await import('../lib/exportVideo')
      const blob = await exportMp4({
        file,
        lines,
        style,
        aspect,
        onProgress: setExporting,
        signal: controller.signal,
      })
      downloadBlob(`${baseName}-captions.mp4`, blob)
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setExportError(error instanceof Error ? error.message : String(error))
      }
    } finally {
      setExporting(null)
      abortRef.current = null
    }
  }

  const text = (content: string, type: string) => new Blob([content], { type })

  return (
    <section className="editor">
      <div className="preview">
        <video
          ref={videoRef}
          src={url}
          className="hidden-video"
          playsInline
          preload="auto"
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
        />
        <canvas
          ref={canvasRef}
          width={previewW}
          height={previewH}
          style={{ aspectRatio: `${previewW} / ${previewH}` }}
          aria-label="Caption preview"
        />
      </div>

      <div className="transport">
        <button onClick={togglePlay}>{playing ? 'Pause' : 'Play'}</button>
        <input
          type="range"
          min={0}
          max={total}
          step={0.01}
          value={Math.min(time, total)}
          onChange={(e) => seek(Number(e.target.value))}
          aria-label="Seek"
        />
        <small className="clock">
          {fmt(time)} / {fmt(total)}
        </small>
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

      <fieldset className="panel style-panel">
        <legend>Style</legend>
        <div className="grid">
          <label>
            Format
            <select
              value={aspect}
              onChange={(e) => {
                const next = e.target.value as AspectId
                setAspect(next)
                patch({ position: ASPECTS[next].position })
              }}
            >
              <option value="9:16">9:16 (Reels, TikTok, Shorts)</option>
              <option value="1:1">1:1 (Square)</option>
              <option value="16:9">16:9 (YouTube)</option>
            </select>
          </label>
          <label>
            Caption style
            <select value={style.preset} onChange={(e) => patch({ preset: e.target.value as Preset })}>
              {PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            Font
            <select value={style.font} onChange={(e) => patch({ font: e.target.value as FontName })}>
              {FONTS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </label>
          <label>
            Size
            <input
              type="range"
              min={4}
              max={11}
              step={0.5}
              value={style.size * 100}
              onChange={(e) => patch({ size: Number(e.target.value) / 100 })}
            />
          </label>
          <label>
            Position
            <input
              type="range"
              min={4}
              max={60}
              value={style.position}
              onChange={(e) => patch({ position: Number(e.target.value) })}
            />
          </label>
          <label>
            Text colour
            <input type="color" value={style.color} onChange={(e) => patch({ color: e.target.value })} />
          </label>
          <label>
            Highlight colour
            <input
              type="color"
              value={style.highlight}
              onChange={(e) => patch({ highlight: e.target.value })}
            />
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={style.outline}
              onChange={(e) => patch({ outline: e.target.checked })}
            />
            Outline
          </label>
          <label className="check">
            <input type="checkbox" checked={showSafe} onChange={(e) => setShowSafe(e.target.checked)} />
            Safe-area guide
          </label>
        </div>
      </fieldset>

      <fieldset className="panel">
        <legend>Export</legend>
        <div className="toolbar">
          {exporting === null ? (
            <button onClick={() => void runExport()} disabled={!lines.length}>
              Export MP4 ({ASPECTS[aspect].w}×{ASPECTS[aspect].h})
            </button>
          ) : (
            <>
              <progress max={1} value={exporting} />
              <small>{Math.round(exporting * 100)}%</small>
              <button onClick={() => abortRef.current?.abort()}>Cancel</button>
            </>
          )}
          <button onClick={() => downloadBlob(`${baseName}.srt`, text(toSrt(lines), 'text/plain'))}>
            SRT
          </button>
          <button onClick={() => downloadBlob(`${baseName}.vtt`, text(toVtt(lines), 'text/vtt'))}>
            VTT
          </button>
          <button
            onClick={() => downloadBlob(`${baseName}.ass`, text(toAss(lines, style, aspect), 'text/plain'))}
          >
            ASS
          </button>
        </div>
        {exportError && <p className="error">{exportError}</p>}
      </fieldset>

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
                      const value = e.target.value
                      if (value.trim() !== w.text) commit((c) => editWord(c, line.id, w.id, value))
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
