import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import defineVersionedConfig from 'vitepress-versioning-plugin'
import { developmentVersion, latestReleasedVersion, visibleVersions } from './versions'

const base = process.env.VITEPRESS_BASE ?? '/docs/'
const siteUrl = (process.env.DOCS_SITE_URL ?? 'https://prokube.ai').replace(/\/$/, '')
const docsUrl = `${siteUrl}${base}`
const __dirname = dirname(fileURLToPath(import.meta.url))
const versionsDir = join(__dirname, '..', 'versions')

// Search engines should index one copy of each page: the latest released
// version. Other versions point their canonical URL there when the page
// exists in it; development-only pages are kept out of the index.
// filePath is relative to docs/, e.g. versions/1.9/mlops/mlflow.md.
function latestEquivalent(filePath: string): string | undefined {
  const match = filePath.match(/^versions\/([^/]+)\/(.+)\.md$/)
  if (!match) return undefined
  const [, , pagePath] = match
  if (!existsSync(join(versionsDir, latestReleasedVersion, `${pagePath}.md`))) return undefined
  return `${latestReleasedVersion}/${pagePath}`
}

function pageUrl(pagePath: string): string {
  return `${docsUrl}${pagePath.replace(/(^|\/)index$/, '$1').replace(/^(.+[^/])$/, '$1.html')}`
}

type SidebarItem = {
  text: string
  link?: string
  collapsed?: boolean
  items?: SidebarItem[]
  // Restrict this item to specific versions, for pages that only exist in
  // some version trees (e.g. new unreleased pages under `development`).
  // Omit for items that exist in every visible version.
  versions?: string[]
}

const baseSidebar: SidebarItem[] = [
  {
    text: 'Labs',
    collapsed: false,
    items: [
      { text: 'Overview', link: '/labs/' },
      { text: 'JupyterLab', link: '/labs/jupyterlab.html' },
      { text: 'VS Code', link: '/labs/vscode.html' },
      { text: 'RStudio', link: '/labs/rstudio.html' },
      { text: 'OpenCode', link: '/labs/opencode.html', versions: ['1.10', '1.9'] },
      { text: 'Custom Notebooks', link: '/labs/custom_notebooks.html' }
    ]
  },
  {
    text: 'AgentOps',
    collapsed: false,
    items: [
      { text: 'Overview', link: '/agentops/' },
      { text: 'Agent Gateway', link: '/agentops/agent_gateway.html' },
      { text: 'MCP Servers', link: '/agentops/mcp_servers.html' },
      { text: 'Memory Stores', link: '/agentops/memory_stores.html' },
      { text: 'Agents', link: '/agentops/agents.html' },
      { text: 'Sandboxes', link: '/agentops/sandboxes.html', versions: ['development', '1.10'] },
      { text: 'Network and Credentials', link: '/agentops/network_and_credentials.html', versions: ['development'] },
      { text: 'Agent Tracing', link: '/agentops/agent_tracing.html', versions: ['development'] },
      { text: 'LLM Serving', link: '/agentops/llm_serving.html' },
      { text: 'Glossary', link: '/agentops/glossary.html', versions: ['development'] }
    ]
  },
  {
    text: 'MLOps',
    collapsed: false,
    items: [
      { text: 'Overview', link: '/mlops/' },
      { text: 'Pipelines', link: '/mlops/pipelines.html' },
      { text: 'Hparam Search', link: '/mlops/hyperparameter_tuning.html' },
      { text: 'Model Serving', link: '/mlops/model_serving.html' },
      { text: 'Serving Autoscaling', link: '/mlops/model_serving_autoscaling.html' },
      { text: 'Serverless', link: '/mlops/knative.html' },
      { text: 'MLflow', link: '/mlops/mlflow.html' }
    ]
  },
  {
    text: 'Foundation',
    collapsed: false,
    items: [
      { text: 'Overview', link: '/platform/' },
      { text: 'Workspaces', link: '/platform/workspaces.html' },
      { text: 'Kubernetes Resources', link: '/platform/kubernetes.html' },
      { text: 'File Storage', link: '/platform/file_storage.html' },
      { text: 'Platform Databases', link: '/platform/databases.html' },
      { text: 'Component Versions', link: '/platform/component_versions.html' },
      { text: 'Observability', link: '/platform/observability.html' },
      { text: 'System Status', link: '/platform/system_status.html' },
      { text: 'Agent Gateway', link: '/platform/agent_gateway.html' },
      { text: 'API Keys', link: '/platform/api_keys.html' },
      { text: 'Gateway Usage', link: '/platform/gateway_usage.html', versions: ['development', '1.10'] }
    ]
  },
  {
    text: 'Admin',
    collapsed: false,
    items: [
      { text: 'Overview', link: '/admin/' },
      { text: 'Installation Planning', link: '/admin/installation.html' },
      { text: 'User Management', link: '/admin/user_management.html' },
      { text: 'Platform Settings', link: '/admin/platform_settings.html', versions: ['development', '1.10'] },
      { text: 'Identity Providers', link: '/admin/identity_providers.html' },
      { text: 'Network Policies', link: '/admin/network_policies.html' },
      { text: 'Application Networking', link: '/admin/application_networking.html' },
      { text: 'Application Authentication', link: '/admin/application_authentication.html' },
      { text: 'External Models', link: '/admin/external_models.html' },
      { text: 'LLM Usage and Cost', link: '/admin/llm_usage.html', versions: ['development', '1.10'] },
      { text: 'Sandboxes', link: '/admin/sandboxes.html', versions: ['development', '1.10'] },
      { text: 'Agents', link: '/admin/agents.html', versions: ['development'] },
      { text: 'Storage', link: '/admin/storage.html' },
      { text: 'Object Storage', link: '/admin/object_storage.html', versions: ['development'] },
      { text: 'GPU Administration', link: '/admin/gpu.html' },
      { text: 'Backup and Restore', link: '/admin/backup_restore.html' },
      { text: 'Upgrading', link: '/admin/upgrading.html' },
      { text: 'Operations Runbooks', link: '/admin/operations_runbooks.html' }
    ]
  }
]

function sidebarFor(version: string): SidebarItem[] {
  return baseSidebar.map((section) => ({
    ...section,
    items: section.items
      ?.filter((item) => !item.versions || item.versions.includes(version))
      .map((item) => ({
        ...item,
        link: item.link ? `/${version}${item.link}` : item.link
      }))
  }))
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
    ['meta', { name: 'theme-color', content: '#111827' }]
  ],
  sitemap: {
    hostname: docsUrl,
    // Only the latest released version; older versions, development, and
    // the redirect-only pages (/, /latest/) would be duplicates.
    transformItems: (items) =>
      items.filter((item) => item.url.startsWith(`${latestReleasedVersion}/`))
  },
  transformPageData(pageData) {
    const latest = latestEquivalent(pageData.filePath)
    if (!latest) {
      if (pageData.filePath.startsWith(`versions/${developmentVersion}/`)) {
        pageData.frontmatter.head ??= []
        pageData.frontmatter.head.push(['meta', { name: 'robots', content: 'noindex' }])
      }
      return
    }
    pageData.frontmatter.head ??= []
    pageData.frontmatter.head.push(['link', { rel: 'canonical', href: pageUrl(latest) }])
  },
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
