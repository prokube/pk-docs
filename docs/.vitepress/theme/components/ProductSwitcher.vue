<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useData, useRoute, useRouter, withBase } from 'vitepress'
import { applyProduct, productRouting, products, type Product } from '../../sidebar'
import { latestReleasedVersion, visibleVersions } from '../../versions'

const { site } = useData()
const route = useRoute()
const router = useRouter()
const active = ref<Product | null>(null)
const buttons = ref<Partial<Record<Product, HTMLButtonElement>>>({})

function sync(selected?: Product) {
  const pageProduct = applyProduct(productRouting(site.value.base), selected)
  active.value = document.documentElement.dataset.pkProduct as Product
  return pageProduct
}

onMounted(() => sync())
watch(() => route.path, () => sync())

function currentVersion() {
  const path = route.path.slice(site.value.base.length)
  const segment = path.split('/')[0]
  return (visibleVersions as readonly string[]).includes(segment) ? segment : latestReleasedVersion
}

function select(product: Product) {
  const pageProduct = sync(product)
  if (pageProduct && pageProduct !== product) {
    const landing = products.find((item) => item.id === product)!.landing
    router.go(withBase(`/${currentVersion()}/${landing}`))
  }
}

function onKeydown(event: KeyboardEvent) {
  const target: Product | null =
    event.key === 'ArrowLeft' ? 'mlops' : event.key === 'ArrowRight' ? 'agentops' : null
  if (!target) return
  event.preventDefault()
  select(target)
  buttons.value[target]?.focus()
}
</script>

<template>
  <div class="pk-product-switcher-bar">
    <div class="pk-product-panel-head">
      <div class="pk-product-switcher" role="group" aria-label="Product" @keydown="onKeydown">
        <span class="pk-product-switcher-indicator" aria-hidden="true" />
        <button
          v-for="product in products"
          :key="product.id"
          :ref="(el) => { if (el) buttons[product.id] = el as HTMLButtonElement }"
          type="button"
          :class="['pk-product-switcher-button', `is-${product.id}`]"
          :aria-pressed="active === null ? undefined : active === product.id"
          @click="select(product.id)"
        >
          <svg
            v-if="product.id === 'mlops'"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path d="m10.586 5.414-5.172 5.172" />
            <path d="m18.586 13.414-5.172 5.172" />
            <path d="M6 12h12" />
            <circle cx="12" cy="20" r="2" />
            <circle cx="12" cy="4" r="2" />
            <circle cx="20" cy="12" r="2" />
            <circle cx="4" cy="12" r="2" />
          </svg>
          <svg v-else viewBox="0 0 24 24" aria-hidden="true">
            <path d="M12 8V4H8" />
            <rect width="16" height="12" x="4" y="8" rx="2" />
            <path d="M2 14h2" />
            <path d="M20 14h2" />
            <path d="M15 13v2" />
            <path d="M9 13v2" />
          </svg>
          <span>{{ product.label }}</span>
        </button>
      </div>
    </div>
  </div>
</template>
