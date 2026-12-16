import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  resolve: {
    alias: {
      '#chat-service': fileURLToPath(new URL(mode === 'desktop' ? './desktop/chat.ts' : './src/webChat.ts', import.meta.url)),
    },
  },
  server: { proxy: { '/api': 'http://127.0.0.1:3000' } },
}))
