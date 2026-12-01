/** A single cancellable audio session shared by every reading screen. */
type Owner = symbol
type EffectKind = 'correct' | 'retry' | 'complete' | 'tap'
type Sample = { text: string; src: string; durationSeconds: number; complete?: boolean }
type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'ended' | 'error'
type Snapshot = {
  owner: Owner | null; busy: boolean; message: string; muted: boolean; volume: number; musicEnabled: boolean
  status: PlaybackStatus; text: string; duration: number | null; position: number; progress: number; kind: 'file' | 'tts' | 'recording' | null; rate: number
}
function preference(name: string): unknown {
  try { return JSON.parse(localStorage.getItem(name) ?? 'null') } catch { return null }
}
const storedVolume = preference('netxinh.reading.volume')
const storedRate = preference('netxinh.reading.rate')
let snapshot: Snapshot = {
  owner: null, busy: false, message: '', musicEnabled: false,
  muted: preference('netxinh.reading.muted') === true,
  volume: typeof storedVolume === 'number' && Number.isFinite(storedVolume) ? Math.max(0, Math.min(1, storedVolume)) : 0.7,
  status: 'idle', text: '', duration: null, position: 0, progress: 0, kind: null,
  rate: typeof storedRate === 'number' && storedRate >= 0.5 && storedRate <= 1.25 ? storedRate : 0.88,
}
const listeners = new Set<() => void>()
let generation = 0
let activeElement: HTMLAudioElement | null = null
let utterance: SpeechSynthesisUtterance | null = null
let context: AudioContext | null = null
let musicTimer: ReturnType<typeof setInterval> | null = null
let replayAction: (() => Promise<boolean>) | null = null
const tones = new Map<OscillatorNode, { gain: GainNode; level: number }>()
let samples: Promise<Map<string, Sample>> | null = null
const key = (text: string) => text.normalize('NFC').toLocaleLowerCase('vi').replace(/\s+/gu, ' ').trim().replace(/[.,;:!?]+$/gu, '')
function update(values: Partial<Snapshot>) { snapshot = { ...snapshot, ...values }; for (const listener of listeners) listener() }
export const subscribeAudio = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export const audioSnapshot = () => snapshot

async function loadSamples(path: string, folder: string, requireComplete: boolean): Promise<Map<string, Sample>> {
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 4000)
    try {
      const response = await fetch(path, { signal: controller.signal })
      if (!response.ok) throw new Error('Sample manifest unavailable')
      const body = await response.text()
      if (body.length > 300000) throw new Error('Sample manifest too large')
      const manifest = JSON.parse(body) as { version?: number; entries?: Sample[] }
      if (manifest.version !== 1 || !Array.isArray(manifest.entries)) throw new Error('Invalid sample manifest')
      const entries = new Map<string, Sample>()
      for (const sample of manifest.entries) {
        if (!sample || typeof sample !== 'object') continue
        if (typeof sample.text === 'string' && typeof sample.src === 'string' && sample.src.startsWith(folder)
          && /^[a-zA-Z0-9._-]+\.mp3$/.test(sample.src.slice(folder.length)) && (!requireComplete || sample.complete === true)
          && Number.isFinite(sample.durationSeconds) && sample.durationSeconds > 0 && sample.durationSeconds <= 120
          && !entries.has(key(sample.text))) entries.set(key(sample.text), sample)
      }
      return entries
    } catch { return new Map<string, Sample>() }
    finally { clearTimeout(timer) }
}
export function preloadReadingSamples(): Promise<Map<string, Sample>> {
  samples ??= Promise.all([
    loadSamples('/reading-samples/manifest.json', '/reading-samples/', false),
    loadSamples('/learning-voice/manifest.json', '/learning-voice/', true),
  ]).then(([recordings, teachingVoice]) => new Map([...recordings, ...teachingVoice]))
  return samples
}

export function stopReadingAudio(except?: HTMLAudioElement) {
  generation++
  if (activeElement && activeElement !== except) {
    activeElement.onended = activeElement.onerror = null
    activeElement.onvolumechange = null
    activeElement.onpause = activeElement.onplaying = activeElement.ontimeupdate = activeElement.onloadedmetadata = null
    activeElement.pause()
    // Retain a recorded blob's source so the learner can listen again.
    if (!activeElement.src.startsWith('blob:')) { activeElement.removeAttribute('src'); activeElement.load() }
  }
  activeElement = null
  if (utterance) utterance.onend = utterance.onerror = utterance.onboundary = utterance.onpause = utterance.onresume = null
  utterance = null
  if ('speechSynthesis' in window) window.speechSynthesis.cancel()
  if (musicTimer) clearInterval(musicTimer)
  musicTimer = null
  for (const node of tones.keys()) { try { node.stop() } catch { /* already stopped */ } }
  tones.clear()
  update({ owner: null, busy: false, musicEnabled: false, message: '', status: 'idle', text: '', duration: null, position: 0, progress: 0, kind: null })
}
export function stopOwnedAudio(owner: Owner) { if (snapshot.owner === owner) stopReadingAudio() }
function begin(owner: Owner) { stopReadingAudio(); update({ owner }); return generation }
function current(request: number) { return request === generation }

function trackElement(element: HTMLAudioElement, request: number) {
  const position = () => {
    if (!current(request)) return
    const duration = Number.isFinite(element.duration) && element.duration > 0 ? element.duration : null
    update({ duration, position: element.currentTime, progress: duration ? Math.min(1, element.currentTime / duration) : 0 })
  }
  element.onloadedmetadata = position
  element.ontimeupdate = position
  element.onpause = () => { if (current(request) && !element.ended) update({ status: 'paused', busy: false }) }
  element.onplaying = () => { if (current(request)) update({ status: 'playing', busy: true }) }
  element.onended = () => { if (current(request)) update({ status: 'ended', busy: false, position: element.duration, progress: 1 }) }
  element.playbackRate = snapshot.rate
  element.preservesPitch = true
}

export function playRecordedAudio(owner: Owner, element: HTMLAudioElement) {
  stopReadingAudio(element)
  activeElement = element
  element.volume = snapshot.muted ? 0 : snapshot.volume
  trackElement(element, generation)
  element.onvolumechange = () => {
    if (activeElement === element && snapshot.muted && element.volume > 0) element.volume = 0
  }
  update({ owner, status: 'playing', text: 'Bản ghi của bé', kind: 'recording' })
}

async function playFile(owner: Owner, request: number, src: string, message: string): Promise<boolean> {
  if (!current(request)) return false
  const element = new Audio(src)
  activeElement = element; element.volume = snapshot.volume
  trackElement(element, request)
  update({ status: 'loading', kind: 'file' })
  element.onended = () => {
    if (!current(request)) return
    if (!Number.isFinite(element.duration) || element.duration <= 0 || element.error) {
      update({ status: 'error', busy: false, message: 'Bản đọc chưa đầy đủ. Bé thử nghe lại nhé.' })
      return
    }
    update({ status: 'ended', busy: false, position: element.duration, progress: 1, message: 'Đã nghe xong. Bé có thể bấm để nghe lại nhé.' })
  }
  element.onerror = () => {
    if (!current(request)) return
    element.pause(); activeElement = null
    update({ status: 'error', busy: false, message: 'Chưa tải được âm thanh. Bé thử nghe lại nhé.' })
  }
  try {
    await element.play()
    if (!current(request)) { element.pause(); return false }
    update({ owner, status: 'playing', busy: true, message })
    return true
  } catch {
    if (current(request)) { activeElement = null; update({ status: 'error', busy: false, message: 'Chưa phát được âm thanh. Bé thử nghe lại nhé.' }) }
    return false
  }
}

export async function speakReadingText(owner: Owner, text: string): Promise<boolean> {
  const request = begin(owner)
  replayAction = () => speakReadingText(owner, text)
  update({ text, status: 'loading' })
  if (snapshot.muted) { update({ status: 'idle', message: 'Âm thanh đang tắt. Bé bật loa rồi nghe mẫu nhé.' }); return false }
  const recording = (await preloadReadingSamples()).get(key(text))
  if (!current(request)) return false
  if (recording) {
    const played = await playFile(owner, request, recording.src, 'Đang nghe bản đọc mẫu tiếng Việt…')
    if (played || !current(request)) return played
  }
  if (!('speechSynthesis' in window)) { update({ status: 'error', message: 'Chưa có bản đọc mẫu cho nội dung này trên thiết bị. Ba mẹ đọc mẫu cho bé nhé.' }); return false }
  let available = window.speechSynthesis.getVoices()
  if (!available.length) {
    await new Promise<void>((resolve) => {
      const ready = () => { clearTimeout(timer); window.speechSynthesis.removeEventListener('voiceschanged', ready); resolve() }
      const timer = setTimeout(ready, 800)
      window.speechSynthesis.addEventListener('voiceschanged', ready, { once: true })
    })
    available = window.speechSynthesis.getVoices()
  }
  if (!current(request)) return false
  const vietnameseVoices = available.filter((voice) => /^vi(?:-|_)/iu.test(voice.lang) || voice.lang.toLowerCase() === 'vi')
  const vietnamese = vietnameseVoices.find((voice) => /hoai.?my|hoài.?my|female|nữ/iu.test(voice.name)) ?? vietnameseVoices[0]
  if (!vietnamese) {
    update({ status: 'error', message: recording
      ? 'Chưa phát được bản thu và thiết bị chưa có giọng tiếng Việt. Bé thử nghe lại hoặc nhờ ba mẹ đọc mẫu nhé.'
      : 'Nội dung này chưa có bản thu và thiết bị chưa có giọng tiếng Việt. Ba mẹ đọc mẫu hoặc thêm giọng vi-VN nhé.' })
    return false
  }
  const next = new SpeechSynthesisUtterance(text)
  utterance = next
  next.lang = 'vi-VN'; next.voice = vietnamese; next.rate = snapshot.rate; next.pitch = 1.08; next.volume = snapshot.volume
  next.onboundary = (event) => { if (current(request)) update({ progress: Math.min(0.99, event.charIndex / Math.max(1, text.length)) }) }
  next.onpause = () => { if (current(request)) update({ status: 'paused', busy: false }) }
  next.onresume = () => { if (current(request)) update({ status: 'playing', busy: true }) }
  next.onend = () => { if (current(request)) { utterance = null; update({ status: 'ended', progress: 1, busy: false, message: 'Đã nghe xong. Bé có thể bấm để nghe lại nhé.' }) } }
  next.onerror = () => { if (current(request)) { utterance = null; update({ status: 'error', busy: false, message: 'Chưa phát được âm mẫu. Bé thử nghe lại nhé.' }) } }
  update({ status: 'playing', kind: 'tts', busy: true, message: 'Đang nghe mẫu bằng giọng tiếng Việt trên thiết bị…' })
  window.speechSynthesis.speak(next)
  return true
}

export async function playReadingAnimal(owner: Owner, animal: string): Promise<boolean> {
  const request = begin(owner)
  replayAction = () => playReadingAnimal(owner, animal)
  update({ text: 'Tiếng con vật', kind: 'file' })
  if (snapshot.muted) { update({ status: 'idle', message: 'Âm thanh đang tắt. Bé bật loa để nghe tiếng con vật nhé.' }); return false }
  if (!['dog', 'cat', 'rooster', 'duck', 'cow', 'bird'].includes(animal)) { update({ message: 'Chưa có bản thu tiếng con vật này.' }); return false }
  return playFile(owner, request, '/reading-audio/' + animal + (new Audio().canPlayType('audio/ogg') ? '.ogg' : '.mp3'), 'Đang nghe tiếng con vật. Đây là âm thanh khác với cách đọc tên nhé.')
}

function tone(frequency: number, delay: number, duration: number, level: number) {
  if (snapshot.muted || snapshot.volume === 0) return
  context ??= new AudioContext()
  void context.resume().catch(() => undefined)
  const ctx = context, oscillator = ctx.createOscillator(), gain = ctx.createGain(), time = ctx.currentTime + delay
  oscillator.type = 'sine'; oscillator.frequency.value = frequency
  gain.gain.setValueAtTime(0, time)
  gain.gain.linearRampToValueAtTime(Math.max(0.0001, snapshot.volume * level), time + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, time + duration)
  oscillator.connect(gain); gain.connect(ctx.destination); tones.set(oscillator, { gain, level })
  oscillator.start(time); oscillator.stop(time + duration + 0.01)
  oscillator.onended = () => { tones.delete(oscillator); oscillator.disconnect(); gain.disconnect() }
}
export function readingEffect(kind: EffectKind) {
  if (snapshot.muted || snapshot.status === 'playing' || snapshot.status === 'paused' || !('AudioContext' in window)) return
  try {
    const notes = kind === 'complete' ? [523, 659, 784] : kind === 'correct' ? [659, 784] : kind === 'retry' ? [440, 392] : [660]
    notes.forEach((frequency, index) => tone(frequency, index * 0.12, 0.17, 0.08))
  } catch { /* Optional sound never blocks a learning action. */ }
}
export function pauseReadingAudio() {
  if (activeElement && !activeElement.paused) activeElement.pause()
  else if (utterance && 'speechSynthesis' in window) window.speechSynthesis.pause()
}
export async function resumeReadingAudio() {
  if (snapshot.muted) return
  if (activeElement) {
    try { await activeElement.play() } catch { update({ status: 'error', busy: false, message: 'Chưa tiếp tục được âm thanh. Bé nghe lại nhé.' }) }
  } else if (utterance && 'speechSynthesis' in window) window.speechSynthesis.resume()
}
export function seekReadingAudio(seconds: number) {
  if (!activeElement || !Number.isFinite(activeElement.duration) || !Number.isFinite(seconds)) return
  activeElement.currentTime = Math.max(0, Math.min(activeElement.duration, seconds))
  update({ position: activeElement.currentTime, progress: activeElement.currentTime / activeElement.duration })
}
export function setReadingRate(rate: number) {
  if (!Number.isFinite(rate) || rate < 0.5 || rate > 1.25) return
  if (activeElement) activeElement.playbackRate = rate
  if (utterance) update({ message: 'Tốc độ mới sẽ được dùng khi bé bấm nghe lại, để giữ nguyên phần đang đọc.' })
  update({ rate })
  try { localStorage.setItem('netxinh.reading.rate', JSON.stringify(rate)) } catch { /* session preference */ }
}
export async function replayReadingAudio() { if (replayAction) return replayAction(); return false }
export function setReadingMuted(value: boolean) {
  stopReadingAudio(); update({ muted: value })
  try { localStorage.setItem('netxinh.reading.muted', JSON.stringify(value)) } catch { /* session preference */ }
}
export function setReadingVolume(value: number) {
  if (!Number.isFinite(value)) return
  const volume = Math.max(0, Math.min(1, value))
  if (activeElement) activeElement.volume = snapshot.muted ? 0 : volume
  if (utterance) utterance.volume = snapshot.muted ? 0 : volume
  if (context) for (const { gain, level } of tones.values()) gain.gain.setTargetAtTime(snapshot.muted ? 0 : volume * level, context.currentTime, 0.03)
  update({ volume })
  try { localStorage.setItem('netxinh.reading.volume', JSON.stringify(volume)) } catch { /* session preference */ }
}
export function setReadingMusic(owner: Owner, enabled: boolean) {
  const request = begin(owner)
  if (!enabled || snapshot.muted || !('AudioContext' in window)) return
  try {
    let index = 0
    const melody = [261.63, 329.63, 392, 329.63, 293.66, 349.23, 440, 349.23]
    const play = () => { if (current(request)) tone(melody[index++ % melody.length], 0, 1.3, 0.035) }
    play(); musicTimer = setInterval(play, 800)
    update({ musicEnabled: true, message: 'Nhạc nền nhẹ đang bật. Nhạc sẽ dừng khi bé nghe mẫu hoặc ghi âm.' })
  } catch { update({ message: 'Chưa phát được nhạc trên thiết bị này.' }) }
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden) stopReadingAudio() })
