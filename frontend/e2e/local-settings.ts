import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import process from 'node:process'

const require = createRequire(import.meta.url)
const settings: Record<string, string> = {}
for (const name of ['../backend/config/local.yaml', '../backend/config/local.properties']) {
  if (!existsSync(name)) continue
  if (name.endsWith('.properties')) {
    for (const line of readFileSync(name, 'utf8').split(/\r?\n/)) {
      if (line.trimStart().startsWith('#') || !line.includes('=')) continue
      const split = line.indexOf('=')
      settings[line.slice(0, split).trim()] = line.slice(split + 1).trim()
    }
  } else {
    const { yaml } = require('playwright-core/lib/utilsBundle') as { yaml: { parse: (text: string) => Record<string, unknown> } }
    const flatten = (value: Record<string, unknown>, prefix = '') => {
      for (const [key, entry] of Object.entries(value)) {
        const path = prefix ? prefix + '.' + key : key
        if (entry && typeof entry === 'object' && !Array.isArray(entry)) flatten(entry as Record<string, unknown>, path)
        else if (entry !== undefined && entry !== null) settings[path] = String(entry)
      }
    }
    flatten(yaml.parse(readFileSync(name, 'utf8')))
  }
}
const overrides: Record<string, string | undefined> = {
  'db.host': process.env.DB_HOST, 'db.port': process.env.DB_PORT,
  'db.name': process.env.DB_NAME, 'db.username': process.env.DB_USERNAME,
  'db.password': process.env.DB_PASSWORD,
  'app.bootstrap.admin.email': process.env.ADMIN_EMAIL,
  'app.bootstrap.admin.password': process.env.ADMIN_PASSWORD,
}
for (const [key, value] of Object.entries(overrides)) if (value !== undefined) settings[key] = value
export { settings }

export function syntheticFamilyCleanupSql(email: string) {
  if (!/^e2e-[a-f0-9-]+@example\.test$/.test(email)) throw new Error('Unsafe test family identity')
  const account = "SELECT id FROM users WHERE email='" + email + "' AND role='PARENT'"
  const children = 'SELECT id FROM students WHERE parent_id IN (' + account + ')'
  const submissions = 'SELECT id FROM submissions WHERE student_id IN (' + children + ')'
  const plans = 'SELECT id FROM practice_plans WHERE student_id IN (' + children + ')'
  return 'START TRANSACTION; ' + [
    'DELETE FROM notifications WHERE recipient_id IN (' + account + ') OR student_id IN (' + children + ') OR submission_id IN (' + submissions + ')',
    'DELETE FROM submission_comments WHERE submission_id IN (' + submissions + ') OR author_id IN (' + account + ')',
    'DELETE FROM submission_errors WHERE submission_id IN (' + submissions + ')',
    'DELETE FROM student_progress WHERE student_id IN (' + children + ')',
    'DELETE FROM submissions WHERE student_id IN (' + children + ')',
    'DELETE FROM practice_plan_items WHERE plan_id IN (' + plans + ')',
    'DELETE FROM practice_plans WHERE student_id IN (' + children + ')',
    'DELETE FROM student_goals WHERE student_id IN (' + children + ')',
    'DELETE FROM students WHERE parent_id IN (' + account + ')',
    "DELETE FROM users WHERE email='" + email + "' AND role='PARENT'",
  ].join('; ') + '; COMMIT;'
}
