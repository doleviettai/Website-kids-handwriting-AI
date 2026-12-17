import { expect, test, type Page } from '@playwright/test'
import { readFileSync, writeFileSync } from 'node:fs'

// API fixtures isolate playback from accounts/DB. Every MP3 played here is real.
const lessons = JSON.parse(readFileSync('../backend/src/main/resources/reading/catalog.json', 'utf8'))
const examples = JSON.parse(readFileSync('../backend/src/main/resources/reading/phonics.json', 'utf8'))
type State = { status: string; kind: string | null; sessionId: string | null; position: number; segment: number; message: string }
type Event = { kind: string; index: number; at: number; rate: number }
type TestWindow = Window & {
  phonicsElements: HTMLAudioElement[]; phonicsEvents: Event[]; phonicsSpeech: { text: string; at: number }[]
  readPhonicsState?: () => State; finishPhonics?: () => void
}
const required = {
  ba: ['bờ','a','ba'], mẹ: ['mờ','e','me','nặng','mẹ'], bé: ['bờ','e','be','sắc','bé'],
  cá: ['cờ','a','ca','sắc','cá'], nhà: ['nhờ','a','nha','huyền','nhà'],
}
const card = (page: Page, word = 'ba') => page.getByTestId('phonics-card').filter({ has: page.getByRole('heading', { name: word, exact: true }) })
async function state(page: Page) {
  return page.evaluate(async () => {
    const path = '/src/audio/readingAudio.ts'
    const loaded = performance.getEntriesByType('resource').find(entry => new URL(entry.name).pathname === path)
    const audio = await import(loaded?.name || path)
    ;(window as TestWindow).readPhonicsState = audio.audioSnapshot
    const { status, kind, sessionId, position, segment, message } = audio.audioSnapshot()
    return { status, kind, sessionId, position, segment, message }
  })
}
test.use({ screenshot: 'only-on-failure' })
test.beforeEach(async ({ page }) => {
  page.on('pageerror', error => console.log('Playback page error:', error.message))
  await page.addInitScript(() => {
    sessionStorage.setItem('netxinh.access-token.v2', 'playback-test-only')
    localStorage.removeItem('netxinh.reading.rate'); localStorage.removeItem('netxinh.reading.muted')
    const current = window as TestWindow, NativeAudio = window.Audio
    current.phonicsElements = []; current.phonicsEvents = []; current.phonicsSpeech = []
    window.Audio = class extends NativeAudio {
      constructor(src?: string) {
        super(src); current.phonicsElements.push(this)
        for (const kind of ['playing', 'ended']) this.addEventListener(kind, () => {
          current.phonicsEvents.push({ kind, index: current.readPhonicsState?.().segment ?? -1, at: performance.now(), rate: this.playbackRate })
        })
      }
    }
    Object.defineProperty(speechSynthesis, 'getVoices', { configurable: true, value: () => [] })
  })
  await page.route(/^https?:\/\/[^/]+\/api\//, async route => {
    const path = new URL(route.request().url()).pathname
    let body: unknown = {}
    if (path.endsWith('/auth/me')) body = { id: 999999, fullName: 'Kiểm thử âm thanh', role: 'PARENT', email: 'playback@example.test' }
    else if (path === '/api/students') body = [{ id: 999999, nickname: 'Nghe mẫu', birthYear: 2022, gradeLevel: 'MAU_GIAO' }]
    else if (path === '/api/reading/lessons') body = lessons
    else if (path === '/api/lessons') body = []
    else if (path === '/api/learning/vietnamese') body = { activities: [], examples }
    else if (path.endsWith('/preferences')) body = { ageBand: '3-4', difficulty: 1, dailyMinutes: 10 }
    else if (path.endsWith('/summary')) body = { rewards: { stars: 0, level: 1 } }
    else if (path.endsWith('/notifications')) body = { content: [], totalElements: 0, totalPages: 0 }
    await route.fulfill({ json: body })
  })
  await page.goto('/hoc-nang-cao/am-va-van')
  await expect(page.getByTestId('phonics-card')).toHaveCount(18)
  await state(page)
})

test('the five required sequences play each real step to completion, preserve order and cache bytes', async ({ page }) => {
  test.setTimeout(120000)
  let manifests = 0
  const requests = new Map<string, number>()
  page.on('request', request => {
    if (request.url().endsWith('/phonics-audio/manifest.json')) manifests++
    if (/\/phonics-audio\/segment-.*\.(?:mp3|wav)$/.test(request.url())) requests.set(request.url(), (requests.get(request.url()) || 0) + 1)
  })
  const measuredGaps: { word: string; milliseconds: number }[] = []
  const manifest = JSON.parse(readFileSync('public/phonics-audio/manifest.json', 'utf8')) as { entries: { id: string; segments: { leadingSilenceSeconds: number; trailingSilenceSeconds: number }[] }[] }
  for (const [word, sequence] of Object.entries(required)) {
    await expect(card(page, word).locator('.av-parts span')).toHaveText(sequence)
    for (const label of ['Nghe từ mẫu','Nghe chậm','Nghe đánh vần']) {
      await page.evaluate(() => { (window as TestWindow).phonicsEvents = [] })
      await card(page, word).getByRole('button', { name: label + ': ' + word, exact: true }).click()
      await expect.poll(async () => (await state(page)).kind).toBe('file')
      await expect.poll(async () => (await state(page)).status, { timeout: 12000 }).toBe('ended')
      const events = await page.evaluate(() => (window as TestWindow).phonicsEvents)
      if (label === 'Nghe đánh vần') {
        expect(events.filter(e => e.kind === 'playing').map(e => e.index)).toEqual(sequence.map((_, i) => i))
        expect(events.filter(e => e.kind === 'ended')).toHaveLength(sequence.length)
        for (let i = 1; i < sequence.length; i++) {
          const started = events.filter(e => e.kind === 'playing')[i]
          const ended = events.filter(e => e.kind === 'ended')[i - 1]
          expect(started.at).toBeGreaterThanOrEqual(ended.at)
          const itemId = examples.find((e: { completeWord: string }) => e.completeWord === word).itemId
          const steps = manifest.entries.find(e => e.id === itemId + ':spelling')!.segments
          const audibleGap = started.at - ended.at + 1000 * (steps[i - 1].trailingSilenceSeconds + steps[i].leadingSilenceSeconds) / started.rate
          measuredGaps.push({ word, milliseconds: Math.round(audibleGap) })
          expect(audibleGap).toBeGreaterThanOrEqual(150)
          expect(audibleGap).toBeLessThanOrEqual(270)
        }
      }
      expect(await page.evaluate(() => {
        const element = (window as TestWindow).phonicsElements.at(-1)!
        return element.ended && Math.abs(element.currentTime - element.duration) < .1
      })).toBeTruthy()
    }
    await card(page, word).getByRole('button', { name: 'Phát lại toàn bộ: ' + word, exact: true }).click()
    await expect.poll(async () => (await state(page)).status, { timeout: 12000 }).toBe('ended')
  }
  writeFileSync('test-results/phonics-gap-measurements.json', JSON.stringify(measuredGaps, null, 2))
  expect(manifests).toBe(1)
  expect([...requests.values()].every(count => count === 1)).toBeTruthy()
})

test('all eighteen complete words play without cutting off the final sample', async ({ page }) => {
  test.setTimeout(90000)
  for (const element of await page.getByTestId('phonics-card').all()) {
    await element.getByRole('button', { name: /^Nghe từ mẫu:/ }).click()
    await expect.poll(async () => (await state(page)).status, { timeout: 12000 }).toBe('ended')
  }
})

test('pause, resume, replay, changing cards and removing the owner never overlap audio', async ({ page }) => {
  await card(page, 'mẹ').getByRole('button', { name: 'Nghe đánh vần: mẹ', exact: true }).click()
  await expect.poll(async () => (await state(page)).status).toBe('playing')
  await card(page, 'mẹ').getByRole('button', { name: 'Ⅱ Tạm dừng', exact: true }).click()
  await expect.poll(async () => (await state(page)).status).toBe('paused')
  const position = (await state(page)).position
  await page.waitForTimeout(300)
  expect((await state(page)).position).toBeCloseTo(position, 1)
  await card(page, 'mẹ').getByRole('button', { name: '▶ Tiếp tục', exact: true }).click()
  await expect.poll(async () => (await state(page)).status).toBe('playing')
  await card(page, 'nhà').getByRole('button', { name: 'Nghe đánh vần: nhà', exact: true }).click()
  await expect.poll(async () => (await state(page)).sessionId).toBe('word-nha:spelling')
  expect(await page.evaluate(() => (window as TestWindow).phonicsElements.filter(a => !a.paused).length)).toBeLessThanOrEqual(1)
  await page.getByRole('button', { name: 'Nghe lại từ đầu', exact: true }).click()
  await expect.poll(async () => (await state(page)).status).toBe('playing')
  await page.getByRole('button', { name: 'Dừng âm thanh', exact: true }).click()
  await expect.poll(async () => (await state(page)).status).toBe('idle')
  await card(page).getByRole('button', { name: 'Nghe đánh vần: ba', exact: true }).click()
  await expect.poll(async () => (await state(page)).status).toBe('playing')
  await page.getByLabel('Tìm từ học âm và vần').fill('mẹ')
  await expect.poll(async () => (await state(page)).status).toBe('idle')
})

test('a stopped pending manifest never starts late playback', async ({ page }) => {
  let release!: () => void
  const held = new Promise<void>(resolve => { release = resolve })
  await page.route('**/phonics-audio/manifest.json', async route => { await held; await route.continue().catch(() => {}) })
  await card(page).getByRole('button', { name: 'Nghe đánh vần: ba', exact: true }).click()
  await expect.poll(async () => (await state(page)).status).toBe('loading')
  await page.getByRole('button', { name: 'Dừng âm thanh', exact: true }).click()
  release()
  await page.waitForTimeout(600)
  expect((await state(page)).status).toBe('idle')
  expect(await page.evaluate(() => (window as TestWindow).phonicsElements.every(a => a.paused))).toBeTruthy()
})

test('failed audio loading has an honest fallback error and retries successfully', async ({ page }) => {
  await page.route('**/phonics-audio/*.wav', route => route.abort())
  await card(page).getByRole('button', { name: 'Nghe đánh vần: ba', exact: true }).click()
  await expect.poll(async () => (await state(page)).status).toBe('error')
  await expect(card(page).getByRole('status')).toContainText('chưa có giọng tiếng Việt')
  await page.unroute('**/phonics-audio/*.wav')
  await card(page).getByRole('button', { name: 'Nghe đánh vần: ba', exact: true }).click()
  await expect.poll(async () => (await state(page)).status).toBe('playing')
})

test('manifest timeout ends loading and permits a new attempt', async ({ page }) => {
  let release!: () => void
  const held = new Promise<void>(resolve => { release = resolve })
  await page.route('**/phonics-audio/manifest.json', async route => { await held; await route.continue().catch(() => {}) })
  await card(page).getByRole('button', { name: 'Nghe đánh vần: ba', exact: true }).click()
  await expect.poll(async () => (await state(page)).status, { timeout: 8000 }).toBe('error')
  release()
  await page.unroute('**/phonics-audio/manifest.json')
  await card(page).getByRole('button', { name: 'Nghe đánh vần: ba', exact: true }).click()
  await expect.poll(async () => (await state(page)).status).toBe('playing')
})

test('preload timeout reports a clear error instead of waiting indefinitely', async ({ page }) => {
  let release!: () => void
  const held = new Promise<void>(resolve => { release = resolve })
  await page.route('**/phonics-audio/*.wav', async route => { await held; await route.abort().catch(() => {}) })
  await card(page).getByRole('button', { name: 'Nghe đánh vần: ba', exact: true }).click()
  await expect.poll(async () => (await state(page)).status, { timeout: 14000 }).toBe('error')
  release()
})

test('fallback speech waits for end, keeps short gaps across pause and cancels pending steps', async ({ page }) => {
  // Lifecycle-only voice double; every shipped audio file remains real TTS.
  await page.evaluate(() => {
    const current = window as TestWindow
    Object.defineProperty(speechSynthesis, 'getVoices', { configurable: true, value: () => [{ lang: 'vi-VN', name: 'Vietnamese lifecycle test' }] })
    Object.defineProperty(SpeechSynthesisUtterance.prototype, 'voice', { configurable: true, get: () => null, set: () => {} })
    speechSynthesis.speak = utterance => {
      current.phonicsSpeech.push({ text: utterance.text, at: performance.now() })
      current.finishPhonics = () => utterance.onend?.(new SpeechSynthesisEvent('end', { utterance }))
    }
    speechSynthesis.cancel = () => {}
  })
  await page.route('**/phonics-audio/*.wav', route => route.abort())
  await card(page, 'mẹ').getByRole('button', { name: 'Nghe đánh vần: mẹ', exact: true }).click()
  await expect.poll(async () => (await state(page)).kind).toBe('tts')
  const finish = () => page.evaluate(() => (window as TestWindow).finishPhonics!())
  await page.waitForTimeout(300)
  expect(await page.evaluate(() => (window as TestWindow).phonicsSpeech.map(e => e.text))).toEqual(['mờ'])
  await finish()
  await card(page, 'mẹ').getByRole('button', { name: 'Ⅱ Tạm dừng', exact: true }).click()
  await page.waitForTimeout(300)
  expect(await page.evaluate(() => (window as TestWindow).phonicsSpeech.length)).toBe(1)
  await card(page, 'mẹ').getByRole('button', { name: '▶ Tiếp tục', exact: true }).click()
  await expect.poll(() => page.evaluate(() => (window as TestWindow).phonicsSpeech.map(e => e.text))).toEqual(['mờ','e'])
  await finish()
  await expect.poll(() => page.evaluate(() => (window as TestWindow).phonicsSpeech.map(e => e.text))).toEqual(['mờ','e','me'])
  await page.getByRole('button', { name: 'Dừng âm thanh', exact: true }).click()
  await finish()
  await page.waitForTimeout(350)
  expect((await state(page)).status).toBe('idle')
  expect(await page.evaluate(() => (window as TestWindow).phonicsSpeech.length)).toBe(3)
})

test('desktop, tablet and mobile keep all four controls visible with large targets', async ({ page }) => {
  for (const width of [1440,768,390,360]) {
    await page.setViewportSize({ width, height: 960 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
    for (const button of await card(page).locator('.av-pronunciation-actions button').all()) {
      const box = (await button.boundingBox())!
      expect(box.height).toBeGreaterThanOrEqual(44); expect(box.width).toBeGreaterThanOrEqual(44)
    }
    if (width === 1440 || width === 390) {
      await card(page).scrollIntoViewIfNeeded()
      await page.screenshot({ path: 'test-results/phonics-' + width + '.png', fullPage: false, animations: 'disabled' })
    }
  }
})


test('cards keep working while a running backend still returns the old catalog fields', async ({ page }) => {
  await page.route('**/api/learning/vietnamese', route => route.fulfill({ json: { activities: [],
    examples: examples.map((e: { itemId: string; onset: string; rhyme: string; parts: string[] }) =>
      ({ itemId: e.itemId, onset: e.onset, rhyme: e.rhyme, parts: e.parts })) } }))
  await page.reload()
  await expect(page.getByTestId('phonics-card')).toHaveCount(18)
  await state(page)
  await expect(card(page, 'mẹ').locator('.av-parts span')).toHaveText(required.mẹ)
  await expect(card(page, 'vịt').locator('.av-parts span')).toHaveText(['vờ','ít','nặng','vịt'])
  await card(page, 'mẹ').getByRole('button', { name: 'Nghe đánh vần: mẹ', exact: true }).click()
  await expect.poll(async () => (await state(page)).status, { timeout: 12000 }).toBe('ended')
})


test('a stalled network event cannot interrupt audio that already has buffered data', async ({ page }) => {
  await card(page, 'mẹ').getByRole('button', { name: 'Nghe đánh vần: mẹ', exact: true }).click()
  await expect.poll(async () => (await state(page)).status).toBe('playing')
  const result = await page.evaluate(() => {
    const current = window as TestWindow
    const element = current.phonicsElements.find(player => !player.paused)!
    const ready = element.readyState
    element.dispatchEvent(new window.Event('stalled'))
    return { ready, status: current.readPhonicsState!().status }
  })
  expect(result.ready).toBeGreaterThanOrEqual(3)
  expect(result.status).toBe('playing')
  await expect.poll(async () => (await state(page)).status, { timeout: 12000 }).toBe('ended')
})
