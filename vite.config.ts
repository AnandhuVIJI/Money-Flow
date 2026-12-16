import fs from 'node:fs'
import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vitest/config'

function normalizeBase(raw?: string): string {
  if (!raw || raw === '/') return '/'
  const trimmed = raw.replace(/^\/+|\/+$/g, '')
  return trimmed ? `/${trimmed}/` : '/'
}

const deployBase = normalizeBase(process.env.VITE_BASE_PATH)

function githubPagesPwaPlugin(base: string): Plugin {
  let outDir = 'dist'
  return {
    name: 'moneyflow-gh-pages-pwa',
    configResolved(config) {
      outDir = config.build.outDir
    },
    closeBundle() {
      const distDir = path.resolve(import.meta.dirname, outDir)
      if (!fs.existsSync(distDir)) return

      // Disable Jekyll processing and enable SPA fallback on GitHub Pages
      fs.writeFileSync(path.join(distDir, '.nojekyll'), '')

      const indexHtmlPath = path.join(distDir, 'index.html')
      if (fs.existsSync(indexHtmlPath)) {
        if (base !== '/') {
          let html = fs.readFileSync(indexHtmlPath, 'utf8')
          html = html
            .replaceAll('href="/favicon.svg"', `href="${base}favicon.svg"`)
            .replaceAll('href="/icons/apple-touch-icon.png"', `href="${base}icons/apple-touch-icon.png"`)
            .replaceAll('href="/manifest.webmanifest"', `href="${base}manifest.webmanifest"`)
          fs.writeFileSync(indexHtmlPath, html)
        }
        fs.copyFileSync(indexHtmlPath, path.join(distDir, '404.html'))
      }

      if (base === '/') return

      const prefixPath = (p: string) => (p.startsWith('/') ? `${base}${p.slice(1)}` : p)

      const manifestPath = path.join(distDir, 'manifest.webmanifest')
      if (fs.existsSync(manifestPath)) {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
          id?: string
          start_url?: string
          scope?: string
          icons?: Array<{ src: string }>
          shortcuts?: Array<{ url: string; icons?: Array<{ src: string }> }>
        }
        manifest.id = base
        manifest.start_url = base
        manifest.scope = base
        manifest.icons = manifest.icons?.map((icon) => ({
          ...icon,
          src: prefixPath(icon.src),
        }))
        manifest.shortcuts = manifest.shortcuts?.map((sc) => ({
          ...sc,
          url: prefixPath(sc.url),
          icons: sc.icons?.map((ic) => ({ ...ic, src: prefixPath(ic.src) })),
        }))
        fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2))
      }

      const swPath = path.join(distDir, 'sw.js')
      if (fs.existsSync(swPath)) {
        let sw = fs.readFileSync(swPath, 'utf8')
        sw = sw
          .replaceAll("'/index.html'", `'${base}index.html'`)
          .replaceAll("'/manifest.webmanifest'", `'${base}manifest.webmanifest'`)
          .replaceAll("'/favicon.svg'", `'${base}favicon.svg'`)
          .replaceAll("'/icons/", `'${base}icons/`)
          .replace("  '/',", `  '${base}',`)
          .replace("caches.match('/')", `caches.match('${base}')`)
        fs.writeFileSync(swPath, sw)
      }
    },
  }
}

export default defineConfig({
  base: deployBase,
  plugins: [react(), tailwindcss(), githubPagesPwaPlugin(deployBase)],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
  },
})
