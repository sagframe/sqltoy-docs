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
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:site_name', content: 'SqlToy ORM' }],
    ['meta', { property: 'og:image', content: 'https://sagframe.github.io/sqltoy-docs/logo.png' }],
    ['script', {}, HASH_REDIRECT],
  ],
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
      description:
        'SqlToy 是融合 JPA 式对象操作与原生动态 SQL 的 Java ORM：25 种方言、缓存翻译、四层分页优化、GraalVM 原生镜像与 Quarkus 官方扩展。',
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
      description:
        'SqlToy is a Java ORM combining JPA-style object CRUD with native dynamic SQL: 25 dialects, cache translate, pagination optimization, GraalVM native, official Quarkus extension.',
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
