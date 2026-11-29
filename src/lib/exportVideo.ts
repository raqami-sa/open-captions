import {
  ALL_FORMATS,
  AudioBufferSink,
  AudioBufferSource,
  BlobSource,
  BufferTarget,
  CanvasSink,
  CanvasSource,
  Input,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  canEncodeAudio,
  canEncodeVideo,
  type AudioCodec,
  type VideoCodec,
} from 'mediabunny'
import type { CaptionLine } from './captions'
import { ensureFonts } from './fonts'
import { coverRegion, drawFrame, type Framing } from './framing'
import { drawCaption } from './renderer'
import { ASPECTS, type AspectId, type CaptionStyle } from './style'

export interface ExportOptions {
  file: File
  lines: CaptionLine[]
  style: CaptionStyle
  aspect: AspectId
  framing: Framing
  onProgress: (fraction: number) => void
  signal: AbortSignal
}

const FPS_FOR_AUDIO_ONLY = 30

async function pickVideoCodec(w: number, h: number): Promise<VideoCodec> {
  for (const codec of ['avc', 'vp9', 'av1'] as const) {
    if (await canEncodeVideo(codec, { width: w, height: h })) return codec
  }
  throw new Error('This browser cannot encode video. Use a current version of Chrome or Edge.')
}

// Browser AAC encoders reject unusual source rates (e.g. 22.05 kHz mono), so always
// resample to standard 48 kHz stereo.
const AUDIO_FORMAT = { sampleRate: 48000, numberOfChannels: 2 }

async function pickAudioCodec(): Promise<AudioCodec | null> {
  for (const codec of ['aac', 'opus'] as const) {
    if (await canEncodeAudio(codec, AUDIO_FORMAT)) return codec
  }
  return null
}

/**
 * Render the video with captions burned in and encode it to MP4, entirely in the browser
 * (WebCodecs). The original audio is re-encoded and kept.
 */
export async function exportMp4({ file, lines, style, aspect, framing, onProgress, signal }: ExportOptions) {
  const { w, h } = ASPECTS[aspect]
  await ensureFonts()

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not available in this browser.')

  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  const output = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() })

  try {
    const videoTrack = await input.getPrimaryVideoTrack()
    const audioTrack = await input.getPrimaryAudioTrack()
    const duration = await input.computeDuration()

    const videoSource = new CanvasSource(canvas, {
      codec: await pickVideoCodec(w, h),
      quality: QUALITY_HIGH,
    })
    output.addVideoTrack(videoSource)

    let audioSource: AudioBufferSource | null = null
    const audioCodec = audioTrack ? await pickAudioCodec() : null
    if (audioTrack && audioCodec) {
      audioSource = new AudioBufferSource({
        codec: audioCodec,
        quality: QUALITY_HIGH,
        transform: AUDIO_FORMAT,
      })
      output.addAudioTrack(audioSource)
    }

    await output.start()

    const renderVideo = async () => {
      if (videoTrack) {
        const srcW = videoTrack.displayWidth
        const srcH = videoTrack.displayHeight
        // Fill: let the decoder crop to the chosen area, so zooming in keeps full sharpness.
        // Fit: decode the whole frame and draw it over a blurred copy ourselves.
        const region = coverRegion(srcW, srcH, w, h, framing)
        const sink =
          framing.fit === 'cover'
            ? new CanvasSink(videoTrack, {
                width: w,
                height: h,
                fit: 'fill',
                crop: {
                  left: Math.round(region.x),
                  top: Math.round(region.y),
                  width: Math.max(2, Math.round(region.w)),
                  height: Math.max(2, Math.round(region.h)),
                },
                poolSize: 3,
              })
            : new CanvasSink(videoTrack, { width: Math.min(srcW, w), poolSize: 3 })
        for await (const frame of sink.canvases()) {
          if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError')
          if (framing.fit === 'cover') {
            ctx.drawImage(frame.canvas, 0, 0, w, h)
          } else {
            drawFrame(ctx, frame.canvas, frame.canvas.width, frame.canvas.height, w, h, framing)
          }
          drawCaption(ctx, w, h, lines, frame.timestamp, style)
          await videoSource.add(frame.timestamp, frame.duration)
          onProgress(Math.min(1, frame.timestamp / duration))
        }
      } else {
        // Audio-only input: render captions on a black background.
        const total = Math.ceil(duration * FPS_FOR_AUDIO_ONLY)
        for (let i = 0; i < total; i++) {
          if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError')
          const t = i / FPS_FOR_AUDIO_ONLY
          ctx.fillStyle = '#000'
          ctx.fillRect(0, 0, w, h)
          drawCaption(ctx, w, h, lines, t, style)
          await videoSource.add(t, 1 / FPS_FOR_AUDIO_ONLY)
          onProgress(Math.min(1, t / duration))
        }
      }
    }

    const copyAudio = async () => {
      if (!audioSource || !audioTrack) return
      const sink = new AudioBufferSink(audioTrack)
      for await (const chunk of sink.buffers()) {
        if (signal.aborted) throw new DOMException('Export cancelled', 'AbortError')
        await audioSource.add(chunk.buffer)
      }
    }

    await Promise.all([renderVideo(), copyAudio()])
    await output.finalize()
    const buffer = output.target.buffer
    if (!buffer) throw new Error('Export produced no data.')
    return new Blob([buffer], { type: 'video/mp4' })
  } catch (error) {
    await output.cancel().catch(() => undefined)
    throw error
  } finally {
    input.dispose()
  }
}
