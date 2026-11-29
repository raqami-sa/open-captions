export type CaptureErrorCode = 'unsupported' | 'denied' | 'noAudio'

export class CaptureError extends Error {
  readonly code: CaptureErrorCode
  constructor(code: CaptureErrorCode) {
    super(code)
    this.name = 'CaptureError'
    this.code = code
  }
}

export interface Capture {
  /** Stop recording and return the recording as a file. */
  stop: () => Promise<File>
  /** Stop and throw the recording away. */
  cancel: () => void
}

const MIME_CANDIDATES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
]

/**
 * MediaRecorder writes WebM files with no duration and no seek index, so the preview cannot
 * seek in them. Re-wrapping the same data (no re-encoding) fixes that.
 */
export async function repairWebm(blob: Blob): Promise<File> {
  try {
    const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Output, WebMOutputFormat } =
      await import('mediabunny')
    const input = new Input({ source: new BlobSource(blob), formats: ALL_FORMATS })
    const output = new Output({ format: new WebMOutputFormat(), target: new BufferTarget() })
    const conversion = await Conversion.init({ input, output })
    if (!conversion.isValid) throw new Error('invalid conversion')
    await conversion.execute()
    input.dispose()
    if (output.target.buffer) {
      return new File([output.target.buffer], 'tab-recording.webm', { type: 'video/webm' })
    }
  } catch {
    /* fall through to the original recording */
  }
  return new File([blob], 'tab-recording.webm', { type: 'video/webm' })
}

/**
 * Record a browser tab's picture and sound. The user plays the video in that tab and the
 * browser hands us its audio, so nothing needs downloading and no server is involved.
 * `onEnded` fires if the user clicks the browser's own "Stop sharing" button.
 */
export async function startCapture(onEnded: () => void): Promise<Capture> {
  if (!navigator.mediaDevices?.getDisplayMedia || typeof MediaRecorder === 'undefined') {
    throw new CaptureError('unsupported')
  }
  let stream: MediaStream
  try {
    // Ask for a sharp, smooth picture; the defaults are low frame rate and low resolution.
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: 30 }, width: { ideal: 1920 }, height: { ideal: 1080 } },
      audio: true,
    })
  } catch {
    throw new CaptureError('denied')
  }
  const stopTracks = () => stream.getTracks().forEach((track) => track.stop())

  if (stream.getAudioTracks().length === 0) {
    stopTracks()
    throw new CaptureError('noAudio')
  }

  const mimeType = MIME_CANDIDATES.find((m) => MediaRecorder.isTypeSupported(m))
  const recorder = new MediaRecorder(stream, {
    ...(mimeType ? { mimeType } : {}),
    // The browser default (about 2.5 Mbit/s) makes tab recordings look muddy.
    videoBitsPerSecond: 8_000_000,
    audioBitsPerSecond: 192_000,
  })
  const chunks: Blob[] = []
  recorder.ondataavailable = (event) => {
    if (event.data.size) chunks.push(event.data)
  }
  recorder.start(1000)
  stream.getVideoTracks()[0]?.addEventListener('ended', onEnded)

  return {
    stop: () =>
      new Promise<File>((resolve) => {
        const finish = () => {
          stopTracks()
          void repairWebm(new Blob(chunks, { type: 'video/webm' })).then(resolve)
        }
        if (recorder.state === 'inactive') return finish()
        recorder.onstop = finish
        recorder.stop()
      }),
    cancel: () => {
      recorder.ondataavailable = null
      recorder.onstop = null
      if (recorder.state !== 'inactive') recorder.stop()
      stopTracks()
    },
  }
}
