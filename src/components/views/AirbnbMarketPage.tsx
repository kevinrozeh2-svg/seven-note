import React, { useState, useEffect, useMemo, useId } from 'react'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell
} from 'recharts'
import {
  MagnifyingGlass,
  Plus,
  X,
  CheckCircle,
  Clock,
  Circle,
  Warning,
  Target,
  Trash,
  Scales,
  ListBullets,
  GlobeHemisphereWest,
  Buildings,
  ArrowLeft,
  ArrowRight,
  ArrowsLeftRight,
  SidebarSimple,
  TrendUp,
  ChartLineUp,
  CaretDown
} from '@phosphor-icons/react'
import { CubaMarketMap, type MapMetricKey, type MapMetricConfig } from './CubaMarketMap'
import { OneiTourismSection } from './OneiTourismSection'
import { AirbnbIcon } from '../ui/AirbnbIcon'
import {
  DataTableRegion,
  FlatChartTooltip,
  SegmentedFilter,
  SortCaret,
  StatusTag,
  UnderlineTabs
} from './airbnbMarketUi'
import {
  PANEL_CLASS,
  TABLE_CELL_CLASS,
  TABLE_HEAD_CELL_CLASS,
  semanticToneTextClass,
  type SemanticTone
} from './airbnbMarketTokens'
import {
  loadOneiTamiTurData,
  syncPullOneiTamiTurData,
  subscribeOneiTamiTurData,
  triggerRemoteOneiSync,
  type OneiTamiTurData
} from '../../lib/oneiTamiTur'
import {
  loadAirbnbMarketStudy,
  saveAirbnbMarketStudy,
  syncPullAirbnbMarketStudy,
  syncPushAirbnbMarketStudy,
  subscribeAirbnbMarketStudy,
  type AirbnbMarket,
  type AirbnbMarketStudy,
  type AirbnbSubmarket,
  type AirbnbTopListing,
  type ActionPlanPhase
} from '../../lib/airbnbMarket'
import { type TeamMember } from '../../lib/teamAuth'
import { toast } from '../../lib/toast'

export interface AirbnbMarketPageProps {
  currentMember?: TeamMember
  wallpaperHandledByShell?: boolean
}

type NavTarget =
  | 'overview'
  | 'opportunities'
  | 'submarkets'
  | 'compare'
  | 'listings'
  | 'plan'
  | 'onei'
  | `market:${string}`

type OpportunityFilter = 'Todas' | 'Crecimiento' | 'Sin leads' | 'Alta prima' | 'Revisar lead'
type OpportunitySortField = 'zone' | 'score' | 'multMax' | 'activeLeads'

const TEXT_COLLATOR = new Intl.Collator('es', { numeric: true, sensitivity: 'base' })

const MARKET_ICON_MAP: Record<string, string> = {
  varadero: '/airbnb-icons/varadero.avif',
  habana: '/airbnb-icons/habana.avif',
  'la habana': '/airbnb-icons/habana.avif',
  cienfuegos: '/airbnb-icons/cienfuegos.avif',
  trinidad: '/airbnb-icons/trinidad.avif',
  vinales: '/airbnb-icons/vinales.avif',
  viñales: '/airbnb-icons/vinales.avif'
}

function nowTimestamp(): number {
  return Date.now()
}

function getMarketIconSrc(idOrName?: string): string | null {
  if (!idOrName) return null
  return MARKET_ICON_MAP[idOrName.trim().toLowerCase()] || null
}

function mapPriorityTone(tone: AirbnbMarket['priorityTone']): SemanticTone {
  if (tone === 'success') return 'success'
  if (tone === 'accent') return 'accent'
  if (tone === 'warning') return 'warning'
  return 'neutral'
}

function mapListingTone(tone: AirbnbTopListing['tone']): SemanticTone {
  if (tone === 'success') return 'success'
  if (tone === 'accent') return 'accent'
  return 'neutral'
}

function riskTone(level?: AirbnbSubmarket['riskLevel']): SemanticTone {
  if (level === 'bajo') return 'success'
  if (level === 'medio') return 'warning'
  if (level === 'alto') return 'danger'
  return 'neutral'
}

function riskLabel(level?: AirbnbSubmarket['riskLevel']): string {
  if (level === 'bajo') return 'Riesgo bajo'
  if (level === 'medio') return 'Riesgo medio'
  if (level === 'alto') return 'Riesgo alto'
  return 'Sin evaluar'
}

function computeAdrGap(
  s: AirbnbSubmarket,
  fallbackAvg?: number
): { avg: number; gapText: string; multText: string } | null {
  const avg = s.avgAdr ?? fallbackAvg
  if (!avg || !s.targetAdrMin || !s.targetAdrMax) return null
  const diffMin = s.targetAdrMin - avg
  const diffMax = s.targetAdrMax - avg
  const fmtSigned = (n: number) => `${n >= 0 ? '+' : '-'}$${Math.abs(n)}`
  const multMin = (s.targetAdrMin / avg).toFixed(1)
  const multMax = (s.targetAdrMax / avg).toFixed(1)
  return {
    avg,
    gapText: `${fmtSigned(diffMin)} a ${fmtSigned(diffMax)}`,
    multText: `${multMin}x–${multMax}x`
  }
}

function parseSignedPercent(raw: string): number {
  const num = parseFloat(raw.replace(',', '.').replace(/[^0-9.+-]/g, ''))
  return Number.isFinite(num) ? num : 0
}

function MarketThumb({ idOrName, size = 18 }: { idOrName?: string; size?: number }) {
  const src = getMarketIconSrc(idOrName)
  if (!src) return null
  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className="object-contain shrink-0 select-none"
      loading="lazy"
    />
  )
}

export function AirbnbMarketPage({
  currentMember,
  wallpaperHandledByShell = false
}: AirbnbMarketPageProps) {
  const [study, setStudy] = useState<AirbnbMarketStudy>(() => loadAirbnbMarketStudy())
  const [oneiData, setOneiData] = useState<OneiTamiTurData>(() => loadOneiTamiTurData())
  const [oneiSyncing, setOneiSyncing] = useState(false)
  const [nav, setNav] = useState<NavTarget>('overview')
  const [overviewTab, setOverviewTab] = useState<'panorama' | 'markets'>('panorama')
  const [cityTab, setCityTab] = useState<'resumen' | 'barrios' | 'alojamientos'>('resumen')
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true)
  const [marketsSectionOpen, setMarketsSectionOpen] = useState<boolean>(true)
  const [toolsSectionOpen, setToolsSectionOpen] = useState<boolean>(true)
  const [mapMetric, setMapMetric] = useState<MapMetricKey>('rev')
  const [selectedMapMarketId, setSelectedMapMarketId] = useState<string>('habana')

  // Compare state
  const [compareLeftId, setCompareLeftId] = useState<string>('habana')
  const [compareRightId, setCompareRightId] = useState<string>('varadero')

  // Filters & sorting
  const [submarketFilter, setSubmarketFilter] = useState<string>('Todos')
  const [opportunityFilter, setOpportunityFilter] = useState<OpportunityFilter>('Todas')
  const [opportunitySortField, setOpportunitySortField] = useState<OpportunitySortField>('score')
  const [opportunitySortAsc, setOpportunitySortAsc] = useState<boolean>(false)

  // Listings state
  const [listingSearch, setListingSearch] = useState('')
  const [listingMarketFilter, setListingMarketFilter] = useState('Todos')
  const [listingSortField, setListingSortField] = useState<keyof AirbnbTopListing>('adr')
  const [listingSortAsc, setListingSortAsc] = useState(false)

  // Add Listing modal
  const formId = useId()
  const [isAddListingOpen, setIsAddListingOpen] = useState(false)
  const [newListing, setNewListing] = useState({
    name: '',
    marketId: 'habana',
    beds: 2,
    guests: 4,
    rating: 4.9,
    adr: 120,
    feat: 'Luz 24h · Piscina',
    tone: 'success' as AirbnbTopListing['tone']
  })

  useEffect(() => {
    let mounted = true
    syncPullAirbnbMarketStudy(study.id).then((remote) => {
      if (mounted && remote) setStudy(remote)
    })
    const unsub = subscribeAirbnbMarketStudy((updated) => {
      if (mounted) setStudy(updated)
    }, study.id)
    return () => {
      mounted = false
      unsub()
    }
  }, [study.id])

  useEffect(() => {
    let mounted = true
    syncPullOneiTamiTurData().then((remote) => {
      if (mounted && remote) setOneiData(remote)
    })
    const unsub = subscribeOneiTamiTurData((updated) => {
      if (mounted) setOneiData(updated)
    })
    return () => {
      mounted = false
      unsub()
    }
  }, [])

  const activeCityId = nav.startsWith('market:') ? nav.slice('market:'.length) : null

  // Escape key closes modal
  useEffect(() => {
    if (!isAddListingOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsAddListingOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isAddListingOpen])

  const handleSyncOnei = async () => {
    if (oneiSyncing) return
    setOneiSyncing(true)
    try {
      const res = await triggerRemoteOneiSync(currentMember?.name || 'Equipo')
      if (res.ok && res.data) {
        setOneiData(res.data)
        toast.success(`ONEI TAMI TUR actualizado (${res.data.periodLabel})`)
      } else {
        toast.error(res.error || 'No se pudo sincronizar con ONEI')
      }
    } finally {
      setOneiSyncing(false)
    }
  }

  const persistStudy = async (
    next: AirbnbMarketStudy,
    toastMessage?: string,
    toastAction?: { label: string; onClick: () => void }
  ) => {
    const stamped: AirbnbMarketStudy = {
      ...next,
      updatedAt: nowTimestamp(),
      updatedBy: currentMember?.name || 'Equipo'
    }
    setStudy(stamped)
    saveAirbnbMarketStudy(stamped)
    const ok = await syncPushAirbnbMarketStudy(stamped)
    if (toastMessage) {
      const msg = ok ? toastMessage : `${toastMessage} (local)`
      if (toastAction) {
        toast.action(msg, { action: toastAction })
      } else {
        toast.success(msg)
      }
    }
  }

  const marketsByRank = useMemo(
    () => [...study.markets].sort((a, b) => a.rank - b.rank),
    [study.markets]
  )

  const totalLeads = useMemo(
    () => study.markets.reduce((s, m) => s + (m.leadsActive || 0), 0),
    [study.markets]
  )

  const totalActiveListings = useMemo(
    () => study.markets.reduce((s, m) => s + (m.activeListings || 0), 0),
    [study.markets]
  )

  // Dynamic Overview KPIs (no hardcoded values)
  const overviewKpis = useMemo(() => {
    const byRev = [...study.markets].sort((a, b) => b.annualRevenue - a.annualRevenue)
    const byVol = [...study.markets].sort((a, b) => b.activeListings - a.activeListings)
    const byGrowth = [...study.markets].sort(
      (a, b) => parseSignedPercent(b.revenueYoY) - parseSignedPercent(a.revenueYoY)
    )
    const topRev = byRev[0]
    const topVol = byVol[0]
    const topGrowth = byGrowth[0]

    const comboPremium =
      study.amenityPremiums.find((p) => p.id === 'habana-combo') ||
      [...study.amenityPremiums]
        .filter((p) => p.baseAdr > 0 && p.premiumAdr > p.baseAdr)
        .sort((a, b) => b.premiumAdr / b.baseAdr - a.premiumAdr / a.baseAdr)[0]

    const comboPct =
      comboPremium && comboPremium.baseAdr > 0
        ? Math.round(((comboPremium.premiumAdr - comboPremium.baseAdr) / comboPremium.baseAdr) * 100)
        : null

    const topVolShare =
      topVol && totalActiveListings > 0
        ? Math.round((topVol.activeListings / totalActiveListings) * 100)
        : 0

    return { topRev, topVol, topVolShare, topGrowth, comboPremium, comboPct }
  }, [study.markets, study.amenityPremiums, totalActiveListings])

  const activeCity = useMemo(
    () => (activeCityId ? study.markets.find((m) => m.id === activeCityId) || null : null),
    [study.markets, activeCityId]
  )

  const activeCitySubmarkets = useMemo(
    () => (activeCity ? study.submarkets.filter((s) => s.marketId === activeCity.id) : []),
    [study.submarkets, activeCity]
  )

  const effectiveCityTab =
    cityTab === 'barrios' && activeCitySubmarkets.length === 0 ? 'resumen' : cityTab

  const activeCityPremiums = useMemo(
    () =>
      activeCity
        ? study.amenityPremiums.filter(
            (p) => p.marketName.toLowerCase() === activeCity.name.toLowerCase()
          )
        : [],
    [study.amenityPremiums, activeCity]
  )

  const activeCityListings = useMemo(
    () =>
      activeCity
        ? study.listings
            .filter((l) => l.marketId === activeCity.id)
            .sort((a, b) => b.adr - a.adr)
        : [],
    [study.listings, activeCity]
  )

  // Filtered & sorted global listings
  const listingMarkets = useMemo(
    () => ['Todos', ...Array.from(new Set(study.markets.map((m) => m.name)))],
    [study.markets]
  )

  const filteredListings = useMemo(() => {
    const q = listingSearch.toLowerCase().trim()
    const rows = study.listings.filter((l) => {
      if (listingMarketFilter !== 'Todos' && l.market !== listingMarketFilter) return false
      if (q && !`${l.name} ${l.market} ${l.feat}`.toLowerCase().includes(q)) return false
      return true
    })
    rows.sort((a, b) => {
      const va = a[listingSortField]
      const vb = b[listingSortField]
      const factor = listingSortAsc ? 1 : -1
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * factor
      return TEXT_COLLATOR.compare(String(va ?? ''), String(vb ?? '')) * factor
    })
    return rows
  }, [study.listings, listingMarketFilter, listingSearch, listingSortField, listingSortAsc])

  const avgFilteredAdr = useMemo(() => {
    if (!filteredListings.length) return 0
    return Math.round(filteredListings.reduce((s, r) => s + r.adr, 0) / filteredListings.length)
  }, [filteredListings])

  const handleSortListings = (field: keyof AirbnbTopListing) => {
    if (listingSortField === field) setListingSortAsc((p) => !p)
    else {
      setListingSortField(field)
      setListingSortAsc(field === 'name' || field === 'market')
    }
  }

  const handleSortOpportunities = (field: OpportunitySortField) => {
    if (opportunitySortField === field) setOpportunitySortAsc((p) => !p)
    else {
      setOpportunitySortField(field)
      setOpportunitySortAsc(field === 'zone')
    }
  }

  const openAddListingModal = (defaultMarketId?: string) => {
    setNewListing((prev) => ({
      ...prev,
      marketId: defaultMarketId || activeCity?.id || study.markets[0]?.id || 'habana'
    }))
    setIsAddListingOpen(true)
  }

  const handleAddListingSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newListing.name.trim()) return
    const targetMarket = study.markets.find((m) => m.id === newListing.marketId)
    const created: AirbnbTopListing = {
      id: `lst-${nowTimestamp()}`,
      name: newListing.name.trim(),
      marketId: newListing.marketId,
      market: targetMarket?.name || 'La Habana',
      beds: Number(newListing.beds) || 1,
      guests: Number(newListing.guests) || 2,
      rating: Number(newListing.rating) || 0,
      reviews: null,
      adr: Number(newListing.adr) || 50,
      feat: newListing.feat.trim() || 'Destacado',
      tone: newListing.tone
    }
    await persistStudy({ ...study, listings: [created, ...study.listings] }, 'Alojamiento añadido')
    setNewListing({
      name: '',
      marketId: activeCity?.id || 'habana',
      beds: 2,
      guests: 4,
      rating: 4.9,
      adr: 120,
      feat: 'Luz 24h · Piscina',
      tone: 'success'
    })
    setIsAddListingOpen(false)
  }

  const handleDeleteListing = async (listing: AirbnbTopListing) => {
    const previousStudy = study
    await persistStudy(
      { ...study, listings: study.listings.filter((l) => l.id !== listing.id) },
      `«${listing.name}» eliminado`,
      {
        label: 'Deshacer',
        onClick: () => {
          void persistStudy(previousStudy, 'Alojamiento restaurado')
        }
      }
    )
  }

  const handleCyclePlanStatus = async (phaseId: string) => {
    const order: NonNullable<ActionPlanPhase['status']>[] = ['pending', 'in_progress', 'done']
    const nextPlan = study.actionPlan.map((p) => {
      if (p.id !== phaseId) return p
      const idx = order.indexOf(p.status || 'pending')
      return { ...p, status: order[(idx + 1) % order.length] }
    })
    await persistStudy({ ...study, actionPlan: nextPlan })
  }

  const mapMetricConfig: Record<MapMetricKey, MapMetricConfig> = {
    rev: {
      label: 'Ingreso',
      caption: 'Ingreso anual promedio (USD)',
      baseColor: 'var(--app-accent)',
      max: Math.max(...study.markets.map((m) => m.annualRevenue), 1),
      getVal: (m) => m.annualRevenue,
      format: (m) => `$${m.annualRevenue.toLocaleString('en-US')}`
    },
    active: {
      label: 'Activos',
      caption: 'Alojamientos activos',
      baseColor: '#10b981',
      max: Math.max(...study.markets.map((m) => m.activeListings), 1),
      getVal: (m) => m.activeListings,
      format: (m) => m.activeListings.toLocaleString('en-US')
    },
    drop: {
      label: 'Purga 1a',
      caption: 'Caída interanual de oferta',
      baseColor: '#d97706',
      max: Math.max(...study.markets.map((m) => m.supplyDropPct), 1),
      getVal: (m) => m.supplyDropPct,
      format: (m) => `-${m.supplyDropPct}%`
    },
    leads: {
      label: 'Leads',
      caption: 'Prospectos activos A7RBNB',
      baseColor: 'var(--app-accent)',
      max: Math.max(...study.markets.map((m) => m.leadsActive), 1),
      getVal: (m) => m.leadsActive,
      format: (m) => `${m.leadsActive}`
    }
  }

  const activeMapMeta = mapMetricConfig[mapMetric]
  const compareLeft =
    study.markets.find((m) => m.id === compareLeftId) || study.markets[1] || study.markets[0]
  const compareRight = study.markets.find((m) => m.id === compareRightId) || study.markets[0]

  const activeCityIndex = activeCity
    ? marketsByRank.findIndex((m) => m.id === activeCity.id)
    : -1
  const prevCity = activeCityIndex > 0 ? marketsByRank[activeCityIndex - 1] : null
  const nextCity =
    activeCityIndex >= 0 && activeCityIndex < marketsByRank.length - 1
      ? marketsByRank[activeCityIndex + 1]
      : null

  const opportunityCount = useMemo(
    () => study.markets.filter((m) => m.revenueYoYPositive || m.leadsActive === 0).length,
    [study.markets]
  )

  const marketsByVolume = useMemo(
    () => [...study.markets].sort((a, b) => b.activeListings - a.activeListings),
    [study.markets]
  )

  // Tonal shades derived from --app-accent & neutral ink for stacked bar (no rainbow candy colors)
  const shareBarColor = (idx: number): string => {
    const mixSteps = [
      'var(--app-accent)',
      'color-mix(in srgb, var(--app-accent) 55%, var(--app-text-secondary))',
      'color-mix(in srgb, var(--app-text-secondary) 75%, var(--app-bg-primary))',
      'color-mix(in srgb, var(--app-text-muted) 65%, var(--app-bg-primary))',
      'var(--app-border-strong)'
    ]
    return mixSteps[idx % mixSteps.length]
  }

  const navItemClass = (active: boolean) =>
    `relative w-full flex items-center justify-between gap-2 pl-3 pr-2.5 py-1.5 rounded-md text-[13px] transition-colors cursor-pointer ${
      active
        ? 'bg-[var(--app-active)] text-[var(--app-text-primary)] font-medium'
        : 'text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text-primary)] font-normal'
    }`

  const renderActiveBar = (active: boolean) =>
    active ? (
      <span
        aria-hidden="true"
        className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-[var(--app-accent)]"
      />
    ) : null

  return (
    <div
      className={`relative h-full w-full flex flex-col md:flex-row ${
        wallpaperHandledByShell
          ? 'bg-[var(--app-bg-primary)]/94 backdrop-blur-sm'
          : 'bg-[var(--app-bg-primary)]'
      } text-[var(--app-text-primary)] overflow-hidden`}
    >
      {/* Left Navigation Sidebar */}
      {sidebarOpen && (
        <aside className="hidden md:flex md:w-60 shrink-0 flex-col border-r border-[var(--app-border)] bg-[var(--app-bg-secondary)] overflow-y-auto select-none">
          <div className="flex items-center justify-between px-3.5 py-3 border-b border-[var(--app-border)]">
            <div className="flex items-center gap-2 min-w-0">
              <AirbnbIcon size={16} className="text-[var(--app-accent)] shrink-0" />
              <span className="text-[13px] font-semibold tracking-tight text-[var(--app-text-primary)] truncate">
                A7RBNB · Cuba
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Ocultar barra lateral"
              title="Ocultar barra lateral"
              className="h-6 w-6 rounded-md hover:bg-[var(--app-hover)] text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              <SidebarSimple size={14} />
            </button>
          </div>

          {/* Mercados */}
          <div className="border-b border-[var(--app-border)]">
            <button
              type="button"
              onClick={() => setMarketsSectionOpen((v) => !v)}
              aria-expanded={marketsSectionOpen}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-[12px] font-semibold text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] transition-colors cursor-pointer"
            >
              <span>Mercados</span>
              <CaretDown
                size={12}
                className={`text-[var(--app-text-muted)] transition-transform duration-150 ${
                  marketsSectionOpen ? '' : '-rotate-90'
                }`}
              />
            </button>

            {marketsSectionOpen && (
              <nav className="px-2 pb-2.5 space-y-0.5" aria-label="Navegación de mercados">
                <button
                  type="button"
                  onClick={() => setNav('overview')}
                  aria-current={nav === 'overview' ? 'page' : undefined}
                  className={navItemClass(nav === 'overview')}
                >
                  {renderActiveBar(nav === 'overview')}
                  <span className="inline-flex items-center gap-2 truncate">
                    <GlobeHemisphereWest
                      size={14}
                      className={
                        nav === 'overview'
                          ? 'text-[var(--app-accent)] shrink-0'
                          : 'text-[var(--app-text-muted)] shrink-0'
                      }
                    />
                    <span className="truncate">Resumen Cuba</span>
                  </span>
                </button>

                {marketsByRank.map((m) => {
                  const target: NavTarget = `market:${m.id}`
                  const active = nav === target
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setNav(target)}
                      aria-current={active ? 'page' : undefined}
                      className={navItemClass(active)}
                    >
                      {renderActiveBar(active)}
                      <span className="inline-flex items-center gap-2 truncate">
                        <MarketThumb idOrName={m.id} size={15} />
                        <span className="truncate">{m.name}</span>
                      </span>
                      <span className="text-[11px] tabular-nums text-[var(--app-text-muted)]">
                        ${(m.annualRevenue / 1000).toFixed(1)}k
                      </span>
                    </button>
                  )
                })}
              </nav>
            )}
          </div>

          {/* Herramientas */}
          <div>
            <button
              type="button"
              onClick={() => setToolsSectionOpen((v) => !v)}
              aria-expanded={toolsSectionOpen}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-[12px] font-semibold text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] transition-colors cursor-pointer"
            >
              <span>Análisis</span>
              <CaretDown
                size={12}
                className={`text-[var(--app-text-muted)] transition-transform duration-150 ${
                  toolsSectionOpen ? '' : '-rotate-90'
                }`}
              />
            </button>

            {toolsSectionOpen && (
              <nav className="px-2 pb-3 space-y-0.5" aria-label="Herramientas de análisis">
                <button
                  type="button"
                  onClick={() => setNav('opportunities')}
                  aria-current={nav === 'opportunities' ? 'page' : undefined}
                  className={navItemClass(nav === 'opportunities')}
                >
                  {renderActiveBar(nav === 'opportunities')}
                  <span className="inline-flex items-center gap-2 truncate">
                    <TrendUp size={14} className="text-[var(--app-text-muted)] shrink-0" />
                    <span className="truncate">Oportunidades</span>
                  </span>
                  <span className="text-[11px] tabular-nums text-[var(--app-text-muted)]">
                    {opportunityCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setNav('submarkets')}
                  aria-current={nav === 'submarkets' ? 'page' : undefined}
                  className={navItemClass(nav === 'submarkets')}
                >
                  {renderActiveBar(nav === 'submarkets')}
                  <span className="inline-flex items-center gap-2 truncate">
                    <Buildings size={14} className="text-[var(--app-text-muted)] shrink-0" />
                    <span className="truncate">Submercados</span>
                  </span>
                  <span className="text-[11px] tabular-nums text-[var(--app-text-muted)]">
                    {study.submarkets.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setNav('compare')}
                  aria-current={nav === 'compare' ? 'page' : undefined}
                  className={navItemClass(nav === 'compare')}
                >
                  {renderActiveBar(nav === 'compare')}
                  <span className="inline-flex items-center gap-2 truncate">
                    <Scales size={14} className="text-[var(--app-text-muted)] shrink-0" />
                    <span className="truncate">Comparador</span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setNav('listings')}
                  aria-current={nav === 'listings' ? 'page' : undefined}
                  className={navItemClass(nav === 'listings')}
                >
                  {renderActiveBar(nav === 'listings')}
                  <span className="inline-flex items-center gap-2 truncate">
                    <ListBullets size={14} className="text-[var(--app-text-muted)] shrink-0" />
                    <span className="truncate">Alojamientos</span>
                  </span>
                  <span className="text-[11px] tabular-nums text-[var(--app-text-muted)]">
                    {study.listings.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setNav('plan')}
                  aria-current={nav === 'plan' ? 'page' : undefined}
                  className={navItemClass(nav === 'plan')}
                >
                  {renderActiveBar(nav === 'plan')}
                  <span className="inline-flex items-center gap-2 truncate">
                    <Target size={14} className="text-[var(--app-text-muted)] shrink-0" />
                    <span className="truncate">Plan y Leads</span>
                  </span>
                  <span className="text-[11px] tabular-nums text-[var(--app-text-muted)]">
                    {totalLeads}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setNav('onei')}
                  aria-current={nav === 'onei' ? 'page' : undefined}
                  className={navItemClass(nav === 'onei')}
                >
                  {renderActiveBar(nav === 'onei')}
                  <span className="inline-flex items-center gap-2 truncate">
                    <ChartLineUp size={14} className="text-[var(--app-text-muted)] shrink-0" />
                    <span className="truncate">ONEI · TAMI TUR</span>
                  </span>
                  <span className="text-[10.5px] tabular-nums text-[var(--app-text-muted)]">
                    {oneiData.edition}
                  </span>
                </button>
              </nav>
            )}
          </div>
        </aside>
      )}

      {/* Mobile horizontal navigation */}
      <nav
        aria-label="Navegación Airbnb Cuba"
        className="flex md:hidden items-center gap-1 px-3 py-2 border-b border-[var(--app-border)] bg-[var(--app-bg-secondary)] overflow-x-auto no-scrollbar shrink-0"
      >
        {(
          [
            ['overview', 'Resumen'],
            ...marketsByRank.map((m) => [`market:${m.id}`, m.name] as [NavTarget, string]),
            ['opportunities', 'Oportunidades'],
            ['submarkets', 'Submercados'],
            ['compare', 'Comparador'],
            ['listings', 'Alojamientos'],
            ['plan', 'Plan'],
            ['onei', 'ONEI']
          ] as [NavTarget, string][]
        ).map(([target, label]) => {
          const active = nav === target
          return (
            <button
              key={target}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => setNav(target)}
              className={`h-7 px-2.5 rounded-md text-xs font-medium shrink-0 cursor-pointer transition-colors ${
                active
                  ? 'bg-[var(--app-active)] text-[var(--app-text-primary)] border border-[var(--app-border-strong)]'
                  : 'border border-transparent text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
              }`}
            >
              {label}
            </button>
          )
        })}
      </nav>

      {/* Main Content */}
      <main className="flex-1 min-w-0 overflow-y-auto custom-scrollbar">
        <div className="max-w-5xl mx-auto px-5 sm:px-8 py-5 sm:py-7 space-y-6">
          {/* Compact utility bar (only shown when sidebar collapsed or navigating away from overview) */}
          {(!sidebarOpen || nav !== 'overview') && (
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                {!sidebarOpen && (
                  <button
                    type="button"
                    onClick={() => setSidebarOpen(true)}
                    aria-label="Mostrar barra lateral"
                    title="Mostrar barra lateral"
                    className="hidden md:inline-flex h-7 w-7 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-secondary)] hover:bg-[var(--app-hover)] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] items-center justify-center transition-colors cursor-pointer"
                  >
                    <SidebarSimple size={14} />
                  </button>
                )}

                {nav !== 'overview' && (
                  <button
                    type="button"
                    onClick={() => setNav('overview')}
                    className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border border-[var(--app-border)] bg-[var(--app-bg-secondary)] text-xs text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition-colors cursor-pointer"
                  >
                    <ArrowLeft size={13} aria-hidden="true" />
                    <span>Resumen Cuba</span>
                  </button>
                )}
              </div>

              {activeCity && (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    disabled={!prevCity}
                    onClick={() => prevCity && setNav(`market:${prevCity.id}`)}
                    aria-label={prevCity ? `Ir a ${prevCity.name}` : 'Mercado anterior'}
                    title={prevCity ? prevCity.name : 'Sin mercado anterior'}
                    className="h-7 px-2 rounded-md border border-[var(--app-border)] hover:bg-[var(--app-hover)] disabled:opacity-35 disabled:cursor-not-allowed text-xs text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <ArrowLeft size={12} aria-hidden="true" />
                    <span className="hidden sm:inline">{prevCity ? prevCity.name : 'Anterior'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!nextCity}
                    onClick={() => nextCity && setNav(`market:${nextCity.id}`)}
                    aria-label={nextCity ? `Ir a ${nextCity.name}` : 'Siguiente mercado'}
                    title={nextCity ? nextCity.name : 'Sin mercado siguiente'}
                    className="h-7 px-2 rounded-md border border-[var(--app-border)] hover:bg-[var(--app-hover)] disabled:opacity-35 disabled:cursor-not-allowed text-xs text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <span className="hidden sm:inline">{nextCity ? nextCity.name : 'Siguiente'}</span>
                    <ArrowRight size={12} aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* VIEW 1: RESUMEN CUBA                                           */}
          {/* ============================================================== */}
          {nav === 'overview' && (
            <div className="space-y-6">
              <header className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                  <div className="space-y-1">
                    <h1 className="text-xl sm:text-[22px] font-semibold tracking-tight text-[var(--app-text-primary)]">
                      Estudio Airbnb Cuba
                    </h1>
                    <p className="text-[12.5px] text-[var(--app-text-secondary)]">
                      Corredor Occidente–Centro · {study.markets.length} mercados ·{' '}
                      {totalActiveListings.toLocaleString('en-US')} anuncios activos · {totalLeads}{' '}
                      leads · Actualizado {study.updatedLabel}
                    </p>
                  </div>
                </div>

                <UnderlineTabs
                  ariaLabel="Vistas del resumen Cuba"
                  value={overviewTab}
                  onChange={setOverviewTab}
                  options={[
                    { value: 'panorama', label: 'Panorama' },
                    { value: 'markets', label: 'Tabla comparativa', count: marketsByRank.length }
                  ]}
                />
              </header>

              {overviewTab === 'panorama' ? (
                <div role="tabpanel" className="space-y-6">
                  {/* Dynamic KPI Strip */}
                  <div
                    className={`${PANEL_CLASS} grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--app-border)]`}
                  >
                    <div className="p-4">
                      <div className="text-xs text-[var(--app-text-secondary)]">Top ingreso anual</div>
                      <div className="text-2xl font-semibold tabular-nums tracking-tight text-[var(--app-text-primary)] mt-1">
                        ${overviewKpis.topRev?.annualRevenue.toLocaleString('en-US') ?? '—'}
                      </div>
                      <div className="text-xs text-[var(--app-text-secondary)] mt-1 tabular-nums">
                        {overviewKpis.topRev?.name} ·{' '}
                        <span
                          className={
                            overviewKpis.topRev?.revenueYoYPositive
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : 'text-rose-700 dark:text-rose-400 font-medium'
                          }
                        >
                          {overviewKpis.topRev?.revenueYoY} YoY
                        </span>
                      </div>
                    </div>

                    <div className="p-4">
                      <div className="text-xs text-[var(--app-text-secondary)]">Mayor volumen</div>
                      <div className="text-2xl font-semibold tabular-nums tracking-tight text-[var(--app-text-primary)] mt-1">
                        {overviewKpis.topVol?.activeListings.toLocaleString('en-US') ?? '—'}
                      </div>
                      <div className="text-xs text-[var(--app-text-secondary)] mt-1 tabular-nums">
                        {overviewKpis.topVol?.name} · {overviewKpis.topVolShare}% de la oferta
                      </div>
                    </div>

                    <div className="p-4">
                      <div className="text-xs text-[var(--app-text-secondary)]">
                        Prima luz 24h + piscina
                      </div>
                      <div className="text-2xl font-semibold tabular-nums tracking-tight text-emerald-700 dark:text-emerald-400 mt-1">
                        {overviewKpis.comboPct !== null ? `+${overviewKpis.comboPct}%` : '—'}
                      </div>
                      <div className="text-xs text-[var(--app-text-secondary)] mt-1 tabular-nums">
                        {overviewKpis.comboPremium
                          ? `$${overviewKpis.comboPremium.premiumAdr}/n vs $${overviewKpis.comboPremium.baseAdr} base`
                          : 'Sin referencia'}
                      </div>
                    </div>

                    <div className="p-4">
                      <div className="text-xs text-[var(--app-text-secondary)]">Mayor crecimiento</div>
                      <div
                        className={`text-2xl font-semibold tabular-nums tracking-tight mt-1 ${
                          overviewKpis.topGrowth?.revenueYoYPositive
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-[var(--app-text-primary)]'
                        }`}
                      >
                        {overviewKpis.topGrowth?.revenueYoY ?? '—'}
                      </div>
                      <div className="text-xs text-[var(--app-text-secondary)] mt-1 tabular-nums">
                        {overviewKpis.topGrowth?.name} · {totalLeads} leads totales
                      </div>
                    </div>
                  </div>

                  {/* Corridor Map Section */}
                  <section className={`${PANEL_CLASS} p-4 sm:p-5 space-y-3`}>
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div>
                        <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                          Corredor Occidente–Centro
                        </h2>
                        <p className="text-xs text-[var(--app-text-secondary)] mt-0.5">
                          Selecciona una provincia para inspeccionar sus métricas; doble clic abre la ficha
                        </p>
                      </div>
                      <SegmentedFilter
                        ariaLabel="Métrica del mapa"
                        value={mapMetric}
                        onChange={setMapMetric}
                        size="sm"
                        options={(Object.keys(mapMetricConfig) as MapMetricKey[]).map((key) => ({
                          value: key,
                          label: mapMetricConfig[key].label
                        }))}
                      />
                    </div>

                    <CubaMarketMap
                      markets={study.markets}
                      selectedMarketId={selectedMapMarketId}
                      onSelectMarket={(id) => setSelectedMapMarketId(id)}
                      onOpenMarket={(id) => setNav(`market:${id}`)}
                      mapMetric={mapMetric}
                      metricConfig={activeMapMeta}
                    />
                  </section>

                  {/* Revenue Chart + Clean Active Listings Distribution */}
                  <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                    <div className={`${PANEL_CLASS} lg:col-span-7 p-4 sm:p-5 flex flex-col justify-between gap-3 min-w-0`}>
                      <div className="flex items-baseline justify-between gap-2">
                        <div>
                          <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                            Ingreso anual promedio (USD)
                          </h2>
                          <p className="text-xs text-[var(--app-text-secondary)] mt-0.5">
                            Haz clic en una barra para abrir el detalle del mercado
                          </p>
                        </div>
                        <span className="text-xs text-[var(--app-text-muted)]">Top 5 AirDNA</span>
                      </div>

                      <div className="h-56 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={marketsByRank} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="var(--app-border)" vertical={false} />
                            <XAxis
                              dataKey="name"
                              tick={{ fill: 'var(--app-text-secondary)', fontSize: 11.5 }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <YAxis
                              tick={{ fill: 'var(--app-text-secondary)', fontSize: 11 }}
                              axisLine={false}
                              tickLine={false}
                              tickFormatter={(v) => `$${v / 1000}k`}
                            />
                            <Tooltip
                              cursor={{ fill: 'var(--app-hover)' }}
                              content={
                                <FlatChartTooltip
                                  formatter={(payload: any[]) => {
                                    const m: AirbnbMarket = payload[0]?.payload
                                    return (
                                      <div className="space-y-1 text-xs tabular-nums">
                                        <div className="flex justify-between gap-4">
                                          <span className="text-[var(--app-text-secondary)]">Ingreso/año</span>
                                          <span className="font-semibold text-[var(--app-text-primary)]">
                                            ${m.annualRevenue.toLocaleString('en-US')} ({m.revenueYoY})
                                          </span>
                                        </div>
                                        <div className="flex justify-between gap-4">
                                          <span className="text-[var(--app-text-secondary)]">Activos / Purga</span>
                                          <span className="text-[var(--app-text-primary)]">
                                            {m.activeListings.toLocaleString('en-US')} (-{m.supplyDropPct}%)
                                          </span>
                                        </div>
                                        <div className="flex justify-between gap-4">
                                          <span className="text-[var(--app-text-secondary)]">ADR</span>
                                          <span className="text-[var(--app-text-primary)]">{m.adrLabel}</span>
                                        </div>
                                      </div>
                                    )
                                  }}
                                />
                              }
                            />
                            <Bar dataKey="annualRevenue" radius={[4, 4, 0, 0]} maxBarSize={38}>
                              {marketsByRank.map((m) => (
                                <Cell
                                  key={m.id}
                                  fill={m.rank <= 2 ? 'var(--app-accent)' : 'var(--app-border-strong)'}
                                  className="cursor-pointer"
                                  onClick={() => setNav(`market:${m.id}`)}
                                />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    {/* Clean Active Listings Distribution (replaces 3D BudgetDonut) */}
                    <div className={`${PANEL_CLASS} lg:col-span-5 p-4 sm:p-5 flex flex-col justify-between gap-4 min-w-0`}>
                      <div className="space-y-3">
                        <div className="flex items-baseline justify-between gap-2">
                          <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                            Oferta activa por mercado
                          </h2>
                          <span className="text-xs font-semibold tabular-nums text-[var(--app-text-primary)]">
                            {totalActiveListings.toLocaleString('en-US')} anuncios
                          </span>
                        </div>

                        {/* Clean proportional stacked bar */}
                        <div
                          className="h-2.5 w-full rounded-[4px] overflow-hidden flex gap-px bg-[var(--app-bg-tertiary)]"
                          aria-hidden="true"
                        >
                          {marketsByVolume.map((m, idx) => (
                            <div
                              key={m.id}
                              style={{
                                width: `${(m.activeListings / (totalActiveListings || 1)) * 100}%`,
                                background: shareBarColor(idx)
                              }}
                            />
                          ))}
                        </div>

                        {/* Interactive breakdown list */}
                        <div className="divide-y divide-[var(--app-border)]">
                          {marketsByVolume.map((m, idx) => {
                            const share = Math.round(
                              (m.activeListings / (totalActiveListings || 1)) * 100
                            )
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => setNav(`market:${m.id}`)}
                                className="w-full py-2 flex items-center justify-between gap-2 text-left hover:bg-[var(--app-hover)] -mx-2 px-2 rounded-md transition-colors cursor-pointer"
                              >
                                <span className="inline-flex items-center gap-2 min-w-0">
                                  <span
                                    aria-hidden="true"
                                    className="w-2 h-2 rounded-[2px] shrink-0"
                                    style={{ background: shareBarColor(idx) }}
                                  />
                                  <span className="text-[13px] font-medium text-[var(--app-text-primary)] truncate">
                                    {m.name}
                                  </span>
                                </span>
                                <span className="flex items-center gap-3 text-xs tabular-nums shrink-0">
                                  <span className="font-semibold text-[var(--app-text-primary)]">
                                    {m.activeListings.toLocaleString('en-US')}
                                  </span>
                                  <span className="text-[var(--app-text-muted)] w-8 text-right">
                                    {share}%
                                  </span>
                                  <span className="text-amber-700 dark:text-amber-400 w-12 text-right">
                                    -{m.supplyDropPct}%
                                  </span>
                                </span>
                              </button>
                            )
                          })}
                        </div>
                      </div>

                      <p className="text-[11.5px] text-[var(--app-text-muted)]">
                        La columna en ámbar indica la purga interanual de anuncios en los últimos 12 meses.
                      </p>
                    </div>
                  </section>

                  {/* Seasonality Chart + 3-Tier Strategy Strip */}
                  <section className={`${PANEL_CLASS} overflow-hidden`}>
                    <div className="p-4 sm:p-5 space-y-3">
                      <div className="flex items-baseline justify-between gap-2">
                        <div>
                          <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                            Estacionalidad anual (Índice 0–100)
                          </h2>
                          <p className="text-xs text-[var(--app-text-secondary)] mt-0.5">
                            Demanda relativa mensual y estrategia de tarifas por temporada
                          </p>
                        </div>
                        <span className="text-xs text-[var(--app-text-muted)]">Ene – Dic</span>
                      </div>

                      <div className="h-52 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart
                            data={study.monthlySeasonality}
                            margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                          >
                            <defs>
                              <linearGradient id="airbnbSeasonFill" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="var(--app-accent)" stopOpacity={0.22} />
                                <stop offset="95%" stopColor="var(--app-accent)" stopOpacity={0} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="var(--app-border)" vertical={false} />
                            <XAxis
                              dataKey="month"
                              tick={{ fill: 'var(--app-text-secondary)', fontSize: 11 }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <YAxis
                              domain={[0, 100]}
                              tick={{ fill: 'var(--app-text-secondary)', fontSize: 11 }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <Tooltip
                              content={
                                <FlatChartTooltip
                                  formatter={(payload: any[]) => {
                                    const pt = payload[0]?.payload
                                    return (
                                      <div className="space-y-1 text-xs">
                                        <div className="font-semibold text-[var(--app-accent)] tabular-nums">
                                          Índice {pt.score}/100 · Temporada {pt.tier}
                                        </div>
                                        <div className="text-[var(--app-text-secondary)] leading-snug">
                                          {pt.info}
                                        </div>
                                      </div>
                                    )
                                  }}
                                />
                              }
                            />
                            <Area
                              type="monotone"
                              dataKey="score"
                              stroke="var(--app-accent)"
                              strokeWidth={2}
                              fill="url(#airbnbSeasonFill)"
                              activeDot={{
                                r: 4,
                                fill: 'var(--app-accent)',
                                stroke: 'var(--app-bg-primary)',
                                strokeWidth: 2
                              }}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    {/* Seasonality Strategy Tiers (flat hairline columns, no nested cards) */}
                    {study.seasonTiers.length > 0 && (
                      <div className="grid grid-cols-1 md:grid-cols-3 border-t border-[var(--app-border)] divide-y md:divide-y-0 md:divide-x divide-[var(--app-border)] bg-[var(--app-bg-primary)]">
                        {study.seasonTiers.map((tier) => (
                          <div key={tier.id} className="p-4 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <h3 className="text-[13px] font-semibold text-[var(--app-text-primary)]">
                                {tier.name}
                              </h3>
                              <StatusTag
                                tone={
                                  tier.id === 'alta'
                                    ? 'success'
                                    : tier.id === 'media'
                                    ? 'accent'
                                    : 'warning'
                                }
                              >
                                {tier.id === 'alta' ? 'Pico' : tier.id === 'media' ? 'Media' : 'Valle'}
                              </StatusTag>
                            </div>
                            <p className="text-xs font-medium text-[var(--app-text-secondary)]">
                              {tier.months}
                            </p>
                            <p className="text-xs leading-relaxed text-[var(--app-text-secondary)]">
                              {tier.strategy}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Executive Summary & Methodology Disclosure */}
                  {(study.executiveSummary.length > 0 || study.methodology.length > 0) && (
                    <details className={`${PANEL_CLASS} group`}>
                      <summary className="px-4 py-3 text-[13px] font-medium text-[var(--app-text-primary)] hover:text-[var(--app-accent)] cursor-pointer select-none list-none flex items-center justify-between">
                        <span>Resumen ejecutivo y notas metodológicas ({study.preparedBy})</span>
                        <CaretDown
                          size={14}
                          className="text-[var(--app-text-secondary)] transition-transform group-open:rotate-180"
                        />
                      </summary>
                      <div className="px-4 pb-4 pt-3 border-t border-[var(--app-border)] space-y-4 text-[13px] leading-relaxed text-[var(--app-text-secondary)]">
                        {study.executiveSummary.length > 0 && (
                          <div className="space-y-2 max-w-[75ch]">
                            {study.executiveSummary.map((para, idx) => (
                              <p key={idx}>{para}</p>
                            ))}
                          </div>
                        )}
                        {study.methodology.length > 0 && (
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 border-t border-[var(--app-border)]">
                            {study.methodology.map((item) => (
                              <div key={item.id} className="space-y-1">
                                <h3 className="text-xs font-semibold text-[var(--app-text-primary)]">
                                  {item.title}
                                </h3>
                                <p className="text-xs leading-relaxed text-[var(--app-text-secondary)]">
                                  {item.text}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                        {study.excludedMarketsNote && (
                          <p className="text-xs text-[var(--app-text-muted)] pt-1">
                            {study.excludedMarketsNote}
                          </p>
                        )}
                      </div>
                    </details>
                  )}
                </div>
              ) : (
                <div role="tabpanel" className="space-y-6">
                  {/* Top 5 Comparison Table */}
                  <section className="space-y-2.5">
                    <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                      Comparativa Top 5 mercados
                    </h2>
                    <DataTableRegion label="Comparativa de los 5 mercados principales de Cuba">
                      <table className="w-full border-collapse min-w-[720px]">
                        <caption className="sr-only">
                          Comparativa de ingresos, oferta activa, purga y tarifas del Top 5 mercados Airbnb en Cuba
                        </caption>
                        <thead>
                          <tr>
                            <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Ciudad</th>
                            <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Prioridad</th>
                            <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>Ingreso / año</th>
                            <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>YoY</th>
                            <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>Activos</th>
                            <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>Purga 1a</th>
                            <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>Nota</th>
                            <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Top 25%</th>
                          </tr>
                        </thead>
                        <tbody>
                          {marketsByRank.map((m) => (
                            <tr
                              key={m.id}
                              className="hover:bg-[var(--app-hover)] transition-colors last:[&>th]:border-b-0 last:[&>td]:border-b-0"
                            >
                              <th scope="row" className={`${TABLE_CELL_CLASS} text-left whitespace-nowrap`}>
                                <button
                                  type="button"
                                  onClick={() => setNav(`market:${m.id}`)}
                                  className="inline-flex items-center gap-2 font-medium text-[var(--app-text-primary)] hover:text-[var(--app-accent)] cursor-pointer transition-colors"
                                >
                                  <MarketThumb idOrName={m.id} size={18} />
                                  <span>{m.name}</span>
                                </button>
                              </th>
                              <td className={`${TABLE_CELL_CLASS} whitespace-nowrap`}>
                                <StatusTag tone={mapPriorityTone(m.priorityTone)}>
                                  {m.priority}
                                </StatusTag>
                              </td>
                              <td className={`${TABLE_CELL_CLASS} text-right tabular-nums font-semibold text-[var(--app-text-primary)] whitespace-nowrap`}>
                                ${m.annualRevenue.toLocaleString('en-US')}
                              </td>
                              <td
                                className={`${TABLE_CELL_CLASS} text-right tabular-nums font-medium whitespace-nowrap ${
                                  m.revenueYoYPositive
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-rose-700 dark:text-rose-400'
                                }`}
                              >
                                {m.revenueYoY}
                              </td>
                              <td className={`${TABLE_CELL_CLASS} text-right tabular-nums text-[var(--app-text-primary)]`}>
                                {m.activeListings.toLocaleString('en-US')}
                              </td>
                              <td className={`${TABLE_CELL_CLASS} text-right tabular-nums font-medium text-amber-700 dark:text-amber-400 whitespace-nowrap`}>
                                -{m.supplyDropPct}%
                              </td>
                              <td className={`${TABLE_CELL_CLASS} text-right tabular-nums text-[var(--app-text-primary)]`}>
                                {m.score}
                              </td>
                              <td className={`${TABLE_CELL_CLASS} text-[var(--app-text-secondary)] whitespace-nowrap`}>
                                {m.top25Range}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </DataTableRegion>
                  </section>

                  {/* Advantages & Risks Table / Structured Matrix */}
                  <section className="space-y-2.5">
                    <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                      Ventajas y riesgos operativos por mercado
                    </h2>
                    <div className={`${PANEL_CLASS} divide-y divide-[var(--app-border)]`}>
                      {marketsByRank.map((m) => (
                        <div
                          key={m.id}
                          className="p-4 grid grid-cols-1 md:grid-cols-[190px_1fr_1fr] gap-3 md:gap-5 items-start"
                        >
                          <div className="space-y-1.5">
                            <button
                              type="button"
                              onClick={() => setNav(`market:${m.id}`)}
                              className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--app-text-primary)] hover:text-[var(--app-accent)] transition-colors cursor-pointer"
                            >
                              <MarketThumb idOrName={m.id} size={18} />
                              <span>{m.name}</span>
                            </button>
                            <div className="flex items-center gap-2 flex-wrap text-xs text-[var(--app-text-muted)] tabular-nums">
                              <span>Nota {m.score}/100</span>
                              <span>·</span>
                              <span>
                                {m.leadsActive} {m.leadsActive === 1 ? 'lead' : 'leads'}
                              </span>
                            </div>
                          </div>

                          <div className="text-[12.5px] leading-relaxed text-[var(--app-text-secondary)]">
                            <span className="font-medium text-emerald-700 dark:text-emerald-400">
                              Ventaja:{' '}
                            </span>
                            {m.advantages || m.idealOffer}
                          </div>

                          <div className="text-[12.5px] leading-relaxed text-[var(--app-text-secondary)]">
                            <span className="font-medium text-amber-700 dark:text-amber-400">
                              Riesgo:{' '}
                            </span>
                            {m.operationalRisk}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* VIEW 2: FICHA DE CIUDAD                                        */}
          {/* ============================================================== */}
          {activeCity && (
            <div className="space-y-6">
              <header className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <MarketThumb idOrName={activeCity.id} size={36} />
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--app-text-primary)]">
                          {activeCity.name}
                        </h1>
                        <StatusTag tone={mapPriorityTone(activeCity.priorityTone)}>
                          {activeCity.priority}
                        </StatusTag>
                      </div>
                      <p className="text-[12.5px] text-[var(--app-text-secondary)]">
                        {activeCity.region} · {activeCity.subname} · Nota AirDNA {activeCity.score}/100
                      </p>
                    </div>
                  </div>
                </div>

                {/* City KPI Strip */}
                <div
                  className={`${PANEL_CLASS} grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--app-border)]`}
                >
                  <div className="p-4">
                    <div className="text-xs text-[var(--app-text-secondary)]">Ingreso anual</div>
                    <div className="text-2xl font-semibold tabular-nums mt-1 text-[var(--app-text-primary)]">
                      ${activeCity.annualRevenue.toLocaleString('en-US')}
                    </div>
                    <div
                      className={`text-xs font-medium tabular-nums mt-1 ${
                        activeCity.revenueYoYPositive
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {activeCity.revenueYoY} YoY
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="text-xs text-[var(--app-text-secondary)]">Activos / Purga</div>
                    <div className="text-2xl font-semibold tabular-nums mt-1 text-[var(--app-text-primary)]">
                      {activeCity.activeListings.toLocaleString('en-US')}
                    </div>
                    <div className="text-xs font-medium text-amber-700 dark:text-amber-400 tabular-nums mt-1">
                      -{activeCity.supplyDropPct}% en 1 año
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="text-xs text-[var(--app-text-secondary)]">ADR / Top 25%</div>
                    <div
                      className="text-xl font-semibold tabular-nums mt-1 text-[var(--app-text-primary)] truncate"
                      title={activeCity.adrLabel}
                    >
                      {activeCity.adrLabel.replace(' USD', '')}
                    </div>
                    <div
                      className="text-xs text-[var(--app-text-secondary)] truncate mt-1"
                      title={activeCity.top25Range}
                    >
                      {activeCity.top25Range}
                    </div>
                  </div>

                  <div className="p-4">
                    <div className="text-xs text-[var(--app-text-secondary)]">Leads / Ocupación</div>
                    <div className="text-2xl font-semibold tabular-nums mt-1 text-[var(--app-text-primary)]">
                      {activeCity.leadsActive}
                    </div>
                    <div
                      className="text-xs text-[var(--app-text-secondary)] truncate mt-1"
                      title={activeCity.occupancyLabel}
                    >
                      {activeCity.occupancyLabel}
                    </div>
                  </div>
                </div>

                <UnderlineTabs
                  ariaLabel={`Secciones de ${activeCity.name}`}
                  value={effectiveCityTab}
                  onChange={setCityTab}
                  options={[
                    { value: 'resumen', label: 'Resumen' },
                    ...(activeCitySubmarkets.length > 0
                      ? [{ value: 'barrios' as const, label: 'Barrios', count: activeCitySubmarkets.length }]
                      : []),
                    { value: 'alojamientos', label: 'Alojamientos', count: activeCityListings.length }
                  ]}
                />
              </header>

              {effectiveCityTab === 'resumen' && (
                <div role="tabpanel" className="space-y-6">
                  {/* Single 2x2 Hairline-Divided Specification Grid */}
                  <section className={`${PANEL_CLASS} grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 border-[var(--app-border)]`}>
                    <div className="p-4 sm:p-5 space-y-2 md:border-r md:border-b border-[var(--app-border)]">
                      <div className="flex items-baseline justify-between gap-2 flex-wrap">
                        <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                          Huésped y estadía
                        </h2>
                        <span className="text-xs text-[var(--app-text-muted)]">
                          {activeCity.stayLength} · {activeCity.bookingWindow}
                        </span>
                      </div>
                      <p className="text-[13px] leading-relaxed text-[var(--app-text-secondary)]">
                        {activeCity.guestProfile}
                      </p>
                    </div>

                    <div className="p-4 sm:p-5 space-y-2 md:border-b border-[var(--app-border)]">
                      <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                        Oferta sugerida
                      </h2>
                      <p className="text-[13px] leading-relaxed text-[var(--app-text-secondary)]">
                        {activeCity.idealOffer}
                      </p>
                    </div>

                    <div className="p-4 sm:p-5 space-y-2 md:border-r border-[var(--app-border)]">
                      <h2 className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                        Ventaja competitiva
                      </h2>
                      <p className="text-[13px] leading-relaxed text-[var(--app-text-secondary)]">
                        {activeCity.advantages || activeCity.activeNote}
                      </p>
                    </div>

                    <div className="p-4 sm:p-5 space-y-2">
                      <h2 className="text-sm font-semibold text-amber-700 dark:text-amber-400">
                        Riesgo principal
                      </h2>
                      <p className="text-[13px] leading-relaxed text-[var(--app-text-secondary)]">
                        {activeCity.operationalRisk}
                      </p>
                    </div>
                  </section>

                  {/* Amenity Premiums Chart */}
                  {activeCityPremiums.length > 0 && (
                    <section className={`${PANEL_CLASS} p-4 sm:p-5 space-y-3`}>
                      <div className="flex items-baseline justify-between gap-2 flex-wrap">
                        <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                          Prima por comodidades (USD / noche)
                        </h2>
                        <span className="text-xs text-[var(--app-text-muted)]">
                          {activeCityPremiums.length} referencias comparables
                        </span>
                      </div>

                      <div
                        className="w-full"
                        style={{ height: Math.max(150, activeCityPremiums.length * 46) }}
                      >
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={activeCityPremiums}
                            layout="vertical"
                            margin={{ top: 4, right: 24, left: 4, bottom: 0 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="var(--app-border)" horizontal={false} />
                            <XAxis
                              type="number"
                              tick={{ fill: 'var(--app-text-secondary)', fontSize: 11.5 }}
                              axisLine={false}
                              tickLine={false}
                              tickFormatter={(v) => `$${v}`}
                            />
                            <YAxis
                              type="category"
                              dataKey="label"
                              width={220}
                              tick={{ fill: 'var(--app-text-primary)', fontSize: 11.5 }}
                              axisLine={false}
                              tickLine={false}
                            />
                            <Tooltip
                              cursor={{ fill: 'var(--app-hover)' }}
                              content={
                                <FlatChartTooltip
                                  formatter={(payload: any[]) => {
                                    const item = payload[0]?.payload
                                    return (
                                      <div className="space-y-1 text-xs">
                                        <div className="font-semibold text-[var(--app-text-primary)] tabular-nums">
                                          ${item.premiumAdr}/noche · {item.premiumPctLabel}
                                        </div>
                                        <div className="text-[var(--app-text-muted)] tabular-nums">
                                          Base ref.: ${item.baseAdr}/noche
                                        </div>
                                        <div className="text-[var(--app-text-secondary)] leading-snug">
                                          {item.detail}
                                        </div>
                                      </div>
                                    )
                                  }}
                                />
                              }
                            />
                            <Bar dataKey="premiumAdr" name="USD / noche" radius={[0, 4, 4, 0]} maxBarSize={22}>
                              {activeCityPremiums.map((item) => (
                                <Cell
                                  key={item.id}
                                  fill={
                                    item.tone === 'success'
                                      ? '#10b981'
                                      : item.tone === 'accent'
                                      ? 'var(--app-accent)'
                                      : 'var(--app-border-strong)'
                                  }
                                />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </section>
                  )}
                </div>
              )}

              {effectiveCityTab === 'barrios' && activeCitySubmarkets.length > 0 && (
                <div role="tabpanel" className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {activeCitySubmarkets.map((s) => {
                    const gap = computeAdrGap(s, activeCity.adrNumeric)
                    return (
                      <article
                        key={s.id}
                        className={`${PANEL_CLASS} p-4 flex flex-col justify-between gap-3 ${
                          s.status === 'excluido' ? 'opacity-70' : ''
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-start justify-between gap-3">
                            <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                              {s.name}
                            </h2>
                            <span className="text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                              {s.targetAdrRange.replace(' USD/noche', '')}
                              <span className="font-normal text-[var(--app-text-muted)]">/n</span>
                            </span>
                          </div>
                          <p className="text-xs leading-relaxed text-[var(--app-text-secondary)]">
                            {s.propertyTypes}. {s.guestProfile}
                          </p>
                          {(s.operationalRisk || s.autonomyNote) && (
                            <div className="space-y-1 pt-1 text-xs leading-relaxed text-[var(--app-text-secondary)]">
                              {s.operationalRisk && (
                                <p>
                                  <strong className="font-medium text-amber-700 dark:text-amber-400">
                                    Riesgo:{' '}
                                  </strong>
                                  {s.operationalRisk}
                                </p>
                              )}
                              {s.autonomyNote && (
                                <p>
                                  <strong className="font-medium text-[var(--app-text-primary)]">
                                    Autonomía:{' '}
                                  </strong>
                                  {s.autonomyNote}
                                </p>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="pt-2.5 border-t border-[var(--app-border)] flex flex-wrap items-center gap-2 text-xs">
                          {s.riskLevel && (
                            <StatusTag tone={riskTone(s.riskLevel)}>
                              {riskLabel(s.riskLevel)}
                            </StatusTag>
                          )}
                          {s.status === 'observacion' && (
                            <StatusTag tone="warning">Observación</StatusTag>
                          )}
                          {s.status === 'excluido' && (
                            <StatusTag tone="danger">Excluido</StatusTag>
                          )}
                          {gap && (
                            <span className="text-[var(--app-text-muted)] tabular-nums">
                              Media ${gap.avg} · {gap.multText}
                            </span>
                          )}
                          <span className="ml-auto tabular-nums text-[var(--app-text-secondary)]">
                            <strong className="font-semibold text-[var(--app-text-primary)]">
                              {s.activeLeads}
                            </strong>{' '}
                            {s.activeLeads === 1 ? 'lead' : 'leads'}
                          </span>
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}

              {effectiveCityTab === 'alojamientos' && (
                <div role="tabpanel" className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-[var(--app-text-secondary)]">
                      Alojamientos de referencia ordenados por tarifa promedio nocturna (ADR)
                    </p>
                    <button
                      type="button"
                      onClick={() => openAddListingModal(activeCity.id)}
                      className="h-7 px-2.5 rounded-md bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Plus size={12} weight="bold" aria-hidden="true" />
                      <span>Añadir en {activeCity.name}</span>
                    </button>
                  </div>

                  <DataTableRegion label={`Alojamientos líderes en ${activeCity.name}`}>
                    <table className="w-full border-collapse min-w-[600px]">
                      <caption className="sr-only">
                        Alojamientos de referencia en {activeCity.name}
                      </caption>
                      <thead>
                        <tr>
                          <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Alojamiento</th>
                          <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Destaca</th>
                          <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>Hab.</th>
                          <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>Pers.</th>
                          <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>Nota</th>
                          <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>USD / noche</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeCityListings.map((l) => (
                          <tr
                            key={l.id}
                            className="hover:bg-[var(--app-hover)] transition-colors last:[&>th]:border-b-0 last:[&>td]:border-b-0"
                          >
                            <th scope="row" className={`${TABLE_CELL_CLASS} text-left font-medium text-[var(--app-text-primary)]`}>
                              {l.name}
                            </th>
                            <td className={`${TABLE_CELL_CLASS} whitespace-nowrap`}>
                              <StatusTag tone={mapListingTone(l.tone)}>{l.feat}</StatusTag>
                            </td>
                            <td className={`${TABLE_CELL_CLASS} text-right tabular-nums text-[var(--app-text-primary)]`}>
                              {l.beds}
                            </td>
                            <td className={`${TABLE_CELL_CLASS} text-right tabular-nums text-[var(--app-text-primary)]`}>
                              {l.guests}
                            </td>
                            <td className={`${TABLE_CELL_CLASS} text-right tabular-nums text-[var(--app-text-secondary)]`}>
                              {l.rating > 0 ? l.rating.toFixed(1) : '—'}
                            </td>
                            <td className={`${TABLE_CELL_CLASS} text-right tabular-nums font-semibold text-[var(--app-text-primary)]`}>
                              ${Math.round(l.adr)}
                            </td>
                          </tr>
                        ))}
                        {activeCityListings.length === 0 && (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-xs text-[var(--app-text-muted)]">
                              No hay alojamientos cargados para {activeCity.name}.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </DataTableRegion>
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* VIEW 3: SUBMERCADOS Y COMODIDADES                              */}
          {/* ============================================================== */}
          {nav === 'submarkets' && (() => {
            const filteredSubmarkets =
              submarketFilter === 'Todos'
                ? study.submarkets
                : study.submarkets.filter((s) => s.marketName === submarketFilter)
            const filteredPremiums =
              submarketFilter === 'Todos'
                ? study.amenityPremiums
                : study.amenityPremiums.filter((p) => p.marketName === submarketFilter)
            const marketAvgById = new Map(study.markets.map((m) => [m.id, m.adrNumeric]))

            return (
              <div className="space-y-8">
                <section className="space-y-4">
                  <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-[var(--app-border)]">
                    <div className="space-y-1">
                      <h1 className="text-xl sm:text-[22px] font-semibold tracking-tight text-[var(--app-text-primary)]">
                        Submercados y barrios
                      </h1>
                      <p className="text-[12.5px] text-[var(--app-text-secondary)]">
                        Brecha frente a la tarifa promedio real, riesgo operativo y autonomía energética por zona
                      </p>
                    </div>
                    <SegmentedFilter
                      ariaLabel="Filtrar submercados por ciudad"
                      value={submarketFilter}
                      onChange={setSubmarketFilter}
                      size="sm"
                      options={[
                        'Todos',
                        ...Array.from(new Set(study.submarkets.map((s) => s.marketName)))
                      ].map((opt) => ({ value: opt, label: opt }))}
                    />
                  </header>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {filteredSubmarkets.map((s) => {
                      const gap = computeAdrGap(s, marketAvgById.get(s.marketId))
                      return (
                        <article
                          key={s.id}
                          className={`${PANEL_CLASS} p-4 flex flex-col justify-between gap-3 ${
                            s.status === 'excluido' ? 'opacity-70' : ''
                          }`}
                        >
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-3">
                              <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                                {s.name}
                                <span className="font-normal text-[var(--app-text-muted)]">
                                  {' '}
                                  · {s.marketName}
                                </span>
                              </h2>
                              <span className="text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                                {s.targetAdrRange.replace(' USD/noche', '')}
                                <span className="font-normal text-[var(--app-text-muted)]">/n</span>
                              </span>
                            </div>
                            <p className="text-xs leading-relaxed text-[var(--app-text-secondary)]">
                              {s.propertyTypes}. {s.bookingDynamics}
                            </p>
                            {(s.operationalRisk || s.autonomyNote) && (
                              <div className="space-y-1 pt-1 text-xs leading-relaxed text-[var(--app-text-secondary)]">
                                {s.operationalRisk && (
                                  <p>
                                    <strong className="font-medium text-amber-700 dark:text-amber-400">
                                      Riesgo:{' '}
                                    </strong>
                                    {s.operationalRisk}
                                  </p>
                                )}
                                {s.autonomyNote && (
                                  <p>
                                    <strong className="font-medium text-[var(--app-text-primary)]">
                                      Autonomía:{' '}
                                    </strong>
                                    {s.autonomyNote}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="pt-2.5 border-t border-[var(--app-border)] flex flex-wrap items-center gap-2 text-xs">
                            {s.riskLevel && (
                              <StatusTag tone={riskTone(s.riskLevel)}>
                                {riskLabel(s.riskLevel)}
                              </StatusTag>
                            )}
                            {s.status === 'observacion' && (
                              <StatusTag tone="warning">Observación</StatusTag>
                            )}
                            {s.status === 'excluido' && (
                              <StatusTag tone="danger">Excluido</StatusTag>
                            )}
                            {gap && (
                              <span className="text-[var(--app-text-muted)] tabular-nums">
                                {s.avgAdrLabel || 'Media'} ${gap.avg} · {gap.multText} ({gap.gapText})
                              </span>
                            )}
                            <span className="ml-auto tabular-nums text-[var(--app-text-secondary)]">
                              <strong className="font-semibold text-[var(--app-text-primary)]">
                                {s.activeLeads}
                              </strong>{' '}
                              {s.activeLeads === 1 ? 'lead' : 'leads'}
                            </span>
                          </div>
                        </article>
                      )
                    })}
                  </div>

                  {study.submarketsFootnote && (
                    <p className="text-xs text-[var(--app-text-muted)]">{study.submarketsFootnote}</p>
                  )}
                </section>

                <section className="space-y-4 pt-6 border-t border-[var(--app-border)]">
                  <div className="flex items-baseline justify-between flex-wrap gap-2">
                    <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                      Prima por comodidades — {submarketFilter === 'Todos' ? '5 mercados' : submarketFilter} (USD / noche)
                    </h2>
                    <span className="text-xs text-[var(--app-text-muted)]">
                      {filteredPremiums.length} referencias comparables
                    </span>
                  </div>

                  <div className={`${PANEL_CLASS} p-4`}>
                    <div
                      className="w-full"
                      style={{ height: Math.max(190, filteredPremiums.length * 36) }}
                    >
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart
                          data={filteredPremiums}
                          layout="vertical"
                          margin={{ top: 0, right: 24, left: 4, bottom: 0 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" stroke="var(--app-border)" horizontal={false} />
                          <XAxis
                            type="number"
                            tick={{ fill: 'var(--app-text-secondary)', fontSize: 11 }}
                            axisLine={false}
                            tickLine={false}
                            tickFormatter={(v) => `$${v}`}
                          />
                          <YAxis
                            type="category"
                            dataKey="label"
                            width={240}
                            tick={{ fill: 'var(--app-text-secondary)', fontSize: 11 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            cursor={{ fill: 'var(--app-hover)' }}
                            content={
                              <FlatChartTooltip
                                formatter={(payload: any[]) => {
                                  const item = payload[0]?.payload
                                  return (
                                    <div className="space-y-1 text-xs">
                                      <div className="font-semibold text-[var(--app-text-primary)] tabular-nums">
                                        {item.marketName}: ${item.premiumAdr}/noche ({item.premiumPctLabel})
                                      </div>
                                      <div className="text-[var(--app-text-muted)] tabular-nums">
                                        Base ref.: ${item.baseAdr}/noche
                                      </div>
                                      <div className="text-[var(--app-text-secondary)] leading-snug">
                                        {item.detail}
                                      </div>
                                    </div>
                                  )
                                }}
                              />
                            }
                          />
                          <Bar dataKey="premiumAdr" name="USD / noche" radius={[0, 4, 4, 0]} maxBarSize={20}>
                            {filteredPremiums.map((item) => (
                              <Cell
                                key={item.id}
                                fill={
                                  item.tone === 'success'
                                    ? '#10b981'
                                    : item.tone === 'accent'
                                    ? 'var(--app-accent)'
                                    : 'var(--app-border-strong)'
                                }
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  <DataTableRegion label="Detalle de prima por comodidades">
                    <table className="w-full border-collapse min-w-[700px]">
                      <caption className="sr-only">
                        Comparativa de tarifas base frente a propiedades con piscina y respaldo eléctrico
                      </caption>
                      <thead>
                        <tr>
                          <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Mercado</th>
                          <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Configuración</th>
                          <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>Base</th>
                          <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>Tarifa</th>
                          <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Prima</th>
                          <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Evidencia</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredPremiums.map((item) => (
                          <tr
                            key={item.id}
                            className="hover:bg-[var(--app-hover)] transition-colors last:[&>th]:border-b-0 last:[&>td]:border-b-0"
                          >
                            <th scope="row" className={`${TABLE_CELL_CLASS} text-left font-medium text-[var(--app-text-primary)] whitespace-nowrap`}>
                              {item.marketName}
                            </th>
                            <td className={`${TABLE_CELL_CLASS} text-[var(--app-text-primary)]`}>
                              {item.label}
                            </td>
                            <td className={`${TABLE_CELL_CLASS} text-right tabular-nums text-[var(--app-text-muted)]`}>
                              ${item.baseAdr}
                            </td>
                            <td className={`${TABLE_CELL_CLASS} text-right tabular-nums font-semibold text-[var(--app-text-primary)]`}>
                              ${item.premiumAdr}
                            </td>
                            <td className={`${TABLE_CELL_CLASS} whitespace-nowrap`}>
                              <StatusTag tone={mapListingTone(item.tone)}>
                                {item.premiumPctLabel}
                              </StatusTag>
                            </td>
                            <td className={`${TABLE_CELL_CLASS} text-[var(--app-text-secondary)] max-w-[260px]`}>
                              {item.detail}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </DataTableRegion>
                </section>
              </div>
            )
          })()}

          {/* ============================================================== */}
          {/* VIEW 4: COMPARADOR                                             */}
          {/* ============================================================== */}
          {nav === 'compare' && (
            <div className="space-y-6">
              <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-[var(--app-border)]">
                <div className="space-y-1">
                  <h1 className="text-xl sm:text-[22px] font-semibold tracking-tight text-[var(--app-text-primary)]">
                    Comparador directo
                  </h1>
                  <p className="text-[12.5px] text-[var(--app-text-secondary)]">
                    Contrasta ingresos, oferta, tarifas y leads entre dos mercados del corredor
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    aria-label="Primer mercado a comparar"
                    value={compareLeftId}
                    onChange={(e) => setCompareLeftId(e.target.value)}
                    className="h-8 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] text-xs text-[var(--app-text-primary)] outline-none focus:border-[var(--app-accent)]"
                  >
                    {marketsByRank.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setCompareLeftId(compareRightId)
                      setCompareRightId(compareLeftId)
                    }}
                    aria-label="Intercambiar mercados"
                    title="Intercambiar mercados"
                    className="h-8 w-8 rounded-md border border-[var(--app-border)] bg-[var(--app-bg-secondary)] hover:bg-[var(--app-hover)] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] inline-flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <ArrowsLeftRight size={13} />
                  </button>
                  <select
                    aria-label="Segundo mercado a comparar"
                    value={compareRightId}
                    onChange={(e) => setCompareRightId(e.target.value)}
                    className="h-8 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] text-xs text-[var(--app-text-primary)] outline-none focus:border-[var(--app-accent)]"
                  >
                    {marketsByRank.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </header>

              {compareLeft && compareRight && compareLeft.id === compareRight.id && (
                <div className="rounded-[10px] border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
                  Seleccionaste <strong>{compareLeft.name}</strong> en ambos lados. Elige dos mercados distintos para ver diferencias.
                </div>
              )}

              {compareLeft && compareRight && (
                <>
                  <div
                    className={`${PANEL_CLASS} grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--app-border)]`}
                  >
                    {[
                      {
                        label: 'Ingreso anual',
                        leftVal: compareLeft.annualRevenue,
                        rightVal: compareRight.annualRevenue,
                        fmt: (v: number) => `$${v.toLocaleString('en-US')}`
                      },
                      {
                        label: 'Nota AirDNA',
                        leftVal: compareLeft.score,
                        rightVal: compareRight.score,
                        fmt: (v: number) => `${v}/100`
                      },
                      {
                        label: 'Retención de oferta (1a)',
                        leftVal: Number((100 - compareLeft.supplyDropPct).toFixed(1)),
                        rightVal: Number((100 - compareRight.supplyDropPct).toFixed(1)),
                        fmt: (v: number) => `${v}%`
                      }
                    ].map((stat) => {
                      const leftWins = stat.leftVal >= stat.rightVal
                      const total = stat.leftVal + stat.rightVal || 1
                      const leftPct = Math.round((stat.leftVal / total) * 100)
                      return (
                        <div key={stat.label} className="p-4 space-y-2">
                          <div className="text-xs text-[var(--app-text-secondary)] font-medium">
                            {stat.label}
                          </div>
                          <div className="flex items-baseline justify-between gap-2 text-xs tabular-nums">
                            <span
                              className={
                                leftWins
                                  ? 'font-semibold text-[var(--app-text-primary)]'
                                  : 'text-[var(--app-text-muted)]'
                              }
                            >
                              {compareLeft.name} · {stat.fmt(stat.leftVal)}
                            </span>
                            <span
                              className={
                                !leftWins
                                  ? 'font-semibold text-[var(--app-text-primary)]'
                                  : 'text-[var(--app-text-muted)]'
                              }
                            >
                              {stat.fmt(stat.rightVal)} · {compareRight.name}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-[var(--app-bg-tertiary)] gap-px">
                            <div
                              className="h-full"
                              style={{
                                width: `${leftPct}%`,
                                background: leftWins
                                  ? 'var(--app-accent)'
                                  : 'var(--app-border-strong)'
                              }}
                            />
                            <div
                              className="h-full flex-1"
                              style={{
                                background: !leftWins
                                  ? 'var(--app-accent)'
                                  : 'var(--app-border-strong)'
                              }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <DataTableRegion label={`Comparativa entre ${compareLeft.name} y ${compareRight.name}`}>
                    <table className="w-full border-collapse min-w-[560px]">
                      <caption className="sr-only">
                        Comparativa métrica a métrica entre {compareLeft.name} y {compareRight.name}
                      </caption>
                      <thead>
                        <tr>
                          <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Métrica</th>
                          <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-[var(--app-text-primary)]`}>
                            {compareLeft.name}
                          </th>
                          <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-[var(--app-text-primary)]`}>
                            {compareRight.name}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {[
                          [
                            'Ingreso anual / YoY',
                            `$${compareLeft.annualRevenue.toLocaleString('en-US')} (${compareLeft.revenueYoY})`,
                            `$${compareRight.annualRevenue.toLocaleString('en-US')} (${compareRight.revenueYoY})`
                          ],
                          [
                            'Activos / Purga 1a',
                            `${compareLeft.activeListings.toLocaleString('en-US')} (-${compareLeft.supplyDropPct}%)`,
                            `${compareRight.activeListings.toLocaleString('en-US')} (-${compareRight.supplyDropPct}%)`
                          ],
                          [
                            'ADR / Top 25%',
                            `${compareLeft.adrLabel} · ${compareLeft.top25Range}`,
                            `${compareRight.adrLabel} · ${compareRight.top25Range}`
                          ],
                          [
                            'Ocupación / Estadía',
                            `${compareLeft.occupancyLabel} · ${compareLeft.stayLength}`,
                            `${compareRight.occupancyLabel} · ${compareRight.stayLength}`
                          ],
                          [
                            'Leads A7RBNB',
                            `${compareLeft.leadsActive} activos`,
                            `${compareRight.leadsActive} activos`
                          ],
                          ['Oferta sugerida', compareLeft.idealOffer, compareRight.idealOffer]
                        ].map(([label, lv, rv]) => (
                          <tr
                            key={label}
                            className="hover:bg-[var(--app-hover)] transition-colors last:[&>th]:border-b-0 last:[&>td]:border-b-0"
                          >
                            <th scope="row" className={`${TABLE_CELL_CLASS} text-left font-medium text-[var(--app-text-secondary)] whitespace-nowrap`}>
                              {label}
                            </th>
                            <td className={`${TABLE_CELL_CLASS} text-[var(--app-text-primary)] tabular-nums`}>
                              {lv}
                            </td>
                            <td className={`${TABLE_CELL_CLASS} text-[var(--app-text-primary)] tabular-nums`}>
                              {rv}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </DataTableRegion>
                </>
              )}

              <section className="space-y-2.5 pt-2">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                    Referencia estructural: La Habana vs. Varadero
                  </h2>
                  <p className="text-xs text-[var(--app-text-secondary)] mt-0.5">
                    Comparativa de configuración de oferta entre los dos mercados principales del estudio
                  </p>
                </div>
                <DataTableRegion label="Referencia estructural entre La Habana y Varadero">
                  <table className="w-full border-collapse min-w-[560px]">
                    <caption className="sr-only">
                      Estructura interna de oferta entre La Habana y Varadero
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Dimensión</th>
                        <th scope="col" className={TABLE_HEAD_CELL_CLASS}>La Habana</th>
                        <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Varadero</th>
                      </tr>
                    </thead>
                    <tbody>
                      {study.marketComparisons.map((row) => (
                        <tr
                          key={row.id}
                          className="hover:bg-[var(--app-hover)] transition-colors last:[&>th]:border-b-0 last:[&>td]:border-b-0"
                        >
                          <th scope="row" className={`${TABLE_CELL_CLASS} text-left font-medium text-[var(--app-text-secondary)] whitespace-nowrap`}>
                            {row.metric}
                          </th>
                          <td className={`${TABLE_CELL_CLASS} text-[var(--app-text-primary)]`}>
                            {row.leftValue}
                          </td>
                          <td className={`${TABLE_CELL_CLASS} text-[var(--app-text-primary)]`}>
                            {row.rightValue}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </DataTableRegion>
              </section>
            </div>
          )}

          {/* ============================================================== */}
          {/* VIEW 5: ALOJAMIENTOS LÍDERES                                   */}
          {/* ============================================================== */}
          {nav === 'listings' && (
            <div className="space-y-4">
              <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-[var(--app-border)]">
                <div className="space-y-1">
                  <h1 className="text-xl sm:text-[22px] font-semibold tracking-tight text-[var(--app-text-primary)]">
                    Alojamientos líderes
                  </h1>
                  <p className="text-[12.5px] text-[var(--app-text-secondary)] tabular-nums">
                    {filteredListings.length} de {study.listings.length} alojamientos · ADR promedio:{' '}
                    <strong className="font-semibold text-[var(--app-text-primary)]">
                      ${avgFilteredAdr}/noche
                    </strong>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openAddListingModal()}
                  className="h-8 px-3 rounded-md bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors self-start sm:self-auto"
                >
                  <Plus size={13} weight="bold" aria-hidden="true" />
                  <span>Añadir alojamiento</span>
                </button>
              </header>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <SegmentedFilter
                  ariaLabel="Filtrar alojamientos por ciudad"
                  value={listingMarketFilter}
                  onChange={setListingMarketFilter}
                  size="sm"
                  options={listingMarkets.map((mName) => ({
                    value: mName,
                    label: mName,
                    count:
                      mName === 'Todos'
                        ? study.listings.length
                        : study.listings.filter((l) => l.market === mName).length
                  }))}
                />

                <div className="relative w-full sm:w-56">
                  <MagnifyingGlass
                    size={13}
                    aria-hidden="true"
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--app-text-muted)] pointer-events-none"
                  />
                  <input
                    type="search"
                    aria-label="Buscar alojamiento"
                    value={listingSearch}
                    onChange={(e) => setListingSearch(e.target.value)}
                    placeholder="Buscar por nombre o rasgo..."
                    className="w-full h-8 pl-8 pr-7 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] text-xs text-[var(--app-text-primary)] placeholder:text-[var(--app-text-muted)] focus:outline-none focus:border-[var(--app-accent)]"
                  />
                  {listingSearch && (
                    <button
                      type="button"
                      onClick={() => setListingSearch('')}
                      aria-label="Limpiar búsqueda"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
              </div>

              <DataTableRegion label="Alojamientos líderes en Cuba">
                <table className="w-full border-collapse min-w-[740px]">
                  <caption className="sr-only">
                    Lista ordenable de alojamientos líderes del estudio Airbnb Cuba
                  </caption>
                  <thead>
                    <tr>
                      {(
                        [
                          ['name', 'Alojamiento', 'left'],
                          ['market', 'Ciudad', 'left'],
                          ['feat', 'Destaca', 'left'],
                          ['beds', 'Hab.', 'right'],
                          ['guests', 'Pers.', 'right'],
                          ['rating', 'Nota', 'right'],
                          ['adr', 'USD / noche', 'right']
                        ] as [keyof AirbnbTopListing, string, 'left' | 'right'][]
                      ).map(([field, label, align]) => (
                        <th
                          key={field}
                          scope="col"
                          aria-sort={
                            listingSortField === field
                              ? listingSortAsc
                                ? 'ascending'
                                : 'descending'
                              : undefined
                          }
                          className="p-0 border-b border-[var(--app-border)] bg-[var(--app-bg-tertiary)]/75 whitespace-nowrap"
                        >
                          <button
                            type="button"
                            aria-description="Ordenable"
                            onClick={() => handleSortListings(field)}
                            className={`w-full py-2.5 px-3 text-[12px] font-medium text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] inline-flex items-center gap-1 cursor-pointer transition-colors ${
                              align === 'right' ? 'justify-end' : 'justify-start'
                            }`}
                          >
                            <span>{label}</span>
                            <SortCaret active={listingSortField === field} asc={listingSortAsc} />
                          </button>
                        </th>
                      ))}
                      <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} w-10`} aria-label="Acciones" />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredListings.map((l) => (
                      <tr
                        key={l.id}
                        className="group hover:bg-[var(--app-hover)] transition-colors last:[&>th]:border-b-0 last:[&>td]:border-b-0"
                      >
                        <th scope="row" className={`${TABLE_CELL_CLASS} text-left font-medium text-[var(--app-text-primary)]`}>
                          {l.name}
                        </th>
                        <td className={`${TABLE_CELL_CLASS} text-[var(--app-text-secondary)] whitespace-nowrap`}>
                          <span className="inline-flex items-center gap-1.5">
                            <MarketThumb idOrName={l.marketId} size={15} />
                            <span>{l.market}</span>
                          </span>
                        </td>
                        <td className={`${TABLE_CELL_CLASS} whitespace-nowrap`}>
                          <StatusTag tone={mapListingTone(l.tone)}>{l.feat}</StatusTag>
                        </td>
                        <td className={`${TABLE_CELL_CLASS} text-right tabular-nums text-[var(--app-text-primary)]`}>
                          {l.beds}
                        </td>
                        <td className={`${TABLE_CELL_CLASS} text-right tabular-nums text-[var(--app-text-primary)]`}>
                          {l.guests}
                        </td>
                        <td className={`${TABLE_CELL_CLASS} text-right tabular-nums text-[var(--app-text-secondary)]`}>
                          {l.rating > 0 ? l.rating.toFixed(1) : '—'}
                        </td>
                        <td className={`${TABLE_CELL_CLASS} text-right tabular-nums font-semibold text-[var(--app-text-primary)]`}>
                          ${Math.round(l.adr)}
                        </td>
                        <td className={`${TABLE_CELL_CLASS} px-2 text-center`}>
                          <button
                            type="button"
                            onClick={() => handleDeleteListing(l)}
                            aria-label={`Eliminar ${l.name}`}
                            className="p-1 rounded-md text-[var(--app-text-muted)] hover:text-rose-700 dark:hover:text-rose-400 hover:bg-[var(--app-hover)] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 cursor-pointer transition-opacity"
                          >
                            <Trash size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {filteredListings.length === 0 && (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-xs text-[var(--app-text-muted)]">
                          No hay alojamientos que coincidan con el filtro actual.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </DataTableRegion>
            </div>
          )}

          {/* ============================================================== */}
          {/* VIEW 6: OPORTUNIDADES Y ALERTAS                                */}
          {/* ============================================================== */}
          {nav === 'opportunities' && (() => {
            const marketById = new Map(study.markets.map((m) => [m.id, m]))
            const growingMarkets = [...study.markets]
              .filter((m) => m.revenueYoYPositive)
              .sort((a, b) => parseSignedPercent(b.revenueYoY) - parseSignedPercent(a.revenueYoY))
            const topPurgeMarket = [...study.markets].sort(
              (a, b) => b.supplyDropPct - a.supplyDropPct
            )[0]
            const zeroLeadMarkets = study.markets.filter((m) => m.leadsActive === 0)
            const reviewSubmarkets = study.submarkets.filter(
              (s) => (s.status === 'observacion' || s.status === 'excluido') && s.activeLeads > 0
            )
            const reviewLeadTotal = reviewSubmarkets.reduce((sum, s) => sum + s.activeLeads, 0)

            type OppTag = Exclude<OpportunityFilter, 'Todas'>
            interface OpportunityRow {
              id: string
              zone: string
              marketId: string
              marketName: string
              tag: OppTag
              tagTone: SemanticTone
              score: number
              gapText: string
              multMax: number
              riskLevel?: AirbnbSubmarket['riskLevel']
              activeLeads: number
              reason: string
              action: string
              status?: AirbnbSubmarket['status']
            }

            const rows: OpportunityRow[] = study.submarkets.map((s) => {
              const parent = marketById.get(s.marketId)
              const gap = computeAdrGap(s, parent?.adrNumeric)
              const avg = s.avgAdr ?? parent?.adrNumeric ?? 1
              const multMax = s.targetAdrMax ? s.targetAdrMax / avg : 1

              let tag: OppTag = 'Alta prima'
              let tagTone: SemanticTone = 'accent'
              let reason = s.adrGapNote || s.bookingDynamics
              let action = 'Priorizar captación con respaldo eléctrico confirmado.'

              if (s.status === 'excluido' || s.status === 'observacion') {
                tag = 'Revisar lead'
                tagTone = s.status === 'excluido' ? 'danger' : 'warning'
                reason =
                  s.status === 'excluido'
                    ? 'Prospecto fuera de la zona correcta; requiere reubicación en CRM.'
                    : s.adrGapNote || 'Zona en observación: exigir condición premium y autonomía.'
                action =
                  s.status === 'excluido'
                    ? 'Reubicar lead hacia Trinidad / Escambray o descartar.'
                    : 'Auditar caso puntual antes de abrir prospección.'
              } else if (parent?.revenueYoYPositive) {
                tag = 'Crecimiento'
                tagTone = 'success'
                reason = `${parent.name} crece ${parent.revenueYoY} YoY con purga de -${parent.supplyDropPct}% de oferta.`
                action =
                  s.activeLeads === 0
                    ? 'Abrir primeros 3–5 contactos en la zona.'
                    : 'Ampliar cartera con casas con terraza o piscina y luz 24h.'
              } else if (s.activeLeads === 0 && multMax >= 2.2) {
                tag = 'Sin leads'
                tagTone = 'accent'
                reason = `0 leads activos frente a un techo de ${multMax.toFixed(1)}x la media ($${avg}/n).`
                action = 'Abrir prospección inicial (meta: 5–10 independientes).'
              } else if (multMax >= 3) {
                tag = 'Alta prima'
                tagTone = 'accent'
                reason = s.adrGapNote || `Potencial de hasta ${multMax.toFixed(1)}x sobre la media.`
                action = 'Ofrecer Vía A (Revenue Partner) si tiene energía 24h.'
              }

              let score = 40
              if (parent?.revenueYoYPositive) score += 20
              if (multMax >= 4) score += 20
              else if (multMax >= 2.5) score += 14
              else if (multMax >= 1.8) score += 8
              if (s.activeLeads === 0 && s.status === 'activo') score += 12
              else if (s.activeLeads <= 1 && s.status === 'activo') score += 6
              if (parent && parent.supplyDropPct >= 50) score += 8
              if (s.riskLevel === 'bajo') score += 8
              else if (s.riskLevel === 'alto') score -= 10
              if (s.status === 'observacion') score -= 18
              if (s.status === 'excluido') score -= 30
              score = Math.max(10, Math.min(98, Math.round(score)))

              return {
                id: s.id,
                zone: s.name,
                marketId: s.marketId,
                marketName: s.marketName,
                tag,
                tagTone,
                score,
                gapText: gap ? `${gap.multText} (${gap.gapText})` : s.targetAdrRange,
                multMax,
                riskLevel: s.riskLevel,
                activeLeads: s.activeLeads,
                reason,
                action,
                status: s.status
              }
            })

            const filteredRows = (
              opportunityFilter === 'Todas'
                ? [...rows]
                : rows.filter((r) => r.tag === opportunityFilter)
            ).sort((a, b) => {
              const factor = opportunitySortAsc ? 1 : -1
              if (opportunitySortField === 'zone') {
                return TEXT_COLLATOR.compare(a.zone, b.zone) * factor
              }
              return (a[opportunitySortField] - b[opportunitySortField]) * factor
            })

            const topGapRow = rows
              .filter((r) => r.status === 'activo')
              .sort((a, b) => b.multMax - a.multMax)[0]
            const untouchedActiveCount = study.submarkets.filter(
              (s) => s.status === 'activo' && s.activeLeads <= 1
            ).length

            const alerts: Array<{
              id: string
              tone: SemanticTone
              badge: string
              title: string
              body: string
              cta: string
              target: NavTarget
            }> = [
              ...growingMarkets.map((m) => ({
                id: `grow-${m.id}`,
                tone: 'success' as const,
                badge: `Crecimiento ${m.revenueYoY}`,
                title: `${m.name}: ingresos en alza con menor competencia`,
                body: `Crece ${m.revenueYoY} YoY tras una purga de -${m.supplyDropPct}% de oferta. Quedan ${m.activeListings} anuncios activos y ${m.leadsActive} ${
                  m.leadsActive === 1 ? 'lead' : 'leads'
                } en cartera.`,
                cta: 'Abrir mercado',
                target: `market:${m.id}` as NavTarget
              })),
              ...zeroLeadMarkets.slice(0, 1).map((m) => ({
                id: `zero-${m.id}`,
                tone: 'accent' as const,
                badge: 'Sin prospección',
                title: `${m.name}: #${m.rank} en ingresos con 0 leads activos`,
                body: `Promedia $${m.annualRevenue.toLocaleString('en-US')}/año y fue el mercado más estable (-${m.supplyDropPct}% purga). Hueco abierto en casas frente al mar y con paneles solares.`,
                cta: 'Abrir ficha',
                target: `market:${m.id}` as NavTarget
              })),
              ...(reviewSubmarkets.length > 0
                ? [
                    {
                      id: 'cleanup-leads',
                      tone: 'warning' as const,
                      badge: 'Revisar CRM',
                      title: `${reviewLeadTotal} ${
                        reviewLeadTotal === 1 ? 'lead requiere' : 'leads requieren'
                      } revisión de zona`,
                      body: reviewSubmarkets
                        .map(
                          (s) =>
                            `${s.name} (${s.activeLeads} ${s.activeLeads === 1 ? 'lead' : 'leads'}, ${
                              s.status === 'excluido' ? 'excluido' : 'observación'
                            })`
                        )
                        .join(' · '),
                      cta: 'Ver submercados',
                      target: 'submarkets' as NavTarget
                    }
                  ]
                : [])
            ]

            return (
              <div className="space-y-6">
                <header className="space-y-1 pb-4 border-b border-[var(--app-border)]">
                  <h1 className="text-xl sm:text-[22px] font-semibold tracking-tight text-[var(--app-text-primary)]">
                    Oportunidades y señales de mercado
                  </h1>
                  <p className="text-[12.5px] text-[var(--app-text-secondary)]">
                    Priorización calculada con ingresos YoY, purga de oferta, brecha de tarifas y cobertura de leads
                  </p>
                </header>

                {/* KPI Strip */}
                <div
                  className={`${PANEL_CLASS} grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--app-border)]`}
                >
                  <div className="p-4">
                    <div className="text-xs text-[var(--app-text-secondary)]">Mercados en alza</div>
                    <div className="text-2xl font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                      {growingMarkets.length}
                    </div>
                    <div className="text-xs text-[var(--app-text-secondary)] mt-1 truncate">
                      {growingMarkets.map((m) => `${m.name} ${m.revenueYoY}`).join(' · ') || 'Ninguno'}
                    </div>
                  </div>
                  <div className="p-4">
                    <div className="text-xs text-[var(--app-text-secondary)]">Zonas sub-atendidas</div>
                    <div className="text-2xl font-semibold tabular-nums text-[var(--app-text-primary)] mt-1">
                      {untouchedActiveCount}
                    </div>
                    <div className="text-xs text-[var(--app-text-secondary)] mt-1">
                      Submercados activos con 0–1 lead
                    </div>
                  </div>
                  <div className="p-4">
                    <div className="text-xs text-[var(--app-text-secondary)]">Mayor purga de oferta</div>
                    <div className="text-2xl font-semibold tabular-nums text-amber-700 dark:text-amber-400 mt-1">
                      -{topPurgeMarket?.supplyDropPct ?? 0}%
                    </div>
                    <div className="text-xs text-[var(--app-text-secondary)] mt-1 truncate">
                      {topPurgeMarket?.name} · menos competencia
                    </div>
                  </div>
                  <div className="p-4">
                    <div className="text-xs text-[var(--app-text-secondary)]">Mayor brecha ADR</div>
                    <div className="text-2xl font-semibold tabular-nums text-[var(--app-accent)] mt-1">
                      {topGapRow ? `${topGapRow.multMax.toFixed(1)}x` : '—'}
                    </div>
                    <div className="text-xs text-[var(--app-text-secondary)] mt-1 truncate">
                      {topGapRow ? topGapRow.zone : '—'}
                    </div>
                  </div>
                </div>

                {/* Priority Alerts (clean hairline list, not bloated cards) */}
                {alerts.length > 0 && (
                  <section className="space-y-2.5">
                    <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                      Alertas prioritarias
                    </h2>
                    <div className={`${PANEL_CLASS} divide-y divide-[var(--app-border)]`}>
                      {alerts.map((al) => (
                        <div
                          key={al.id}
                          className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <StatusTag tone={al.tone}>{al.badge}</StatusTag>
                              <h3 className="text-[13.5px] font-semibold text-[var(--app-text-primary)]">
                                {al.title}
                              </h3>
                            </div>
                            <p className="text-xs leading-relaxed text-[var(--app-text-secondary)] max-w-[75ch]">
                              {al.body}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setNav(al.target)}
                            className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] hover:bg-[var(--app-hover)] text-xs font-medium text-[var(--app-text-primary)] shrink-0 self-start sm:self-center cursor-pointer transition-colors"
                          >
                            <span>{al.cta}</span>
                            <ArrowRight size={12} aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Sortable Opportunity Matrix Table */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                      Matriz de zonas por oportunidad ({filteredRows.length})
                    </h2>
                    <SegmentedFilter
                      ariaLabel="Filtrar oportunidades por señal"
                      value={opportunityFilter}
                      onChange={setOpportunityFilter}
                      size="sm"
                      options={(
                        ['Todas', 'Crecimiento', 'Sin leads', 'Alta prima', 'Revisar lead'] as OpportunityFilter[]
                      ).map((opt) => ({ value: opt, label: opt }))}
                    />
                  </div>

                  <DataTableRegion label="Matriz de zonas por índice de oportunidad">
                    <table className="w-full border-collapse min-w-[780px]">
                      <caption className="sr-only">
                        Submercados ordenados por índice de oportunidad comercial
                      </caption>
                      <thead>
                        <tr>
                          <th
                            scope="col"
                            aria-sort={
                              opportunitySortField === 'zone'
                                ? opportunitySortAsc
                                  ? 'ascending'
                                  : 'descending'
                                : undefined
                            }
                            className="p-0 border-b border-[var(--app-border)] bg-[var(--app-bg-tertiary)]/75 whitespace-nowrap"
                          >
                            <button
                              type="button"
                              aria-description="Ordenable"
                              onClick={() => handleSortOpportunities('zone')}
                              className="w-full py-2.5 px-3 text-[12px] font-medium text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>Zona</span>
                              <SortCaret active={opportunitySortField === 'zone'} asc={opportunitySortAsc} />
                            </button>
                          </th>
                          <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Señal</th>
                          <th
                            scope="col"
                            aria-sort={
                              opportunitySortField === 'score'
                                ? opportunitySortAsc
                                  ? 'ascending'
                                  : 'descending'
                                : undefined
                            }
                            className="p-0 border-b border-[var(--app-border)] bg-[var(--app-bg-tertiary)]/75 whitespace-nowrap"
                          >
                            <button
                              type="button"
                              aria-description="Ordenable"
                              onClick={() => handleSortOpportunities('score')}
                              className="w-full py-2.5 px-3 text-[12px] font-medium text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] inline-flex items-center justify-end gap-1 cursor-pointer"
                            >
                              <span>Índice</span>
                              <SortCaret active={opportunitySortField === 'score'} asc={opportunitySortAsc} />
                            </button>
                          </th>
                          <th
                            scope="col"
                            aria-sort={
                              opportunitySortField === 'multMax'
                                ? opportunitySortAsc
                                  ? 'ascending'
                                  : 'descending'
                                : undefined
                            }
                            className="p-0 border-b border-[var(--app-border)] bg-[var(--app-bg-tertiary)]/75 whitespace-nowrap"
                          >
                            <button
                              type="button"
                              aria-description="Ordenable"
                              onClick={() => handleSortOpportunities('multMax')}
                              className="w-full py-2.5 px-3 text-[12px] font-medium text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>Brecha ADR</span>
                              <SortCaret active={opportunitySortField === 'multMax'} asc={opportunitySortAsc} />
                            </button>
                          </th>
                          <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Riesgo</th>
                          <th
                            scope="col"
                            aria-sort={
                              opportunitySortField === 'activeLeads'
                                ? opportunitySortAsc
                                  ? 'ascending'
                                  : 'descending'
                                : undefined
                            }
                            className="p-0 border-b border-[var(--app-border)] bg-[var(--app-bg-tertiary)]/75 whitespace-nowrap"
                          >
                            <button
                              type="button"
                              aria-description="Ordenable"
                              onClick={() => handleSortOpportunities('activeLeads')}
                              className="w-full py-2.5 px-3 text-[12px] font-medium text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] inline-flex items-center justify-end gap-1 cursor-pointer"
                            >
                              <span>Leads</span>
                              <SortCaret active={opportunitySortField === 'activeLeads'} asc={opportunitySortAsc} />
                            </button>
                          </th>
                          <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Acción sugerida</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredRows.map((r) => (
                          <tr
                            key={r.id}
                            className="hover:bg-[var(--app-hover)] transition-colors last:[&>th]:border-b-0 last:[&>td]:border-b-0"
                          >
                            <th scope="row" className={`${TABLE_CELL_CLASS} text-left whitespace-nowrap`}>
                              <button
                                type="button"
                                onClick={() => setNav(`market:${r.marketId}`)}
                                className="text-left group cursor-pointer"
                              >
                                <div className="font-medium text-[var(--app-text-primary)] group-hover:text-[var(--app-accent)] transition-colors">
                                  {r.zone}
                                </div>
                                <div className="text-[11.5px] font-normal text-[var(--app-text-muted)]">
                                  {r.marketName}
                                </div>
                              </button>
                            </th>
                            <td className={`${TABLE_CELL_CLASS} whitespace-nowrap`}>
                              <StatusTag tone={r.tagTone}>{r.tag}</StatusTag>
                            </td>
                            <td className={`${TABLE_CELL_CLASS} text-right tabular-nums whitespace-nowrap`}>
                              <div className="inline-flex items-center gap-2 justify-end">
                                <div className="w-12 h-1.5 rounded-full bg-[var(--app-bg-tertiary)] overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-[var(--app-accent)]"
                                    style={{ width: `${r.score}%` }}
                                  />
                                </div>
                                <span className="font-semibold text-[var(--app-text-primary)] w-6 text-right">
                                  {r.score}
                                </span>
                              </div>
                            </td>
                            <td className={`${TABLE_CELL_CLASS} tabular-nums text-emerald-700 dark:text-emerald-400 font-medium whitespace-nowrap`}>
                              {r.gapText}
                            </td>
                            <td className={`${TABLE_CELL_CLASS} whitespace-nowrap`}>
                              <span className={`text-xs font-medium ${semanticToneTextClass(riskTone(r.riskLevel))}`}>
                                {riskLabel(r.riskLevel)}
                              </span>
                            </td>
                            <td className={`${TABLE_CELL_CLASS} text-right tabular-nums font-medium text-[var(--app-text-primary)]`}>
                              {r.activeLeads}
                            </td>
                            <td className={`${TABLE_CELL_CLASS} text-xs text-[var(--app-text-secondary)] max-w-[260px]`}>
                              {r.action}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </DataTableRegion>

                  <p className="text-xs text-[var(--app-text-muted)]">
                    El índice (10–98) pondera crecimiento YoY del mercado, multiplicador de tarifa sobre la media, purga de oferta (&gt;50%), cobertura actual de leads y riesgo operativo.
                  </p>
                </section>
              </div>
            )
          })()}

          {/* ============================================================== */}
          {/* VIEW 7: PLAN Y LEADS                                           */}
          {/* ============================================================== */}
          {nav === 'plan' && (
            <div className="space-y-7">
              <header className="space-y-1 pb-4 border-b border-[var(--app-border)]">
                <h1 className="text-xl sm:text-[22px] font-semibold tracking-tight text-[var(--app-text-primary)]">
                  Plan comercial y cartera de leads
                </h1>
                <p className="text-[12.5px] text-[var(--app-text-secondary)] tabular-nums">
                  {totalLeads} leads activos en A7RBNB · Seguimiento táctico 30 / 60 / 90 días
                </p>
              </header>

              {/* Pipeline */}
              <section className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                    Pipeline por mercado
                  </h2>
                  <span className="text-xs text-[var(--app-text-muted)] tabular-nums">
                    {totalLeads} activos totales
                  </span>
                </div>

                <div
                  className="h-2 w-full rounded-[4px] overflow-hidden flex bg-[var(--app-bg-tertiary)] gap-px"
                  aria-hidden="true"
                >
                  {marketsByRank
                    .filter((m) => m.leadsActive > 0)
                    .map((m, idx) => (
                      <div
                        key={m.id}
                        title={`${m.name}: ${m.leadsActive} leads`}
                        style={{
                          width: `${(m.leadsActive / (totalLeads || 1)) * 100}%`,
                          background: shareBarColor(idx)
                        }}
                      />
                    ))}
                </div>

                <DataTableRegion label="Pipeline de leads por mercado">
                  <table className="w-full border-collapse min-w-[560px]">
                    <caption className="sr-only">
                      Leads activos, descartados y resumen por mercado
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Mercado</th>
                        <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>Activos</th>
                        <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>Descartados</th>
                        <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Detalle</th>
                      </tr>
                    </thead>
                    <tbody>
                      {marketsByRank.map((m) => (
                        <tr
                          key={m.id}
                          className="hover:bg-[var(--app-hover)] transition-colors last:[&>th]:border-b-0 last:[&>td]:border-b-0"
                        >
                          <th scope="row" className={`${TABLE_CELL_CLASS} text-left whitespace-nowrap`}>
                            <button
                              type="button"
                              onClick={() => setNav(`market:${m.id}`)}
                              className="inline-flex items-center gap-2 font-medium text-[var(--app-text-primary)] hover:text-[var(--app-accent)] cursor-pointer transition-colors"
                            >
                              <MarketThumb idOrName={m.id} size={18} />
                              <span>{m.name}</span>
                            </button>
                          </th>
                          <td className={`${TABLE_CELL_CLASS} text-right tabular-nums font-semibold text-[var(--app-text-primary)]`}>
                            {m.leadsActive}
                          </td>
                          <td className={`${TABLE_CELL_CLASS} text-right tabular-nums text-[var(--app-text-secondary)]`}>
                            {m.leadsDiscarded}
                          </td>
                          <td className={`${TABLE_CELL_CLASS} text-xs text-[var(--app-text-secondary)]`}>
                            {m.leadsSummary}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </DataTableRegion>
              </section>

              {/* 30/60/90 Action Plan */}
              <section className="space-y-3">
                <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                  Plan 30 / 60 / 90 días
                </h2>
                <div
                  className={`${PANEL_CLASS} grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[var(--app-border)]`}
                >
                  {study.actionPlan.map((phase) => {
                    const status = phase.status || 'pending'
                    return (
                      <div key={phase.id} className="p-4 flex flex-col justify-between gap-4">
                        <div className="space-y-1.5">
                          <div className="flex items-baseline justify-between gap-2">
                            <h3 className="text-sm font-semibold text-[var(--app-text-primary)]">
                              {phase.title}
                            </h3>
                            <span className="text-xs font-medium text-[var(--app-accent)] whitespace-nowrap">
                              {phase.horizon}
                            </span>
                          </div>
                          <p className="text-xs leading-relaxed text-[var(--app-text-secondary)]">
                            {phase.description}
                          </p>
                        </div>

                        <div className="pt-2 border-t border-[var(--app-border)] flex items-center justify-between">
                          <span className="text-[11px] text-[var(--app-text-muted)]">Estado</span>
                          <button
                            type="button"
                            onClick={() => handleCyclePlanStatus(phase.id)}
                            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] hover:bg-[var(--app-hover)] text-xs font-medium text-[var(--app-text-primary)] cursor-pointer transition-colors"
                          >
                            {status === 'done' ? (
                              <CheckCircle size={13} className="text-emerald-700 dark:text-emerald-400" weight="fill" />
                            ) : status === 'in_progress' ? (
                              <Clock size={13} className="text-amber-700 dark:text-amber-400" weight="fill" />
                            ) : (
                              <Circle size={13} className="text-[var(--app-text-muted)]" />
                            )}
                            <span>
                              {status === 'done'
                                ? 'Hecho'
                                : status === 'in_progress'
                                ? 'En curso'
                                : 'Pendiente'}
                            </span>
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>

              {/* Operational Risks Disclosure */}
              <details className={`${PANEL_CLASS} group`}>
                <summary className="px-4 py-3 text-[13px] font-medium text-[var(--app-text-primary)] hover:text-[var(--app-accent)] cursor-pointer select-none list-none flex items-center justify-between">
                  <span className="inline-flex items-center gap-2">
                    <Warning size={14} className="text-amber-700 dark:text-amber-400" aria-hidden="true" />
                    <span>Riesgos operativos transversales ({study.operationalRisks.length})</span>
                  </span>
                  <CaretDown
                    size={14}
                    className="transition-transform group-open:rotate-180 text-[var(--app-text-secondary)]"
                  />
                </summary>
                <div className="grid grid-cols-1 md:grid-cols-2 border-t border-[var(--app-border)] divide-y md:divide-y-0 md:divide-x divide-[var(--app-border)]">
                  {study.operationalRisks.map((r, idx) => (
                    <div
                      key={r.id}
                      className={`p-4 space-y-1 ${idx >= 2 ? 'md:border-t md:border-[var(--app-border)]' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-[13px] font-semibold text-[var(--app-text-primary)]">
                          {r.title}
                        </h3>
                        <StatusTag tone={r.severity === 'high' ? 'danger' : 'warning'}>
                          {r.severity === 'high' ? 'Alto' : 'Medio'}
                        </StatusTag>
                      </div>
                      <p className="text-xs leading-relaxed text-[var(--app-text-secondary)]">
                        {r.description}
                      </p>
                    </div>
                  ))}
                </div>
              </details>

              {/* Updates / Notes */}
              {study.customNotes.length > 0 && (
                <section className="space-y-2.5">
                  <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                    Notas y actualizaciones
                  </h2>
                  <div className={`${PANEL_CLASS} divide-y divide-[var(--app-border)]`}>
                    {study.customNotes.map((n) => (
                      <div key={n.id} className="p-4 space-y-1">
                        <div className="text-[13px] font-semibold text-[var(--app-text-primary)]">
                          {n.title}
                        </div>
                        <p className="text-xs leading-relaxed text-[var(--app-text-secondary)] whitespace-pre-wrap">
                          {n.content}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* VIEW 8: ONEI · TAMI TUR                                        */}
          {/* ============================================================== */}
          {nav === 'onei' && (
            <OneiTourismSection
              data={oneiData}
              syncing={oneiSyncing}
              onSync={handleSyncOnei}
            />
          )}
        </div>
      </main>

      {/* Accessible Add Listing Modal */}
      {isAddListingOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`${formId}-title`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsAddListingOpen(false)
          }}
        >
          <div className="w-full max-w-md rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)] shadow-[var(--app-shadow-popover)] overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--app-border)] flex items-center justify-between">
              <h2 id={`${formId}-title`} className="text-sm font-semibold text-[var(--app-text-primary)]">
                Añadir alojamiento de referencia
              </h2>
              <button
                type="button"
                onClick={() => setIsAddListingOpen(false)}
                aria-label="Cerrar modal"
                className="h-7 w-7 rounded-md text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] inline-flex items-center justify-center cursor-pointer transition-colors"
              >
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleAddListingSubmit} className="p-4 space-y-3.5 text-xs">
              <div className="space-y-1">
                <label
                  htmlFor={`${formId}-name`}
                  className="block font-medium text-[var(--app-text-secondary)]"
                >
                  Nombre del alojamiento
                </label>
                <input
                  id={`${formId}-name`}
                  type="text"
                  required
                  autoFocus
                  value={newListing.name}
                  onChange={(e) => setNewListing((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Ej. Villa Miramar con piscina y energía 24h"
                  className="w-full h-8 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] text-[var(--app-text-primary)] outline-none focus:border-[var(--app-accent)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor={`${formId}-market`}
                    className="block font-medium text-[var(--app-text-secondary)]"
                  >
                    Mercado
                  </label>
                  <select
                    id={`${formId}-market`}
                    value={newListing.marketId}
                    onChange={(e) => setNewListing((p) => ({ ...p, marketId: e.target.value }))}
                    className="w-full h-8 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] text-[var(--app-text-primary)] outline-none focus:border-[var(--app-accent)]"
                  >
                    {marketsByRank.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor={`${formId}-adr`}
                    className="block font-medium text-[var(--app-text-secondary)]"
                  >
                    Tarifa (USD / noche)
                  </label>
                  <input
                    id={`${formId}-adr`}
                    type="number"
                    min={1}
                    required
                    value={newListing.adr}
                    onChange={(e) => setNewListing((p) => ({ ...p, adr: Number(e.target.value) }))}
                    className="w-full h-8 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] text-[var(--app-text-primary)] tabular-nums outline-none focus:border-[var(--app-accent)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor={`${formId}-beds`}
                    className="block font-medium text-[var(--app-text-secondary)]"
                  >
                    Habitaciones
                  </label>
                  <input
                    id={`${formId}-beds`}
                    type="number"
                    min={1}
                    value={newListing.beds}
                    onChange={(e) => setNewListing((p) => ({ ...p, beds: Number(e.target.value) }))}
                    className="w-full h-8 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] text-[var(--app-text-primary)] tabular-nums outline-none focus:border-[var(--app-accent)]"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor={`${formId}-guests`}
                    className="block font-medium text-[var(--app-text-secondary)]"
                  >
                    Huéspedes
                  </label>
                  <input
                    id={`${formId}-guests`}
                    type="number"
                    min={1}
                    value={newListing.guests}
                    onChange={(e) =>
                      setNewListing((p) => ({ ...p, guests: Number(e.target.value) }))
                    }
                    className="w-full h-8 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] text-[var(--app-text-primary)] tabular-nums outline-none focus:border-[var(--app-accent)]"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor={`${formId}-rating`}
                    className="block font-medium text-[var(--app-text-secondary)]"
                  >
                    Calificación
                  </label>
                  <input
                    id={`${formId}-rating`}
                    type="number"
                    min={0}
                    max={5}
                    step={0.1}
                    value={newListing.rating}
                    onChange={(e) =>
                      setNewListing((p) => ({ ...p, rating: Number(e.target.value) }))
                    }
                    className="w-full h-8 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] text-[var(--app-text-primary)] tabular-nums outline-none focus:border-[var(--app-accent)]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor={`${formId}-feat`}
                  className="block font-medium text-[var(--app-text-secondary)]"
                >
                  Rasgo destacado
                </label>
                <input
                  id={`${formId}-feat`}
                  type="text"
                  value={newListing.feat}
                  onChange={(e) => setNewListing((p) => ({ ...p, feat: e.target.value }))}
                  placeholder="Ej. Luz 24h · Piscina"
                  className="w-full h-8 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] text-[var(--app-text-primary)] outline-none focus:border-[var(--app-accent)]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--app-border)]">
                <button
                  type="button"
                  onClick={() => setIsAddListingOpen(false)}
                  className="h-8 px-3 rounded-md border border-[var(--app-border-strong)] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] cursor-pointer transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="h-8 px-3.5 rounded-md bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white font-medium cursor-pointer transition-colors"
                >
                  Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default AirbnbMarketPage
