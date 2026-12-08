import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

function runGitSafe(cmd: string): string {
  try {
    return execSync(cmd, {
      cwd: process.cwd(),
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim()
  } catch {
    return ''
  }
}

function formatCommitSubjectToNote(subject: string): string {
  const cleaned = subject.trim()
  if (!cleaned) return ''
  const match = cleaned.match(/^(feat|fix|refactor|perf|style|chore|docs)(?:\([^)]+\))?:\s*(.+)$/i)
  if (match) {
    const kind = match[1].toLowerCase()
    const body = match[2].trim()
    const cap = body.charAt(0).toUpperCase() + body.slice(1)
    if (kind === 'fix') return `Corrección: ${cap}`
    if (kind === 'perf') return `Rendimiento: ${cap}`
    if (kind === 'style') return `Diseño: ${cap}`
    if (kind === 'refactor') return `Mejora: ${cap}`
    return cap
  }
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
}

function readReleaseNotesPayload() {
  let baseMajorMinor = '1.6'
  let fallbackNotes: string[] = []
  let title = 'Nueva actualización disponible'

  try {
    const filePath = path.resolve(process.cwd(), 'src/release-notes.json')
    const raw = fs.readFileSync(filePath, 'utf-8')
    const parsed = JSON.parse(raw) as {
      version?: string
      title?: string
      notes?: string[]
    }
    if (parsed.version) {
      const parts = parsed.version.split('.')
      if (parts.length >= 2) baseMajorMinor = `${parts[0]}.${parts[1]}`
    }
    if (parsed.title) title = parsed.title
    if (Array.isArray(parsed.notes)) fallbackNotes = parsed.notes
  } catch {
    // ignore fallback file errors
  }

  const commitCount = runGitSafe('git rev-list --count HEAD')
  const shortSha = runGitSafe('git rev-parse --short HEAD')
  const rawLog = runGitSafe('git log -n 20 --no-merges --pretty=format:%h%x1f%s')

  const commits = rawLog
    ? rawLog
        .split(/\r?\n/)
        .map((line) => {
          const [sha = '', ...subjectParts] = line.split('\x1f')
          const note = formatCommitSubjectToNote(subjectParts.join('\x1f'))
          return sha.trim() && note ? { sha: sha.trim(), note } : null
        })
        .filter((entry): entry is { sha: string; note: string } => entry !== null)
    : []

  const commitNotes = commits.length > 0 ? [commits[0].note] : []

  const version = commitCount ? `${baseMajorMinor}.${commitCount}` : `${baseMajorMinor}.0`
  const buildId = shortSha ? `${shortSha}-${Date.now().toString(36)}` : Date.now().toString(36)

  return {
    version,
    buildId,
    commitSha: shortSha || '',
    title,
    notes: commitNotes.length > 0 ? commitNotes : fallbackNotes,
    commits
  }
}

const RELEASE_MANIFEST = readReleaseNotesPayload()
const APP_BUILD_ID = RELEASE_MANIFEST.buildId
const APP_VERSION = RELEASE_MANIFEST.version

function versionManifestPlugin(): Plugin {
  return {
    name: 'seven-note-version-manifest',
    configureServer(server) {
      server.middlewares.use('/version.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
        res.end(JSON.stringify(readReleaseNotesPayload(), null, 2))
      })
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify(RELEASE_MANIFEST, null, 2)
      })
    }
  }
}

export default defineConfig({
  base: process.env.GITHUB_PAGES === 'true' ? '/seven-note/' : '/',
  define: {
    __APP_BUILD_ID__: JSON.stringify(APP_BUILD_ID),
    __APP_VERSION__: JSON.stringify(APP_VERSION)
  },
  plugins: [
    versionManifestPlugin(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      devOptions: {
        enabled: false
      },
      includeAssets: [
        'favicon.svg',
        'apple-touch-icon.png',
        'icons.svg',
        'noise.avif',
        'pwa-192x192.png',
        'pwa-512x512.png',
        'sw-push.js'
      ],
      manifest: {
        name: 'Seven Note - Offline Notion & Milanote Hybrid',
        short_name: 'Seven Note',
        description: 'Lightweight offline-first visual notes & infinite canvas',
        theme_color: '#7c3aed',
        background_color: '#141414',
        display: 'standalone',
        start_url: '/',
        orientation: 'any',
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable'
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      },
      workbox: {
        importScripts: ['sw-push.js'],
        cleanupOutdatedCaches: true,
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,avif,webp}'],
        globIgnores: ['wallpapers/roma/roma-*.webp', 'version.json'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        runtimeCaching: [
          {
            // Focus ambient sound loops - Cache-First on demand so they work offline after first play
            urlPattern: /\/focus-sounds\/.*\.mp3$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'focus-sounds-cache',
              expiration: {
                maxEntries: 24,
                maxAgeSeconds: 365 * 24 * 60 * 60 // 1 year
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            // Home wallpapers (Antigua Roma) - Cache-First on demand to keep initial PWA install light
            urlPattern: /\/wallpapers\/.*\.webp$/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'home-wallpapers-cache',
              expiration: {
                maxEntries: 40,
                maxAgeSeconds: 365 * 24 * 60 * 60 // 1 year
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            // Apple Emoji CDN - Cache-First so loaded emojis stay available offline
            urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/npm\/emoji-datasource-apple@.+/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'apple-emojis-cache',
              expiration: {
                maxEntries: 3000,
                maxAgeSeconds: 365 * 24 * 60 * 60 // 1 year
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            // Google Fonts Stylesheets - Stale-While-Revalidate
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'google-fonts-stylesheets',
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            // Google Fonts Webfont files (.woff2) - Cache-First
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-webfonts',
              expiration: {
                maxEntries: 120,
                maxAgeSeconds: 365 * 24 * 60 * 60 // 1 year
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          },
          {
            // Unsplash Images (Used in Templates & Moodboards) - Cache-First
            urlPattern: /^https:\/\/images\.unsplash\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'unsplash-images-cache',
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 30 * 24 * 60 * 60 // 30 days
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          }
        ]
      }
    })
  ],
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('@xyflow')) {
              return 'vendor-xyflow'
            }
            if (id.includes('@tiptap') || id.includes('prosemirror') || id.includes('lowlight')) {
              return 'vendor-editor'
            }
            if (id.includes('@phosphor-icons') || id.includes('lucide-react')) {
              return 'vendor-icons'
            }
            if (id.includes('@supabase')) {
              return 'vendor-supabase'
            }
            if (id.includes('dexie')) {
              return 'vendor-dexie'
            }
          }
        }
      }
    }
  }
})
