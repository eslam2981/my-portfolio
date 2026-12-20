import { readFileSync, writeFileSync } from 'node:fs'
import { Buffer } from 'node:buffer'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { imagetools } from 'vite-imagetools'

/**
 * Social preview image (1200×630). It is kept in the repo as base64 text (brand/og-image.jpg.b64)
 * and written to /og.jpg at build time, so the commit stays text-only.
 */
function base64Asset(name, source, route, contentType, fileName) {
  const file = new URL(source, import.meta.url)
  const bytes = () => Buffer.from(readFileSync(file, 'utf8').replace(/\s+/g, ''), 'base64')
  return {
    name,
    configureServer(server) {
      server.middlewares.use(route, (_req, res) => {
        res.setHeader('Content-Type', contentType)
        res.end(bytes())
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName, source: bytes() })
    },
  }
}

const ogImage = () => base64Asset('og-image', './brand/og-image.jpg.b64', '/og.jpg', 'image/jpeg', 'og.jpg')
const appleTouchIcon = () => base64Asset(
  'apple-touch-icon',
  './brand/apple-touch-icon.png.b64',
  '/apple-touch-icon.png',
  'image/png',
  'apple-touch-icon.png',
)

/**
 * Static per-language entry pages for search indexing. The SPA is one
 * bundle, but /ar and /en must ship real HTML in their own language —
 * lang/dir, title, description, self-canonical and hreflang in the
 * markup itself, not applied by JavaScript after load (otherwise Google
 * sees /ar as an English duplicate of the root). Each page is the built
 * index.html with only the head localized; the app, robot and in-page
 * language toggle are untouched. Vercel rewrites /ar -> /ar.html and
 * /en -> /en.html (see vercel.json).
 */
const SITE = 'https://eslam-gamil-portfolio.vercel.app'
const LOCALE_PAGES = {
  en: {
    fileName: 'en.html',
    htmlAttrs: 'lang="en" dir="ltr"',
    canonical: `${SITE}/en`,
    ogLocale: 'en_US',
    ogLocaleAlternate: 'ar_EG',
  },
  ar: {
    fileName: 'ar.html',
    htmlAttrs: 'lang="ar" dir="rtl"',
    canonical: `${SITE}/ar`,
    title: 'إسلام جميل | مطوّر واجهات أمامية',
    description:
      'إسلام جميل مطوّر واجهات أمامية من الإسكندرية. يبني تطبيقات ويب بـ React وTypeScript وTailwind CSS، وله خمسة مشاريع منشورة وكود معظمها على GitHub.',
    ogDescription: 'واجهات مبنية بعناية. وكود يبقى نظيفًا.',
    ogLocale: 'ar_EG',
    ogLocaleAlternate: 'en_US',
  },
}

function localizeHtml(html, page) {
  const swap = (pattern, replacement) => {
    if (!pattern.test(html)) throw new Error(`locale page: pattern not found: ${pattern}`)
    html = html.replace(pattern, replacement)
  }
  swap(/<html lang="en"([^>]*)>/, `<html ${page.htmlAttrs}$1>`)
  swap(
    /<link rel="canonical" href="[^"]*" \/>/,
    `<link rel="canonical" href="${page.canonical}" />`,
  )
  swap(
    /<meta property="og:url" content="[^"]*" \/>/,
    `<meta property="og:url" content="${page.canonical}" />`,
  )
  swap(
    /<meta property="og:locale" content="[^"]*" \/>/,
    `<meta property="og:locale" content="${page.ogLocale}" />`,
  )
  swap(
    /<meta property="og:locale:alternate" content="[^"]*" \/>/,
    `<meta property="og:locale:alternate" content="${page.ogLocaleAlternate}" />`,
  )
  if (page.title) {
    swap(/<title>[^<]*<\/title>/, `<title>${page.title}</title>`)
    swap(
      /<meta name="description" content="[^"]*" \/>/,
      `<meta name="description" content="${page.description}" />`,
    )
    swap(
      /<meta property="og:title" content="[^"]*" \/>/,
      `<meta property="og:title" content="${page.title}" />`,
    )
    swap(
      /<meta property="og:description" content="[^"]*" \/>/,
      `<meta property="og:description" content="${page.ogDescription}" />`,
    )
    swap(
      /<meta name="twitter:title" content="[^"]*" \/>/,
      `<meta name="twitter:title" content="${page.title}" />`,
    )
    swap(
      /<meta name="twitter:description" content="[^"]*" \/>/,
      `<meta name="twitter:description" content="${page.ogDescription}" />`,
    )
  }
  return html
}

function localePages() {
  return {
    name: 'locale-pages',
    // Vite emits index.html after generateBundle, so clone it once the
    // bundle is on disk.
    writeBundle(options) {
      const dir = options.dir ?? 'dist'
      const html = readFileSync(`${dir}/index.html`, 'utf8')
      for (const page of Object.values(LOCALE_PAGES)) {
        writeFileSync(`${dir}/${page.fileName}`, localizeHtml(html, page))
      }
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
    appleTouchIcon(),
    localePages(),
  ],
})
