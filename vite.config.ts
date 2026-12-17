import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const host = process.env.TAURI_DEV_HOST

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  resolve: {
    alias: {
      '#chat-service': fileURLToPath(new URL(mode === 'desktop' ? './desktop/chat.ts' : './src/webChat.ts', import.meta.url)),
    },
  },
  clearScreen: false,
  server: {
    host: host || false,
    port: 5173,
    strictPort: true,
    proxy: { '/api': 'http://127.0.0.1:3000' },
    hmr: host ? { protocol: 'ws', host, port: 5183 } : undefined,
    watch: { ignored: ['**/src-tauri/**'] },
  },
}))
