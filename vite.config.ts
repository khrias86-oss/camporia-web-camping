import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(JSON.parse(readFileSync('package.json', 'utf8')).version) },
  plugins: [react()],
  build: {
    // iPads that stopped at iPadOS 15 can still run WebGL 2; the default target would leave them with a blank page
    target: ['es2020', 'safari15', 'chrome94', 'firefox93'],
    cssTarget: ['safari15', 'chrome94'],
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) {
            return 'three-vendor'
          }
          if (id.includes('node_modules/react') || id.includes('node_modules/zustand')) {
            return 'react-vendor'
          }
        },
      },
    },
  },
})
