import { useEffect, useRef, useState } from 'react'
import { decodeToMono16k } from './lib/audio'
import type { ModelId, Word, WorkerIn, WorkerOut } from './lib/types'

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

const fmt = (seconds: number) => seconds.toFixed(2)

export default function App() {
  const workerRef = useRef<Worker | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [language, setLanguage] = useState('')
  const [model, setModel] = useState<ModelId>('base')
  const [phase, setPhase] = useState<Phase>('idle')
  const [download, setDownload] = useState<{ file: string; progress: number } | null>(null)
  const [device, setDevice] = useState<string | null>(null)
  const [words, setWords] = useState<Word[]>([])
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => () => workerRef.current?.terminate(), [])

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
          setWords(message.words)
          setText(message.text)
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
    setError(null)
    setWords([])
    setText('')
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

  const busy = phase === 'decoding' || phase === 'loading' || phase === 'transcribing'
  const rtl = /[֐-ࣿ]/.test(text)

  return (
    <main className="app">
      <h1>Open Captions</h1>
      <p className="tagline">
        Free, private AI transcription in your browser. Your file never leaves your device.
      </p>
      <p className="tagline" dir="rtl" lang="ar">
        تفريغ صوتي مجاني وخاص داخل متصفحك. ملفك لا يغادر جهازك.
      </p>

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
            <select value={language} disabled={busy} onChange={(e) => setLanguage(e.target.value)}>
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

      {phase !== 'idle' && (
        <section className="panel" aria-live="polite">
          <strong>
            {phase === 'decoding' && 'Reading audio…'}
            {phase === 'loading' && 'Loading model (first run downloads it)…'}
            {phase === 'transcribing' && 'Transcribing…'}
            {phase === 'done' && `Done (${words.length} words)`}
            {phase === 'error' && 'Something went wrong'}
          </strong>
          {device && <small> · {device === 'webgpu' ? 'WebGPU' : 'CPU (slower)'}</small>}
          {phase === 'loading' && download && (
            <progress max={100} value={download.progress} title={download.file} />
          )}
          {error && <p className="error">{error}</p>}
        </section>
      )}

      {phase === 'done' && (
        <section className="panel">
          <h2>Transcript</h2>
          <p dir={rtl ? 'rtl' : 'ltr'} className="transcript">
            {text || 'No speech found.'}
          </p>
          {words.length > 0 && (
            <table>
              <thead>
                <tr>
                  <th>Start</th>
                  <th>End</th>
                  <th>Word</th>
                </tr>
              </thead>
              <tbody>
                {words.map((w, i) => (
                  <tr key={i}>
                    <td>{fmt(w.start)}</td>
                    <td>{fmt(w.end)}</td>
                    <td dir="auto">{w.text}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </main>
  )
}
