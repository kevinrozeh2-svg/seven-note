import React, { useMemo, useState } from 'react'
import {
  ArrowCounterClockwise,
  ArrowsLeftRight,
  Check,
  Eyedropper,
  Image as ImageIcon,
  Prohibit,
  Shuffle
} from '@phosphor-icons/react'
import {
  CUSTOM_WALLPAPER_PALETTE_PRESETS,
  DEFAULT_HOME_WALLPAPER_PREFS,
  HOME_WALLPAPERS,
  getHomeWallpaperById,
  loadHomeWallpaperPrefs,
  pickRandomHomeWallpaper,
  saveHomeWallpaperPrefs,
  type HomeWallpaperCustomColors,
  type HomeWallpaperPrefs,
  type HomeWallpaperStyle
} from '../../lib/homeWallpapers'
import {
  HomeWallpaperBackdrop,
  HomeWallpaperSvgFilters,
  getHomeWallpaperFilterStyle,
  getThemeDuotoneHexColors,
  useLiveThemePalette
} from '../ui/HomeWallpaperBackdrop'
import { AmbientGlowBackdrop } from '../ui/AmbientGlowBackdrop'
import { toast } from '../../lib/toast'

const SETTINGS_FILTER_PREFIX = 'sn-settings-roma'

interface ColorChannelInputProps {
  label: string
  value: string
  onChange: (hex: string) => void
}

const ColorChannelInput: React.FC<ColorChannelInputProps> = ({ label, value, onChange }) => {
  const [draft, setDraft] = useState(value)

  React.useEffect(() => {
    setDraft(value)
  }, [value])

  const commitDraft = (raw: string) => {
    const clean = raw.trim().startsWith('#') ? raw.trim() : `#${raw.trim()}`
    if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
      onChange(clean.toLowerCase())
    } else if (/^#[0-9a-fA-F]{3}$/.test(clean)) {
      const h = clean.slice(1)
      onChange(`#${h[0]}${h[0]}${h[1]}${h[1]}${h[2]}${h[2]}`.toLowerCase())
    } else {
      setDraft(value)
    }
  }

  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg-primary)]/80 p-2">
      <span className="text-[10.5px] font-medium text-[var(--app-text-muted)]">{label}</span>
      <div className="flex items-center gap-2">
        <label
          className="relative w-7 h-7 rounded-md border border-[var(--app-border-strong)] shrink-0 cursor-pointer overflow-hidden shadow-xs"
          style={{ backgroundColor: value }}
          title={`Elegir color de ${label.toLowerCase()}`}
        >
          <input
            type="color"
            value={value}
            aria-label={`Color de ${label}`}
            onChange={(e) => onChange(e.target.value)}
            className="sr-only"
          />
        </label>
        <input
          type="text"
          value={draft}
          aria-label={`Código hexadecimal de ${label}`}
          maxLength={7}
          onChange={(e) => {
            const v = e.target.value
            setDraft(v)
            if (/^#?[0-9a-fA-F]{6}$/.test(v.trim())) {
              const clean = v.trim().startsWith('#') ? v.trim() : `#${v.trim()}`
              onChange(clean.toLowerCase())
            }
          }}
          onBlur={() => commitDraft(draft)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitDraft(draft)
          }}
          className="w-full min-w-0 h-7 px-2 rounded-md bg-[var(--app-bg-secondary)] border border-[var(--app-border)] text-[11px] font-mono text-[var(--app-text-primary)] uppercase focus:outline-none focus:border-[var(--app-accent)]"
        />
      </div>
    </div>
  )
}

interface ToggleRowProps {
  title: string
  description: string
  checked: boolean
  onChange: (next: boolean) => void
}

const ToggleRow: React.FC<ToggleRowProps> = ({ title, description, checked, onChange }) => (
  <div className="flex items-center justify-between gap-3 py-2 border-t border-[var(--app-divider)] first:border-t-0 first:pt-0">
    <div className="min-w-0">
      <div className="text-xs font-medium text-[var(--app-text-primary)]">{title}</div>
      <div className="text-[11px] text-[var(--app-text-muted)]">{description}</div>
    </div>
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={title}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition cursor-pointer ${
        checked
          ? 'bg-[var(--app-accent)] border-[var(--app-accent)]'
          : 'bg-[var(--app-bg-primary)] border-[var(--app-border-strong)]'
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition ${
          checked ? 'translate-x-4' : 'translate-x-0.5'
        }`}
      />
    </button>
  </div>
)

export const HomeWallpaperSettingsSection: React.FC = () => {
  const [prefs, setPrefs] = useState<HomeWallpaperPrefs>(() => loadHomeWallpaperPrefs())
  const [previewRandom] = useState(() => pickRandomHomeWallpaper())
  const palette = useLiveThemePalette()

  const updatePrefs = (patch: Partial<HomeWallpaperPrefs>) => {
    setPrefs((prev) => {
      const next: HomeWallpaperPrefs = { ...prev, ...patch }
      saveHomeWallpaperPrefs(next)
      return next
    })
  }

  const updateCustomColors = (patch: Partial<HomeWallpaperCustomColors>) => {
    setPrefs((prev) => {
      const next: HomeWallpaperPrefs = {
        ...prev,
        style: 'custom',
        customColors: { ...prev.customColors, ...patch }
      }
      saveHomeWallpaperPrefs(next)
      return next
    })
  }

  const previewWallpaper = useMemo(() => {
    if (prefs.wallpaperId === 'none') return null
    if (prefs.wallpaperId === 'random') return previewRandom
    return getHomeWallpaperById(prefs.wallpaperId)
  }, [prefs.wallpaperId, previewRandom])

  const handleCopyFromTheme = () => {
    const themeHex = getThemeDuotoneHexColors()
    updatePrefs({ style: 'custom', customColors: themeHex })
    toast.info('Colores copiados desde el tema activo')
  }

  const handleSwapCustomColors = () => {
    updateCustomColors({
      shadow: prefs.customColors.highlight,
      highlight: prefs.customColors.shadow
    })
  }

  const handlePickRandomNow = () => {
    const picked = pickRandomHomeWallpaper(previewWallpaper?.id)
    updatePrefs({ wallpaperId: picked.id })
  }

  const handleReset = () => {
    setPrefs(DEFAULT_HOME_WALLPAPER_PREFS)
    saveHomeWallpaperPrefs(DEFAULT_HOME_WALLPAPER_PREFS)
    toast.info('Ajustes del fondo de inicio restablecidos')
  }

  return (
    <div className="space-y-4 p-4 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg-secondary)]">
      {/* Independent SVG filter definitions for the Settings live preview & thumbnail grid */}
      <HomeWallpaperSvgFilters
        prefs={prefs}
        palette={palette}
        filterIdPrefix={SETTINGS_FILTER_PREFIX}
      />

      {/* Section Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-[13px] font-semibold text-[var(--app-text-primary)] flex items-center gap-1.5">
            <ImageIcon size={15} className="text-[var(--app-accent)] shrink-0" />
            <span>Fondo de pantalla de inicio · Antigua Roma</span>
          </h4>
          <p className="text-xs mt-0.5 text-[var(--app-text-muted)]">
            Elige una obra clásica, adapta sus colores al tema o define tonos exactos y controla degradados.
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handlePickRandomNow}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-1 rounded-md bg-[var(--app-bg-primary)] border border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:border-[var(--app-border-strong)] hover:bg-[var(--app-hover)] transition cursor-pointer"
            title="Elegir una obra aleatoria"
          >
            <Shuffle size={12.5} />
            <span>Sorpréndeme</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-1 rounded-md bg-[var(--app-bg-primary)] border border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
            title="Restablecer ajustes de fondo"
          >
            <ArrowCounterClockwise size={12.5} />
            <span>Restablecer</span>
          </button>
        </div>
      </div>

      {/* Live Preview Banner */}
      <div className="relative w-full h-36 sm:h-40 rounded-xl overflow-hidden border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] flex">
        <HomeWallpaperBackdrop
          wallpaper={previewWallpaper}
          prefs={prefs}
          filterIdPrefix={`${SETTINGS_FILTER_PREFIX}-preview`}
        />
        {prefs.showAmbientGlow && <AmbientGlowBackdrop variant="hero" />}
        {prefs.noiseIntensity > 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-20 mix-blend-overlay"
            style={{
              opacity: Number(((prefs.noiseIntensity / 100) * 0.22).toFixed(3)),
              backgroundImage: 'url(/noise.avif)',
              backgroundRepeat: 'repeat',
              backgroundSize: '165px 165px'
            }}
          />
        )}

        {/* Mini Ribbon + Sidebar mock on the left to preview translucent menus & full-app wallpaper */}
        <div className="relative z-10 h-full flex shrink-0 pointer-events-none">
          <div
            className="w-5 h-full border-r border-[var(--app-border)] flex flex-col items-center py-2.5 gap-1.5 transition-all duration-200"
            style={{
              backgroundColor: prefs.translucentMenus
                ? `color-mix(in srgb, var(--obsidian-ribbon-bg) ${prefs.menuOpacity}%, transparent)`
                : 'var(--obsidian-ribbon-bg)',
              backdropFilter: prefs.translucentMenus ? 'blur(14px)' : undefined
            }}
          >
            <div className="w-2.5 h-2.5 rounded-sm bg-[var(--app-accent)]/85" />
            <div className="w-2.5 h-2 rounded-xs bg-[var(--app-text-muted)]/35" />
            <div className="w-2.5 h-2 rounded-xs bg-[var(--app-text-muted)]/25" />
          </div>
          <div
            className="w-20 sm:w-24 h-full border-r border-[var(--app-border)] p-2 flex flex-col gap-1.5 transition-all duration-200"
            style={{
              backgroundColor: prefs.translucentMenus
                ? `color-mix(in srgb, var(--obsidian-sidebar-bg) ${prefs.menuOpacity}%, transparent)`
                : 'var(--obsidian-sidebar-bg)',
              backdropFilter: prefs.translucentMenus ? 'blur(16px)' : undefined
            }}
          >
            <div className="h-2 w-12 rounded-full bg-[var(--app-text-primary)]/40" />
            <div className="h-3.5 w-full rounded bg-[var(--app-bg-overlay)]/65 border border-[var(--app-border)]" />
            <div className="h-2 w-14 rounded-full bg-[var(--app-text-muted)]/35 mt-1" />
            <div className="h-2 w-10 rounded-full bg-[var(--app-text-muted)]/25" />
            <div className="h-2 w-12 rounded-full bg-[var(--app-text-muted)]/25" />
          </div>
        </div>

        {/* Mini Home UI mock inside preview to verify contrast & aesthetics */}
        <div className="relative z-10 flex-1 min-w-0 h-full p-3 flex flex-col justify-between pointer-events-none">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--app-bg-overlay)]/85 backdrop-blur-md border border-[var(--app-border-strong)] text-[10.5px] font-medium text-[var(--app-text-primary)] truncate">
              <span>Vista previa</span>
              <span className="text-[var(--app-text-muted)]">·</span>
              <span className="text-[var(--app-accent)] truncate">
                {prefs.wallpaperId === 'none'
                  ? 'Sin fondo'
                  : prefs.wallpaperId === 'random'
                  ? `Aleatorio (${previewWallpaper?.name || ''})`
                  : previewWallpaper?.name || 'Antigua Roma'}
              </span>
            </div>
            <span className="px-2 py-0.5 rounded-md bg-[var(--app-bg-overlay)]/80 border border-[var(--app-border)] text-[10px] font-mono text-[var(--app-text-secondary)] tabular-nums shrink-0">
              {prefs.wallpaperId === 'none' ? 'OFF' : `${prefs.opacity}%`}
            </span>
          </div>

          <div className="w-40 sm:w-44 rounded-lg bg-[var(--app-bg-overlay)]/88 backdrop-blur-md border border-[var(--app-border-strong)] p-2 space-y-1.5 shadow-sm">
            <div className="h-2 w-20 rounded-full bg-[var(--app-text-primary)]/40" />
            <div className="grid grid-cols-3 gap-1">
              <div className="h-5 rounded bg-[var(--app-bg-secondary)]/85 border border-[var(--app-border)]" />
              <div className="h-5 rounded bg-[var(--app-bg-secondary)]/85 border border-[var(--app-border)]" />
              <div className="h-5 rounded bg-[var(--app-bg-secondary)]/85 border border-[var(--app-border)]" />
            </div>
          </div>
        </div>
      </div>

      {/* Mode Quick Actions (Ninguno / Aleatorio) + Gallery */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-[var(--app-text-primary)]">
            Colección Antigua Roma ({HOME_WALLPAPERS.length})
          </span>
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              aria-pressed={prefs.wallpaperId === 'random'}
              onClick={() => updatePrefs({ wallpaperId: 'random' })}
              className={`h-6 px-2.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1 border transition cursor-pointer ${
                prefs.wallpaperId === 'random'
                  ? 'bg-[var(--app-accent-soft)] border-[var(--app-accent)]/50 text-[var(--app-accent)]'
                  : 'bg-[var(--app-bg-primary)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
              }`}
              title="Cambia de obra automáticamente cada vez que abres Inicio"
            >
              <Shuffle size={11.5} />
              <span>Aleatorio</span>
            </button>
            <button
              type="button"
              aria-pressed={prefs.wallpaperId === 'none'}
              onClick={() => updatePrefs({ wallpaperId: 'none' })}
              className={`h-6 px-2.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1 border transition cursor-pointer ${
                prefs.wallpaperId === 'none'
                  ? 'bg-[var(--app-accent-soft)] border-[var(--app-accent)]/50 text-[var(--app-accent)]'
                  : 'bg-[var(--app-bg-primary)] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
              }`}
            >
              <Prohibit size={11.5} />
              <span>Sin fondo</span>
            </button>
          </div>
        </div>

        {/* 4-column Thumbnail Grid */}
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-[216px] overflow-y-auto pr-1 custom-scrollbar">
          {HOME_WALLPAPERS.map((item) => {
            const isSelected = prefs.wallpaperId === item.id
            const thumbFilter = getHomeWallpaperFilterStyle(
              item,
              prefs,
              palette.isDark,
              SETTINGS_FILTER_PREFIX
            )
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={isSelected}
                onClick={() => updatePrefs({ wallpaperId: item.id })}
                title={item.name}
                className={`group relative aspect-[16/10] rounded-lg overflow-hidden border transition cursor-pointer bg-[var(--app-bg-primary)] ${
                  isSelected
                    ? 'border-[var(--app-accent)] ring-1 ring-[var(--app-accent)]'
                    : 'border-[var(--app-border)] hover:border-[var(--app-accent)]/55'
                }`}
              >
                <img
                  src={item.thumb}
                  alt={item.name}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  style={{
                    objectPosition: item.objectPosition,
                    filter: thumbFilter
                  }}
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent px-1.5 pt-3 pb-1 text-left">
                  <span className="block text-[9.5px] font-medium leading-tight text-white/95 truncate">
                    {item.name}
                  </span>
                </div>
                {isSelected && (
                  <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[var(--app-accent)] text-white flex items-center justify-center shadow-sm">
                    <Check size={9.5} weight="bold" />
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Color Mode Selector */}
      <div className="border-t border-[var(--app-divider)] pt-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h5 className="text-xs font-semibold text-[var(--app-text-primary)]">
              Estilo de color del fondo
            </h5>
            <p className="text-[11px] text-[var(--app-text-muted)]">
              Adapta la obra al tema activo, elige tus colores exactos o conserva el original.
            </p>
          </div>
          <div className="inline-flex items-center p-0.5 rounded-lg bg-[var(--app-bg-primary)] border border-[var(--app-border)]">
            {(
              [
                { id: 'theme', label: 'Del tema' },
                { id: 'custom', label: 'Personalizado' },
                { id: 'original', label: 'Original' }
              ] as { id: HomeWallpaperStyle; label: string }[]
            ).map((opt) => {
              const active = prefs.style === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updatePrefs({ style: opt.id })}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
                    active
                      ? 'bg-[var(--app-accent)] text-white shadow-xs'
                      : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Exact Custom Colors Panel */}
        {prefs.style === 'custom' && (
          <div className="space-y-2.5 p-3 rounded-lg bg-[var(--app-bg-primary)]/55 border border-[var(--app-border)]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[var(--app-text-primary)]">
                Paleta tritono exacta
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyFromTheme}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-medium bg-[var(--app-bg-secondary)] border border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
                  title="Rellenar con los colores calculados del tema actual"
                >
                  <Eyedropper size={11.5} />
                  <span>Copiar del tema</span>
                </button>
                <button
                  type="button"
                  onClick={handleSwapCustomColors}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10.5px] font-medium bg-[var(--app-bg-secondary)] border border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
                  title="Intercambiar color de sombras y luces"
                >
                  <ArrowsLeftRight size={11.5} />
                  <span>Intercambiar</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <ColorChannelInput
                label="Sombras / Fondo"
                value={prefs.customColors.shadow}
                onChange={(shadow) => updateCustomColors({ shadow })}
              />
              <ColorChannelInput
                label="Medios tonos"
                value={prefs.customColors.midtone}
                onChange={(midtone) => updateCustomColors({ midtone })}
              />
              <ColorChannelInput
                label="Luces / Tramado"
                value={prefs.customColors.highlight}
                onChange={(highlight) => updateCustomColors({ highlight })}
              />
            </div>

            {/* Curated Quick Palettes */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[10.5px] text-[var(--app-text-muted)] mr-1">
                Presets:
              </span>
              {CUSTOM_WALLPAPER_PALETTE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => updateCustomColors(preset.colors)}
                  className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-[var(--app-bg-secondary)] border border-[var(--app-border)] hover:border-[var(--app-accent)]/50 text-[10.5px] font-medium text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] transition cursor-pointer"
                >
                  <span className="inline-flex -space-x-1">
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/25"
                      style={{ backgroundColor: preset.colors.shadow }}
                    />
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/25"
                      style={{ backgroundColor: preset.colors.midtone }}
                    />
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/25"
                      style={{ backgroundColor: preset.colors.highlight }}
                    />
                  </span>
                  <span>{preset.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Exact Opacity Slider */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="sn-wallpaper-opacity"
              className="text-xs font-medium text-[var(--app-text-primary)]"
            >
              Opacidad del fondo
            </label>
            <span className="text-[11px] font-mono tabular-nums text-[var(--app-text-secondary)]">
              {prefs.opacity}%
            </span>
          </div>
          <input
            id="sn-wallpaper-opacity"
            type="range"
            min={10}
            max={100}
            step={2}
            value={prefs.opacity}
            onChange={(e) => updatePrefs({ opacity: Number(e.target.value) })}
            className="w-full accent-[var(--app-accent)] cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-[var(--app-text-muted)]">
            <span>Sutil (10%)</span>
            <span>Equilibrado (50%)</span>
            <span>Nítido (100%)</span>
          </div>
        </div>
      </div>

      {/* Gradients & Visual Effects Toggles */}
      <div className="border-t border-[var(--app-divider)] pt-3">
        <ToggleRow
          title="El fondo abarca toda la aplicación"
          description="Extiende el fondo elegido detrás de los menús laterales y de todas las vistas (Inicio, notas, documentos, almanaque y plantillas)."
          checked={prefs.fullAppBackground}
          onChange={(fullAppBackground) => updatePrefs({ fullAppBackground })}
        />
        <ToggleRow
          title="Menús laterales translúcidos"
          description="Vuelve semitransparentes con efecto cristal la barra lateral, el menú de carpetas y la barra superior para dejar pasar el fondo."
          checked={prefs.translucentMenus}
          onChange={(translucentMenus) => updatePrefs({ translucentMenus })}
        />
        {prefs.translucentMenus && (
          <div className="pb-2.5 pt-1 pl-1 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="sn-menu-opacity"
                className="text-[11.5px] font-medium text-[var(--app-text-secondary)]"
              >
                Opacidad de los menús
              </label>
              <span className="text-[11px] font-mono tabular-nums text-[var(--app-text-secondary)]">
                {prefs.menuOpacity}%
              </span>
            </div>
            <input
              id="sn-menu-opacity"
              type="range"
              min={10}
              max={95}
              step={1}
              value={prefs.menuOpacity}
              onChange={(e) => updatePrefs({ menuOpacity: Number(e.target.value) })}
              className="w-full accent-[var(--app-accent)] cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-[var(--app-text-muted)]">
              <span>Muy cristal (10%)</span>
              <span>Equilibrado (55%)</span>
              <span>Casi sólido (95%)</span>
            </div>
          </div>
        )}
        <ToggleRow
          title="Degradado / viñeta sobre el fondo"
          description="Suaviza los bordes y oscurece o aclara ligeramente detrás de las tarjetas. Desactívalo para ver la obra limpia sin degradados."
          checked={prefs.showVignette}
          onChange={(showVignette) => updatePrefs({ showVignette })}
        />
        <ToggleRow
          title="Resplandor prismático en Inicio"
          description="Muestra u oculta el degradado luminoso de colores en la parte superior e inferior de la pantalla de inicio."
          checked={prefs.showAmbientGlow}
          onChange={(showAmbientGlow) => updatePrefs({ showAmbientGlow })}
        />
        <ToggleRow
          title="Textura de grano editorial"
          description="Añade un micro-grano sutil para integrar el tramado halftone con la interfaz."
          checked={prefs.showGrain}
          onChange={(showGrain) => updatePrefs({ showGrain })}
        />
        <div className="py-2.5 border-t border-[var(--app-divider)] space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <label
                htmlFor="sn-noise-intensity"
                className="text-xs font-medium text-[var(--app-text-primary)] block"
              >
                Ruido fotográfico (cards, menús y fondos)
              </label>
              <span className="text-[11px] text-[var(--app-text-muted)] block">
                Añade grano analógico regulable a las tarjetas, barras laterales y fondos de toda la app.
              </span>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-[var(--app-text-secondary)] shrink-0">
              {prefs.noiseIntensity === 0 ? 'OFF' : `${prefs.noiseIntensity}%`}
            </span>
          </div>
          <input
            id="sn-noise-intensity"
            type="range"
            min={0}
            max={100}
            step={2}
            value={prefs.noiseIntensity}
            onChange={(e) => updatePrefs({ noiseIntensity: Number(e.target.value) })}
            className="w-full accent-[var(--app-accent)] cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-[var(--app-text-muted)]">
            <span>Sin ruido (0%)</span>
            <span>Sutil (40%)</span>
            <span>Intenso (100%)</span>
          </div>
        </div>
        <ToggleRow
          title="Invertir luces y sombras"
          description="Invierte el contraste tonal del fondo (útil para alternar fondos claros y oscuros)."
          checked={prefs.invertColors}
          onChange={(invertColors) => updatePrefs({ invertColors })}
        />
      </div>
    </div>
  )
}
