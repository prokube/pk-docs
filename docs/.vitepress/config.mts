import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import defineVersionedConfig from 'vitepress-versioning-plugin'
import {
  applyProduct,
  baseSidebar,
  productRouting,
  productSidebarCss,
  type SidebarItem
} from './sidebar'
import { latestReleasedVersion, visibleVersions } from './versions'

const base = process.env.VITEPRESS_BASE ?? '/docs/'
const __dirname = dirname(fileURLToPath(import.meta.url))

function sidebarItemsFor(items: SidebarItem[], version: string): SidebarItem[] {
  return items
    .filter((item) => !item.versions || item.versions.includes(version))
    .map(({ versions, product, ...item }) => ({
      ...item,
      link: item.link ? `/${version}${item.link}` : item.link,
      items: item.items && sidebarItemsFor(item.items, version)
    }))
    .filter((item) => !item.items || item.items.length > 0)
}

function sidebarFor(version: string): SidebarItem[] {
  return sidebarItemsFor(baseSidebar, version)
}

const versionSidebars = Object.fromEntries(
  visibleVersions.map((version) => [`/${version}/`, sidebarFor(version)])
)

export default defineVersionedConfig({
  title: 'prokube Docs',
  description: 'Documentation for prokube',
  lang: 'en-CA',
  base,
  cleanUrls: false,
  lastUpdated: true,
  head: [
    ['link', { rel: 'icon', href: `${base}_static/favicon.svg` }],
    ['meta', { name: 'theme-color', content: '#111827' }],
    ['script', {}, `(${applyProduct.toString()})(${JSON.stringify(productRouting(base))})`],
    ['style', {}, productSidebarCss()]
  ],
  markdown: {
    image: {
      lazyLoading: true
    }
  },
  themeConfig: {
    lastUpdated: {
      formatOptions: {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        forceLocale: true
      }
    },
    logo: {
      light: '/_static/prokube-logo-positive.svg',
      dark: '/_static/prokube-logo-negative.svg'
    },
    siteTitle: false,
    search: {
      provider: 'local'
    },
    versionSwitcher: false,
    nav: [
      { text: 'Welcome', link: '/' },
      { text: 'Labs', link: `/${latestReleasedVersion}/labs/` },
      { text: 'AgentOps', link: `/${latestReleasedVersion}/agentops/` },
      { text: 'MLOps', link: `/${latestReleasedVersion}/mlops/` },
      { text: 'Foundation', link: `/${latestReleasedVersion}/platform/` },
      { text: 'Admin', link: `/${latestReleasedVersion}/admin/` },
      {
        component: 'VersionSwitcher'
      }
    ],
    sidebar: {
      ...versionSidebars,
      '/': sidebarFor(latestReleasedVersion)
    },
    footer: {
      message: 'Built with open-source tools. Deployed as a static site.',
      copyright: 'Copyright © 2024-2026 prokube.ai GmbH'
    }
  },
  versioning: {
    latestVersion: null
  }
}, __dirname)
