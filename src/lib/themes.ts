export type BuiltinThemeId =
  | 'obsidian'
  | 'midnight'
  | 'nord'
  | 'forest'
  | 'rose-velvet'
  | 'obsidian-light'
  | 'paper'
  | 'dracula'
  | 'espresso'
  | 'abyssal'
  | 'matcha'
  | 'sakura'
  | 'lavender-mist'
  | 'terracotta'
  | 'cyberpunk'
  | 'synthwave'
  | 'matrix'
  | 'aurora-glass'
  | 'sakura-zen'
  | 'blueprint'
  | 'golden-noir'
  | 'roma'

export type AppThemeId = BuiltinThemeId | (string & {})

export type AppThemeCategory = 'classic' | 'colorful' | 'exotic' | 'custom'

export type AppThemeFx =
  | 'none'
  | 'cyberpunk'
  | 'synthwave'
  | 'matrix'
  | 'aurora'
  | 'zen-petals'
  | 'blueprint'
  | 'art-deco'
  | 'roma-grain'

export interface ThemeColorSlots {
  ribbon: string
  sidebar: string
  editor: string
  card: string
  accent: string
  text: string
  textMuted: string
  border: string
}

export interface CustomThemeRecord {
  id: string
  name: string
  description?: string
  mode: 'dark' | 'light'
  fx: 'none' | 'roma-grain'
  colors: ThemeColorSlots
}

export interface AppThemeDefinition {
  id: AppThemeId
  name: string
  description: string
  mode: 'dark' | 'light'
  category: AppThemeCategory
  fx: AppThemeFx
  badge?: string
  features?: string[]
  isCustom?: boolean
  customColors?: ThemeColorSlots
  swatches: {
    ribbon: string
    sidebar: string
    editor: string
    accent: string
    text: string
    secondary?: string
  }
}

export interface AccentPreset {
  id: string
  name: string
  color: string
  hover: string
  soft: string
}

export const ACCENT_PRESETS: AccentPreset[] = [
  {
    id: 'violet',
    name: 'Violeta',
    color: '#7c3aed',
    hover: '#9061f9',
    soft: 'rgba(124, 58, 237, 0.18)'
  },
  {
    id: 'blue',
    name: 'Azul',
    color: '#3b82f6',
    hover: '#60a5fa',
    soft: 'rgba(59, 130, 246, 0.18)'
  },
  {
    id: 'cyan',
    name: 'Cian',
    color: '#06b6d4',
    hover: '#22d3ee',
    soft: 'rgba(6, 182, 212, 0.18)'
  },
  {
    id: 'emerald',
    name: 'Esmeralda',
    color: '#10b981',
    hover: '#34d399',
    soft: 'rgba(16, 185, 129, 0.18)'
  },
  {
    id: 'amber',
    name: 'Ámbar',
    color: '#f59e0b',
    hover: '#fbbf24',
    soft: 'rgba(245, 158, 11, 0.18)'
  },
  {
    id: 'coral',
    name: 'Coral',
    color: '#f97316',
    hover: '#fb923c',
    soft: 'rgba(249, 115, 22, 0.18)'
  },
  {
    id: 'rose',
    name: 'Rosa',
    color: '#f43f5e',
    hover: '#fb7185',
    soft: 'rgba(244, 63, 94, 0.18)'
  },
  {
    id: 'fuchsia',
    name: 'Fucsia',
    color: '#d946ef',
    hover: '#e879f9',
    soft: 'rgba(217, 70, 239, 0.18)'
  },
  {
    id: 'gold',
    name: 'Dorado',
    color: '#d4af37',
    hover: '#e6c65a',
    soft: 'rgba(212, 175, 55, 0.2)'
  }
]

export const APP_THEMES: AppThemeDefinition[] = [
  // ── Clásicos (7) ──────────────────────────────────────────────────────────
  {
    id: 'obsidian',
    name: 'Obsidian',
    description: 'Grafito oscuro clásico con acento violeta',
    mode: 'dark',
    category: 'classic',
    fx: 'none',
    swatches: {
      ribbon: '#161616',
      sidebar: '#1b1b1b',
      editor: '#1e1e1e',
      accent: '#7f6df2',
      text: '#dcddde'
    }
  },
  {
    id: 'midnight',
    name: 'Medianoche',
    description: 'Pizarra azul profundo y contraste nítido',
    mode: 'dark',
    category: 'classic',
    fx: 'none',
    swatches: {
      ribbon: '#0b0f17',
      sidebar: '#101622',
      editor: '#141b29',
      accent: '#6366f1',
      text: '#e2e8f0'
    }
  },
  {
    id: 'nord',
    name: 'Nord Ártico',
    description: 'Tonos nórdicos suaves y azul glaciar',
    mode: 'dark',
    category: 'classic',
    fx: 'none',
    swatches: {
      ribbon: '#222730',
      sidebar: '#282e39',
      editor: '#2e3440',
      accent: '#88c0d0',
      text: '#eceff4'
    }
  },
  {
    id: 'forest',
    name: 'Bosque Nocturno',
    description: 'Grafito verde pino calmado con salvia',
    mode: 'dark',
    category: 'classic',
    fx: 'none',
    swatches: {
      ribbon: '#101512',
      sidebar: '#151b18',
      editor: '#1a211d',
      accent: '#5fa882',
      text: '#dce3de'
    }
  },
  {
    id: 'rose-velvet',
    name: 'Rosa Nocturno',
    description: 'Ciruela terciopelo oscuro con rosa empolvado',
    mode: 'dark',
    category: 'classic',
    fx: 'none',
    swatches: {
      ribbon: '#130f13',
      sidebar: '#191418',
      editor: '#1f191e',
      accent: '#d97a9e',
      text: '#f0e6ec'
    }
  },
  {
    id: 'obsidian-light',
    name: 'Obsidian Claro',
    description: 'Superficies claras neutras con violeta',
    mode: 'light',
    category: 'classic',
    fx: 'none',
    swatches: {
      ribbon: '#eaeaea',
      sidebar: '#f5f5f5',
      editor: '#ffffff',
      accent: '#7c3aed',
      text: '#222222'
    }
  },
  {
    id: 'paper',
    name: 'Papel Cálido',
    description: 'Marfil cálido editorial con tinta carbón',
    mode: 'light',
    category: 'classic',
    fx: 'none',
    swatches: {
      ribbon: '#f0eee9',
      sidebar: '#f7f6f3',
      editor: '#ffffff',
      accent: '#2383e2',
      text: '#37352f'
    }
  },

  // ── Colores (7) ───────────────────────────────────────────────────────────
  {
    id: 'dracula',
    name: 'Drácula',
    description: 'Violeta nocturno vibrante con chispas neón pastel',
    mode: 'dark',
    category: 'colorful',
    fx: 'none',
    swatches: {
      ribbon: '#191a24',
      sidebar: '#21222c',
      editor: '#282a36',
      accent: '#bd93f9',
      text: '#f8f8f2',
      secondary: '#ff79c6'
    }
  },
  {
    id: 'espresso',
    name: 'Espresso Tostado',
    description: 'Cacao cálido y crema tostada con acento caramelo',
    mode: 'dark',
    category: 'colorful',
    fx: 'none',
    swatches: {
      ribbon: '#14100d',
      sidebar: '#1b1511',
      editor: '#221b16',
      accent: '#d98a4e',
      text: '#f2e8dc',
      secondary: '#eab308'
    }
  },
  {
    id: 'abyssal',
    name: 'Abisal Turquesa',
    description: 'Profundidad oceánica azul petróleo y turquesa vivo',
    mode: 'dark',
    category: 'colorful',
    fx: 'none',
    swatches: {
      ribbon: '#07131a',
      sidebar: '#0a1b24',
      editor: '#0e222e',
      accent: '#14b8a6',
      text: '#e0f2fe',
      secondary: '#38bdf8'
    }
  },
  {
    id: 'matcha',
    name: 'Matcha Cremoso',
    description: 'Verde té botánico suave sobre papel crema',
    mode: 'light',
    category: 'colorful',
    fx: 'none',
    swatches: {
      ribbon: '#e7ece2',
      sidebar: '#f1f5ec',
      editor: '#fafcf7',
      accent: '#4d7c4f',
      text: '#243127',
      secondary: '#65a30d'
    }
  },
  {
    id: 'sakura',
    name: 'Sakura Pastel',
    description: 'Rubor floral primaveral con tinta ciruela suave',
    mode: 'light',
    category: 'colorful',
    fx: 'none',
    swatches: {
      ribbon: '#f5e6eb',
      sidebar: '#fbf1f4',
      editor: '#fff9fb',
      accent: '#db2777',
      text: '#3a222b',
      secondary: '#f472b6'
    }
  },
  {
    id: 'lavender-mist',
    name: 'Niebla Lavanda',
    description: 'Lila etéreo luminoso con acento amatista',
    mode: 'light',
    category: 'colorful',
    fx: 'none',
    swatches: {
      ribbon: '#eae6f6',
      sidebar: '#f3f0fb',
      editor: '#fbfaff',
      accent: '#6d28d9',
      text: '#2a243d',
      secondary: '#8b5cf6'
    }
  },
  {
    id: 'terracotta',
    name: 'Terracota Sol',
    description: 'Arena mediterránea cálida y arcilla quemada',
    mode: 'light',
    category: 'colorful',
    fx: 'none',
    swatches: {
      ribbon: '#efe5da',
      sidebar: '#f7f0e8',
      editor: '#fdfaf6',
      accent: '#c25934',
      text: '#3d2b22',
      secondary: '#d97706'
    }
  },

  // ── Exóticos (7) ──────────────────────────────────────────────────────────
  {
    id: 'cyberpunk',
    name: 'Cyberpunk 2099',
    description: 'Cian eléctrico, magenta neón, HUD angular y scanlines',
    mode: 'dark',
    category: 'exotic',
    fx: 'cyberpunk',
    badge: 'Neón HUD',
    features: ['Bordes angulares', 'Glow cian', 'Esquinas HUD'],
    swatches: {
      ribbon: '#070610',
      sidebar: '#0d0a1c',
      editor: '#120e24',
      accent: '#00f0ff',
      text: '#eef6ff',
      secondary: '#ff2a85'
    }
  },
  {
    id: 'synthwave',
    name: 'Synthwave 84',
    description: 'Atardecer retro ochentero con horizonte y grilla láser',
    mode: 'dark',
    category: 'exotic',
    fx: 'synthwave',
    badge: 'Retro 84',
    features: ['Grilla 3D', 'Botones degradé', 'Títulos neón'],
    swatches: {
      ribbon: '#140b24',
      sidebar: '#1c1033',
      editor: '#241440',
      accent: '#ff4fd8',
      text: '#f7ebff',
      secondary: '#ff9e64'
    }
  },
  {
    id: 'matrix',
    name: 'Terminal Matrix',
    description: 'Tipografía monospace total, fósforo verde y lluvia binaria',
    mode: 'dark',
    category: 'exotic',
    fx: 'matrix',
    badge: 'CRT',
    features: ['UI Monospace', 'Bordes fósforo', 'Lluvia lateral'],
    swatches: {
      ribbon: '#020804',
      sidebar: '#051008',
      editor: '#07160b',
      accent: '#00ff66',
      text: '#b8ffd0',
      secondary: '#10b981'
    }
  },
  {
    id: 'aurora-glass',
    name: 'Aurora Cristal',
    description: 'Paneles translúcidos glassmorphism y cortinas boreales',
    mode: 'dark',
    category: 'exotic',
    fx: 'aurora',
    badge: 'Cristal',
    features: ['Glassmorphism', 'Auroras vivas', 'Bordes hielo'],
    swatches: {
      ribbon: '#080e19',
      sidebar: '#0e1626',
      editor: '#0c1424',
      accent: '#2dd4bf',
      text: '#ebf5ff',
      secondary: '#a78bfa'
    }
  },
  {
    id: 'sakura-zen',
    name: 'Sakura Zen',
    description: 'Encabezados serif editoriales y pétalos flotantes',
    mode: 'light',
    category: 'exotic',
    fx: 'zen-petals',
    badge: 'Pétalos',
    features: ['Títulos Serif', 'Citas florales', 'Pétalos suaves'],
    swatches: {
      ribbon: '#f2e4e8',
      sidebar: '#f8eef1',
      editor: '#fdf8fa',
      accent: '#e11d64',
      text: '#2c1d24',
      secondary: '#f472b6'
    }
  },
  {
    id: 'blueprint',
    name: 'Plano Técnico',
    description: 'Papel azul CAD con cuadrícula arquitectónica y miras',
    mode: 'dark',
    category: 'exotic',
    fx: 'blueprint',
    badge: 'CAD',
    features: ['Grilla CAD', 'Miras y ejes', 'Etiquetas mono'],
    swatches: {
      ribbon: '#091b34',
      sidebar: '#0d2445',
      editor: '#102c54',
      accent: '#38bdf8',
      text: '#f0f7ff',
      secondary: '#9ec5f0'
    }
  },
  {
    id: 'golden-noir',
    name: 'Art Déco Dorado',
    description: 'Obsidiana nocturna con oro cepillado y filigranas déco',
    mode: 'dark',
    category: 'exotic',
    fx: 'art-deco',
    badge: 'Lujo',
    features: ['Oro cepillado', 'Títulos Serif', 'Marcos Déco'],
    swatches: {
      ribbon: '#090806',
      sidebar: '#110f0c',
      editor: '#16130f',
      accent: '#d4af37',
      text: '#f5eee2',
      secondary: '#f59e0b'
    }
  },
  {
    id: 'roma',
    name: 'Roma',
    description: 'Piedra travertino oscura, bronce antiguo y textura de ruido en paneles y cards',
    mode: 'dark',
    category: 'exotic',
    fx: 'roma-grain',
    badge: 'Grano',
    features: ['Ruido en paneles', 'Textura en cards', 'Mármol & Bronce'],
    swatches: {
      ribbon: '#100e0c',
      sidebar: '#181512',
      editor: '#171412',
      accent: '#c89b54',
      text: '#f2ebe1',
      secondary: '#b85c38'
    }
  }
]

const COLOR_THEME_KEY = 'seven_note_color_theme'
const LEGACY_THEME_KEY = 'seven_note_theme'
const LAST_DARK_KEY = 'seven_note_last_dark_theme'
const LAST_LIGHT_KEY = 'seven_note_last_light_theme'
const THEME_EFFECTS_KEY = 'seven_note_theme_effects'
const CUSTOM_ACCENT_KEY = 'seven_note_custom_accent'
const CUSTOM_THEMES_KEY = 'seven_note_custom_themes_v1'
const THEME_OVERRIDES_KEY = 'seven_note_theme_color_overrides_v1'

export const THEME_CHANGED_EVENT = 'seven-note:theme-changed'

export interface ThemeChangeDetail {
  theme: AppThemeDefinition
  effectsEnabled: boolean
  customAccentId: string | null
}

function normalizeHexColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback
  const trimmed = value.trim()
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase()
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const h = trimmed.slice(1)
    return `#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`.toLowerCase()
  }
  return fallback
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = normalizeHexColor(hex, '#7c3aed').slice(1)
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function cssColorToHex(raw: string | null | undefined, fallback: string): string {
  if (!raw) return fallback
  const s = raw.trim()
  if (s.startsWith('#')) return normalizeHexColor(s, fallback)
  const m = s.match(/rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)/i)
  if (m) {
    const toHex = (n: number) =>
      Math.max(0, Math.min(255, Math.round(n)))
        .toString(16)
        .padStart(2, '0')
    return `#${toHex(parseFloat(m[1]))}${toHex(parseFloat(m[2]))}${toHex(parseFloat(m[3]))}`
  }
  return fallback
}

export function loadCustomThemes(): CustomThemeRecord[] {
  if (typeof localStorage === 'undefined') return []
  try {
    const raw = localStorage.getItem(CUSTOM_THEMES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item): item is CustomThemeRecord => Boolean(item && typeof item.id === 'string' && typeof item.name === 'string' && item.colors))
      .map((item) => ({
        id: item.id,
        name: item.name.trim() || 'Tema personalizado',
        description: item.description?.trim() || 'Tema creado por ti',
        mode: item.mode === 'light' ? 'light' : 'dark',
        fx: item.fx === 'roma-grain' ? 'roma-grain' : 'none',
        colors: {
          ribbon: normalizeHexColor(item.colors.ribbon, '#141414'),
          sidebar: normalizeHexColor(item.colors.sidebar, '#1b1b1b'),
          editor: normalizeHexColor(item.colors.editor, '#1e1e1e'),
          card: normalizeHexColor(item.colors.card, '#262626'),
          accent: normalizeHexColor(item.colors.accent, '#7c3aed'),
          text: normalizeHexColor(item.colors.text, '#ececec'),
          textMuted: normalizeHexColor(item.colors.textMuted, '#9a9a9a'),
          border: normalizeHexColor(item.colors.border, '#333333')
        }
      }))
  } catch {
    return []
  }
}

function persistCustomThemes(list: CustomThemeRecord[]): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(CUSTOM_THEMES_KEY, JSON.stringify(list))
  } catch {
    // ignore storage errors
  }
}

export function saveCustomTheme(record: CustomThemeRecord): CustomThemeRecord {
  const list = loadCustomThemes()
  const idx = list.findIndex((t) => t.id === record.id)
  if (idx >= 0) {
    list[idx] = record
  } else {
    list.push(record)
  }
  persistCustomThemes(list)
  return record
}

export function deleteCustomTheme(id: string): void {
  const list = loadCustomThemes().filter((t) => t.id !== id)
  persistCustomThemes(list)
  clearThemeColorOverrides(id)
}

function customRecordToDefinition(rec: CustomThemeRecord): AppThemeDefinition {
  return {
    id: rec.id,
    name: rec.name,
    description: rec.description || 'Tema personalizado creado por ti',
    mode: rec.mode,
    category: 'custom',
    fx: rec.fx,
    badge: rec.fx === 'roma-grain' ? 'Grano' : 'Propio',
    features: rec.fx === 'roma-grain' ? ['Ruido en paneles', 'Colores propios'] : ['Colores propios'],
    isCustom: true,
    customColors: rec.colors,
    swatches: {
      ribbon: rec.colors.ribbon,
      sidebar: rec.colors.sidebar,
      editor: rec.colors.editor,
      accent: rec.colors.accent,
      text: rec.colors.text
    }
  }
}

export function getAllThemes(): AppThemeDefinition[] {
  const customDefs = loadCustomThemes().map(customRecordToDefinition)
  return [...APP_THEMES, ...customDefs]
}

function loadAllThemeOverrides(): Record<string, Partial<ThemeColorSlots>> {
  if (typeof localStorage === 'undefined') return {}
  try {
    const raw = localStorage.getItem(THEME_OVERRIDES_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function getThemeColorOverrides(themeId: string): Partial<ThemeColorSlots> {
  return loadAllThemeOverrides()[themeId] || {}
}

export function setThemeColorOverrides(
  themeId: string,
  patch: Partial<ThemeColorSlots>
): Partial<ThemeColorSlots> {
  const all = loadAllThemeOverrides()
  const next: Partial<ThemeColorSlots> = { ...(all[themeId] || {}), ...patch }
  all[themeId] = next
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(THEME_OVERRIDES_KEY, JSON.stringify(all))
    } catch {
      // ignore storage errors
    }
  }
  return next
}

export function clearThemeColorOverrides(themeId: string): void {
  const all = loadAllThemeOverrides()
  if (themeId in all) {
    delete all[themeId]
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(THEME_OVERRIDES_KEY, JSON.stringify(all))
      } catch {
        // ignore storage errors
      }
    }
  }
}

export function readLiveThemeColorSlots(themeId: AppThemeId): ThemeColorSlots {
  const theme = getThemeById(themeId)
  const fallback: ThemeColorSlots = theme.customColors
    ? { ...theme.customColors }
    : {
        ribbon: theme.swatches.ribbon,
        sidebar: theme.swatches.sidebar,
        editor: theme.swatches.editor,
        card: theme.mode === 'dark' ? '#242426' : '#ffffff',
        accent: theme.swatches.accent,
        text: theme.swatches.text,
        textMuted: theme.mode === 'dark' ? '#9a9a9a' : '#707070',
        border: theme.mode === 'dark' ? '#323236' : '#dcdcdc'
      }

  if (typeof document !== 'undefined') {
    const cs = getComputedStyle(document.documentElement)
    fallback.ribbon = cssColorToHex(cs.getPropertyValue('--obsidian-ribbon-bg'), fallback.ribbon)
    fallback.sidebar = cssColorToHex(cs.getPropertyValue('--obsidian-sidebar-bg'), fallback.sidebar)
    fallback.editor = cssColorToHex(cs.getPropertyValue('--app-bg-primary'), fallback.editor)
    fallback.card = cssColorToHex(cs.getPropertyValue('--app-bg-overlay'), fallback.card)
    fallback.accent = cssColorToHex(cs.getPropertyValue('--app-accent'), fallback.accent)
    fallback.text = cssColorToHex(cs.getPropertyValue('--app-text-primary'), fallback.text)
    fallback.textMuted = cssColorToHex(cs.getPropertyValue('--app-text-muted'), fallback.textMuted)
    fallback.border = cssColorToHex(cs.getPropertyValue('--app-border-strong'), fallback.border)
  }

  const overrides = getThemeColorOverrides(themeId)
  return { ...fallback, ...overrides }
}

const OVERRIDABLE_CSS_VARS = [
  '--obsidian-ribbon-bg',
  '--obsidian-sidebar-bg',
  '--obsidian-editor-bg',
  '--app-bg-primary',
  '--app-bg-secondary',
  '--app-bg-tertiary',
  '--app-bg-overlay',
  '--app-bg-canvas',
  '--affine-background-code-block',
  '--app-text-primary',
  '--app-text-secondary',
  '--app-text-muted',
  '--app-border',
  '--app-border-strong',
  '--app-divider',
  '--app-hover',
  '--app-hover-filled',
  '--app-active',
  '--app-accent',
  '--app-accent-hover',
  '--app-accent-soft',
  '--prism-1',
  '--prism-2'
] as const

export function getThemeById(id: string | null | undefined): AppThemeDefinition {
  const all = getAllThemes()
  return all.find((t) => t.id === id) || APP_THEMES[0]
}

export function getInitialThemeId(): AppThemeId {
  if (typeof window === 'undefined') return 'obsidian'
  const saved = localStorage.getItem(COLOR_THEME_KEY)
  if (saved && getAllThemes().some((t) => t.id === saved)) {
    return saved as AppThemeId
  }
  const legacy = localStorage.getItem(LEGACY_THEME_KEY)
  if (legacy === 'light') return 'obsidian-light'
  return 'obsidian'
}

export function getToggledThemeId(currentId: AppThemeId): AppThemeId {
  const current = getThemeById(currentId)
  if (current.mode === 'dark') {
    const lastLight = localStorage.getItem(LAST_LIGHT_KEY) as AppThemeId | null
    if (lastLight && getThemeById(lastLight).mode === 'light') return lastLight
    return 'obsidian-light'
  }
  const lastDark = localStorage.getItem(LAST_DARK_KEY) as AppThemeId | null
  if (lastDark && getThemeById(lastDark).mode === 'dark') return lastDark
  return 'obsidian'
}

export function getThemeEffectsEnabled(): boolean {
  if (typeof localStorage === 'undefined') return true
  const raw = localStorage.getItem(THEME_EFFECTS_KEY)
  return raw !== 'false'
}

export function setThemeEffectsEnabled(enabled: boolean): void {
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(THEME_EFFECTS_KEY, enabled ? 'true' : 'false')
  }
}

export function getCustomAccentId(): string | null {
  if (typeof localStorage === 'undefined') return null
  const raw = localStorage.getItem(CUSTOM_ACCENT_KEY)
  if (!raw) return null
  return ACCENT_PRESETS.some((p) => p.id === raw) ? raw : null
}

export function setCustomAccentId(accentId: string | null): void {
  if (typeof localStorage === 'undefined') return
  if (accentId && ACCENT_PRESETS.some((p) => p.id === accentId)) {
    localStorage.setItem(CUSTOM_ACCENT_KEY, accentId)
  } else {
    localStorage.removeItem(CUSTOM_ACCENT_KEY)
  }
}

export function getRandomThemeId(currentId: AppThemeId): AppThemeId {
  const candidates = getAllThemes().filter((t) => t.id !== currentId)
  if (candidates.length === 0) return currentId
  const pick = candidates[Math.floor(Math.random() * candidates.length)]
  return pick.id
}

export function applyAppTheme(themeId: AppThemeId): AppThemeDefinition {
  const theme = getThemeById(themeId)
  const effectsEnabled = getThemeEffectsEnabled()
  const customAccentId = getCustomAccentId()
  const customAccent = customAccentId ? ACCENT_PRESETS.find((p) => p.id === customAccentId) || null : null
  const overrides = getThemeColorOverrides(theme.id)
  const mergedSlots: Partial<ThemeColorSlots> = theme.customColors
    ? { ...theme.customColors, ...overrides }
    : overrides

  if (typeof document !== 'undefined') {
    const root = document.documentElement
    root.setAttribute('data-color-theme', theme.isCustom ? (theme.mode === 'dark' ? 'obsidian' : 'obsidian-light') : theme.id)
    root.setAttribute('data-theme-fx', theme.fx)
    root.setAttribute('data-theme-effects', effectsEnabled ? 'on' : 'off')

    if (theme.mode === 'dark') {
      root.classList.add('dark')
      root.setAttribute('data-theme', 'dark')
    } else {
      root.classList.remove('dark')
      root.setAttribute('data-theme', 'light')
    }

    // Clear previous inline overrides before applying new theme's slots
    for (const v of OVERRIDABLE_CSS_VARS) {
      root.style.removeProperty(v)
    }

    if (mergedSlots.ribbon) {
      root.style.setProperty('--obsidian-ribbon-bg', mergedSlots.ribbon)
      root.style.setProperty('--app-bg-tertiary', mergedSlots.ribbon)
    }
    if (mergedSlots.sidebar) {
      root.style.setProperty('--obsidian-sidebar-bg', mergedSlots.sidebar)
      root.style.setProperty('--app-bg-secondary', mergedSlots.sidebar)
    }
    if (mergedSlots.editor) {
      root.style.setProperty('--app-bg-primary', mergedSlots.editor)
      root.style.setProperty('--obsidian-editor-bg', mergedSlots.editor)
      root.style.setProperty('--app-bg-canvas', mergedSlots.editor)
      root.style.setProperty('--affine-background-code-block', mergedSlots.sidebar || mergedSlots.editor)
    }
    if (mergedSlots.card) {
      root.style.setProperty('--app-bg-overlay', mergedSlots.card)
      root.style.setProperty('--app-hover-filled', mergedSlots.card)
    }
    if (mergedSlots.text) {
      root.style.setProperty('--app-text-primary', mergedSlots.text)
    }
    if (mergedSlots.textMuted) {
      root.style.setProperty('--app-text-muted', mergedSlots.textMuted)
      root.style.setProperty('--app-text-secondary', mergedSlots.textMuted)
    }
    if (mergedSlots.border) {
      root.style.setProperty('--app-border', hexToRgba(mergedSlots.border, theme.mode === 'dark' ? 0.35 : 0.45))
      root.style.setProperty('--app-border-strong', hexToRgba(mergedSlots.border, theme.mode === 'dark' ? 0.65 : 0.75))
      root.style.setProperty('--app-divider', hexToRgba(mergedSlots.border, theme.mode === 'dark' ? 0.25 : 0.35))
      root.style.setProperty('--app-hover', hexToRgba(mergedSlots.border, theme.mode === 'dark' ? 0.2 : 0.25))
    }

    // Accent: explicit slot override takes priority, then custom accent preset
    const effectiveAccent = mergedSlots.accent || customAccent?.color || null
    if (effectiveAccent) {
      root.style.setProperty('--app-accent', effectiveAccent)
      root.style.setProperty(
        '--app-accent-hover',
        mergedSlots.accent ? effectiveAccent : customAccent?.hover || effectiveAccent
      )
      root.style.setProperty(
        '--app-accent-soft',
        mergedSlots.accent ? hexToRgba(effectiveAccent, 0.18) : customAccent?.soft || hexToRgba(effectiveAccent, 0.18)
      )
      root.style.setProperty('--app-active', hexToRgba(effectiveAccent, 0.18))
      root.style.setProperty('--prism-1', effectiveAccent)
    }

    const metaTheme = document.querySelector('meta[name="theme-color"]')
    if (metaTheme) {
      metaTheme.setAttribute('content', mergedSlots.ribbon || theme.swatches.ribbon)
    }
  }

  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(COLOR_THEME_KEY, theme.id)
    localStorage.setItem(LEGACY_THEME_KEY, theme.mode)
    if (theme.mode === 'dark') {
      localStorage.setItem(LAST_DARK_KEY, theme.id)
    } else {
      localStorage.setItem(LAST_LIGHT_KEY, theme.id)
    }
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent<ThemeChangeDetail>(THEME_CHANGED_EVENT, {
        detail: { theme, effectsEnabled, customAccentId }
      })
    )
  }

  return theme
}

export function subscribeThemeChanges(listener: (detail: ThemeChangeDetail) => void): () => void {
  if (typeof window === 'undefined') return () => {}
  const handler = (e: Event) => {
    const detail = (e as CustomEvent<ThemeChangeDetail>).detail
    if (detail) listener(detail)
  }
  window.addEventListener(THEME_CHANGED_EVENT, handler)
  return () => window.removeEventListener(THEME_CHANGED_EVENT, handler)
}
