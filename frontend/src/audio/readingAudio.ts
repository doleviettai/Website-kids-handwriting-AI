import { loadPhonicsClips, preloadPhonicsFile, preparePhonicsElements, phonicsLabel, type PhonicsSegment, type PhonicsMode, type PhonicsWord } from './phonics'
/** A single cancellable audio session shared by every reading screen. */
type Owner = symbol
type EffectKind = 'correct' | 'retry' | 'complete' | 'tap'
type Sample = { text: string; src: string; durationSeconds: number; complete?: boolean }
type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'ended' | 'error'
type Snapshot = {
  owner: Owner | null; busy: boolean; message: string; muted: boolean; volume: number; musicEnabled: boolean
  status: PlaybackStatus; text: string; duration: number | null; position: number; progress: number; kind: 'file' | 'tts' | 'recording' | null; rate: number; sessionId: string | null; segment: number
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
  sessionId: null, segment: -1, status: 'idle', text: '', duration: null, position: 0, progress: 0, kind: null,
  rate: typeof storedRate === 'number' && storedRate >= 0.5 && storedRate <= 1.25 ? storedRate : 0.88,
}
const listeners = new Set<() => void>()
let generation = 0
let activeElement: HTMLAudioElement | null = null
let utterance: SpeechSynthesisUtterance | null = null
let context: AudioContext | null = null
let musicTimer: ReturnType<typeof setInterval> | null = null
let disposePlayback: (() => void) | null = null
let activeRateScale = 1
let observedStartLatency = 0
let activeQueue: { steps: PhonicsSegment[]; elements: HTMLAudioElement[]; index: number } | null = null
let gap: { timer: ReturnType<typeof setTimeout> | null; remaining: number; started: number; next: () => void } | null = null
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
          && /^[a-zA-Z0-9._-]+\.(?:mp3|wav)$/.test(sample.src.slice(folder.length)) && (!requireComplete || sample.complete === true)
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
    loadSamples('/phonics-audio/segments-manifest.json', '/phonics-audio/', true),
  ]).then(([recordings, teachingVoice, pronunciation]) => new Map([...teachingVoice, ...pronunciation, ...recordings]))
  return samples
}

export function stopReadingAudio(except?: HTMLAudioElement) {
  generation++
  disposePlayback?.(); disposePlayback = null
  if (gap?.timer) clearTimeout(gap.timer)
  gap = null; activeQueue = null; activeRateScale = 1; observedStartLatency = 0
  if (activeElement && activeElement !== except) {
    activeElement.onended = activeElement.onerror = null
    activeElement.onvolumechange = null
    activeElement.onpause = activeElement.onplaying = activeElement.ontimeupdate = activeElement.onloadedmetadata = activeElement.onwaiting = activeElement.onstalled = null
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
  update({ owner: null, busy: false, musicEnabled: false, message: '', sessionId: null, segment: -1, status: 'idle', text: '', duration: null, position: 0, progress: 0, kind: null })
}
export function stopOwnedAudio(owner: Owner) { if (snapshot.owner === owner) stopReadingAudio() }
function begin(owner: Owner) { stopReadingAudio(); update({ owner }); return generation }
function current(request: number) { return request === generation }

function trackElement(element: HTMLAudioElement, request: number) {
  const position = () => {
    if (!current(request)) return
    const duration = Number.isFinite(element.duration) && element.duration > 0 ? element.duration : null
    const fraction = duration ? Math.min(1, element.currentTime / duration) : 0
    update({ duration: activeQueue ? null : duration, position: element.currentTime,
      progress: activeQueue ? (activeQueue.index + fraction) / activeQueue.steps.length : fraction,
      segment: activeQueue?.index ?? -1 })
  }
  element.onloadedmetadata = position
  element.ontimeupdate = position
  element.onpause = () => { if (current(request) && !element.ended) update({ status: 'paused', busy: false }) }
  element.onplaying = () => { if (current(request)) update({ status: 'playing', busy: true }) }
  element.onended = () => { if (current(request)) update({ status: 'ended', busy: false, position: element.duration, progress: 1 }) }
  element.playbackRate = snapshot.rate * activeRateScale
  element.preservesPitch = true
  if (element.readyState > 0) position()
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

async function playFile(owner: Owner, request: number, src: string, message: string,
  fallback?: () => void, expectedDuration?: number, onComplete?: () => void, prepared?: HTMLAudioElement): Promise<boolean> {
  if (!current(request)) return false
  const element = prepared ?? new Audio(src)
  activeElement = element; element.volume = snapshot.volume
  trackElement(element, request)
  update({ status: 'loading', kind: 'file', busy: true })
  return new Promise<boolean>((resolve) => {
    let failed = false, buffering = true, measuredStart = false
    let playRequestedAt = performance.now()
    let timer = setTimeout(() => fail(), 12000)
    const dispose = () => { clearTimeout(timer); resolve(false) }
    disposePlayback = dispose
    const fail = () => {
      if (failed || !current(request)) return
      failed = true; clearTimeout(timer)
      element.onended = element.onerror = element.onpause = element.onplaying = element.ontimeupdate = element.onloadedmetadata = element.onwaiting = element.onstalled = null
      element.pause()
      if (activeElement === element) activeElement = null
      disposePlayback = null
      resolve(false)
      if (fallback) fallback()
      else update({ status: 'error', busy: false, message: 'Chưa tải được âm thanh. Bé thử nghe lại nhé.' })
    }
    element.onended = () => {
      clearTimeout(timer)
      if (!current(request) || failed) return
      disposePlayback = null
      if (!Number.isFinite(element.duration) || element.duration <= 0 || element.error
        || (expectedDuration && element.duration < expectedDuration - .12)) { fail(); return }
      if (onComplete) {
        element.ontimeupdate = element.onloadedmetadata = element.onpause = element.onplaying = element.onwaiting = element.onstalled = null
        onComplete(); return
      }
      update({ status: 'ended', busy: false, position: element.duration, progress: 1, segment: -1,
        message: 'Đã nghe xong. Bé có thể bấm để nghe lại nhé.' })
    }
    element.onerror = fail
    element.onwaiting = element.onstalled = () => {
      if (!current(request) || failed || element.paused || element.readyState >= 3) return
      if (!buffering) { buffering = true; clearTimeout(timer); timer = setTimeout(fail, 12000) }
      update({ status: 'loading', busy: true, message: 'Đang tải tiếp âm thanh. Bé chờ một chút nhé…' })
    }
    element.onplaying = () => {
      if (!measuredStart && activeQueue) {
        observedStartLatency = Math.max(0, performance.now() - playRequestedAt)
        measuredStart = true
      }
      buffering = false; clearTimeout(timer)
      if (current(request) && !failed) update({ status: 'playing', busy: true, message, segment: activeQueue?.index ?? -1 })
    }
    element.onpause = () => {
      buffering = false; clearTimeout(timer)
      if (current(request) && !failed && !element.ended) update({ status: 'paused', busy: false })
    }
    playRequestedAt = performance.now()
    void element.play().then(() => {
      buffering = false; clearTimeout(timer)
      if (!current(request) || failed) { element.pause(); resolve(false); return }
      update({ owner, status: 'playing', busy: true, message, segment: activeQueue?.index ?? -1 })
      resolve(true)
    }).catch(fail)
  })
}

async function vietnameseVoice(request: number) {
  if (!('speechSynthesis' in window)) return null
  let available = window.speechSynthesis.getVoices()
  if (!available.length) {
    await new Promise<void>((resolve) => {
      const ready = () => { clearTimeout(timer); window.speechSynthesis.removeEventListener('voiceschanged', ready); resolve() }
      const timer = setTimeout(ready, 800)
      window.speechSynthesis.addEventListener('voiceschanged', ready, { once: true })
    })
    available = window.speechSynthesis.getVoices()
  }
  if (!current(request)) return null
  const voices = available.filter((voice) => /^vi(?:-|_|$)/iu.test(voice.lang))
  return voices.find((voice) => /hoai.?my|hoài.?my|female|nữ/iu.test(voice.name)) ?? voices[0] ?? null
}

async function browserSequence(request: number, texts: string[], rate: number, gaps: number[] = []): Promise<boolean> {
  const voice = await vietnameseVoice(request)
  if (!current(request)) return false
  if (!voice) {
    update({ status: 'error', busy: false, message: 'Chưa tải được bản mẫu và thiết bị chưa có giọng tiếng Việt. Bé thử lại hoặc nhờ ba mẹ đọc mẫu nhé.' })
    return false
  }
  const play = (index: number) => {
    if (!current(request)) return
    const text = texts[index], next = new SpeechSynthesisUtterance(text)
    utterance = next
    next.lang = 'vi-VN'; next.voice = voice; next.rate = rate; next.pitch = 1; next.volume = snapshot.volume
    next.onboundary = (event) => { if (current(request)) update({ progress: (index + Math.min(.99, event.charIndex / Math.max(1, text.length))) / texts.length }) }
    next.onpause = () => { if (current(request)) update({ status: 'paused', busy: false }) }
    next.onresume = () => { if (current(request)) update({ status: 'playing', busy: true }) }
    next.onend = () => {
      if (!current(request)) return
      utterance = null
      if (index + 1 === texts.length) {
        update({ status: 'ended', progress: 1, busy: false, segment: -1, message: 'Đã nghe xong. Bé có thể nghe lại nhé.' })
      } else {
        const advance = () => { gap = null; play(index + 1) }
        gap = { timer: null, remaining: gaps[index] ?? 200, started: performance.now(), next: advance }
        gap.timer = setTimeout(advance, gap.remaining)
        update({ segment: -1, progress: (index + 1) / texts.length })
      }
    }
    next.onerror = () => {
      if (current(request)) { utterance = null; update({ status: 'error', busy: false, message: 'Giọng đọc trên thiết bị chưa hoạt động. Bé thử nghe lại nhé.' }) }
    }
    update({ status: 'playing', kind: 'tts', busy: true, segment: index,
      message: 'Đang dùng giọng tiếng Việt trên thiết bị vì chưa tải được bản mẫu…' })
    try { window.speechSynthesis.speak(next) }
    catch {
      if (current(request)) { utterance = null; update({ status: 'error', busy: false, message: 'Chưa khởi động được giọng đọc trên thiết bị. Bé thử lại nhé.' }) }
    }
  }
  activeQueue = null
  update({ duration: null, position: 0 })
  play(0)
  return true
}

export async function speakReadingText(owner: Owner, text: string): Promise<boolean> {
  const request = begin(owner)
  replayAction = () => speakReadingText(owner, text)
  update({ text, status: 'loading', busy: true })
  if (snapshot.muted) { update({ status: 'idle', busy: false, message: 'Âm thanh đang tắt. Bé bật loa rồi nghe mẫu nhé.' }); return false }
  const recording = (await preloadReadingSamples()).get(key(text))
  if (!current(request)) return false
  if (recording) {
    return playFile(owner, request, recording.src, 'Đang nghe bản đọc mẫu tiếng Việt…',
      () => { void browserSequence(request, [text], snapshot.rate) }, recording.durationSeconds)
  }
  return browserSequence(request, [text], snapshot.rate)
}

export async function speakPhonics(owner: Owner, word: PhonicsWord, mode: PhonicsMode): Promise<boolean> {
  const request = begin(owner)
  replayAction = () => speakPhonics(owner, word, mode)
  const texts = mode === 'spelling' ? word.spellingSequence : [word.text]
  update({ text: phonicsLabel(word, mode), sessionId: word.itemId + ':' + mode, status: 'loading', busy: true })
  if (snapshot.muted) { update({ status: 'idle', busy: false, message: 'Âm thanh đang tắt. Bé bật loa rồi nghe nhé.' }); return false }
  const fallback = () => {
    activeQueue = null
    void browserSequence(request, texts, mode === 'slow' ? .75 : .88, texts.slice(1).map(() => 200))
  }
  const clip = (await loadPhonicsClips()).get(word.itemId + ':' + (mode === 'slow' ? 'normal' : mode))
  if (!current(request)) return false
  if (!clip || clip.segments.map(step => step.text).join('\0') !== texts.join('\0')) { fallback(); return false }
  let urls: string[]
  try { urls = await Promise.all(clip.segments.map(step => preloadPhonicsFile(step.src))) }
  catch { if (current(request)) fallback(); return false }
  if (!current(request)) return false
  let elements: HTMLAudioElement[]
  try { elements = await preparePhonicsElements(urls) }
  catch { if (current(request)) fallback(); return false }
  if (!current(request)) return false
  activeRateScale = (mode === 'slow' ? .85 : 1) / .88
  if (mode !== 'spelling') {
    return playFile(owner, request, urls[0], 'Đang nghe tiếng hoàn chỉnh, đủ thanh điệu…', fallback, clip.segments[0].durationSeconds, undefined, elements[0])
  }
  const queue = { steps: clip.segments, elements, index: 0 }
  activeQueue = queue
  const playStep = (): Promise<boolean> => {
    if (!current(request) || activeQueue !== queue) return Promise.resolve(false)
    const step = queue.steps[queue.index]
    return playFile(owner, request, urls[queue.index], 'Đang đọc: ' + step.text, fallback, step.durationSeconds, () => {
      if (!current(request) || activeQueue !== queue) return
      if (queue.index + 1 === queue.steps.length) {
        activeQueue = null
        update({ status: 'ended', busy: false, duration: null, progress: 1, segment: -1,
          message: 'Đã nghe hết chuỗi đánh vần. Bé có thể phát lại toàn bộ nhé.' })
        return
      }
      const next = queue.steps[queue.index + 1], rate = snapshot.rate * activeRateScale
      // ended is the only completion signal. This timer adds a short pause AFTER
      // completion, compensating silence already present in both real files.
      const delay = Math.max(0, 200 - Math.min(40, observedStartLatency) - 1000 * (step.trailingSilenceSeconds + next.leadingSilenceSeconds) / rate)
      const advance = () => {
        gap = null
        if (current(request) && activeQueue === queue) { queue.index++; void playStep() }
      }
      update({ status: 'playing', busy: true, duration: null, segment: -1, progress: (queue.index + 1) / queue.steps.length })
      gap = { timer: null, remaining: delay, started: performance.now(), next: advance }
      gap.timer = setTimeout(advance, delay)
    }, queue.elements[queue.index])
  }
  return playStep()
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
  if (snapshot.muted || snapshot.status === 'loading' || snapshot.status === 'playing' || snapshot.status === 'paused' || !('AudioContext' in window)) return
  try {
    const notes = kind === 'complete' ? [523, 659, 784] : kind === 'correct' ? [659, 784] : kind === 'retry' ? [440, 392] : [660]
    notes.forEach((frequency, index) => tone(frequency, index * 0.12, 0.17, 0.08))
  } catch { /* Optional sound never blocks a learning action. */ }
}
export function pauseReadingAudio() {
  if (gap) {
    if (gap.timer) { clearTimeout(gap.timer); gap.timer = null; gap.remaining = Math.max(0, gap.remaining - (performance.now() - gap.started)) }
    update({ status: 'paused', busy: false })
  } else if (activeElement && !activeElement.paused) activeElement.pause()
  else if (utterance && 'speechSynthesis' in window) window.speechSynthesis.pause()
}
export async function resumeReadingAudio() {
  if (snapshot.muted) return
  if (gap) {
    if (!gap.timer) { gap.started = performance.now(); gap.timer = setTimeout(gap.next, gap.remaining); update({ status: 'playing', busy: true }) }
  } else if (activeElement) {
    try { await activeElement.play() } catch { update({ status: 'error', busy: false, message: 'Chưa tiếp tục được âm thanh. Bé nghe lại nhé.' }) }
  } else if (utterance && 'speechSynthesis' in window) window.speechSynthesis.resume()
}
export function seekReadingAudio(seconds: number) {
  if (activeQueue || !activeElement || !Number.isFinite(activeElement.duration) || !Number.isFinite(seconds)) return
  activeElement.currentTime = Math.max(0, Math.min(activeElement.duration, seconds))
  update({ position: activeElement.currentTime, progress: activeElement.currentTime / activeElement.duration })
}
export function setReadingRate(rate: number) {
  if (!Number.isFinite(rate) || rate < 0.5 || rate > 1.25) return
  if (activeElement) activeElement.playbackRate = rate * activeRateScale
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
