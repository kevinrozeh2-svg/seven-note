import React, { useState, useMemo } from 'react'
import {
  Megaphone,
  Plus,
  MagnifyingGlass,
  CaretRight,
  SquaresFour,
  Briefcase,
  Buildings,
  Folder,
  FolderOpen,
  CheckCircle,
  ClipboardText,
  SidebarSimple,
  ShieldCheck,
  LockSimple,
  Trash,
  X,
  ArrowLeft
} from '@phosphor-icons/react'
import { AppleEmoji } from '../ui/AppleEmoji'
import {
  CAMPAIGN_STATUS_META,
  getCampaignActionProgress,
  type CampaignOwnerScope,
  type MarketingCampaign
} from '../../lib/marketingCampaigns'

export interface CampaignDocSectionItem {
  id: string
  num: string
  label: string
  emoji?: string
}

export interface CampaignsSidebarProps {
  campaigns: MarketingCampaign[]
  selectedCampaignId: string | null
  selectedCampaign?: MarketingCampaign | null
  docSections?: readonly CampaignDocSectionItem[]
  sectionFilled?: Record<string, boolean>
  activeSectionId?: string
  onSelectSection?: (sectionId: string) => void
  onAddCustomBlock?: () => void
  activeClientFilter: string
  activeScopeFilter: 'all' | CampaignOwnerScope
  isAdmin: boolean
  isOpen: boolean
  onToggleOpen: () => void
  onSelectOverview: () => void
  onSelectCampaign: (campaignId: string) => void
  onFilterByScope: (scope: 'all' | CampaignOwnerScope, clientName?: string) => void
  onQuickCreate: (options?: {
    mode?: 'quick' | 'paste'
    scope?: CampaignOwnerScope
    clientName?: string
  }) => void
  onRequestDeleteCampaign?: (campaignId: string) => void
}

export function CampaignsSidebar({
  campaigns,
  selectedCampaignId,
  selectedCampaign,
  docSections = [],
  sectionFilled = {},
  activeSectionId = 'all',
  onSelectSection,
  onAddCustomBlock,
  activeClientFilter,
  activeScopeFilter,
  isAdmin,
  isOpen,
  onToggleOpen,
  onSelectOverview,
  onSelectCampaign,
  onFilterByScope,
  onQuickCreate,
  onRequestDeleteCampaign
}: CampaignsSidebarProps) {
  const [query, setQuery] = useState('')
  const [sevenOpen, setSevenOpen] = useState(true)
  const [clientsOpen, setClientsOpen] = useState(true)
  const [completedOpen, setCompletedOpen] = useState(false)
  const [expandedClients, setExpandedClients] = useState<Record<string, boolean>>({})

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return campaigns
    return campaigns.filter((c) => {
      const hay = `${c.title} ${c.clientName} ${c.accountHandle} ${c.subtitle}`.toLowerCase()
      return hay.includes(q)
    })
  }, [campaigns, query])

  // Split into active/working vs completed
  const activeInternal = useMemo(
    () => filtered.filter((c) => c.ownerScope === 'internal' && c.status !== 'completed'),
    [filtered]
  )

  const activeClientGroups = useMemo(() => {
    const map = new Map<string, MarketingCampaign[]>()
    for (const c of filtered) {
      if (c.ownerScope !== 'client' || c.status === 'completed') continue
      const key = c.clientName.trim() || 'Sin nombre'
      const list = map.get(key) || []
      list.push(c)
      map.set(key, list)
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b, 'es'))
  }, [filtered])

  const completedCampaigns = useMemo(
    () => filtered.filter((c) => c.status === 'completed'),
    [filtered]
  )

  const totalActiveCount = useMemo(
    () => campaigns.filter((c) => c.status === 'active').length,
    [campaigns]
  )

  const isClientExpanded = (clientName: string) => {
    if (query.trim().length > 0) return true
    if (expandedClients[clientName] !== undefined) return expandedClients[clientName]
    return true
  }

  const toggleClientFolder = (clientName: string) => {
    setExpandedClients((prev) => ({
      ...prev,
      [clientName]: !isClientExpanded(clientName)
    }))
  }

  const renderCampaignRow = (c: MarketingCampaign, indented = false) => {
    const isActive = selectedCampaignId === c.id
    const meta = CAMPAIGN_STATUS_META[c.status]
    const prog = getCampaignActionProgress(c)

    return (
      <div
        key={c.id}
        onClick={() => onSelectCampaign(c.id)}
        className={`group flex items-center justify-between gap-2 py-1.5 rounded-xl cursor-pointer transition ${
          indented ? 'pl-6 pr-2' : 'px-2.5'
        } ${
          isActive
            ? 'bg-white dark:bg-[#222228] text-[var(--app-text-primary)] font-semibold shadow-xs border border-black/[0.05] dark:border-white/[0.08]'
            : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-black/[0.045] dark:hover:bg-white/[0.06] font-medium border border-transparent'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`}
            title={meta.label}
          />
          <span className="truncate text-[12.5px]">{c.title}</span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {prog.total > 0 && (
            <span className="text-[10px] font-mono text-[var(--app-text-muted)] group-hover:hidden">
              {prog.done}/{prog.total}
            </span>
          )}
          {isAdmin && onRequestDeleteCampaign && (
            <button
              type="button"
              aria-label={`Eliminar ${c.title}`}
              onClick={(e) => {
                e.stopPropagation()
                onRequestDeleteCampaign(c.id)
              }}
              className="hidden group-hover:inline-flex p-1 rounded-lg text-[var(--app-text-muted)] hover:text-rose-400 hover:bg-rose-500/12 transition cursor-pointer"
              title="Eliminar campaña"
            >
              <Trash size={12} />
            </button>
          )}
        </div>
      </div>
    )
  }

  if (!isOpen) return null

  // When a campaign is open, show its Campaign Map in the sidebar instead of the folders list
  if (selectedCampaign) {
    const filledCount = docSections.filter((s) => sectionFilled[s.id]).length
    const isInternal = selectedCampaign.ownerScope === 'internal'
    return (
      <aside
        aria-label="Mapa de campaña"
        className="w-[264px] shrink-0 h-full border-r border-[var(--app-border)] bg-[var(--app-bg-secondary)]/85 backdrop-blur-xl flex flex-col select-none z-20"
      >
        {/* Header */}
        <div className="px-3 pt-3 pb-3 border-b border-[var(--app-divider)] space-y-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onSelectOverview}
              className="h-7 px-2.5 rounded-lg hover:bg-[var(--app-hover)] text-xs font-medium text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <ArrowLeft size={13} />
              <span>Todas las campañas</span>
            </button>

            <button
              type="button"
              onClick={onToggleOpen}
              aria-label="Ocultar barra de campaña"
              title="Ocultar barra lateral"
              className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
            >
              <SidebarSimple size={14} />
            </button>
          </div>

          <div className="px-1 space-y-1">
            <p className="text-[13px] font-semibold text-[var(--app-text-primary)] truncate">
              {selectedCampaign.title}
            </p>
            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--app-text-muted)]">
              <span className="inline-flex items-center gap-1 truncate">
                {isInternal ? (
                  <Briefcase size={11} weight="duotone" className="text-[var(--app-text-secondary)] shrink-0" />
                ) : (
                  <Buildings size={11} weight="fill" className="text-sky-400 shrink-0" />
                )}
                <span className="truncate">{selectedCampaign.clientName}</span>
              </span>
              <span className="font-mono shrink-0">
                {filledCount}/{docSections.length}
              </span>
            </div>
          </div>
        </div>

        {/* Campaign Map Sections */}
        <div className="flex-1 overflow-y-auto custom-scrollbar px-2.5 py-3 space-y-1">
          <button
            type="button"
            onClick={() => onSelectSection?.('all')}
            className={`w-full px-2.5 py-2 rounded-xl text-[12.5px] text-left flex items-center justify-between gap-2 transition cursor-pointer mb-2 ${
              activeSectionId === 'all'
                ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)] font-semibold'
                : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-black/[0.045] dark:hover:bg-white/[0.06] font-medium'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <SquaresFour size={14} weight={activeSectionId === 'all' ? 'fill' : 'regular'} />
              <span>Vista general</span>
            </span>
            <span className="text-[10px] font-mono opacity-75">{docSections.length}</span>
          </button>

          <div className="flex items-center justify-between px-2.5 pb-1">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-[var(--app-text-muted)]">
              Mapa de campaña
            </p>
            {isAdmin && onAddCustomBlock && (
              <button
                type="button"
                onClick={onAddCustomBlock}
                aria-label="Nuevo bloque"
                title="Añadir bloque personalizado"
                className="p-0.5 rounded hover:bg-[var(--app-hover)] text-[var(--app-text-muted)] hover:text-[var(--app-accent)] transition cursor-pointer"
              >
                <Plus size={12} weight="bold" />
              </button>
            )}
          </div>

          {docSections.map((sec) => {
            const filled = Boolean(sectionFilled[sec.id])
            const isCurrent = activeSectionId === sec.id
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => onSelectSection?.(sec.id)}
                className={`w-full px-2.5 py-2 rounded-xl text-[12.5px] text-left flex items-center justify-between gap-2 transition cursor-pointer ${
                  isCurrent
                    ? 'bg-white dark:bg-[#222228] text-[var(--app-text-primary)] font-semibold shadow-xs border border-black/[0.05] dark:border-white/[0.08]'
                    : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-black/[0.045] dark:hover:bg-white/[0.06] border border-transparent'
                }`}
              >
                <span className="inline-flex items-center gap-2.5 truncate">
                  {sec.emoji ? (
                    <AppleEmoji emoji={sec.emoji} size={15} className="shrink-0" />
                  ) : (
                    <span className="text-[10px] font-mono text-[var(--app-text-muted)]">{sec.num}</span>
                  )}
                  <span className="truncate font-medium">{sec.label}</span>
                </span>
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 transition-colors ${
                    filled ? 'bg-[var(--app-accent)]' : 'bg-black/15 dark:bg-white/15'
                  }`}
                />
              </button>
            )
          })}

          {isAdmin && onAddCustomBlock && (
            <button
              type="button"
              onClick={onAddCustomBlock}
              className="w-full mt-1.5 px-2.5 py-2 rounded-lg hover:bg-[var(--app-hover)] text-xs font-medium text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] inline-flex items-center gap-2 transition cursor-pointer"
            >
              <Plus size={13} weight="bold" />
              <span>Nuevo bloque</span>
            </button>
          )}
        </div>

        {/* Footer */}
        <div className="px-3 py-2.5 border-t border-[var(--app-divider)] flex items-center justify-between text-[11px] text-[var(--app-text-muted)] shrink-0">
          <span className="font-mono">
            {filledCount}/{docSections.length} bloques
          </span>
          {isAdmin ? (
            <span className="inline-flex items-center gap-1 text-[var(--app-accent)] font-medium">
              <ShieldCheck size={12} weight="fill" />
              <span>Admin</span>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1">
              <LockSimple size={11} />
              <span>Solo lectura</span>
            </span>
          )}
        </div>
      </aside>
    )
  }

  return (
    <aside
      aria-label="Explorador de campañas"
      className="w-[264px] shrink-0 h-full border-r border-[var(--app-border)] bg-[var(--app-bg-secondary)]/85 backdrop-blur-xl flex flex-col select-none z-20"
    >
      {/* Header */}
      <div className="px-3 pt-3 pb-2.5 border-b border-[var(--app-divider)] space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-6 h-6 rounded-md bg-[var(--app-hover)] text-[var(--app-text-primary)] flex items-center justify-center shrink-0">
              <Megaphone size={13} weight="regular" />
            </span>
            <span className="text-[13px] font-semibold tracking-tight text-[var(--app-text-primary)] truncate">
              Campañas
            </span>
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => onQuickCreate({ mode: 'paste' })}
                  aria-label="Pegar campaña"
                  title="Pegar campaña completa"
                  className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
                >
                  <ClipboardText size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => onQuickCreate({ mode: 'quick' })}
                  aria-label="Nueva campaña"
                  title="Nueva campaña"
                  className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
                >
                  <Plus size={14} weight="bold" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onToggleOpen}
              aria-label="Ocultar barra de campañas"
              title="Ocultar barra lateral"
              className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
            >
              <SidebarSimple size={14} />
            </button>
          </div>
        </div>

        {/* Quick Search */}
        <div className="relative">
          <MagnifyingGlass
            size={13}
            className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--app-text-muted)] pointer-events-none"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filtrar campañas o clientes..."
            className="w-full h-7 pl-7 pr-6 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg-primary)]/60 text-[11.5px] text-[var(--app-text-primary)] placeholder:text-[var(--app-text-muted)] outline-none focus:border-[var(--app-accent)] select-text"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] cursor-pointer"
            >
              <X size={11} />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Tree */}
      <div className="flex-1 overflow-y-auto custom-scrollbar px-2.5 py-3 space-y-4">
        {/* Vista General */}
        <button
          type="button"
          onClick={onSelectOverview}
          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-[12.5px] transition cursor-pointer ${
            selectedCampaignId === null && activeScopeFilter === 'all' && activeClientFilter === 'all'
              ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)] font-semibold'
              : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] font-medium'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <SquaresFour size={15} weight={selectedCampaignId === null ? 'fill' : 'regular'} />
            <span>Todas las campañas</span>
          </span>
          <span className="text-[10px] font-mono opacity-75">{campaigns.length}</span>
        </button>

        {/* SECCIÓN 1: ESTUDIO SEVEN (PROPIAS) */}
        <div>
          <div
            role="button"
            tabIndex={0}
            aria-expanded={sevenOpen}
            onClick={() => setSevenOpen((p) => !p)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                setSevenOpen((p) => !p)
              }
            }}
            className="flex items-center justify-between px-2 py-1.5 mb-1 border-b border-[var(--app-divider)] text-[12.5px] font-semibold tracking-tight text-[var(--app-text-primary)] cursor-pointer group"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Briefcase size={14} weight="duotone" className="text-[var(--app-text-secondary)] shrink-0" />
              <span
                className="truncate hover:underline"
                onClick={(e) => {
                  e.stopPropagation()
                  onFilterByScope('internal')
                }}
              >
                Estudio Seven
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <span className="text-[10px] font-mono font-normal text-[var(--app-text-muted)]">
                {activeInternal.length}
              </span>
              {isAdmin && (
                <button
                  type="button"
                  aria-label="Nueva campaña de Estudio Seven"
                  title="Nueva campaña para Estudio Seven"
                  onClick={(e) => {
                    e.stopPropagation()
                    onQuickCreate({ mode: 'quick', scope: 'internal', clientName: 'Estudio Seven' })
                  }}
                  className="p-0.5 rounded hover:bg-[var(--app-hover)] text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] transition cursor-pointer"
                >
                  <Plus size={12} weight="bold" />
                </button>
              )}
              <CaretRight
                size={11}
                className={`text-[var(--app-text-muted)] transition-transform ${sevenOpen ? 'rotate-90' : ''}`}
              />
            </div>
          </div>

          {sevenOpen && (
            <div className="space-y-0.5 pt-0.5">
              {activeInternal.length === 0 ? (
                <p className="px-2.5 py-1.5 text-[11px] text-[var(--app-text-muted)] italic">
                  Sin campañas propias activas
                </p>
              ) : (
                activeInternal.map((c) => renderCampaignRow(c))
              )}
            </div>
          )}
        </div>

        {/* SECCIÓN 2: CLIENTES (CARPETAS POR CLIENTE) */}
        <div>
          <div
            role="button"
            tabIndex={0}
            aria-expanded={clientsOpen}
            onClick={() => setClientsOpen((p) => !p)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                setClientsOpen((p) => !p)
              }
            }}
            className="flex items-center justify-between px-2 py-1.5 mb-1 border-b border-[var(--app-divider)] text-[12.5px] font-semibold tracking-tight text-[var(--app-text-primary)] cursor-pointer group"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Buildings size={14} weight="duotone" className="text-sky-400 shrink-0" />
              <span
                className="truncate hover:underline"
                onClick={(e) => {
                  e.stopPropagation()
                  onFilterByScope('client')
                }}
              >
                Clientes
              </span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <span className="text-[10px] font-mono font-normal text-[var(--app-text-muted)]">
                {activeClientGroups.length}
              </span>
              {isAdmin && (
                <button
                  type="button"
                  aria-label="Nueva campaña de cliente"
                  title="Nueva campaña para cliente"
                  onClick={(e) => {
                    e.stopPropagation()
                    onQuickCreate({ mode: 'quick', scope: 'client', clientName: '' })
                  }}
                  className="p-0.5 rounded hover:bg-[var(--app-hover)] text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] transition cursor-pointer"
                >
                  <Plus size={12} weight="bold" />
                </button>
              )}
              <CaretRight
                size={11}
                className={`text-[var(--app-text-muted)] transition-transform ${clientsOpen ? 'rotate-90' : ''}`}
              />
            </div>
          </div>

          {clientsOpen && (
            <div className="space-y-1 pt-0.5">
              {activeClientGroups.length === 0 ? (
                <p className="px-2.5 py-1.5 text-[11px] text-[var(--app-text-muted)] italic">
                  Sin campañas de clientes
                </p>
              ) : (
                activeClientGroups.map(([clientName, list]) => {
                  const open = isClientExpanded(clientName)
                  const isClientSelected =
                    selectedCampaignId === null && activeClientFilter === clientName
                  return (
                    <div key={clientName} className="space-y-0.5">
                      <div
                        onClick={() => toggleClientFolder(clientName)}
                        className={`group flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-xl cursor-pointer transition ${
                          isClientSelected
                            ? 'bg-sky-500/12 text-sky-400 font-semibold'
                            : 'text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] font-medium'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                          <CaretRight
                            size={11}
                            className={`text-[var(--app-text-muted)] shrink-0 transition-transform ${
                              open ? 'rotate-90' : ''
                            }`}
                          />
                          {open ? (
                            <FolderOpen size={15} weight="duotone" className="text-sky-400 shrink-0" />
                          ) : (
                            <Folder size={15} weight="duotone" className="text-sky-400 shrink-0" />
                          )}
                          <span
                            className="truncate text-[12.5px]"
                            onClick={(e) => {
                              e.stopPropagation()
                              onFilterByScope('client', clientName)
                            }}
                          >
                            {clientName}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-[10px] font-mono text-[var(--app-text-muted)]">
                            {list.length}
                          </span>
                          {isAdmin && (
                            <button
                              type="button"
                              aria-label={`Nueva campaña para ${clientName}`}
                              title={`Nueva campaña para ${clientName}`}
                              onClick={(e) => {
                                e.stopPropagation()
                                onQuickCreate({ mode: 'quick', scope: 'client', clientName })
                              }}
                              className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-[var(--app-hover)] text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] transition cursor-pointer"
                            >
                              <Plus size={12} weight="bold" />
                            </button>
                          )}
                        </div>
                      </div>

                      {open && (
                        <div className="space-y-0.5">
                          {list.map((c) => renderCampaignRow(c, true))}
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          )}
        </div>

        {/* SECCIÓN 3: FINALIZADAS */}
        {completedCampaigns.length > 0 && (
          <div>
            <button
              type="button"
              aria-expanded={completedOpen}
              onClick={() => setCompletedOpen((p) => !p)}
              className="w-full flex items-center justify-between px-2 py-1.5 mb-1 border-b border-[var(--app-divider)] text-[12.5px] font-semibold tracking-tight text-[var(--app-text-secondary)] cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <CheckCircle size={14} weight="duotone" className="text-violet-400" />
                <span>Finalizadas</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="text-[10px] font-mono font-normal text-[var(--app-text-muted)]">
                  {completedCampaigns.length}
                </span>
                <CaretRight
                  size={11}
                  className={`text-[var(--app-text-muted)] transition-transform ${completedOpen ? 'rotate-90' : ''}`}
                />
              </span>
            </button>

            {completedOpen && (
              <div className="space-y-0.5 pt-0.5">
                {completedCampaigns.map((c) => renderCampaignRow(c))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-3 py-2.5 border-t border-[var(--app-divider)] flex items-center justify-between text-[11px] text-[var(--app-text-muted)] shrink-0">
        <span className="font-mono">
          {totalActiveCount} {totalActiveCount === 1 ? 'activa' : 'activas'}
        </span>
        {isAdmin ? (
          <span className="inline-flex items-center gap-1 text-[var(--app-accent)] font-medium">
            <ShieldCheck size={12} weight="fill" />
            <span>Admin</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1">
            <LockSimple size={11} />
            <span>Solo lectura</span>
          </span>
        )}
      </div>
    </aside>
  )
}
