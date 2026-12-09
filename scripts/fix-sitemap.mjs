// Post-process the generated sitemap: VitePress resolves <loc> entries
// against `hostname` without applying `base`, which would point a project
// site at 404 URLs. This rewrites them to the real /sqltoy-docs/ paths.
import { readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const BASE = '/sqltoy-docs'
const HOST = 'https://sagframe.github.io'
const file = resolve('.vitepress/dist/sitemap.xml')

const xml = await readFile(file, 'utf8')
const fixed = xml.replaceAll(`${HOST}/`, `${HOST}${BASE}/`)
await writeFile(file, fixed)
console.log(`sitemap: rewrote URLs with ${BASE} prefix`)
