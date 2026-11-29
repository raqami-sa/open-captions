export interface Word {
  text: string
  /** seconds */
  start: number
  /** seconds */
  end: number
}

export type ModelId = 'tiny' | 'base' | 'small' | 'turbo'

export const MODEL_REPOS: Record<ModelId, string> = {
  tiny: 'onnx-community/whisper-tiny_timestamped',
  base: 'onnx-community/whisper-base_timestamped',
  small: 'onnx-community/whisper-small_timestamped',
  turbo: 'onnx-community/whisper-large-v3-turbo_timestamped',
}

export type WorkerIn = {
  type: 'transcribe'
  audio: Float32Array
  model: ModelId
  /** Whisper language name such as "arabic", or null for auto-detect */
  language: string | null
}

export type WorkerOut =
  | { type: 'device'; device: 'webgpu' | 'wasm' }
  | { type: 'download'; file: string; loaded: number; total: number }
  | { type: 'status'; status: 'loading' | 'transcribing' }
  | { type: 'note'; note: 'turboNeedsGpu' }
  | { type: 'result'; words: Word[]; text: string }
  | { type: 'error'; message: string }
