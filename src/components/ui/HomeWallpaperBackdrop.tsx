import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  type HomeWallpaperCustomColors,
  type HomeWallpaperItem,
  type HomeWallpaperPrefs
} from '../../lib/homeWallpapers'
import { subscribeThemeChanges } from '../../lib/themes'

type RGB = [number, number, number]

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}

function parseCssColor(raw: string | null | undefined, fallback: RGB): RGB {
  if (!raw) return fallback
  const s = raw.trim()
  if (s.startsWith('#')) {
    const hex = s.slice(1)
    if (hex.length === 3) {
      return [
        parseInt(hex[0] + hex[0], 16) / 255,
        parseInt(hex[1] + hex[1], 16) / 255,
        parseInt(hex[2] + hex[2], 16) / 255
      ]
    }
    if (hex.length >= 6) {
      return [
        parseInt(hex.slice(0, 2), 16) / 255,
        parseInt(hex.slice(2, 4), 16) / 255,
        parseInt(hex.slice(4, 6), 16) / 255
      ]
    }
  }
  const rgbMatch = s.match(/rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)/i)
  if (rgbMatch) {
    return [
      clamp01(parseFloat(rgbMatch[1]) / 255),
      clamp01(parseFloat(rgbMatch[2]) / 255),
      clamp01(parseFloat(rgbMatch[3]) / 255)
    ]
  }
  return fallback
}

function mixRgb(a: RGB, b: RGB, t: number): RGB {
  const k = clamp01(t)
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k
  ]
}

function rgbToHex(rgb: RGB): string {
  const toHex = (v: number) =>
    Math.round(clamp01(v) * 255)
      .toString(16)
      .padStart(2, '0')
  return `#${toHex(rgb[0])}${toHex(rgb[1])}${toHex(rgb[2])}`
}

export interface ThemePaletteSnapshot {
  isDark: boolean
  bgPrimary: RGB
  accent: RGB
  prism1: RGB
  prism2: RGB
  textPrimary: RGB
}

export function readThemePalette(): ThemePaletteSnapshot {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {
      isDark: true,
      bgPrimary: [0.118, 0.118, 0.118],
      accent: [0.498, 0.427, 0.949],
      prism1: [0.498, 0.427, 0.949],
      prism2: [0.298, 0.553, 0.965],
      textPrimary: [0.863, 0.867, 0.871]
    }
  }
  const root = document.documentElement
  const cs = getComputedStyle(root)
  const isDark =
    root.classList.contains('dark') || root.getAttribute('data-theme') === 'dark'

  const bgFallback: RGB = isDark ? [0.118, 0.118, 0.118] : [1, 1, 1]
  const textFallback: RGB = isDark ? [0.863, 0.867, 0.871] : [0.18, 0.2, 0.22]
  const accentFallback: RGB = [0.486, 0.227, 0.929]

  const bgPrimary = parseCssColor(cs.getPropertyValue('--app-bg-primary'), bgFallback)
  const accent = parseCssColor(cs.getPropertyValue('--app-accent'), accentFallback)
  const prism1 = parseCssColor(cs.getPropertyValue('--prism-1'), accent)
  const prism2 = parseCssColor(cs.getPropertyValue('--prism-2'), accent)
  const textPrimary = parseCssColor(cs.getPropertyValue('--app-text-primary'), textFallback)

  return { isDark, bgPrimary, accent, prism1, prism2, textPrimary }
}

function computeThemeTritoneRgb(palette: ThemePaletteSnapshot): [RGB, RGB, RGB] {
  const { isDark, bgPrimary, accent, prism1, prism2, textPrimary } = palette
  const themeTint = mixRgb(accent, prism1, 0.45)

  if (isDark) {
    const c0 = mixRgb(bgPrimary, [0, 0, 0], 0.22)
    const c1 = mixRgb(bgPrimary, themeTint, 0.42)
    const c2 = mixRgb(mixRgb(themeTint, prism2, 0.25), textPrimary, 0.58)
    return [c0, c1, c2]
  }

  const c0 = mixRgb(textPrimary, themeTint, 0.48)
  const c1 = mixRgb(bgPrimary, themeTint, 0.28)
  const c2 = bgPrimary
  return [c0, c1, c2]
}

export function getThemeDuotoneHexColors(): HomeWallpaperCustomColors {
  const [c0, c1, c2] = computeThemeTritoneRgb(readThemePalette())
  return {
    shadow: rgbToHex(c0),
    midtone: rgbToHex(c1),
    highlight: rgbToHex(c2)
  }
}

export function useLiveThemePalette(): ThemePaletteSnapshot {
  const [palette, setPalette] = useState<ThemePaletteSnapshot>(() => readThemePalette())

  useEffect(() => {
    const sync = () => {
      requestAnimationFrame(() => {
        setPalette(readThemePalette())
      })
    }
    sync()

    const unsub = subscribeThemeChanges(sync)
    const observer = new MutationObserver(sync)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-color-theme', 'data-theme', 'class', 'style']
    })

    return () => {
      unsub()
      observer.disconnect()
    }
  }, [])

  return palette
}

export function getHomeWallpaperFilterStyle(
  wallpaper: HomeWallpaperItem,
  prefs: Pick<HomeWallpaperPrefs, 'style' | 'invertColors'>,
  isDark: boolean,
  filterIdPrefix = 'sn-home-roma'
): string | undefined {
  if (prefs.style === 'original') {
    return prefs.invertColors ? 'invert(1)' : undefined
  }
  const autoInvert = prefs.style === 'theme' && !isDark && Boolean(wallpaper.invertInLight)
  const shouldInvert = autoInvert !== Boolean(prefs.invertColors)
  return `url(#${filterIdPrefix}-${shouldInvert ? 'inv' : 'norm'})`
}

export interface HomeWallpaperSvgFiltersProps {
  prefs: Pick<HomeWallpaperPrefs, 'style' | 'customColors'>
  palette: ThemePaletteSnapshot
  filterIdPrefix?: string
}

export const HomeWallpaperSvgFilters: React.FC<HomeWallpaperSvgFiltersProps> = ({
  prefs,
  palette,
  filterIdPrefix = 'sn-home-roma'
}) => {
  const ramps = useMemo(() => {
    let c0: RGB
    let c1: RGB
    let c2: RGB

    if (prefs.style === 'custom') {
      c0 = parseCssColor(prefs.customColors.shadow, [0.09, 0.09, 0.1])
      c1 = parseCssColor(prefs.customColors.midtone, [0.36, 0.27, 0.71])
      c2 = parseCssColor(prefs.customColors.highlight, [0.87, 0.85, 1])
    } else {
      ;[c0, c1, c2] = computeThemeTritoneRgb(palette)
    }

    return {
      normal: {
        r: `${c0[0].toFixed(4)} ${c1[0].toFixed(4)} ${c2[0].toFixed(4)}`,
        g: `${c0[1].toFixed(4)} ${c1[1].toFixed(4)} ${c2[1].toFixed(4)}`,
        b: `${c0[2].toFixed(4)} ${c1[2].toFixed(4)} ${c2[2].toFixed(4)}`
      },
      inverted: {
        r: `${c2[0].toFixed(4)} ${c1[0].toFixed(4)} ${c0[0].toFixed(4)}`,
        g: `${c2[1].toFixed(4)} ${c1[1].toFixed(4)} ${c0[1].toFixed(4)}`,
        b: `${c2[2].toFixed(4)} ${c1[2].toFixed(4)} ${c0[2].toFixed(4)}`
      }
    }
  }, [prefs.style, prefs.customColors.shadow, prefs.customColors.midtone, prefs.customColors.highlight, palette])

  return (
    <svg
      aria-hidden="true"
      width="0"
      height="0"
      className="absolute pointer-events-none overflow-hidden"
      style={{ position: 'absolute', width: 0, height: 0 }}
    >
      <defs>
        <filter
          id={`${filterIdPrefix}-norm`}
          colorInterpolationFilters="sRGB"
          x="0%"
          y="0%"
          width="100%"
          height="100%"
        >
          <feColorMatrix type="saturate" values="0" result="gray" />
          <feComponentTransfer in="gray">
            <feFuncR type="table" tableValues={ramps.normal.r} />
            <feFuncG type="table" tableValues={ramps.normal.g} />
            <feFuncB type="table" tableValues={ramps.normal.b} />
          </feComponentTransfer>
        </filter>

        <filter
          id={`${filterIdPrefix}-inv`}
          colorInterpolationFilters="sRGB"
          x="0%"
          y="0%"
          width="100%"
          height="100%"
        >
          <feColorMatrix type="saturate" values="0" result="gray" />
          <feComponentTransfer in="gray">
            <feFuncR type="table" tableValues={ramps.inverted.r} />
            <feFuncG type="table" tableValues={ramps.inverted.g} />
            <feFuncB type="table" tableValues={ramps.inverted.b} />
          </feComponentTransfer>
        </filter>
      </defs>
    </svg>
  )
}

export interface HomeWallpaperBackdropProps {
  wallpaper: HomeWallpaperItem | null
  prefs: HomeWallpaperPrefs
  filterIdPrefix?: string
}

export const HomeWallpaperBackdrop: React.FC<HomeWallpaperBackdropProps> = ({
  wallpaper,
  prefs,
  filterIdPrefix = 'sn-home-roma'
}) => {
  const palette = useLiveThemePalette()
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null)
  const imgRef = useRef<HTMLImageElement>(null)

  useEffect(() => {
    if (wallpaper && imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
      setLoadedSrc(wallpaper.src)
    }
  }, [wallpaper])

  const opacity = Math.max(0.1, Math.min(1, prefs.opacity / 100))
  const filterUrl = wallpaper
    ? getHomeWallpaperFilterStyle(wallpaper, prefs, palette.isDark, filterIdPrefix)
    : undefined

  return (
    <>
      <HomeWallpaperSvgFilters
        prefs={prefs}
        palette={palette}
        filterIdPrefix={filterIdPrefix}
      />

      {wallpaper && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden select-none z-0"
        >
          {/* Main Theme-Adaptive or Custom-Colored Artwork Layer */}
          <img
            ref={imgRef}
            key={wallpaper.id}
            src={wallpaper.src}
            alt=""
            decoding="async"
            onLoad={() => setLoadedSrc(wallpaper.src)}
            className="w-full h-full object-cover transition-opacity duration-500 ease-out will-change-[opacity]"
            style={{
              objectPosition: wallpaper.objectPosition,
              filter: filterUrl,
              opacity: loadedSrc === wallpaper.src ? opacity : 0
            }}
          />

          {/* Optional Editorial Vignette & Legibility Gradient Scrim */}
          {prefs.showVignette && (
            <>
              {prefs.style === 'original' && (
                <div
                  className="absolute inset-0 transition-opacity duration-300"
                  style={{
                    background: palette.isDark
                      ? 'linear-gradient(135deg, color-mix(in srgb, var(--app-bg-primary) 54%, transparent) 0%, color-mix(in srgb, var(--prism-1) 12%, transparent) 60%, color-mix(in srgb, var(--app-bg-primary) 38%, transparent) 100%)'
                      : 'linear-gradient(135deg, color-mix(in srgb, var(--app-bg-primary) 60%, transparent) 0%, color-mix(in srgb, var(--prism-1) 7%, transparent) 60%, color-mix(in srgb, var(--app-bg-primary) 42%, transparent) 100%)'
                  }}
                />
              )}

              <div
                className="absolute inset-0"
                style={{
                  background: [
                    'linear-gradient(180deg, color-mix(in srgb, var(--app-bg-primary) 72%, transparent) 0%, transparent 24%, transparent 68%, color-mix(in srgb, var(--app-bg-primary) 88%, transparent) 100%)',
                    'radial-gradient(ellipse 68% 64% at 32% 42%, color-mix(in srgb, var(--app-bg-primary) 52%, transparent) 0%, transparent 72%)'
                  ].join(', ')
                }}
              />
            </>
          )}

          {/* Optional Micro-grain texture overlay */}
          {(prefs.showGrain || prefs.noiseIntensity > 0) && (
            <div
              className="absolute inset-0 mix-blend-overlay pointer-events-none"
              style={{
                opacity:
                  prefs.noiseIntensity > 0
                    ? Math.max(prefs.showGrain ? 0.05 : 0, (prefs.noiseIntensity / 100) * 0.22)
                    : palette.isDark
                      ? 0.06
                      : 0.045,
                backgroundImage: 'url(/noise.avif)',
                backgroundRepeat: 'repeat',
                backgroundSize: '180px 180px'
              }}
            />
          )}
        </div>
      )}
    </>
  )
}
