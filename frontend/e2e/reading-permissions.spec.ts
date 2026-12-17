import { expect, test } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import process from 'node:process'
import { settings, syntheticFamilyCleanupSql } from './local-settings'

test.use({ launchOptions: { args: ['--use-fake-device-for-media-stream'] } })

const parentEmail = 'e2e-' + randomUUID() + '@example.test'
const teacherEmail = 'e2e-' + randomUUID() + '@example.test'
const otherEmail = 'e2e-' + randomUUID() + '@example.test'
const teacherPassword = 'Reading-' + randomUUID()
let token = '', teacherToken = '', studentId = 0, foreignStudentId = 0
function sql(query: string) {
  const result = spawnSync(process.env.MYSQL_CLI || 'mysql', [
    '--host=' + settings['db.host'], '--port=' + settings['db.port'],
    '--user=' + settings['db.username'], '--database=' + settings['db.name'], '--execute', query,
  ], { encoding: 'utf8', windowsHide: true, env: { ...process.env, MYSQL_PWD: settings['db.password'] } })
  expect(result.status, 'Only UUID reading fixtures are modified').toBe(0)
}
test.beforeAll(async ({ request }) => {
  for (const [email, password] of [[parentEmail, 'Reading-' + randomUUID()], [teacherEmail, teacherPassword], [otherEmail, 'Reading-' + randomUUID()]]) {
    const result = await request.post('/api/auth/register', { data: { email, password, fullName: 'Reading role fixture' } })
    expect(result.status()).toBe(201)
    const auth = await result.json()
    if (email === parentEmail || email === otherEmail) {
      const child = await request.post('/api/students', { headers: { Authorization: 'Bearer ' + auth.accessToken }, data: { nickname: 'Reading permission fixture', birthYear: 2021, gradeLevel: 'MAU_GIAO' } })
      expect(child.status()).toBe(201)
      if (email === parentEmail) { token = auth.accessToken; studentId = (await child.json()).id }
      else foreignStudentId = (await child.json()).id
    }
  }
  if (!/^netxinh_reading_qa_\d+$/.test(settings['db.name'])) throw new Error('Teacher fixture requires the isolated QA schema')
  sql("UPDATE users SET role='TEACHER' WHERE email='" + teacherEmail + "' AND role='PARENT'")
  const login = await request.post('/api/auth/login', { data: { email: teacherEmail, password: teacherPassword } })
  expect(login.status()).toBe(200)
  const auth = await login.json(); expect(auth.user.role).toBe('TEACHER'); teacherToken = auth.accessToken
})
test.afterAll(() => {
  sql(syntheticFamilyCleanupSql(parentEmail))
  sql(syntheticFamilyCleanupSql(otherEmail))
  sql("DELETE FROM users WHERE email='" + teacherEmail + "' AND role='TEACHER'")
})
test.beforeEach(async ({ page }) => {
  await page.addInitScript(accessToken => sessionStorage.setItem('netxinh.access-token.v2', accessToken), token)
})

test('parent submits animal-dog when an older backend denies the new lookup endpoint', async ({ page }) => {
  await page.route('**/api/reading/students/*/requests/*', route => route.fulfill({ status: 403, json: { message: 'Bạn chưa có quyền truy cập chức năng này.' } }))
  await page.goto('/hoc-doc/luyen-doc/animal-dog')
  await page.locator('input[type=file]').setInputFiles('../ai-server/tests/fixtures/reading-speech.wav')
  const posted = page.waitForResponse(r => r.url().endsWith('/api/reading/attempts') && r.request().method() === 'POST')
  await page.getByTestId('reading-send').click()
  expect((await posted).status()).toBe(200)
  await expect(page.getByTestId('reading-result')).toBeVisible()
  await expect(page.getByTestId('reading-match-percent')).toContainText('%')
})

test('teacher logging into another tab does not overwrite the parent reading session', async ({ page, context, request }) => {
  test.setTimeout(60000)
  await page.goto('/hoc-doc/luyen-doc/animal-dog')
  const teacherPage = await context.newPage()
  await teacherPage.goto('/dang-nhap')
  await teacherPage.locator('input[name=email]').fill(teacherEmail)
  await teacherPage.locator('input[name=password]').fill(teacherPassword)
  await teacherPage.locator('button[type=submit]').click()
  await expect(teacherPage).toHaveURL(/giao-vien/)
  const parentUnchanged = await page.evaluate(accessToken => sessionStorage.getItem('netxinh.access-token.v2') === accessToken, token)
  expect(parentUnchanged).toBeTruthy()
  const teacherDenied = await request.post('/api/reading/attempts', {
    headers: { Authorization: 'Bearer ' + teacherToken },
    multipart: { studentId: String(studentId), itemId: 'animal-dog', requestId: randomUUID(), file: { name: 'fixture.wav', mimeType: 'audio/wav', buffer: readFileSync('../ai-server/tests/fixtures/reading-speech.wav') } },
  })
  expect(teacherDenied.status()).toBe(403)
  await page.locator('input[type=file]').setInputFiles('../ai-server/tests/fixtures/reading-speech.wav')
  // Keep this a new reading even when another test selected the same public WAV.
  await page.evaluate(id => sessionStorage.removeItem('netxinh.reading.request.' + id + '.animal-dog'), studentId)
  await page.getByTestId('reading-send').click()
  await expect(page.getByTestId('reading-result')).toBeVisible({ timeout: 30000 })
  await teacherPage.close()
})

test('compatibility path never posts a foreign child or a teacher request', async ({ page, request }) => {
  const foreign = await request.get('/api/reading/students/' + foreignStudentId + '/requests/' + randomUUID(), { headers: { Authorization: 'Bearer ' + token } })
  expect(foreign.status()).toBe(404)
  const teacher = await request.get('/api/reading/students/' + studentId + '/requests/' + randomUUID(), { headers: { Authorization: 'Bearer ' + teacherToken } })
  expect(teacher.status()).toBe(403)
  await page.route('**/api/reading/students/*/requests/*', route => route.fulfill({ status: 403, json: { message: 'Denied' } }))
  await page.goto('/hoc-doc/luyen-doc/animal-dog')
  const result = await page.evaluate(async id => {
    const { sendReadingAttempt } = await import('/src/api/readingSubmission.ts')
    try {
      await sendReadingAttempt(new Blob(['boundary-only'], { type: 'audio/wav' }), id, 'animal-dog', { id: crypto.randomUUID(), hash: '' }, new AbortController().signal, () => {})
      return 'unexpected'
    } catch (error) { return error instanceof Error ? error.message : 'error' }
  }, foreignStudentId)
  expect(result).toContain('không thuộc tài khoản')
})

test('real ASR results show percentage, decorative stars, tips, sample and read-again actions', async ({ page, context }) => {
  test.setTimeout(90000)
  await context.grantPermissions(['microphone'])
  for (const [itemId, percent, stars, text] of [
    ['animal-dog', '0%', 1, 'Bé đã mạnh dạn đọc rồi! Mình nghe mẫu và thử lại nhé.'],
    ['animal-cat', '100%', 4, 'Tuyệt vời! Bé đọc khớp hoàn toàn rồi!'],
  ] as const) {
    await page.goto('/hoc-doc/luyen-doc/' + itemId)
    await page.evaluate(({ id, item }) => sessionStorage.removeItem('netxinh.reading.request.' + id + '.' + item), {id:studentId,item:itemId})
    await page.locator('input[type=file]').setInputFiles('../ai-server/tests/fixtures/reading-speech.wav')
    await page.getByTestId('reading-send').click()
    const result = page.getByTestId('reading-result')
    await expect(result).toBeVisible({ timeout: 30000 })
    await expect(result.getByTestId('reading-match-percent')).toHaveText(percent)
    await expect(result).toContainText(text)
    await expect(result.getByRole('img', { name: stars + ' ngôi sao động viên, không cộng sao thưởng', exact: true })).toBeVisible()
    await expect(result).toContainText('không phải chấm phát âm')
    if (itemId === 'animal-dog') {
      await expect(result.getByRole('list', { name: 'Chỗ cần luyện' })).toContainText('dấu sắc')
      await expect(result.getByText('Đọc đúng', { exact: true })).toHaveCount(0)
    } else await expect(result.getByText('Đọc đúng', { exact: true })).toBeVisible()
    await result.getByRole('button', { name: 'Nghe mẫu', exact: false }).click()
    await page.setViewportSize({width:390,height:844})
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
    await page.screenshot({path:'test-results/reading-match-' + itemId + '.png',fullPage:true,animations:'disabled'})
    await result.getByRole('button', { name:'Đọc lại',exact:true }).click()
    await expect(page.getByRole('button',{name:'Dừng ghi âm',exact:true})).toBeVisible()
    await expect(page.getByTestId('reading-result')).toHaveCount(0)
    await page.getByRole('button',{name:'Dừng ghi âm',exact:true}).click()
    await page.setViewportSize({width:1365,height:920})
  }
})
test('system errors invite retry without showing a zero score', async ({ page }) => {
  await page.route('**/api/reading/attempts', route => route.fulfill({status:503,json:{message:'Chưa nghe rõ lời đọc. Bé thử lại nhé.'}}))
  await page.goto('/hoc-doc/luyen-doc/animal-dog')
  await page.evaluate(id => sessionStorage.removeItem('netxinh.reading.request.' + id + '.animal-dog'),studentId)
  await page.locator('input[type=file]').setInputFiles('../ai-server/tests/fixtures/reading-speech.wav')
  await page.getByTestId('reading-send').click()
  await expect(page.getByRole('alert')).toContainText('Bé thử lại')
  await expect(page.getByTestId('reading-match-percent')).toHaveCount(0)
})

test('public TTS cho is actually transcribed and displays 66,66 percent for dog without reward stars', async ({ page, request }) => {
  test.setTimeout(60000)
  const manifest = JSON.parse(readFileSync('public/phonics-audio/segments-manifest.json','utf8'))
  const sample = manifest.entries.find((entry: {text:string}) => entry.text === 'cho')
  expect(sample).toBeTruthy()
  const before = await (await request.get('/api/reading/students/' + studentId + '/summary',{headers:{Authorization:'Bearer ' + token}})).json()
  await page.goto('/hoc-doc/luyen-doc/animal-dog')
  await page.evaluate(id => sessionStorage.removeItem('netxinh.reading.request.' + id + '.animal-dog'),studentId)
  await page.locator('input[type=file]').setInputFiles('public' + sample.src)
  await page.getByTestId('reading-send').click()
  const result = page.getByTestId('reading-result')
  await expect(result).toBeVisible({timeout:30000})
  await expect(result.getByTestId('reading-match-percent')).toHaveText('66,66%')
  await expect(result).toContainText('Bé làm được một nửa rồi đó! Đọc chậm thêm chút nha.')
  await expect(result).toContainText('dấu sắc')
  await expect(result.getByRole('img',{name:'2 ngôi sao động viên, không cộng sao thưởng',exact:true})).toBeVisible()
  const after = await (await request.get('/api/reading/students/' + studentId + '/summary',{headers:{Authorization:'Bearer ' + token}})).json()
  expect(after.stars).toBe(before.stars)
  await page.setViewportSize({width:390,height:844})
  await page.screenshot({path:'test-results/reading-match-partial.png',fullPage:true,animations:'disabled'})
})
