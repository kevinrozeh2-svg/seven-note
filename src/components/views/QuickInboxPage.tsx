import { useState, useEffect, useMemo } from 'react'
import {
  Tray,
  Lock,
  Lightbulb,
  LinkSimple,
  CheckSquare,
  Square,
  PushPin,
  Trash,
  FileText,
  Kanban,
  Plus,
  ArrowSquareOut,
  MagnifyingGlass,
  X,
  Palette,
  Check
} from '@phosphor-icons/react'
import {
  INBOX_COLORS,
  deriveTitleFromContent,
  extractUrls,
  getInboxColorStyle,
  loadQuickInboxItems,
  saveQuickInboxItems,
  subscribeQuickInbox,
  type QuickInboxColor,
  type QuickInboxItem,
  type QuickInboxKind
} from '../../lib/quickInboxStorage'
import {
  loadHomeWallpaperPrefs,
  subscribeHomeWallpaperPrefs,
  type HomeWallpaperPrefs
} from '../../lib/homeWallpapers'
import { AmbientGlowBackdrop } from '../ui/AmbientGlowBackdrop'
import { toast } from '../../lib/toast'

export interface QuickInboxPageProps {
  userKey: string
  userDisplayName?: string
  onConvertToNote: (item: QuickInboxItem) => Promise<void> | void
  onConvertToCanvas: (item: QuickInboxItem) => Promise<void> | void
  wallpaperHandledByShell?: boolean
}

type InboxFilter = 'all' | QuickInboxKind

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

function formatShortTime(ts: number): string {
  const diffMin = Math.floor((Date.now() - ts) / 60000)
  if (diffMin < 1) return 'ahora'
  if (diffMin < 60) return `hace ${diffMin}m`
  const diffHours = Math.floor(diffMin / 60)
  if (diffHours < 24) return `hace ${diffHours}h`
  return new Date(ts).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
}

function KindBadgeIcon({ kind, size = 12 }: { kind: QuickInboxKind; size?: number }) {
  switch (kind) {
    case 'idea':
      return <Lightbulb size={size} weight="fill" className="shrink-0" />
    case 'link':
      return <LinkSimple size={size} weight="bold" className="shrink-0" />
    case 'todo':
      return <CheckSquare size={size} weight="fill" className="shrink-0" />
  }
}

export function QuickInboxPage({
  userKey,
  userDisplayName,
  onConvertToNote,
  onConvertToCanvas,
  wallpaperHandledByShell = false
}: QuickInboxPageProps) {
  const [items, setItems] = useState<QuickInboxItem[]>(() => loadQuickInboxItems(userKey))
  const [draft, setDraft] = useState('')
  const [draftKind, setDraftKind] = useState<QuickInboxKind>('idea')
  const [kindManuallyPicked, setKindManuallyPicked] = useState(false)
  const [draftColor, setDraftColor] = useState<QuickInboxColor>('yellow')
  const [filter, setFilter] = useState<InboxFilter>('all')
  const [search, setSearch] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editingText, setEditingText] = useState('')
  const [colorPickerId, setColorPickerId] = useState<string | null>(null)

  // Ambient glow matching HomePage
  const [wallpaperPrefs, setWallpaperPrefs] = useState<HomeWallpaperPrefs>(() =>
    loadHomeWallpaperPrefs()
  )

  useEffect(() => {
    return subscribeHomeWallpaperPrefs(setWallpaperPrefs)
  }, [])

  useEffect(() => {
    return subscribeQuickInbox(userKey, (nextItems) => {
      setItems(nextItems)
    })
  }, [userKey])

  const commitItems = (next: QuickInboxItem[]) => {
    setItems(next)
    saveQuickInboxItems(userKey, next)
  }

  const handleDraftChange = (value: string) => {
    setDraft(value)
    if (!kindManuallyPicked) {
      if (extractUrls(value).length > 0) {
        setDraftKind('link')
      } else if (/^(\[\s?\]|-\s|•\s)/.test(value.trim())) {
        setDraftKind('todo')
      } else {
        setDraftKind('idea')
      }
    }
  }

  const handleAddItem = () => {
    const clean = draft.trim()
    if (!clean) return
    const now = Date.now()
    const newItem: QuickInboxItem = {
      id: `qi-${now}-${Math.random().toString(36).slice(2, 7)}`,
      content: clean,
      kind: draftKind,
      color: draftColor,
      pinned: false,
      completed: false,
      createdAt: now,
      updatedAt: now
    }
    commitItems([newItem, ...items])
    setDraft('')
    setKindManuallyPicked(false)
    setDraftKind('idea')
  }

  const handleDelete = (id: string) => {
    commitItems(items.filter((i) => i.id !== id))
  }

  const handleTogglePin = (id: string) => {
    commitItems(
      items.map((i) => (i.id === id ? { ...i, pinned: !i.pinned, updatedAt: Date.now() } : i))
    )
  }

  const handleToggleComplete = (id: string) => {
    commitItems(
      items.map((i) =>
        i.id === id ? { ...i, completed: !i.completed, updatedAt: Date.now() } : i
      )
    )
  }

  const handleChangeColor = (id: string, color: QuickInboxColor) => {
    commitItems(
      items.map((i) => (i.id === id ? { ...i, color, updatedAt: Date.now() } : i))
    )
    setColorPickerId(null)
  }

  const handleSaveEdit = (id: string) => {
    const clean = editingText.trim()
    if (!clean) {
      setEditingId(null)
      return
    }
    commitItems(
      items.map((i) => (i.id === id ? { ...i, content: clean, updatedAt: Date.now() } : i))
    )
    setEditingId(null)
  }

  const handleConvert = async (item: QuickInboxItem, target: 'note' | 'canvas') => {
    if (target === 'note') {
      await onConvertToNote(item)
      toast.success(`"${deriveTitleFromContent(item.content)}" creada como nota privada`)
    } else {
      await onConvertToCanvas(item)
      toast.success(`"${deriveTitleFromContent(item.content)}" enviada a un lienzo privado`)
    }
  }

  const counts = useMemo(() => {
    return {
      all: items.length,
      idea: items.filter((i) => i.kind === 'idea').length,
      link: items.filter((i) => i.kind === 'link').length,
      todo: items.filter((i) => i.kind === 'todo').length
    }
  }, [items])

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase()
    return [...items]
      .filter((item) => {
        if (filter !== 'all' && item.kind !== filter) return false
        if (q && !item.content.toLowerCase().includes(q)) return false
        return true
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
        if (a.completed !== b.completed) return a.completed ? 1 : -1
        return b.createdAt - a.createdAt
      })
  }, [items, filter, search])

  return (
    <div
      className={`relative flex-1 flex flex-col h-full w-full overflow-hidden ${
        wallpaperHandledByShell ? 'bg-transparent' : 'bg-[var(--app-bg-primary)]'
      } text-[var(--app-text-primary)] select-none sn-view-enter`}
    >
      {wallpaperPrefs.showAmbientGlow && <AmbientGlowBackdrop variant="hero" />}

      <div className="relative z-10 flex-1 w-full overflow-y-auto overflow-x-hidden custom-scrollbar">
        <div className="min-h-full w-full max-w-[1000px] mx-auto px-4 sm:px-8 pt-7 sm:pt-10 pb-12 flex flex-col gap-6">
          {/* Header */}
          <header className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-wrap">
                <span
                  className="w-8 h-8 rounded-lg text-white flex items-center justify-center shrink-0 shadow-sm"
                  style={{ background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }}
                >
                  <Tray size={17} weight="fill" />
                </span>
                <h1 className="text-lg sm:text-[21px] font-medium tracking-tight text-[var(--app-text-primary)]">
                  Bandeja de Ideas
                </h1>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[var(--app-bg-overlay)]/85 backdrop-blur-md border border-[var(--app-border-strong)] text-[var(--app-text-secondary)]">
                  <Lock size={11} weight="fill" className="text-[var(--app-accent)]" />
                  <span>
                    Privado{userDisplayName ? ` · ${userDisplayName}` : ''}
                  </span>
                </span>
              </div>

              {/* Quick Search */}
              {items.length > 0 && (
                <div className="relative w-full sm:w-56">
                  <MagnifyingGlass
                    size={13}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--app-text-muted)]"
                  />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filtrar ideas..."
                    className="w-full h-8 pl-8 pr-7 rounded-full text-xs bg-[var(--app-bg-overlay)]/85 backdrop-blur-md border border-[var(--app-border-strong)] text-[var(--app-text-primary)] placeholder:text-[var(--app-text-muted)] outline-none focus:border-[var(--app-accent)] transition"
                  />
                  {search && (
                    <button
                      type="button"
                      onClick={() => setSearch('')}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Segmented Prism Filter Pill */}
            <div
              role="tablist"
              aria-label="Filtrar bandeja de ideas"
              className="inline-flex self-start items-center p-1 rounded-full bg-[var(--app-bg-overlay)]/85 backdrop-blur-md border border-[var(--app-border-strong)] flex-wrap"
              style={{
                boxShadow: 'inset 0 1px 0 var(--prism-specular), 0 6px 20px -8px rgba(0,0,0,0.28)'
              }}
            >
              {(
                [
                  { id: 'all', label: 'Todos', count: counts.all },
                  { id: 'idea', label: 'Ideas', count: counts.idea },
                  { id: 'link', label: 'Enlaces', count: counts.link },
                  { id: 'todo', label: 'Pendientes', count: counts.todo }
                ] as const
              ).map((tab) => {
                const active = filter === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(tab.id)}
                    className={`h-7 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                      active
                        ? 'text-white shadow-sm'
                        : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
                    }`}
                    style={
                      active
                        ? { background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }
                        : undefined
                    }
                  >
                    <span>{tab.label}</span>
                    <span className="font-mono text-[10px] opacity-80">{tab.count}</span>
                  </button>
                )
              })}
            </div>
          </header>

          {/* Quick-Capture Prism Composer Card */}
          <section
            aria-label="Nueva idea rápida"
            className="sn-card relative rounded-2xl bg-[var(--app-bg-overlay)]/90 backdrop-blur-xl border border-[var(--app-border-strong)] p-4 space-y-3"
            style={PRISM_CARD_STYLE}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-80"
              style={PRISM_RIM_STYLE}
            />

            <textarea
              value={draft}
              onChange={(e) => handleDraftChange(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                  e.preventDefault()
                  handleAddItem()
                }
              }}
              rows={2}
              placeholder="Suelta una idea, pega un enlace o anota un pendiente al vuelo... (Ctrl+Enter para guardar)"
              className="w-full resize-none bg-transparent text-sm text-[var(--app-text-primary)] placeholder:text-[var(--app-text-muted)] outline-none leading-relaxed select-text"
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--app-border)]">
              <div className="flex flex-wrap items-center gap-3">
                {/* Kind Selector */}
                <div className="inline-flex items-center gap-1">
                  {(
                    [
                      { id: 'idea', label: 'Idea' },
                      { id: 'link', label: 'Enlace' },
                      { id: 'todo', label: 'Pendiente' }
                    ] as const
                  ).map((k) => {
                    const active = draftKind === k.id
                    return (
                      <button
                        key={k.id}
                        type="button"
                        onClick={() => {
                          setDraftKind(k.id)
                          setKindManuallyPicked(true)
                        }}
                        className={`h-7 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                          active
                            ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                            : 'bg-black/[0.04] dark:bg-white/[0.05] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
                        }`}
                      >
                        <KindBadgeIcon kind={k.id} size={12} />
                        <span>{k.label}</span>
                      </button>
                    )
                  })}
                </div>

                {/* Tactile Color Swatches */}
                <div className="flex items-center gap-1.5 pl-1 border-l border-[var(--app-border)]">
                  {INBOX_COLORS.map((c) => {
                    const selected = draftColor === c.id
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setDraftColor(c.id)}
                        aria-label={`Color ${c.label}`}
                        title={c.label}
                        className={`w-4 h-4 rounded-full border transition cursor-pointer ${
                          selected
                            ? 'scale-120 ring-2 ring-[var(--app-accent)] border-white'
                            : 'border-black/20 dark:border-white/25 hover:scale-110'
                        }`}
                        style={{ backgroundColor: c.swatch }}
                      />
                    )
                  })}
                </div>
              </div>

              <button
                type="button"
                disabled={!draft.trim()}
                onClick={handleAddItem}
                className="h-8 px-4 rounded-full text-xs font-medium text-white hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer inline-flex items-center gap-1.5 shrink-0"
                style={{ background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }}
              >
                <Plus size={13} weight="bold" />
                <span>Guardar post-it</span>
              </button>
            </div>
          </section>

          {/* Tactile Post-its Wall */}
          {visibleItems.length === 0 ? (
            <div
              className="sn-card relative rounded-2xl bg-[var(--app-bg-overlay)]/80 backdrop-blur-xl border border-[var(--app-border-strong)] px-6 py-12 text-center space-y-2"
              style={PRISM_CARD_STYLE}
            >
              <div className="w-10 h-10 rounded-xl bg-[var(--app-accent-soft)] text-[var(--app-accent)] flex items-center justify-center mx-auto">
                <Tray size={20} weight="duotone" />
              </div>
              <div className="text-sm font-medium text-[var(--app-text-primary)]">
                {items.length === 0
                  ? 'Tu bandeja privada está vacía'
                  : 'No hay coincidencias con este filtro'}
              </div>
              <p className="text-xs text-[var(--app-text-muted)] max-w-sm mx-auto">
                {items.length === 0
                  ? 'Guarda ideas sueltas, enlaces o pendientes rápidos aquí. Solo tú puedes verlos y puedes convertir cualquiera en nota o lienzo en 1 clic.'
                  : 'Prueba cambiando el filtro o limpiando la búsqueda.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 items-start">
              {visibleItems.map((item) => {
                const colorStyle = getInboxColorStyle(item.color)
                const urls = extractUrls(item.content)
                const isEditing = editingId === item.id
                const isColorOpen = colorPickerId === item.id

                return (
                  <article
                    key={item.id}
                    className={`group relative rounded-xl border p-3.5 flex flex-col gap-3 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.35)] backdrop-blur-md transition-all ${
                      colorStyle.cardClass
                    } ${item.completed ? 'opacity-65' : ''}`}
                  >
                    {/* Card Top Row: Kind + Timestamp + Pin/Color/Delete */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[10.5px] font-medium opacity-80">
                        <KindBadgeIcon kind={item.kind} size={12} />
                        <span>
                          {item.kind === 'idea'
                            ? 'Idea'
                            : item.kind === 'link'
                            ? 'Enlace'
                            : 'Pendiente'}
                        </span>
                        <span>·</span>
                        <span>{formatShortTime(item.createdAt)}</span>
                      </div>

                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => handleTogglePin(item.id)}
                          aria-label={item.pinned ? 'Desfijar' : 'Fijar arriba'}
                          title={item.pinned ? 'Desfijar' : 'Fijar arriba'}
                          className={`w-6 h-6 rounded-md flex items-center justify-center transition cursor-pointer ${
                            item.pinned
                              ? 'opacity-100 bg-black/10 dark:bg-white/15'
                              : 'opacity-50 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10'
                          }`}
                        >
                          <PushPin size={12} weight={item.pinned ? 'fill' : 'regular'} />
                        </button>

                        <button
                          type="button"
                          onClick={() => setColorPickerId(isColorOpen ? null : item.id)}
                          aria-label="Cambiar color"
                          title="Cambiar color"
                          className="w-6 h-6 rounded-md flex items-center justify-center opacity-50 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10 transition cursor-pointer"
                        >
                          <Palette size={12} />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDelete(item.id)}
                          aria-label="Eliminar post-it"
                          title="Eliminar"
                          className="w-6 h-6 rounded-md flex items-center justify-center opacity-50 hover:opacity-100 hover:bg-rose-500/20 hover:text-rose-500 transition cursor-pointer"
                        >
                          <Trash size={12} />
                        </button>
                      </div>
                    </div>

                    {/* Inline Color Picker */}
                    {isColorOpen && (
                      <div className="flex items-center gap-1.5 py-1 px-2 rounded-lg bg-black/10 dark:bg-black/25">
                        {INBOX_COLORS.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => handleChangeColor(item.id, c.id)}
                            aria-label={`Cambiar a ${c.label}`}
                            className={`w-4 h-4 rounded-full border cursor-pointer transition ${
                              item.color === c.id
                                ? 'scale-115 ring-2 ring-white border-white'
                                : 'border-black/20 hover:scale-110'
                            }`}
                            style={{ backgroundColor: c.swatch }}
                          />
                        ))}
                      </div>
                    )}

                    {/* Card Body (Editable) */}
                    {isEditing ? (
                      <div className="space-y-2">
                        <textarea
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          onKeyDown={(e) => {
                            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                              e.preventDefault()
                              handleSaveEdit(item.id)
                            } else if (e.key === 'Escape') {
                              setEditingId(null)
                            }
                          }}
                          rows={3}
                          autoFocus
                          className="w-full resize-none rounded-lg bg-black/10 dark:bg-black/25 p-2 text-xs leading-relaxed outline-none select-text"
                        />
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="h-6 px-2 rounded-md text-[11px] hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(item.id)}
                            className="h-6 px-2.5 rounded-md text-[11px] font-medium bg-black/20 dark:bg-white/20 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check size={11} weight="bold" />
                            <span>Guardar</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start gap-2">
                        {item.kind === 'todo' && (
                          <button
                            type="button"
                            onClick={() => handleToggleComplete(item.id)}
                            aria-label={
                              item.completed ? 'Marcar como pendiente' : 'Marcar como completado'
                            }
                            className="mt-0.5 shrink-0 cursor-pointer opacity-80 hover:opacity-100"
                          >
                            {item.completed ? (
                              <CheckSquare size={16} weight="fill" />
                            ) : (
                              <Square size={16} />
                            )}
                          </button>
                        )}
                        <div
                          onClick={() => {
                            setEditingId(item.id)
                            setEditingText(item.content)
                          }}
                          title="Clic para editar"
                          className={`flex-1 text-[13px] leading-relaxed whitespace-pre-wrap break-words cursor-text select-text ${
                            item.completed ? 'line-through opacity-75' : ''
                          }`}
                        >
                          {item.content}
                        </div>
                      </div>
                    )}

                    {/* Clickable Detected URL Chips */}
                    {urls.length > 0 && !isEditing && (
                      <div className="flex flex-wrap gap-1.5">
                        {urls.map((url) => {
                          let label = url
                          try {
                            label = new URL(url).hostname.replace(/^www\./, '')
                          } catch {
                            // keep raw
                          }
                          return (
                            <a
                              key={url}
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 max-w-full px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-black/10 dark:bg-white/10 hover:bg-black/15 dark:hover:bg-white/20 transition truncate"
                            >
                              <LinkSimple size={10} className="shrink-0" />
                              <span className="truncate">{label}</span>
                              <ArrowSquareOut size={10} className="shrink-0 opacity-75" />
                            </a>
                          )
                        })}
                      </div>
                    )}

                    {/* Convert Actions Footer */}
                    <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-black/10 dark:border-white/10">
                      <span className="text-[10px] opacity-65">Convertir en:</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleConvert(item, 'note')}
                          className="h-6 px-2 rounded-md text-[11px] font-medium bg-black/10 dark:bg-white/10 hover:bg-black/15 dark:hover:bg-white/20 inline-flex items-center gap-1 transition cursor-pointer"
                          title="Crear una nota privada con este contenido"
                        >
                          <FileText size={12} />
                          <span>Nota</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleConvert(item, 'canvas')}
                          className="h-6 px-2 rounded-md text-[11px] font-medium bg-black/10 dark:bg-white/10 hover:bg-black/15 dark:hover:bg-white/20 inline-flex items-center gap-1 transition cursor-pointer"
                          title="Crear un lienzo privado con esta tarjeta"
                        >
                          <Kanban size={12} />
                          <span>Lienzo</span>
                        </button>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
