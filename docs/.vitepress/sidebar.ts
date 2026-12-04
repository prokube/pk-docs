import { visibleVersions } from './versions'

export type Product = 'mlops' | 'agentops'

export const products: { id: Product; label: string; landing: string }[] = [
  { id: 'mlops', label: 'MLOps', landing: 'mlops/' },
  { id: 'agentops', label: 'AgentOps', landing: 'agentops/' }
]

export const defaultProduct: Product = 'mlops'
export const productStorageKey = 'pk-docs-product'

export type SidebarItem = {
  text: string
  link?: string
  collapsed?: boolean
  items?: SidebarItem[]
  // Restrict this item to specific versions, for pages that only exist in
  // some version trees (e.g. new unreleased pages under `development`).
  // Omit for items that exist in every visible version.
  versions?: string[]
  // Product assignment, following pkui. On a top-level section, the section
  // shows only while that product is selected in the switcher. Inside a shared
  // section, the entry stays visible and is tagged with the product name.
  product?: Product
}

// Each product is one top-level section. With the switcher active, its heading
// is hidden and the section renders as a panel attached to the switcher.
export const baseSidebar: SidebarItem[] = [
  {
    text: 'MLOps',
    product: 'mlops',
    items: [
      { text: 'Overview', link: '/mlops/' },
      { text: 'Hparam Search', link: '/mlops/hyperparameter_tuning.html' },
      { text: 'MLflow', link: '/mlops/mlflow.html' },
      { text: 'Pipelines', link: '/mlops/pipelines.html' },
      { text: 'Model Serving', link: '/mlops/model_serving.html' },
      { text: 'Serving Autoscaling', link: '/mlops/model_serving_autoscaling.html' },
      { text: 'Serverless', link: '/mlops/knative.html' },
      {
        text: 'Labs',
        items: [
          { text: 'Overview', link: '/labs/' },
          { text: 'JupyterLab', link: '/labs/jupyterlab.html' },
          { text: 'VS Code', link: '/labs/vscode.html' },
          { text: 'RStudio', link: '/labs/rstudio.html' },
          { text: 'OpenCode', link: '/labs/opencode.html' },
          { text: 'Custom Notebooks', link: '/labs/custom_notebooks.html' }
        ]
      }
    ]
  },
  {
    text: 'AgentOps',
    product: 'agentops',
    items: [
      { text: 'Overview', link: '/agentops/' },
      { text: 'Agents', link: '/agentops/agents.html' },
      { text: 'MCP Servers', link: '/agentops/mcp_servers.html' },
      { text: 'Memory Stores', link: '/agentops/memory_stores.html' },
      { text: 'Sandboxes', link: '/agentops/sandboxes.html', versions: ['development', '1.10'] },
      { text: 'LLM Serving', link: '/agentops/llm_serving.html' },
      { text: 'Agent Gateway', link: '/agentops/agent_gateway.html' }
    ]
  },
  {
    text: 'Foundation',
    collapsed: false,
    items: [
      { text: 'Overview', link: '/platform/' },
      {
        text: 'Access',
        items: [
          { text: 'Workspaces', link: '/platform/workspaces.html' },
          { text: 'API Keys', link: '/platform/api_keys.html' },
          { text: 'Agent Gateway', link: '/platform/agent_gateway.html' }
        ]
      },
      {
        text: 'Resources',
        items: [
          { text: 'Kubernetes Resources', link: '/platform/kubernetes.html' },
          { text: 'File Storage', link: '/platform/file_storage.html' },
          { text: 'Platform Databases', link: '/platform/databases.html' }
        ]
      },
      {
        text: 'Monitoring',
        items: [
          { text: 'Observability', link: '/platform/observability.html' },
          {
            text: 'Gateway Usage',
            link: '/platform/gateway_usage.html',
            versions: ['development', '1.10'],
            product: 'agentops'
          },
          { text: 'System Status', link: '/platform/system_status.html' },
          { text: 'Component Versions', link: '/platform/component_versions.html' }
        ]
      }
    ]
  },
  {
    text: 'Admin',
    collapsed: true,
    items: [
      { text: 'Overview', link: '/admin/' },
      {
        text: 'Install and Operate',
        items: [
          { text: 'Installation Planning', link: '/admin/installation.html' },
          { text: 'Upgrading', link: '/admin/upgrading.html' },
          { text: 'Backup and Restore', link: '/admin/backup_restore.html' },
          { text: 'Operations Runbooks', link: '/admin/operations_runbooks.html' }
        ]
      },
      {
        text: 'Users and Access',
        items: [
          { text: 'User Management', link: '/admin/user_management.html' },
          { text: 'Network Policies', link: '/admin/network_policies.html' },
          { text: 'Identity Providers', link: '/admin/identity_providers.html' }
        ]
      },
      {
        text: 'Configuration',
        items: [
          { text: 'Platform Settings', link: '/admin/platform_settings.html', versions: ['development', '1.10'] },
          { text: 'Application Networking', link: '/admin/application_networking.html' },
          { text: 'Application Authentication', link: '/admin/application_authentication.html' }
        ]
      },
      {
        text: 'Infrastructure',
        items: [
          { text: 'Storage', link: '/admin/storage.html' },
          { text: 'Object Storage', link: '/admin/object_storage.html', versions: ['development'] },
          { text: 'GPU Administration', link: '/admin/gpu.html' }
        ]
      },
      {
        text: 'Models and Sandboxes',
        product: 'agentops',
        items: [
          { text: 'External Models', link: '/admin/external_models.html' },
          { text: 'LLM Usage and Cost', link: '/admin/llm_usage.html', versions: ['development', '1.10'] },
          { text: 'Sandboxes', link: '/admin/sandboxes.html', versions: ['development', '1.10'] }
        ]
      }
    ]
  }
]

function links(item: SidebarItem): string[] {
  return [...(item.link ? [item.link] : []), ...(item.items ?? []).flatMap(links)]
}

const productSections = baseSidebar.filter((item) => item.product)

/** Version-relative page paths, such as `agentops/` or `labs/vscode.html`, in a product section. */
export const productPages: Record<string, Product> = Object.fromEntries(
  productSections.flatMap((section) => links(section).map((link) => [link.slice(1), section.product!]))
)

function sectionSelector(section: SidebarItem): string {
  return `:is(${links(section).map((link) => `.group:has(> .VPSidebarItem.level-0 a[href$="${link}"])`).join(',')})`
}

/** Selectors for the entries in shared sections that carry a product tag, by product. */
function taggedEntrySelectors(items: SidebarItem[], depth: number): Record<Product, string[]> {
  const tagged: Record<Product, string[]> = { mlops: [], agentops: [] }
  for (const item of items) {
    if (item.product) {
      // Matching only this depth tags the entry itself, not the sections that contain it.
      const anchors = links(item).map((link) => `a[href$="${link}"]`).join(',')
      tagged[item.product].push(`.VPSidebarItem.level-${depth}:has(${anchors})>.item .text`)
    } else if (item.items) {
      const nested = taggedEntrySelectors(item.items, depth + 1)
      for (const { id } of products) tagged[id].push(...nested[id])
    }
  }
  return tagged
}

/**
 * CSS keyed on `html[data-pk-product]`, so the server-rendered sidebar never
 * flashes the wrong product. It shows only the selected product's section,
 * styled as the panel below the switcher, and hides prev/next links into the
 * other product's section. Product entries in shared sections stay visible
 * and get a product tag. Colors come from the theme stylesheet.
 */
export function productSidebarCss(): string {
  const rules: string[] = []

  for (const { id } of products) {
    const others = productSections.filter((section) => section.product !== id)
    const pager = Object.entries(productPages)
      .filter(([, product]) => product !== id)
      .map(([path]) => `.pager:has(> .pager-link[href$="/${path}"])`)
    rules.push(
      `html[data-pk-product="${id}"] :is(${others.map(sectionSelector).join(',')}){display:none}`,
      `html[data-pk-product="${id}"] :is(${pager.join(',')}){visibility:hidden}`
    )
  }

  const panel = `html[data-pk-product] :is(${productSections.map(sectionSelector).join(',')})`
  rules.push(
    `${panel}{background:var(--pk-product-panel-bg);border-bottom:none;border-radius:0 0 12px 12px;margin:0 -12px 12px;padding:0 12px 8px;width:auto}`,
    `${panel}>.VPSidebarItem.level-0{padding-bottom:0}`,
    `${panel}>.VPSidebarItem.level-0>.item{display:none}`,
    `${panel} .VPSidebarItem.is-link.is-active>.item{background:var(--pk-product-panel-active-bg);box-shadow:var(--pk-product-panel-active-shadow)}`
  )

  const tagged = taggedEntrySelectors(baseSidebar.filter((item) => !item.product), 0)
  for (const { id, label } of products) {
    if (tagged[id].length) rules.push(`:is(${tagged[id].join(',')})::after{content:"${label}"}`)
  }

  return rules.join('\n')
}

export type ProductRouting = {
  base: string
  versions: string[]
  pages: Record<string, Product>
  storageKey: string
  fallback: Product
}

export function productRouting(base: string): ProductRouting {
  return {
    base,
    versions: [...visibleVersions],
    pages: productPages,
    storageKey: productStorageKey,
    fallback: defaultProduct
  }
}

/**
 * Set `html[data-pk-product]` from the page, an explicit selection, or the
 * stored preference, and return the page's own product.
 * Self-contained because it is also serialized into an inline head script.
 */
export function applyProduct(routing: ProductRouting, selected?: Product): Product | null {
  let path = location.pathname
  if (path.startsWith(routing.base)) path = path.slice(routing.base.length)
  const segments = path.split('/')
  if (routing.versions.includes(segments[0])) path = segments.slice(1).join('/')
  const pageProduct = routing.pages[path.replace(/index\.html$/, '')] ?? null

  let product = selected ?? pageProduct
  try {
    if (product) localStorage.setItem(routing.storageKey, product)
    else product = localStorage.getItem(routing.storageKey) as Product | null
  } catch {}
  if (product !== 'mlops' && product !== 'agentops') product = routing.fallback

  document.documentElement.dataset.pkProduct = product
  return pageProduct
}
