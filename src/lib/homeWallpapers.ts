export interface HomeWallpaperItem {
  id: string
  name: string
  src: string
  thumb: string
  objectPosition: string
  /** Dark-background artworks that invert gracefully onto light themes so the sky stays light paper */
  invertInLight?: boolean
}

export type HomeWallpaperStyle = 'theme' | 'custom' | 'original'

export interface HomeWallpaperCustomColors {
  shadow: string
  midtone: string
  highlight: string
}

export interface HomeWallpaperPrefs {
  /** 'none', 'random', or a specific wallpaper id ('roma-01'..'roma-19') */
  wallpaperId: string
  /** 'theme' (auto duotone from active theme), 'custom' (exact user colors), or 'original' */
  style: HomeWallpaperStyle
  /** Wallpaper opacity percentage (10..100) */
  opacity: number
  /** Exact 3-tone colors used when style === 'custom' */
  customColors: HomeWallpaperCustomColors
  /** Editorial vignette/gradient overlay over the wallpaper */
  showVignette: boolean
  /** Prismatic horizon glow gradient on HomePage */
  showAmbientGlow: boolean
  /** Subtle film/paper grain overlay */
  showGrain: boolean
  /** Manually invert shadows and highlights */
  invertColors: boolean
  /** Extend the chosen wallpaper behind the entire app (menus + all views) */
  fullAppBackground: boolean
  /** Render the left ribbon, folder sidebar, and top bars as frosted translucent glass */
  translucentMenus: boolean
  /** Surface opacity percentage for translucent menus (10..95; lower = more translucent) */
  menuOpacity: number
  /** Photographic grain/noise intensity for cards, menus, and backgrounds (0..100) */
  noiseIntensity: number
}

export const HOME_WALLPAPERS: HomeWallpaperItem[] = [
  {
    id: 'roma-01',
    name: 'Augusto',
    src: '/wallpapers/roma/roma-01.webp',
    thumb: '/wallpapers/roma/thumbs/roma-01.webp',
    objectPosition: '75% 25%',
    invertInLight: true
  },
  {
    id: 'roma-02',
    name: 'Ruinas Corintias',
    src: '/wallpapers/roma/roma-02.webp',
    thumb: '/wallpapers/roma/thumbs/roma-02.webp',
    objectPosition: '50% 75%'
  },
  {
    id: 'roma-03',
    name: 'Cariátides',
    src: '/wallpapers/roma/roma-03.webp',
    thumb: '/wallpapers/roma/thumbs/roma-03.webp',
    objectPosition: '25% 30%'
  },
  {
    id: 'roma-04',
    name: 'Acueducto',
    src: '/wallpapers/roma/roma-04.webp',
    thumb: '/wallpapers/roma/thumbs/roma-04.webp',
    objectPosition: '50% 70%'
  },
  {
    id: 'roma-05',
    name: 'Arco en la Niebla',
    src: '/wallpapers/roma/roma-05.webp',
    thumb: '/wallpapers/roma/thumbs/roma-05.webp',
    objectPosition: '70% 60%'
  },
  {
    id: 'roma-06',
    name: 'Atenea',
    src: '/wallpapers/roma/roma-06.webp',
    thumb: '/wallpapers/roma/thumbs/roma-06.webp',
    objectPosition: '15% 40%',
    invertInLight: true
  },
  {
    id: 'roma-07',
    name: 'Columnata',
    src: '/wallpapers/roma/roma-07.webp',
    thumb: '/wallpapers/roma/thumbs/roma-07.webp',
    objectPosition: '25% 50%'
  },
  {
    id: 'roma-08',
    name: 'Coloso de Mármol',
    src: '/wallpapers/roma/roma-08.webp',
    thumb: '/wallpapers/roma/thumbs/roma-08.webp',
    objectPosition: '65% 55%'
  },
  {
    id: 'roma-09',
    name: 'Coliseo',
    src: '/wallpapers/roma/roma-09.webp',
    thumb: '/wallpapers/roma/thumbs/roma-09.webp',
    objectPosition: '75% 45%'
  },
  {
    id: 'roma-10',
    name: 'Columna Solitaria',
    src: '/wallpapers/roma/roma-10.webp',
    thumb: '/wallpapers/roma/thumbs/roma-10.webp',
    objectPosition: '20% 40%',
    invertInLight: true
  },
  {
    id: 'roma-11',
    name: 'Friso de Caballos',
    src: '/wallpapers/roma/roma-11.webp',
    thumb: '/wallpapers/roma/thumbs/roma-11.webp',
    objectPosition: '50% 80%',
    invertInLight: true
  },
  {
    id: 'roma-12',
    name: 'Venus de Mármol',
    src: '/wallpapers/roma/roma-12.webp',
    thumb: '/wallpapers/roma/thumbs/roma-12.webp',
    objectPosition: '65% 30%'
  },
  {
    id: 'roma-13',
    name: 'Corcel de Bronce',
    src: '/wallpapers/roma/roma-13.webp',
    thumb: '/wallpapers/roma/thumbs/roma-13.webp',
    objectPosition: '65% 45%',
    invertInLight: true
  },
  {
    id: 'roma-14',
    name: 'Medusa',
    src: '/wallpapers/roma/roma-14.webp',
    thumb: '/wallpapers/roma/thumbs/roma-14.webp',
    objectPosition: '15% 40%',
    invertInLight: true
  },
  {
    id: 'roma-15',
    name: 'Óculo del Panteón',
    src: '/wallpapers/roma/roma-15.webp',
    thumb: '/wallpapers/roma/thumbs/roma-15.webp',
    objectPosition: '50% 45%'
  },
  {
    id: 'roma-16',
    name: 'Partenón',
    src: '/wallpapers/roma/roma-16.webp',
    thumb: '/wallpapers/roma/thumbs/roma-16.webp',
    objectPosition: '80% 40%'
  },
  {
    id: 'roma-17',
    name: 'Templo al Mar',
    src: '/wallpapers/roma/roma-17.webp',
    thumb: '/wallpapers/roma/thumbs/roma-17.webp',
    objectPosition: '50% 60%'
  },
  {
    id: 'roma-18',
    name: 'Acrópolis Costera',
    src: '/wallpapers/roma/roma-18.webp',
    thumb: '/wallpapers/roma/thumbs/roma-18.webp',
    objectPosition: '65% 55%'
  },
  {
    id: 'roma-19',
    name: 'Victoria Alada',
    src: '/wallpapers/roma/roma-19.webp',
    thumb: '/wallpapers/roma/thumbs/roma-19.webp',
    objectPosition: '70% 35%'
  }
]

export const CUSTOM_WALLPAPER_PALETTE_PRESETS: Array<{
  id: string
  name: string
  colors: HomeWallpaperCustomColors
}> = [
  {
    id: 'obsidian-violet',
    name: 'Obsidiana',
    colors: { shadow: '#16161a', midtone: '#5b46b5', highlight: '#dfd9ff' }
  },
  {
    id: 'imperial-gold',
    name: 'Oro Imperial',
    colors: { shadow: '#12100c', midtone: '#8f6f24', highlight: '#f3e1b2' }
  },
  {
    id: 'terracotta-ink',
    name: 'Terracota',
    colors: { shadow: '#3a2219', midtone: '#b85c38', highlight: '#f9efe6' }
  },
  {
    id: 'marble-mono',
    name: 'Mármol Puro',
    colors: { shadow: '#18181b', midtone: '#71717a', highlight: '#f4f4f5' }
  }
]

const STORAGE_KEY = 'seven_note_home_wallpaper_v1'
export const HOME_WALLPAPER_CHANGED_EVENT = 'seven-note:home-wallpaper-changed'

export const DEFAULT_HOME_WALLPAPER_PREFS: HomeWallpaperPrefs = {
  wallpaperId: 'roma-01',
  style: 'theme',
  opacity: 52,
  customColors: {
    shadow: '#16161a',
    midtone: '#5b46b5',
    highlight: '#dfd9ff'
  },
  showVignette: true,
  showAmbientGlow: true,
  showGrain: true,
  invertColors: false,
  fullAppBackground: false,
  translucentMenus: false,
  menuOpacity: 60,
  noiseIntensity: 0
}

function normalizeHex(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback
  const trimmed = value.trim()
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase()
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const h = trimmed.slice(1)
    return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`.toLowerCase()
  }
  return fallback
}

export function getHomeWallpaperById(id: string): HomeWallpaperItem | null {
  return HOME_WALLPAPERS.find((w) => w.id === id) || null
}

export function pickRandomHomeWallpaper(excludeId?: string): HomeWallpaperItem {
  const candidates = excludeId
    ? HOME_WALLPAPERS.filter((w) => w.id !== excludeId)
    : HOME_WALLPAPERS
  const pool = candidates.length > 0 ? candidates : HOME_WALLPAPERS
  return pool[Math.floor(Math.random() * pool.length)]
}

export function loadHomeWallpaperPrefs(): HomeWallpaperPrefs {
  if (typeof window === 'undefined') return DEFAULT_HOME_WALLPAPER_PREFS
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_HOME_WALLPAPER_PREFS
    const parsed = JSON.parse(raw) as Partial<HomeWallpaperPrefs> & {
      intensity?: 'subtle' | 'balanced' | 'vivid'
    }

    const validId =
      parsed.wallpaperId === 'none' ||
      parsed.wallpaperId === 'random' ||
      HOME_WALLPAPERS.some((w) => w.id === parsed.wallpaperId)
        ? parsed.wallpaperId!
        : DEFAULT_HOME_WALLPAPER_PREFS.wallpaperId

    const validStyle: HomeWallpaperStyle =
      parsed.style === 'original' || parsed.style === 'theme' || parsed.style === 'custom'
        ? parsed.style
        : 'theme'

    let opacity = DEFAULT_HOME_WALLPAPER_PREFS.opacity
    if (typeof parsed.opacity === 'number' && Number.isFinite(parsed.opacity)) {
      opacity = Math.max(10, Math.min(100, Math.round(parsed.opacity)))
    } else if (parsed.intensity) {
      opacity = parsed.intensity === 'subtle' ? 30 : parsed.intensity === 'vivid' ? 75 : 52
    }

    const customColors: HomeWallpaperCustomColors = {
      shadow: normalizeHex(
        parsed.customColors?.shadow,
        DEFAULT_HOME_WALLPAPER_PREFS.customColors.shadow
      ),
      midtone: normalizeHex(
        parsed.customColors?.midtone,
        DEFAULT_HOME_WALLPAPER_PREFS.customColors.midtone
      ),
      highlight: normalizeHex(
        parsed.customColors?.highlight,
        DEFAULT_HOME_WALLPAPER_PREFS.customColors.highlight
      )
    }

    return {
      wallpaperId: validId,
      style: validStyle,
      opacity,
      customColors,
      showVignette:
        typeof parsed.showVignette === 'boolean'
          ? parsed.showVignette
          : DEFAULT_HOME_WALLPAPER_PREFS.showVignette,
      showAmbientGlow:
        typeof parsed.showAmbientGlow === 'boolean'
          ? parsed.showAmbientGlow
          : DEFAULT_HOME_WALLPAPER_PREFS.showAmbientGlow,
      showGrain:
        typeof parsed.showGrain === 'boolean'
          ? parsed.showGrain
          : DEFAULT_HOME_WALLPAPER_PREFS.showGrain,
      invertColors:
        typeof parsed.invertColors === 'boolean'
          ? parsed.invertColors
          : DEFAULT_HOME_WALLPAPER_PREFS.invertColors,
      fullAppBackground:
        typeof parsed.fullAppBackground === 'boolean'
          ? parsed.fullAppBackground
          : DEFAULT_HOME_WALLPAPER_PREFS.fullAppBackground,
      translucentMenus:
        typeof parsed.translucentMenus === 'boolean'
          ? parsed.translucentMenus
          : DEFAULT_HOME_WALLPAPER_PREFS.translucentMenus,
      menuOpacity:
        typeof parsed.menuOpacity === 'number' && Number.isFinite(parsed.menuOpacity)
          ? Math.max(10, Math.min(95, Math.round(parsed.menuOpacity)))
          : DEFAULT_HOME_WALLPAPER_PREFS.menuOpacity,
      noiseIntensity:
        typeof parsed.noiseIntensity === 'number' && Number.isFinite(parsed.noiseIntensity)
          ? Math.max(0, Math.min(100, Math.round(parsed.noiseIntensity)))
          : DEFAULT_HOME_WALLPAPER_PREFS.noiseIntensity
    }
  } catch {
    return DEFAULT_HOME_WALLPAPER_PREFS
  }
}

export function saveHomeWallpaperPrefs(prefs: HomeWallpaperPrefs): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
    window.dispatchEvent(
      new CustomEvent<HomeWallpaperPrefs>(HOME_WALLPAPER_CHANGED_EVENT, { detail: prefs })
    )
  } catch {
    // ignore storage errors
  }
}

export function subscribeHomeWallpaperPrefs(
  listener: (prefs: HomeWallpaperPrefs) => void
): () => void {
  if (typeof window === 'undefined') return () => {}
  const handler = (e: Event) => {
    const detail = (e as CustomEvent<HomeWallpaperPrefs>).detail
    if (detail) listener(detail)
  }
  window.addEventListener(HOME_WALLPAPER_CHANGED_EVENT, handler)
  return () => window.removeEventListener(HOME_WALLPAPER_CHANGED_EVENT, handler)
}
