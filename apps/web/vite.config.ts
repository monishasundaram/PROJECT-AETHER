import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Heavy libraries get their own files: the browser loads them in parallel and caches them across app updates.
const GROUPS: ReadonlyArray<readonly [string, RegExp]> = [
  ['three', /\/node_modules\/(three|three-stdlib)\//],
  ['r3f', /\/node_modules\/@react-three\//],
  ['mediapipe', /\/node_modules\/@mediapipe\//],
  ['react', /\/node_modules\/(react|react-dom|scheduler|zustand|use-sync-external-store)\//],
]

export default defineConfig({
  plugins: [react()],
  resolve: { dedupe: ['react', 'react-dom'] },
  server: { port: 5173 },
  build: {
    chunkSizeWarningLimit: 900, // three.js alone is about 700 kB; that is expected
    rollupOptions: {
      output: {
        manualChunks(id) {
          const path = id.replace(/\\/g, '/')
          return GROUPS.find(([, pattern]) => pattern.test(path))?.[0]
        },
      },
    },
  },
})