import { useState, useEffect, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { Command } from 'cmdk'
import { motion, AnimatePresence } from 'motion/react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  MagnifyingGlass,
  X,
  Plus,
  Sun,
  Moon,
  Gear,
  Keyboard,
  UploadSimple,
  FileText,
  Graph,
  Books,
  Trash,
  ArrowRight,
  Kanban,
  Megaphone,
  Brain,
  Sparkle,
  CalendarBlank,
  GlobeHemisphereWest,
  Lightning,
  ArrowsClockwise,
  NoteBlank
} from '@phosphor-icons/react'
import { toast } from '../../lib/toast'
import { EmojiPickerPopover } from './EmojiPickerPopover'
import { db, type WorkspaceItem, type CanvasNodeItem, type CalendarEventItem } from '../../db'
import { isItemUnread, NewBadge, useUnreadTrigger } from '../../lib/unreadTracker'
import { getCurrentMember, isUserAdmin } from '../../lib/teamAuth'
import { useAppStore } from '../../store/useAppStore'
import { AppleEmoji } from '../ui/AppleEmoji'
import {
  searchLocalUnified,
  querySemanticBrain,
  triggerSemanticReindex,
  type UnifiedSearchResult,
  type UnifiedSearchSourceType
} from '../../lib/unifiedSearch'
import { loadMarketingCampaigns } from '../../lib/marketingCampaigns'
import { loadAgentArtifacts } from '../../lib/agentHub'
import { loadAirbnbMarketStudy } from '../../lib/airbnbMarket'
import { loadOneiTamiTurData } from '../../lib/oneiTamiTur'

interface CommandPaletteProps {
  isOpen: boolean
  onClose: () => void
  workspaces: WorkspaceItem[]
  nodes?: CanvasNodeItem[]
  onSelectWorkspace: (id: string) => void
  onCreateWorkspace?: () => void
  onToggleViewMode?: () => void
  darkMode?: boolean
  onToggleDarkMode?: () => void
  onOpenSettings?: () => void
  onOpenShortcuts?: () => void
  onOpenImport?: () => void
  onOpenAllDocs?: () => void
  onOpenKnowledgeGraph?: () => void
  onOpenTemplates?: () => void
  onOpenCalendar?: () => void
  onOpenMarketing?: () => void
  onOpenAirbnbMarket?: () => void
  onOpenAgents?: () => void
}

type SearchMode = 'local' | 'semantic'

const EMPTY_CANVAS_NODES: CanvasNodeItem[] = []
const EMPTY_CALENDAR_ITEMS: CalendarEventItem[] = []

function SourceBadge({ type }: { type: UnifiedSearchSourceType }) {
  switch (type) {
    case 'document':
      return <span className="text-[10px] px-1.5 py-0.5 rounded bg-violet-500/12 text-violet-500 font-medium">Nota</span>
    case 'canvas':
      return <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/12 text-amber-500 font-medium">Lienzo</span>
    case 'campaign':
      return <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/12 text-sky-500 font-medium">Campaña</span>
    case 'agent_artifact':
      return <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/12 text-emerald-500 font-medium">Agentes</span>
    case 'airbnb_market':
      return <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/12 text-rose-500 font-medium">Airbnb</span>
    case 'onei':
      return <span className="text-[10px] px-1.5 py-0.5 rounded bg-teal-500/12 text-teal-500 font-medium">ONEI</span>
    case 'calendar':
      return <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/12 text-indigo-500 font-medium">Agenda</span>
  }
}

export function CommandPalette({
  isOpen,
  onClose,
  workspaces,
  nodes,
  onSelectWorkspace,
  onCreateWorkspace,
  onToggleViewMode,
  darkMode: propDarkMode,
  onToggleDarkMode,
  onOpenSettings,
  onOpenShortcuts,
  onOpenImport,
  onOpenAllDocs,
  onOpenKnowledgeGraph,
  onOpenTemplates,
  onOpenCalendar,
  onOpenMarketing,
  onOpenAirbnbMarket,
  onOpenAgents
}: CommandPaletteProps) {
  const [isGlobalEmojiOpen, setIsGlobalEmojiOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [searchMode, setSearchMode] = useState<SearchMode>('local')
  const [semanticLoading, setSemanticLoading] = useState(false)
  const [semanticResults, setSemanticResults] = useState<UnifiedSearchResult[]>([])
  const [semanticMeta, setSemanticMeta] = useState<{ mode?: string; provider?: string; error?: string }>({})
  const [reindexing, setReindexing] = useState(false)

  useUnreadTrigger()
  const currentMember = getCurrentMember()
  const isAdmin = isUserAdmin(currentMember)
  const store = useAppStore()
  const darkMode = propDarkMode ?? store.darkMode
  const toggleDarkMode = onToggleDarkMode ?? store.toggleDarkMode
  const { setSettingsOpen, setShortcutsOpen, setImportOpen } = store

  // Query local Dexie tables only when palette is open
  const queriedNodes =
    useLiveQuery<CanvasNodeItem[]>(
      () => (isOpen ? db.canvasNodes.filter((n) => !n.isDeleted).toArray() : Promise.resolve<CanvasNodeItem[]>(EMPTY_CANVAS_NODES)),
      [isOpen]
    ) ?? EMPTY_CANVAS_NODES
  const queriedCalendar =
    useLiveQuery<CalendarEventItem[]>(
      () => (isOpen ? db.calendarEvents.filter((e) => !e.isDeleted).toArray() : Promise.resolve<CalendarEventItem[]>(EMPTY_CALENDAR_ITEMS)),
      [isOpen]
    ) ?? EMPTY_CALENDAR_ITEMS
  const effectiveNodes = nodes ?? queriedNodes

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (isOpen) onClose()
      } else if (e.key === 'Escape' && isOpen) {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  // Debounced semantic brain search when in Cerebro Seven mode
  useEffect(() => {
    if (!isOpen || searchMode !== 'semantic') return
    const trimmed = query.trim()
    if (trimmed.length < 2) return
    let cancelled = false
    const timer = window.setTimeout(async () => {
      setSemanticLoading(true)
      const res = await querySemanticBrain(trimmed, { limit: 14 })
      if (cancelled) return
      setSemanticLoading(false)
      if (res.ok) {
        setSemanticResults(res.results)
        setSemanticMeta({ mode: res.mode, provider: res.embedding_provider })
      } else {
        setSemanticResults([])
        setSemanticMeta({ error: res.error })
      }
    }, 320)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [isOpen, searchMode, query])

  const activeWorkspaces = useMemo(() => workspaces.filter((w) => !w.isDeleted), [workspaces])
  const activeNodes = useMemo(() => effectiveNodes.filter((n) => !n.isDeleted), [effectiveNodes])

  const localUnifiedHits = useMemo(() => {
    if (!isOpen || !query.trim()) return []
    return searchLocalUnified(
      query,
      {
        workspaces: activeWorkspaces,
        canvasNodes: activeNodes,
        campaigns: loadMarketingCampaigns(),
        artifacts: loadAgentArtifacts(),
        airbnbStudy: loadAirbnbMarketStudy(),
        oneiData: loadOneiTamiTurData(),
        calendarEvents: queriedCalendar
      },
      { limit: 20 }
    )
  }, [isOpen, query, activeWorkspaces, activeNodes, queriedCalendar])

  const handleOpenUnifiedResult = (item: UnifiedSearchResult) => {
    switch (item.sourceType) {
      case 'document':
      case 'canvas':
        onSelectWorkspace(item.sourceId)
        break
      case 'campaign':
        if (onOpenMarketing) onOpenMarketing()
        else
          window.dispatchEvent(
            new CustomEvent('seven-note-navigate-workspace', {
              detail: { viewType: 'marketing', title: 'Campañas' }
            })
          )
        break
      case 'agent_artifact':
        if (onOpenAgents) onOpenAgents()
        else
          window.dispatchEvent(
            new CustomEvent('seven-note-navigate-workspace', {
              detail: { viewType: 'agents', title: 'Agentes' }
            })
          )
        break
      case 'airbnb_market':
      case 'onei':
        if (onOpenAirbnbMarket) onOpenAirbnbMarket()
        else
          window.dispatchEvent(
            new CustomEvent('seven-note-navigate-workspace', {
              detail: { viewType: 'airbnb-market', title: 'Mercado Airbnb' }
            })
          )
        break
      case 'calendar':
        if (onOpenCalendar) onOpenCalendar()
        else
          window.dispatchEvent(
            new CustomEvent('seven-note-navigate-workspace', {
              detail: { viewType: 'calendar', title: 'Calendario' }
            })
          )
        break
    }
    onClose()
  }

  const handleReindexBrain = async () => {
    if (reindexing) return
    setReindexing(true)
    const res = await triggerSemanticReindex()
    setReindexing(false)
    if (res.ok) {
      toast.success(
        `Cerebro Seven indexado (${res.totalChunks ?? 0} fragmentos · ${res.embeddedChunks ?? 0} vectores nuevos)`
      )
    } else {
      toast.error(res.warning || res.error || 'No se pudo reindexar Cerebro Seven')
    }
  }

  const itemClass =
    'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-md text-left cursor-pointer transition text-xs text-[var(--app-text-primary)] data-[selected=true]:bg-[var(--app-hover)]'
  const groupClass =
    '[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-[var(--app-text-muted)] [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider'

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="fixed inset-0 z-50 flex items-start justify-center pt-6 sm:pt-16 bg-black/45 backdrop-blur-xs p-2 sm:p-4"
            onClick={onClose}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.98, y: -8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: -6 }}
              transition={{ duration: 0.16 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-2xl rounded-xl bg-[var(--app-bg-overlay)] border border-[var(--app-border-strong)] shadow-[var(--app-shadow-popover)] overflow-hidden flex flex-col text-[var(--app-text-primary)] p-1.5"
            >
              <Command
                label="Búsqueda global y Cerebro Seven"
                shouldFilter={searchMode === 'local' && !query.trim()}
                className="w-full flex flex-col"
                onKeyDown={(e) => {
                  if (e.key === 'Escape') onClose()
                }}
              >
                {/* Search Bar + Mode Switcher */}
                <div className="flex items-center gap-2.5 px-3 py-2 border-b border-[var(--app-divider)]">
                  {searchMode === 'semantic' ? (
                    <Brain size={17} weight="duotone" className="text-[var(--app-accent)] shrink-0" />
                  ) : (
                    <MagnifyingGlass size={16} className="text-[var(--app-text-muted)] shrink-0" />
                  )}
                  <Command.Input
                    autoFocus
                    value={query}
                    onValueChange={(next) => {
                      setQuery(next)
                      if (next.trim().length < 2) {
                        setSemanticResults([])
                        setSemanticMeta({})
                      }
                    }}
                    placeholder={
                      searchMode === 'semantic'
                        ? 'Pregunta a Cerebro Seven (notas, campañas, Airbnb, ONEI, skills)...'
                        : 'Busca notas, campañas, Airbnb, skills, agenda o ejecuta comandos...'
                    }
                    className="flex-1 text-sm bg-transparent border-none outline-none text-[var(--app-text-primary)] placeholder:text-[var(--app-text-muted)] font-sans"
                  />

                  <div
                    role="tablist"
                    aria-label="Modo de búsqueda"
                    className="inline-flex items-center p-0.5 rounded-md bg-[var(--app-bg-secondary)] border border-[var(--app-border)] shrink-0"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={searchMode === 'local'}
                      onClick={() => setSearchMode('local')}
                      className={`px-2 py-1 rounded text-[11px] font-medium transition cursor-pointer ${
                        searchMode === 'local'
                          ? 'bg-[var(--app-bg-overlay)] text-[var(--app-text-primary)] shadow-xs'
                          : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                      }`}
                    >
                      Unificada
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={searchMode === 'semantic'}
                      onClick={() => setSearchMode('semantic')}
                      className={`px-2 py-1 rounded text-[11px] font-medium inline-flex items-center gap-1 transition cursor-pointer ${
                        searchMode === 'semantic'
                          ? 'bg-[var(--app-accent)] text-white'
                          : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                      }`}
                    >
                      <Sparkle size={11} weight="fill" />
                      Cerebro
                    </button>
                  </div>

                  {searchMode === 'semantic' && isAdmin && (
                    <button
                      type="button"
                      onClick={handleReindexBrain}
                      disabled={reindexing}
                      aria-label="Reindexar Cerebro Seven"
                      title="Reindexar memoria semántica en Supabase"
                      className="p-1.5 rounded-md hover:bg-[var(--app-hover)] text-[var(--app-text-muted)] hover:text-[var(--app-accent)] transition cursor-pointer disabled:opacity-50"
                    >
                      <ArrowsClockwise size={14} className={reindexing ? 'animate-spin' : ''} />
                    </button>
                  )}

                  <button
                    type="button"
                    aria-label="Cerrar búsqueda rápida"
                    onClick={onClose}
                    className="p-1.5 rounded-md hover:bg-[var(--app-hover)] text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] transition cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>

                {/* Results List */}
                <Command.List className="max-h-96 overflow-y-auto p-1.5 space-y-1 custom-scrollbar">
                  {/* SEMANTIC MODE */}
                  {searchMode === 'semantic' ? (
                    <div className="space-y-1">
                      {query.trim().length < 2 ? (
                        <div className="py-10 px-4 text-center space-y-2">
                          <Brain size={28} weight="duotone" className="mx-auto text-[var(--app-accent)] opacity-80" />
                          <p className="text-xs font-medium text-[var(--app-text-primary)]">
                            Cerebro Seven · Memoria Semántica Unificada
                          </p>
                          <p className="text-[11px] text-[var(--app-text-muted)] max-w-md mx-auto">
                            Busca por significado o palabras clave en notas, lienzos, campañas de marketing, skills/contextos y estudios Airbnb/ONEI.
                          </p>
                        </div>
                      ) : semanticLoading ? (
                        <div className="py-10 text-center text-xs text-[var(--app-text-muted)]">
                          Consultando Cerebro Seven...
                        </div>
                      ) : semanticResults.length > 0 ? (
                        <Command.Group
                          heading={`Resultados de Cerebro Seven (${
                            semanticMeta.mode === 'hybrid_pgvector'
                              ? 'pgvector + FTS'
                              : semanticMeta.mode === 'postgres_fts'
                              ? 'Postgres FTS'
                              : 'Búsqueda en vivo'
                          })`}
                          className={groupClass}
                        >
                          {semanticResults.map((hit) => (
                            <Command.Item
                              key={hit.id}
                              value={`${hit.title} ${hit.id}`}
                              onSelect={() => handleOpenUnifiedResult(hit)}
                              className={`${itemClass} items-start py-2.5`}
                            >
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex items-center gap-2">
                                  <SourceBadge type={hit.sourceType} />
                                  <span className="font-medium truncate">{hit.title}</span>
                                  {hit.semanticSimilarity && hit.semanticSimilarity > 0 ? (
                                    <span className="text-[10px] tabular-nums text-emerald-500 font-medium">
                                      {Math.round(hit.semanticSimilarity * 100)}%
                                    </span>
                                  ) : null}
                                </div>
                                <p className="text-[11px] text-[var(--app-text-muted)] line-clamp-2">
                                  {hit.snippet || hit.subtitle}
                                </p>
                              </div>
                              <ArrowRight size={13} className="text-[var(--app-text-muted)] shrink-0 mt-1" />
                            </Command.Item>
                          ))}
                        </Command.Group>
                      ) : (
                        <div className="py-8 px-4 text-center space-y-2">
                          <p className="text-xs text-[var(--app-text-muted)]">
                            {semanticMeta.error
                              ? `Sin conexión con servidor (${semanticMeta.error}). Mostrando coincidencias locales:`
                              : 'No se encontraron coincidencias semánticas.'}
                          </p>
                          {localUnifiedHits.length > 0 && (
                            <div className="text-left space-y-1 pt-2">
                              {localUnifiedHits.slice(0, 6).map((hit) => (
                                <button
                                  key={hit.id}
                                  type="button"
                                  onClick={() => handleOpenUnifiedResult(hit)}
                                  className={`${itemClass} hover:bg-[var(--app-hover)]`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <SourceBadge type={hit.sourceType} />
                                    <span className="font-medium truncate">{hit.title}</span>
                                  </div>
                                  <ArrowRight size={13} className="text-[var(--app-text-muted)] shrink-0" />
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ) : query.trim().length > 0 ? (
                    /* LOCAL UNIFIED CROSS-MODULE SEARCH RESULTS */
                    localUnifiedHits.length === 0 ? (
                      <div className="py-10 text-center space-y-2">
                        <p className="text-xs text-[var(--app-text-muted)]">
                          Sin resultados locales para &ldquo;{query}&rdquo;
                        </p>
                        <button
                          type="button"
                          onClick={() => setSearchMode('semantic')}
                          className="px-3 py-1.5 rounded-md text-xs font-medium bg-[var(--app-accent-soft)] text-[var(--app-accent)] hover:opacity-90 cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <Sparkle size={13} weight="fill" />
                          Probar búsqueda semántica en Cerebro Seven
                        </button>
                      </div>
                    ) : (
                      <Command.Group
                        heading={`Resultados en toda la app (${localUnifiedHits.length})`}
                        className={groupClass}
                      >
                        {localUnifiedHits.map((hit) => (
                          <Command.Item
                            key={hit.id}
                            value={`${hit.title} ${hit.subtitle} ${hit.id}`}
                            onSelect={() => handleOpenUnifiedResult(hit)}
                            className={`${itemClass} items-start py-2`}
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center gap-2">
                                <SourceBadge type={hit.sourceType} />
                                <span className="font-medium truncate">{hit.title}</span>
                                <span className="text-[11px] text-[var(--app-text-muted)] truncate hidden sm:inline">
                                  {hit.subtitle}
                                </span>
                              </div>
                              {hit.snippet && (
                                <p className="text-[11px] text-[var(--app-text-muted)] line-clamp-1">
                                  {hit.snippet}
                                </p>
                              )}
                            </div>
                            <ArrowRight size={13} className="text-[var(--app-text-muted)] shrink-0 mt-1" />
                          </Command.Item>
                        ))}
                      </Command.Group>
                    )
                  ) : (
                    /* DEFAULT VIEW (NO QUERY): RECENT PAGES + KEY ACTIONS */
                    <>
                      {activeWorkspaces.length > 0 && (
                        <Command.Group heading="Notas Recientes" className={groupClass}>
                          {activeWorkspaces.slice(0, 8).map((ws) => (
                            <Command.Item
                              key={ws.id}
                              value={`${ws.title} ${ws.id}`}
                              onSelect={() => {
                                onSelectWorkspace(ws.id)
                                onClose()
                              }}
                              className={itemClass}
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <AppleEmoji emoji={ws.icon || '📄'} size={15} />
                                <span className="font-medium truncate">{ws.title || 'Sin título'}</span>
                                {isItemUnread(ws, 'workspace', currentMember) && <NewBadge className="ml-1" />}
                              </div>
                              <ArrowRight size={13} className="text-[var(--app-text-muted)] opacity-60 shrink-0" />
                            </Command.Item>
                          ))}
                        </Command.Group>
                      )}

                      <Command.Group
                        heading="Acciones y Módulos"
                        className={`mt-1.5 pt-1.5 border-t border-[var(--app-divider)] ${groupClass}`}
                      >
                        {onCreateWorkspace && (
                          <Command.Item
                            onSelect={() => {
                              onCreateWorkspace()
                              onClose()
                            }}
                            className={itemClass}
                          >
                            <div className="flex items-center gap-2.5">
                              <Plus size={15} className="text-emerald-500" weight="bold" />
                              <span className="font-medium">Crear nueva nota</span>
                            </div>
                            <span className="text-[10px] text-[var(--app-text-muted)] bg-[var(--app-bg-tertiary)] px-1.5 py-0.5 rounded border border-[var(--app-border)]">
                              Ctrl+N
                            </span>
                          </Command.Item>
                        )}

                        {onToggleViewMode && (
                          <Command.Item
                            onSelect={() => {
                              onToggleViewMode()
                              onClose()
                            }}
                            className={itemClass}
                          >
                            <div className="flex items-center gap-2.5">
                              <Kanban size={15} className="text-[var(--app-accent)]" />
                              <span className="font-medium">Alternar Nota / Lienzo</span>
                            </div>
                            <span className="text-[10px] text-[var(--app-text-muted)] bg-[var(--app-bg-tertiary)] px-1.5 py-0.5 rounded border border-[var(--app-border)]">
                              Alt+S
                            </span>
                          </Command.Item>
                        )}

                        <Command.Item
                          onSelect={() => {
                            if (onOpenCalendar) onOpenCalendar()
                            else
                              window.dispatchEvent(
                                new CustomEvent('seven-note-navigate-workspace', {
                                  detail: { viewType: 'calendar', title: 'Calendario' }
                                })
                              )
                            onClose()
                          }}
                          className={itemClass}
                        >
                          <div className="flex items-center gap-2.5">
                            <CalendarBlank size={15} className="text-indigo-500" />
                            <span className="font-medium">Calendario Operativo Unificado</span>
                          </div>
                        </Command.Item>

                        <Command.Item
                          onSelect={() => {
                            if (onOpenMarketing) onOpenMarketing()
                            else
                              window.dispatchEvent(
                                new CustomEvent('seven-note-navigate-workspace', {
                                  detail: { viewType: 'marketing', title: 'Campañas' }
                                })
                              )
                            onClose()
                          }}
                          className={itemClass}
                        >
                          <div className="flex items-center gap-2.5">
                            <Megaphone size={15} className="text-sky-500" />
                            <span className="font-medium">Campañas de Marketing</span>
                          </div>
                        </Command.Item>

                        <Command.Item
                          onSelect={() => {
                            if (onOpenAirbnbMarket) onOpenAirbnbMarket()
                            else
                              window.dispatchEvent(
                                new CustomEvent('seven-note-navigate-workspace', {
                                  detail: { viewType: 'airbnb-market', title: 'Mercado Airbnb' }
                                })
                              )
                            onClose()
                          }}
                          className={itemClass}
                        >
                          <div className="flex items-center gap-2.5">
                            <GlobeHemisphereWest size={15} className="text-[#FF5A5F]" />
                            <span className="font-medium">Estudio de Mercado Airbnb y ONEI</span>
                          </div>
                        </Command.Item>

                        <Command.Item
                          onSelect={() => {
                            if (onOpenAllDocs) onOpenAllDocs()
                            else
                              window.dispatchEvent(
                                new CustomEvent('seven-note-navigate-workspace', {
                                  detail: { viewType: 'all-docs', title: 'Todos los documentos' }
                                })
                              )
                            onClose()
                          }}
                          className={itemClass}
                        >
                          <div className="flex items-center gap-2.5">
                            <FileText size={15} className="text-blue-500" />
                            <span className="font-medium">Todos los documentos</span>
                          </div>
                        </Command.Item>

                        <Command.Item
                          onSelect={() => {
                            if (onOpenKnowledgeGraph) onOpenKnowledgeGraph()
                            else
                              window.dispatchEvent(
                                new CustomEvent('seven-note-navigate-workspace', {
                                  detail: { viewType: 'knowledge-graph', title: 'Vista gráfica' }
                                })
                              )
                            onClose()
                          }}
                          className={itemClass}
                        >
                          <div className="flex items-center gap-2.5">
                            <Graph size={15} className="text-violet-500" />
                            <span className="font-medium">Grafo de Conocimiento</span>
                          </div>
                        </Command.Item>

                        <Command.Item
                          onSelect={() => {
                            if (onOpenTemplates) onOpenTemplates()
                            else
                              window.dispatchEvent(
                                new CustomEvent('seven-note-navigate-workspace', {
                                  detail: { viewType: 'templates', title: 'Plantillas' }
                                })
                              )
                            onClose()
                          }}
                          className={itemClass}
                        >
                          <div className="flex items-center gap-2.5">
                            <Books size={15} className="text-amber-500" />
                            <span className="font-medium">Galería de Plantillas</span>
                          </div>
                        </Command.Item>

                        <Command.Item
                          onSelect={() => {
                            onClose()
                            window.dispatchEvent(new CustomEvent('seven-note-open-quick-capture'))
                          }}
                          className={itemClass}
                        >
                          <div className="flex items-center gap-2.5">
                            <Lightning size={15} className="text-amber-500" weight="fill" />
                            <span className="font-medium">Captura Rápida</span>
                          </div>
                          <span className="text-[10px] text-[var(--app-text-muted)] bg-[var(--app-bg-tertiary)] px-1.5 py-0.5 rounded border border-[var(--app-border)]">
                            Alt+N
                          </span>
                        </Command.Item>

                        <Command.Item
                          value="emojis apple selector lista completa iconos copiar"
                          onSelect={() => setIsGlobalEmojiOpen(true)}
                          className={itemClass}
                        >
                          <div className="flex items-center gap-2.5">
                            <AppleEmoji emoji="✨" size={15} />
                            <span className="font-medium">Catálogo de emojis (1,870)</span>
                          </div>
                        </Command.Item>

                        <Command.Item
                          onSelect={() => {
                            toggleDarkMode()
                            onClose()
                          }}
                          className={itemClass}
                        >
                          <div className="flex items-center gap-2.5">
                            {darkMode ? (
                              <Sun size={15} className="text-amber-500" />
                            ) : (
                              <Moon size={15} className="text-indigo-500" />
                            )}
                            <span className="font-medium">Cambiar a modo {darkMode ? 'Claro' : 'Oscuro'}</span>
                          </div>
                        </Command.Item>

                        <Command.Item
                          onSelect={() => {
                            if (onOpenImport) onOpenImport()
                            else setImportOpen(true)
                            onClose()
                          }}
                          className={itemClass}
                        >
                          <div className="flex items-center gap-2.5">
                            <UploadSimple size={15} className="text-[var(--app-text-muted)]" />
                            <span className="font-medium">Importar Markdown / JSON</span>
                          </div>
                        </Command.Item>

                        <Command.Item
                          onSelect={() => {
                            if (onOpenSettings) onOpenSettings()
                            else setSettingsOpen(true)
                            onClose()
                          }}
                          className={itemClass}
                        >
                          <div className="flex items-center gap-2.5">
                            <Gear size={15} className="text-[var(--app-text-muted)]" />
                            <span className="font-medium">Preferencias y Configuración</span>
                          </div>
                        </Command.Item>

                        <Command.Item
                          onSelect={() => {
                            if (onOpenShortcuts) onOpenShortcuts()
                            else setShortcutsOpen(true)
                            onClose()
                          }}
                          className={itemClass}
                        >
                          <div className="flex items-center gap-2.5">
                            <Keyboard size={15} className="text-[var(--app-text-muted)]" />
                            <span className="font-medium">Atajos de teclado</span>
                          </div>
                          <span className="text-[10px] text-[var(--app-text-muted)] bg-[var(--app-bg-tertiary)] px-1.5 py-0.5 rounded border border-[var(--app-border)]">
                            ?
                          </span>
                        </Command.Item>

                        <Command.Item
                          onSelect={() => {
                            window.dispatchEvent(
                              new CustomEvent('seven-note-navigate-workspace', {
                                detail: { viewType: 'trash', title: 'Papelera' }
                              })
                            )
                            onClose()
                          }}
                          className={itemClass}
                        >
                          <div className="flex items-center gap-2.5">
                            <Trash size={15} className="text-rose-500" />
                            <span className="font-medium">Papelera</span>
                          </div>
                        </Command.Item>
                      </Command.Group>

                      {activeNodes.length > 0 && (
                        <Command.Group
                          heading="Tarjetas Recientes del Lienzo"
                          className={`mt-1.5 pt-1.5 border-t border-[var(--app-divider)] ${groupClass}`}
                        >
                          {activeNodes.slice(0, 6).map((n) => (
                            <Command.Item
                              key={n.id}
                              value={`${n.data.title || ''} ${n.data.content || ''} ${n.id}`}
                              onSelect={() => {
                                onSelectWorkspace(n.workspaceId)
                                onClose()
                              }}
                              className={itemClass}
                            >
                              <div className="flex items-center gap-2.5 truncate">
                                <NoteBlank size={14} className="text-amber-500 shrink-0" />
                                <span className="font-medium truncate">
                                  {n.data.title || 'Tarjeta sin título'}
                                </span>
                              </div>
                              <SourceBadge type="canvas" />
                            </Command.Item>
                          ))}
                        </Command.Group>
                      )}
                    </>
                  )}
                </Command.List>

                {/* Footer */}
                <div className="px-3.5 py-2 border-t border-[var(--app-divider)] bg-[var(--app-bg-secondary)]/50 text-[11px] text-[var(--app-text-muted)] flex items-center justify-between">
                  <span className="hidden sm:inline">↑↓ navegar · ↵ abrir · Esc cerrar</span>
                  <span className="sm:hidden">Buscar y ejecutar</span>
                  <span className="font-semibold text-[var(--app-text-secondary)]">
                    {searchMode === 'semantic' ? 'Cerebro Seven · Híbrido' : 'Seven Search Unificado'}
                  </span>
                </div>
              </Command>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Global Apple Emoji Explorer Modal */}
      {isGlobalEmojiOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
            onClick={() => setIsGlobalEmojiOpen(false)}
          >
            <div onClick={(e) => e.stopPropagation()} className="relative">
              <EmojiPickerPopover
                isOpen={isGlobalEmojiOpen}
                onClose={() => setIsGlobalEmojiOpen(false)}
                onSelectEmoji={(emoji) => {
                  navigator.clipboard.writeText(emoji)
                  toast.success(`Emoji ${emoji} copiado al portapapeles.`)
                  setIsGlobalEmojiOpen(false)
                }}
                title="Catálogo Completo de Emojis de Apple (1,870)"
                isModal={true}
              />
            </div>
          </div>,
          document.body
        )}
    </>
  )
}
