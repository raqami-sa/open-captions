import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n/context'
import type { MessageKey } from '../i18n/messages'
import { CaptureError, startCapture, type Capture } from '../lib/capture'
import { LinkError, fetchLink } from '../lib/link'

type Mode = 'file' | 'link' | 'tab'

interface Props {
  disabled: boolean
  onFile: (file: File | null) => void
}

interface Problem {
  key: MessageKey
  vars?: Record<string, string>
  detail?: string
}

const LINK_ERRORS: Record<string, MessageKey> = {
  badUrl: 'link.err.badUrl',
  platform: 'link.err.platform',
  cors: 'link.err.cors',
  notMedia: 'link.err.notMedia',
  helperFailed: 'link.err.helperFailed',
  helperBusy: 'link.err.helperBusy',
}

const TAB_ERRORS: Record<string, MessageKey> = {
  unsupported: 'tab.err.unsupported',
  denied: 'tab.err.denied',
  noAudio: 'tab.err.noAudio',
}

const HELPER_DOCS = 'https://github.com/raqami-sa/open-captions/blob/main/docs/HELPER.md'
const megabytes = (bytes: number) => (bytes / 1e6).toFixed(1)

/** Three ways to choose the media: a local file, a link, or the audio of another browser tab. */
export function SourcePicker({ disabled, onFile }: Props) {
  const { t } = useI18n()
  const [mode, setMode] = useState<Mode>('file')
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [route, setRoute] = useState<'helper' | 'direct' | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [ready, setReady] = useState<File | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [recording, setRecording] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const abortRef = useRef<AbortController | null>(null)
  const captureRef = useRef<Capture | null>(null)

  useEffect(
    () => () => {
      abortRef.current?.abort()
      captureRef.current?.cancel()
    },
    [],
  )

  useEffect(() => {
    if (!recording) return
    const started = Date.now()
    const id = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000)
    return () => {
      clearInterval(id)
      setSeconds(0)
    }
  }, [recording])

  function chooseMode(next: Mode) {
    if (next === mode) return
    abortRef.current?.abort()
    captureRef.current?.cancel()
    captureRef.current = null
    setRecording(false)
    setBusy(false)
    setReady(null)
    setProblem(null)
    onFile(null)
    setMode(next)
  }

  async function getLink() {
    const controller = new AbortController()
    abortRef.current = controller
    setProblem(null)
    setReady(null)
    onFile(null)
    setBusy(true)
    setRoute(null)
    setProgress(null)
    try {
      const { file } = await fetchLink(url, {
        signal: controller.signal,
        onProgress: setProgress,
        onRoute: setRoute,
      })
      setReady(file)
      onFile(file)
    } catch (error) {
      if (error instanceof LinkError && error.code === 'aborted') return
      if (error instanceof LinkError) {
        setProblem({
          key: LINK_ERRORS[error.code] ?? 'error.generic',
          vars: { site: error.detail },
          detail: error.code === 'helperFailed' ? error.detail : undefined,
        })
      } else {
        setProblem({ key: 'error.generic', detail: String(error) })
      }
    } finally {
      setBusy(false)
      abortRef.current = null
    }
  }

  async function beginCapture() {
    setProblem(null)
    setReady(null)
    onFile(null)
    try {
      captureRef.current = await startCapture(() => void finishCapture())
      setRecording(true)
    } catch (error) {
      if (error instanceof CaptureError) setProblem({ key: TAB_ERRORS[error.code] })
      else setProblem({ key: 'error.generic', detail: String(error) })
    }
  }

  async function finishCapture() {
    const capture = captureRef.current
    if (!capture) return
    captureRef.current = null
    setRecording(false)
    const file = await capture.stop()
    setReady(file)
    onFile(file)
  }

  return (
    <div className="source">
      <div className="tabs" role="tablist">
        {(['file', 'link', 'tab'] as const).map((m) => (
          <button
            key={m}
            role="tab"
            aria-selected={mode === m}
            className={mode === m ? 'tab on' : 'tab'}
            disabled={disabled}
            onClick={() => chooseMode(m)}
          >
            {t(`source.${m}`)}
          </button>
        ))}
      </div>

      {mode === 'file' && (
        <label>
          {t('input.file')}
          <input
            type="file"
            accept="video/*,audio/*"
            disabled={disabled}
            onChange={(e) => onFile(e.target.files?.[0] ?? null)}
          />
        </label>
      )}

      {mode === 'link' && (
        <div className="stack">
          <label>
            {t('link.label')}
            <input
              type="url"
              dir="ltr"
              value={url}
              placeholder={t('link.placeholder')}
              disabled={disabled || busy}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && url.trim() && void getLink()}
            />
          </label>
          {busy ? (
            <div className="toolbar">
              <progress max={1} value={progress ?? undefined} />
              <small>{t(route === 'helper' ? 'link.fetchingHelper' : 'link.fetching')}</small>
              <button onClick={() => abortRef.current?.abort()}>{t('action.cancel')}</button>
            </div>
          ) : (
            <button onClick={() => void getLink()} disabled={disabled || !url.trim()}>
              {t('link.get')}
            </button>
          )}
          <small className="muted">
            {t('link.note')}{' '}
            <a href={HELPER_DOCS} target="_blank" rel="noreferrer">
              {t('link.helpLink')}
            </a>
          </small>
        </div>
      )}

      {mode === 'tab' && (
        <div className="stack">
          <p className="muted">{t('tab.intro')}</p>
          {recording ? (
            <div className="toolbar">
              <strong>{t('tab.recording', { seconds })}</strong>
              <button onClick={() => void finishCapture()}>{t('tab.stop')}</button>
            </div>
          ) : (
            <button onClick={() => void beginCapture()} disabled={disabled}>
              {t('tab.start')}
            </button>
          )}
        </div>
      )}

      {ready && mode !== 'file' && (
        <p className="ok" role="status">
          {t('link.ready', { name: ready.name, size: megabytes(ready.size) })}
        </p>
      )}

      {problem && (
        <div className="error" role="alert">
          <p>{t(problem.key, problem.vars)}</p>
          {problem.detail && (
            <details>
              <summary>{t('error.details')}</summary>
              <code>{problem.detail}</code>
            </details>
          )}
        </div>
      )}
    </div>
  )
}
