import { env, pipeline, type AutomaticSpeechRecognitionPipeline } from '@huggingface/transformers'
import ortMjs from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url'
import ortWasm from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url'
import { MODEL_REPOS, type ModelId, type WorkerIn, type WorkerOut, type Word } from '../lib/types'

// By default the runtime fetches its WebAssembly files from a public CDN. Serve them from this
// app instead, so nothing but the model download leaves the device and the app can work offline.
if (env.backends.onnx.wasm) env.backends.onnx.wasm.wasmPaths = { mjs: ortMjs, wasm: ortWasm }

const post = (message: WorkerOut) => (self as unknown as Worker).postMessage(message)

type Device = 'webgpu' | 'wasm'

let cached: { key: string; asr: AutomaticSpeechRecognitionPipeline } | null = null

async function hasWebGPU(): Promise<boolean> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu
  if (!gpu) return false
  try {
    return (await gpu.requestAdapter()) !== null
  } catch {
    return false
  }
}

// Quantised weights keep downloads and memory manageable. The large model needs the smaller
// 4-bit encoder to fit in browser memory.
function dtypeFor(model: ModelId, device: Device) {
  if (device === 'wasm') return 'q8' as const
  return model === 'turbo'
    ? ({ encoder_model: 'q4', decoder_model_merged: 'q4' } as const)
    : ({ encoder_model: 'fp32', decoder_model_merged: 'q4' } as const)
}

async function build(model: ModelId, device: Device) {
  const dtype = dtypeFor(model, device)
  return (await pipeline('automatic-speech-recognition', MODEL_REPOS[model], {
    device,
    dtype,
    progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => {
      if (p.status === 'progress' && p.file && p.total) {
        post({ type: 'download', file: p.file, loaded: p.loaded ?? 0, total: p.total })
      }
    },
  })) as AutomaticSpeechRecognitionPipeline
}

/** The large model is far too slow on a CPU, so use Small there and tell the user. */
function downgradeForCpu(model: ModelId): ModelId {
  if (model !== 'turbo') return model
  post({ type: 'note', note: 'turboNeedsGpu' })
  return 'small'
}

async function getPipeline(requested: ModelId) {
  post({ type: 'status', status: 'loading' })
  const preferred: Device = (await hasWebGPU()) ? 'webgpu' : 'wasm'
  const model = preferred === 'wasm' ? downgradeForCpu(requested) : requested
  const key = `${model}:${preferred}`
  if (cached?.key === key) {
    post({ type: 'device', device: preferred })
    return cached.asr
  }
  try {
    const asr = await build(model, preferred)
    cached = { key, asr }
    post({ type: 'device', device: preferred })
    return asr
  } catch (error) {
    if (preferred === 'wasm') throw error
    // WebGPU failed to start: fall back to the slower WASM backend.
    const cpuModel = downgradeForCpu(model)
    const asr = await build(cpuModel, 'wasm')
    cached = { key: `${cpuModel}:wasm`, asr }
    post({ type: 'device', device: 'wasm' })
    return asr
  }
}

self.onmessage = async (event: MessageEvent<WorkerIn>) => {
  const { audio, model, language } = event.data
  try {
    const asr = await getPipeline(model)
    post({ type: 'status', status: 'transcribing' })
    const output = await asr(audio, {
      return_timestamps: 'word',
      chunk_length_s: 30,
      stride_length_s: 5,
      task: 'transcribe',
      ...(language ? { language } : {}),
    })
    type Chunk = { text: string; timestamp: [number | null, number | null] }
    const result = (Array.isArray(output) ? output[0] : output) as {
      text: string
      chunks?: Chunk[]
    }
    const words: Word[] = (result.chunks ?? []).map((chunk) => {
      const [start, end] = chunk.timestamp
      return { text: chunk.text.trim(), start: start ?? 0, end: end ?? start ?? 0 }
    })
    post({ type: 'result', words, text: result.text.trim() })
  } catch (error) {
    post({ type: 'error', message: error instanceof Error ? error.message : String(error) })
  }
}
