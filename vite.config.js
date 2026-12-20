import { readFileSync, writeFileSync } from 'node:fs'
import { Buffer } from 'node:buffer'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { imagetools } from 'vite-imagetools'
import { localeMeta } from './src/i18n/localeMeta.js'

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
const ROOT_PAGE = {
  ...localeMeta.en,
  canonical: 'https://eslam-gamil-portfolio.vercel.app/',
}

// index.html carries explicit %LOCALE_*% tokens; filling them is a plain
// string substitution from localeMeta — no regex surgery on markup, and a
// missing token fails the build instead of silently shipping English meta.
function fillLocaleTokens(html, page, robotsMeta = '') {
  const values = {
    '%LOCALE_HTML_ATTRS%': page.htmlAttrs,
    '%LOCALE_TITLE%': page.title,
    '%LOCALE_DESCRIPTION%': page.description,
    '%LOCALE_CANONICAL%': page.canonical,
    '%LOCALE_OG_LOCALE%': page.ogLocale,
    '%LOCALE_OG_ALTERNATE%': page.ogLocaleAlternate,
    '%ROBOTS_META%': robotsMeta,
  }
  for (const [token, value] of Object.entries(values)) {
    if (!html.includes(token)) throw new Error(`locale page: token missing: ${token}`)
    html = html.split(token).join(value)
  }
  return html
}

function localePages() {
  let template = ''
  return {
    name: 'locale-pages',
    transformIndexHtml(html) {
      template = html
      return fillLocaleTokens(html, ROOT_PAGE)
    },
    // Vite emits index.html after generateBundle, so clone the template
    // once the bundle is on disk. The built index.html already carries the
    // asset tags; re-apply them to the token template.
    writeBundle(options) {
      const dir = options.dir ?? 'dist'
      const built = readFileSync(`${dir}/index.html`, 'utf8')
      const assetTags = built.match(/<script type="module"[^>]*><\/script>|<link rel="stylesheet"[^>]*>/g) ?? []
      let pageTemplate = template
      for (const tag of assetTags) {
        if (!pageTemplate.includes(tag)) {
          pageTemplate = pageTemplate.replace('</head>', `    ${tag}\n  </head>`)
        }
      }
      pageTemplate = pageTemplate.replace(/<script type="module" src="\/src\/main\.jsx"><\/script>/, '')
      for (const page of Object.values(localeMeta)) {
        writeFileSync(`${dir}/${page.fileName}`, fillLocaleTokens(pageTemplate, page))
      }
      // Real 404: Vercel serves dist/404.html with HTTP 404 for unmatched
      // paths; the SPA shell inside renders the localized NotFound page.
      const notFound = fillLocaleTokens(
        pageTemplate,
        { ...ROOT_PAGE, title: '404 — Page not found | Eslam Gamil' },
        '<meta name="robots" content="noindex, nofollow" />',
      )
      writeFileSync(`${dir}/404.html`, notFound)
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
  build: {
    rolldownOptions: {
      output: {
        // Stable vendor chunks: app edits no longer bust the React/motion/
        // icon caches, and the entry chunk stays small enough to parse fast.
        codeSplitting: {
          groups: [
            { name: 'vendor-react', test: /node_modules\/(react|react-dom|scheduler|react-router|react-router-dom)\// },
            { name: 'vendor-motion', test: /node_modules\/(framer-motion|motion-dom|motion-utils)\// },
            { name: 'vendor-icons', test: /node_modules\/lucide-react\// },
          ],
        },
      },
    },
  },
})
