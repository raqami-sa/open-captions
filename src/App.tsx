import { useEffect, useRef, useState } from 'react'
import { Editor } from './components/Editor'
import { SourcePicker } from './components/SourcePicker'
import { DecodeError, decodeToMono16k } from './lib/audio'
import { groupWords, type CaptionLine } from './lib/captions'
import { clearProject, loadProject, saveProject } from './lib/storage'
import type { ModelId, WorkerIn, WorkerOut } from './lib/types'
import { useHistory } from './lib/useHistory'
import { useI18n } from './i18n/context'
import { LOCALES, type Lang, type MessageKey } from './i18n/messages'

// Language names are shown in their own script so speakers can always find theirs.
const LANGUAGES: { value: string; label: string }[] = [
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

interface Failure {
  key: MessageKey
  detail: string
}

const LONG_FILE_MINUTES = 20

/** Turn a low-level error into a short message the user can act on. */
function classify(error: unknown): Failure {
  const detail = error instanceof Error ? error.message : String(error)
  if (error instanceof DecodeError) return { key: 'error.decode', detail: '' }
  if (/failed to fetch|networkerror|load failed|network request|offline/i.test(detail)) {
    return { key: 'error.network', detail }
  }
  if (/out of memory|allocation|memory|array buffer/i.test(detail) || error instanceof RangeError) {
    return { key: 'error.memory', detail }
  }
  return { key: 'error.generic', detail }
}

export default function App() {
  const { t, lang, setLang } = useI18n()
  const workerRef = useRef<Worker | null>(null)
  const downloadsRef = useRef(new Map<string, { loaded: number; total: number }>())
  const [file, setFile] = useState<File | null>(null)
  /** The file whose captions are being edited. */
  const [source, setSource] = useState<File | null>(null)
  const [language, setLanguage] = useState('')
  const [model, setModel] = useState<ModelId>('small')
  // Until the user picks a model, we choose one that suits the spoken language.
  const [modelChosen, setModelChosen] = useState(false)
  const [turboNote, setTurboNote] = useState(false)
  const [phase, setPhase] = useState<Phase>('idle')
  const [downloadMB, setDownloadMB] = useState<{ loaded: number; total: number } | null>(null)
  // True only when files really are being fetched; a cached model reports instant, complete progress.
  const [downloading, setDownloading] = useState(false)
  const [device, setDevice] = useState<string | null>(null)
  const [failure, setFailure] = useState<Failure | null>(null)
  const [longMinutes, setLongMinutes] = useState<number | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [restored, setRestored] = useState(false)
  const history = useHistory<CaptionLine[]>([])
  const { reset } = history

  useEffect(() => () => workerRef.current?.terminate(), [])

  // Restore the last project so a reload never loses work.
  useEffect(() => {
    let cancelled = false
    void loadProject().then((saved) => {
      if (cancelled || !saved || !saved.lines.length) return
      setSource(new File([saved.file], saved.name, { type: saved.type }))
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

  // Elapsed seconds while transcribing, so a long run never looks frozen.
  useEffect(() => {
    if (phase !== 'transcribing') return
    const started = Date.now()
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - started) / 1000)), 1000)
    return () => {
      clearInterval(id)
      setElapsed(0)
    }
  }, [phase])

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
        case 'note':
          setTurboNote(true)
          break
        case 'download': {
          const files = downloadsRef.current
          files.set(message.file, { loaded: message.loaded, total: message.total })
          if (message.loaded < message.total) setDownloading(true)
          let loaded = 0
          let total = 0
          for (const f of files.values()) {
            loaded += f.loaded
            total += f.total
          }
          setDownloadMB({ loaded: loaded / 1e6, total: total / 1e6 })
          break
        }
        case 'status':
          setPhase(message.status)
          if (message.status === 'transcribing') {
            downloadsRef.current.clear()
            setDownloadMB(null)
            setDownloading(false)
          }
          break
        case 'result':
          reset(groupWords(message.words))
          setRestored(false)
          setPhase('done')
          break
        case 'error':
          setFailure(classify(new Error(message.message)))
          setPhase('error')
          break
      }
    }
    // A worker that dies (for example out of memory) must not leave the page "working" forever.
    worker.onerror = (event) => {
      workerRef.current = null
      setFailure(classify(new Error(event.message || 'worker crashed')))
      setPhase('error')
    }
    workerRef.current = worker
    return worker
  }

  async function start() {
    if (!file) return
    setSource(file)
    setFailure(null)
    setTurboNote(false)
    setDownloadMB(null)
    setDownloading(false)
    setLongMinutes(null)
    downloadsRef.current.clear()
    setPhase('decoding')
    try {
      const audio = await decodeToMono16k(file)
      const minutes = Math.round(audio.length / 16000 / 60)
      if (minutes >= LONG_FILE_MINUTES) setLongMinutes(minutes)
      const request: WorkerIn = { type: 'transcribe', audio, model, language: language || null }
      getWorker().postMessage(request, [audio.buffer])
    } catch (e) {
      setFailure(classify(e))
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
      <header className="top">
        <label className="lang-switch">
          <span className="sr-only">{t('lang.label')}</span>
          <select
            value={lang}
            aria-label={t('lang.label')}
            onChange={(e) => setLang(e.target.value as Lang)}
          >
            {(Object.keys(LOCALES) as Lang[]).map((code) => (
              <option key={code} value={code}>
                {LOCALES[code].name}
              </option>
            ))}
          </select>
        </label>
      </header>
      <h1>Open Captions</h1>
      <p className="tagline">{t('app.tagline')}</p>

      {!editing && (
        <section className="panel">
          <SourcePicker disabled={busy} onFile={setFile} />
          <div className="row">
            <label>
              {t('input.language')}
              <select
                value={language}
                disabled={busy}
                onChange={(e) => {
                  const next = e.target.value
                  setLanguage(next)
                  // Arabic needs a large model to be accurate; pick one unless the user already chose.
                  if (!modelChosen) setModel(next === 'arabic' ? 'turbo' : 'small')
                }}
              >
                <option value="">{t('input.auto')}</option>
                {LANGUAGES.map((l) => (
                  <option key={l.value} value={l.value}>
                    {l.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('input.model')}
              <select
                value={model}
                disabled={busy}
                onChange={(e) => {
                  setModel(e.target.value as ModelId)
                  setModelChosen(true)
                }}
              >
                <option value="tiny">{t('model.tiny')}</option>
                <option value="base">{t('model.base')}</option>
                <option value="small">{t('model.small')}</option>
                <option value="turbo">{t('model.turbo')}</option>
              </select>
            </label>
          </div>
          {language === 'arabic' && (model === 'tiny' || model === 'base') && (
            <p className="note">{t('warn.arabicSmallModel')}</p>
          )}
          <button onClick={start} disabled={!file || busy}>
            {busy ? t('action.working') : t('action.transcribe')}
          </button>
        </section>
      )}

      {phase !== 'idle' && !editing && (
        <section className="panel" aria-live="polite">
          <strong>
            {phase === 'decoding' && t('phase.decoding')}
            {phase === 'loading' && t(downloading ? 'phase.loadingFirst' : 'phase.loading')}
            {phase === 'transcribing' && t('phase.transcribing', { seconds: elapsed })}
            {phase === 'done' && t('phase.empty')}
            {phase === 'error' && t('phase.error')}
          </strong>
          {device && (
            <small>{t(device === 'webgpu' ? 'device.webgpu' : 'device.wasm')}</small>
          )}
          {phase === 'loading' && downloading && downloadMB && (
            <>
              <progress max={downloadMB.total} value={downloadMB.loaded} />
              <small>
                {t('download.progress', {
                  loaded: downloadMB.loaded.toFixed(0),
                  total: downloadMB.total.toFixed(0),
                })}
              </small>
            </>
          )}
          {device === 'wasm' && busy && <p className="note">{t('warn.cpu')}</p>}
          {turboNote && busy && <p className="note">{t('warn.turboCpu')}</p>}
          {longMinutes !== null && busy && (
            <p className="note">{t('warn.long', { minutes: longMinutes })}</p>
          )}
          {failure && (
            <div className="error" role="alert">
              <p>{t(failure.key)}</p>
              {failure.detail && (
                <details>
                  <summary>{t('error.details')}</summary>
                  <code>{failure.detail}</code>
                </details>
              )}
            </div>
          )}
        </section>
      )}

      {editing && source && (
        <>
          <div className="toolbar">
            <strong>{source.name}</strong>
            {restored && <small>{t('restored')}</small>}
            <button onClick={() => void startOver()}>{t('action.startOver')}</button>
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
