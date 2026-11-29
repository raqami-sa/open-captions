const WHISPER_SAMPLE_RATE = 16000

/**
 * Decode any audio/video file the browser can play into mono Float32 PCM at
 * 16 kHz, which is what Whisper expects. Runs entirely on the user's device.
 */
export async function decodeToMono16k(file: File): Promise<Float32Array> {
  const bytes = await file.arrayBuffer()
  const ctx = new AudioContext({ sampleRate: WHISPER_SAMPLE_RATE })
  try {
    let decoded: AudioBuffer
    try {
      decoded = await ctx.decodeAudioData(bytes)
    } catch {
      throw new Error(
        'Could not read audio from this file. Try an MP4, MOV, WebM, MP3 or WAV file.',
      )
    }
    const channels = decoded.numberOfChannels
    const mono = new Float32Array(decoded.length)
    for (let c = 0; c < channels; c++) {
      const data = decoded.getChannelData(c)
      for (let i = 0; i < data.length; i++) mono[i] += data[i] / channels
    }
    return mono
  } finally {
    void ctx.close()
  }
}
