export const CLOVER_ICON_PATH =
  'M 36.01 28.81 A 9.6 9.6 0 1 1 50 15.67 A 9.6 9.6 0 1 1 63.99 28.81 L 28.81 63.99 A 9.6 9.6 0 1 1 15.67 50 A 9.6 9.6 0 1 1 28.81 36.01 L 63.99 71.19 A 9.6 9.6 0 1 1 50 84.33 A 9.6 9.6 0 1 1 36.01 71.19 L 71.19 36.01 A 9.6 9.6 0 1 1 84.33 50 A 9.6 9.6 0 1 1 71.19 63.99 Z'

export interface AppIconPreset {
  id: string
  name: string
  bg: string
  fg: string
}

export const APP_ICON_PRESETS: AppIconPreset[] = [
  { id: 'violet', name: 'Violeta', bg: '#7c3aed', fg: '#ffffff' },
  { id: 'graphite', name: 'Grafito', bg: '#181818', fg: '#ffffff' },
  { id: 'emerald', name: 'Esmeralda', bg: '#15803d', fg: '#ffffff' },
  { id: 'blue', name: 'Azul', bg: '#2563eb', fg: '#ffffff' },
  { id: 'rose', name: 'Rosa', bg: '#e11d48', fg: '#ffffff' },
  { id: 'amber', name: 'Ámbar', bg: '#d97706', fg: '#ffffff' },
  { id: 'cyan', name: 'Cian', bg: '#0891b2', fg: '#ffffff' },
  { id: 'white', name: 'Blanco', bg: '#ffffff', fg: '#181818' }
]

const ICON_PRESET_KEY = 'seven_note_app_icon_preset'
const ICON_CUSTOM_HEX_KEY = 'seven_note_app_icon_custom_hex'

let activeManifestBlobUrl: string | null = null

export function getContrastingStroke(hex: string): string {
  const clean = hex.replace('#', '').trim()
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '#ffffff'
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return luminance > 0.68 ? '#181818' : '#ffffff'
}

export function getStoredAppIconConfig(): { presetId: string; customHex: string } {
  try {
    const presetId = localStorage.getItem(ICON_PRESET_KEY) || 'violet'
    const customHex = localStorage.getItem(ICON_CUSTOM_HEX_KEY) || '#7c3aed'
    return { presetId, customHex }
  } catch {
    return { presetId: 'violet', customHex: '#7c3aed' }
  }
}

export function resolveAppIconColors(
  presetId: string,
  customHex?: string
): { bg: string; fg: string } {
  if (presetId === 'custom' && customHex && /^#[0-9a-fA-F]{6}$/.test(customHex)) {
    return { bg: customHex, fg: getContrastingStroke(customHex) }
  }
  const preset = APP_ICON_PRESETS.find((p) => p.id === presetId) || APP_ICON_PRESETS[0]
  return { bg: preset.bg, fg: preset.fg }
}

export function buildCloverSvg(
  bg: string,
  fg: string,
  options?: { maskable?: boolean }
): string {
  const maskable = Boolean(options?.maskable)
  const rx = maskable ? 0 : 22
  const scale = maskable ? 0.64 : 0.86
  const strokeWidth = maskable ? 6.4 : 6.2
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none"><rect width="100" height="100" rx="${rx}" fill="${bg}"/><g transform="translate(50 50) scale(${scale}) translate(-50 -50)"><path d="${CLOVER_ICON_PATH}" stroke="${fg}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"/></g></svg>`
}

function renderSvgToPngDataUrl(svgString: string, size: number): Promise<string | null> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') {
      resolve(null)
      return
    }
    const img = new Image()
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(svgBlob)
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          URL.revokeObjectURL(url)
          resolve(null)
          return
        }
        ctx.drawImage(img, 0, 0, size, size)
        URL.revokeObjectURL(url)
        resolve(canvas.toDataURL('image/png'))
      } catch {
        URL.revokeObjectURL(url)
        resolve(null)
      }
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      resolve(null)
    }
    img.src = url
  })
}

export function saveAndApplyAppIcon(presetId: string, customHex?: string): void {
  try {
    localStorage.setItem(ICON_PRESET_KEY, presetId)
    if (customHex) {
      localStorage.setItem(ICON_CUSTOM_HEX_KEY, customHex)
    }
  } catch {
    // ignore storage errors
  }
  applyAppIcon(presetId, customHex)
}

export function applyAppIcon(presetId?: string, customHex?: string): void {
  if (typeof document === 'undefined') return
  const stored = getStoredAppIconConfig()
  const finalPreset = presetId ?? stored.presetId
  const finalCustom = customHex ?? stored.customHex
  const { bg, fg } = resolveAppIconColors(finalPreset, finalCustom)

  // 1. Update browser favicon immediately
  const faviconSvg = buildCloverSvg(bg, fg, { maskable: false })
  const faviconUrl = `data:image/svg+xml,${encodeURIComponent(faviconSvg)}`
  let iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
  if (!iconLink) {
    iconLink = document.createElement('link')
    iconLink.rel = 'icon'
    iconLink.type = 'image/svg+xml'
    document.head.appendChild(iconLink)
  }
  iconLink.href = faviconUrl

  // 2. Update theme-color meta tag
  let themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (!themeMeta) {
    themeMeta = document.createElement('meta')
    themeMeta.name = 'theme-color'
    document.head.appendChild(themeMeta)
  }
  themeMeta.content = bg

  // 3. Generate full-bleed maskable PNGs for Apple Touch Icon & dynamic PWA manifest
  const maskableSvg = buildCloverSvg(bg, fg, { maskable: true })
  void Promise.all([
    renderSvgToPngDataUrl(maskableSvg, 180),
    renderSvgToPngDataUrl(maskableSvg, 192),
    renderSvgToPngDataUrl(maskableSvg, 512)
  ]).then(([png180, png192, png512]) => {
    if (png180) {
      let appleLink = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')
      if (!appleLink) {
        appleLink = document.createElement('link')
        appleLink.rel = 'apple-touch-icon'
        document.head.appendChild(appleLink)
      }
      appleLink.href = png180
    }

    if (png192 && png512) {
      const origin = window.location.origin
      const dynamicManifest = {
        name: 'Seven Note - Offline Notion & Milanote Hybrid',
        short_name: 'Seven Note',
        description: 'Lightweight offline-first visual notes & infinite canvas',
        theme_color: bg,
        background_color: '#141414',
        display: 'standalone',
        start_url: `${origin}/`,
        scope: `${origin}/`,
        orientation: 'any',
        icons: [
          {
            src: png192,
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any maskable'
          },
          {
            src: png512,
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      }
      const blob = new Blob([JSON.stringify(dynamicManifest)], {
        type: 'application/manifest+json'
      })
      const nextUrl = URL.createObjectURL(blob)
      let manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
      if (!manifestLink) {
        manifestLink = document.createElement('link')
        manifestLink.rel = 'manifest'
        document.head.appendChild(manifestLink)
      }
      manifestLink.href = nextUrl
      if (activeManifestBlobUrl) {
        URL.revokeObjectURL(activeManifestBlobUrl)
      }
      activeManifestBlobUrl = nextUrl
    }
  })
}

export function initAppIcon(): void {
  const { presetId, customHex } = getStoredAppIconConfig()
  if (presetId !== 'violet') {
    applyAppIcon(presetId, customHex)
  }
}
