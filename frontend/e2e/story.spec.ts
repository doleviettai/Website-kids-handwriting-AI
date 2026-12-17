import { expect, test, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import process from 'node:process'
import { settings } from './local-settings'

const definitions = JSON.parse(readFileSync('../backend/src/main/resources/stories/catalog.json', 'utf8')) as {
  id: string; preschoolActivities: { options: { id: string; label: string }[]; correctOptionId: string }[]
  grade1Activities: { options: { id: string; label: string }[]; correctOptionId: string }[]
}[]
const root = '/the-gioi-ke-chuyen'
const email = 'e2e-' + randomUUID() + '@example.test'
let token = '', young = 0, older = 0, firstGrade = 0, teacherToken = '', teacherClassroom = 0, teacherStudent = 0
const teacherEmail = 'e2e-teacher-' + randomUUID() + '@example.test'
const otherEmail = 'e2e-' + randomUUID() + '@example.test'
const storyTestSchema = process.env.DB_NAME || settings['db.name']
if (!/^[A-Za-z0-9_]+$/.test(storyTestSchema || '')) throw new Error('Explicit valid Story test database required')
const headers = () => ({ Authorization: 'Bearer ' + token })
const card = (page: Page, title: string) => page.getByTestId('story-card').filter({ has: page.getByRole('heading', { name: title, exact: true }) })
test.use({ screenshot: 'only-on-failure' })

test.beforeAll(async ({ request }) => {
  const registered = await request.post('/api/auth/register', { data: { email, password: 'Story-' + randomUUID(), fullName: 'Gia đình kiểm thử kể chuyện' } })
  expect(registered.status()).toBe(201); token = (await registered.json()).accessToken
  const create = async (nickname: string, age: number, gradeLevel: string) => {
    const response = await request.post('/api/students', { headers: headers(), data: { nickname, birthYear: new Date().getFullYear() - age, gradeLevel } })
    expect(response.status()).toBe(201); return (await response.json()).id as number
  }
  young = await create('Bé mẫu giáo bé', 3, 'MAU_GIAO')
  older = await create('Bé mẫu giáo lớn', 5, 'MAU_GIAO')
  firstGrade = await create('Bé lớp một', 6, 'LOP_1')
  const teacherPassword = 'StoryTeacher-' + randomUUID()
  const registeredTeacher = await request.post('/api/auth/register', { data: { email: teacherEmail, password: teacherPassword, fullName: 'Giáo viên kiểm thử Story' } })
  const teacherAccount = await registeredTeacher.json()
  const teacherId = teacherAccount.user.id
  const schema = storyTestSchema
  const name = 'StoryClass-' + randomUUID(), code = randomUUID().replaceAll('-', '').slice(0, 12)
  const sql = "UPDATE users SET role='TEACHER' WHERE id=" + teacherId + "; INSERT INTO classrooms (teacher_id,name,school_year,grade_level,join_code) VALUES (" + teacherId + ",'" + name + "','2026-2027','MAU_GIAO','" + code + "'); INSERT INTO classroom_enrollments (classroom_id,student_id,display_name) SELECT id," + older + ",'Story teacher fixture' FROM classrooms WHERE name='" + name + "'; SELECT id FROM classrooms WHERE name='" + name + "';"
  const updated = spawnSync('C:/Program Files/MySQL/MySQL Server 8.4/bin/mysql.exe', ['--host=' + settings['db.host'], '--port=' + settings['db.port'], '--user=' + settings['db.username'], '--database=' + schema, '--batch', '--skip-column-names', '--execute', sql], { encoding: 'utf8', windowsHide: true, env: { ...process.env, MYSQL_PWD: settings['db.password'] } })
  expect(updated.status).toBe(0); teacherClassroom = Number(updated.stdout.trim())
  const teacherLogin = await request.post('/api/auth/login', { data: { email: teacherAccount.user.email, password: teacherPassword } })
  expect(teacherLogin.status()).toBe(200); teacherToken = (await teacherLogin.json()).accessToken; teacherStudent = older

})
test.beforeEach(async ({ page }) => {
  await page.addInitScript(value => { sessionStorage.setItem('netxinh.access-token.v2', value) }, token)
})
test.afterAll(() => {
  if (!/^e2e-[a-f0-9-]+@example\.test$/.test(email) || !/^e2e-[a-f0-9-]+@example\.test$/.test(otherEmail)
    || !/^e2e-teacher-[a-f0-9-]+@example\.test$/.test(teacherEmail)) throw new Error('Unsafe fixture identity')
  const account = "SELECT id FROM users WHERE email='" + email + "'"
  const childIds = "SELECT id FROM students WHERE parent_id IN (" + account + ")"
  const teacher = "SELECT id FROM users WHERE email='" + teacherEmail + "'"
  const sql = "START TRANSACTION; DELETE FROM classroom_enrollments WHERE student_id IN (" + childIds + "); DELETE FROM classrooms WHERE teacher_id IN (" + teacher + "); DELETE FROM notifications WHERE recipient_id IN (" + account + ") OR recipient_id IN (" + teacher + "); DELETE FROM students WHERE parent_id IN (" + account + "); DELETE FROM users WHERE email IN ('" + email + "','" + teacherEmail + "','" + otherEmail + "'); COMMIT;"
  const result = spawnSync(process.env.MYSQL_CLI || 'C:/Program Files/MySQL/MySQL Server 8.4/bin/mysql.exe',
    ['--host=' + settings['db.host'], '--port=' + settings['db.port'], '--user=' + settings['db.username'], '--database=' + storyTestSchema, '--execute', sql],
    { encoding: 'utf8', windowsHide: true, env: { ...process.env, MYSQL_PWD: settings['db.password'] } })
  expect(result.status, 'Only the UUID Story fixtures are removed').toBe(0)
})

async function select(page: Page, id: number) {
  await page.goto(root)
  await page.getByRole('combobox', { name: 'Chọn hồ sơ bé', exact: true }).selectOption(String(id))
  await expect(page.getByTestId('story-card')).toHaveCount(3)
}
async function begin(page: Page, storyId: string) {
  await page.goto(root + '/truyen/' + storyId)
  await page.getByRole('checkbox', { name: 'Con đã xem và sẵn sàng làm hoạt động' }).check()
  await page.getByRole('button', { name: 'Cùng Pip làm hoạt động', exact: false }).click()
  await expect(page.getByRole('heading', { name: 'Giỏi quá! Bây giờ Pip có vài câu hỏi nhỏ dành cho con nhé!' })).toBeVisible()
  await page.getByRole('button', { name: 'Mình bắt đầu nhé', exact: false }).click()
}
async function finishQuiz(page: Page, storyId: string, grade: 'preschoolActivities' | 'grade1Activities', count: number) {
  const questions = definitions.find(story => story.id === storyId)![grade].slice(0, count)
  for (const [index, question] of questions.entries()) {
    const label = question.options.find(o => o.id === question.correctOptionId)!.label
    await page.getByRole('button', { name: label, exact: true }).click()
    await page.getByRole('button', { name: 'Con chọn câu này', exact: false }).click()
    if (index < count - 1) await page.getByRole('button', { name: 'Câu tiếp theo', exact: false }).click()
  }
  await expect(page.getByTestId('story-result')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Con đã hoàn thành hoạt động!' })).toBeVisible()
}

test('library, search, categories, real sample embed and explicit fallback are integrated', async ({ page }) => {
  await select(page, older)
  await expect(page.getByRole('link', { name: 'Thế giới kể chuyện', exact: true })).toHaveAttribute('href', root)
  await expect(page.getByText('Mẫu giáo lớn', { exact: true }).first()).toBeVisible()
  await page.getByLabel('Tìm câu chuyện').fill('Rùa')
  await expect(page.getByTestId('story-card')).toHaveCount(1)
  await page.getByLabel('Tìm câu chuyện').fill('')
  await page.getByLabel('Lọc chủ đề câu chuyện').selectOption('HOP_TAC')
  await expect(page.getByTestId('story-card')).toHaveCount(1)
  await expect(card(page, 'Cô gà mái đỏ câu chuyện cổ tích - Truyện cổ tích việt nam - Hoạt hình')).toBeVisible()
  await page.goto(root + '/truyen/ngon-nen-mo')
  const frame = page.locator('iframe')
  await expect(frame).toHaveAttribute('src', /youtube-nocookie\.com\/embed\/H9PUkH9CjIE\?autoplay=0/)
  await expect(frame).toHaveAttribute('allowfullscreen', '')
  await expect(page.getByRole('link', { name: 'Mở trên YouTube', exact: false })).toHaveAttribute('href', 'https://www.youtube.com/watch?v=H9PUkH9CjIE')
  await page.getByRole('button', { name: 'Video không phát được', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Video chưa phát được ở đây' })).toBeVisible()
  await expect(page.locator('iframe')).toHaveCount(0)
  await page.getByRole('checkbox', { name: 'Con đã xem và sẵn sàng làm hoạt động' }).check()
  await page.getByRole('button', { name: 'Lưu xác nhận của con', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Đã lưu lời xác nhận của con' })).toBeVisible()
  await expect(page.getByText('Câu hỏi đang được duyệt theo nội dung thật. Hoạt động chưa được đánh dấu hoàn thành.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Con đã hoàn thành hoạt động!' })).toHaveCount(0)
})

test('profile-derived preschool and grade-one activities save real results and journey entries', async ({ page, request }) => {
  await select(page, young)
  await begin(page, 'rua-va-tho')
  await expect(page.getByText('Mẫu giáo bé · Câu 1/2')).toBeVisible()
  await finishQuiz(page, 'rua-va-tho', 'preschoolActivities', 2)
  await expect(page.getByText('Nhận ra khuôn mặt buồn.')).toBeVisible()
  const preschoolSession = page.url().split('/').at(-1)!
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Con đã hoàn thành hoạt động!' })).toBeVisible()
  const preschool = await request.get('/api/stories/sessions/' + preschoolSession, { headers: headers() })
  expect((await preschool.json()).studentId).toBe(young)

  await page.getByRole('combobox', { name: 'Chọn hồ sơ bé', exact: true }).selectOption(String(firstGrade))
  await expect(page.getByRole('heading', { name: 'Hoạt động này thuộc hồ sơ khác' })).toBeVisible()
  await begin(page, 'ga-mai-do')
  await expect(page.getByText('Lớp 1 · Câu 1/3')).toBeVisible()
  await finishQuiz(page, 'ga-mai-do', 'grade1Activities', 3)
  await expect(page.getByText('Biết giúp bạn trong việc chung.')).toBeVisible()
  const sessionId = page.url().split('/').at(-1)!
  const real = await request.get('/api/stories/sessions/' + sessionId, { headers: headers() })
  const saved = await real.json()
  expect(saved.studentId).toBe(firstGrade); expect(saved.grade).toBe('LOP_1'); expect(saved.correct).toBe(3)
  expect(saved.viewingEvidence).toBe('SELF_REPORTED'); expect(saved.completedAt).toBeTruthy()
  await page.goto('/tien-do')
  await expect(page.getByRole('region', { name: 'Hành trình kể chuyện' })).toContainText('Cô gà mái đỏ')
  await page.getByRole('region', { name: 'Hành trình kể chuyện' }).getByRole('link', { name: 'Xem hoạt động', exact: false }).first().click()
  await expect(page.getByTestId('story-result')).toBeVisible()
})

test('network failure retries the same confirmation without duplicate sessions', async ({ page, request }) => {
  await select(page, older)
  await page.goto(root + '/truyen/rua-va-tho')
  const before = await (await request.get('/api/stories/students/' + older + '/history', { headers: headers() })).json()
  let submitted = false
  await page.route('**/api/stories/sessions', async route => {
    if (!submitted && route.request().method() === 'POST') {
      submitted = true
      await route.fetch()
      await route.abort()
    } else await route.continue()
  })
  await page.getByRole('checkbox', { name: 'Con đã xem và sẵn sàng làm hoạt động' }).check()
  await page.getByRole('button', { name: 'Cùng Pip làm hoạt động', exact: false }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.getByRole('button', { name: 'Cùng Pip làm hoạt động', exact: false }).click()
  await expect(page.getByRole('heading', { name: 'Giỏi quá! Bây giờ Pip có vài câu hỏi nhỏ dành cho con nhé!' })).toBeVisible()
  const after = await (await request.get('/api/stories/students/' + older + '/history', { headers: headers() })).json()
  expect(after.totalElements).toBe(before.totalElements + 1)
})

test('mobile, tablet and desktop preserve the workspace and large controls', async ({ page }) => {
  await select(page, older)
  for (const width of [1440, 768, 390, 360]) {
    await page.setViewportSize({ width, height: 960 })
    for (const route of [root, root + '/truyen/rua-va-tho', root + '/hanh-trinh']) {
      await page.goto(route)
      await expect(page.getByTestId('story-module')).toBeVisible()
      await expect(page.locator('.story-module .request-loading')).toHaveCount(0)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), route + ' at ' + width).toBeTruthy()
      for (const button of await page.locator('.story-module .story-button:visible').all()) {
        const box = (await button.boundingBox())!; expect(box.height).toBeGreaterThanOrEqual(44)
      }
      if ((width === 1440 || width === 390) && !route.endsWith('hanh-trinh'))
        await page.screenshot({ path: 'test-results/story-' + width + '-' + (route === root ? 'library' : 'watch') + '.png', fullPage: true, animations: 'disabled' })
    }
  }
})

test('unrelated parent cannot access Story sessions or child history through API', async ({ request }) => {
  const second = otherEmail
  const registered = await request.post('/api/auth/register', { data: { email: second, password: 'Other-' + randomUUID(), fullName: 'Kiểm thử quyền Story' } })
  const other = (await registered.json()).accessToken
  const response = await request.get('/api/stories/students/' + young + '/history', { headers: { Authorization: 'Bearer ' + other } })
  expect(response.status()).toBe(404)
  // This UUID account is removed by the same bounded fixture cleanup.
})


test('player errors use the fallback and unrelated messages cannot claim video completion', async ({ page }) => {
  await select(page, older)
  await page.goto(root + '/truyen/ngon-nen-mo')
  await page.evaluate(() => window.postMessage({ event: 'onStateChange', info: 0 }, window.location.origin))
  await expect(page.getByText('Trình phát đã báo đến cuối video.', { exact: false })).toHaveCount(0)
  // A provider-event fixture tests the blocked-embed lifecycle, not actual playback.
  await page.route('https://www.youtube-nocookie.com/embed/**', route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><button id="fail">Provider error fixture</button><script>document.getElementById("fail").onclick=()=>parent.postMessage({event:"onError",info:101},"*")</script>',
  }))
  await page.reload()
  await page.frameLocator('iframe').getByRole('button', { name: 'Provider error fixture' }).click()
  await expect(page.getByRole('heading', { name: 'Video chưa phát được ở đây' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Mở trên YouTube', exact: false })).toHaveAttribute('target', '_blank')
})

test('real YouTube sample loads or provides the working external-link fallback', async ({ page }) => {
  test.setTimeout(45000)
  await select(page, older)
  await page.goto(root + '/truyen/ngon-nen-mo')
  const provider = page.frameLocator('iframe')
  let playback = false, providerText = ''
  try {
    await expect(provider.locator('body')).toBeVisible({ timeout: 12000 })
    providerText = (await provider.locator('body').innerText({ timeout: 3000 })).slice(0, 600)
    const play = provider.getByRole('button', { name: /play|phát/i }).first()
    if (await play.isVisible({ timeout: 3000 }).catch(() => false)) {
      await play.click({ timeout: 3000 })
      await expect.poll(() => provider.locator('video').evaluateAll(videos => videos.some(v => (v as HTMLVideoElement).currentTime > 0 && !(v as HTMLVideoElement).paused)), { timeout: 8000 }).toBeTruthy()
      playback = true
    }
  } catch { /* Provider/network restrictions are handled by the explicit fallback below. */ }
  if (!playback) {
    await page.getByRole('button', { name: 'Video không phát được', exact: true }).click()
    await expect(page.getByRole('heading', { name: 'Video chưa phát được ở đây' })).toBeVisible()
  }
  await expect(page.getByRole('link', { name: 'Mở trên YouTube', exact: false })).toHaveAttribute('href', 'https://www.youtube.com/watch?v=H9PUkH9CjIE')
  console.log('YouTube sample result:', JSON.stringify({ playback, fallbackAvailable: true, providerText }))
})


test('teacher follows the classroom link and reads Story history without submit controls', async ({ page, request }) => {
  const start = await request.post('/api/stories/sessions', { headers: headers(), data: { studentId: teacherStudent, storyId: 'rua-va-tho', requestId: randomUUID(), confirmed: true, clientReportedEnded: false } })
  expect(start.status()).toBe(200)
  await page.addInitScript(value => sessionStorage.setItem('netxinh.access-token.v2', value), teacherToken)
  await page.goto('/giao-vien/lop/' + teacherClassroom)
  await page.getByRole('link', { name: 'Hành trình kể chuyện', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Hành trình kể chuyện' })).toContainText('Rùa và Thỏ')
  await page.getByRole('link', { name: 'Xem hoạt động', exact: false }).first().click()
  await expect(page.getByTestId('story-result')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Con chọn câu này', exact: false })).toHaveCount(0)
})


test('lost answer response retries once and preserves the selected answer and server result', async ({ page, request }) => {
  await select(page, older)
  await begin(page, 'rua-va-tho')
  const sessionId = page.url().split('/').at(-1)!
  let intercepted = false
  await page.route('**/api/stories/sessions/' + sessionId + '/answers', async route => {
    if (!intercepted) { intercepted = true; await route.fetch(); await route.abort() }
    else await route.continue()
  })
  await page.getByRole('button', { name: 'Buồn', exact: true }).click()
  await page.getByRole('button', { name: 'Con chọn câu này', exact: false }).click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Buồn', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Thử gửi lại lựa chọn', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Con tìm được rồi!' })).toBeVisible()
  const saved = await (await request.get('/api/stories/sessions/' + sessionId, { headers: headers() })).json()
  expect(saved.answered).toBe(1); expect(saved.correct).toBe(1); expect(saved.answers).toHaveLength(1)
  await page.reload()
  await expect(page.getByText('Mẫu giáo lớn · Câu 2/3')).toBeVisible()
})

test('wrong choices show a useful explanation and a result beyond the score', async ({ page }) => {
  await select(page, young)
  await begin(page, 'ga-mai-do')
  await page.getByRole('button', { name: 'Buồn', exact: true }).click()
  await page.getByRole('button', { name: 'Con chọn câu này', exact: false }).click()
  await expect(page.getByRole('heading', { name: 'Mình cùng khám phá thêm nhé!' })).toBeVisible()
  await expect(page.getByText('Nụ cười thường thể hiện niềm vui.')).toBeVisible()
  await page.getByRole('button', { name: 'Câu tiếp theo', exact: false }).click()
  await page.getByRole('button', { name: 'Cùng giúp Gà', exact: true }).click()
  await page.getByRole('button', { name: 'Con chọn câu này', exact: false }).click()
  await expect(page.getByTestId('story-result')).toContainText('1/2')
  await expect(page.getByRole('heading', { name: 'Những ý con đã chọn đúng' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Bài học mang theo' })).toBeVisible()
  await expect(page.getByText('Con đã cố gắng rồi!', { exact: false })).toBeVisible()
})
