import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

// Builds the Chrome extension (Manifest V3) into dist-extension.
// Everything is bundled locally; the manifest CSP forbids remote scripts.
export default defineConfig({
  base: './',
  plugins: [react()],
  publicDir: 'extension',
  build: {
    outDir: 'dist-extension',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        sidepanel: fileURLToPath(new URL('./sidepanel.html', import.meta.url)),
        background: fileURLToPath(
          new URL('./src/background.ts', import.meta.url),
        ),
        content: fileURLToPath(new URL('./src/content.ts', import.meta.url)),
      },
      output: {
        entryFileNames: (chunk) => {
          if (chunk.name === 'background') return 'background.js'
          if (chunk.name === 'content') return 'content.js'
          return 'assets/[name]-[hash].js'
        },
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
})
