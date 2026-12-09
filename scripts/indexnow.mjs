// Ping IndexNow (Bing, Yandex, Seznam, Naver) for the pages changed by the
// commit that triggered this deployment. Runs after GitHub Pages has
// published, so the URLs are live by the time a crawler fetches them.
//
// A commit that only touches the site shell (config.mts, theme, public/) still
// changes every rendered page's <head> and metadata, so in that case every
// page is resubmitted instead of nothing.
//
// The key is not a secret: IndexNow requires it to be publicly hosted at
// https://<host>/<key>.txt, so we discover it from public/ instead of
// duplicating it in the workflow file.
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'

const HOST = 'sagframe.github.io'
const BASE = '/sqltoy-docs'
const ENDPOINT = 'https://api.indexnow.org/indexnow'

function discoverKey() {
  if (process.env.INDEXNOW_KEY) return process.env.INDEXNOW_KEY
  for (const name of readdirSync('public')) {
    const match = /^([0-9a-f]{8,128})\.txt$/.exec(name)
    if (!match) continue
    const body = readFileSync(`public/${name}`, 'utf8').trim()
    if (body === match[1]) return match[1]
  }
  return ''
}

function gitChangedFiles() {
  const before = process.env.BEFORE_SHA || ''
  const after = process.env.AFTER_SHA || 'HEAD'
  const hasBefore = before.length > 0 && !/^0+$/.test(before)
  try {
    const args = hasBefore
      ? ['diff', '--name-only', `${before}..${after}`]
      : ['show', '--name-only', '--pretty=format:', after]
    return execFileSync('git', args, { encoding: 'utf8' }).split('\n')
  } catch (error) {
    // Force-push or shallow history: fall back to the tip commit only.
    try {
      return execFileSync('git', ['show', '--name-only', '--pretty=format:', after], { encoding: 'utf8' }).split('\n')
    } catch {
      return []
    }
  }
}

function allMarkdownFiles() {
  try {
    return execFileSync('git', ['ls-files', '*.md'], { encoding: 'utf8' }).split('\n')
  } catch {
    return []
  }
}

function isSiteShellChange(file) {
  return file === '.vitepress/config.mts' || file.startsWith('.vitepress/theme/') || file.startsWith('public/')
}

// Markdown source file -> public URL, mirroring the README rewrites in config.mts.
function toUrl(file) {
  if (!file.endsWith('.md')) return ''
  if (file.split('/').some((part) => part.startsWith('_'))) return ''
  let route = file.replace(/\.md$/, '')
  if (route === 'README') return `https://${HOST}${BASE}/`
  if (route.endsWith('/README')) route = route.slice(0, -'README'.length)
  return route.endsWith('/')
    ? `https://${HOST}${BASE}/${route}`
    : `https://${HOST}${BASE}/${route}.html`
}

const key = discoverKey()
if (!key) {
  console.log('indexnow: no key file found in public/, skipped')
  process.exit(0)
}

const changed = gitChangedFiles().map((file) => file.trim()).filter(Boolean)
const changedPages = changed.filter(
  (file) => file.endsWith('.md') && !file.split('/').some((part) => part.startsWith('_')),
)
const targets = changedPages.length > 0
  ? changedPages
  : (changed.some(isSiteShellChange) ? allMarkdownFiles() : [])

const urls = [...new Set(targets.map(toUrl).filter(Boolean))]
if (urls.length === 0) {
  console.log('indexnow: no changed pages, skipped')
  process.exit(0)
}

const payload = {
  host: HOST,
  key,
  keyLocation: `https://${HOST}${BASE}/${key}.txt`,
  urlList: urls,
}

let status = 0
for (let attempt = 1; attempt <= 3; attempt += 1) {
  try {
    const response = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify(payload),
    })
    status = response.status
    if (response.ok) break
    console.log(`indexnow: attempt ${attempt} returned ${status}: ${await response.text()}`)
  } catch (error) {
    status = 0
    console.log(`indexnow: attempt ${attempt} failed: ${error.message}`)
  }
  await new Promise((resolve) => setTimeout(resolve, 3000))
}

console.log(`indexnow: submitted ${urls.length} url(s) -> ${status}`)
for (const url of urls) console.log(`  ${url}`)

// A rejected ping must never fail the deployment: the site is already live.
process.exit(0)
