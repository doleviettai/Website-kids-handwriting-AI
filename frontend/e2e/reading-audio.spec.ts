import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import process from 'node:process'
import { settings, syntheticFamilyCleanupSql } from './local-settings'

type TestWindow = Window & { readingAudioElements?: HTMLAudioElement[]; readingSpeechCalls?: number; readingTracks?: MediaStreamTrack[]; releaseReadingMicrophone?: () => void; rejectOldMicrophone?: () => void }
const email = 'e2e-' + randomUUID() + '@example.test'
let token = '', studentId = 0
const fixture = '../ai-server/tests/fixtures/reading-speech.wav'

test.use({ launchOptions: { args: ['--use-fake-device-for-media-stream'] } })
test.beforeAll(async ({ request }) => {
  const result = await request.post('/api/auth/register', { data: { email, password: 'Audio-' + randomUUID(), fullName: 'Gia đình kiểm thử âm đọc' } })
  expect(result.status()).toBe(201)
  token = (await result.json()).accessToken
  const child = await request.post('/api/students', { headers: { Authorization: 'Bearer ' + token }, data: { nickname: 'Bé nghe mẫu', gradeLevel: 'MAU_GIAO', birthYear: 2021 } })
  expect(child.status()).toBe(201)
  studentId = (await child.json()).id
})
test.beforeEach(async ({ page }) => {
  await page.addInitScript((accessToken) => {
    sessionStorage.setItem('netxinh.access-token.v2', accessToken)
    localStorage.removeItem('netxinh.reading.muted')
    localStorage.removeItem('netxinh.reading.volume')
    const current = window as TestWindow
    const NativeAudio = window.Audio
    current.readingAudioElements = []
    window.Audio = class extends NativeAudio {
      constructor(src?: string) { super(src); current.readingAudioElements!.push(this) }
    }
    // Simulate the actual QA limitation; audio files/playback and all APIs remain real.
    Object.defineProperty(speechSynthesis, 'getVoices', { configurable: true, value: () => [] })
    current.readingSpeechCalls = 0
    const nativeSpeak = speechSynthesis.speak.bind(speechSynthesis)
    speechSynthesis.speak = (utterance) => { current.readingSpeechCalls!++; nativeSpeak(utterance) }
  }, token)
})
test.afterAll(() => {
  const result = spawnSync(process.env.MYSQL_CLI || 'mysql', ['--host=' + settings['db.host'], '--port=' + settings['db.port'], '--user=' + settings['db.username'], '--database=' + settings['db.name'], '--execute', syntheticFamilyCleanupSql(email)], {
    encoding: 'utf8', windowsHide: true, env: { ...process.env, MYSQL_PWD: settings['db.password'] },
  })
  expect(result.status, 'Only the UUID audio-test family is removed').toBe(0)
})

test('a local Vietnamese recording plays without any installed Vietnamese TTS voice', async ({ page, request }) => {
  await page.goto('/hoc-doc/luyen-doc/animal-cat')
  const manifest = await (await request.get('/reading-samples/manifest.json')).json()
  const cat = manifest.entries.find((entry: { text: string }) => entry.text === 'mèo')
  expect(cat, 'A sourced recording for mèo is available').toBeTruthy()
  const received = page.waitForResponse((response) => response.url().endsWith(cat.src))
  await page.getByRole('button', { name: 'Nghe đọc mẫu', exact: true }).click()
  expect((await received).ok()).toBeTruthy()
  await expect.poll(() => page.evaluate(() => (window as TestWindow).readingAudioElements?.some((element) => /reading-samples|learning-voice/.test(element.src) && element.currentTime > 0 && Number.isFinite(element.duration)))).toBeTruthy()
  await expect(page.locator('.rd-audio-message')).toContainText(/bản đọc mẫu tiếng Việt|Đã nghe xong/)
  await expect(page.getByRole('button', { name: 'Nghe đọc mẫu', exact: true })).toBeVisible({ timeout: 15000 })
  expect(await page.evaluate(() => (window as TestWindow).readingSpeechCalls)).toBe(0)
  await page.screenshot({ path: 'test-results/reading-local-sample.png', fullPage: true, animations: 'disabled' })
})

test('volume, mute and switching playback sources affect the sound already playing', async ({ page }) => {
  await page.goto('/hoc-doc/luyen-doc/animal-cat')
  await page.getByRole('button', { name: /Nghe tiếng con vật/ }).click()
  await expect.poll(() => page.evaluate(() => (window as TestWindow).readingAudioElements?.some((element) => element.src.includes('/reading-audio/') && !element.paused && element.currentTime > 0))).toBeTruthy()
  await page.getByLabel('Cài đặt âm thanh').click()
  await page.getByRole('slider', { name: 'Âm lượng học đọc' }).fill('0.2')
  expect(await page.evaluate(() => (window as TestWindow).readingAudioElements?.find((element) => !element.paused)?.volume)).toBeCloseTo(0.2)
  await page.getByRole('button', { name: /Nghe đọc mẫu|Nghe lại mẫu/ }).click()
  await expect.poll(() => page.evaluate(() => (window as TestWindow).readingAudioElements?.filter((element) => !element.paused && element.src).length)).toBeLessThanOrEqual(1)
  await page.getByRole('button', { name: 'Tắt âm thanh', exact: true }).click()
  expect(await page.evaluate(() => (window as TestWindow).readingAudioElements?.every((element) => element.paused))).toBeTruthy()
  await expect(page.getByRole('checkbox', { name: 'Bật âm thanh', exact: true })).not.toBeChecked()
  await page.getByRole('button', { name: 'Bật âm thanh', exact: true }).click()
  await page.locator('input[type=file]').setInputFiles({ name: 'reading-speech.wav', mimeType: 'audio/wav', buffer: readFileSync(fixture) })
  await page.getByLabel('Nghe lại bài ghi âm').evaluate((element: HTMLAudioElement) => element.play())
  await page.getByRole('button', { name: /Nghe tiếng con vật/ }).click()
  await expect(page.getByLabel('Nghe lại bài ghi âm')).toHaveJSProperty('paused', true)
  await page.getByLabel('Nghe lại bài ghi âm').evaluate((element: HTMLAudioElement) => element.play())
  expect(await page.evaluate(() => (window as TestWindow).readingAudioElements?.every((element) => element.paused))).toBeTruthy()
  await page.getByLabel('Nhạc nền nhẹ').check()
  await expect(page.getByLabel('Nghe lại bài ghi âm')).toHaveJSProperty('paused', true)
  await page.getByRole('button', { name: 'Tắt âm thanh', exact: true }).click()
  await page.getByLabel('Nghe lại bài ghi âm').evaluate((element: HTMLAudioElement) => element.play())
  await page.getByRole('slider', { name: 'Âm lượng học đọc' }).fill('0.8')
  await expect(page.getByLabel('Nghe lại bài ghi âm')).toHaveJSProperty('volume', 0)
  await page.getByLabel('Nghe lại bài ghi âm').evaluate((element: HTMLAudioElement) => { element.volume = 0.5 })
  await expect(page.getByLabel('Nghe lại bài ghi âm')).toHaveJSProperty('volume', 0)
})

test('mute from another audio control cancels a pending sample across components', async ({ page }) => {
  let release: (() => void) | undefined
  const held = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/reading-samples/manifest.json', async (route) => {
    const actual = await route.fetch()
    await held
    await route.fulfill({ response: actual })
  })
  await page.goto('/hoc-doc/luyen-doc/animal-cat')
  await page.getByRole('button', { name: 'Nghe đọc mẫu', exact: true }).click()
  await page.getByLabel('Cài đặt âm thanh').click()
  await page.getByRole('checkbox', { name: 'Bật âm thanh', exact: true }).uncheck()
  release!()
  await page.waitForTimeout(1000)
  expect(await page.evaluate(() => (window as TestWindow).readingAudioElements?.every((element) => element.paused))).toBeTruthy()
  expect(await page.evaluate(() => (window as TestWindow).readingSpeechCalls)).toBe(0)
  await page.getByRole('checkbox', { name: 'Bật âm thanh', exact: true }).check()
  await page.getByRole('button', { name: 'Nghe đọc mẫu', exact: true }).click()
  await expect.poll(() => page.evaluate(() => (window as TestWindow).readingAudioElements?.some((element) => !element.paused && element.currentTime > 0))).toBeTruthy()
})

test('starting the microphone cancels a sample that is still loading', async ({ page, context }) => {
  await context.grantPermissions(['microphone'])
  let release: (() => void) | undefined
  const held = new Promise<void>((resolve) => { release = resolve })
  await page.route('**/reading-samples/manifest.json', async (route) => {
    const actual = await route.fetch()
    await held
    await route.fulfill({ response: actual })
  })
  await page.goto('/hoc-doc/luyen-doc/animal-cat')
  await page.getByRole('button', { name: 'Nghe đọc mẫu', exact: true }).click()
  await page.getByRole('button', { name: 'Bắt đầu ghi âm', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Dừng ghi âm', exact: true })).toBeVisible()
  release!()
  await page.waitForTimeout(1000)
  expect(await page.evaluate(() => (window as TestWindow).readingAudioElements?.every((element) => element.paused))).toBeTruthy()
  expect(await page.evaluate(() => (window as TestWindow).readingSpeechCalls)).toBe(0)
  await page.getByRole('button', { name: 'Dừng ghi âm', exact: true }).click()
})

test('delayed microphone permission cannot start recording after the tab was hidden', async ({ page }) => {
  await page.addInitScript(() => {
    const current = window as TestWindow
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      const source = await original(constraints)
      current.readingTracks = source.getTracks()
      await new Promise<void>((resolve) => { current.releaseReadingMicrophone = resolve })
      return source
    }
  })
  await page.context().grantPermissions(['microphone'])
  await page.goto('/hoc-doc/luyen-doc/animal-cat')
  await page.getByRole('button', { name: 'Bắt đầu ghi âm', exact: true }).click()
  await expect.poll(() => page.evaluate(() => Boolean((window as TestWindow).releaseReadingMicrophone))).toBeTruthy()
  await page.evaluate(() => {
    // Exercise the browser visibility event without pretending to be a physical device.
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    document.dispatchEvent(new Event('visibilitychange'))
    ;(window as TestWindow).releaseReadingMicrophone!()
  })
  await expect.poll(() => page.evaluate(() => (window as TestWindow).readingTracks?.every((track) => track.readyState === 'ended'))).toBeTruthy()
  await expect(page.getByRole('button', { name: 'Bắt đầu ghi âm', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Dừng ghi âm', exact: true })).toHaveCount(0)
})

test('a temporary server outage preserves a game session and allows resuming it', async ({ page }) => {
  await page.goto('/hoc-doc/tro-choi/tim-chu-cai')
  const created = page.waitForResponse((response) => response.url().endsWith('/api/reading/games') && response.request().method() === 'POST')
  await page.getByRole('button', { name: /Bắt đầu chơi/ }).click()
  const session = await (await created).json()
  await page.route('**/api/reading/games/' + session.id, (route) => route.abort())
  await page.reload()
  await expect(page.getByTestId('reading-game-resume')).toBeVisible()
  expect(await page.evaluate((id) => sessionStorage.getItem('netxinh.reading.game.' + id + '.FIND_LETTER'), studentId)).toBe(session.id)
  await expect(page.getByRole('button', { name: /Bắt đầu chơi/ })).toBeDisabled()
  await page.unroute('**/api/reading/games/' + session.id)
  const restored = page.waitForResponse((response) => response.url().endsWith('/api/reading/games/' + session.id))
  await page.getByTestId('reading-game-resume').click()
  expect((await (await restored).json()).id).toBe(session.id)
  await expect(page.locator('.rd-question')).toBeVisible()
})

test('a rejection from an old permission request cannot stop the new recording', async ({ page, context }) => {
  await context.grantPermissions(['microphone'])
  await page.addInitScript(() => {
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    let calls = 0
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      if (++calls === 1) await new Promise<void>((_resolve, reject) => {
        ;(window as TestWindow).rejectOldMicrophone = () => reject(new DOMException('Old permission rejected', 'NotAllowedError'))
      })
      const stream = await original(constraints)
      ;(window as TestWindow).readingTracks = stream.getTracks()
      return stream
    }
  })
  await page.goto('/hoc-doc/luyen-doc/animal-cat')
  await page.getByRole('button', { name: 'Bắt đầu ghi âm', exact: true }).click()
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange'))
    Object.defineProperty(document, 'hidden', { configurable: true, value: false }); document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.getByRole('button', { name: 'Bắt đầu ghi âm', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Dừng ghi âm', exact: true })).toBeVisible()
  await page.evaluate(() => (window as TestWindow).rejectOldMicrophone!())
  await expect(page.getByRole('button', { name: 'Dừng ghi âm', exact: true })).toBeVisible()
  expect(await page.evaluate(() => (window as TestWindow).readingTracks?.every((track) => track.readyState === 'live'))).toBeTruthy()
  await page.getByRole('button', { name: 'Dừng ghi âm', exact: true }).click()
})

test('missing recordings report an honest fallback and primary touch controls remain accessible', async ({ page }) => {
  await page.route('**/reading-samples/*.mp3', (route) => route.abort())
  await page.route('**/learning-voice/*.mp3', (route) => route.abort())
  await page.route('**/phonics-audio/*.wav', (route) => route.abort())
  await page.goto('/hoc-doc/luyen-doc/animal-cat')
  await page.getByRole('button', { name: 'Nghe đọc mẫu', exact: true }).click()
  await expect(page.locator('.rd-audio-message')).toContainText('chưa có giọng tiếng Việt')
  expect(await page.evaluate(() => (window as TestWindow).readingSpeechCalls)).toBe(0)
  await page.setViewportSize({ width: 390, height: 844 })
  for (const control of [page.getByRole('button', { name: 'Tắt âm thanh', exact: true }), page.getByLabel('Cài đặt âm thanh'), page.locator('.rd-animal-sound'), page.locator('.rd-upload')]) {
    const box = await control.boundingBox()
    expect(box?.height).toBeGreaterThanOrEqual(44)
    expect(box?.width).toBeGreaterThanOrEqual(44)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
})

test('audio controls pause, resume and replay without claiming an early ending', async ({ page }) => {
  await page.goto('/hoc-doc/luyen-doc/animal-cat')
  await expect(page.getByRole('combobox', { name: 'Tốc độ đọc' })).toHaveValue('0.88')
  await page.getByRole('button', { name: /Nghe tiếng con vật/ }).click()
  const player = page.getByTestId('reading-audio-player')
  await expect(player).toContainText('Đang phát')
  await player.getByRole('button', { name: 'Tạm dừng âm thanh', exact: true }).click()
  await expect(player).toContainText('Đang tạm dừng')
  const time = await page.evaluate(() => (window as TestWindow).readingAudioElements?.find((element) => element.src.includes('/reading-audio/'))?.currentTime)
  await page.waitForTimeout(500)
  const paused = await page.evaluate(() => (window as TestWindow).readingAudioElements?.find((element) => element.src.includes('/reading-audio/'))?.currentTime)
  expect(paused).toBeCloseTo(time!, 1)
  await page.getByRole('combobox', { name: 'Tốc độ đọc' }).selectOption('0.75')
  await player.getByRole('button', { name: 'Tiếp tục âm thanh', exact: true }).click()
  await expect.poll(() => page.evaluate(() => (window as TestWindow).readingAudioElements?.find((element) => !element.paused)?.currentTime ?? 0)).toBeGreaterThan(time!)
  expect(await page.evaluate(() => (window as TestWindow).readingAudioElements?.find((element) => !element.paused)?.playbackRate)).toBe(0.75)
  await expect(player).not.toContainText('Đã nghe hết bản đọc')
  await player.getByRole('button', { name: 'Nghe lại từ đầu', exact: true }).click()
  await expect.poll(() => page.evaluate(() => (window as TestWindow).readingAudioElements?.filter((element) => !element.paused).length)).toBe(1)
  const end = await page.evaluate(() => {
    const audio = (window as TestWindow).readingAudioElements?.find((element) => !element.paused)
    if (!audio || !Number.isFinite(audio.duration)) throw new Error('No real audio duration')
    audio.currentTime = Math.max(0, audio.duration - 0.3)
    return audio.duration
  })
  await expect(player).toContainText('Đã nghe hết bản đọc')
  const ended = await page.evaluate(() => (window as TestWindow).readingAudioElements?.find((element) => element.src.includes('/reading-audio/') && element.ended))
  expect(end).toBeGreaterThan(1)
  expect(ended).toBeTruthy()
})

test('the Vietnamese female teaching voice plays all priority words and the whole sentence to the actual end', async ({ page,request }) => {
  test.setTimeout(120000)
  const texts=['mèo','bò','chim','chó','cá','quả táo','bông hoa','Con mèo đang nằm ngủ']
  const response=await request.get('/learning-voice/manifest.json');expect(response.ok()).toBeTruthy()
  const manifest=await response.json()
  // Isolate the TTS provider assets; human-priority selection is verified separately.
  await page.route('**/reading-samples/manifest.json', route => route.fulfill({json:{version:1,entries:[]}}))
  await page.route('**/phonics-audio/segments-manifest.json', route => route.fulfill({json:{version:1,entries:[]}}))
  await page.goto('/hoc-doc/luyen-doc/animal-cat')
  await page.getByText('Nghe thử giọng đọc',{exact:true}).click()
  expect(await page.evaluate(()=>(window as TestWindow).readingAudioElements?.every(element=>element.paused))).toBeTruthy()
  for(const text of texts){
    const entry=manifest.entries.find((value:{text:string;complete:boolean;providerStreamCompleted:boolean})=>value.text===text&&value.complete&&value.providerStreamCompleted)
    expect(entry,'A complete provider recording for '+text).toBeTruthy()
    expect(entry.voice).toBe('vi-VN-HoaiMyNeural');expect(entry.gender).toBe('Female')
    expect(entry.trailingSilenceSeconds).toBeGreaterThanOrEqual(.4)
    await page.getByRole('button',{name:`Nghe mẫu: ${text}`,exact:true}).click()
    await expect.poll(()=>page.evaluate(()=>(window as TestWindow).readingAudioElements?.some(element=>!element.paused&&element.currentTime>0))).toBeTruthy()
    await expect(page.getByTestId('reading-audio-player')).toContainText(text)
    await expect(page.getByTestId('reading-audio-player')).toContainText('Đã nghe hết bản đọc',{timeout:15000})
    const ended=await page.evaluate(()=>(window as TestWindow).readingAudioElements?.filter(element=>element.ended).map(element=>({duration:element.duration,current:element.currentTime,rate:element.playbackRate})).at(-1))
    expect(ended).toBeTruthy();expect(ended!.duration).toBeCloseTo(entry.durationSeconds,1);expect(ended!.current).toBeCloseTo(ended!.duration,1);expect(ended!.rate).toBe(.88)
  }
  await page.screenshot({path:'test-results/voice-female-full-sentence.png',fullPage:true,animations:'disabled'})
})

for (const [name, message] of [['NotFoundError', 'Không tìm thấy micro'], ['NotReadableError', 'Micro đang bận']] as const) {
  test('microphone error ' + name + ' has a specific recovery message', async ({ page }) => {
    await page.addInitScript(errorName => {
      navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Error-path test', errorName) }
    }, name)
    await page.goto('/hoc-doc/luyen-doc/animal-cat')
    await page.getByRole('button', { name: 'Bắt đầu ghi âm', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText(message)
    await expect(page.getByTestId('reading-result')).toHaveCount(0)
  })
}

test('recording stops at the duration limit and explains the retained partial recording', async ({ page, context }) => {
  await context.grantPermissions(['microphone'])
  await page.clock.install()
  await page.goto('/hoc-doc/luyen-doc/animal-cat')
  await page.getByRole('button', { name: 'Bắt đầu ghi âm', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Dừng ghi âm', exact: true })).toBeVisible()
  // Let native MediaRecorder produce actual chunks before advancing only JS time.
  await page.waitForTimeout(500)
  // Simulated clock tests the stop limit, not the acoustic duration or model accuracy.
  await page.clock.fastForward(30100)
  await expect(page.locator('.rd-audio-message')).toContainText('Đã tự dừng ở giới hạn 30 giây')
  await expect(page.getByRole('button', { name: 'Dừng ghi âm', exact: true })).toHaveCount(0)
  await expect(page.getByTestId('reading-send')).toBeVisible()
})
