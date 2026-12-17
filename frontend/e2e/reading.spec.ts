import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import process from 'node:process'
import { settings } from './local-settings'

const email = 'e2e-' + randomUUID() + '@example.test'
let token = ''
let studentId = 0
let secondStudentId = 0
let firstItem = ''
type Item = { id: string; text: string; lessonId: string; kind: string }
let items: Item[] = []
const headers = () => ({ Authorization: 'Bearer ' + token })

const captureFile = path.resolve(process.env.SPEECH_TEST_AUDIO || '../ai-server/tests/fixtures/reading-speech.wav')
test.use({ launchOptions: { args: ['--use-fake-device-for-media-stream', ...(existsSync(captureFile) ? ['--use-file-for-fake-audio-capture=' + captureFile] : [])] } })

test.beforeAll(async ({ request }) => {
  const registered = await request.post('/api/auth/register', { data: { email, password: 'Reading-' + randomUUID(), fullName: 'Gia đình kiểm thử học đọc' } })
  expect(registered.status()).toBe(201)
  token = (await registered.json()).accessToken
  for (const nickname of ['Mầm đọc kiểm thử', 'Lá đọc kiểm thử']) {
    const result = await request.post('/api/students', { headers: headers(), data: { nickname, birthYear: 2021, gradeLevel: 'MAU_GIAO' } })
    expect(result.status()).toBe(201)
    const student = await result.json()
    if (!studentId) studentId = student.id
    else secondStudentId = student.id
  }
  const catalog = await request.get('/api/reading/lessons', { headers: headers() })
  expect(catalog.ok(), await catalog.text()).toBeTruthy()
  items = (await catalog.json()).flatMap((lesson: { items: Item[] }) => lesson.items)
  expect(items.filter((item) => item.kind === 'LETTER')).toHaveLength(29)
  firstItem = items.find((item) => item.lessonId === 'animals')!.id
})

test.beforeEach(async ({ page }) => {
  await page.addInitScript(({ accessToken, selected }) => {
    sessionStorage.setItem('netxinh.access-token.v2', accessToken)
    // The backend account ID is determined by the application's own session.
    sessionStorage.setItem('reading-e2e-student', String(selected))
  }, { accessToken: token, selected: studentId })
})

test.afterAll(() => {
  if (!/^e2e-[a-f0-9-]+@example\.test$/.test(email)) throw new Error('Unsafe reading fixture identity')
  const result = spawnSync(process.env.MYSQL_CLI || 'mysql', [
    '--protocol=TCP', '--host=' + settings['db.host'], '--port=' + settings['db.port'],
    '--user=' + settings['db.username'], '--database=' + settings['db.name'],
    '--execute', "DELETE FROM students WHERE parent_id IN (SELECT id FROM users WHERE email='" + email + "'); DELETE FROM users WHERE email='" + email + "' AND role='PARENT';",
  ], { encoding: 'utf8', env: { ...process.env, MYSQL_PWD: settings['db.password'] }, windowsHide: true })
  expect(result.status, 'Remove only this UUID synthetic family; reading FK cascades stay in one family').toBe(0)
})

test('reading worlds, games, history and parent screens render at four widths without changing the writing session', async ({ page }) => {
  test.setTimeout(180000)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/hoc-doc')
  await expect(page.getByTestId('reading-home')).toBeVisible()
  await expect(page.getByTestId('world-card')).toHaveCount(6)
  const accountBefore = await page.evaluate(() => sessionStorage.getItem('netxinh.access-token.v2'))
  const routes = ['/hoc-doc', '/hoc-doc/the-gioi/alphabet', '/hoc-doc/the-gioi/animals', '/hoc-doc/the-gioi/plants', '/hoc-doc/the-gioi/fruits', '/hoc-doc/the-gioi/objects', '/hoc-doc/the-gioi/sentences', '/hoc-doc/luyen-doc/' + firstItem, '/hoc-doc/tro-choi', '/hoc-doc/thanh-tich', '/hoc-doc/hanh-trinh', '/hoc-doc/ba-me']
  for (const width of [1440, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 960 })
    for (const [index, route] of routes.entries()) {
      await page.goto(route, { waitUntil: 'domcontentloaded' })
      await expect(page.locator('.reading-module')).toBeVisible()
      await expect(page.locator('.reading-module .request-loading')).toHaveCount(0, { timeout: 15000 })
      await expect(page.locator('.reading-module').getByRole('alert')).toHaveCount(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), route + ' at ' + width).toBeTruthy()
      if (width === 1440 || width === 390) await page.screenshot({ path: 'test-results/reading-' + width + '-' + index + '.png', fullPage: true, animations: 'disabled' })
    }
  }
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto('/hoc-doc/the-gioi/animals')
  await page.getByRole('link', { name: /^Luyện đọc / }).first().click()
  await expect(page.getByTestId('reading-practice')).toBeVisible()
  await page.getByRole('button', { name: /Nghe đọc mẫu|Nghe lại mẫu/ }).click()
  await expect(page.locator('.rd-audio-message')).toBeVisible()
  await page.getByRole('button', { name: 'Tắt âm thanh', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Bật âm thanh', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Bật âm thanh', exact: true }).click()
  await page.goto('/luyen-tap/chu-don')
  await expect(page.locator('.practice-workspace canvas')).toBeVisible()
  expect(await page.evaluate(() => sessionStorage.getItem('netxinh.access-token.v2'))).toBe(accountBefore)
  await page.goto('/hoc-doc')
  await page.getByRole('combobox', { name: 'Chọn hồ sơ bé', exact: true }).selectOption(String(secondStudentId))
  await expect(page.getByTestId('reading-home')).toContainText('Lá đọc kiểm thử')
  await page.reload()
  await expect(page.getByTestId('reading-home')).toContainText('Lá đọc kiểm thử')
  await page.getByRole('combobox', { name: 'Chọn hồ sơ bé', exact: true }).selectOption(String(studentId))
  expect(errors).toEqual([])
})

test('real MediaRecorder lifecycle, denied microphone and silent audio errors are visible', async ({ page, context, request }) => {
  test.setTimeout(100000)
  await context.grantPermissions(['microphone'])
  await page.addInitScript(() => {
    const nativeGetUserMedia = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices)
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      const stream = await nativeGetUserMedia(constraints)
      ;(window as Window & { readingTestTracks?: MediaStreamTrack[] }).readingTestTracks = stream.getTracks()
      return stream
    }
  })
  await page.goto('/hoc-doc/luyen-doc/' + firstItem)
  await expect(page.getByTestId('reading-practice')).toBeVisible()
  await page.getByRole('button', { name: 'Bắt đầu ghi âm', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Dừng ghi âm', exact: true })).toBeVisible()
  await expect(page.locator('.rd-record-state')).toContainText('Đang ghi âm')
  await page.waitForTimeout(1200)
  await page.getByRole('button', { name: 'Dừng ghi âm', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Gửi bài đọc của bé', exact: true })).toBeEnabled()
  await expect(page.getByLabel('Nghe lại bài ghi âm')).toHaveAttribute('src', /^blob:/)
  await expect.poll(() => page.evaluate(() => (window as Window & { readingTestTracks?: MediaStreamTrack[] }).readingTestTracks?.every((track) => track.readyState === 'ended')), { timeout: 2000 }).toBeTruthy()
  if (existsSync(captureFile)) {
    const recognized = page.waitForResponse((value) => value.url().includes('/api/reading/attempts') && value.request().method() === 'POST', { timeout: 180000 })
    await page.getByRole('button', { name: 'Gửi bài đọc của bé', exact: true }).click()
    const response = await recognized
    expect(response.ok(), await response.text()).toBeTruthy()
    const result = await response.json()
    expect(result.transcript.trim()).not.toBe('')
    await expect(page.getByTestId('reading-result')).toContainText(result.transcript)
  }
  await page.getByRole('button', { name: 'Ghi âm lại', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Dừng ghi âm', exact: true })).toBeVisible()
  await page.getByRole('link', { name: '← Về thế giới của bé', exact: true }).click()
  await expect.poll(() => page.evaluate(() => (window as Window & { readingTestTracks?: MediaStreamTrack[] }).readingTestTracks?.every((track) => track.readyState === 'ended')), { timeout: 2000 }).toBeTruthy()
  // Only the device is virtual: MediaRecorder/Blob/multipart processing run in the browser.
  await page.goto('/hoc-doc')
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Permission denied for error-path test', 'NotAllowedError') }
  })
  const catItem = items.find((item) => item.text === 'mèo')!
  await page.goto('/hoc-doc/luyen-doc/' + catItem.id)
  await page.getByRole('button', { name: 'Bắt đầu ghi âm', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Chưa được phép dùng micro')
  const sampleRate = 16000, count = sampleRate
  const silent = Buffer.alloc(44 + count * 2)
  silent.write('RIFF', 0); silent.writeUInt32LE(36 + count * 2, 4); silent.write('WAVEfmt ', 8)
  silent.writeUInt32LE(16, 16); silent.writeUInt16LE(1, 20); silent.writeUInt16LE(1, 22)
  silent.writeUInt32LE(sampleRate, 24); silent.writeUInt32LE(sampleRate * 2, 28)
  silent.writeUInt16LE(2, 32); silent.writeUInt16LE(16, 34); silent.write('data', 36); silent.writeUInt32LE(count * 2, 40)
  const before = await (await request.get('/api/reading/students/' + studentId + '/summary', { headers: headers() })).json()
  await page.locator('input[type=file]').setInputFiles({ name: 'silence.wav', mimeType: 'audio/wav', buffer: silent })
  const response = page.waitForResponse((value) => value.url().includes('/api/reading/attempts') && value.request().method() === 'POST')
  await page.getByRole('button', { name: 'Gửi bài đọc của bé', exact: true }).click()
  expect((await response).status()).toBe(422)
  await expect(page.getByRole('alert')).toContainText(/Chưa nghe rõ|âm thanh|giọng nói/)
  await page.route('**/api/reading/attempts', (route) => route.abort())
  await page.getByRole('button', { name: 'Thử gửi lại', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Chưa kết nối được máy chủ')
  await page.unroute('**/api/reading/attempts')
  const after = await (await request.get('/api/reading/students/' + studentId + '/summary', { headers: headers() })).json()
  expect(after.attempts).toBe(before.attempts)
})

test('a real Vietnamese recording reaches PhoWhisper and persists a reloadable transcript', async ({ page, request }) => {
  test.setTimeout(210000)
  const filename = process.env.SPEECH_TEST_AUDIO || '../ai-server/tests/fixtures/reading-speech.wav'
  test.skip(!existsSync(filename), 'No licensed Vietnamese speech WAV available; no transcript is fabricated.')
  await page.goto('/hoc-doc/luyen-doc/' + items.find((item) => item.text === 'mèo')!.id)
  await page.locator('input[type=file]').setInputFiles(path.resolve(filename))
  await page.evaluate(() => {
    const nativeAppend = FormData.prototype.append
    FormData.prototype.append = function (name: string, value: string | Blob, filename?: string) {
      if (name === 'requestId') (window as Window & { readingSentRequestId?: string }).readingSentRequestId = String(value)
      if (filename !== undefined && value instanceof Blob) return nativeAppend.call(this, name, value, filename)
      return nativeAppend.call(this, name, value)
    }
  })
  const received = page.waitForResponse((value) => value.url().includes('/api/reading/attempts') && value.request().method() === 'POST', { timeout: 190000 })
  await page.getByRole('button', { name: 'Gửi bài đọc của bé', exact: true }).click()
  const response = await received
  expect(response.ok(), await response.text()).toBeTruthy()
  const result = await response.json()
  expect(result.id).toBeGreaterThan(0)
  expect(result.transcript.trim().length).toBeGreaterThan(0)
  expect(result.comparison.matched).toBeTruthy()
  await expect(page.locator('.rd-result')).toContainText(result.transcript)
  const detail = await (await request.get('/api/reading/attempts/' + result.id, { headers: headers() })).json()
  expect(detail.transcript).toBe(result.transcript)
  const requestId = await page.evaluate(() => (window as Window & { readingSentRequestId?: string }).readingSentRequestId)
  expect(requestId, 'Original browser request UUID').toBeTruthy()
  const repeated = await request.post('/api/reading/attempts', {
    headers: headers(), timeout: 190000,
    multipart: { studentId: String(studentId), itemId: items.find((item) => item.text === 'mèo')!.id, requestId: requestId!, file: { name: 'reading-speech.wav', mimeType: 'audio/wav', buffer: readFileSync(filename) } },
  })
  expect(repeated.ok(), await repeated.text()).toBeTruthy()
  expect((await repeated.json()).id).toBe(result.id)
  const differentTarget = await request.post('/api/reading/attempts', {
    headers: headers(), timeout: 180000,
    multipart: { studentId: String(studentId), itemId: firstItem, requestId: randomUUID(), file: { name: 'reading-speech.wav', mimeType: 'audio/wav', buffer: readFileSync(filename) } },
  })
  expect(differentTarget.ok(), await differentTarget.text()).toBeTruthy()
  expect((await differentTarget.json()).comparison.matched).toBeFalsy()
  await page.screenshot({ path: 'test-results/reading-real-result.png', fullPage: true, animations: 'disabled' })
  await page.goto('/hoc-doc/hanh-trinh')
  await page.locator('.rd-history-list details').first().locator('summary').click()
  await expect(page.locator('.rd-history-detail').first()).toContainText(result.transcript)
  await page.reload()
  await expect(page.locator('.rd-history-list')).toContainText(result.expectedText)
  await page.screenshot({ path: 'test-results/reading-real-transcript.png', fullPage: true, animations: 'disabled' })
})

test('seven real game routes open and completing a game records server awards', async ({ page, request }) => {
  test.setTimeout(150000)
  const routes = ['nghe-chon-hinh', 'nhin-hinh-doc-ten', 'tim-chu-cai', 'ghep-chu', 'nghe-doc-theo', 'kham-pha-bi-mat', 'noi-hinh-va-tu']
  for (const route of routes) {
    await page.goto('/hoc-doc/tro-choi/' + route)
    await expect(page.getByRole('button', { name: 'Bắt đầu chơi', exact: false })).toBeVisible()
  }
  await page.goto('/hoc-doc/tro-choi/tim-chu-cai')
  const created = page.waitForResponse((value) => value.url().endsWith('/api/reading/games') && value.request().method() === 'POST')
  await page.getByRole('button', { name: 'Bắt đầu chơi', exact: false }).click()
  let session = await (await created).json()
  for (let index = 0; index < 5; index++) {
    const answer = session.question.item.text.normalize('NFC').toLocaleLowerCase('vi')[0]
    const response = page.waitForResponse((value) => value.url().endsWith('/answers') && value.request().method() === 'POST')
    await page.locator('.rd-letter-bank').getByRole('button', { name: answer, exact: true }).click()
    const result = await response
    expect(result.ok(), await result.text()).toBeTruthy()
    session = await result.json()
  }
  await expect(page.getByRole('heading', { name: 'Bé đã hoàn thành rồi!' })).toBeVisible()
  expect(session.correct).toBe(5)
  expect(session.stars).toBe(3)
  const summary = await (await request.get('/api/reading/students/' + studentId + '/summary', { headers: headers() })).json()
  expect(summary.completedGames).toBeGreaterThanOrEqual(1)
  expect(summary.stars).toBeGreaterThanOrEqual(3)
  await page.goto('/hoc-doc/thanh-tich')
  await expect(page.locator('.rd-earned')).toContainText(String(summary.stars))
  await page.screenshot({ path: 'test-results/reading-achievements-earned.png', fullPage: true, animations: 'disabled' })
})

test('picture choices, spelling, matching and animal sounds run through real game APIs', async ({ page, request }) => {
  test.setTimeout(180000)
  for (const slug of ['nghe-chon-hinh', 'ghep-chu', 'noi-hinh-va-tu', 'kham-pha-bi-mat']) {
    await page.goto('/hoc-doc/tro-choi/' + slug)
    const created = page.waitForResponse((value) => value.url().endsWith('/api/reading/games') && value.request().method() === 'POST')
    await page.getByRole('button', { name: 'Bắt đầu chơi', exact: false }).click()
    let session = await (await created).json()
    for (let index = 0; index < 5; index++) {
      const question = session.question
      if (slug === 'kham-pha-bi-mat' && index === 0) {
        const response = page.waitForResponse((value) => value.url().includes('/reading-audio/') && value.url().endsWith('.ogg'))
        await page.getByRole('button', { name: /Nghe tiếng con vật/ }).click()
        expect((await response).ok()).toBeTruthy()
        await expect(page.locator('.rd-audio-message')).toContainText('Đang nghe tiếng con vật')
      }
      if (slug === 'ghep-chu') {
        const used = new Set<number>()
        for (const letter of Array.from(question.item.text as string)) {
          const position = (question.letters as string[]).findIndex((value, offset) => value === letter && !used.has(offset))
          expect(position).toBeGreaterThanOrEqual(0)
          used.add(position)
          await page.locator('.rd-letter-bank button').nth(position).click()
        }
      } else if (slug === 'noi-hinh-va-tu') {
        for (const item of question.leftItems as Item[]) {
          await page.getByRole('button', { name: 'Chọn hình ' + item.text, exact: true }).click()
          await page.locator('.rd-pair-grid > div').nth(1).getByRole('button', { name: item.text, exact: true }).click()
        }
      }
      const received = page.waitForResponse((value) => value.url().endsWith('/answers') && value.request().method() === 'POST')
      if (slug === 'ghep-chu') await page.getByRole('button', { name: /Ghép xong rồi/ }).click()
      else if (slug === 'noi-hinh-va-tu') await page.getByRole('button', { name: /Gửi các đôi bạn/ }).click()
      else await page.getByRole('button', { name: 'Chọn hình ' + question.item.text, exact: true }).click()
      const response = await received
      expect(response.ok(), await response.text()).toBeTruthy()
      session = await response.json()
      expect(session.lastAnswerCorrect).toBeTruthy()
    }
    await expect(page.getByRole('heading', { name: 'Bé đã hoàn thành rồi!' })).toBeVisible()
    expect(session.stars).toBe(3)
  }
  const summary = await (await request.get('/api/reading/students/' + studentId + '/summary', { headers: headers() })).json()
  expect(summary.completedGames).toBeGreaterThanOrEqual(4)
  expect(summary.stars).toBeGreaterThanOrEqual(12)
})

test('both voice games require real saved PhoWhisper attempts before advancing', async ({ page }) => {
  test.setTimeout(240000)
  test.skip(!existsSync(captureFile), 'No licensed Vietnamese recording available for real voice-game testing.')
  for (const slug of ['nhin-hinh-doc-ten', 'nghe-doc-theo']) {
    await page.goto('/hoc-doc/tro-choi/' + slug)
    await page.getByRole('button', { name: 'Bắt đầu chơi', exact: false }).click()
    for (let index = 0; index < 5; index++) {
      await expect(page.getByRole('button', { name: /Gửi kết quả và sang câu tiếp/ })).toHaveCount(0)
      await page.locator('input[type=file]').setInputFiles(captureFile)
      const received = page.waitForResponse(async value => {
        if (!value.url().includes('/api/reading/attempts') || value.request().method() !== 'POST') return false
        // Busy is expected to retry; every other error still fails the assertion below.
        return value.status() !== 503 || (await value.json()).code !== 'SPEECH_BUSY'
      }, { timeout: 180000 })
      await page.getByRole('button', { name: 'Gửi bài đọc của bé', exact: true }).click()
      const recording = await received
      expect(recording.ok(), await recording.text()).toBeTruthy()
      const evidence = await recording.json()
      expect(evidence.transcript.trim()).not.toBe('')
      await expect(page.getByTestId('reading-result')).toContainText(evidence.transcript)
      // The public sample says 'mèo'; other targets deliberately exercise real mismatch handling.
      const answered = page.waitForResponse((value) => value.url().endsWith('/answers') && value.request().method() === 'POST')
      await page.getByRole('button', { name: /Gửi kết quả và sang câu tiếp/ }).click()
      const response = await answered
      expect(response.ok(), await response.text()).toBeTruthy()
      const game = await response.json()
      expect(game.answered).toBe(index + 1)
      expect(game.lastAnswerCorrect).toBe(evidence.comparison.matched)
    }
    await expect(page.getByRole('heading', { name: 'Bé đã hoàn thành rồi!' })).toBeVisible()
  }
})

test('visible reading activity is timed by the server separately from recordings and rewards', async ({ page, request }) => {
  test.setTimeout(60000)
  const before = await (await request.get('/api/reading/students/' + studentId + '/summary', { headers: headers() })).json()
  const started = page.waitForResponse((value) => value.url().endsWith('/activity') && value.request().method() === 'POST')
  await page.goto('/hoc-doc')
  const start = await started
  expect(start.ok(), await start.text()).toBeTruthy()
  const pulse = page.waitForResponse((value) => value.url().endsWith('/activity') && value.request().postDataJSON()?.event === 'PULSE', { timeout: 25000 })
  await page.getByRole('heading', { name: /mình cùng khám phá/ }).click()
  const heartbeat = await pulse
  expect(heartbeat.ok(), await heartbeat.text()).toBeTruthy()
  const measured = await heartbeat.json()
  expect(measured.sessionSeconds).toBeGreaterThanOrEqual(10)
  expect(measured.sessionSeconds).toBeLessThanOrEqual(30)
  const after = await (await request.get('/api/reading/students/' + studentId + '/summary', { headers: headers() })).json()
  expect(after.studySeconds).toBeGreaterThan(before.studySeconds)
  expect(after.recordedSeconds).toBe(before.recordedSeconds)
  expect(after.xp).toBe(before.xp)
  expect(after.stars).toBe(before.stars)
  await page.goto('/hoc-doc/ba-me')
  await expect(page.locator('.reading-module')).toContainText('Thời gian học đang hoạt động')
  await page.screenshot({ path: 'test-results/reading-parent-activity.png', fullPage: true, animations: 'disabled' })
})

test('busy retries retain one request ID and repeated clicks only save one real attempt', async ({ page, request }) => {
  test.setTimeout(90000)
  await page.goto('/hoc-doc/luyen-doc/animal-cat')
  await page.evaluate(id => sessionStorage.removeItem('netxinh.reading.request.' + id + '.animal-cat'), studentId)
  const before = await (await request.get('/api/reading/students/' + studentId + '/summary', { headers: headers() })).json()
  const ids: string[] = []
  await page.route('**/api/reading/attempts', async route => {
    const body = route.request().postDataBuffer()?.toString() ?? ''
    ids.push(body.match(/name="requestId"\r\n\r\n([a-f0-9-]+)/)?.[1] ?? '')
    if (ids.length <= 2) await route.fulfill({ status: 503, json: { code: 'SPEECH_BUSY', message: 'Busy boundary test', retryAfterSeconds: 2 } })
    else await route.continue()
  })
  await page.locator('input[type=file]').setInputFiles(captureFile)
  await page.getByTestId('reading-send').evaluate((button: HTMLButtonElement) => { button.click(); button.click(); button.click() })
  await expect(page.locator('.rd-record-state')).toContainText('Pip đang bận')
  await expect(page.getByTestId('reading-result')).toBeVisible({ timeout: 45000 })
  expect(ids).toHaveLength(3); expect(ids[0]).not.toBe(''); expect(new Set(ids).size).toBe(1)
  const after = await (await request.get('/api/reading/students/' + studentId + '/summary', { headers: headers() })).json()
  expect(after.attempts).toBe(before.attempts + 1)
})

test('lost successful response and reload recover the saved request without posting a new attempt', async ({ page, request }) => {
  test.setTimeout(60000)
  await page.goto('/hoc-doc/luyen-doc/animal-cat')
  await page.evaluate(id => sessionStorage.removeItem('netxinh.reading.request.' + id + '.animal-cat'), studentId)
  const before = await (await request.get('/api/reading/students/' + studentId + '/summary', { headers: headers() })).json()
  let posts = 0
  await page.route('**/api/reading/attempts', async route => {
    posts++
    // Chromium's intercepted upload body can omit binary parts in route.fetch().
    // Reconstruct this test's actual licensed WAV with the exact browser UUID.
    const id = route.request().postDataBuffer()?.toString().match(/name="requestId"\r\n\r\n([a-f0-9-]+)/)?.[1]
    expect(id).toBeTruthy()
    const real = await request.post('/api/reading/attempts', { headers: headers(), multipart: {
      studentId: String(studentId), itemId: 'animal-cat', requestId: id!,
      file: {name:'reading-speech.wav',mimeType:'audio/wav',buffer:readFileSync(captureFile)},
    } })
    expect(real.ok(), await real.text()).toBeTruthy()
    await route.abort('connectionreset') // only lose the response; actual ASR/persistence already succeeded
  })
  await page.locator('input[type=file]').setInputFiles(captureFile)
  await page.getByTestId('reading-send').click()
  await expect(page.getByTestId('reading-result')).toBeVisible({ timeout: 30000 })
  const firstText = await page.locator('.rd-transcript').innerText()
  await page.reload()
  await page.locator('input[type=file]').setInputFiles(captureFile)
  await page.getByTestId('reading-send').click()
  await expect(page.getByTestId('reading-result')).toBeVisible()
  expect(await page.locator('.rd-transcript').innerText()).toBe(firstText)
  expect(posts).toBe(1)
  const after = await (await request.get('/api/reading/students/' + studentId + '/summary', { headers: headers() })).json()
  expect(after.attempts).toBe(before.attempts + 1)
})

test('cancel stops busy backoff and manual retry keeps the original recording and request ID', async ({ page }) => {
  test.setTimeout(60000)
  await page.goto('/hoc-doc/luyen-doc/animal-cat')
  await page.evaluate(id => sessionStorage.removeItem('netxinh.reading.request.' + id + '.animal-cat'), studentId)
  const ids: string[] = []
  let busy = true
  await page.route('**/api/reading/attempts', async route => {
    ids.push(route.request().postDataBuffer()?.toString().match(/name="requestId"\r\n\r\n([a-f0-9-]+)/)?.[1] ?? '')
    if (busy) await route.fulfill({status:503,json:{code:'SPEECH_BUSY'}})
    else await route.continue()
  })
  await page.locator('input[type=file]').setInputFiles(captureFile)
  await page.getByTestId('reading-send').click()
  await expect(page.locator('.rd-record-state')).toContainText('Pip đang bận')
  await page.getByRole('button', { name: 'Hủy chờ', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Đã dừng chờ')
  await page.waitForTimeout(2300)
  expect(ids).toHaveLength(1)
  busy = false
  await page.getByRole('button', { name: 'Thử gửi lại', exact: true }).click()
  await expect(page.getByTestId('reading-result')).toBeVisible({ timeout: 30000 })
  expect(ids).toHaveLength(2); expect(ids[0]).toBe(ids[1])
})

test('history filter requests all unmatched records from the server and resets pagination', async ({ page }) => {
  await page.goto('/hoc-doc/hanh-trinh')
  const response = page.waitForResponse(value => {
    const url = new URL(value.url())
    return url.pathname.endsWith('/history') && url.searchParams.get('onlyUnmatched') === 'true'
  })
  await page.getByRole('checkbox', { name: 'Chỉ xem bài chưa khớp trong toàn bộ lịch sử' }).check()
  const result = await (await response).json()
  expect(result.page).toBe(0)
  expect(result.content.every((attempt: {comparison:{matched:boolean}}) => !attempt.comparison.matched)).toBeTruthy()
})
