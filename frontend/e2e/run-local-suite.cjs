/* Run real local E2E with a temporary UUID admin; never change an existing account. */
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { randomUUID } = require('node:crypto')
const { spawnSync } = require('node:child_process')
const { yaml } = require('playwright-core/lib/utilsBundle')

const root = path.resolve(__dirname, '..')
process.chdir(root)
const config = {}
function flatten(value, prefix = '') {
  for (const [name, entry] of Object.entries(value)) {
    const key = prefix ? prefix + '.' + name : name
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) flatten(entry, key)
    else if (entry !== null && entry !== undefined) config[key] = String(entry)
  }
}
if (fs.existsSync('../backend/config/local.yaml')) flatten(yaml.parse(fs.readFileSync('../backend/config/local.yaml', 'utf8')))
if (fs.existsSync('../backend/config/local.properties')) {
  for (const line of fs.readFileSync('../backend/config/local.properties', 'utf8').split(/\r?\n/)) {
    if (line.trimStart().startsWith('#') || !line.includes('=')) continue
    const index = line.indexOf('='); config[line.slice(0, index).trim()] = line.slice(index + 1).trim()
  }
}
const mysql = process.env.MYSQL_CLI || 'C:/Program Files/MySQL/MySQL Server 8.4/bin/mysql.exe'
const java = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin/java.exe') : 'C:/Program Files/Java/jdk-21/bin/java.exe'
function jarFiles(directory) {
  if (!fs.existsSync(directory)) return []
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const name = path.join(directory, entry.name)
    return entry.isDirectory() ? jarFiles(name) : entry.name.endsWith('.jar') && !/-sources|-javadoc/.test(entry.name) ? [name] : []
  })
}
const cryptoJar = jarFiles(path.join(os.homedir(), '.gradle/caches/modules-2/files-2.1/org.springframework.security/spring-security-crypto'))[0]
if (!cryptoJar) throw new Error('Run backend tests first to make Spring BCrypt available')
const email = 'e2e-admin-' + randomUUID() + '@example.test'
const password = 'E2e-' + randomUUID()
const hash = spawnSync(java, ['--class-path', cryptoJar, 'e2e/support/E2ePasswordHash.java'], { encoding: 'utf8', env: { ...process.env, E2E_FIXTURE_PASSWORD: password }, windowsHide: true })
if (hash.status !== 0 || !/^\$2[aby]\$10\$[./A-Za-z0-9]{53}$/.test(hash.stdout.trim())) throw new Error('Could not create temporary BCrypt test fixture')
const env = { ...process.env, MYSQL_CLI: mysql, MYSQL_PWD: process.env.DB_PASSWORD || config['db.password'], ADMIN_EMAIL: email, ADMIN_PASSWORD: password, E2E_BASE_URL: process.env.E2E_BASE_URL || 'http://127.0.0.1:15173' }
function sql(text) {
  const result = spawnSync(mysql, ['--protocol=TCP', '--host=' + (process.env.DB_HOST || config['db.host']), '--port=' + (process.env.DB_PORT || config['db.port']), '--user=' + (process.env.DB_USERNAME || config['db.username']), '--database=' + (process.env.DB_NAME || config['db.name']), '--execute', text], { encoding: 'utf8', env, windowsHide: true })
  if (result.status !== 0) throw new Error('Temporary test fixture database operation failed')
}
let inserted = false
try {
  sql("INSERT INTO users (email,password_hash,full_name,role) VALUES ('" + email + "','" + hash.stdout.trim() + "','QA temporary admin','ADMIN')")
  inserted = true
  const cli = path.join(path.dirname(require.resolve('@playwright/test/package.json')), 'cli.js')
  const result = spawnSync(process.execPath, [cli, 'test', ...process.argv.slice(2)], { stdio: 'inherit', env, windowsHide: true })
  process.exitCode = result.status ?? 1
} finally {
  if (inserted) {
    if (!/^e2e-admin-[a-f0-9-]+@example\.test$/.test(email)) throw new Error('Refusing unsafe fixture cleanup')
    sql("DELETE FROM notifications WHERE recipient_id IN (SELECT id FROM users WHERE email='" + email + "'); DELETE FROM users WHERE email='" + email + "' AND role='ADMIN'")
    console.log('Temporary UUID admin removed; existing accounts unchanged.')
  }
}
