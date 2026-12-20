import React, { useState, useEffect, useMemo } from 'react'
import {
  MagnifyingGlass,
  CaretUp,
  CaretDown,
  CaretUpDown,
  Plus,
  X,
  CheckCircle,
  Clock,
  Circle,
  Warning,
  Lightning,
  ChartBar,
  MapPin,
  Buildings,
  CalendarBlank,
  Calculator,
  Target,
  Robot,
  SlidersHorizontal,
  Sparkle,
  Trash
} from '@phosphor-icons/react'
import { CubaMarketMap, type MapMetricKey, type MapMetricConfig } from './CubaMarketMap'
import {
  loadAirbnbMarketStudy,
  saveAirbnbMarketStudy,
  syncPullAirbnbMarketStudy,
  syncPushAirbnbMarketStudy,
  subscribeAirbnbMarketStudy,
  type AirbnbMarket,
  type AirbnbMarketStudy,
  type AirbnbTopListing,
  type ActionPlanPhase
} from '../../lib/airbnbMarket'
import { type TeamMember } from '../../lib/teamAuth'
import { toast } from '../../lib/toast'

export interface AirbnbMarketPageProps {
  currentMember?: TeamMember
  wallpaperHandledByShell?: boolean
}

type MarketTabId =
  | 'overview'
  | 'markets'
  | 'submarkets'
  | 'seasonality'
  | 'listings'
  | 'strategy'

const TABS: { id: MarketTabId; label: string; icon: React.ReactNode }[] = [
  { id: 'overview', label: 'Resumen y Mapa', icon: <MapPin size={15} /> },
  { id: 'markets', label: 'Mercados y Comparativas', icon: <ChartBar size={15} /> },
  { id: 'submarkets', label: 'Submercados y Extras', icon: <Buildings size={15} /> },
  { id: 'seasonality', label: 'Estacionalidad', icon: <CalendarBlank size={15} /> },
  { id: 'listings', label: 'Líderes y Calculadora', icon: <Calculator size={15} /> },
  { id: 'strategy', label: 'Prospección y Plan', icon: <Target size={15} /> }
]

const TEXT_COLLATOR = new Intl.Collator('es', { numeric: true, sensitivity: 'base' })

const CARD_CLASS =
  'rounded-[10px] border border-[var(--app-border-strong)] dark:border-white/[0.1] bg-[var(--app-bg-secondary)] dark:bg-[#13151b] shadow-sm'

function priorityDotColor(tone: AirbnbMarket['priorityTone']): string {
  if (tone === 'success') return '#10b981'
  if (tone === 'accent') return 'var(--app-accent)'
  if (tone === 'warning') return '#f59e0b'
  return 'var(--app-text-muted)'
}

function listingDotColor(tone: AirbnbTopListing['tone']): string {
  if (tone === 'success') return '#10b981'
  if (tone === 'accent') return 'var(--app-accent)'
  return 'var(--app-text-muted)'
}

function SortIcon({ active, asc }: { active: boolean; asc: boolean }) {
  if (!active) return <CaretUpDown size={12} className="opacity-40 shrink-0" aria-hidden="true" />
  return asc ? (
    <CaretUp size={12} className="text-[var(--app-accent)] shrink-0" aria-hidden="true" />
  ) : (
    <CaretDown size={12} className="text-[var(--app-accent)] shrink-0" aria-hidden="true" />
  )
}

export function AirbnbMarketPage({
  currentMember,
  wallpaperHandledByShell = false
}: AirbnbMarketPageProps) {
  const [study, setStudy] = useState<AirbnbMarketStudy>(() => loadAirbnbMarketStudy())
  const [activeTab, setActiveTab] = useState<MarketTabId>('overview')
  const [sortStatusMsg, setSortStatusMsg] = useState('')

  // Overview Map state
  const [mapMetric, setMapMetric] = useState<MapMetricKey>('rev')
  const [selectedMarketId, setSelectedMarketId] = useState<string>('habana')

  // Markets table sort & head-to-head comparison
  const [marketSortField, setMarketSortField] = useState<keyof AirbnbMarket>('rank')
  const [marketSortAsc, setMarketSortAsc] = useState(true)
  const [compareLeftId, setCompareLeftId] = useState<string>('habana')
  const [compareRightId, setCompareRightId] = useState<string>('varadero')

  // Submarkets filter
  const [submarketFilter, setSubmarketFilter] = useState<string>('Todos')

  // Seasonality selected month
  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number>(11) // Dic

  // Listings table state
  const [listingSearch, setListingSearch] = useState('')
  const [listingMarketFilter, setListingMarketFilter] = useState('Todos')
  const [listingSortField, setListingSortField] = useState<keyof AirbnbTopListing>('adr')
  const [listingSortAsc, setListingSortAsc] = useState(false)

  // Net Profit Calculator state
  const [calcPreset, setCalcPreset] = useState<string>('habana')
  const [calcAdr, setCalcAdr] = useState<number>(95)
  const [calcOcc, setCalcOcc] = useState<number>(55)
  const [calcFee, setCalcFee] = useState<number>(15)
  const [calcOpex, setCalcOpex] = useState<number>(350)

  // Add Listing Modal
  const [isAddListingOpen, setIsAddListingOpen] = useState(false)
  const [newListing, setNewListing] = useState({
    name: '',
    marketId: 'habana',
    beds: 2,
    guests: 4,
    rating: 4.9,
    reviews: '',
    adr: 120,
    feat: 'Luz 24h · Piscina',
    tone: 'success' as AirbnbTopListing['tone']
  })

  // Initial pull & realtime subscription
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

  const persistStudy = async (next: AirbnbMarketStudy, toastMessage?: string) => {
    const stamped: AirbnbMarketStudy = {
      ...next,
      updatedAt: Date.now(),
      updatedBy: currentMember?.name || 'Equipo'
    }
    setStudy(stamped)
    saveAirbnbMarketStudy(stamped)
    const ok = await syncPushAirbnbMarketStudy(stamped)
    if (toastMessage) {
      toast.success(ok ? toastMessage : `${toastMessage} (guardado localmente)`)
    }
  }

  // Computed totals
  const totalActiveLeads = useMemo(
    () => study.markets.reduce((sum, m) => sum + (m.leadsActive || 0), 0),
    [study.markets]
  )

  const topRevenueMarket = useMemo(
    () => [...study.markets].sort((a, b) => b.annualRevenue - a.annualRevenue)[0] || study.markets[0],
    [study.markets]
  )

  const topGrowthMarket = useMemo(
    () => study.markets.find((m) => m.revenueYoYPositive) || study.markets[2] || study.markets[0],
    [study.markets]
  )

  const selectedMarket = useMemo(
    () => study.markets.find((m) => m.id === selectedMarketId) || study.markets[0],
    [study.markets, selectedMarketId]
  )

  // Sorted markets table
  const sortedMarkets = useMemo(() => {
    const copy = [...study.markets]
    copy.sort((a, b) => {
      const va = a[marketSortField]
      const vb = b[marketSortField]
      const factor = marketSortAsc ? 1 : -1
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * factor
      return TEXT_COLLATOR.compare(String(va ?? ''), String(vb ?? '')) * factor
    })
    return copy
  }, [study.markets, marketSortField, marketSortAsc])

  const handleSortMarkets = (field: keyof AirbnbMarket, label: string) => {
    const nextAsc = marketSortField === field ? !marketSortAsc : field === 'rank' || field === 'name'
    setMarketSortField(field)
    setMarketSortAsc(nextAsc)
    setSortStatusMsg(`Mercados ordenados por ${label}, ${nextAsc ? 'ascendente' : 'descendente'}`)
  }

  // Filtered & sorted listings
  const listingMarkets = useMemo(() => {
    const names = Array.from(new Set(study.markets.map((m) => m.name)))
    return ['Todos', ...names]
  }, [study.markets])

  const filteredListings = useMemo(() => {
    const q = listingSearch.toLowerCase().trim()
    const rows = study.listings.filter((l) => {
      if (listingMarketFilter !== 'Todos' && l.market !== listingMarketFilter) return false
      if (q) {
        const hay = `${l.name} ${l.market} ${l.feat}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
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

  const handleSortListings = (field: keyof AirbnbTopListing, label: string) => {
    const nextAsc = listingSortField === field ? !listingSortAsc : field === 'name' || field === 'market'
    setListingSortField(field)
    setListingSortAsc(nextAsc)
    setSortStatusMsg(`Alojamientos ordenados por ${label}, ${nextAsc ? 'ascendente' : 'descendente'}`)
  }

  // Submarket filter options
  const submarketParentOptions = useMemo(() => {
    const parents = Array.from(new Set(study.submarkets.map((s) => s.marketName)))
    return ['Todos', ...parents]
  }, [study.submarkets])

  const filteredSubmarkets = useMemo(() => {
    if (submarketFilter === 'Todos') return study.submarkets
    return study.submarkets.filter((s) => s.marketName === submarketFilter)
  }, [study.submarkets, submarketFilter])

  // Calculator math
  const calcNights = Math.round(365 * (calcOcc / 100))
  const calcGross = Math.round(calcAdr * calcNights)
  const calcPlatformCost = Math.round(calcGross * (calcFee / 100))
  const calcAnnualOpex = calcOpex * 12
  const calcTotalCosts = calcPlatformCost + calcAnnualOpex
  const calcSevenFee = Math.round(calcGross * 0.25)
  const calcOwnerNet = calcGross - calcTotalCosts - calcSevenFee

  const applyCalcPreset = (marketId: string) => {
    setCalcPreset(marketId)
    const m = study.markets.find((x) => x.id === marketId)
    if (m) {
      if (m.presetAdr) setCalcAdr(m.presetAdr)
      if (m.presetOcc) setCalcOcc(m.presetOcc)
      if (m.presetOpex) setCalcOpex(m.presetOpex)
      setCalcFee(15)
    }
  }

  const handleAddListingSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newListing.name.trim()) return
    const targetMarket = study.markets.find((m) => m.id === newListing.marketId)
    const created: AirbnbTopListing = {
      id: `lst-${Date.now()}`,
      name: newListing.name.trim(),
      marketId: newListing.marketId,
      market: targetMarket?.name || 'La Habana',
      beds: Number(newListing.beds) || 1,
      guests: Number(newListing.guests) || 2,
      rating: Number(newListing.rating) || 0,
      reviews: newListing.reviews.trim() ? Number(newListing.reviews) : null,
      adr: Number(newListing.adr) || 50,
      feat: newListing.feat.trim() || 'Destacado',
      tone: newListing.tone
    }
    await persistStudy(
      { ...study, listings: [created, ...study.listings] },
      'Alojamiento añadido al estudio'
    )
    setNewListing({
      name: '',
      marketId: 'habana',
      beds: 2,
      guests: 4,
      rating: 4.9,
      reviews: '',
      adr: 120,
      feat: 'Luz 24h · Piscina',
      tone: 'success'
    })
    setIsAddListingOpen(false)
  }

  const handleDeleteListing = async (id: string) => {
    await persistStudy(
      { ...study, listings: study.listings.filter((l) => l.id !== id) },
      'Alojamiento eliminado'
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

  // Map color helpers
  const mapMetricConfig: Record<MapMetricKey, MapMetricConfig> = {
    rev: {
      label: 'Ingreso anual',
      caption: 'Color por ingreso anual promedio (AirDNA · dic 2026)',
      palette: ['#322359', '#4c2f8f', '#6d39d1', '#8b5cf6'],
      max: Math.max(...study.markets.map((m) => m.annualRevenue), 10115),
      getVal: (m) => m.annualRevenue,
      format: (m) => `$${m.annualRevenue.toLocaleString()}`
    },
    active: {
      label: 'Activos hoy',
      caption: 'Color por volumen de alojamientos activos hoy (AirDNA)',
      palette: ['#13382c', '#145c45', '#108a64', '#10b981'],
      max: Math.max(...study.markets.map((m) => m.activeListings), 2151),
      getVal: (m) => m.activeListings,
      format: (m) => `${m.activeListings.toLocaleString()} act.`
    },
    drop: {
      label: 'Caída oferta',
      caption: 'Color por caída de competencia en 1 año (mayor intensidad = mayor purga)',
      palette: ['#4a2d14', '#854612', '#c2650e', '#f59e0b'],
      max: Math.max(...study.markets.map((m) => m.supplyDropPct), 67.2),
      getVal: (m) => m.supplyDropPct,
      format: (m) => `-${m.supplyDropPct}%`
    },
    leads: {
      label: 'Leads A7RBNB',
      caption: 'Color por cantidad de prospectos activos en tablas A7RBNB',
      palette: ['#23283b', '#3f3278', '#653dc2', '#8b5cf6'],
      max: Math.max(...study.markets.map((m) => m.leadsActive), 30),
      getVal: (m) => m.leadsActive,
      format: (m) => `${m.leadsActive} leads`
    }
  }

  const activeMapMeta = mapMetricConfig[mapMetric]

  const marketById = (id: string) => study.markets.find((m) => m.id === id)
  const compareLeft = marketById(compareLeftId) || study.markets[1] || study.markets[0]
  const compareRight = marketById(compareRightId) || study.markets[0]
  const selectedMonth = study.monthlySeasonality[selectedMonthIdx] || study.monthlySeasonality[0]

  return (
    <div
      className={`h-full w-full overflow-y-auto ${
        wallpaperHandledByShell
          ? 'bg-[var(--app-bg-primary)]/95 dark:bg-[#0b0c10]/96 backdrop-blur-md'
          : 'bg-[var(--app-bg-primary)] dark:bg-[#0b0c10]'
      } text-[var(--app-text-primary)]`}
    >
      {/* Visually hidden live region for table sort announcements */}
      <div
        role="status"
        aria-live="polite"
        className="sr-only"
      >
        {sortStatusMsg}
      </div>

      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-5">
        {/* Top KPI Strip */}
        <section
          aria-label="Indicadores clave del estudio"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-px rounded-[10px] overflow-hidden border border-[var(--app-border-strong)] dark:border-white/[0.1] bg-[var(--app-border)] dark:bg-white/[0.08]"
        >
          <div className="bg-[var(--app-bg-secondary)] dark:bg-[#13151b] px-4 py-3">
            <div className="text-[11px] font-medium text-[var(--app-text-muted)]">#1 Ingreso anual</div>
            <div className="text-xl font-semibold tabular-nums tracking-tight mt-0.5">
              ${topRevenueMarket?.annualRevenue.toLocaleString()}
            </div>
            <div className="text-[11px] text-[var(--app-text-secondary)] tabular-nums mt-0.5">
              {topRevenueMarket?.name} ·{' '}
              <span className={topRevenueMarket?.revenueYoYPositive ? 'text-emerald-500' : 'text-rose-500'}>
                {topRevenueMarket?.revenueYoY}
              </span>
            </div>
          </div>

          <div className="bg-[var(--app-bg-secondary)] dark:bg-[#13151b] px-4 py-3">
            <div className="text-[11px] font-medium text-[var(--app-text-muted)]">#1 Volumen (La Habana)</div>
            <div className="text-xl font-semibold tabular-nums tracking-tight mt-0.5">
              {(marketById('habana')?.activeListings || 2151).toLocaleString()}
            </div>
            <div className="text-[11px] text-[var(--app-text-secondary)] tabular-nums mt-0.5">
              ${(marketById('habana')?.annualRevenue || 8228).toLocaleString()}/año · Top 25%: $90+
            </div>
          </div>

          <div className="bg-[var(--app-bg-secondary)] dark:bg-[#13151b] px-4 py-3">
            <div className="text-[11px] font-medium text-[var(--app-text-muted)]">Prima luz 24h / piscina</div>
            <div className="text-xl font-semibold tabular-nums tracking-tight text-emerald-500 mt-0.5">
              +22% / +53%
            </div>
            <div className="text-[11px] text-[var(--app-text-secondary)] tabular-nums mt-0.5">
              $81 (1 extra) · $101 (ambos) vs $66
            </div>
          </div>

          <div className="bg-[var(--app-bg-secondary)] dark:bg-[#13151b] px-4 py-3">
            <div className="text-[11px] font-medium text-[var(--app-text-muted)]">Mayor crecimiento</div>
            <div className="text-xl font-semibold tabular-nums tracking-tight text-emerald-500 mt-0.5">
              {topGrowthMarket?.revenueYoY || '+5.4%'}
            </div>
            <div className="text-[11px] text-[var(--app-text-secondary)] tabular-nums mt-0.5">
              {topGrowthMarket?.name} · {topGrowthMarket?.activeListings} activos
            </div>
          </div>

          <div className="bg-[var(--app-bg-secondary)] dark:bg-[#13151b] px-4 py-3 col-span-2 sm:col-span-1">
            <div className="text-[11px] font-medium text-[var(--app-text-muted)]">Prospectos A7RBNB</div>
            <div className="text-xl font-semibold tabular-nums tracking-tight mt-0.5">
              {totalActiveLeads}
            </div>
            <div className="text-[11px] text-[var(--app-text-secondary)] tabular-nums mt-0.5">
              {study.listings.length} líderes auditados en AirDNA
            </div>
          </div>
        </section>

        {/* Single-Row Scrollable Tablist */}
        <div className="border-b border-[var(--app-border)] overflow-x-auto">
          <div
            role="tablist"
            aria-label="Secciones del estudio de mercado Airbnb"
            className="flex items-center gap-1 min-w-max"
          >
            {TABS.map((tab) => {
              const selected = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  id={`tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative h-9 px-3.5 text-xs sm:text-[13px] font-medium inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
                    selected
                      ? 'text-[var(--app-text-primary)]'
                      : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                  }`}
                >
                  <span className={selected ? 'text-[var(--app-accent)]' : ''}>{tab.icon}</span>
                  <span>{tab.label}</span>
                  {selected && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--app-accent)]"
                    />
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* ================================================================ */}
        {/* TAB 1: RESUMEN Y MAPA                                            */}
        {/* ================================================================ */}
        {activeTab === 'overview' && (
          <div role="tabpanel" aria-labelledby="tab-overview" className="space-y-5">
            {/* Interactive Map + Detail Panel */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className={`${CARD_CLASS} p-4 lg:col-span-7 flex flex-col justify-between`}>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                      Mapa interactivo · Corredor Occidente–Centro
                    </h2>
                    <p className="text-xs text-[var(--app-text-muted)]">{activeMapMeta.caption}</p>
                  </div>

                  <div className="inline-flex flex-wrap bg-[var(--app-bg-tertiary)] border border-[var(--app-border)] rounded-md p-0.5 gap-0.5">
                    {(Object.keys(mapMetricConfig) as MapMetricKey[]).map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setMapMetric(key)}
                        className={`h-6 px-2.5 rounded text-[11px] font-medium transition cursor-pointer ${
                          mapMetric === key
                            ? 'bg-[var(--app-bg-overlay)] text-[var(--app-text-primary)] border border-[var(--app-border-strong)]'
                            : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] border border-transparent'
                        }`}
                      >
                        {mapMetricConfig[key].label}
                      </button>
                    ))}
                  </div>
                </div>

                <CubaMarketMap
                  markets={study.markets}
                  selectedMarketId={selectedMarketId}
                  onSelectMarket={setSelectedMarketId}
                  mapMetric={mapMetric}
                  metricConfig={activeMapMeta}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 mt-1 text-[11px] text-[var(--app-text-muted)]">
                  <span>Corredor turístico: Viñales → La Habana → Varadero → Cienfuegos → Trinidad</span>
                  <div className="inline-flex items-center gap-1.5">
                    <span>Menor</span>
                    {activeMapMeta.palette.map((c) => (
                      <span key={c} className="w-3.5 h-1.5 rounded-sm inline-block" style={{ background: c }} />
                    ))}
                    <span>Mayor</span>
                  </div>
                </div>
              </div>

              {/* Selected Market Detail Card */}
              {selectedMarket && (
                <div className={`${CARD_CLASS} p-4 lg:col-span-5 flex flex-col justify-between gap-4`}>
                  <div>
                    <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--app-border)]">
                      <div>
                        <h3 className="text-base font-semibold text-[var(--app-text-primary)]">
                          {selectedMarket.name}
                        </h3>
                        <p className="text-xs text-[var(--app-text-muted)]">
                          {selectedMarket.region} · {selectedMarket.subname}
                        </p>
                        <div className="inline-flex items-center gap-1.5 text-xs text-[var(--app-text-secondary)] mt-1.5">
                          <span
                            className="w-2 h-2 rounded-full inline-block"
                            style={{ background: priorityDotColor(selectedMarket.priorityTone) }}
                          />
                          <span>
                            {selectedMarket.priority} · Nota AirDNA <strong>{selectedMarket.score}/100</strong>
                          </span>
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-md text-xs font-semibold tabular-nums bg-[var(--app-accent-soft)] text-[var(--app-accent)] border border-[var(--app-accent)]/30">
                        Top #{selectedMarket.rank}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-px rounded-lg overflow-hidden border border-[var(--app-border-strong)] dark:border-white/[0.09] bg-[var(--app-border)] dark:bg-white/[0.08] mt-3">
                      <div className="bg-[var(--app-bg-primary)] dark:bg-[#0c0d12] p-2.5">
                        <div className="text-[11px] text-[var(--app-text-muted)]">Ingreso anual prom.</div>
                        <div className="text-base font-semibold tabular-nums mt-0.5">
                          ${selectedMarket.annualRevenue.toLocaleString()}
                        </div>
                        <div
                          className={`text-[11px] tabular-nums ${
                            selectedMarket.revenueYoYPositive ? 'text-emerald-500' : 'text-rose-500'
                          }`}
                        >
                          {selectedMarket.revenueYoY} en 1 año
                        </div>
                      </div>
                      <div className="bg-[var(--app-bg-primary)] p-2.5">
                        <div className="text-[11px] text-[var(--app-text-muted)]">Alojamientos activos</div>
                        <div className="text-base font-semibold tabular-nums mt-0.5">
                          {selectedMarket.activeListings.toLocaleString()}
                        </div>
                        <div className="text-[11px] text-[var(--app-text-muted)] tabular-nums">
                          Salieron -{selectedMarket.supplyDropPct}%
                        </div>
                      </div>
                      <div className="bg-[var(--app-bg-primary)] p-2.5">
                        <div className="text-[11px] text-[var(--app-text-muted)]">Precio / Top 25%</div>
                        <div className="text-sm font-semibold tabular-nums mt-0.5">{selectedMarket.adrLabel}</div>
                        <div className="text-[11px] text-[var(--app-text-muted)] truncate" title={selectedMarket.top25Range}>
                          {selectedMarket.top25Range}
                        </div>
                      </div>
                      <div className="bg-[var(--app-bg-primary)] p-2.5">
                        <div className="text-[11px] text-[var(--app-text-muted)]">Ocupación / Leads</div>
                        <div className="text-sm font-semibold tabular-nums mt-0.5">
                          {selectedMarket.leadsActive} leads activos
                        </div>
                        <div className="text-[11px] text-[var(--app-text-muted)] truncate" title={selectedMarket.occupancyLabel}>
                          {selectedMarket.occupancyLabel}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs text-[var(--app-text-secondary)] leading-relaxed">
                    <p>
                      <strong className="text-[var(--app-text-primary)]">Huésped típico:</strong>{' '}
                      {selectedMarket.guestProfile}
                    </p>
                    <p>
                      <strong className="text-[var(--app-text-primary)]">Oferta ideal:</strong>{' '}
                      {selectedMarket.idealOffer}
                    </p>
                    <p>
                      <strong className="text-[var(--app-text-primary)]">Riesgo principal:</strong>{' '}
                      {selectedMarket.operationalRisk}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Quick Select Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
              {study.markets.map((m) => {
                const active = m.id === selectedMarketId
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMarketId(m.id)}
                    className={`rounded-lg border p-3 text-left transition cursor-pointer ${
                      active
                        ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] dark:bg-[#1e1635]'
                        : 'border-[var(--app-border-strong)] dark:border-white/[0.09] bg-[var(--app-bg-secondary)] dark:bg-[#13151b] hover:bg-[var(--app-hover)]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-[var(--app-text-muted)]">
                      <span>#{m.rank} · {m.region.split('·')[0].trim()}</span>
                      <span className="tabular-nums">Nota {m.score}</span>
                    </div>
                    <div className="text-sm font-semibold text-[var(--app-text-primary)] mt-1">{m.name}</div>
                    <div className="text-xs font-semibold tabular-nums text-[var(--app-accent)] mt-0.5">
                      {activeMapMeta.format(m)}
                    </div>
                  </button>
                )
              })}
            </div>

            {/* Executive Summary + Methodology */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className={`${CARD_CLASS} p-5 lg:col-span-7 space-y-3`}>
                <div className="flex items-center gap-2">
                  <Sparkle size={16} className="text-[var(--app-accent)]" />
                  <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                    Lo más importante que debe saber el equipo
                  </h2>
                </div>
                <div className="space-y-3 text-[13px] leading-relaxed text-[var(--app-text-secondary)]">
                  {study.executiveSummary.map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>
              </div>

              <div className={`${CARD_CLASS} p-5 lg:col-span-5 space-y-3`}>
                <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                  Metodología y alcance de los datos
                </h2>
                <div className="space-y-3">
                  {study.methodology.map((item) => (
                    <div key={item.id} className="text-xs leading-relaxed text-[var(--app-text-secondary)]">
                      <span className="font-semibold text-[var(--app-text-primary)]">{item.title}: </span>
                      {item.text}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 2: MERCADOS Y COMPARATIVAS                                   */}
        {/* ================================================================ */}
        {activeTab === 'markets' && (
          <div role="tabpanel" aria-labelledby="tab-markets" className="space-y-5">
            {/* Master Top 5 Table */}
            <div className={`${CARD_CLASS} overflow-hidden`}>
              <div className="px-4 py-3 border-b border-[var(--app-border)] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                    Comparativa del Top 5 de mercados en Cuba
                  </h2>
                  <p className="text-xs text-[var(--app-text-muted)]">
                    Promedio general vs. segmento superior (haz clic en cualquier columna para ordenar)
                  </p>
                </div>
                <span className="text-xs text-[var(--app-text-muted)] tabular-nums">
                  {study.markets.length} mercados principales
                </span>
              </div>

              <div
                tabIndex={0}
                role="region"
                aria-label="Tabla comparativa del Top 5 de mercados en Cuba"
                className="overflow-x-auto"
              >
                <table className="w-full border-collapse text-xs sm:text-[13px] min-w-[920px]">
                  <caption className="sr-only">Comparativa de ingresos, oferta y precios del Top 5 de Cuba</caption>
                  <thead className="bg-[var(--app-bg-tertiary)] text-[11px] uppercase tracking-wider text-[var(--app-text-muted)]">
                    <tr>
                      {(
                        [
                          ['rank', '#', 'left'],
                          ['name', 'Ciudad / Zona', 'left'],
                          ['score', 'Nota', 'right'],
                          ['annualRevenue', 'Ingreso anual', 'right'],
                          ['activeListings', 'Activos hoy', 'right'],
                          ['supplyDropPct', 'Salieron 1a', 'right'],
                          ['adrNumeric', 'Precio/noche*', 'right']
                        ] as [keyof AirbnbMarket, string, 'left' | 'right'][]
                      ).map(([field, label, align]) => (
                        <th
                          key={field}
                          scope="col"
                          aria-sort={
                            marketSortField === field
                              ? marketSortAsc
                                ? 'ascending'
                                : 'descending'
                              : undefined
                          }
                          className={`border-b border-[var(--app-border)] font-medium whitespace-nowrap ${
                            align === 'right' ? 'text-right' : 'text-left'
                          }`}
                        >
                          <button
                            type="button"
                            aria-description="Ordenable"
                            onClick={() => handleSortMarkets(field, label)}
                            className={`w-full px-3 py-2.5 inline-flex items-center gap-1 hover:text-[var(--app-text-primary)] transition cursor-pointer ${
                              align === 'right' ? 'justify-end' : 'justify-start'
                            }`}
                          >
                            <span>{label}</span>
                            <SortIcon active={marketSortField === field} asc={marketSortAsc} />
                          </button>
                        </th>
                      ))}
                      <th scope="col" className="px-3 py-2.5 text-left border-b border-[var(--app-border)] font-medium whitespace-nowrap">
                        Top 25% mejor pagado*
                      </th>
                      <th scope="col" className="px-3 py-2.5 text-left border-b border-[var(--app-border)] font-medium whitespace-nowrap">
                        Ocupación anual*
                      </th>
                      <th scope="col" className="px-3 py-2.5 text-left border-b border-[var(--app-border)] font-medium whitespace-nowrap">
                        Prioridad
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedMarkets.map((m) => (
                      <tr
                        key={m.id}
                        className="border-b border-[var(--app-border)] last:border-b-0 hover:bg-[var(--app-hover)] transition-colors"
                      >
                        <td className="px-3 py-3 tabular-nums font-semibold text-[var(--app-text-muted)]">
                          {m.rank}
                        </td>
                        <th scope="row" className="px-3 py-3 text-left font-medium">
                          <div className="font-semibold text-[var(--app-text-primary)]">{m.name}</div>
                          <div className="text-[11px] text-[var(--app-text-muted)]">{m.region}</div>
                        </th>
                        <td className="px-3 py-3 text-right tabular-nums font-semibold">{m.score}</td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          <div className="font-semibold text-[var(--app-text-primary)]">
                            ${m.annualRevenue.toLocaleString()}
                          </div>
                          <div className={`text-[11px] ${m.revenueYoYPositive ? 'text-emerald-500' : 'text-rose-500'}`}>
                            {m.revenueYoY}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          <div className="font-medium">{m.activeListings.toLocaleString()}</div>
                          <div className="text-[11px] text-[var(--app-text-muted)]">{m.activeNote}</div>
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-amber-500 font-medium">
                          -{m.supplyDropPct}%
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums font-medium">{m.adrLabel}</td>
                        <td className="px-3 py-3 text-xs text-[var(--app-text-secondary)]">{m.top25Range}</td>
                        <td className="px-3 py-3 text-xs text-[var(--app-text-secondary)]">{m.occupancyLabel}</td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--app-text-secondary)]">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ background: priorityDotColor(m.priorityTone) }}
                            />
                            {m.priority}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="px-4 py-2.5 bg-[var(--app-bg-tertiary)]/50 border-t border-[var(--app-border)] text-[11px] text-[var(--app-text-muted)]">
                *{study.excludedMarketsNote}
              </div>
            </div>

            {/* Visual Bar Comparisons: Revenue + Supply Drop */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className={`${CARD_CLASS} p-4 space-y-3`}>
                <div>
                  <h3 className="text-sm font-semibold">Ingreso anual promedio (USD · 12 meses)</h3>
                  <p className="text-xs text-[var(--app-text-muted)]">
                    Varadero y La Habana duplican a Cienfuegos/Trinidad y triplican a Viñales
                  </p>
                </div>
                <div className="space-y-2.5">
                  {[...study.markets]
                    .sort((a, b) => b.annualRevenue - a.annualRevenue)
                    .map((m) => {
                      const pct = Math.round((m.annualRevenue / (topRevenueMarket?.annualRevenue || 1)) * 100)
                      const highlight = m.rank <= 2
                      return (
                        <div key={m.id} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-[var(--app-text-primary)]">{m.name}</span>
                            <span className="tabular-nums font-semibold">
                              ${m.annualRevenue.toLocaleString()}{' '}
                              <span className={m.revenueYoYPositive ? 'text-emerald-500' : 'text-rose-500'}>
                                ({m.revenueYoY})
                              </span>
                            </span>
                          </div>
                          <div className="h-2 rounded bg-[var(--app-bg-tertiary)] overflow-hidden">
                            <div
                              className="h-full rounded transition-all"
                              style={{
                                width: `${pct}%`,
                                background: highlight ? 'var(--app-accent)' : 'var(--app-border-strong)'
                              }}
                            />
                          </div>
                        </div>
                      )
                    })}
                </div>
              </div>

              <div className={`${CARD_CLASS} p-4 space-y-3`}>
                <div>
                  <h3 className="text-sm font-semibold">Purga de competencia en 1 año (% anuncios salientes)</h3>
                  <p className="text-xs text-[var(--app-text-muted)]">
                    Menor barra = mercado más estable · Quienes tienen luz 24h absorben la demanda
                  </p>
                </div>
                <div className="space-y-2.5">
                  {[...study.markets]
                    .sort((a, b) => b.supplyDropPct - a.supplyDropPct)
                    .map((m) => {
                      const pct = Math.round((m.supplyDropPct / 75) * 100)
                      return (
                        <div key={m.id} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-[var(--app-text-primary)]">
                              {m.name} <span className="text-[var(--app-text-muted)]">({m.activeListings} act.)</span>
                            </span>
                            <span className="tabular-nums font-semibold text-amber-500">-{m.supplyDropPct}%</span>
                          </div>
                          <div className="h-2 rounded bg-[var(--app-bg-tertiary)] overflow-hidden">
                            <div
                              className="h-full rounded transition-all"
                              style={{
                                width: `${Math.min(100, pct)}%`,
                                background: m.supplyDropPct > 50 ? '#f59e0b' : 'var(--app-accent)'
                              }}
                            />
                          </div>
                        </div>
                      )
                    })}
                </div>
              </div>
            </div>

            {/* Interactive Head-to-Head Market Comparator */}
            <div className={`${CARD_CLASS} p-4 space-y-3`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">Comparador directo entre dos mercados</h3>
                  <p className="text-xs text-[var(--app-text-muted)]">
                    Selecciona cualquier par de plazas para contrastar métricas, huésped y oferta
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Primer mercado a comparar"
                    value={compareLeftId}
                    onChange={(e) => setCompareLeftId(e.target.value)}
                    className="h-8 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] text-xs text-[var(--app-text-primary)]"
                  >
                    {study.markets.map((m) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                  <span className="text-xs text-[var(--app-text-muted)] font-semibold">vs</span>
                  <select
                    aria-label="Segundo mercado a comparar"
                    value={compareRightId}
                    onChange={(e) => setCompareRightId(e.target.value)}
                    className="h-8 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] text-xs text-[var(--app-text-primary)]"
                  >
                    {study.markets.map((m) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {compareLeft && compareRight && (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-xs sm:text-[13px]">
                    <thead>
                      <tr className="bg-[var(--app-bg-tertiary)] text-[11px] uppercase tracking-wider text-[var(--app-text-muted)]">
                        <th scope="col" className="px-3 py-2 text-left border-b border-[var(--app-border)]">Dimensión</th>
                        <th scope="col" className="px-3 py-2 text-left border-b border-[var(--app-border)] text-[var(--app-text-primary)]">
                          {compareLeft.name} (#{compareLeft.rank})
                        </th>
                        <th scope="col" className="px-3 py-2 text-left border-b border-[var(--app-border)] text-[var(--app-text-primary)]">
                          {compareRight.name} (#{compareRight.rank})
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        ['Ingreso anual / YoY', `$${compareLeft.annualRevenue.toLocaleString()} (${compareLeft.revenueYoY})`, `$${compareRight.annualRevenue.toLocaleString()} (${compareRight.revenueYoY})`],
                        ['Activos / Purga 1a', `${compareLeft.activeListings.toLocaleString()} (-${compareLeft.supplyDropPct}%)`, `${compareRight.activeListings.toLocaleString()} (-${compareRight.supplyDropPct}%)`],
                        ['Precio promedio / Top 25%', `${compareLeft.adrLabel} · ${compareLeft.top25Range}`, `${compareRight.adrLabel} · ${compareRight.top25Range}`],
                        ['Ocupación / Estadía', `${compareLeft.occupancyLabel} · ${compareLeft.stayLength}`, `${compareRight.occupancyLabel} · ${compareRight.stayLength}`],
                        ['Anticipación / Leads', `${compareLeft.bookingWindow} · ${compareLeft.leadsActive} leads`, `${compareRight.bookingWindow} · ${compareRight.leadsActive} leads`],
                        ['Oferta ideal', compareLeft.idealOffer, compareRight.idealOffer],
                        ['Riesgo operativo', compareLeft.operationalRisk, compareRight.operationalRisk]
                      ].map(([dim, lVal, rVal]) => (
                        <tr key={dim} className="border-b border-[var(--app-border)] last:border-b-0">
                          <th scope="row" className="px-3 py-2.5 text-left font-medium text-[var(--app-text-muted)] whitespace-nowrap">
                            {dim}
                          </th>
                          <td className="px-3 py-2.5 text-[var(--app-text-primary)]">{lVal}</td>
                          <td className="px-3 py-2.5 text-[var(--app-text-primary)]">{rVal}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Deep Internal Comparison: La Habana vs Varadero */}
            <div className={`${CARD_CLASS} overflow-hidden`}>
              <div className="px-4 py-3 border-b border-[var(--app-border)]">
                <h3 className="text-sm font-semibold">Estructura interna: La Habana frente a Varadero</h3>
                <p className="text-xs text-[var(--app-text-muted)]">
                  Canales, tipología de inventario, cuartos, estadías mínimas y cancelación
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs sm:text-[13px]">
                  <thead className="bg-[var(--app-bg-tertiary)] text-[11px] uppercase tracking-wider text-[var(--app-text-muted)]">
                    <tr>
                      <th scope="col" className="px-3 py-2.5 text-left border-b border-[var(--app-border)]">Qué medimos</th>
                      <th scope="col" className="px-3 py-2.5 text-left border-b border-[var(--app-border)]">Qué pasa hoy en La Habana</th>
                      <th scope="col" className="px-3 py-2.5 text-left border-b border-[var(--app-border)]">Qué pasa en Varadero y cómo aprovecharlo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {study.marketComparisons.map((row) => (
                      <tr key={row.id} className="border-b border-[var(--app-border)] last:border-b-0">
                        <th scope="row" className="px-3 py-3 text-left font-semibold text-[var(--app-text-primary)] whitespace-nowrap">
                          {row.metric}
                        </th>
                        <td className="px-3 py-3 text-[var(--app-text-secondary)]">{row.leftValue}</td>
                        <td className="px-3 py-3 text-[var(--app-text-secondary)]">{row.rightValue}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 3: SUBMERCADOS Y COMODIDADES                                 */}
        {/* ================================================================ */}
        {activeTab === 'submarkets' && (
          <div role="tabpanel" aria-labelledby="tab-submarkets" className="space-y-5">
            <div className={`${CARD_CLASS} overflow-hidden`}>
              <div className="px-4 py-3 border-b border-[var(--app-border)] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold">Desglose por submercados y barrios</h2>
                  <p className="text-xs text-[var(--app-text-muted)]">
                    Segmento objetivo &gt; $50 USD/noche · El bot puede añadir nuevos submercados por ciudad
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {submarketParentOptions.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setSubmarketFilter(opt)}
                      className={`h-7 px-2.5 rounded-md text-xs font-medium border transition cursor-pointer ${
                        submarketFilter === opt
                          ? 'bg-[var(--app-accent-soft)] border-[var(--app-accent)] text-[var(--app-accent)]'
                          : 'bg-[var(--app-bg-primary)] border-[var(--app-border)] text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div tabIndex={0} role="region" aria-label="Tabla de submercados y barrios" className="overflow-x-auto">
                <table className="w-full border-collapse text-xs sm:text-[13px] min-w-[780px]">
                  <thead className="bg-[var(--app-bg-tertiary)] text-[11px] uppercase tracking-wider text-[var(--app-text-muted)]">
                    <tr>
                      <th scope="col" className="px-3 py-2.5 text-left border-b border-[var(--app-border)]">Barrio / Submercado</th>
                      <th scope="col" className="px-3 py-2.5 text-left border-b border-[var(--app-border)]">Propiedad típica</th>
                      <th scope="col" className="px-3 py-2.5 text-left border-b border-[var(--app-border)]">Perfil de huésped</th>
                      <th scope="col" className="px-3 py-2.5 text-right border-b border-[var(--app-border)]">Rango objetivo</th>
                      <th scope="col" className="px-3 py-2.5 text-left border-b border-[var(--app-border)]">Dinámica de reservas</th>
                      <th scope="col" className="px-3 py-2.5 text-right border-b border-[var(--app-border)]">Leads hoy</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredSubmarkets.map((s) => (
                      <tr key={s.id} className="border-b border-[var(--app-border)] last:border-b-0 hover:bg-[var(--app-hover)]">
                        <th scope="row" className="px-3 py-3 text-left">
                          <div className="font-semibold text-[var(--app-text-primary)]">{s.name}</div>
                          <div className="text-[11px] text-[var(--app-text-muted)]">{s.marketName}</div>
                        </th>
                        <td className="px-3 py-3 text-[var(--app-text-secondary)]">{s.propertyTypes}</td>
                        <td className="px-3 py-3 text-[var(--app-text-secondary)]">{s.guestProfile}</td>
                        <td className="px-3 py-3 text-right tabular-nums font-semibold whitespace-nowrap">
                          {s.targetAdrRange}
                        </td>
                        <td className="px-3 py-3 text-[var(--app-text-secondary)]">{s.bookingDynamics}</td>
                        <td className="px-3 py-3 text-right tabular-nums font-semibold text-[var(--app-accent)]">
                          {s.activeLeads}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="px-4 py-2.5 bg-[var(--app-bg-tertiary)]/50 border-t border-[var(--app-border)] text-xs text-[var(--app-text-muted)]">
                {study.submarketsFootnote}
              </div>
            </div>

            {/* Amenity Premiums */}
            <div className={`${CARD_CLASS} p-5 space-y-4`}>
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Lightning size={16} className="text-emerald-500" weight="duotone" />
                  <div>
                    <h3 className="text-sm font-semibold">Prima comprobada por comodidades</h3>
                    <p className="text-xs text-[var(--app-text-muted)]">
                      Cuánto dinero extra por noche generan electricidad 24h, piscina y ubicación diferenciada
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {study.amenityPremiums.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-[var(--app-border)] bg-[var(--app-bg-primary)] p-3.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2 text-xs">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider font-semibold text-[var(--app-text-muted)]">
                          {item.marketName}
                        </span>
                        <div className="font-medium text-[var(--app-text-primary)] mt-0.5">{item.label}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-semibold tabular-nums">${item.premiumAdr} / noche</div>
                        <div
                          className={`text-[11px] font-medium ${
                            item.tone === 'success'
                              ? 'text-emerald-500'
                              : item.tone === 'accent'
                              ? 'text-[var(--app-accent)]'
                              : 'text-[var(--app-text-muted)]'
                          }`}
                        >
                          {item.premiumPctLabel}
                        </div>
                      </div>
                    </div>
                    <div className="h-2 rounded bg-[var(--app-bg-tertiary)] overflow-hidden">
                      <div
                        className="h-full rounded"
                        style={{
                          width: `${item.barWidthPct}%`,
                          background:
                            item.tone === 'success'
                              ? '#10b981'
                              : item.tone === 'accent'
                              ? 'var(--app-accent)'
                              : 'var(--app-border-strong)'
                        }}
                      />
                    </div>
                    <p className="text-[11px] text-[var(--app-text-muted)]">{item.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 4: ESTACIONALIDAD                                            */}
        {/* ================================================================ */}
        {activeTab === 'seasonality' && (
          <div role="tabpanel" aria-labelledby="tab-seasonality" className="space-y-5">
            {/* Monthly Bar Chart */}
            <div className={`${CARD_CLASS} p-5 space-y-4`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold">Ritmo mensual de demanda en Cuba (índice 0–100)</h2>
                  <p className="text-xs text-[var(--app-text-muted)]">
                    Haz clic en cualquier mes para inspeccionar el comportamiento en La Habana, Varadero y Trinidad
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--app-text-muted)]">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[var(--app-accent)]" /> Alta (Nov–Mar)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" /> Media (Abr, Jul, Ago, Oct)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-sm bg-[var(--app-border-strong)]" /> Baja (May, Jun, Sep)
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-12 gap-1.5 sm:gap-2 items-end h-48 pt-4">
                {study.monthlySeasonality.map((pt, idx) => {
                  const isSelected = idx === selectedMonthIdx
                  const color =
                    pt.tier === 'alta'
                      ? 'var(--app-accent)'
                      : pt.tier === 'media'
                      ? '#f59e0b'
                      : 'var(--app-border-strong)'
                  return (
                    <button
                      key={pt.month}
                      type="button"
                      onClick={() => setSelectedMonthIdx(idx)}
                      className={`group flex flex-col items-center justify-end h-full rounded-md p-1 transition cursor-pointer ${
                        isSelected ? 'bg-[var(--app-active)] ring-1 ring-[var(--app-accent)]' : 'hover:bg-[var(--app-hover)]'
                      }`}
                      aria-label={`${pt.month}: índice ${pt.score}, temporada ${pt.tier}`}
                    >
                      <span className="text-[10px] tabular-nums text-[var(--app-text-muted)] mb-1">
                        {pt.score}
                      </span>
                      <div className="w-full max-w-[28px] flex-1 flex items-end">
                        <div
                          className="w-full rounded-t transition-all"
                          style={{ height: `${pt.score}%`, background: color }}
                        />
                      </div>
                      <span className="text-[11px] font-medium text-[var(--app-text-primary)] mt-1.5">
                        {pt.month}
                      </span>
                    </button>
                  )
                })}
              </div>

              {selectedMonth && (
                <div className="rounded-lg border border-[var(--app-border)] bg-[var(--app-bg-primary)] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-semibold text-[var(--app-text-primary)]">
                      {selectedMonth.month} · Temporada {selectedMonth.tier} (Índice {selectedMonth.score}/100):{' '}
                    </span>
                    <span className="text-[var(--app-text-secondary)]">{selectedMonth.info}</span>
                  </div>
                </div>
              )}
            </div>

            {/* Season Tiers Strategy */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {study.seasonTiers.map((tier) => (
                <div key={tier.id} className={`${CARD_CLASS} p-4 flex flex-col justify-between gap-3`}>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold">{tier.name}</h3>
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{
                          background:
                            tier.id === 'alta'
                              ? 'var(--app-accent)'
                              : tier.id === 'media'
                              ? '#f59e0b'
                              : 'var(--app-text-muted)'
                        }}
                      />
                    </div>
                    <div className="text-xs font-medium text-[var(--app-accent)]">{tier.months}</div>
                    <p className="text-xs text-[var(--app-text-secondary)] leading-relaxed">{tier.demand}</p>
                  </div>
                  <div className="pt-3 border-t border-[var(--app-border)] text-xs text-[var(--app-text-primary)] leading-relaxed">
                    <strong className="text-[var(--app-text-muted)] uppercase text-[10px] tracking-wider block mb-1">
                      Qué debe hacer Estudio Seven
                    </strong>
                    {tier.strategy}
                  </div>
                </div>
              ))}
            </div>

            {/* Traveler Profile by City */}
            <div className={`${CARD_CLASS} overflow-hidden`}>
              <div className="px-4 py-3 border-b border-[var(--app-border)]">
                <h3 className="text-sm font-semibold">Perfil de viajero, estadía media y ventana de reserva</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs sm:text-[13px]">
                  <thead className="bg-[var(--app-bg-tertiary)] text-[11px] uppercase tracking-wider text-[var(--app-text-muted)]">
                    <tr>
                      <th scope="col" className="px-3 py-2.5 text-left border-b border-[var(--app-border)]">Mercado</th>
                      <th scope="col" className="px-3 py-2.5 text-left border-b border-[var(--app-border)]">Perfil de huésped</th>
                      <th scope="col" className="px-3 py-2.5 text-left border-b border-[var(--app-border)] whitespace-nowrap">Estadía media</th>
                      <th scope="col" className="px-3 py-2.5 text-left border-b border-[var(--app-border)] whitespace-nowrap">Anticipación</th>
                    </tr>
                  </thead>
                  <tbody>
                    {study.markets.map((m) => (
                      <tr key={m.id} className="border-b border-[var(--app-border)] last:border-b-0">
                        <th scope="row" className="px-3 py-2.5 text-left font-semibold whitespace-nowrap">{m.name}</th>
                        <td className="px-3 py-2.5 text-[var(--app-text-secondary)]">{m.guestProfile}</td>
                        <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">{m.stayLength}</td>
                        <td className="px-3 py-2.5 whitespace-nowrap tabular-nums text-[var(--app-text-secondary)]">
                          {m.bookingWindow}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 5: ALOJAMIENTOS LÍDERES Y CALCULADORA                        */}
        {/* ================================================================ */}
        {activeTab === 'listings' && (
          <div role="tabpanel" aria-labelledby="tab-listings" className="space-y-5">
            {/* Listings Search & Table */}
            <div className={`${CARD_CLASS} overflow-hidden`}>
              <div className="p-4 border-b border-[var(--app-border)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold">
                      {study.listings.length} alojamientos líderes en el Top 5 de Cuba
                    </h2>
                    <p className="text-xs text-[var(--app-text-muted)]">
                      Precios por noche reales de AirDNA · Filtrado: {filteredListings.length} de {study.listings.length} · Promedio{' '}
                      <strong className="text-[var(--app-text-primary)] tabular-nums">${avgFilteredAdr} USD/noche</strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <MagnifyingGlass
                        size={14}
                        className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--app-text-muted)] pointer-events-none"
                      />
                      <input
                        type="search"
                        value={listingSearch}
                        onChange={(e) => setListingSearch(e.target.value)}
                        placeholder="Buscar nombre, ciudad o extra..."
                        className="h-8 pl-8 pr-3 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] text-xs text-[var(--app-text-primary)] placeholder:text-[var(--app-text-muted)] w-56 focus:outline-none focus:border-[var(--app-accent)]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsAddListingOpen(true)}
                      className="h-8 px-3 rounded-md bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Plus size={14} />
                      Añadir alojamiento
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {listingMarkets.map((mName) => {
                    const count =
                      mName === 'Todos'
                        ? study.listings.length
                        : study.listings.filter((l) => l.market === mName).length
                    const active = listingMarketFilter === mName
                    return (
                      <button
                        key={mName}
                        type="button"
                        onClick={() => setListingMarketFilter(mName)}
                        className={`h-7 px-2.5 rounded-md text-xs font-medium border tabular-nums transition cursor-pointer ${
                          active
                            ? 'bg-[var(--app-accent-soft)] border-[var(--app-accent)] text-[var(--app-accent)]'
                            : 'bg-[var(--app-bg-primary)] border-[var(--app-border)] text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                        }`}
                      >
                        {mName} ({count})
                      </button>
                    )
                  })}
                </div>
              </div>

              <div
                tabIndex={0}
                role="region"
                aria-label="Tabla de alojamientos líderes en Cuba"
                className="overflow-x-auto max-h-[420px] overflow-y-auto"
              >
                <table className="w-full border-collapse text-xs sm:text-[13px] min-w-[780px]">
                  <thead className="sticky top-0 z-10 bg-[var(--app-bg-tertiary)] text-[11px] uppercase tracking-wider text-[var(--app-text-muted)]">
                    <tr>
                      {(
                        [
                          ['name', 'Alojamiento', 'left'],
                          ['market', 'Ciudad', 'left'],
                          ['beds', 'Cuartos', 'right'],
                          ['guests', 'Personas', 'right'],
                          ['rating', 'Nota', 'right'],
                          ['feat', 'Destaca por', 'left'],
                          ['adr', 'Precio / noche', 'right']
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
                          className={`border-b border-[var(--app-border)] font-medium whitespace-nowrap ${
                            align === 'right' ? 'text-right' : 'text-left'
                          }`}
                        >
                          <button
                            type="button"
                            aria-description="Ordenable"
                            onClick={() => handleSortListings(field, label)}
                            className={`w-full px-3 py-2.5 inline-flex items-center gap-1 hover:text-[var(--app-text-primary)] transition cursor-pointer ${
                              align === 'right' ? 'justify-end' : 'justify-start'
                            }`}
                          >
                            <span>{label}</span>
                            <SortIcon active={listingSortField === field} asc={listingSortAsc} />
                          </button>
                        </th>
                      ))}
                      <th scope="col" className="px-2 py-2.5 border-b border-[var(--app-border)] w-9" aria-label="Acciones" />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredListings.map((l) => (
                      <tr
                        key={l.id}
                        className="group border-b border-[var(--app-border)] last:border-b-0 hover:bg-[var(--app-hover)]"
                      >
                        <th scope="row" className="px-3 py-2.5 text-left font-medium text-[var(--app-text-primary)]">
                          {l.name}
                        </th>
                        <td className="px-3 py-2.5 text-[var(--app-text-secondary)] whitespace-nowrap">{l.market}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{l.beds}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{l.guests}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-[var(--app-text-muted)] whitespace-nowrap">
                          {l.rating > 0 ? `${l.rating.toFixed(1)}${l.reviews ? ` (${l.reviews})` : ''}` : 'Sin dato'}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--app-text-secondary)]">
                            <span
                              className="w-1.5 h-1.5 rounded-full shrink-0"
                              style={{ background: listingDotColor(l.tone) }}
                            />
                            {l.feat}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums font-semibold whitespace-nowrap">
                          ${Math.round(l.adr)} USD
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteListing(l.id)}
                            aria-label={`Eliminar ${l.name}`}
                            className="p-1 rounded text-[var(--app-text-muted)] hover:text-rose-500 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition cursor-pointer"
                          >
                            <Trash size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Net Profit Calculator */}
            <div className={`${CARD_CLASS} p-5 space-y-4`}>
              <div className="flex items-center gap-2">
                <SlidersHorizontal size={16} className="text-[var(--app-accent)]" />
                <div>
                  <h3 className="text-sm font-semibold">
                    Calculadora de ganancia neta real (con gastos operativos en Cuba)
                  </h3>
                  <p className="text-xs text-[var(--app-text-muted)]">
                    Simula facturación bruta, comisiones de plataforma, gastos mensuales (planta, internet, limpieza) y comisión Estudio Seven (25%)
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="calc-preset" className="text-xs font-medium text-[var(--app-text-secondary)] block">
                    Ejemplo por ciudad
                  </label>
                  <select
                    id="calc-preset"
                    value={calcPreset}
                    onChange={(e) => applyCalcPreset(e.target.value)}
                    className="w-full h-8 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] text-xs text-[var(--app-text-primary)]"
                  >
                    <option value="custom">Ajustar manualmente</option>
                    {study.markets.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} (${m.presetAdr ?? m.adrNumeric} · {m.presetOcc ?? m.occupancyNumeric}%)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="calc-adr" className="flex justify-between text-xs text-[var(--app-text-secondary)]">
                    <span>Precio / noche</span>
                    <strong className="text-[var(--app-text-primary)] tabular-nums">${calcAdr} USD</strong>
                  </label>
                  <input
                    id="calc-adr"
                    type="range"
                    min={45}
                    max={450}
                    step={5}
                    value={calcAdr}
                    onChange={(e) => {
                      setCalcPreset('custom')
                      setCalcAdr(Number(e.target.value))
                    }}
                    className="w-full accent-[var(--app-accent)] cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="calc-occ" className="flex justify-between text-xs text-[var(--app-text-secondary)]">
                    <span>Ocupación anual</span>
                    <strong className="text-[var(--app-text-primary)] tabular-nums">
                      {calcOcc}% ({calcNights} noches)
                    </strong>
                  </label>
                  <input
                    id="calc-occ"
                    type="range"
                    min={15}
                    max={80}
                    step={1}
                    value={calcOcc}
                    onChange={(e) => {
                      setCalcPreset('custom')
                      setCalcOcc(Number(e.target.value))
                    }}
                    className="w-full accent-[var(--app-accent)] cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="calc-fee" className="flex justify-between text-xs text-[var(--app-text-secondary)]">
                    <span>Comisión Airbnb</span>
                    <strong className="text-[var(--app-text-primary)] tabular-nums">{calcFee}%</strong>
                  </label>
                  <input
                    id="calc-fee"
                    type="range"
                    min={3}
                    max={18}
                    step={1}
                    value={calcFee}
                    onChange={(e) => setCalcFee(Number(e.target.value))}
                    className="w-full accent-[var(--app-accent)] cursor-pointer"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="calc-opex" className="flex justify-between text-xs text-[var(--app-text-secondary)]">
                    <span>Gastos / mes*</span>
                    <strong className="text-[var(--app-text-primary)] tabular-nums">${calcOpex} USD</strong>
                  </label>
                  <input
                    id="calc-opex"
                    type="range"
                    min={100}
                    max={1200}
                    step={25}
                    value={calcOpex}
                    onChange={(e) => {
                      setCalcPreset('custom')
                      setCalcOpex(Number(e.target.value))
                    }}
                    className="w-full accent-[var(--app-accent)] cursor-pointer"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-px rounded-[10px] overflow-hidden border border-[var(--app-border)] bg-[var(--app-border)]">
                <div className="bg-[var(--app-bg-primary)] p-3.5">
                  <div className="text-[11px] text-[var(--app-text-muted)]">Facturación bruta anual</div>
                  <div className="text-xl font-semibold tabular-nums mt-0.5">${calcGross.toLocaleString()}</div>
                  <div className="text-[11px] text-[var(--app-text-muted)] tabular-nums">
                    ${Math.round(calcGross / 12).toLocaleString()} / mes
                  </div>
                </div>
                <div className="bg-[var(--app-bg-primary)] p-3.5">
                  <div className="text-[11px] text-[var(--app-text-muted)]">Plataforma + gastos / año</div>
                  <div className="text-xl font-semibold tabular-nums text-amber-500 mt-0.5">
                    ${calcTotalCosts.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-[var(--app-text-muted)] tabular-nums">
                    {calcFee}% + ${calcOpex}/mes
                  </div>
                </div>
                <div className="bg-[var(--app-bg-primary)] p-3.5">
                  <div className="text-[11px] text-[var(--app-text-muted)]">Estudio Seven (25% bruto)</div>
                  <div className="text-xl font-semibold tabular-nums text-[var(--app-accent)] mt-0.5">
                    ${calcSevenFee.toLocaleString()}
                  </div>
                  <div className="text-[11px] text-[var(--app-text-muted)] tabular-nums">
                    ${Math.round(calcSevenFee / 12).toLocaleString()} / mes
                  </div>
                </div>
                <div className="bg-[var(--app-bg-primary)] p-3.5">
                  <div className="text-[11px] text-[var(--app-text-muted)]">Ganancia neta dueño</div>
                  <div
                    className={`text-xl font-semibold tabular-nums mt-0.5 ${
                      calcOwnerNet >= 0 ? 'text-emerald-500' : 'text-rose-500'
                    }`}
                  >
                    {calcOwnerNet < 0 ? '-$' : '$'}
                    {Math.abs(calcOwnerNet).toLocaleString()}
                  </div>
                  <div className="text-[11px] text-[var(--app-text-muted)] tabular-nums">
                    {calcOwnerNet < 0 ? '-$' : '$'}
                    {Math.abs(Math.round(calcOwnerNet / 12)).toLocaleString()} / mes estimado
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-[var(--app-text-muted)]">
                *Estimado editable: incluye combustible y mantenimiento de planta eléctrica, internet, limpieza, lavandería y reposiciones. En tarifa dividida de Airbnb la comisión al anfitrión baja a ~3%; en tarifa única ronda el 15%.
              </p>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* TAB 6: PROSPECCIÓN, RIESGOS Y PLAN 30/60/90                      */}
        {/* ================================================================ */}
        {activeTab === 'strategy' && (
          <div role="tabpanel" aria-labelledby="tab-strategy" className="space-y-5">
            {/* Prospection Pipeline Table */}
            <div className={`${CARD_CLASS} overflow-hidden`}>
              <div className="px-4 py-3 border-b border-[var(--app-border)] flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold">Estado de prospección en Seven Note (A7RBNB)</h2>
                  <p className="text-xs text-[var(--app-text-muted)]">
                    Vía A = Gestión 25% (Revenue Partner) · Vía B = Relanzamiento 21 días (Relaunch Pack)
                  </p>
                </div>
                <span className="text-xs font-semibold tabular-nums text-[var(--app-accent)]">
                  {totalActiveLeads} prospectos activos
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs sm:text-[13px] min-w-[720px]">
                  <thead className="bg-[var(--app-bg-tertiary)] text-[11px] uppercase tracking-wider text-[var(--app-text-muted)]">
                    <tr>
                      <th scope="col" className="px-3 py-2.5 text-left border-b border-[var(--app-border)]">Mercado</th>
                      <th scope="col" className="px-3 py-2.5 text-right border-b border-[var(--app-border)]">Activos hoy</th>
                      <th scope="col" className="px-3 py-2.5 text-right border-b border-[var(--app-border)]">Descartados / Cartera</th>
                      <th scope="col" className="px-3 py-2.5 text-left border-b border-[var(--app-border)]">Prioridad</th>
                      <th scope="col" className="px-3 py-2.5 text-left border-b border-[var(--app-border)]">Qué tenemos listo para trabajar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {study.markets.map((m) => (
                      <tr key={m.id} className="border-b border-[var(--app-border)] last:border-b-0">
                        <th scope="row" className="px-3 py-3 text-left font-semibold whitespace-nowrap">{m.name}</th>
                        <td className="px-3 py-3 text-right tabular-nums font-semibold text-[var(--app-accent)]">
                          {m.leadsActive}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-[var(--app-text-muted)]">
                          {m.leadsDiscarded}
                        </td>
                        <td className="px-3 py-3 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 text-xs">
                            <span
                              className="w-2 h-2 rounded-full"
                              style={{ background: priorityDotColor(m.priorityTone) }}
                            />
                            {m.priority}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-[var(--app-text-secondary)]">{m.leadsSummary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 30 / 60 / 90 Day Plan */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Plan concreto a 30, 60 y 90 días</h3>
                <span className="text-[11px] text-[var(--app-text-muted)]">
                  Haz clic en el estado de cada fase para actualizar el progreso
                </span>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {study.actionPlan.map((phase) => {
                  const status = phase.status || 'pending'
                  return (
                    <div key={phase.id} className={`${CARD_CLASS} p-4 flex flex-col justify-between gap-3`}>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-accent)]">
                            {phase.horizon}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCyclePlanStatus(phase.id)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
                          >
                            {status === 'done' ? (
                              <>
                                <CheckCircle size={13} className="text-emerald-500" weight="fill" />
                                Completado
                              </>
                            ) : status === 'in_progress' ? (
                              <>
                                <Clock size={13} className="text-amber-500" weight="fill" />
                                En curso
                              </>
                            ) : (
                              <>
                                <Circle size={13} className="text-[var(--app-text-muted)]" />
                                Pendiente
                              </>
                            )}
                          </button>
                        </div>
                        <h4 className="text-sm font-semibold">{phase.title}</h4>
                        <p className="text-xs text-[var(--app-text-secondary)] leading-relaxed">
                          {phase.description}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Operational Risks */}
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Warning size={16} className="text-amber-500" weight="duotone" />
                <h3 className="text-sm font-semibold">Riesgos y realidad operativa en Cuba</h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {study.operationalRisks.map((risk) => (
                  <div key={risk.id} className={`${CARD_CLASS} p-4 space-y-1.5`}>
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold">{risk.title}</h4>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider ${
                          risk.severity === 'high'
                            ? 'bg-rose-500/15 text-rose-400'
                            : 'bg-amber-500/15 text-amber-400'
                        }`}
                      >
                        {risk.severity === 'high' ? 'Impacto alto' : 'Impacto medio'}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--app-text-secondary)] leading-relaxed">{risk.description}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Bot / Team Custom Notes */}
            {study.customNotes.length > 0 && (
              <div className={`${CARD_CLASS} p-4 space-y-3`}>
                <div className="flex items-center gap-2">
                  <Robot size={16} className="text-[var(--app-accent)]" weight="duotone" />
                  <h3 className="text-sm font-semibold">Actualizaciones y notas del Bot / Equipo</h3>
                </div>
                <div className="space-y-2.5">
                  {study.customNotes.map((note) => (
                    <div
                      key={note.id}
                      className="rounded-lg border border-[var(--app-border)] bg-[var(--app-bg-primary)] p-3 text-xs space-y-1"
                    >
                      <div className="font-semibold text-[var(--app-text-primary)]">{note.title}</div>
                      <p className="text-[var(--app-text-secondary)] whitespace-pre-wrap leading-relaxed">
                        {note.content}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Add Listing Modal */}
      {isAddListingOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-listing-title"
        >
          <div className="w-full max-w-md rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)] shadow-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--app-border)] flex items-center justify-between">
              <h3 id="add-listing-title" className="text-sm font-semibold">
                Añadir alojamiento líder
              </h3>
              <button
                type="button"
                onClick={() => setIsAddListingOpen(false)}
                aria-label="Cerrar modal"
                className="p-1 rounded-md text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <form onSubmit={handleAddListingSubmit} className="p-4 space-y-3 text-xs">
              <div className="space-y-1">
                <label className="text-[var(--app-text-secondary)] font-medium block">Nombre del alojamiento</label>
                <input
                  type="text"
                  required
                  value={newListing.name}
                  onChange={(e) => setNewListing((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Ej. Villa Miramar Pool & Solar"
                  className="w-full h-8 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] text-[var(--app-text-primary)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[var(--app-text-secondary)] font-medium block">Mercado</label>
                  <select
                    value={newListing.marketId}
                    onChange={(e) => setNewListing((p) => ({ ...p, marketId: e.target.value }))}
                    className="w-full h-8 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] text-[var(--app-text-primary)]"
                  >
                    {study.markets.map((m) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[var(--app-text-secondary)] font-medium block">Precio / noche (USD)</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={newListing.adr}
                    onChange={(e) => setNewListing((p) => ({ ...p, adr: Number(e.target.value) }))}
                    className="w-full h-8 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] text-[var(--app-text-primary)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[var(--app-text-secondary)] font-medium block">Cuartos</label>
                  <input
                    type="number"
                    min={1}
                    value={newListing.beds}
                    onChange={(e) => setNewListing((p) => ({ ...p, beds: Number(e.target.value) }))}
                    className="w-full h-8 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] text-[var(--app-text-primary)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[var(--app-text-secondary)] font-medium block">Personas</label>
                  <input
                    type="number"
                    min={1}
                    value={newListing.guests}
                    onChange={(e) => setNewListing((p) => ({ ...p, guests: Number(e.target.value) }))}
                    className="w-full h-8 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] text-[var(--app-text-primary)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[var(--app-text-secondary)] font-medium block">Nota (0-5)</label>
                  <input
                    type="number"
                    min={0}
                    max={5}
                    step={0.1}
                    value={newListing.rating}
                    onChange={(e) => setNewListing((p) => ({ ...p, rating: Number(e.target.value) }))}
                    className="w-full h-8 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] text-[var(--app-text-primary)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[var(--app-text-secondary)] font-medium block">Destaca por</label>
                  <input
                    type="text"
                    value={newListing.feat}
                    onChange={(e) => setNewListing((p) => ({ ...p, feat: e.target.value }))}
                    placeholder="Luz 24h · Piscina"
                    className="w-full h-8 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] text-[var(--app-text-primary)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[var(--app-text-secondary)] font-medium block">Reseñas (opcional)</label>
                  <input
                    type="number"
                    min={0}
                    value={newListing.reviews}
                    onChange={(e) => setNewListing((p) => ({ ...p, reviews: e.target.value }))}
                    placeholder="Ej. 45"
                    className="w-full h-8 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] text-[var(--app-text-primary)]"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddListingOpen(false)}
                  className="h-8 px-3 rounded-md border border-[var(--app-border-strong)] text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="h-8 px-3.5 rounded-md bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white font-medium cursor-pointer"
                >
                  Guardar alojamiento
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
