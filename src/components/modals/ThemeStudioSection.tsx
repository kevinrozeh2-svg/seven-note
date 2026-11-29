import React, { useEffect, useState } from 'react'
import {
  ArrowCounterClockwise,
  Check,
  FloppyDisk,
  Layout,
  Moon,
  Palette,
  Plus,
  Sparkle,
  Sun,
  TextT,
  Trash
} from '@phosphor-icons/react'
import {
  type AppThemeId,
  type CustomThemeRecord,
  type ThemeColorSlots,
  applyAppTheme,
  clearThemeColorOverrides,
  deleteCustomTheme,
  getThemeById,
  getThemeColorOverrides,
  readLiveThemeColorSlots,
  saveCustomTheme,
  setThemeColorOverrides
} from '../../lib/themes'
import { toast } from '../../lib/toast'

interface ThemeStudioSectionProps {
  themeId: AppThemeId
  onThemeChange: (id: AppThemeId) => void
  onThemesMutated: () => void
}

type SlotKey = keyof ThemeColorSlots

interface SlotMeta {
  key: SlotKey
  label: string
  hint: string
  group: 'surfaces' | 'content'
}

const COLOR_SLOT_META: SlotMeta[] = [
  { key: 'ribbon', label: 'Barra de iconos', hint: 'Franja izquierda', group: 'surfaces' },
  { key: 'sidebar', label: 'Menú y paneles', hint: 'Carpetas y lateral', group: 'surfaces' },
  { key: 'editor', label: 'Fondo principal', hint: 'Editor y lienzo', group: 'surfaces' },
  { key: 'card', label: 'Tarjetas y modales', hint: 'Cards y menús', group: 'surfaces' },
  { key: 'accent', label: 'Color de acento', hint: 'Botones y activos', group: 'content' },
  { key: 'text', label: 'Texto principal', hint: 'Títulos y notas', group: 'content' },
  { key: 'textMuted', label: 'Texto secundario', hint: 'Metadatos y guías', group: 'content' },
  { key: 'border', label: 'Bordes y líneas', hint: 'Contornos suaves', group: 'content' }
]

const QUICK_PALETTES: Array<{
  id: string
  name: string
  colors: ThemeColorSlots
}> = [
  {
    id: 'roma-bronze',
    name: 'Roma Bronce',
    colors: {
      ribbon: '#100e0c',
      sidebar: '#181512',
      editor: '#171412',
      card: '#241f1b',
      accent: '#c89b54',
      text: '#f2ebe1',
      textMuted: '#8a7d6c',
      border: '#d4b584'
    }
  },
  {
    id: 'obsidian-violet',
    name: 'Obsidiana',
    colors: {
      ribbon: '#141416',
      sidebar: '#1b1b1f',
      editor: '#1e1e22',
      card: '#27272c',
      accent: '#8b5cf6',
      text: '#ececef',
      textMuted: '#8e8e98',
      border: '#3f3f46'
    }
  },
  {
    id: 'midnight-ocean',
    name: 'Azul Noche',
    colors: {
      ribbon: '#090e17',
      sidebar: '#0f1726',
      editor: '#121c2e',
      card: '#19253b',
      accent: '#38bdf8',
      text: '#e8f1fb',
      textMuted: '#7c93b0',
      border: '#2d4466'
    }
  },
  {
    id: 'forest-sage',
    name: 'Bosque',
    colors: {
      ribbon: '#0d1310',
      sidebar: '#131b17',
      editor: '#17201b',
      card: '#202c26',
      accent: '#5fa882',
      text: '#e4ede7',
      textMuted: '#7e9688',
      border: '#344c3f'
    }
  },
  {
    id: 'paper-ivory',
    name: 'Marfil Claro',
    colors: {
      ribbon: '#ece7df',
      sidebar: '#f5f1ea',
      editor: '#fbf9f5',
      card: '#ffffff',
      accent: '#b85c38',
      text: '#231f1b',
      textMuted: '#7b7166',
      border: '#d6cdc0'
    }
  }
]

interface SlotColorPickerProps {
  meta: SlotMeta
  value: string
  highlighted: boolean
  onHover: (key: SlotKey | null) => void
  onChange: (hex: string) => void
}

const SlotColorPicker: React.FC<SlotColorPickerProps> = ({
  meta,
  value,
  highlighted,
  onHover,
  onChange
}) => {
  const [draft, setDraft] = useState(value)

  useEffect(() => {
    setDraft(value)
  }, [value])

  const commit = (raw: string) => {
    const trimmed = raw.trim()
    const clean = trimmed.startsWith('#') ? trimmed : `#${trimmed}`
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
    <div
      onMouseEnter={() => onHover(meta.key)}
      onMouseLeave={() => onHover(null)}
      className={`flex items-center gap-2.5 rounded-lg border p-2 transition-all duration-150 ${
        highlighted
          ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)]/40 ring-1 ring-[var(--app-accent)]/40'
          : 'border-[var(--app-border)] bg-[var(--app-bg-primary)]/75 hover:border-[var(--app-border-strong)]'
      }`}
    >
      <label
        className="relative w-8 h-8 rounded-lg border border-white/15 shrink-0 cursor-pointer overflow-hidden shadow-sm transition-transform hover:scale-105"
        style={{ backgroundColor: value }}
        title={`Elegir color para ${meta.label.toLowerCase()}`}
      >
        <input
          type="color"
          value={value}
          aria-label={`Color de ${meta.label}`}
          onChange={(e) => onChange(e.target.value)}
          className="sr-only"
        />
      </label>

      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-medium text-[var(--app-text-primary)] truncate leading-tight">
          {meta.label}
        </div>
        <div className="flex items-center gap-1.5 mt-0.5">
          <input
            type="text"
            value={draft}
            aria-label={`Hex de ${meta.label}`}
            maxLength={7}
            onChange={(e) => {
              const v = e.target.value
              setDraft(v)
              if (/^#?[0-9a-fA-F]{6}$/.test(v.trim())) {
                const clean = v.trim().startsWith('#') ? v.trim() : `#${v.trim()}`
                onChange(clean.toLowerCase())
              }
            }}
            onBlur={() => commit(draft)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commit(draft)
            }}
            className="w-[68px] h-5 px-1.5 rounded bg-[var(--app-bg-secondary)] border border-[var(--app-border)] text-[10px] font-mono text-[var(--app-text-primary)] uppercase focus:outline-none focus:border-[var(--app-accent)]"
          />
          <span className="text-[9.5px] text-[var(--app-text-muted)] truncate hidden sm:inline">
            {meta.hint}
          </span>
        </div>
      </div>
    </div>
  )
}

export const ThemeStudioSection: React.FC<ThemeStudioSectionProps> = ({
  themeId,
  onThemeChange,
  onThemesMutated
}) => {
  const activeTheme = getThemeById(themeId)
  const [slots, setSlots] = useState<ThemeColorSlots>(() => readLiveThemeColorSlots(themeId))
  const [hasOverrides, setHasOverrides] = useState<boolean>(
    () => Object.keys(getThemeColorOverrides(themeId)).length > 0
  )
  const [hoveredSlot, setHoveredSlot] = useState<SlotKey | null>(null)

  // Custom theme creation state
  const [isCreating, setIsCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [newMode, setNewMode] = useState<'dark' | 'light'>(activeTheme.mode)
  const [newGrain, setNewGrain] = useState<boolean>(activeTheme.fx === 'roma-grain')

  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      setSlots(readLiveThemeColorSlots(themeId))
      setHasOverrides(Object.keys(getThemeColorOverrides(themeId)).length > 0)
    })
    return () => cancelAnimationFrame(raf)
  }, [themeId])

  const applyMultipleSlots = (nextSlots: ThemeColorSlots) => {
    setSlots(nextSlots)
    if (activeTheme.isCustom) {
      saveCustomTheme({
        id: activeTheme.id,
        name: activeTheme.name,
        description: activeTheme.description,
        mode: activeTheme.mode,
        fx: activeTheme.fx === 'roma-grain' ? 'roma-grain' : 'none',
        colors: nextSlots
      })
      clearThemeColorOverrides(activeTheme.id)
      applyAppTheme(activeTheme.id)
      onThemesMutated()
    } else {
      setThemeColorOverrides(themeId, nextSlots)
      setHasOverrides(true)
      applyAppTheme(themeId)
    }
  }

  const handleSlotChange = (key: SlotKey, hex: string) => {
    const nextSlots: ThemeColorSlots = { ...slots, [key]: hex }
    setSlots(nextSlots)

    if (activeTheme.isCustom) {
      saveCustomTheme({
        id: activeTheme.id,
        name: activeTheme.name,
        description: activeTheme.description,
        mode: activeTheme.mode,
        fx: activeTheme.fx === 'roma-grain' ? 'roma-grain' : 'none',
        colors: nextSlots
      })
      clearThemeColorOverrides(activeTheme.id)
      applyAppTheme(activeTheme.id)
      onThemesMutated()
    } else {
      setThemeColorOverrides(themeId, { [key]: hex })
      setHasOverrides(true)
      applyAppTheme(themeId)
    }
  }

  const handleResetBuiltInColors = () => {
    clearThemeColorOverrides(themeId)
    applyAppTheme(themeId)
    setHasOverrides(false)
    requestAnimationFrame(() => {
      setSlots(readLiveThemeColorSlots(themeId))
    })
    toast.info(`Colores originales de "${activeTheme.name}" restablecidos`)
  }

  const handleToggleCustomMode = (mode: 'dark' | 'light') => {
    if (!activeTheme.isCustom) return
    saveCustomTheme({
      id: activeTheme.id,
      name: activeTheme.name,
      description: activeTheme.description,
      mode,
      fx: activeTheme.fx === 'roma-grain' ? 'roma-grain' : 'none',
      colors: slots
    })
    applyAppTheme(activeTheme.id)
    onThemesMutated()
  }

  const handleToggleCustomGrain = (enabled: boolean) => {
    if (!activeTheme.isCustom) return
    saveCustomTheme({
      id: activeTheme.id,
      name: activeTheme.name,
      description: activeTheme.description,
      mode: activeTheme.mode,
      fx: enabled ? 'roma-grain' : 'none',
      colors: slots
    })
    applyAppTheme(activeTheme.id)
    onThemesMutated()
  }

  const handleSaveAsNewTheme = () => {
    const trimmed = newName.trim()
    if (!trimmed) {
      toast.error('Escribe un nombre para tu tema')
      return
    }
    const id = `custom-${Date.now().toString(36)}`
    const record: CustomThemeRecord = {
      id,
      name: trimmed,
      description: newGrain
        ? 'Tema personalizado con efecto de ruido en paneles y cards'
        : 'Tema personalizado creado por ti',
      mode: newMode,
      fx: newGrain ? 'roma-grain' : 'none',
      colors: { ...slots }
    }
    saveCustomTheme(record)
    clearThemeColorOverrides(themeId)
    setIsCreating(false)
    setNewName('')
    onThemesMutated()
    onThemeChange(id)
    toast.success(`Tema "${trimmed}" creado y aplicado`)
  }

  const handleDeleteActiveCustomTheme = () => {
    if (!activeTheme.isCustom) return
    const deletedName = activeTheme.name
    deleteCustomTheme(activeTheme.id)
    onThemesMutated()
    onThemeChange('obsidian')
    toast.info(`Tema "${deletedName}" eliminado`)
  }

  const surfaceSlots = COLOR_SLOT_META.filter((s) => s.group === 'surfaces')
  const contentSlots = COLOR_SLOT_META.filter((s) => s.group === 'content')
  const activeHint = hoveredSlot
    ? COLOR_SLOT_META.find((s) => s.key === hoveredSlot)?.label
    : null

  const ringClass = (key: SlotKey) =>
    hoveredSlot === key
      ? 'ring-2 ring-[var(--app-accent)] ring-offset-1 ring-offset-transparent z-10'
      : ''

  return (
    <div className="space-y-4 p-4 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg-secondary)]">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-[13px] font-semibold text-[var(--app-text-primary)] flex items-center gap-1.5">
            <Palette size={15} className="text-[var(--app-accent)] shrink-0" />
            <span>Estudio de colores y temas propios</span>
          </h4>
          <p className="text-xs mt-0.5 text-[var(--app-text-muted)]">
            Pasa el cursor por cualquier color para ver qué zona cambia en{' '}
            <strong className="text-[var(--app-text-primary)]">{activeTheme.name}</strong>, o guarda tu paleta como un tema nuevo.
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!activeTheme.isCustom && hasOverrides && (
            <button
              type="button"
              onClick={handleResetBuiltInColors}
              className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-md bg-[var(--app-bg-primary)] border border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
              title="Restablecer colores originales de este tema"
            >
              <ArrowCounterClockwise size={12.5} />
              <span>Restablecer</span>
            </button>
          )}
          {activeTheme.isCustom && (
            <button
              type="button"
              onClick={handleDeleteActiveCustomTheme}
              className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-md bg-rose-500/10 border border-rose-500/30 text-rose-400 hover:bg-rose-500/20 transition cursor-pointer"
              title="Eliminar este tema personalizado"
            >
              <Trash size={12.5} />
              <span>Eliminar</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setIsCreating((prev) => !prev)
              setNewMode(activeTheme.mode)
              setNewGrain(activeTheme.fx === 'roma-grain')
              if (!newName) setNewName(`Mi ${activeTheme.name}`)
            }}
            className="inline-flex items-center gap-1 text-[11px] font-medium px-2.5 py-1 rounded-md bg-[var(--app-accent)] text-white hover:opacity-90 transition cursor-pointer"
          >
            <Plus size={12.5} weight="bold" />
            <span>Crear mi tema</span>
          </button>
        </div>
      </div>

      {/* Interactive Mini-App Map (visual guide of every color slot) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[10.5px]">
          <span className="font-medium text-[var(--app-text-secondary)]">
            Vista interactiva del tema
          </span>
          <span className="text-[var(--app-text-muted)]">
            {activeHint ? (
              <span className="text-[var(--app-accent)] font-medium">Editando: {activeHint}</span>
            ) : (
              'Pasa el cursor sobre un color o zona'
            )}
          </span>
        </div>

        <div
          className={`relative h-28 rounded-xl overflow-hidden flex border transition-all ${ringClass('border')}`}
          style={{ borderColor: slots.border, backgroundColor: slots.editor }}
        >
          {/* Mini Ribbon */}
          <div
            onMouseEnter={() => setHoveredSlot('ribbon')}
            onMouseLeave={() => setHoveredSlot(null)}
            className={`w-8 h-full flex flex-col items-center py-2.5 gap-2 border-r transition-all cursor-default ${ringClass('ribbon')}`}
            style={{ backgroundColor: slots.ribbon, borderColor: slots.border }}
            title="Barra de iconos"
          >
            <span className="w-3.5 h-3.5 rounded-md" style={{ backgroundColor: slots.accent }} />
            <span className="w-3 h-1.5 rounded-full opacity-55" style={{ backgroundColor: slots.textMuted }} />
            <span className="w-3 h-1.5 rounded-full opacity-40" style={{ backgroundColor: slots.textMuted }} />
          </div>

          {/* Mini Sidebar */}
          <div
            onMouseEnter={() => setHoveredSlot('sidebar')}
            onMouseLeave={() => setHoveredSlot(null)}
            className={`w-28 sm:w-32 h-full p-2.5 flex flex-col gap-1.5 border-r transition-all cursor-default ${ringClass('sidebar')}`}
            style={{ backgroundColor: slots.sidebar, borderColor: slots.border }}
            title="Menú y paneles"
          >
            <div className="h-2 w-14 rounded-full" style={{ backgroundColor: slots.text }} />
            <div
              className="mt-1 px-2 py-1 rounded-md text-[9.5px] font-medium truncate"
              style={{ backgroundColor: `${slots.accent}28`, color: slots.text }}
            >
              Nota activa
            </div>
            <div className="h-1.5 w-16 rounded-full opacity-70" style={{ backgroundColor: slots.textMuted }} />
            <div className="h-1.5 w-12 rounded-full opacity-50" style={{ backgroundColor: slots.textMuted }} />
          </div>

          {/* Mini Editor + Card */}
          <div
            onMouseEnter={() => setHoveredSlot('editor')}
            onMouseLeave={() => setHoveredSlot(null)}
            className={`flex-1 h-full p-3 flex flex-col justify-between transition-all cursor-default ${ringClass('editor')}`}
            style={{ backgroundColor: slots.editor }}
            title="Fondo principal"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="space-y-1">
                <div
                  onMouseEnter={(e) => {
                    e.stopPropagation()
                    setHoveredSlot('text')
                  }}
                  onMouseLeave={() => setHoveredSlot(null)}
                  className={`text-[11px] font-semibold leading-none rounded px-0.5 ${ringClass('text')}`}
                  style={{ color: slots.text }}
                >
                  Título de la nota
                </div>
                <div
                  onMouseEnter={(e) => {
                    e.stopPropagation()
                    setHoveredSlot('textMuted')
                  }}
                  onMouseLeave={() => setHoveredSlot(null)}
                  className={`text-[9.5px] leading-none rounded px-0.5 ${ringClass('textMuted')}`}
                  style={{ color: slots.textMuted }}
                >
                  Subtítulo y metadatos
                </div>
              </div>
              <span
                onMouseEnter={(e) => {
                  e.stopPropagation()
                  setHoveredSlot('accent')
                }}
                onMouseLeave={() => setHoveredSlot(null)}
                className={`px-2 py-0.5 rounded-md text-[9.5px] font-medium text-white shrink-0 ${ringClass('accent')}`}
                style={{ backgroundColor: slots.accent }}
              >
                Botón
              </span>
            </div>

            {/* Mini Card */}
            <div
              onMouseEnter={(e) => {
                e.stopPropagation()
                setHoveredSlot('card')
              }}
              onMouseLeave={() => setHoveredSlot(null)}
              className={`rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 transition-all ${ringClass('card')}`}
              style={{ backgroundColor: slots.card, borderColor: slots.border }}
              title="Tarjetas y modales"
            >
              <span className="text-[10px] font-medium truncate" style={{ color: slots.text }}>
                Tarjeta / Modal
              </span>
              <span className="text-[9px] truncate" style={{ color: slots.textMuted }}>
                Detalle
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Starter Palettes */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[10.5px] font-medium text-[var(--app-text-muted)] mr-0.5">
          Paletas rápidas:
        </span>
        {QUICK_PALETTES.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => applyMultipleSlots(p.colors)}
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-[var(--app-bg-primary)] border border-[var(--app-border)] hover:border-[var(--app-accent)]/60 text-[10.5px] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] transition cursor-pointer"
          >
            <span className="flex items-center -space-x-1">
              <span
                className="w-2.5 h-2.5 rounded-full border border-white/25"
                style={{ backgroundColor: p.colors.editor }}
              />
              <span
                className="w-2.5 h-2.5 rounded-full border border-white/25"
                style={{ backgroundColor: p.colors.card }}
              />
              <span
                className="w-2.5 h-2.5 rounded-full border border-white/25"
                style={{ backgroundColor: p.colors.accent }}
              />
            </span>
            <span>{p.name}</span>
          </button>
        ))}
      </div>

      {/* Inline New Custom Theme Creator Bar */}
      {isCreating && (
        <div className="rounded-lg border border-[var(--app-accent)]/40 bg-[var(--app-bg-primary)]/90 p-3 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Nombre del nuevo tema (ej. Roma Nocturno)"
              maxLength={36}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveAsNewTheme()
              }}
              className="flex-1 min-w-[180px] h-8 px-2.5 rounded-md bg-[var(--app-bg-secondary)] border border-[var(--app-border-strong)] text-xs text-[var(--app-text-primary)] placeholder:text-[var(--app-text-muted)] focus:outline-none focus:border-[var(--app-accent)]"
            />
            <div className="inline-flex items-center p-0.5 rounded-md bg-[var(--app-bg-secondary)] border border-[var(--app-border)]">
              <button
                type="button"
                onClick={() => setNewMode('dark')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium cursor-pointer transition ${
                  newMode === 'dark'
                    ? 'bg-[var(--app-accent)] text-white'
                    : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                }`}
              >
                <Moon size={12} />
                <span>Oscuro</span>
              </button>
              <button
                type="button"
                onClick={() => setNewMode('light')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium cursor-pointer transition ${
                  newMode === 'light'
                    ? 'bg-[var(--app-accent)] text-white'
                    : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                }`}
              >
                <Sun size={12} />
                <span>Claro</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2 text-[11px] text-[var(--app-text-secondary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={newGrain}
                onChange={(e) => setNewGrain(e.target.checked)}
                className="rounded accent-[var(--app-accent)] cursor-pointer"
              />
              <Sparkle size={12} className="text-[var(--app-accent)]" />
              <span>Incluir efecto de ruido Roma en paneles y cards</span>
            </label>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="px-2.5 py-1 rounded-md text-[11px] text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveAsNewTheme}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-md bg-[var(--app-accent)] text-white text-[11px] font-medium hover:opacity-90 transition cursor-pointer"
              >
                <FloppyDisk size={12.5} />
                <span>Guardar tema</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Extra controls when editing an active custom theme */}
      {activeTheme.isCustom && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg-primary)]/60 px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-[var(--app-text-secondary)]">Modo base:</span>
            <div className="inline-flex items-center p-0.5 rounded-md bg-[var(--app-bg-secondary)] border border-[var(--app-border)]">
              <button
                type="button"
                onClick={() => handleToggleCustomMode('dark')}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-medium cursor-pointer transition ${
                  activeTheme.mode === 'dark'
                    ? 'bg-[var(--app-accent)] text-white'
                    : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                }`}
              >
                <Moon size={11} />
                <span>Oscuro</span>
              </button>
              <button
                type="button"
                onClick={() => handleToggleCustomMode('light')}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-medium cursor-pointer transition ${
                  activeTheme.mode === 'light'
                    ? 'bg-[var(--app-accent)] text-white'
                    : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                }`}
              >
                <Sun size={11} />
                <span>Claro</span>
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleToggleCustomGrain(activeTheme.fx !== 'roma-grain')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium transition cursor-pointer ${
              activeTheme.fx === 'roma-grain'
                ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-text-primary)]'
                : 'border-[var(--app-border)] bg-[var(--app-bg-secondary)] text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
            }`}
          >
            {activeTheme.fx === 'roma-grain' && <Check size={11} weight="bold" />}
            <span>Ruido en paneles y cards</span>
          </button>
        </div>
      )}

      {/* Grouped Color Controls */}
      <div className="space-y-3">
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--app-text-secondary)]">
            <Layout size={13} className="text-[var(--app-accent)]" />
            <span>Superficies y fondos</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {surfaceSlots.map((slot) => (
              <SlotColorPicker
                key={slot.key}
                meta={slot}
                value={slots[slot.key]}
                highlighted={hoveredSlot === slot.key}
                onHover={setHoveredSlot}
                onChange={(hex) => handleSlotChange(slot.key, hex)}
              />
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--app-text-secondary)]">
            <TextT size={13} className="text-[var(--app-accent)]" />
            <span>Texto, acento y bordes</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {contentSlots.map((slot) => (
              <SlotColorPicker
                key={slot.key}
                meta={slot}
                value={slots[slot.key]}
                highlighted={hoveredSlot === slot.key}
                onHover={setHoveredSlot}
                onChange={(hex) => handleSlotChange(slot.key, hex)}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
