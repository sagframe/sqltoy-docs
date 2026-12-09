import { readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitepress'
import zhSidebar from './sidebar.zh.json'
import enSidebar from './sidebar.en.json'

// Old docsify URLs (/#/query/dynamic_sql) -> VitePress routes (/query/dynamic_sql.html).
// Kept forever so links from blogs, READMEs and issues never break.
const HASH_REDIRECT = `(function () {
  try {
    var h = location.hash;
    if (!h || h.indexOf('#/') !== 0) return;
    var p = h.slice(2);
    if (!p || p === '/') { location.replace(location.pathname + location.search); return; }
    p = p.replace(/^\\/+/, '');
    var anchor = '';
    var i = p.indexOf('#');
    if (i > -1) { anchor = p.slice(i); p = p.slice(0, i); }
    if (p.slice(-3) === '.md') { p = p.slice(0, -3) + '.html'; }
    else if (!/\\.html$/.test(p)) { p += (/\\/$/.test(p) ? 'index.html' : '.html'); }
    var base = location.pathname;
    if (base.slice(-1) !== '/') { base = base.replace(/index\\.html$/, ''); }
    if (base.slice(-1) !== '/') { base += '/'; }
    location.replace(base + p + anchor);
  } catch (e) { /* ignore */ }
})();`

const CONFIG_DIR = dirname(fileURLToPath(import.meta.url))
const DOCS_ROOT = resolve(CONFIG_DIR, '..')
const SITE_HOST = 'https://sagframe.github.io'
const SITE_BASE = '/sqltoy-docs'
const OG_IMAGE = `${SITE_HOST}${SITE_BASE}/social-card.jpg`

const ZH_DESC =
  'SqlToy 是融合 JPA 式对象操作与原生动态 SQL 的 Java ORM：25 种方言、缓存翻译、四层分页优化、GraalVM 原生镜像与 Quarkus 官方扩展。'
const EN_DESC =
  'SqlToy is a Java ORM combining JPA-style object CRUD with native dynamic SQL: 25 dialects, cache translate, pagination optimization, GraalVM native, official Quarkus extension.'

// Route path without the `.html` suffix, mirroring the rewrites below
// (README.md -> index, en/README.md -> en/index). `relativePath` is reported
// *after* the rewrite, so both `README` and `index` must map to the root route.
function toRoute(relPath: string): string {
  let p = relPath.replace(/\.md$/, '')
  if (p === 'README' || p === 'index') return ''
  if (p.endsWith('/README')) p = p.slice(0, -'README'.length)
  else if (p.endsWith('/index')) p = p.slice(0, -'index'.length)
  return p
}

function walkRoutes(dir: string, prefix = ''): string[] {
  const files: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'dist') continue
    if (entry.isDirectory()) {
      files.push(...walkRoutes(join(dir, entry.name), `${prefix}${entry.name}/`))
      continue
    }
    if (!entry.name.endsWith('.md') || entry.name.startsWith('_')) continue
    files.push(`${prefix}${entry.name}`)
  }
  return files
}

// Every page that actually ships, used to emit hreflang only where a
// counterpart locale exists (en has 67 pages, zh has 65 — they are not 1:1).
const ROUTES = new Set(walkRoutes(DOCS_ROOT).map(toRoute))

function urlForRoute(route: string): string {
  if (route === '') return `${SITE_HOST}${SITE_BASE}/`
  return route.endsWith('/')
    ? `${SITE_HOST}${SITE_BASE}/${route}`
    : `${SITE_HOST}${SITE_BASE}/${route}.html`
}

const GH = 'https://github.com/sagframe/sagacity-sqltoy'
const GITEE = 'https://gitee.com/sagacity/sagacity-sqltoy'
const GITCODE = 'https://gitcode.com/sqltoy/sagacity-sqltoy'

export default defineConfig({
  base: '/sqltoy-docs/',
  lang: 'zh-CN',
  title: 'SqlToy ORM',
  description:
    'SqlToy is a Java ORM combining JPA-style object CRUD with native dynamic SQL: 25 dialects, cache translate, four-layer pagination, GraalVM native, official Quarkus extension.',
  cleanUrls: false,
  appearance: true,
  lastUpdated: false,
  srcExclude: [
    '_sidebar.md',
    '_navbar.md',
    '_coverpage.md',
    'en/_sidebar.md',
    'en/_navbar.md',
    'en/_coverpage.md',
    'node_modules/**',
  ],
  rewrites: {
    'README.md': 'index.md',
    'en/README.md': 'en/index.md',
  },
  head: [
    ['meta', { name: 'theme-color', content: '#6366f1' }],
    ['link', { rel: 'icon', type: 'image/png', href: '/sqltoy-docs/logo.png' }],
    ['meta', { property: 'og:site_name', content: 'SqlToy ORM' }],
    ['script', {}, HASH_REDIRECT],
  ],
  // Per-page canonical + Open Graph + Twitter card + hreflang. Search engines
  // need the zh/en pair to point at each other; social crawlers need a large
  // image, otherwise a shared link renders as a bare text card.
  transformHead({ pageData }) {
    const relPath = pageData.relativePath || ''
    if (!relPath || relPath.startsWith('404')) return []

    const route = toRoute(relPath)
    const isEn = route === 'en/' || route.startsWith('en/')
    const zhRoute = isEn ? route.slice('en/'.length) : route
    const enRoute = isEn ? route : `en/${route}`
    const hasZh = ROUTES.has(zhRoute)
    const hasEn = ROUTES.has(enRoute)
    if (!hasZh && !hasEn) return []

    const canonical = urlForRoute(route)
    const zhUrl = hasZh ? urlForRoute(zhRoute) : ''
    const enUrl = hasEn ? urlForRoute(enRoute) : ''

    const isHome = route === '' || route === 'en/'
    const rawTitle = String(pageData.frontmatter?.title || pageData.title || '')
    const title = isHome
      ? (isEn ? 'SqlToy ORM Documentation' : 'SqlToy ORM 中文文档')
      : rawTitle.split(' | ')[0].trim() || 'SqlToy ORM'
    const description = String(pageData.frontmatter?.description || pageData.description || '').trim() ||
      (isEn ? EN_DESC : ZH_DESC)

    const head: any[] = [
      ['link', { rel: 'canonical', href: canonical }],
      ['meta', { property: 'og:type', content: isHome ? 'website' : 'article' }],
      ['meta', { property: 'og:title', content: title }],
      ['meta', { property: 'og:description', content: description }],
      ['meta', { property: 'og:url', content: canonical }],
      ['meta', { property: 'og:image', content: OG_IMAGE }],
      ['meta', { property: 'og:image:width', content: '1280' }],
      ['meta', { property: 'og:image:height', content: '640' }],
      ['meta', { property: 'og:image:alt', content: 'SqlToy — SQL-first ORM for Java' }],
      ['meta', { property: 'og:locale', content: isEn ? 'en_US' : 'zh_CN' }],
      ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
      ['meta', { name: 'twitter:title', content: title }],
      ['meta', { name: 'twitter:description', content: description }],
      ['meta', { name: 'twitter:image', content: OG_IMAGE }],
    ]

    if (hasZh && hasEn) {
      head.push(
        ['link', { rel: 'alternate', hreflang: 'zh-CN', href: zhUrl }],
        ['link', { rel: 'alternate', hreflang: 'en', href: enUrl }],
        ['link', { rel: 'alternate', hreflang: 'x-default', href: enUrl }],
        ['meta', { property: 'og:locale:alternate', content: isEn ? 'zh_CN' : 'en_US' }],
      )
    }

    return head
  },
  // `base` is not applied to sitemap <loc> entries by VitePress; the build step
  // runs scripts/fix-sitemap.mjs to prefix them with /sqltoy-docs.
  sitemap: {
    hostname: 'https://sagframe.github.io',
  },
  markdown: {
    image: { lazyLoading: true },
  },
  themeConfig: {
    logo: '/logo.png',
    outline: { level: [2, 3] },
    socialLinks: [{ icon: 'github', link: GH }],
    editLink: {
      pattern: 'https://github.com/sagframe/sqltoy-docs/edit/main/:path',
      text: '在 GitHub 编辑此页',
    },
    footer: {
      message: 'Released under the Apache-2.0 License',
      copyright: 'Copyright © 2008-present sagacity',
    },
    search: {
      provider: 'local',
    },
  },
  locales: {
    root: {
      label: '简体中文',
      lang: 'zh-CN',
      title: 'SqlToy ORM 中文文档',
      description: ZH_DESC,
      themeConfig: {
        nav: [
          { text: '快速开始', link: '/quickstart/helloworld' },
          {
            text: '核心文档',
            items: [
              { text: '动态 SQL', link: '/query/dynamic_sql' },
              { text: '对象 CRUD', link: '/crud/sqltoy_crud' },
              { text: '分页优化', link: '/query/pagination' },
              { text: '跨库与方言', link: '/dialect/sqltoy_function' },
              { text: '6.0 升级指南', link: '/introduction/upgrade_6.0' },
            ],
          },
          { text: '案例', link: '/awesome' },
          {
            text: '源码',
            items: [
              { text: 'GitHub', link: GH },
              { text: 'Gitee', link: GITEE },
              { text: 'GitCode', link: GITCODE },
              { text: 'quickvo 生成器', link: 'https://github.com/sagframe/sagacity-quickvo' },
            ],
          },
          { text: 'English', link: '/en/' },
        ],
        sidebar: zhSidebar,
        outline: { label: '本页目录', level: [2, 3] },
        editLink: {
          pattern: 'https://github.com/sagframe/sqltoy-docs/edit/main/:path',
          text: '在 GitHub 编辑此页',
        },
        search: {
          provider: 'local',
          options: {
            translations: {
              button: { buttonText: '搜索', buttonAriaLabel: '搜索' },
              modal: {
                noResultsText: '没有找到结果',
                resetButtonTitle: '清除查询条件',
                displayDetails: '显示详细列表',
                footer: {
                  selectText: '选择',
                  navigateText: '切换',
                  closeText: '关闭',
                },
              },
            },
          },
        },
      },
    },
    en: {
      label: 'English',
      lang: 'en',
      link: '/en/',
      title: 'SqlToy ORM Documentation',
      description: EN_DESC,
      themeConfig: {
        nav: [
          { text: 'Quick start', link: '/en/quickstart/helloworld' },
          {
            text: 'Docs',
            items: [
              { text: 'Dynamic SQL', link: '/en/query/dynamic_sql' },
              { text: 'Object CRUD', link: '/en/crud/sqltoy_crud' },
              { text: 'Pagination', link: '/en/query/pagination' },
              { text: 'Dialects', link: '/en/dialect/sqltoy_function' },
              { text: 'Upgrade to 6.0', link: '/en/introduction/upgrade_6.0' },
            ],
          },
          { text: 'Showcase', link: '/en/awesome' },
          {
            text: 'Source',
            items: [
              { text: 'GitHub', link: GH },
              { text: 'Gitee', link: GITEE },
              { text: 'GitCode', link: GITCODE },
              { text: 'quickvo generator', link: 'https://github.com/sagframe/sagacity-quickvo' },
            ],
          },
          { text: '中文', link: '/' },
        ],
        sidebar: enSidebar,
        outline: { label: 'On this page', level: [2, 3] },
        editLink: {
          pattern: 'https://github.com/sagframe/sqltoy-docs/edit/main/:path',
          text: 'Edit this page on GitHub',
        },
        search: {
          provider: 'local',
          options: {
            translations: {
              button: { buttonText: 'Search', buttonAriaLabel: 'Search' },
              modal: {
                noResultsText: 'No results found',
                resetButtonTitle: 'Clear query',
                displayDetails: 'Display detailed list',
                footer: {
                  selectText: 'Select',
                  navigateText: 'Navigate',
                  closeText: 'Close',
                },
              },
            },
          },
        },
      },
    },
  },
})
