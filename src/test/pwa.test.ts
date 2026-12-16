/// <reference types="node" />
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { detectPwaPlatform } from '@/lib/pwa'

describe('MoneyFlow PWA & iOS Installability', () => {
  const root = process.cwd()

  it('has valid manifest.webmanifest with standalone mode and existing PNG icons', () => {
    const manifestPath = path.join(root, 'public', 'manifest.webmanifest')
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))

    expect(manifest.short_name).toBe('MoneyFlow')
    expect(manifest.display).toBe('standalone')
    expect(manifest.start_url).toBe('/')
    expect(Array.isArray(manifest.icons)).toBe(true)
    expect(manifest.icons.length).toBeGreaterThanOrEqual(3)

    for (const icon of manifest.icons) {
      const filePath = path.join(root, 'public', icon.src.replace(/^\//, ''))
      expect(fs.existsSync(filePath)).toBe(true)
      const bytes = fs.readFileSync(filePath)
      // PNG magic header: 89 50 4E 47
      expect(bytes[0]).toBe(0x89)
      expect(bytes[1]).toBe(0x50)
      expect(bytes[2]).toBe(0x4e)
      expect(bytes[3]).toBe(0x47)
    }
  })

  it('includes iOS apple-touch-icon, standalone meta tags, and viewport-fit=cover in index.html', () => {
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8')
    expect(html).toContain('apple-mobile-web-app-capable')
    expect(html).toContain('apple-mobile-web-app-status-bar-style')
    expect(html).toContain('apple-touch-icon')
    expect(html).toContain('manifest.webmanifest')
    expect(html).toContain('viewport-fit=cover')

    const appleIcon = fs.readFileSync(path.join(root, 'public', 'icons', 'apple-touch-icon.png'))
    expect(appleIcon[0]).toBe(0x89)
    expect(appleIcon[1]).toBe(0x50)
  })

  it('has service worker sw.js excluding Supabase API calls from cache', () => {
    const sw = fs.readFileSync(path.join(root, 'public', 'sw.js'), 'utf8')
    expect(sw).toContain('supabase.co')
    expect(sw).toContain('SKIP_WAITING')
    expect(sw).toContain("caches.match('/index.html')")
  })

  it('detects PWA platform safely in browser environments', () => {
    const info = detectPwaPlatform()
    expect(typeof info.isIOS).toBe('boolean')
    expect(typeof info.isStandalone).toBe('boolean')
  })
})
