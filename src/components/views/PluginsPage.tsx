import { useState, useEffect } from 'react'
import {
  PuzzlePiece,
  Headphones,
  Tray,
  CheckCircle,
  ArrowRight
} from '@phosphor-icons/react'
import { PLUGIN_REGISTRY, type PluginId } from '../../lib/plugins'
import { usePluginsStore } from '../../store/usePluginsStore'
import {
  loadHomeWallpaperPrefs,
  subscribeHomeWallpaperPrefs,
  type HomeWallpaperPrefs
} from '../../lib/homeWallpapers'
import { AmbientGlowBackdrop } from '../ui/AmbientGlowBackdrop'

export interface PluginsPageProps {
  onOpenPlugin?: (id: PluginId) => void
  wallpaperHandledByShell?: boolean
}

const PRISM_GRADIENT =
  'linear-gradient(135deg, var(--prism-1) 0%, var(--prism-2) 60%, var(--prism-3) 100%)'

const PRISM_GLOW_SHADOW =
  '0 0 14px -2px color-mix(in srgb, var(--prism-1) 48%, transparent)'

const PRISM_CARD_STYLE: React.CSSProperties = {
  backgroundImage: 'var(--prism-sheen)',
  boxShadow: 'inset 0 1px 0 var(--prism-specular), 0 14px 40px -10px rgba(0, 0, 0, 0.28)'
}

const PRISM_RIM_STYLE: React.CSSProperties = {
  background:
    'linear-gradient(90deg, transparent, var(--prism-1) 24%, var(--prism-2) 50%, var(--prism-3) 76%, var(--prism-4) 90%, transparent)'
}

function PluginIcon({ id, active }: { id: PluginId; active: boolean }) {
  switch (id) {
    case 'focus-mode':
      return <Headphones size={20} weight={active ? 'fill' : 'regular'} />
    case 'quick-inbox':
      return <Tray size={20} weight={active ? 'fill' : 'regular'} />
  }
}

export function PluginsPage({
  onOpenPlugin,
  wallpaperHandledByShell = false
}: PluginsPageProps) {
  const enabledPlugins = usePluginsStore((s) => s.enabledPlugins)
  const togglePlugin = usePluginsStore((s) => s.togglePlugin)

  const [wallpaperPrefs, setWallpaperPrefs] = useState<HomeWallpaperPrefs>(() =>
    loadHomeWallpaperPrefs()
  )

  useEffect(() => {
    return subscribeHomeWallpaperPrefs(setWallpaperPrefs)
  }, [])

  const activeCount = PLUGIN_REGISTRY.filter((p) => enabledPlugins[p.id]).length

  return (
    <div
      className={`relative flex-1 flex flex-col h-full w-full overflow-hidden ${
        wallpaperHandledByShell ? 'bg-transparent' : 'bg-[var(--app-bg-primary)]'
      } text-[var(--app-text-primary)] select-none sn-view-enter`}
    >
      {wallpaperPrefs.showAmbientGlow && <AmbientGlowBackdrop variant="hero" />}

      <div className="relative z-10 flex-1 w-full overflow-y-auto overflow-x-hidden custom-scrollbar">
        <div className="max-w-3xl mx-auto px-6 py-8 md:px-10 md:py-10 space-y-6">
          {/* Page Header */}
          <header className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[var(--app-divider)]">
            <div className="space-y-1">
              <div className="flex items-center gap-3">
                <span
                  className="w-8 h-8 rounded-lg text-white flex items-center justify-center shrink-0 shadow-sm"
                  style={{ background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }}
                >
                  <PuzzlePiece size={17} weight="fill" />
                </span>
                <h1 className="text-lg sm:text-[21px] font-medium tracking-tight text-[var(--app-text-primary)]">
                  Plugins
                </h1>
              </div>
              <p className="text-xs text-[var(--app-text-secondary)]">
                Activa o desactiva módulos opcionales. Al activar un plugin, aparecerá su propio acceso directo en la barra lateral izquierda.
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs text-[var(--app-text-muted)] font-mono bg-[var(--app-bg-overlay)]/85 backdrop-blur-md border border-[var(--app-border-strong)] rounded-full px-3 py-1">
              <CheckCircle size={13} className="text-[var(--app-accent)]" />
              <span>
                {activeCount} / {PLUGIN_REGISTRY.length} activos
              </span>
            </div>
          </header>

          {/* Available Plugins List */}
          <div className="space-y-3">
            {PLUGIN_REGISTRY.map((plugin) => {
              const isEnabled = Boolean(enabledPlugins[plugin.id])
              return (
                <div
                  key={plugin.id}
                  className="sn-card relative rounded-2xl border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)]/90 backdrop-blur-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4 transition-colors"
                  style={PRISM_CARD_STYLE}
                >
                  {/* Top 1px Prism optical caustic rim */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-80"
                    style={PRISM_RIM_STYLE}
                  />

                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <span
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                        isEnabled
                          ? 'text-white shadow-sm'
                          : 'bg-black/[0.05] dark:bg-white/[0.06] text-[var(--app-text-secondary)]'
                      }`}
                      style={
                        isEnabled
                          ? { background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }
                          : undefined
                      }
                    >
                      <PluginIcon id={plugin.id} active={isEnabled} />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                          {plugin.name}
                        </h2>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/[0.05] dark:bg-white/[0.06] text-[var(--app-text-muted)]">
                          v{plugin.version}
                        </span>
                        <span
                          className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                            isEnabled
                              ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                              : 'bg-black/[0.05] dark:bg-white/[0.06] text-[var(--app-text-muted)]'
                          }`}
                        >
                          {isEnabled ? 'Activo en barra lateral' : 'Desactivado'}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--app-text-secondary)] mt-0.5">
                        {plugin.shortDescription}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {isEnabled && onOpenPlugin && (
                      <button
                        type="button"
                        onClick={() => onOpenPlugin(plugin.id)}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium bg-black/[0.06] dark:bg-white/[0.08] hover:bg-black/[0.1] dark:hover:bg-white/[0.14] text-[var(--app-text-primary)] transition cursor-pointer"
                      >
                        <span>Abrir</span>
                        <ArrowRight size={13} />
                      </button>
                    )}

                    <button
                      type="button"
                      role="switch"
                      aria-checked={isEnabled}
                      aria-label={
                        isEnabled ? `Desactivar ${plugin.name}` : `Activar ${plugin.name}`
                      }
                      onClick={() => togglePlugin(plugin.id)}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                        isEnabled ? 'bg-[var(--app-accent)]' : 'bg-[var(--app-border-strong)]'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
                          isEnabled ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
