import { readFileSync } from 'node:fs'
import { Buffer } from 'node:buffer'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { imagetools } from 'vite-imagetools'

/**
 * Social preview image (1200×630). It is kept in the repo as base64 text (brand/og-image.jpg.b64)
 * and written to /og.jpg at build time, so the commit stays text-only.
 */
function ogImage() {
  const file = new URL('./brand/og-image.jpg.b64', import.meta.url)
  const bytes = () => Buffer.from(readFileSync(file, 'utf8').replace(/\s+/g, ''), 'base64')
  return {
    name: 'og-image',
    configureServer(server) {
      server.middlewares.use('/og.jpg', (_req, res) => {
        res.setHeader('Content-Type', 'image/jpeg')
        res.end(bytes())
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'og.jpg', source: bytes() })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    tailwindcss(),
    react(),
    imagetools(),
    ogImage(),
  ],
})
