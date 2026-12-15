import { defineConfig } from 'vite'
import uniPackage from '@dcloudio/vite-plugin-uni'

// The current DCloud CLI package is CommonJS and exposes its Vite plugin
// through a nested default when imported from this ESM config.
const uni = uniPackage.default || uniPackage

export default defineConfig({ plugins: [uni()] })
