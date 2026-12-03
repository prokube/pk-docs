import { h, onMounted } from 'vue'
import DefaultTheme from 'vitepress/theme'
import ControlledFlowsDiagram from './components/ControlledFlowsDiagram.vue'
import ProductSwitcher from './components/ProductSwitcher.vue'
import VersionSwitcher from './components/VersionSwitcher.vue'
import './style.css'

export default {
  extends: DefaultTheme,
  Layout: () => h(DefaultTheme.Layout, null, {
    'sidebar-nav-before': () => h(ProductSwitcher)
  }),
  setup() {
    onMounted(() => document.documentElement.classList.add('pk-hydrated'))
  },
  enhanceApp({ app }) {
    app.component('ControlledFlowsDiagram', ControlledFlowsDiagram)
    app.component('VersionSwitcher', VersionSwitcher)
  }
}
