export type PhonicsMode = 'normal' | 'slow' | 'spelling'
export type PhonicsWord = { itemId: string; text: string; spellingSequence: string[] }
export type PhonicsSegment = {
  text: string; src: string; durationSeconds: number; leadingSilenceSeconds: number; trailingSilenceSeconds: number
}
export type PhonicsClip = { id: string; text: string; src: string; durationSeconds: number; segments: PhonicsSegment[] }
let pending: Promise<Map<string, PhonicsClip>> | null = null
const audioFiles = new Map<string, Promise<string>>()
export function phonicsSounds(word: PhonicsWord) { return word.spellingSequence }
export function phonicsLabel(word: PhonicsWord, mode: PhonicsMode) {
  return (mode === 'spelling' ? word.spellingSequence : [word.text]).join(' → ')
}
const validSegment = (step: PhonicsSegment) => Boolean(step && typeof step.text === 'string'
  && /^\/phonics-audio\/segment-[a-f0-9]{24}\.(?:mp3|wav)$/.test(step.src)
  && Number.isFinite(step.durationSeconds) && step.durationSeconds > 0 && step.durationSeconds < 30
  && Number.isFinite(step.leadingSilenceSeconds) && step.leadingSilenceSeconds >= 0
  && Number.isFinite(step.trailingSilenceSeconds) && step.trailingSilenceSeconds >= 0)

export async function loadPhonicsClips(): Promise<Map<string, PhonicsClip>> {
  pending ??= (async () => {
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 4000)
    try {
      const response = await fetch('/phonics-audio/manifest.json', { signal: controller.signal })
      if (!response.ok) throw new Error('Audio manifest unavailable')
      const raw = await response.text()
      if (raw.length > 1500000) throw new Error('Audio manifest too large')
      const data = JSON.parse(raw) as { version: number; entries: (PhonicsClip & { complete: boolean })[] }
      if (data.version !== 2 || !Array.isArray(data.entries)) throw new Error('Invalid audio manifest')
      const entries = new Map<string, PhonicsClip>()
      for (const entry of data.entries) {
        if (!entry || entry.complete !== true || typeof entry.id !== 'string' || typeof entry.text !== 'string'
          || !Array.isArray(entry.segments) || !entry.segments.length || entry.segments.length > 12
          || !entry.segments.every(validSegment)) continue
        entries.set(entry.id, entry)
      }
      return entries
    } catch { pending = null; return new Map<string, PhonicsClip>() }
    finally { clearTimeout(timer) }
  })()
  return pending
}

/** Preload every real step before starting; cache bytes/URLs across cards and replay. */
export function preloadPhonicsFile(src: string): Promise<string> {
  let pendingFile = audioFiles.get(src)
  if (!pendingFile) {
    pendingFile = (async () => {
      const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 8000)
      try {
        const response = await fetch(src, { signal: controller.signal })
        if (!response.ok) throw new Error('Audio file unavailable')
        const data = await response.arrayBuffer()
        if (data.byteLength < 100 || data.byteLength > 2000000) throw new Error('Invalid audio size')
        return URL.createObjectURL(new Blob([data], { type: src.endsWith('.wav') ? 'audio/wav' : 'audio/mpeg' }))
      } catch (error) { audioFiles.delete(src); throw error }
      finally { clearTimeout(timer) }
    })()
    audioFiles.set(src, pendingFile)
  }
  return pendingFile
}

/** Warm native decoding as well as bytes, avoiding a decoder startup at every gap. */
export function preparePhonicsElements(urls: string[]): Promise<HTMLAudioElement[]> {
  return Promise.all(urls.map(url => new Promise<HTMLAudioElement>((resolve, reject) => {
    const element = new Audio(url)
    const timer = setTimeout(() => fail(), 8000)
    const clear = () => {
      clearTimeout(timer)
      element.oncanplay = element.onerror = null
    }
    const ready = () => {
      if (element.readyState < 3) return
      clear(); resolve(element)
    }
    const fail = () => { clear(); element.pause(); reject(new Error('Audio decoder unavailable')) }
    element.preload = 'auto'
    element.oncanplay = ready
    element.onerror = fail
    element.load()
    ready()
  })))
}
