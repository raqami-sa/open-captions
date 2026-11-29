import { useEffect, useRef, useState } from 'react'
import { Editor } from './components/Editor'
import { decodeToMono16k } from './lib/audio'
import { groupWords, type CaptionLine } from './lib/captions'
import { clearProject, loadProject, saveProject } from './lib/storage'
import type { ModelId, WorkerIn, WorkerOut } from './lib/types'
import { useHistory } from './lib/useHistory'

const LANGUAGES: { value: string; label: string }[] = [
  { value: '', label: 'Auto-detect / تلقائي' },
  { value: 'arabic', label: 'العربية' },
  { value: 'english', label: 'English' },
  { value: 'french', label: 'Français' },
  { value: 'spanish', label: 'Español' },
  { value: 'german', label: 'Deutsch' },
  { value: 'turkish', label: 'Türkçe' },
  { value: 'urdu', label: 'اردو' },
  { value: 'persian', label: 'فارسی' },
  { value: 'hindi', label: 'हिन्दी' },
  { value: 'indonesian', label: 'Bahasa Indonesia' },
  { value: 'russian', label: 'Русский' },
  { value: 'portuguese', label: 'Português' },
  { value: 'japanese', label: '日本語' },
  { value: 'korean', label: '한국어' },
  { value: 'chinese', label: '中文' },
]

type Phase = 'idle' | 'decoding' | 'loading' | 'transcribing' | 'done' | 'error'

export default function App() {
  const workerRef = useRef<Worker | null>(null)
  const [file, setFile] = useState<File | null>(null)
  /** The file whose captions are being edited. */
  const [source, setSource] = useState<File | null>(null)
  const [language, setLanguage] = useState('')
  const [model, setModel] = useState<ModelId>('base')
  const [phase, setPhase] = useState<Phase>('idle')
  const [download, setDownload] = useState<{ file: string; progress: number } | null>(null)
  const [device, setDevice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [restored, setRestored] = useState(false)
  const history = useHistory<CaptionLine[]>([])
  const { reset } = history

  useEffect(() => () => workerRef.current?.terminate(), [])

  // Restore the last project so a reload never loses work.
  useEffect(() => {
    let cancelled = false
    void loadProject().then((saved) => {
      if (cancelled || !saved || !saved.lines.length) return
      const restoredFile = new File([saved.file], saved.name, { type: saved.type })
      setSource(restoredFile)
      reset(saved.lines)
      setRestored(true)
      setPhase('done')
    })
    return () => {
      cancelled = true
    }
  }, [reset])

  // Autosave (debounced) whenever the captions change.
  useEffect(() => {
    if (phase !== 'done' || !source || !history.value.length) return
    const current = source
    const timer = setTimeout(() => {
      void saveProject({
        file: current,
        name: current.name,
        type: current.type,
        lines: history.value,
      })
    }, 400)
    return () => clearTimeout(timer)
  }, [history.value, phase, source])

  function getWorker() {
    if (workerRef.current) return workerRef.current
    const worker = new Worker(new URL('./worker/whisper.worker.ts', import.meta.url), {
      type: 'module',
    })
    worker.onmessage = (event: MessageEvent<WorkerOut>) => {
      const message = event.data
      switch (message.type) {
        case 'device':
          setDevice(message.device)
          break
        case 'download':
          setDownload({ file: message.file, progress: message.progress })
          break
        case 'status':
          setPhase(message.status)
          if (message.status === 'transcribing') setDownload(null)
          break
        case 'result':
          reset(groupWords(message.words))
          setRestored(false)
          setPhase('done')
          break
        case 'error':
          setError(message.message)
          setPhase('error')
          break
      }
    }
    workerRef.current = worker
    return worker
  }

  async function start() {
    if (!file) return
    setSource(file)
    setError(null)
    setDownload(null)
    setPhase('decoding')
    try {
      const audio = await decodeToMono16k(file)
      const request: WorkerIn = { type: 'transcribe', audio, model, language: language || null }
      getWorker().postMessage(request, [audio.buffer])
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setPhase('error')
    }
  }

  async function startOver() {
    await clearProject()
    setSource(null)
    setFile(null)
    reset([])
    setRestored(false)
    setPhase('idle')
  }

  const busy = phase === 'decoding' || phase === 'loading' || phase === 'transcribing'
  const editing = phase === 'done' && source !== null && history.value.length > 0

  return (
    <main className="app">
      <h1>Open Captions</h1>
      <p className="tagline">
        Free, private AI transcription in your browser. Your file never leaves your device.
      </p>
      <p className="tagline" dir="rtl" lang="ar">
        تفريغ صوتي مجاني وخاص داخل متصفحك. ملفك لا يغادر جهازك.
      </p>

      {!editing && (
        <section className="panel">
          <label>
            Video or audio file
            <input
              type="file"
              accept="video/*,audio/*"
              disabled={busy}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </label>
          <div className="row">
            <label>
              Language
              <select
                value={language}
                disabled={busy}
                onChange={(e) => setLanguage(e.target.value)}
              >
                {LANGUAGES.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Model
              <select
                value={model}
                disabled={busy}
                onChange={(e) => setModel(e.target.value as ModelId)}
              >
                <option value="tiny">Tiny (fastest)</option>
                <option value="base">Base (balanced)</option>
                <option value="small">Small (most accurate)</option>
              </select>
            </label>
          </div>
          <button onClick={start} disabled={!file || busy}>
            {busy ? 'Working…' : 'Transcribe'}
          </button>
        </section>
      )}

      {phase !== 'idle' && !editing && (
        <section className="panel" aria-live="polite">
          <strong>
            {phase === 'decoding' && 'Reading audio…'}
            {phase === 'loading' && 'Loading model (first run downloads it)…'}
            {phase === 'transcribing' && 'Transcribing…'}
            {phase === 'done' && 'No speech found in this file.'}
            {phase === 'error' && 'Something went wrong'}
          </strong>
          {device && <small> · {device === 'webgpu' ? 'WebGPU' : 'CPU (slower)'}</small>}
          {phase === 'loading' && download && (
            <progress max={100} value={download.progress} title={download.file} />
          )}
          {error && <p className="error">{error}</p>}
        </section>
      )}

      {editing && source && (
        <>
          <div className="toolbar">
            <strong>{source.name}</strong>
            {restored && <small>Restored from your last session</small>}
            <button onClick={() => void startOver()}>Start over</button>
          </div>
          <Editor
            file={source}
            lines={history.value}
            commit={history.commit}
            undo={history.undo}
            redo={history.redo}
            canUndo={history.canUndo}
            canRedo={history.canRedo}
          />
        </>
      )}
    </main>
  )
}
