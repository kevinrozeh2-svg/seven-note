import React, { useState, useEffect, useMemo, useRef } from 'react'
import {
  Megaphone,
  Plus,
  MagnifyingGlass,
  Kanban,
  Table,
  SquaresFour,
  ArrowLeft,
  CheckCircle,
  Circle,
  Clock,
  Eye,
  Trash,
  FileText,
  LinkSimple,
  ArrowSquareOut,
  X,
  ShieldCheck,
  LockSimple,
  ListChecks,
  NotePencil,
  CaretDown,
  Check,
  Briefcase,
  RocketLaunch,
  FolderOpen,
  Buildings,
  Globe,
  At,
  ClipboardText,
  CalendarBlank,
  Flame,
  Quotes,
  Broadcast,
  PaintBrush,
  MicrophoneStage,
  TrendUp,
  ArrowRight,
  SidebarSimple
} from '@phosphor-icons/react'
import { CampaignsSidebar } from '../marketing/CampaignsSidebar'
import { AppleEmoji } from '../ui/AppleEmoji'
import {
  CAMPAIGN_CHANNELS,
  CAMPAIGN_STATUS_META,
  CAMPAIGN_STATUS_ORDER,
  DELIVERABLE_STATUS_META,
  DELIVERABLE_STATUS_ORDER,
  createStructuredCampaign,
  getCampaignActionProgress,
  getChannelLabel,
  loadMarketingCampaigns,
  parseCampaignFromText,
  saveMarketingCampaigns,
  subscribeMarketingCampaigns,
  syncDeleteMarketingCampaign,
  syncPullMarketingCampaigns,
  syncPushMarketingCampaign,
  type CampaignChannel,
  type CampaignDeliverable,
  type CampaignFeedPillar,
  type CampaignOwnerScope,
  type CampaignStatus,
  type MarketingCampaign
} from '../../lib/marketingCampaigns'
import {
  loadHomeWallpaperPrefs,
  subscribeHomeWallpaperPrefs,
  type HomeWallpaperPrefs
} from '../../lib/homeWallpapers'
import { AmbientGlowBackdrop } from '../ui/AmbientGlowBackdrop'
import { type WorkspaceItem } from '../../db'
import { TEAM_MEMBERS, type TeamMember } from '../../lib/teamAuth'
import { toast } from '../../lib/toast'

export interface MarketingCampaignsPageProps {
  isAdmin: boolean
  currentMember?: TeamMember
  workspaces: WorkspaceItem[]
  onOpenWorkspace: (workspaceId: string) => void
  onCreateLinkedWorkspace?: (campaignTitle: string, viewMode: 'doc' | 'canvas') => Promise<WorkspaceItem | null>
  wallpaperHandledByShell?: boolean
}

type HubViewMode = 'gallery' | 'kanban' | 'table'
type DetailTab = 'doc' | 'workspace'
type ScopeFilter = 'all' | CampaignOwnerScope
type CreateMode = 'quick' | 'paste'

const ACCENT_BG = 'bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white'

const CLEAN_CARD_CLASS =
  'rounded-xl border border-[var(--app-border)] bg-[var(--app-bg-secondary)]/90 backdrop-blur-md'

function getOwnerMeta(ownerName?: string) {
  const clean = (ownerName || '').trim()
  const match = TEAM_MEMBERS.find(
    (m) => m.name.toLowerCase() === clean.toLowerCase() || m.fullName.toLowerCase() === clean.toLowerCase()
  )
  if (match) {
    return { name: match.name, initial: match.initial, color: match.color }
  }
  const initial = clean ? clean.slice(0, 1).toUpperCase() : 'E'
  return { name: clean || 'Equipo', initial, color: '#7c3aed' }
}

function normalizeUrlHref(raw?: string): string | null {
  if (!raw?.trim()) return null
  const trimmed = raw.trim()
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

function AutoTextarea({
  value,
  onChange,
  placeholder,
  disabled,
  className = '',
  minRows = 2
}: {
  value: string
  onChange: (val: string) => void
  placeholder?: string
  disabled?: boolean
  className?: string
  minRows?: number
}) {
  const ref = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value])

  if (disabled) {
    return (
      <div className={`whitespace-pre-wrap leading-relaxed ${className}`}>
        {value?.trim() ? (
          value
        ) : (
          <span className="text-[var(--app-text-muted)] italic">Sin contenido aún</span>
        )}
      </div>
    )
  }

  return (
    <textarea
      ref={ref}
      rows={minRows}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className={`w-full bg-transparent outline-none resize-none overflow-hidden leading-relaxed select-text placeholder:text-[var(--app-text-muted)]/65 ${className}`}
    />
  )
}

interface PrismMenuOption<T extends string> {
  value: T
  label: string
  dotClass?: string
}

function PrismDropdown<T extends string>({
  ariaLabel,
  value,
  options,
  onChange,
  disabled = false,
  triggerClassName = '',
  align = 'left'
}: {
  ariaLabel: string
  value: T
  options: PrismMenuOption<T>[]
  onChange: (val: T) => void
  disabled?: boolean
  triggerClassName?: string
  align?: 'left' | 'right'
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  const selected = options.find((o) => o.value === value) || options[0]

  return (
    <div ref={ref} className="relative inline-flex">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        disabled={disabled}
        onClick={() => !disabled && setOpen((p) => !p)}
        className={`h-8 px-3 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg-secondary)]/90 text-xs font-medium text-[var(--app-text-primary)] inline-flex items-center justify-between gap-2 transition ${
          disabled ? 'opacity-75 cursor-default' : 'hover:bg-[var(--app-hover)] cursor-pointer'
        } ${triggerClassName}`}
      >
        <span className="inline-flex items-center gap-1.5 truncate">
          {selected?.dotClass && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${selected.dotClass}`} />}
          <span className="truncate">{selected?.label}</span>
        </span>
        {!disabled && (
          <CaretDown
            size={12}
            className={`text-[var(--app-text-muted)] shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          />
        )}
      </button>

      {open && !disabled && (
        <div
          className={`absolute z-50 mt-1.5 top-full min-w-[180px] max-h-64 overflow-y-auto custom-scrollbar rounded-lg border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)] p-1 shadow-xl ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          {options.map((opt) => {
            const active = opt.value === value
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value)
                  setOpen(false)
                }}
                className={`w-full px-3 py-1.5 rounded-xl text-xs flex items-center justify-between gap-2 transition cursor-pointer ${
                  active
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)] font-medium'
                    : 'text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
                }`}
              >
                <span className="inline-flex items-center gap-2 truncate">
                  {opt.dotClass && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${opt.dotClass}`} />}
                  <span className="truncate">{opt.label}</span>
                </span>
                {active && <Check size={12} weight="bold" className="shrink-0" />}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

function ClientOwnerBadge({ campaign, compact = false }: { campaign: MarketingCampaign; compact?: boolean }) {
  const isInternal = campaign.ownerScope === 'internal'
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border border-[var(--app-border)] bg-[var(--app-bg-primary)]/60 font-medium text-[var(--app-text-secondary)] max-w-full ${
        compact ? 'px-2 py-0.5 text-[10.5px]' : 'px-2.5 py-0.5 text-[11px]'
      }`}
    >
      <span className="truncate">{campaign.clientName || (isInternal ? 'Estudio Seven' : 'Cliente')}</span>
    </span>
  )
}

const DOC_SECTIONS = [
  { id: 'sec-1', num: '01', label: 'Objetivo', emoji: '🎯' },
  { id: 'sec-2', num: '02', label: 'Público', emoji: '👥' },
  { id: 'sec-3', num: '03', label: 'El Enemigo', emoji: '🔥' },
  { id: 'sec-4', num: '04', label: 'Concepto', emoji: '💡' },
  { id: 'sec-5', num: '05', label: 'Mensajes Clave', emoji: '💬' },
  { id: 'sec-6', num: '06', label: 'The Feeds', emoji: '🎬' },
  { id: 'sec-7', num: '07', label: 'Identidad', emoji: '🎨' },
  { id: 'sec-8', num: '08', label: 'Acciones', emoji: '⚡' },
  { id: 'sec-9', num: '09', label: 'Qué se espera', emoji: '🚀' },
  { id: 'sec-10', num: '10', label: 'Medición', emoji: '📊' }
] as const

export function MarketingCampaignsPage({
  isAdmin,
  currentMember,
  workspaces,
  onOpenWorkspace,
  onCreateLinkedWorkspace,
  wallpaperHandledByShell = false
}: MarketingCampaignsPageProps) {
  const [wallpaperPrefs, setWallpaperPrefs] = useState<HomeWallpaperPrefs>(() =>
    loadHomeWallpaperPrefs()
  )
  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>(() => loadMarketingCampaigns())
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null)
  const [campaignsSidebarOpen, setCampaignsSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  )
  const [hubView, setHubView] = useState<HubViewMode>('gallery')
  const [detailTab, setDetailTab] = useState<DetailTab>('doc')
  const [activeSectionId, setActiveSectionId] = useState<string>('all')

  // Hub filters
  const [searchQuery, setSearchQuery] = useState('')
  const [scopeFilter, setScopeFilter] = useState<ScopeFilter>('all')
  const [clientFilter, setClientFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | CampaignStatus>('all')

  // Drag & drop for Kanban (admins only)
  const [draggedCampaignId, setDraggedCampaignId] = useState<string | null>(null)
  const [dragOverStatus, setDragOverStatus] = useState<CampaignStatus | null>(null)

  // Quick Create panel
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [createMode, setCreateMode] = useState<CreateMode>('quick')
  const [createScope, setCreateScope] = useState<CampaignOwnerScope>('internal')
  const [createClientName, setCreateClientName] = useState('Estudio Seven')
  const [createTitle, setCreateTitle] = useState('')
  const [createAccountHandle, setCreateAccountHandle] = useState('@estudio_seven')
  const [pasteRawText, setPasteRawText] = useState('')

  // Detail quick inputs
  const [newPrepAction, setNewPrepAction] = useState('')
  const [newWeeklyAction, setNewWeeklyAction] = useState('')
  const [newConvAction, setNewConvAction] = useState('')
  const [newDeliverableTitle, setNewDeliverableTitle] = useState('')
  const [newDeliverableChannel, setNewDeliverableChannel] = useState<CampaignChannel>('instagram')
  const [docSearchQuery, setDocSearchQuery] = useState('')
  const [isLinkPickerOpen, setIsLinkPickerOpen] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)

  useEffect(() => {
    return subscribeHomeWallpaperPrefs(setWallpaperPrefs)
  }, [])

  useEffect(() => {
    const unsub = subscribeMarketingCampaigns(() => {
      setCampaigns(loadMarketingCampaigns())
    })
    void syncPullMarketingCampaigns().then((merged) => {
      if (merged) setCampaigns(merged)
    })
    return unsub
  }, [])

  const knownClientNames = useMemo(() => {
    const set = new Set<string>()
    for (const c of campaigns) {
      if (c.clientName.trim()) set.add(c.clientName.trim())
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'))
  }, [campaigns])

  const persistUpdate = (nextList: MarketingCampaign[], updatedCampaign?: MarketingCampaign) => {
    setCampaigns(nextList)
    saveMarketingCampaigns(nextList)
    if (updatedCampaign) {
      void syncPushMarketingCampaign(updatedCampaign)
    }
  }

  const updateCampaign = (id: string, updater: (c: MarketingCampaign) => MarketingCampaign) => {
    if (!isAdmin) return
    let updatedRef: MarketingCampaign | undefined
    const next = campaigns.map((c) => {
      if (c.id !== id) return c
      const nextItem = { ...updater(c), updatedAt: Date.now() }
      updatedRef = nextItem
      return nextItem
    })
    persistUpdate(next, updatedRef)
  }

  const openQuickCreate = (
    modeOrOpts:
      | CreateMode
      | { mode?: CreateMode; scope?: CampaignOwnerScope; clientName?: string } = 'quick'
  ) => {
    const opts = typeof modeOrOpts === 'string' ? { mode: modeOrOpts } : modeOrOpts
    const nextMode = opts.mode || 'quick'
    const nextScope = opts.scope || 'internal'
    const nextClient =
      opts.clientName !== undefined
        ? opts.clientName
        : nextScope === 'internal'
        ? 'Estudio Seven'
        : ''
    setCreateMode(nextMode)
    setCreateScope(nextScope)
    setCreateClientName(nextClient)
    setCreateAccountHandle(nextScope === 'internal' ? '@estudio_seven' : '')
    setCreateTitle('')
    setPasteRawText('')
    setSelectedCampaignId(null)
    setIsCreateOpen(true)
  }

  const handleCreateScopeChange = (scope: CampaignOwnerScope) => {
    setCreateScope(scope)
    if (scope === 'internal') {
      setCreateClientName('Estudio Seven')
      setCreateAccountHandle('@estudio_seven')
    } else {
      if (createClientName === 'Estudio Seven') setCreateClientName('')
      if (createAccountHandle === '@estudio_seven') setCreateAccountHandle('')
    }
  }

  const handleSubmitQuickCreate = (e: React.FormEvent) => {
    e.preventDefault()
    if (!isAdmin) return
    const clientName = createClientName.trim() || (createScope === 'internal' ? 'Estudio Seven' : '')
    if (!clientName) {
      toast.error('Indica para qué cliente o marca es la campaña')
      return
    }

    if (createMode === 'paste') {
      if (!pasteRawText.trim()) {
        toast.error('Pega el texto de la campaña para importarla')
        return
      }
      const parsed = parseCampaignFromText(pasteRawText, {
        ownerScope: createScope,
        clientName,
        ownerName: currentMember?.name || 'Equipo',
        createdBy: currentMember?.name || 'Admin'
      })
      const next = [parsed, ...campaigns]
      persistUpdate(next, parsed)
      setIsCreateOpen(false)
      setSelectedCampaignId(parsed.id)
      setDetailTab('doc')
      toast.success(`Campaña "${parsed.title}" importada y organizada`)
      return
    }

    const cleanTitle = createTitle.trim()
    if (!cleanTitle) {
      toast.error('Escribe el nombre de la campaña')
      return
    }

    const created = createStructuredCampaign({
      title: cleanTitle,
      ownerScope: createScope,
      clientName,
      accountHandle: createAccountHandle,
      websiteUrl: createScope === 'internal' ? 'https://www.sevenestudio.com/' : '',
      ownerName: currentMember?.name || 'Equipo',
      createdBy: currentMember?.name || 'Admin',
      useSevenBlueprint: false
    })
    const next = [created, ...campaigns]
    persistUpdate(next, created)
    setIsCreateOpen(false)
    setSelectedCampaignId(created.id)
    setDetailTab('doc')
    toast.success(`Campaña "${created.title}" creada`)
  }

  const handleDeleteCampaign = (id: string) => {
    if (!isAdmin) return
    const target = campaigns.find((c) => c.id === id)
    const next = campaigns.filter((c) => c.id !== id)
    setCampaigns(next)
    saveMarketingCampaigns(next)
    void syncDeleteMarketingCampaign(id)
    setConfirmDeleteId(null)
    if (selectedCampaignId === id) {
      setSelectedCampaignId(null)
    }
    if (target) {
      toast.success(`Campaña "${target.title}" eliminada`)
    }
  }

  const selectedCampaign = useMemo(
    () => campaigns.find((c) => c.id === selectedCampaignId) || null,
    [campaigns, selectedCampaignId]
  )

  const filteredCampaigns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return campaigns.filter((c) => {
      if (scopeFilter !== 'all' && c.ownerScope !== scopeFilter) return false
      if (clientFilter !== 'all' && c.clientName.trim() !== clientFilter) return false
      if (statusFilter !== 'all' && c.status !== statusFilter) return false
      if (q) {
        const hay = `${c.title} ${c.subtitle} ${c.clientName} ${c.accountHandle} ${c.ownerName} ${c.objective} ${c.conceptQuote}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [campaigns, searchQuery, scopeFilter, clientFilter, statusFilter])

  const publicWorkspaces = useMemo(
    () => workspaces.filter((w) => !w.isDeleted && !w.isPrivate),
    [workspaces]
  )

  const handleAddDeliverable = (e: React.FormEvent) => {
    e.preventDefault()
    if (!isAdmin || !selectedCampaign) return
    const title = newDeliverableTitle.trim()
    if (!title) return
    const item: CampaignDeliverable = {
      id: crypto.randomUUID(),
      title,
      channel: newDeliverableChannel,
      assignee: selectedCampaign.ownerName || 'Equipo',
      dueDate: '',
      status: 'todo'
    }
    updateCampaign(selectedCampaign.id, (c) => ({
      ...c,
      deliverables: [...c.deliverables, item]
    }))
    setNewDeliverableTitle('')
  }

  const cycleDeliverableStatus = (deliverableId: string) => {
    if (!isAdmin || !selectedCampaign) return
    updateCampaign(selectedCampaign.id, (c) => ({
      ...c,
      deliverables: c.deliverables.map((d) => {
        if (d.id !== deliverableId) return d
        const idx = DELIVERABLE_STATUS_ORDER.indexOf(d.status)
        const nextStatus = DELIVERABLE_STATUS_ORDER[(idx + 1) % DELIVERABLE_STATUS_ORDER.length]
        return { ...d, status: nextStatus }
      })
    }))
  }

  const handleCreateAndLinkWorkspace = async (mode: 'doc' | 'canvas') => {
    if (!isAdmin || !selectedCampaign || !onCreateLinkedWorkspace) return
    const created = await onCreateLinkedWorkspace(selectedCampaign.title, mode)
    if (!created) return
    updateCampaign(selectedCampaign.id, (c) => ({
      ...c,
      linkedWorkspaceIds: Array.from(new Set([...c.linkedWorkspaceIds, created.id]))
    }))
    onOpenWorkspace(created.id)
  }

  const shellRootClass = `relative flex-1 flex flex-row h-full w-full overflow-hidden ${
    wallpaperHandledByShell ? 'bg-transparent' : 'bg-[var(--app-bg-primary)]'
  } text-[var(--app-text-primary)] select-none sn-view-enter`

  const campaignDocSections = useMemo(() => {
    const base = DOC_SECTIONS.map((s) => ({
      id: s.id as string,
      num: s.num as string,
      label: s.label as string,
      emoji: s.emoji as string
    }))
    if (!selectedCampaign?.customBlocks?.length) return base
    const extras = selectedCampaign.customBlocks.map((b, idx) => ({
      id: `custom-${b.id}`,
      num: String(11 + idx).padStart(2, '0'),
      label: b.title.trim() || `Bloque ${11 + idx}`,
      emoji: '✨'
    }))
    return [...base, ...extras]
  }, [selectedCampaign])

  const selectedSectionFilled = useMemo<Record<string, boolean>>(() => {
    if (!selectedCampaign) return {}
    const actionProg = getCampaignActionProgress(selectedCampaign)
    const enemyCombined = [selectedCampaign.enemySummary, ...selectedCampaign.enemyPoints]
      .filter(Boolean)
      .join('\n')
    const conceptCombined = [selectedCampaign.conceptQuote, selectedCampaign.conceptDescription]
      .filter(Boolean)
      .join('\n\n')
    const map: Record<string, boolean> = {
      'sec-1': Boolean(selectedCampaign.objective.trim()),
      'sec-2': Boolean(selectedCampaign.audience.trim()),
      'sec-3': Boolean(enemyCombined.trim()),
      'sec-4': Boolean(conceptCombined.trim()),
      'sec-5': selectedCampaign.keyMessages.length > 0,
      'sec-6': selectedCampaign.feeds.length > 0,
      'sec-7': Boolean(selectedCampaign.visualIdentity.trim() || selectedCampaign.verbalIdentity.trim()),
      'sec-8': actionProg.total > 0 || Boolean(selectedCampaign.actions.publishingRules.trim()),
      'sec-9': Boolean(
        selectedCampaign.expectations.marketing.trim() ||
          selectedCampaign.expectations.strategy.trim() ||
          selectedCampaign.expectations.sales.trim()
      ),
      'sec-10': selectedCampaign.measurement.some((m) => Boolean(m.description.trim() || m.actual.trim()))
    }
    for (const b of selectedCampaign.customBlocks || []) {
      map[`custom-${b.id}`] = Boolean(b.content.trim())
    }
    return map
  }, [selectedCampaign])

  const handleSelectSection = (id: string) => {
    setDetailTab('doc')
    setActiveSectionId(id)
  }

  const handleAddCustomBlock = () => {
    if (!isAdmin || !selectedCampaign) return
    const nextNum = 11 + (selectedCampaign.customBlocks?.length || 0)
    const newBlock = {
      id: crypto.randomUUID(),
      title: `Bloque ${nextNum}`,
      content: ''
    }
    updateCampaign(selectedCampaign.id, (c) => ({
      ...c,
      customBlocks: [...(c.customBlocks || []), newBlock]
    }))
    setDetailTab('doc')
    setActiveSectionId(`custom-${newBlock.id}`)
    toast.success('Bloque añadido al mapa')
  }

  const sidebarNode = (
    <CampaignsSidebar
      campaigns={campaigns}
      selectedCampaignId={selectedCampaignId}
      selectedCampaign={selectedCampaign}
      docSections={campaignDocSections}
      sectionFilled={selectedSectionFilled}
      activeSectionId={activeSectionId}
      onSelectSection={handleSelectSection}
      onAddCustomBlock={handleAddCustomBlock}
      activeClientFilter={clientFilter}
      activeScopeFilter={scopeFilter}
      isAdmin={isAdmin}
      isOpen={campaignsSidebarOpen}
      onToggleOpen={() => setCampaignsSidebarOpen((p) => !p)}
      onSelectOverview={() => {
        setSelectedCampaignId(null)
        setActiveSectionId('all')
        setScopeFilter('all')
        setClientFilter('all')
      }}
      onSelectCampaign={(id) => {
        setSelectedCampaignId(id)
        setActiveSectionId('all')
        setDetailTab('doc')
      }}
      onFilterByScope={(scope, clientName) => {
        setSelectedCampaignId(null)
        setActiveSectionId('all')
        setScopeFilter(scope)
        setClientFilter(clientName || 'all')
      }}
      onQuickCreate={(opts) => openQuickCreate(opts)}
      onRequestDeleteCampaign={(id) => setConfirmDeleteId(id)}
    />
  )

  const deleteModalNode =
    confirmDeleteId && isAdmin ? (
      <div
        className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
        onClick={() => setConfirmDeleteId(null)}
      >
        <div
          className="relative w-full max-w-sm rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)] p-5 space-y-4 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="space-y-1">
            <h3 className="text-sm font-semibold">¿Eliminar campaña?</h3>
            <p className="text-xs text-[var(--app-text-secondary)]">
              Se eliminará esta campaña. Las notas o lienzos vinculados no se borran.
            </p>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmDeleteId(null)}
              className="h-8 px-4 rounded-full border border-[var(--app-border-strong)] text-xs text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => handleDeleteCampaign(confirmDeleteId)}
              className="h-8 px-4 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium cursor-pointer"
            >
              Eliminar
            </button>
          </div>
        </div>
      </div>
    ) : null

  // ============================================================================
  // DETAIL VIEW — EDITORIAL, ORGANIC & RHYTHMIC CAMPAIGN CANVAS
  // ============================================================================
  if (selectedCampaign) {
    const statusMeta = CAMPAIGN_STATUS_META[selectedCampaign.status]
    const actionProg = getCampaignActionProgress(selectedCampaign)
    const webHref = normalizeUrlHref(selectedCampaign.websiteUrl)

    const linkedWorkspaces = selectedCampaign.linkedWorkspaceIds
      .map((id) => workspaces.find((w) => w.id === id && !w.isDeleted))
      .filter((w): w is WorkspaceItem => Boolean(w))

    const linkableCandidates = publicWorkspaces.filter((w) => {
      if (selectedCampaign.linkedWorkspaceIds.includes(w.id)) return false
      const q = docSearchQuery.trim().toLowerCase()
      if (!q) return true
      return (w.title || '').toLowerCase().includes(q)
    })

    const enemyCombined = [selectedCampaign.enemySummary, ...selectedCampaign.enemyPoints]
      .filter(Boolean)
      .join('\n')

    const conceptCombined = [selectedCampaign.conceptQuote, selectedCampaign.conceptDescription]
      .filter(Boolean)
      .join('\n\n')

    const keyMessagesCombined = selectedCampaign.keyMessages.join('\n')

    const sectionFilled: Record<string, boolean> = {
      'sec-1': Boolean(selectedCampaign.objective.trim()),
      'sec-2': Boolean(selectedCampaign.audience.trim()),
      'sec-3': Boolean(enemyCombined.trim()),
      'sec-4': Boolean(conceptCombined.trim()),
      'sec-5': selectedCampaign.keyMessages.length > 0,
      'sec-6': selectedCampaign.feeds.length > 0,
      'sec-7': Boolean(selectedCampaign.visualIdentity.trim() || selectedCampaign.verbalIdentity.trim()),
      'sec-8': actionProg.total > 0 || Boolean(selectedCampaign.actions.publishingRules.trim()),
      'sec-9': Boolean(
        selectedCampaign.expectations.marketing.trim() ||
          selectedCampaign.expectations.strategy.trim() ||
          selectedCampaign.expectations.sales.trim()
      ),
      'sec-10': selectedCampaign.measurement.some((m) => Boolean(m.description.trim() || m.actual.trim()))
    }

    const filledCount = Object.values(sectionFilled).filter(Boolean).length

    const scrollToSection = (id: string) => {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }

    const renderPhaseTimeline = (
      letter: string,
      title: string,
      phaseKey: 'preparation' | 'weeklyExecution' | 'conversionFollowUp',
      draft: string,
      setDraft: (v: string) => void,
      placeholder: string,
      isLast = false,
      extra?: React.ReactNode
    ) => {
      const items = selectedCampaign.actions[phaseKey]
      const done = items.filter((i) => i.done).length
      return (
        <div className="relative flex gap-4">
          {/* Organic timeline connector */}
          <div className="flex flex-col items-center shrink-0">
            <span className="w-7 h-7 rounded-md bg-[var(--app-bg-secondary)] border border-[var(--app-border-strong)] text-xs font-mono font-semibold text-[var(--app-text-primary)] flex items-center justify-center">
              {letter}
            </span>
            {!isLast && <div className="w-px flex-1 my-2 bg-gradient-to-b from-[var(--prism-1)]/40 to-transparent" />}
          </div>

          <div className="flex-1 pb-6 space-y-2.5 min-w-0">
            <div className="flex items-center justify-between gap-2 pt-1">
              <h4 className="text-sm font-semibold text-[var(--app-text-primary)]">{title}</h4>
              {items.length > 0 && (
                <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-black/[0.06] dark:bg-white/[0.07] text-[var(--app-text-muted)]">
                  {done}/{items.length}
                </span>
              )}
            </div>

            <div className="space-y-1.5">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="group flex items-start gap-2.5 rounded-2xl px-3 py-2 bg-[var(--app-bg-primary)]/45 hover:bg-[var(--app-bg-primary)]/70 transition"
                >
                  <button
                    type="button"
                    disabled={!isAdmin}
                    onClick={() =>
                      updateCampaign(selectedCampaign.id, (c) => ({
                        ...c,
                        actions: {
                          ...c.actions,
                          [phaseKey]: c.actions[phaseKey].map((a) =>
                            a.id === item.id ? { ...a, done: !a.done } : a
                          )
                        }
                      }))
                    }
                    className={`mt-0.5 shrink-0 ${isAdmin ? 'cursor-pointer hover:scale-110 transition-transform' : 'cursor-default'}`}
                  >
                    {item.done ? (
                      <CheckCircle size={16} weight="fill" className="text-emerald-500" />
                    ) : (
                      <Circle size={16} className="text-[var(--app-text-muted)]" />
                    )}
                  </button>
                  {isAdmin ? (
                    <input
                      type="text"
                      value={item.text}
                      onChange={(e) =>
                        updateCampaign(selectedCampaign.id, (c) => ({
                          ...c,
                          actions: {
                            ...c.actions,
                            [phaseKey]: c.actions[phaseKey].map((a) =>
                              a.id === item.id ? { ...a, text: e.target.value } : a
                            )
                          }
                        }))
                      }
                      className={`flex-1 bg-transparent text-[13px] outline-none select-text ${
                        item.done ? 'line-through text-[var(--app-text-muted)]' : 'text-[var(--app-text-primary)]'
                      }`}
                    />
                  ) : (
                    <p
                      className={`flex-1 text-[13px] leading-relaxed ${
                        item.done ? 'line-through text-[var(--app-text-muted)]' : 'text-[var(--app-text-primary)]'
                      }`}
                    >
                      {item.text}
                    </p>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      aria-label="Eliminar acción"
                      onClick={() =>
                        updateCampaign(selectedCampaign.id, (c) => ({
                          ...c,
                          actions: {
                            ...c.actions,
                            [phaseKey]: c.actions[phaseKey].filter((a) => a.id !== item.id)
                          }
                        }))
                      }
                      className="opacity-0 group-hover:opacity-100 p-1 rounded-full text-[var(--app-text-muted)] hover:text-rose-400 cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {isAdmin && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  const clean = draft.trim()
                  if (!clean) return
                  updateCampaign(selectedCampaign.id, (c) => ({
                    ...c,
                    actions: {
                      ...c.actions,
                      [phaseKey]: [...c.actions[phaseKey], { id: crypto.randomUUID(), text: clean, done: false }]
                    }
                  }))
                  setDraft('')
                }}
                className="flex items-center gap-2 px-3 py-1.5 rounded-full border border-dashed border-[var(--app-border-strong)] hover:border-[var(--app-accent)]/50 transition"
              >
                <Plus size={13} className="text-[var(--app-text-muted)] shrink-0" />
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={placeholder}
                  className="flex-1 bg-transparent text-xs text-[var(--app-text-primary)] placeholder:text-[var(--app-text-muted)]/70 outline-none select-text"
                />
              </form>
            )}

            {extra}
          </div>
        </div>
      )
    }

    const currentSecIdx = campaignDocSections.findIndex((s) => s.id === activeSectionId)
    const prevSecItem = currentSecIdx > 0 ? campaignDocSections[currentSecIdx - 1] : null
    const nextSecItem =
      currentSecIdx >= 0 && currentSecIdx < campaignDocSections.length - 1
        ? campaignDocSections[currentSecIdx + 1]
        : null

    return (
      <div className={shellRootClass}>
        {sidebarNode}

        <div
          className={`relative z-10 flex-1 min-w-0 h-full overflow-y-auto overflow-x-hidden custom-scrollbar ${
            wallpaperHandledByShell ? 'bg-black/50 backdrop-blur-[2px]' : ''
          }`}
        >
          <div className="max-w-4xl mx-auto px-5 sm:px-8 pt-3 sm:pt-4 pb-8 space-y-2">
            {/* Compact Topbar (All controls above the centered emoji) */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                {!campaignsSidebarOpen && (
                  <button
                    type="button"
                    onClick={() => setCampaignsSidebarOpen(true)}
                    aria-label="Mostrar barra de campañas"
                    title="Mostrar barra de campañas"
                    className="h-7 w-7 rounded-md hover:bg-[var(--app-hover)] text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] inline-flex items-center justify-center transition cursor-pointer"
                  >
                    <SidebarSimple size={15} />
                  </button>
                )}

                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setDetailTab('doc')}
                    className={`h-7 px-2.5 rounded-md text-xs font-medium transition cursor-pointer ${
                      detailTab === 'doc'
                        ? 'bg-[var(--app-active)] text-[var(--app-text-primary)]'
                        : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
                    }`}
                  >
                    Estrategia
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailTab('workspace')}
                    className={`h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                      detailTab === 'workspace'
                        ? 'bg-[var(--app-active)] text-[var(--app-text-primary)]'
                        : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
                    }`}
                  >
                    <span>Notas y Piezas</span>
                    <span className="text-[10px] font-mono opacity-70">
                      {linkedWorkspaces.length + selectedCampaign.deliverables.length}
                    </span>
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {detailTab === 'doc' && activeSectionId !== 'all' && (
                  <div className="inline-flex items-center gap-0.5 mr-1">
                    <button
                      type="button"
                      disabled={!prevSecItem}
                      onClick={() => prevSecItem && setActiveSectionId(prevSecItem.id)}
                      aria-label={prevSecItem ? `Ir a ${prevSecItem.label}` : 'Anterior'}
                      title={prevSecItem ? prevSecItem.label : 'Sin sección anterior'}
                      className="h-7 w-7 rounded-md hover:bg-[var(--app-hover)] disabled:opacity-25 disabled:cursor-not-allowed text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] inline-flex items-center justify-center transition cursor-pointer"
                    >
                      <ArrowLeft size={14} />
                    </button>
                    <button
                      type="button"
                      disabled={!nextSecItem}
                      onClick={() => nextSecItem && setActiveSectionId(nextSecItem.id)}
                      aria-label={nextSecItem ? `Ir a ${nextSecItem.label}` : 'Siguiente'}
                      title={nextSecItem ? nextSecItem.label : 'Sin sección siguiente'}
                      className="h-7 w-7 rounded-md hover:bg-[var(--app-hover)] disabled:opacity-25 disabled:cursor-not-allowed text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] inline-flex items-center justify-center transition cursor-pointer"
                    >
                      <ArrowRight size={14} />
                    </button>
                  </div>
                )}

                <PrismDropdown
                  ariaLabel="Estado de la campaña"
                  value={selectedCampaign.status}
                  disabled={!isAdmin}
                  align="right"
                  options={CAMPAIGN_STATUS_ORDER.map((st) => ({
                    value: st,
                    label: CAMPAIGN_STATUS_META[st].label,
                    dotClass: CAMPAIGN_STATUS_META[st].dotClass
                  }))}
                  onChange={(st) => updateCampaign(selectedCampaign.id, (c) => ({ ...c, status: st }))}
                  triggerClassName="h-7 px-2.5 rounded-md border-transparent bg-transparent hover:bg-[var(--app-hover)] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]"
                />

                {!isAdmin && (
                  <span className="h-7 px-2 rounded-md text-[11px] text-[var(--app-text-muted)] inline-flex items-center gap-1">
                    <LockSimple size={11} />
                    <span>Lectura</span>
                  </span>
                )}

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(selectedCampaign.id)}
                    aria-label="Eliminar campaña"
                    className="h-7 w-7 rounded-md hover:bg-rose-500/12 text-[var(--app-text-muted)] hover:text-rose-400 flex items-center justify-center transition cursor-pointer"
                    title="Eliminar campaña"
                  >
                    <Trash size={14} />
                  </button>
                )}
              </div>
            </div>

            {/* Open Borderless Canvas — Centered 3D Apple Emoji + Title (No Cards) */}
            <div className="max-w-3xl mx-auto sm:-mt-8 pb-12 space-y-6">
            <header className="flex flex-col items-center text-center space-y-2 pb-5 border-b border-[var(--app-divider)]">
              {/* Centered 3D Apple Emoji */}
              <div>
                <AppleEmoji
                  emoji={
                    activeSectionId !== 'all'
                      ? campaignDocSections.find((s) => s.id === activeSectionId)?.emoji || '✨'
                      : selectedCampaign.ownerScope === 'internal'
                      ? '📣'
                      : '🏢'
                  }
                  size={52}
                />
              </div>

              {/* Section name (when focused) or Campaign Title */}
              {activeSectionId !== 'all' ? (
                <div className="space-y-1">
                  <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--app-text-primary)]">
                    {campaignDocSections.find((s) => s.id === activeSectionId)?.label || 'Sección'}
                  </h1>
                  <p className="text-xs text-[var(--app-text-muted)]">
                    {selectedCampaign.title}
                    {selectedCampaign.accountHandle ? ` · ${selectedCampaign.accountHandle}` : ''}
                  </p>
                </div>
              ) : (
                <div className="w-full space-y-1">
                  {isAdmin ? (
                    <>
                      <input
                        type="text"
                        value={selectedCampaign.title}
                        onChange={(e) =>
                          updateCampaign(selectedCampaign.id, (c) => ({ ...c, title: e.target.value }))
                        }
                        placeholder="Nombre de la campaña"
                        className="w-full bg-transparent text-center text-2xl sm:text-4xl font-semibold tracking-tight text-[var(--app-text-primary)] outline-none select-text"
                      />
                      <input
                        type="text"
                        value={selectedCampaign.subtitle}
                        onChange={(e) =>
                          updateCampaign(selectedCampaign.id, (c) => ({ ...c, subtitle: e.target.value }))
                        }
                        placeholder="Subtítulo (ej. Campaña de Lanzamiento)"
                        className="w-full bg-transparent text-center text-sm text-[var(--app-text-secondary)] outline-none select-text"
                      />
                    </>
                  ) : (
                    <>
                      <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight text-[var(--app-text-primary)]">
                        {selectedCampaign.title}
                      </h1>
                      {selectedCampaign.subtitle && (
                        <p className="text-sm text-[var(--app-text-secondary)]">{selectedCampaign.subtitle}</p>
                      )}
                    </>
                  )}
                </div>
              )}

              {/* Minimal centered owner & metadata row (only in overview) */}
              {activeSectionId === 'all' && (
                <div className="flex items-center justify-center gap-3 flex-wrap text-xs text-[var(--app-text-secondary)] pt-1">
                  {isAdmin ? (
                    <div className="inline-flex items-center p-0.5 rounded-full bg-black/[0.08] dark:bg-white/[0.08]">
                      <button
                        type="button"
                        onClick={() =>
                          updateCampaign(selectedCampaign.id, (c) => ({
                            ...c,
                            ownerScope: 'internal',
                            clientName: c.clientName || 'Estudio Seven'
                          }))
                        }
                        className={`h-6 px-2.5 rounded-md text-[11px] font-medium transition cursor-pointer ${
                          selectedCampaign.ownerScope === 'internal'
                            ? 'bg-[var(--app-active)] text-[var(--app-text-primary)]'
                            : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                        }`}
                      >
                        Estudio Seven
                      </button>
                      <button
                        type="button"
                        onClick={() => updateCampaign(selectedCampaign.id, (c) => ({ ...c, ownerScope: 'client' }))}
                        className={`h-6 px-2.5 rounded-full text-[11px] font-medium transition cursor-pointer ${
                          selectedCampaign.ownerScope === 'client'
                            ? 'bg-sky-500 text-white'
                            : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                        }`}
                      >
                        Cliente
                      </button>
                    </div>
                  ) : (
                    <ClientOwnerBadge campaign={selectedCampaign} compact />
                  )}

                  {isAdmin && selectedCampaign.ownerScope === 'client' && (
                    <input
                      type="text"
                      value={selectedCampaign.clientName}
                      onChange={(e) =>
                        updateCampaign(selectedCampaign.id, (c) => ({ ...c, clientName: e.target.value }))
                      }
                      placeholder="Cliente..."
                      className="h-6 px-2.5 rounded-full bg-black/[0.06] dark:bg-white/[0.07] text-xs font-medium text-[var(--app-text-primary)] outline-none w-36 text-center select-text"
                    />
                  )}

                  <span className="inline-flex items-center gap-1">
                    <At size={12} className="text-[var(--app-text-muted)]" />
                    {isAdmin ? (
                      <input
                        type="text"
                        value={selectedCampaign.accountHandle}
                        onChange={(e) =>
                          updateCampaign(selectedCampaign.id, (c) => ({ ...c, accountHandle: e.target.value }))
                        }
                        placeholder="@cuenta"
                        className="bg-transparent font-mono text-xs text-[var(--app-text-primary)] outline-none w-28 select-text"
                      />
                    ) : (
                      <span className="font-mono">{selectedCampaign.accountHandle || '—'}</span>
                    )}
                  </span>

                  <span className="inline-flex items-center gap-1">
                    <Globe size={12} className="text-[var(--app-text-muted)]" />
                    {isAdmin ? (
                      <input
                        type="text"
                        value={selectedCampaign.websiteUrl}
                        onChange={(e) =>
                          updateCampaign(selectedCampaign.id, (c) => ({ ...c, websiteUrl: e.target.value }))
                        }
                        placeholder="https://web..."
                        className="bg-transparent text-xs text-[var(--app-text-primary)] outline-none w-40 select-text"
                      />
                    ) : webHref ? (
                      <a href={webHref} target="_blank" rel="noreferrer" className="text-[var(--app-accent)] hover:underline">
                        {selectedCampaign.websiteUrl.replace(/^https?:\/\//i, '').replace(/\/$/, '')}
                      </a>
                    ) : (
                      <span>Sin web</span>
                    )}
                  </span>

                  <span className="inline-flex items-center gap-1">
                    <CalendarBlank size={12} className="text-[var(--app-text-muted)]" />
                    {isAdmin ? (
                      <input
                        type="text"
                        value={selectedCampaign.durationLabel}
                        onChange={(e) =>
                          updateCampaign(selectedCampaign.id, (c) => ({ ...c, durationLabel: e.target.value }))
                        }
                        placeholder="Duración..."
                        className="bg-transparent text-xs text-[var(--app-text-primary)] outline-none w-44 select-text"
                      />
                    ) : (
                      <span>{selectedCampaign.durationLabel || '—'}</span>
                    )}
                  </span>
                </div>
              )}
            </header>

            {detailTab === 'doc' ? (() => {
              const show = (id: string) => activeSectionId === 'all' || activeSectionId === id
              const isFocused = activeSectionId !== 'all'

              return (
              <div className="space-y-6">
                {/* Clean borderless sections with Apple 3D Emojis */}
                <div className="divide-y divide-[var(--app-divider)]">
                  {/* 01 OBJETIVO */}
                  {show('sec-1') && (
                    <section id="sec-1" className="py-5 first:pt-0 space-y-2.5 scroll-mt-6">
                      {!isFocused && (
                        <h2 className="flex items-center gap-2.5 text-base font-semibold text-[var(--app-text-primary)]">
                          <AppleEmoji emoji="🎯" size={20} />
                          <span>Objetivo</span>
                        </h2>
                      )}
                      <AutoTextarea
                        disabled={!isAdmin}
                        value={selectedCampaign.objective}
                        onChange={(val) => updateCampaign(selectedCampaign.id, (c) => ({ ...c, objective: val }))}
                        placeholder="¿Qué posicionamiento y resultados concretos buscamos lograr?"
                        className={isFocused ? 'text-[15.5px] leading-7 text-[var(--app-text-primary)]' : 'text-[14.5px] text-[var(--app-text-primary)]'}
                        minRows={activeSectionId === 'sec-1' ? 6 : 2}
                      />
                    </section>
                  )}

                  {/* 02 PÚBLICO */}
                  {show('sec-2') && (
                    <section id="sec-2" className="py-5 first:pt-0 space-y-2.5 scroll-mt-6">
                      {!isFocused && (
                        <h2 className="flex items-center gap-2.5 text-base font-semibold text-[var(--app-text-primary)]">
                          <AppleEmoji emoji="👥" size={20} />
                          <span>Público</span>
                        </h2>
                      )}
                      <AutoTextarea
                        disabled={!isAdmin}
                        value={selectedCampaign.audience}
                        onChange={(val) => updateCampaign(selectedCampaign.id, (c) => ({ ...c, audience: val }))}
                        placeholder="¿A quién le hablamos y qué situación vive hoy?"
                        className={isFocused ? 'text-[15.5px] leading-7 text-[var(--app-text-primary)]' : 'text-[14.5px] text-[var(--app-text-primary)]'}
                        minRows={activeSectionId === 'sec-2' ? 6 : 2}
                      />
                    </section>
                  )}

                  {/* 03 EL ENEMIGO */}
                  {show('sec-3') && (
                    <section id="sec-3" className="py-5 first:pt-0 space-y-2.5 scroll-mt-6">
                      {!isFocused && (
                        <h2 className="flex items-center gap-2.5 text-base font-semibold text-[var(--app-text-primary)]">
                          <AppleEmoji emoji="🔥" size={20} />
                          <span>El Enemigo</span>
                        </h2>
                      )}
                    <AutoTextarea
                      disabled={!isAdmin}
                      value={enemyCombined}
                      onChange={(val) => {
                        const lines = val.split('\n')
                        updateCampaign(selectedCampaign.id, (c) => ({
                          ...c,
                          enemySummary: lines[0] || '',
                          enemyPoints: lines.slice(1)
                        }))
                      }}
                      placeholder="¿Contra qué situación, hábito o dependencia pelea esta campaña?"
                      className="text-[14px] text-[var(--app-text-primary)]"
                      minRows={3}
                    />
                  </section>
                  )}

                  {/* 04 CONCEPTO */}
                  {show('sec-4') && (
                  <section id="sec-4" className="py-5 first:pt-0 space-y-2.5 scroll-mt-6">
                    {!isFocused && (
                      <h2 className="flex items-center gap-2.5 text-base font-semibold text-[var(--app-text-primary)]">
                        <AppleEmoji emoji="💡" size={20} />
                        <span>Concepto</span>
                      </h2>
                    )}
                    <AutoTextarea
                      disabled={!isAdmin}
                      value={conceptCombined}
                      onChange={(val) => {
                        const parts = val.split(/\n\n+/)
                        updateCampaign(selectedCampaign.id, (c) => ({
                          ...c,
                          conceptQuote: parts[0] || '',
                          conceptDescription: parts.slice(1).join('\n\n')
                        }))
                      }}
                      placeholder='Escribe la idea central (ej. "Seven abre sus cuartos.") y cómo cobra vida...'
                      className="text-[15px] text-[var(--app-text-primary)]"
                      minRows={3}
                    />
                  </section>
                  )}

                  {/* 05 MENSAJES CLAVE */}
                  {show('sec-5') && (
                  <section id="sec-5" className="py-5 first:pt-0 space-y-2.5 scroll-mt-6">
                    {!isFocused && (
                      <h2 className="flex items-center gap-2.5 text-base font-semibold text-[var(--app-text-primary)]">
                        <AppleEmoji emoji="💬" size={20} />
                        <span>Mensajes Clave</span>
                      </h2>
                    )}

                    {isAdmin ? (
                      <AutoTextarea
                        value={keyMessagesCombined}
                        onChange={(val) =>
                          updateCampaign(selectedCampaign.id, (c) => ({
                            ...c,
                            keyMessages: val.split('\n').filter((l) => l.trim().length > 0)
                          }))
                        }
                        placeholder="Escribe un hook o mensaje clave por línea..."
                        className="text-[14.5px] font-medium text-[var(--app-text-primary)] pl-4 border-l-2 border-[var(--app-accent)]"
                        minRows={2}
                      />
                    ) : selectedCampaign.keyMessages.length > 0 ? (
                      <div className="space-y-2.5">
                        {selectedCampaign.keyMessages.map((m, i) => (
                          <p
                            key={i}
                            className="text-[15px] font-medium text-[var(--app-text-primary)] pl-4 border-l-2 border-[var(--app-accent)] py-0.5 leading-snug"
                          >
                            {m}
                          </p>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[var(--app-text-muted)] italic">Sin mensajes clave aún</p>
                    )}
                  </section>
                  )}

                  {/* 06 THE FEEDS */}
                  {show('sec-6') && (
                  <section id="sec-6" className="py-5 first:pt-0 space-y-3.5 scroll-mt-6">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="flex items-center gap-2.5 text-base font-semibold text-[var(--app-text-primary)]">
                        <AppleEmoji emoji="🎬" size={20} />
                        <span>The Feeds</span>
                      </h2>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            const nextFeed: CampaignFeedPillar = {
                              id: crypto.randomUUID(),
                              name: '',
                              owner: selectedCampaign.ownerName || 'Equipo',
                              topic: '',
                              description: '',
                              kind: 'pillar'
                            }
                            updateCampaign(selectedCampaign.id, (c) => ({ ...c, feeds: [...c.feeds, nextFeed] }))
                          }}
                          className="h-7 px-3 rounded-full border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)]/80 hover:bg-[var(--app-hover)] text-[11px] font-medium text-[var(--app-text-primary)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus size={12} weight="bold" />
                          <span>Añadir Feed / Room</span>
                        </button>
                      )}
                    </div>

                    {selectedCampaign.feeds.length === 0 ? (
                      <div className="rounded-[24px] border border-dashed border-[var(--app-border-strong)] py-8 text-center text-xs text-[var(--app-text-muted)]">
                        Sin Feeds definidos aún.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {selectedCampaign.feeds.map((feed, idx) => (
                          <div
                            key={feed.id}
                            className="group relative rounded-xl border border-[var(--app-border)] bg-[var(--app-bg-secondary)]/70 p-4 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 flex-1 min-w-0">
                                <span className="w-6 h-6 rounded-md bg-[var(--app-hover)] text-[11px] font-mono font-semibold text-[var(--app-text-secondary)] flex items-center justify-center shrink-0">
                                  {idx + 1}
                                </span>
                                {isAdmin ? (
                                  <input
                                    type="text"
                                    value={feed.name}
                                    onChange={(e) =>
                                      updateCampaign(selectedCampaign.id, (c) => ({
                                        ...c,
                                        feeds: c.feeds.map((f) =>
                                          f.id === feed.id ? { ...f, name: e.target.value } : f
                                        )
                                      }))
                                    }
                                    placeholder="Ej. ROOM 0 — Marcos"
                                    className="flex-1 bg-transparent text-sm font-semibold text-[var(--app-text-primary)] outline-none select-text"
                                  />
                                ) : (
                                  <h3 className="text-sm font-semibold text-[var(--app-text-primary)] truncate">
                                    {feed.name || 'Sin nombre'}
                                  </h3>
                                )}
                              </div>
                              {isAdmin && (
                                <button
                                  type="button"
                                  aria-label="Eliminar feed"
                                  onClick={() =>
                                    updateCampaign(selectedCampaign.id, (c) => ({
                                      ...c,
                                      feeds: c.feeds.filter((f) => f.id !== feed.id)
                                    }))
                                  }
                                  className="opacity-0 group-hover:opacity-100 p-1 rounded-full text-[var(--app-text-muted)] hover:text-rose-400 cursor-pointer"
                                >
                                  <X size={13} />
                                </button>
                              )}
                            </div>
                            <AutoTextarea
                              disabled={!isAdmin}
                              value={feed.description}
                              onChange={(val) =>
                                updateCampaign(selectedCampaign.id, (c) => ({
                                  ...c,
                                  feeds: c.feeds.map((f) =>
                                    f.id === feed.id ? { ...f, description: val } : f
                                  )
                                }))
                              }
                              placeholder="¿De qué trata este pilar o formato?"
                              className="text-[13px] text-[var(--app-text-secondary)]"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                  )}

                  {/* 07 IDENTIDAD */}
                  {show('sec-7') && (
                  <section id="sec-7" className="py-5 first:pt-0 space-y-3.5 scroll-mt-6">
                    <h2 className="flex items-center gap-2.5 text-base font-semibold text-[var(--app-text-primary)]">
                      <AppleEmoji emoji="🎨" size={20} />
                      <span>Identidad</span>
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--app-text-secondary)]">
                          <AppleEmoji emoji="📸" size={14} />
                          Visual
                        </span>
                        <AutoTextarea
                          disabled={!isAdmin}
                          value={selectedCampaign.visualIdentity}
                          onChange={(val) => updateCampaign(selectedCampaign.id, (c) => ({ ...c, visualIdentity: val }))}
                          placeholder="Cámara, luz, encuadre, estética..."
                          className="text-[14px] text-[var(--app-text-primary)]"
                        />
                      </div>

                      <div className="space-y-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--app-text-secondary)]">
                          <AppleEmoji emoji="🎙️" size={14} />
                          Verbal
                        </span>
                        <AutoTextarea
                          disabled={!isAdmin}
                          value={selectedCampaign.verbalIdentity}
                          onChange={(val) => updateCampaign(selectedCampaign.id, (c) => ({ ...c, verbalIdentity: val }))}
                          placeholder="Tono de voz, estilo de copys..."
                          className="text-[14px] text-[var(--app-text-primary)]"
                        />
                      </div>
                    </div>
                  </section>
                  )}

                  {/* 08 ACCIONES */}
                  {show('sec-8') && (
                  <section id="sec-8" className="py-5 first:pt-0 space-y-4 scroll-mt-6">
                    <h2 className="flex items-center gap-2.5 text-base font-semibold text-[var(--app-text-primary)]">
                      <AppleEmoji emoji="⚡" size={20} />
                      <span>Acciones de la Campaña</span>
                    </h2>

                    <div className="pt-1">
                      {renderPhaseTimeline(
                        'A',
                        'Preparación antes de lanzar',
                        'preparation',
                        newPrepAction,
                        setNewPrepAction,
                        'Añadir acción de preparación y presionar Enter...'
                      )}

                      {renderPhaseTimeline(
                        'B',
                        'Ejecución semanal',
                        'weeklyExecution',
                        newWeeklyAction,
                        setNewWeeklyAction,
                        'Añadir acción semanal y presionar Enter...',
                        false,
                        <div className="mt-3 rounded-2xl border border-[var(--app-accent)]/20 bg-[var(--app-accent-soft)]/30 p-4 space-y-1.5">
                          <span className="text-[11px] font-semibold text-[var(--app-accent)]">
                            Reglas de publicación
                          </span>
                          <AutoTextarea
                            disabled={!isAdmin}
                            value={selectedCampaign.actions.publishingRules}
                            onChange={(val) =>
                              updateCampaign(selectedCampaign.id, (c) => ({
                                ...c,
                                actions: { ...c.actions, publishingRules: val }
                              }))
                            }
                            placeholder="Retención inicial, SEO en copy, CTAs, interacción en primeros 15–30 min..."
                            className="text-[13px] text-[var(--app-text-primary)]"
                          />
                        </div>
                      )}

                      {renderPhaseTimeline(
                        'C',
                        'Conversión y seguimiento',
                        'conversionFollowUp',
                        newConvAction,
                        setNewConvAction,
                        'Añadir acción de conversión o revisión mensual...',
                        true
                      )}
                    </div>
                  </section>
                  )}

                  {/* 09 QUÉ SE ESPERA */}
                  {show('sec-9') && (
                  <section id="sec-9" className="py-5 first:pt-0 space-y-3.5 scroll-mt-6">
                    <h2 className="flex items-center gap-2.5 text-base font-semibold text-[var(--app-text-primary)]">
                      <AppleEmoji emoji="🚀" size={20} />
                      <span>Qué se espera de la campaña</span>
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                      {(
                        [
                          { key: 'marketing', title: 'Marketing', emoji: '📣' },
                          { key: 'strategy', title: 'Estrategia', emoji: '🧭' },
                          { key: 'sales', title: 'Ventas', emoji: '💰' }
                        ] as const
                      ).map((b) => (
                        <div key={b.key} className="space-y-1.5">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--app-text-secondary)]">
                            <AppleEmoji emoji={b.emoji} size={14} />
                            {b.title}
                          </span>
                          <AutoTextarea
                            disabled={!isAdmin}
                            value={selectedCampaign.expectations[b.key]}
                            onChange={(val) =>
                              updateCampaign(selectedCampaign.id, (c) => ({
                                ...c,
                                expectations: { ...c.expectations, [b.key]: val }
                              }))
                            }
                            placeholder={`Impacto esperado en ${b.title.toLowerCase()}...`}
                            className="text-[13.5px] text-[var(--app-text-primary)]"
                            minRows={3}
                          />
                        </div>
                      ))}
                    </div>
                  </section>
                  )}

                  {/* 10 MEDICIÓN */}
                  {show('sec-10') && (
                  <section id="sec-10" className="py-5 first:pt-0 space-y-3.5 scroll-mt-6">
                    <h2 className="flex items-center gap-2.5 text-base font-semibold text-[var(--app-text-primary)]">
                      <AppleEmoji emoji="📊" size={20} />
                      <span>Medición</span>
                    </h2>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {selectedCampaign.measurement.map((m, idx) => (
                        <div
                          key={m.id}
                          className="rounded-[20px] border border-[var(--app-border)] bg-[var(--app-bg-primary)]/50 p-4 space-y-2.5"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="w-5 h-5 rounded-md bg-[var(--app-hover)] text-[10px] font-mono font-semibold text-[var(--app-text-secondary)] flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <span className="text-sm font-semibold text-[var(--app-text-primary)]">{m.title}</span>
                          </div>
                          <AutoTextarea
                            disabled={!isAdmin}
                            value={m.description}
                            onChange={(val) =>
                              updateCampaign(selectedCampaign.id, (c) => ({
                                ...c,
                                measurement: c.measurement.map((item) =>
                                  item.id === m.id ? { ...item, description: val } : item
                                )
                              }))
                            }
                            placeholder="¿Qué medimos aquí?"
                            className="text-xs text-[var(--app-text-secondary)]"
                          />
                          <div className="flex items-center gap-2 pt-1 flex-wrap">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/[0.05] dark:bg-white/[0.06] text-[11px]">
                              <span className="text-[var(--app-text-muted)]">Meta</span>
                              {isAdmin ? (
                                <input
                                  type="text"
                                  value={m.target}
                                  onChange={(e) =>
                                    updateCampaign(selectedCampaign.id, (c) => ({
                                      ...c,
                                      measurement: c.measurement.map((item) =>
                                        item.id === m.id ? { ...item, target: e.target.value } : item
                                      )
                                    }))
                                  }
                                  placeholder="—"
                                  className="w-16 bg-transparent font-mono text-[var(--app-text-primary)] outline-none select-text"
                                />
                              ) : (
                                <span className="font-mono">{m.target || '—'}</span>
                              )}
                            </span>
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--app-accent-soft)] text-[11px] text-[var(--app-accent)]">
                              <span>Real</span>
                              {isAdmin ? (
                                <input
                                  type="text"
                                  value={m.actual}
                                  onChange={(e) =>
                                    updateCampaign(selectedCampaign.id, (c) => ({
                                      ...c,
                                      measurement: c.measurement.map((item) =>
                                        item.id === m.id ? { ...item, actual: e.target.value } : item
                                      )
                                    }))
                                  }
                                  placeholder="—"
                                  className="w-16 bg-transparent font-mono font-semibold text-[var(--app-text-primary)] outline-none select-text"
                                />
                              ) : (
                                <span className="font-mono font-semibold">{m.actual || '—'}</span>
                              )}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                  )}

                  {/* CUSTOM BLOCKS */}
                  {(selectedCampaign.customBlocks || []).map((block, idx) => {
                    const secId = `custom-${block.id}`
                    if (!show(secId)) return null
                    const num = String(11 + idx).padStart(2, '0')
                    return (
                      <section key={block.id} id={secId} className="group py-5 first:pt-0 space-y-2.5 scroll-mt-6">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 flex-1 min-w-0">
                            <AppleEmoji emoji="✨" size={20} className="shrink-0" />
                            {isAdmin ? (
                              <input
                                type="text"
                                value={block.title}
                                onChange={(e) =>
                                  updateCampaign(selectedCampaign.id, (c) => ({
                                    ...c,
                                    customBlocks: (c.customBlocks || []).map((b) =>
                                      b.id === block.id ? { ...b, title: e.target.value } : b
                                    )
                                  }))
                                }
                                placeholder="Título del bloque..."
                                className="w-full bg-transparent text-base font-semibold text-[var(--app-text-primary)] outline-none select-text"
                              />
                            ) : (
                              <h2 className="text-base font-semibold text-[var(--app-text-primary)]">
                                {block.title || `Bloque ${num}`}
                              </h2>
                            )}
                          </div>
                          {isAdmin && (
                            <button
                              type="button"
                              aria-label="Eliminar bloque"
                              onClick={() => {
                                updateCampaign(selectedCampaign.id, (c) => ({
                                  ...c,
                                  customBlocks: (c.customBlocks || []).filter((b) => b.id !== block.id)
                                }))
                                if (activeSectionId === secId) setActiveSectionId('all')
                              }}
                              className="opacity-0 group-hover:opacity-100 p-1 rounded-full text-[var(--app-text-muted)] hover:text-rose-400 hover:bg-rose-500/12 transition cursor-pointer"
                              title="Eliminar bloque"
                            >
                              <Trash size={13} />
                            </button>
                          )}
                        </div>
                        <AutoTextarea
                          disabled={!isAdmin}
                          value={block.content}
                          onChange={(val) =>
                            updateCampaign(selectedCampaign.id, (c) => ({
                              ...c,
                              customBlocks: (c.customBlocks || []).map((b) =>
                                b.id === block.id ? { ...b, content: val } : b
                              )
                            }))
                          }
                          placeholder="Escribe aquí el contenido de este bloque..."
                          className={isFocused ? 'text-[15.5px] leading-7 text-[var(--app-text-primary)]' : 'text-[14.5px] text-[var(--app-text-primary)]'}
                          minRows={activeSectionId === secId ? 6 : 2}
                        />
                      </section>
                    )
                  })}

                  {isAdmin && activeSectionId === 'all' && (
                    <div className="pt-4">
                      <button
                        type="button"
                        onClick={handleAddCustomBlock}
                        className="h-9 px-4 rounded-full border border-dashed border-[var(--app-border-strong)] hover:border-[var(--app-accent)]/60 text-xs font-medium text-[var(--app-text-muted)] hover:text-[var(--app-accent)] inline-flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <Plus size={14} weight="bold" />
                        <span>Añadir bloque</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
              )
            })() : (
              /* TAB 2: NOTAS Y PIEZAS VINCULADAS */
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className={`lg:col-span-6 p-5 space-y-4 ${CLEAN_CARD_CLASS}`}>
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold uppercase tracking-widest text-[var(--app-accent)]">
                      Piezas en curso
                    </h2>
                    <span className="text-[11px] font-mono text-[var(--app-text-muted)]">
                      {selectedCampaign.deliverables.filter((d) => d.status === 'published').length}/
                      {selectedCampaign.deliverables.length}
                    </span>
                  </div>

                  {isAdmin && (
                    <form onSubmit={handleAddDeliverable} className="flex items-center gap-2 flex-wrap">
                      <input
                        type="text"
                        value={newDeliverableTitle}
                        onChange={(e) => setNewDeliverableTitle(e.target.value)}
                        placeholder="Nueva pieza (ej. Reel Room 707)..."
                        className="flex-1 min-w-[160px] h-8 px-3.5 rounded-full border border-[var(--app-border)] bg-[var(--app-bg-primary)]/65 text-xs outline-none focus:border-[var(--app-accent)] select-text"
                      />
                      <PrismDropdown
                        ariaLabel="Canal"
                        value={newDeliverableChannel}
                        options={CAMPAIGN_CHANNELS.map((ch) => ({ value: ch.id, label: ch.short }))}
                        onChange={(ch) => setNewDeliverableChannel(ch)}
                      />
                      <button
                        type="submit"
                        aria-label="Añadir pieza"
                        className={`h-8 w-8 rounded-md flex items-center justify-center cursor-pointer transition ${ACCENT_BG}`}
                      >
                        <Plus size={14} weight="bold" />
                      </button>
                    </form>
                  )}

                  {selectedCampaign.deliverables.length === 0 ? (
                    <p className="py-8 text-center text-xs text-[var(--app-text-muted)]">Sin piezas aún.</p>
                  ) : (
                    <div className="space-y-2">
                      {selectedCampaign.deliverables.map((d) => {
                        const dMeta = DELIVERABLE_STATUS_META[d.status]
                        return (
                          <div
                            key={d.id}
                            className="group rounded-2xl border border-[var(--app-border)] bg-[var(--app-bg-primary)]/50 px-3.5 py-2.5 flex items-center justify-between gap-2.5"
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <button
                                type="button"
                                disabled={!isAdmin}
                                onClick={() => cycleDeliverableStatus(d.id)}
                                className={isAdmin ? 'cursor-pointer' : 'cursor-default'}
                              >
                                {d.status === 'published' ? (
                                  <CheckCircle size={16} weight="fill" className="text-emerald-500" />
                                ) : d.status === 'review' ? (
                                  <Eye size={16} className="text-violet-400" />
                                ) : d.status === 'in_progress' ? (
                                  <Clock size={16} className="text-amber-500" />
                                ) : (
                                  <Circle size={16} className="text-[var(--app-text-muted)]" />
                                )}
                              </button>
                              <div className="min-w-0">
                                <p
                                  className={`text-xs font-medium truncate ${
                                    d.status === 'published'
                                      ? 'line-through text-[var(--app-text-muted)]'
                                      : 'text-[var(--app-text-primary)]'
                                  }`}
                                >
                                  {d.title}
                                </p>
                                <span className="text-[10px] text-[var(--app-text-muted)]">
                                  {getChannelLabel(d.channel)}
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <PrismDropdown
                                ariaLabel={`Estado de ${d.title}`}
                                value={d.status}
                                disabled={!isAdmin}
                                align="right"
                                options={DELIVERABLE_STATUS_ORDER.map((st) => ({
                                  value: st,
                                  label: DELIVERABLE_STATUS_META[st].label,
                                  dotClass: DELIVERABLE_STATUS_META[st].dotClass
                                }))}
                                onChange={(st) =>
                                  updateCampaign(selectedCampaign.id, (c) => ({
                                    ...c,
                                    deliverables: c.deliverables.map((item) =>
                                      item.id === d.id ? { ...item, status: st } : item
                                    )
                                  }))
                                }
                                triggerClassName={`h-6 px-2.5 text-[10px] ${dMeta.pillClass}`}
                              />
                              {isAdmin && (
                                <button
                                  type="button"
                                  aria-label={`Eliminar ${d.title}`}
                                  onClick={() =>
                                    updateCampaign(selectedCampaign.id, (c) => ({
                                      ...c,
                                      deliverables: c.deliverables.filter((item) => item.id !== d.id)
                                    }))
                                  }
                                  className="opacity-0 group-hover:opacity-100 p-1 rounded-full text-[var(--app-text-muted)] hover:text-rose-400 cursor-pointer"
                                >
                                  <X size={12} />
                                </button>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>

                <div className={`lg:col-span-6 p-5 space-y-4 ${CLEAN_CARD_CLASS}`}>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h2 className="text-xs font-semibold uppercase tracking-widest text-[var(--app-accent)]">
                      Notas y Lienzos
                    </h2>
                    {isAdmin && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setIsLinkPickerOpen((p) => !p)}
                          className="h-7 px-3 rounded-full border border-[var(--app-border-strong)] hover:bg-[var(--app-hover)] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <LinkSimple size={13} />
                          <span>Vincular</span>
                        </button>
                        {onCreateLinkedWorkspace && (
                          <button
                            type="button"
                            onClick={() => void handleCreateAndLinkWorkspace('doc')}
                            className={`h-7 px-3 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition ${ACCENT_BG}`}
                          >
                            <NotePencil size={13} weight="bold" />
                            <span>Nueva nota</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {isAdmin && isLinkPickerOpen && (
                    <div className="rounded-2xl border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)]/85 p-3 space-y-2">
                      <div className="flex items-center gap-2">
                        <MagnifyingGlass size={14} className="text-[var(--app-text-muted)]" />
                        <input
                          type="text"
                          value={docSearchQuery}
                          onChange={(e) => setDocSearchQuery(e.target.value)}
                          placeholder="Buscar nota o lienzo..."
                          className="flex-1 bg-transparent text-xs outline-none select-text"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => setIsLinkPickerOpen(false)}
                          className="p-1 rounded-full hover:bg-[var(--app-hover)] text-[var(--app-text-muted)] cursor-pointer"
                        >
                          <X size={13} />
                        </button>
                      </div>
                      <div className="max-h-40 overflow-y-auto custom-scrollbar divide-y divide-[var(--app-border)]">
                        {linkableCandidates.slice(0, 15).map((ws) => (
                          <button
                            key={ws.id}
                            type="button"
                            onClick={() => {
                              updateCampaign(selectedCampaign.id, (c) => ({
                                ...c,
                                linkedWorkspaceIds: Array.from(new Set([...c.linkedWorkspaceIds, ws.id]))
                              }))
                              toast.success(`"${ws.title || 'Sin título'}" vinculado`)
                            }}
                            className="w-full px-2 py-2 flex items-center justify-between text-left text-xs hover:bg-[var(--app-hover)] rounded-xl cursor-pointer"
                          >
                            <span className="truncate">{ws.title || 'Sin título'}</span>
                            <span className="text-[10px] font-mono text-[var(--app-text-muted)] uppercase">
                              {ws.viewMode === 'canvas' ? 'Lienzo' : 'Nota'}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {linkedWorkspaces.length === 0 ? (
                    <div className="py-8 text-center space-y-1.5 border border-dashed border-[var(--app-border-strong)] rounded-2xl">
                      <FolderOpen size={22} className="mx-auto text-[var(--app-text-muted)]" />
                      <p className="text-xs text-[var(--app-text-muted)]">Sin notas ni lienzos vinculados.</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {linkedWorkspaces.map((ws) => (
                        <div
                          key={ws.id}
                          onClick={() => onOpenWorkspace(ws.id)}
                          className="group rounded-2xl border border-[var(--app-border)] bg-[var(--app-bg-primary)]/55 hover:border-[var(--app-accent)]/40 p-3 flex items-center justify-between gap-2.5 cursor-pointer transition"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-8 h-8 rounded-full bg-[var(--app-accent-soft)] text-[var(--app-accent)] flex items-center justify-center shrink-0">
                              {ws.viewMode === 'canvas' ? <SquaresFour size={15} /> : <FileText size={15} />}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold truncate">{ws.title || 'Sin título'}</p>
                              <p className="text-[10px] font-mono text-[var(--app-text-muted)] uppercase">
                                {ws.viewMode === 'canvas' ? 'Lienzo' : 'Documento'}
                              </p>
                            </div>
                          </div>
                          <ArrowSquareOut size={13} className="text-[var(--app-text-muted)] shrink-0" />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
            </div>
          </div>
        </div>

        {deleteModalNode}
      </div>
    )
  }

  // ============================================================================
  // HUB VIEW — EDITORIAL GALLERY + FLOATING PILL DOCK
  // ============================================================================
  return (
    <div className={shellRootClass}>
      {sidebarNode}

      <div
        className={`relative z-10 flex-1 min-w-0 h-full overflow-y-auto overflow-x-hidden custom-scrollbar ${
          wallpaperHandledByShell ? 'bg-black/50 backdrop-blur-[2px]' : ''
        }`}
      >
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-8 sm:py-10 space-y-7">
          {/* Compact Action Header */}
          {(isAdmin || !campaignsSidebarOpen) && (
            <header className="flex flex-wrap items-center justify-between gap-3">
              <div>
                {!campaignsSidebarOpen && (
                  <button
                    type="button"
                    onClick={() => setCampaignsSidebarOpen(true)}
                    aria-label="Mostrar barra de campañas"
                    title="Mostrar barra de campañas"
                    className="h-9 w-9 rounded-full border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)]/80 backdrop-blur-xl hover:bg-[var(--app-hover)] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] inline-flex items-center justify-center transition cursor-pointer"
                  >
                    <SidebarSimple size={15} />
                  </button>
                )}
              </div>

              {isAdmin && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openQuickCreate('paste')}
                    className="h-8 px-3 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg-secondary)]/90 hover:bg-[var(--app-hover)] text-xs font-medium text-[var(--app-text-primary)] inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <ClipboardText size={14} />
                    <span>Pegar campaña</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openQuickCreate('quick')}
                    className={`h-8 px-3.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${ACCENT_BG}`}
                  >
                    <Plus size={14} weight="bold" />
                    <span>Nueva campaña</span>
                  </button>
                </div>
              )}
            </header>
          )}

          {/* Inline Fast Create Glass Pill Panel */}
          {isCreateOpen && isAdmin && (
            <form
              onSubmit={handleSubmitQuickCreate}
              className="rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-bg-secondary)]/95 p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="inline-flex items-center p-0.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg-primary)]/70">
                    <button
                      type="button"
                      onClick={() => setCreateMode('quick')}
                      className={`h-7 px-3 rounded-md text-xs font-medium transition cursor-pointer ${
                        createMode === 'quick'
                          ? 'bg-[var(--app-active)] text-[var(--app-text-primary)]'
                          : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                      }`}
                    >
                      Desde cero
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreateMode('paste')}
                      className={`h-7 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                        createMode === 'paste'
                          ? 'bg-[var(--app-active)] text-[var(--app-text-primary)]'
                          : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                      }`}
                    >
                      <ClipboardText size={13} />
                      <span>Pegar texto</span>
                    </button>
                  </div>

                  <div className="inline-flex items-center p-0.5 rounded-full border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)]/65">
                    <button
                      type="button"
                      onClick={() => handleCreateScopeChange('internal')}
                      className={`h-7 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1 transition cursor-pointer ${
                        createScope === 'internal'
                          ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                          : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                      }`}
                    >
                      <Briefcase size={12} weight="duotone" />
                      <span>Estudio Seven</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCreateScopeChange('client')}
                      className={`h-7 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1 transition cursor-pointer ${
                        createScope === 'client'
                          ? 'bg-sky-500/15 text-sky-400'
                          : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                      }`}
                    >
                      <Buildings size={12} weight="fill" />
                      <span>Cliente</span>
                    </button>
                  </div>

                  {createScope === 'client' && (
                    <input
                      type="text"
                      required
                      value={createClientName}
                      onChange={(e) => setCreateClientName(e.target.value)}
                      placeholder="Nombre del cliente..."
                      className="h-8 px-3.5 rounded-full border border-sky-400/40 bg-[var(--app-bg-primary)]/70 text-xs outline-none focus:border-sky-400 w-48 select-text"
                    />
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  aria-label="Cerrar"
                  className="p-1.5 rounded-full text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>

              {createMode === 'quick' ? (
                <div className="flex items-center gap-2.5 flex-wrap">
                  <input
                    type="text"
                    required
                    autoFocus
                    value={createTitle}
                    onChange={(e) => setCreateTitle(e.target.value)}
                    placeholder="Nombre de la campaña (ej. REVOLUCIÓN DEL TURISMO)..."
                    className="flex-1 min-w-[240px] h-10 px-4 rounded-full border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)]/70 text-sm font-medium outline-none focus:border-[var(--app-accent)] select-text"
                  />
                  <input
                    type="text"
                    value={createAccountHandle}
                    onChange={(e) => setCreateAccountHandle(e.target.value)}
                    placeholder="@cuenta"
                    className="w-40 h-10 px-4 rounded-full border border-[var(--app-border)] bg-[var(--app-bg-primary)]/70 text-xs font-mono outline-none focus:border-[var(--app-accent)] select-text"
                  />
                  <button
                    type="submit"
                    className={`h-9 px-4 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition shrink-0 ${ACCENT_BG}`}
                  >
                    <RocketLaunch size={14} weight="fill" />
                    <span>Crear</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <textarea
                    rows={6}
                    autoFocus
                    value={pasteRawText}
                    onChange={(e) => setPasteRawText(e.target.value)}
                    placeholder="Pega aquí tu documento completo de campaña (1. OBJETIVO, 2. PÚBLICO... 10. MEDICIÓN). Seven Note detectará cada bloque automáticamente."
                    className="w-full rounded-2xl border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)]/70 p-4 text-xs leading-relaxed outline-none focus:border-[var(--app-accent)] resize-y select-text"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-[var(--app-text-muted)]">
                      Organiza título, @cuenta, web, duración y los 10 bloques en 1 clic.
                    </span>
                    <button
                      type="submit"
                      className={`h-8 px-4 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition shrink-0 ${ACCENT_BG}`}
                    >
                      <span>Importar campaña</span>
                    </button>
                  </div>
                </div>
              )}
            </form>
          )}

          {/* Floating Pill Control Bar */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap flex-1 min-w-[240px]">
              <div className="inline-flex items-center p-0.5 rounded-full border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)]/80 backdrop-blur-xl">
                {(
                  [
                    { id: 'all', label: 'Todas' },
                    { id: 'internal', label: 'Estudio Seven' },
                    { id: 'client', label: 'Clientes' }
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setScopeFilter(s.id)
                      setClientFilter('all')
                    }}
                    className={`h-7 px-3 rounded-md text-xs font-medium transition cursor-pointer ${
                      scopeFilter === s.id
                        ? 'bg-[var(--app-active)] text-[var(--app-text-primary)]'
                        : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {knownClientNames.length > 1 && (
                <PrismDropdown
                  ariaLabel="Filtrar por marca"
                  value={clientFilter}
                  options={[
                    { value: 'all', label: 'Todas las marcas' },
                    ...knownClientNames.map((name) => ({ value: name, label: name }))
                  ]}
                  onChange={(v) => setClientFilter(v)}
                />
              )}

              <div className="relative flex-1 min-w-[170px] max-w-[240px]">
                <MagnifyingGlass
                  size={14}
                  className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--app-text-muted)] pointer-events-none"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar..."
                  className="w-full h-8 pl-9 pr-3.5 rounded-full border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)]/80 backdrop-blur-xl text-xs outline-none focus:border-[var(--app-accent)] select-text"
                />
              </div>

              <PrismDropdown
                ariaLabel="Filtrar por estado"
                value={statusFilter}
                options={[
                  { value: 'all', label: 'Todos los estados' },
                  ...CAMPAIGN_STATUS_ORDER.map((st) => ({
                    value: st,
                    label: CAMPAIGN_STATUS_META[st].label,
                    dotClass: CAMPAIGN_STATUS_META[st].dotClass
                  }))
                ]}
                onChange={(v) => setStatusFilter(v)}
              />
            </div>

            <div className="inline-flex items-center p-0.5 rounded-full border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)]/80 backdrop-blur-xl">
              {(
                [
                  { id: 'gallery', label: 'Galería', icon: SquaresFour },
                  { id: 'kanban', label: 'Kanban', icon: Kanban },
                  { id: 'table', label: 'Lista', icon: Table }
                ] as const
              ).map((v) => {
                const Icon = v.icon
                const active = hubView === v.id
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setHubView(v.id)}
                    className={`h-7 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                      active
                        ? 'bg-[var(--app-active)] text-[var(--app-text-primary)]'
                        : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                    }`}
                  >
                    <Icon size={13} weight={active ? 'fill' : 'regular'} />
                    <span>{v.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Empty State */}
          {campaigns.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--app-border-strong)] bg-[var(--app-bg-secondary)]/60 py-16 px-6 text-center space-y-4">
              <div className="space-y-1 max-w-md mx-auto">
                <h2 className="text-base font-semibold">Sin campañas todavía</h2>
                <p className="text-xs text-[var(--app-text-secondary)]">
                  Crea una campaña nueva o pega un documento completo para organizarlo.
                </p>
              </div>
              {isAdmin && (
                <div className="flex items-center justify-center gap-2 flex-wrap pt-1">
                  <button
                    type="button"
                    onClick={() => openQuickCreate('paste')}
                    className="h-8 px-3.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg-primary)]/70 hover:bg-[var(--app-hover)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ClipboardText size={14} />
                    <span>Pegar campaña</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openQuickCreate('quick')}
                    className={`h-8 px-4 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition ${ACCENT_BG}`}
                  >
                    <Plus size={14} weight="bold" />
                    <span>Nueva campaña</span>
                  </button>
                </div>
              )}
            </div>
          ) : hubView === 'gallery' ? (
            /* CLEAN GRID VIEW */
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredCampaigns.map((c) => {
                const meta = CAMPAIGN_STATUS_META[c.status]
                const prog = getCampaignActionProgress(c)
                const owner = getOwnerMeta(c.ownerName)
                return (
                  <article
                    key={c.id}
                    onClick={() => {
                      setSelectedCampaignId(c.id)
                      setDetailTab('doc')
                    }}
                    className="group rounded-xl border border-[var(--app-border)] bg-[var(--app-bg-secondary)]/85 hover:border-[var(--app-border-strong)] hover:bg-[var(--app-bg-secondary)] p-4 transition cursor-pointer flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <ClientOwnerBadge campaign={c} compact />
                        <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--app-text-muted)]">
                          <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                          {meta.label}
                        </span>
                      </div>

                      <div className="space-y-0.5">
                        <h2 className="text-sm font-semibold text-[var(--app-text-primary)] group-hover:text-[var(--app-accent)] transition line-clamp-2">
                          {c.title}
                        </h2>
                        {c.accountHandle && (
                          <p className="text-[11px] font-mono text-[var(--app-text-muted)] truncate">
                            {c.accountHandle}
                          </p>
                        )}
                      </div>

                      {(c.conceptQuote || c.objective) && (
                        <p className="text-xs text-[var(--app-text-secondary)] leading-relaxed line-clamp-2">
                          {c.conceptQuote || c.objective}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-2.5 border-t border-[var(--app-divider)] text-[11px] text-[var(--app-text-muted)]">
                      <span>{owner.name}</span>
                      <span className="font-mono">
                        {prog.total > 0 ? `${prog.done}/${prog.total}` : `${c.feeds.length} feeds`}
                      </span>
                    </div>
                  </article>
                )
              })}
              {filteredCampaigns.length === 0 && (
                <div className="col-span-full py-12 text-center text-xs text-[var(--app-text-muted)]">
                  No hay campañas que coincidan con los filtros.
                </div>
              )}
            </div>
          ) : hubView === 'kanban' ? (
            /* KANBAN VIEW */
            <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-3.5 items-start">
              {CAMPAIGN_STATUS_ORDER.map((status) => {
                const meta = CAMPAIGN_STATUS_META[status]
                const colItems = filteredCampaigns.filter((c) => c.status === status)
                const isDropTarget = dragOverStatus === status
                return (
                  <div
                    key={status}
                    onDragOver={(e) => {
                      if (!isAdmin || !draggedCampaignId) return
                      e.preventDefault()
                      setDragOverStatus(status)
                    }}
                    onDragLeave={() => {
                      if (dragOverStatus === status) setDragOverStatus(null)
                    }}
                    onDrop={(e) => {
                      e.preventDefault()
                      if (!isAdmin || !draggedCampaignId) return
                      updateCampaign(draggedCampaignId, (c) => ({ ...c, status }))
                      setDraggedCampaignId(null)
                      setDragOverStatus(null)
                    }}
                    className={`rounded-[22px] border p-3 space-y-2.5 transition min-h-[240px] backdrop-blur-xl ${
                      isDropTarget
                        ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)]/50'
                        : 'border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)]/55'
                    }`}
                  >
                    <div className="flex items-center justify-between px-1.5 pb-1">
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                        <span className="text-xs font-semibold">{meta.label}</span>
                      </div>
                      <span className="text-[10px] font-mono text-[var(--app-text-muted)]">{colItems.length}</span>
                    </div>

                    <div className="space-y-2.5">
                      {colItems.map((c) => (
                        <div
                          key={c.id}
                          draggable={isAdmin}
                          onDragStart={() => setDraggedCampaignId(c.id)}
                          onDragEnd={() => {
                            setDraggedCampaignId(null)
                            setDragOverStatus(null)
                          }}
                          onClick={() => {
                            setSelectedCampaignId(c.id)
                            setDetailTab('doc')
                          }}
                          className="rounded-lg border border-[var(--app-border)] bg-[var(--app-bg-primary)]/90 hover:border-[var(--app-border-strong)] p-3 space-y-1.5 cursor-pointer transition group"
                        >
                          <ClientOwnerBadge campaign={c} compact />
                          <p className="text-xs font-semibold group-hover:text-[var(--app-accent)] transition line-clamp-2">
                            {c.title}
                          </p>
                          {c.accountHandle && (
                            <p className="text-[10px] font-mono text-[var(--app-text-muted)]">{c.accountHandle}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            /* LIST VIEW */
            <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-bg-secondary)]/85 overflow-hidden">
              <div className="divide-y divide-[var(--app-divider)]">
                {filteredCampaigns.map((c) => {
                  const meta = CAMPAIGN_STATUS_META[c.status]
                  const prog = getCampaignActionProgress(c)
                  return (
                    <div
                      key={c.id}
                      onClick={() => {
                        setSelectedCampaignId(c.id)
                        setDetailTab('doc')
                      }}
                      className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[var(--app-hover)] cursor-pointer transition"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <ClientOwnerBadge campaign={c} compact />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold truncate">{c.title}</p>
                          <p className="text-[11px] text-[var(--app-text-muted)] truncate">
                            {[c.accountHandle, c.durationLabel].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className={`h-6 px-2.5 rounded-full border text-[10px] font-medium inline-flex items-center gap-1.5 ${meta.pillClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass}`} />
                          {meta.label}
                        </span>
                        <span className="text-xs font-mono text-[var(--app-text-muted)] w-10 text-right">
                          {prog.done}/{prog.total}
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </div>
      {deleteModalNode}
    </div>
  )
}
