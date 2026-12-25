import React, { useState, useEffect, useMemo } from 'react'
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
  CaretUp,
  CaretDown,
  CaretUpDown,
  Plus,
  X,
  CheckCircle,
  Clock,
  Circle,
  Warning,
  Target,
  Robot,
  Trash,
  Scales,
  ListBullets,
  GlobeHemisphereWest,
  Buildings,
  Lightning,
  ArrowLeft,
  ArrowRight,
  SidebarSimple,
  Tag,
  CurrencyDollar,
  HouseLine,
  TrendDown,
  TrendUp,
  Star,
  Bed,
  Users,
  Sparkle,
  MapPin,
  ChartBar,
  ChartLineUp,
  Briefcase,
  ArrowUpRight
} from '@phosphor-icons/react'
import { CubaMarketMap, type MapMetricKey, type MapMetricConfig } from './CubaMarketMap'
import { OneiTourismSection } from './OneiTourismSection'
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
import {
  loadHomeWallpaperPrefs,
  subscribeHomeWallpaperPrefs,
  type HomeWallpaperPrefs
} from '../../lib/homeWallpapers'
import { AmbientGlowBackdrop } from '../ui/AmbientGlowBackdrop'
import { Card, CardHeader, CardContent, CardFooter } from '../ui/Card'
import { BudgetDonut } from '../ui/BudgetDonut'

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

const TEXT_COLLATOR = new Intl.Collator('es', { numeric: true, sensitivity: 'base' })

function priorityColor(tone: AirbnbMarket['priorityTone']): string {
  if (tone === 'success') return '#10b981'
  if (tone === 'accent') return 'var(--app-accent)'
  if (tone === 'warning') return '#f59e0b'
  return 'var(--app-text-muted)'
}

function riskTone(level?: AirbnbSubmarket['riskLevel']): 'success' | 'warning' | 'rose' | 'muted' {
  if (level === 'bajo') return 'success'
  if (level === 'medio') return 'warning'
  if (level === 'alto') return 'rose'
  return 'muted'
}

function riskLabel(level?: AirbnbSubmarket['riskLevel']): string {
  if (level === 'bajo') return 'Riesgo bajo'
  if (level === 'medio') return 'Riesgo medio'
  if (level === 'alto') return 'Riesgo alto'
  return 'Sin evaluar'
}

function computeAdrGap(s: AirbnbSubmarket, fallbackAvg?: number): { avg: number; gapText: string; multText: string } | null {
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

function SortIcon({ active, asc }: { active: boolean; asc: boolean }) {
  if (!active) return <CaretUpDown size={11} className="opacity-35 shrink-0" aria-hidden="true" />
  return asc ? (
    <CaretUp size={11} className="text-[var(--app-accent)] shrink-0" aria-hidden="true" />
  ) : (
    <CaretDown size={11} className="text-[var(--app-accent)] shrink-0" aria-hidden="true" />
  )
}

function ChartTooltip({ active, payload, label, formatter }: any) {
  if (!active || !payload?.length) return null
  return (
    <div
      className="rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)]/95 backdrop-blur-xl px-3 py-2 shadow-xl text-xs max-w-[240px]"
      style={PRISM_CARD_STYLE}
    >
      <div className="font-semibold text-[var(--app-text-primary)] mb-1">{label}</div>
      {formatter ? (
        formatter(payload)
      ) : (
        <div className="space-y-0.5">
          {payload.map((entry: any, i: number) => (
            <div key={i} className="flex items-center justify-between gap-3 tabular-nums">
              <span className="text-[var(--app-text-muted)]">{entry.name}</span>
              <span className="font-semibold text-[var(--app-text-primary)]">{entry.value}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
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

const PRISM_PILL_CONTAINER_STYLE: React.CSSProperties = {
  boxShadow: 'inset 0 1px 0 var(--prism-specular), 0 6px 20px -8px rgba(0, 0, 0, 0.28)'
}

const CLEAN_CARD_CLASS =
  'sn-card relative rounded-2xl border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)]/88 backdrop-blur-xl'

const GRID_WRAP_CLASS =
  'sn-card relative overflow-x-auto rounded-2xl border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)]/85 backdrop-blur-xl'

const GRID_HEAD_ROW_CLASS = 'bg-transparent'

const GRID_TH_CLASS =
  'py-2.5 px-3 text-left text-xs font-medium text-[var(--app-text-secondary)] border-b border-[var(--app-border)] whitespace-nowrap'

const GRID_TD_CLASS =
  'py-3.5 px-3 text-sm leading-6 border-b border-[var(--app-border)]/70 align-top'

function toneTextClass(tone: 'success' | 'accent' | 'warning' | 'info' | 'rose' | 'muted' | string): string {
  switch (tone) {
    case 'success':
      return 'text-emerald-400'
    case 'accent':
      return 'text-[var(--app-accent)]'
    case 'warning':
      return 'text-amber-400'
    case 'info':
      return 'text-[var(--app-text-primary)]'
    case 'rose':
      return 'text-rose-400'
    default:
      return 'text-[var(--app-text-secondary)]'
  }
}

function toneDotClass(tone: 'success' | 'accent' | 'warning' | 'info' | 'rose' | 'muted' | string): string {
  switch (tone) {
    case 'success':
      return 'bg-emerald-400'
    case 'accent':
      return 'bg-[var(--app-accent)]'
    case 'warning':
      return 'bg-amber-400'
    case 'info':
      return 'bg-[var(--app-text-primary)]'
    case 'rose':
      return 'bg-rose-400'
    default:
      return 'bg-[var(--app-text-muted)]'
  }
}

const MARKET_ICON_MAP: Record<string, string> = {
  varadero: '/airbnb-icons/varadero.avif',
  habana: '/airbnb-icons/habana.avif',
  'la habana': '/airbnb-icons/habana.avif',
  cienfuegos: '/airbnb-icons/cienfuegos.avif',
  trinidad: '/airbnb-icons/trinidad.avif',
  vinales: '/airbnb-icons/vinales.avif',
  viñales: '/airbnb-icons/vinales.avif'
}

function getMarketIconSrc(idOrName?: string): string | null {
  if (!idOrName) return null
  const key = idOrName.trim().toLowerCase()
  return MARKET_ICON_MAP[key] || null
}

function EntityBadge({
  label
}: {
  label: string
  tone?: 'success' | 'accent' | 'warning' | 'info' | 'rose' | 'muted' | string
}) {
  const iconSrc = getMarketIconSrc(label)
  if (!iconSrc) return null
  return (
    <img
      src={iconSrc}
      alt=""
      aria-hidden="true"
      className="w-5 h-5 object-contain shrink-0"
      loading="lazy"
    />
  )
}

function ThLabel({
  children,
  align = 'left'
}: {
  icon?: React.ReactNode
  children: React.ReactNode
  align?: 'left' | 'right'
}) {
  return (
    <span className={`inline-flex items-center ${align === 'right' ? 'justify-end w-full' : ''}`}>
      {children}
    </span>
  )
}

function Pill({
  tone,
  children
}: {
  tone: 'success' | 'accent' | 'warning' | 'info' | 'rose' | 'muted' | string
  children: React.ReactNode
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${toneTextClass(tone)}`}
    >
      <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full shrink-0 ${toneDotClass(tone)}`} />
      <span>{children}</span>
    </span>
  )
}

export function AirbnbMarketPage({
  currentMember,
  wallpaperHandledByShell = false
}: AirbnbMarketPageProps) {
  const [study, setStudy] = useState<AirbnbMarketStudy>(() => loadAirbnbMarketStudy())
  const [oneiData, setOneiData] = useState<OneiTamiTurData>(() => loadOneiTamiTurData())
  const [oneiSyncing, setOneiSyncing] = useState(false)
  const [wallpaperPrefs, setWallpaperPrefs] = useState<HomeWallpaperPrefs>(() =>
    loadHomeWallpaperPrefs()
  )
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
  const [submarketFilter, setSubmarketFilter] = useState<string>('Todos')
  const [opportunityFilter, setOpportunityFilter] = useState<'Todas' | 'Crecimiento' | 'Sin leads' | 'Alta prima' | 'Revisar lead'>('Todas')

  // Listings state
  const [listingSearch, setListingSearch] = useState('')
  const [listingMarketFilter, setListingMarketFilter] = useState('Todos')
  const [listingSortField, setListingSortField] = useState<keyof AirbnbTopListing>('adr')
  const [listingSortAsc, setListingSortAsc] = useState(false)

  // Add Listing modal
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
    return subscribeHomeWallpaperPrefs(setWallpaperPrefs)
  }, [])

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

  const persistStudy = async (next: AirbnbMarketStudy, toastMessage?: string) => {
    const stamped: AirbnbMarketStudy = {
      ...next,
      updatedAt: Date.now(),
      updatedBy: currentMember?.name || 'Equipo'
    }
    setStudy(stamped)
    saveAirbnbMarketStudy(stamped)
    const ok = await syncPushAirbnbMarketStudy(stamped)
    if (toastMessage) toast.success(ok ? toastMessage : `${toastMessage} (local)`)
  }

  const marketsByRank = useMemo(
    () => [...study.markets].sort((a, b) => a.rank - b.rank),
    [study.markets]
  )

  const totalLeads = useMemo(
    () => study.markets.reduce((s, m) => s + (m.leadsActive || 0), 0),
    [study.markets]
  )

  const activeCityId = nav.startsWith('market:') ? nav.slice('market:'.length) : null
  const activeCity = useMemo(
    () => (activeCityId ? study.markets.find((m) => m.id === activeCityId) || null : null),
    [study.markets, activeCityId]
  )

  const activeCitySubmarkets = useMemo(
    () => (activeCity ? study.submarkets.filter((s) => s.marketId === activeCity.id) : []),
    [study.submarkets, activeCity]
  )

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

  const mapMetricConfig: Record<MapMetricKey, MapMetricConfig> = {
    rev: {
      label: 'Ingreso',
      caption: 'Ingreso anual promedio',
      palette: ['#322359', '#4c2f8f', '#6d39d1', '#8b5cf6'],
      max: Math.max(...study.markets.map((m) => m.annualRevenue), 10115),
      getVal: (m) => m.annualRevenue,
      format: (m) => `$${m.annualRevenue.toLocaleString()}`
    },
    active: {
      label: 'Activos',
      caption: 'Alojamientos activos',
      palette: ['#13382c', '#145c45', '#108a64', '#10b981'],
      max: Math.max(...study.markets.map((m) => m.activeListings), 2151),
      getVal: (m) => m.activeListings,
      format: (m) => `${m.activeListings.toLocaleString()}`
    },
    drop: {
      label: 'Purga',
      caption: 'Caída de oferta 1a',
      palette: ['#4a2d14', '#854612', '#c2650e', '#f59e0b'],
      max: Math.max(...study.markets.map((m) => m.supplyDropPct), 67.2),
      getVal: (m) => m.supplyDropPct,
      format: (m) => `-${m.supplyDropPct}%`
    },
    leads: {
      label: 'Leads',
      caption: 'Prospectos A7RBNB',
      palette: ['#252528', '#3f3278', '#653dc2', '#8b5cf6'],
      max: Math.max(...study.markets.map((m) => m.leadsActive), 30),
      getVal: (m) => m.leadsActive,
      format: (m) => `${m.leadsActive}`
    }
  }

  const activeMapMeta = mapMetricConfig[mapMetric]
  const compareLeft = study.markets.find((m) => m.id === compareLeftId) || study.markets[1] || study.markets[0]
  const compareRight = study.markets.find((m) => m.id === compareRightId) || study.markets[0]

  const activeCityIndex = activeCity ? marketsByRank.findIndex((m) => m.id === activeCity.id) : -1
  const prevCity = activeCityIndex > 0 ? marketsByRank[activeCityIndex - 1] : null
  const nextCity =
    activeCityIndex >= 0 && activeCityIndex < marketsByRank.length - 1
      ? marketsByRank[activeCityIndex + 1]
      : null

  const shellBgClass = wallpaperHandledByShell ? 'bg-transparent' : 'bg-[var(--app-bg-primary)]'

  const navItemClass = (active: boolean) =>
    `relative w-full flex items-center justify-between gap-2 pl-4 pr-2.5 py-2 rounded-xl text-[13px] transition cursor-pointer ${
      active
        ? 'bg-[var(--app-bg-overlay)]/85 backdrop-blur-md border border-[var(--app-border-strong)] text-[var(--app-text-primary)] font-semibold shadow-sm'
        : 'border border-transparent text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text-primary)] font-normal'
    }`

  const renderActiveBar = (active: boolean) =>
    active ? (
      <span
        aria-hidden="true"
        className="absolute left-1.5 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-full bg-[var(--app-accent)]"
      />
    ) : null

  return (
    <div
      className={`sn-view-surface relative h-full w-full flex flex-col md:flex-row ${shellBgClass} text-[var(--app-text-primary)] overflow-hidden sn-view-enter`}
    >
      {wallpaperPrefs.showAmbientGlow && <AmbientGlowBackdrop variant="hero" />}

      {/* Collapsible Left Sidebar (Seven Note Workspace style) */}
      {sidebarOpen && (
        <aside className="relative z-10 hidden md:flex md:w-64 shrink-0 flex-col border-r border-[var(--app-border)] bg-[var(--app-bg-secondary)]/85 backdrop-blur-xl overflow-y-auto select-none">
          {/* Workspace-style Header */}
          <div className="flex items-center justify-between px-4 py-3.5 border-b border-[var(--app-border)]">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                aria-hidden="true"
                className="w-6 h-6 rounded-lg text-white inline-flex items-center justify-center shrink-0 shadow-sm"
                style={{ background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }}
              >
                <HouseLine size={13} weight="fill" />
              </span>
              <span className="text-[13px] font-semibold tracking-tight text-[var(--app-text-primary)] truncate">
                A7RBNB
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Ocultar barra lateral"
              title="Ocultar barra lateral"
              className="h-6 w-6 rounded-md hover:bg-[var(--app-hover)] text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] inline-flex items-center justify-center transition cursor-pointer"
            >
              <SidebarSimple size={14} />
            </button>
          </div>

          {/* Collapsible Section: Mercados */}
          <div className="border-b border-[var(--app-border)]">
            <button
              type="button"
              onClick={() => setMarketsSectionOpen((v) => !v)}
              aria-expanded={marketsSectionOpen}
              className="w-full flex items-center justify-between px-4 py-3 text-[13px] font-semibold text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]/50 transition cursor-pointer"
            >
              <span className="inline-flex items-center gap-2.5">
                <GlobeHemisphereWest size={15} className="text-[var(--app-text-muted)]" />
                <span>Mercados</span>
              </span>
              <CaretDown
                size={13}
                className={`text-[var(--app-text-muted)] transition-transform duration-150 ${
                  marketsSectionOpen ? '' : '-rotate-90'
                }`}
              />
            </button>

            {marketsSectionOpen && (
              <nav className="px-2.5 pb-3 space-y-0.5" aria-label="Navegación de mercados">
                <button type="button" onClick={() => setNav('overview')} className={navItemClass(nav === 'overview')}>
                  {renderActiveBar(nav === 'overview')}
                  <span className="inline-flex items-center gap-2.5 truncate">
                    <GlobeHemisphereWest size={15} className={nav === 'overview' ? 'text-[var(--app-text-primary)]' : 'text-[var(--app-text-muted)]'} />
                    <span className="truncate">Resumen Cuba</span>
                  </span>
                </button>

                {marketsByRank.map((m) => {
                  const target: NavTarget = `market:${m.id}`
                  const active = nav === target
                  const iconSrc = getMarketIconSrc(m.id)
                  return (
                    <button key={m.id} type="button" onClick={() => setNav(target)} className={navItemClass(active)}>
                      {renderActiveBar(active)}
                      <span className="inline-flex items-center gap-2.5 truncate">
                        {iconSrc ? (
                          <img src={iconSrc} alt="" aria-hidden="true" className="w-4 h-4 object-contain shrink-0" />
                        ) : (
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{ background: priorityColor(m.priorityTone) }}
                          />
                        )}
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

          {/* Collapsible Section: Herramientas */}
          <div className="border-b border-[var(--app-border)]">
            <button
              type="button"
              onClick={() => setToolsSectionOpen((v) => !v)}
              aria-expanded={toolsSectionOpen}
              className="w-full flex items-center justify-between px-4 py-3 text-[13px] font-semibold text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]/50 transition cursor-pointer"
            >
              <span className="inline-flex items-center gap-2.5">
                <ChartBar size={15} className="text-[var(--app-text-muted)]" />
                <span>Herramientas</span>
              </span>
              <CaretDown
                size={13}
                className={`text-[var(--app-text-muted)] transition-transform duration-150 ${
                  toolsSectionOpen ? '' : '-rotate-90'
                }`}
              />
            </button>

            {toolsSectionOpen && (
              <nav className="px-2.5 pb-3 space-y-0.5" aria-label="Herramientas de análisis">
                <button type="button" onClick={() => setNav('opportunities')} className={navItemClass(nav === 'opportunities')}>
                  {renderActiveBar(nav === 'opportunities')}
                  <span className="inline-flex items-center gap-2.5 truncate">
                    <TrendUp size={15} className={nav === 'opportunities' ? 'text-[var(--app-text-primary)]' : 'text-[var(--app-text-muted)]'} />
                    <span className="truncate">Oportunidades</span>
                  </span>
                  <span className="text-[11px] tabular-nums text-[var(--app-text-muted)]">
                    {study.markets.filter((m) => m.revenueYoYPositive || m.leadsActive === 0).length}
                  </span>
                </button>
                <button type="button" onClick={() => setNav('submarkets')} className={navItemClass(nav === 'submarkets')}>
                  {renderActiveBar(nav === 'submarkets')}
                  <span className="inline-flex items-center gap-2.5 truncate">
                    <Buildings size={15} className={nav === 'submarkets' ? 'text-[var(--app-text-primary)]' : 'text-[var(--app-text-muted)]'} />
                    <span className="truncate">Submercados</span>
                  </span>
                  <span className="text-[11px] tabular-nums text-[var(--app-text-muted)]">{study.submarkets.length}</span>
                </button>
                <button type="button" onClick={() => setNav('compare')} className={navItemClass(nav === 'compare')}>
                  {renderActiveBar(nav === 'compare')}
                  <span className="inline-flex items-center gap-2.5 truncate">
                    <Scales size={15} className={nav === 'compare' ? 'text-[var(--app-text-primary)]' : 'text-[var(--app-text-muted)]'} />
                    <span className="truncate">Comparador</span>
                  </span>
                </button>
                <button type="button" onClick={() => setNav('listings')} className={navItemClass(nav === 'listings')}>
                  {renderActiveBar(nav === 'listings')}
                  <span className="inline-flex items-center gap-2.5 truncate">
                    <ListBullets size={15} className={nav === 'listings' ? 'text-[var(--app-text-primary)]' : 'text-[var(--app-text-muted)]'} />
                    <span className="truncate">Alojamientos</span>
                  </span>
                  <span className="text-[11px] tabular-nums text-[var(--app-text-muted)]">{study.listings.length}</span>
                </button>
                <button type="button" onClick={() => setNav('plan')} className={navItemClass(nav === 'plan')}>
                  {renderActiveBar(nav === 'plan')}
                  <span className="inline-flex items-center gap-2.5 truncate">
                    <Target size={15} className={nav === 'plan' ? 'text-[var(--app-text-primary)]' : 'text-[var(--app-text-muted)]'} />
                    <span className="truncate">Plan y Leads</span>
                  </span>
                  <span className="text-[11px] tabular-nums text-[var(--app-text-muted)]">{totalLeads}</span>
                </button>
                <button type="button" onClick={() => setNav('onei')} className={navItemClass(nav === 'onei')}>
                  {renderActiveBar(nav === 'onei')}
                  <span className="inline-flex items-center gap-2.5 truncate">
                    <ChartLineUp size={15} className={nav === 'onei' ? 'text-[var(--app-text-primary)]' : 'text-[var(--app-text-muted)]'} />
                    <span className="truncate">ONEI · TAMI TUR</span>
                  </span>
                  <span className="text-[10.5px] tabular-nums text-[var(--app-text-muted)]">{oneiData.edition}</span>
                </button>
              </nav>
            )}
          </div>
        </aside>
      )}

      {/* Mobile horizontal nav */}
      <div className="relative z-10 flex md:hidden items-center gap-1.5 px-3 py-2 border-b border-[var(--app-border)] bg-[var(--app-bg-secondary)]/85 backdrop-blur-xl overflow-x-auto shrink-0">
        {(
          [
            ['overview', 'Cuba'],
            ...marketsByRank.map((m) => [`market:${m.id}`, m.name] as [NavTarget, string]),
            ['opportunities', 'Oport.'],
            ['submarkets', 'Submercados'],
            ['compare', 'Comparar'],
            ['listings', 'Líderes'],
            ['plan', 'Plan'],
            ['onei', 'ONEI']
          ] as [NavTarget, string][]
        ).map(([target, label]) => (
          <button
            key={target}
            type="button"
            onClick={() => setNav(target)}
            className={`h-7 px-3 rounded-full text-xs shrink-0 cursor-pointer transition-all ${
              nav === target
                ? 'text-white font-medium shadow-sm'
                : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
            }`}
            style={
              nav === target
                ? { background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }
                : undefined
            }
          >
            {label}
          </button>
        ))}
      </div>

      {/* Main Content Canvas */}
      <main
        className={`relative z-10 flex-1 min-w-0 overflow-y-auto custom-scrollbar ${
          wallpaperHandledByShell ? 'bg-black/45 backdrop-blur-[2px]' : ''
        }`}
      >
        <div className="max-w-5xl mx-auto px-5 sm:px-8 py-5 sm:py-7 space-y-6">
          {/* Compact Editorial Topbar */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              {!sidebarOpen && (
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  aria-label="Mostrar barra lateral"
                  title="Mostrar barra lateral"
                  className="hidden md:inline-flex h-8 w-8 rounded-full border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)]/85 backdrop-blur-md hover:bg-[var(--app-hover)] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] items-center justify-center transition cursor-pointer"
                >
                  <SidebarSimple size={15} />
                </button>
              )}

              {nav !== 'overview' && (
                <button
                  type="button"
                  onClick={() => setNav('overview')}
                  className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)]/85 backdrop-blur-md text-xs text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
                >
                  <ArrowLeft size={13} />
                  <span>Resumen Cuba</span>
                </button>
              )}
            </div>

            {activeCity && (
              <div className="flex items-center gap-1.5">
                <div className="inline-flex items-center gap-0.5 mr-1">
                  <button
                    type="button"
                    disabled={!prevCity}
                    onClick={() => prevCity && setNav(`market:${prevCity.id}`)}
                    aria-label={prevCity ? `Ir a ${prevCity.name}` : 'Mercado anterior'}
                    title={prevCity ? prevCity.name : 'Sin mercado anterior'}
                    className="h-7 w-7 rounded-full hover:bg-[var(--app-hover)] disabled:opacity-25 disabled:cursor-not-allowed text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] inline-flex items-center justify-center transition cursor-pointer"
                  >
                    <ArrowLeft size={14} />
                  </button>
                  <button
                    type="button"
                    disabled={!nextCity}
                    onClick={() => nextCity && setNav(`market:${nextCity.id}`)}
                    aria-label={nextCity ? `Ir a ${nextCity.name}` : 'Siguiente mercado'}
                    title={nextCity ? nextCity.name : 'Sin mercado siguiente'}
                    className="h-7 w-7 rounded-full hover:bg-[var(--app-hover)] disabled:opacity-25 disabled:cursor-not-allowed text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] inline-flex items-center justify-center transition cursor-pointer"
                  >
                    <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* ============================================================== */}
          {/* VIEW 1: RESUMEN CUBA                                           */}
          {/* ============================================================== */}
          {nav === 'overview' && (
            <div className="space-y-6">
              {/* Header — Seven Note Web rhythm: Prism Mark + Title + Segmented Prism Pill */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[var(--app-divider)]">
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="w-8 h-8 rounded-lg text-white flex items-center justify-center shrink-0 shadow-sm"
                    style={{ background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }}
                  >
                    <GlobeHemisphereWest size={17} weight="fill" />
                  </span>
                  <div className="space-y-0.5">
                    <h1 className="text-lg sm:text-[21px] font-medium tracking-tight text-[var(--app-text-primary)]">
                      Estudio Airbnb Cuba
                    </h1>
                    <p className="text-xs text-[var(--app-text-secondary)]">
                      Corredor Occidente–Centro · {study.markets.length} mercados · {totalLeads} leads activos
                    </p>
                  </div>
                </div>

                <div
                  role="tablist"
                  aria-label="Vista del estudio"
                  className="inline-flex items-center p-1 rounded-full bg-[var(--app-bg-overlay)]/85 backdrop-blur-md border border-[var(--app-border-strong)] select-none self-start sm:self-auto"
                  style={PRISM_PILL_CONTAINER_STYLE}
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={overviewTab === 'panorama'}
                    onClick={() => setOverviewTab('panorama')}
                    className={`h-7 px-3.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                      overviewTab === 'panorama'
                        ? 'text-white shadow-sm'
                        : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
                    }`}
                    style={
                      overviewTab === 'panorama'
                        ? { background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }
                        : undefined
                    }
                  >
                    Panorama
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={overviewTab === 'markets'}
                    onClick={() => setOverviewTab('markets')}
                    className={`h-7 px-3.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                      overviewTab === 'markets'
                        ? 'text-white shadow-sm'
                        : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
                    }`}
                    style={
                      overviewTab === 'markets'
                        ? { background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }
                        : undefined
                    }
                  >
                    Mercados
                  </button>
                </div>
              </div>

              {overviewTab === 'panorama' ? (
                <>
                  {/* Prism Glass Metric Strip */}
                  <div
                    className={`${CLEAN_CARD_CLASS} p-4 sm:p-5 grid grid-cols-2 sm:grid-cols-4 gap-y-4 sm:gap-y-0 sm:divide-x sm:divide-[var(--app-border)]`}
                    style={PRISM_CARD_STYLE}
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-80"
                      style={PRISM_RIM_STYLE}
                    />
                    <div className="sm:pr-5">
                      <div className="text-[11px] text-[var(--app-text-muted)]">Top ingreso / año</div>
                      <div className="text-2xl font-semibold tabular-nums tracking-tight mt-0.5">$10,115</div>
                      <div className="text-[11px] text-[var(--app-text-secondary)] mt-0.5">Varadero · -15.6% YoY</div>
                    </div>
                    <div className="sm:px-5">
                      <div className="text-[11px] text-[var(--app-text-muted)]">Mayor volumen</div>
                      <div className="text-2xl font-semibold tabular-nums tracking-tight mt-0.5">2,151</div>
                      <div className="text-[11px] text-[var(--app-text-secondary)] mt-0.5">La Habana · Top 25% $90+</div>
                    </div>
                    <div className="sm:px-5">
                      <div className="text-[11px] text-[var(--app-text-muted)]">Prima luz + piscina</div>
                      <div className="text-2xl font-semibold tabular-nums tracking-tight text-emerald-400 mt-0.5">+53%</div>
                      <div className="text-[11px] text-[var(--app-text-secondary)] mt-0.5">$101/n vs $66 base</div>
                    </div>
                    <div className="sm:pl-5">
                      <div className="text-[11px] text-[var(--app-text-muted)]">Mayor crecimiento</div>
                      <div className="text-2xl font-semibold tabular-nums tracking-tight text-emerald-400 mt-0.5">+5.4%</div>
                      <div className="text-[11px] text-[var(--app-text-secondary)] mt-0.5">Cienfuegos · {totalLeads} leads</div>
                    </div>
                  </div>

                  {/* Corridor Map (full width) */}
                  <section className={`${CLEAN_CARD_CLASS} p-4 sm:p-5 space-y-3`} style={PRISM_CARD_STYLE}>
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-80"
                      style={PRISM_RIM_STYLE}
                    />
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <h2 className="text-sm font-semibold">Corredor Occidente–Centro</h2>
                      <div
                        className="inline-flex items-center p-0.5 rounded-full bg-[var(--app-bg-overlay)]/85 backdrop-blur-md border border-[var(--app-border-strong)] gap-0.5"
                        style={PRISM_PILL_CONTAINER_STYLE}
                      >
                        {(Object.keys(mapMetricConfig) as MapMetricKey[]).map((key) => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setMapMetric(key)}
                            className={`h-6 px-2.5 rounded-full text-[11px] font-medium transition-all cursor-pointer ${
                              mapMetric === key
                                ? 'text-white shadow-sm'
                                : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                            }`}
                            style={
                              mapMetric === key
                                ? { background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }
                                : undefined
                            }
                          >
                            {mapMetricConfig[key].label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <CubaMarketMap
                      markets={study.markets}
                      selectedMarketId={selectedMapMarketId}
                      onSelectMarket={(id) => {
                        setSelectedMapMarketId(id)
                        setNav(`market:${id}`)
                      }}
                      mapMetric={mapMetric}
                      metricConfig={activeMapMeta}
                    />
                  </section>

                  {/* Revenue BarChart + Active Listings 3D Donut */}
                  <section className="grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-4 items-stretch">
                    <div className={`${CLEAN_CARD_CLASS} p-4 sm:p-5 flex flex-col justify-between gap-3 min-w-0`} style={PRISM_CARD_STYLE}>
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-75"
                        style={PRISM_RIM_STYLE}
                      />
                      <div className="flex items-baseline justify-between">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                          Ingreso anual promedio (USD)
                        </h3>
                        <span className="text-[11px] text-[var(--app-text-muted)]">Top 5 AirDNA</span>
                      </div>
                      <div className="h-52 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={marketsByRank} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="var(--app-border)" vertical={false} />
                            <XAxis dataKey="name" tick={{ fill: 'var(--app-text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                            <YAxis tick={{ fill: 'var(--app-text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${v / 1000}k`} />
                            <Tooltip
                              cursor={{ fill: 'var(--app-hover)' }}
                              content={
                                <ChartTooltip
                                  formatter={(payload: any[]) => {
                                    const m: AirbnbMarket = payload[0]?.payload
                                    return (
                                      <div className="space-y-1 text-[11px] tabular-nums">
                                        <div className="flex justify-between gap-4">
                                          <span className="text-[var(--app-text-muted)]">Ingreso/año</span>
                                          <span className="font-semibold">${m.annualRevenue.toLocaleString()} ({m.revenueYoY})</span>
                                        </div>
                                        <div className="flex justify-between gap-4">
                                          <span className="text-[var(--app-text-muted)]">Activos / Purga</span>
                                          <span>{m.activeListings} (-{m.supplyDropPct}%)</span>
                                        </div>
                                        <div className="flex justify-between gap-4">
                                          <span className="text-[var(--app-text-muted)]">ADR</span>
                                          <span>{m.adrLabel}</span>
                                        </div>
                                      </div>
                                    )
                                  }}
                                />
                              }
                            />
                            <Bar dataKey="annualRevenue" radius={[4, 4, 0, 0]} maxBarSize={36}>
                              {marketsByRank.map((m) => (
                                <Cell
                                  key={m.id}
                                  fill={m.rank <= 2 ? '#7c3aed' : 'var(--app-border-strong)'}
                                  className="cursor-pointer"
                                  onClick={() => setNav(`market:${m.id}`)}
                                />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <BudgetDonut
                      title="Anuncios activos"
                      className="mx-auto lg:mx-0"
                      formatValue={(n) => n.toLocaleString('en-US')}
                      cats={marketsByRank.map((m, idx) => ({
                        name: m.name,
                        amount: m.activeListings,
                        hue: ['#3d7bff', '#c86ff0', '#ffb224', '#34c759', '#38bdf8'][idx % 5]
                      }))}
                    />
                  </section>

                  {/* Seasonality AreaChart (full width) */}
                  <section className={`${CLEAN_CARD_CLASS} p-4 sm:p-5 space-y-3`} style={PRISM_CARD_STYLE}>
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-75"
                        style={PRISM_RIM_STYLE}
                      />
                      <div className="flex items-baseline justify-between">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                          Estacionalidad (Índice 0–100)
                        </h3>
                        <span className="text-[11px] text-[var(--app-text-muted)]">Ene – Dic</span>
                      </div>
                      <div className="h-52 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={study.monthlySeasonality} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                            <defs>
                              <linearGradient id="seasonFill" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#7c3aed" stopOpacity={0.35} />
                                <stop offset="95%" stopColor="#7c3aed" stopOpacity={0.0} />
                              </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="var(--app-border)" vertical={false} />
                            <XAxis dataKey="month" tick={{ fill: 'var(--app-text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                            <YAxis domain={[0, 100]} tick={{ fill: 'var(--app-text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                            <Tooltip
                              content={
                                <ChartTooltip
                                  formatter={(payload: any[]) => {
                                    const pt = payload[0]?.payload
                                    return (
                                      <div className="space-y-1 text-[11px]">
                                        <div className="font-semibold text-[var(--app-accent)]">
                                          Índice {pt.score}/100 · Temporada {pt.tier}
                                        </div>
                                        <div className="text-[var(--app-text-secondary)] leading-snug">{pt.info}</div>
                                      </div>
                                    )
                                  }}
                                />
                              }
                            />
                            <Area
                              type="monotone"
                              dataKey="score"
                              stroke="#8b5cf6"
                              strokeWidth={2}
                              fill="url(#seasonFill)"
                              activeDot={{ r: 4, fill: '#a78bfa', stroke: 'var(--app-bg-primary)', strokeWidth: 2 }}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                  </section>
                </>
              ) : (
                <>
                  {/* Comparativa Top 5 Table (single source of truth, no duplicate card grid) */}
                  <section className="space-y-2.5">
                    <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                      Comparativa Top 5
                    </h2>
                    <div className={GRID_WRAP_CLASS}>
                      <table className="w-full border-collapse text-xs min-w-[700px]">
                        <thead>
                          <tr className={GRID_HEAD_ROW_CLASS}>
                            <th scope="col" className={GRID_TH_CLASS}>
                              <ThLabel icon={<Buildings size={13} />}>Ciudad</ThLabel>
                            </th>
                            <th scope="col" className={GRID_TH_CLASS}>
                              <ThLabel icon={<Tag size={13} />}>Prioridad</ThLabel>
                            </th>
                            <th scope="col" className={`${GRID_TH_CLASS} text-right`}>
                              <ThLabel icon={<CurrencyDollar size={13} />} align="right">Ingreso / año</ThLabel>
                            </th>
                            <th scope="col" className={`${GRID_TH_CLASS} text-right`}>
                              <ThLabel icon={<HouseLine size={13} />} align="right">Activos</ThLabel>
                            </th>
                            <th scope="col" className={`${GRID_TH_CLASS} text-right`}>
                              <ThLabel icon={<TrendDown size={13} />} align="right">Purga 1a</ThLabel>
                            </th>
                            <th scope="col" className={`${GRID_TH_CLASS} text-right`}>
                              <ThLabel icon={<Star size={13} />} align="right">Nota</ThLabel>
                            </th>
                            <th scope="col" className={GRID_TH_CLASS}>
                              <ThLabel icon={<ChartBar size={13} />}>Top 25%</ThLabel>
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {marketsByRank.map((m) => (
                            <tr
                              key={m.id}
                              onClick={() => setNav(`market:${m.id}`)}
                              className="group hover:bg-[var(--app-hover)] cursor-pointer transition-colors last:[&>th]:border-b-0 last:[&>td]:border-b-0"
                            >
                              <th scope="row" className={`${GRID_TD_CLASS} text-left font-medium text-[var(--app-text-primary)] whitespace-nowrap`}>
                                <span className="inline-flex items-center gap-2.5">
                                  <EntityBadge label={m.name} tone={m.priorityTone} />
                                  <span className="group-hover:text-[var(--app-accent)] transition-colors">{m.name}</span>
                                </span>
                              </th>
                              <td className={`${GRID_TD_CLASS} whitespace-nowrap`}>
                                <div className="inline-flex items-center gap-1.5">
                                  <Pill tone={m.priorityTone}>{m.priority}</Pill>
                                  <Pill tone={m.revenueYoYPositive ? 'success' : 'rose'}>{m.revenueYoY}</Pill>
                                </div>
                              </td>
                              <td className={`${GRID_TD_CLASS} text-right tabular-nums font-semibold text-[var(--app-text-primary)] whitespace-nowrap`}>
                                ${m.annualRevenue.toLocaleString()}
                              </td>
                              <td className={`${GRID_TD_CLASS} text-right tabular-nums text-[var(--app-text-primary)]`}>
                                {m.activeListings.toLocaleString()}
                              </td>
                              <td className={`${GRID_TD_CLASS} text-right tabular-nums whitespace-nowrap`}>
                                <Pill tone="warning">-{m.supplyDropPct}%</Pill>
                              </td>
                              <td className={`${GRID_TD_CLASS} text-right tabular-nums font-medium text-[var(--app-text-primary)]`}>
                                {m.score}
                              </td>
                              <td className={`${GRID_TD_CLASS} text-[var(--app-text-secondary)] whitespace-nowrap`}>
                                {m.top25Range}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  {/* Ventajas y riesgos por mercado */}
                  <section className="space-y-3">
                    <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                      Ventajas y riesgos por mercado
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {marketsByRank.map((m) => (
                        <Card key={m.id} interactive>
                          <CardHeader
                            icon={<EntityBadge label={m.name} tone={m.priorityTone} />}
                            title={
                              <button type="button" onClick={() => setNav(`market:${m.id}`)}>
                                {m.name}{' '}
                                <span className="font-normal text-[var(--app-text-muted)]">· {m.subname}</span>
                              </button>
                            }
                            action={
                              <span className="text-[12px] font-semibold tabular-nums text-[var(--app-text-primary)] whitespace-nowrap">
                                {m.score}/100
                              </span>
                            }
                          />
                          <CardContent className="pl-7 space-y-2 text-[12.5px] leading-relaxed text-[var(--app-text-secondary)]">
                            <div className="flex items-start gap-2">
                              <TrendUp size={14} className="text-emerald-400 shrink-0 mt-0.5" />
                              <span>
                                <strong className="font-medium text-[var(--app-text-primary)]">Ventaja: </strong>
                                {m.advantages || m.idealOffer}
                              </span>
                            </div>
                            <div className="flex items-start gap-2">
                              <Warning size={14} className="text-amber-400 shrink-0 mt-0.5" />
                              <span>
                                <strong className="font-medium text-[var(--app-text-primary)]">Riesgo: </strong>
                                {m.operationalRisk}
                              </span>
                            </div>
                          </CardContent>
                          <CardFooter className="mt-auto">
                            <Pill tone={m.priorityTone}>{m.priority}</Pill>
                            <Pill tone={m.revenueYoYPositive ? 'success' : 'rose'}>{m.revenueYoY}</Pill>
                            <span className="ml-auto inline-flex items-center gap-1 tabular-nums">
                              <Users size={13} />
                              <strong className="font-medium text-[var(--app-text-primary)]">{m.leadsActive}</strong>
                              <span>{m.leadsActive === 1 ? 'lead' : 'leads'}</span>
                            </span>
                          </CardFooter>
                        </Card>
                      ))}
                    </div>
                  </section>
                </>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* VIEW 2: CITY DEEP-DIVE (AirDNA style)                          */}
          {/* ============================================================== */}
          {activeCity && (
            <div className="space-y-6">
              {/* Centered Editorial City Header (emoji on top, title & subtitle centered below) */}
              <header className="flex flex-col items-center text-center space-y-2 pb-5 border-b border-[var(--app-divider)]">
                {getMarketIconSrc(activeCity.id) && (
                  <img
                    src={getMarketIconSrc(activeCity.id)!}
                    alt={activeCity.name}
                    className="w-14 h-14 object-contain shrink-0 select-none"
                  />
                )}
                <div className="min-w-0 space-y-1">
                  <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--app-text-primary)]">
                    {activeCity.name}
                  </h1>
                  <p className="text-xs text-[var(--app-text-secondary)]">
                    {activeCity.region} · {activeCity.subname} · {activeCity.priority} · Nota {activeCity.score}/100
                  </p>
                </div>
              </header>

              {/* Prism Glass City Metrics Strip */}
              <div
                className={`${CLEAN_CARD_CLASS} p-4 sm:p-5 grid grid-cols-2 sm:grid-cols-4 gap-y-4 sm:gap-y-0 sm:divide-x sm:divide-[var(--app-border)]`}
                style={PRISM_CARD_STYLE}
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-80"
                  style={PRISM_RIM_STYLE}
                />
                <div className="sm:pr-5">
                  <div className="text-xs text-[var(--app-text-secondary)]">Ingreso anual</div>
                  <div className="text-2xl font-semibold tabular-nums mt-1 text-[var(--app-text-primary)]">
                    ${activeCity.annualRevenue.toLocaleString()}
                  </div>
                  <div className={`text-xs font-medium tabular-nums mt-1 ${activeCity.revenueYoYPositive ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {activeCity.revenueYoY} YoY
                  </div>
                </div>
                <div className="sm:px-5">
                  <div className="text-xs text-[var(--app-text-secondary)]">Activos / Purga</div>
                  <div className="text-2xl font-semibold tabular-nums mt-1 text-[var(--app-text-primary)]">
                    {activeCity.activeListings.toLocaleString()}
                  </div>
                  <div className="text-xs font-medium text-amber-400 tabular-nums mt-1">-{activeCity.supplyDropPct}% en 1 año</div>
                </div>
                <div className="sm:px-5">
                  <div className="text-xs text-[var(--app-text-secondary)]">ADR / Top 25%</div>
                  <div className="text-2xl font-semibold tabular-nums mt-1 text-[var(--app-text-primary)] truncate" title={activeCity.adrLabel}>
                    {activeCity.adrLabel.replace(' USD', '')}
                  </div>
                  <div className="text-xs text-[var(--app-text-secondary)] truncate mt-1">{activeCity.top25Range}</div>
                </div>
                <div className="sm:pl-5">
                  <div className="text-xs text-[var(--app-text-secondary)]">Ocupación / Leads</div>
                  <div className="text-2xl font-semibold tabular-nums mt-1 text-[var(--app-text-primary)]">{activeCity.leadsActive}</div>
                  <div className="text-xs text-[var(--app-text-secondary)] truncate mt-1">leads · {activeCity.occupancyLabel}</div>
                </div>
              </div>

              {/* City Section Tabs — Centered Seven Note Segmented Prism Pill */}
              <div className="flex justify-center pb-1">
                <div
                  role="tablist"
                  aria-label="Secciones de la ciudad"
                  className="inline-flex items-center p-1 rounded-full bg-[var(--app-bg-overlay)]/85 backdrop-blur-md border border-[var(--app-border-strong)]"
                  style={PRISM_PILL_CONTAINER_STYLE}
                >
                  {(
                    [
                      ['resumen', 'Resumen'],
                      ...(activeCitySubmarkets.length > 0 ? [['barrios', `Barrios (${activeCitySubmarkets.length})`]] : []),
                      ['alojamientos', `Alojamientos (${activeCityListings.length})`]
                    ] as ['resumen' | 'barrios' | 'alojamientos', string][]
                  ).map(([tabKey, tabLabel]) => (
                    <button
                      key={tabKey}
                      type="button"
                      role="tab"
                      aria-selected={cityTab === tabKey}
                      onClick={() => setCityTab(tabKey)}
                      className={`h-7 px-3.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                        cityTab === tabKey
                          ? 'text-white shadow-sm'
                          : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
                      }`}
                      style={
                        cityTab === tabKey
                          ? { background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }
                          : undefined
                      }
                    >
                      {tabLabel}
                    </button>
                  ))}
                </div>
              </div>

              {cityTab === 'resumen' && (
                <div className="space-y-5">
                  {/* Operational Specs in Obsidian Prism Glass Cards */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div
                      className={`${CLEAN_CARD_CLASS} p-5 space-y-2.5`}
                      style={PRISM_CARD_STYLE}
                    >
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-70"
                        style={PRISM_RIM_STYLE}
                      />
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-lg bg-[var(--app-accent)]/15 text-[var(--app-accent)] inline-flex items-center justify-center shrink-0">
                          <Users size={13} weight="fill" />
                        </span>
                        <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                          Huésped y estadía
                        </h2>
                      </div>
                      <div className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full bg-[var(--app-bg-primary)]/60 border border-[var(--app-border)] text-[var(--app-text-primary)]">
                        <Clock size={12} className="text-[var(--app-accent)]" />
                        <span>{activeCity.stayLength} · {activeCity.bookingWindow}</span>
                      </div>
                      <p className="text-sm leading-relaxed text-[var(--app-text-secondary)]">
                        {activeCity.guestProfile}
                      </p>
                    </div>

                    <div
                      className={`${CLEAN_CARD_CLASS} p-5 space-y-2.5`}
                      style={PRISM_CARD_STYLE}
                    >
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-70"
                        style={PRISM_RIM_STYLE}
                      />
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-lg bg-[var(--app-accent)]/15 text-[var(--app-accent)] inline-flex items-center justify-center shrink-0">
                          <Sparkle size={13} weight="fill" />
                        </span>
                        <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                          Oferta sugerida
                        </h2>
                      </div>
                      <p className="text-sm leading-relaxed text-[var(--app-text-secondary)]">
                        {activeCity.idealOffer}
                      </p>
                    </div>

                    <div
                      className={`${CLEAN_CARD_CLASS} p-5 space-y-2.5`}
                      style={PRISM_CARD_STYLE}
                    >
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-70"
                        style={PRISM_RIM_STYLE}
                      />
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-400 inline-flex items-center justify-center shrink-0">
                          <TrendUp size={13} weight="bold" />
                        </span>
                        <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                          Ventaja del mercado
                        </h2>
                      </div>
                      <p className="text-sm leading-relaxed text-[var(--app-text-secondary)]">
                        {activeCity.advantages || activeCity.activeNote}
                      </p>
                    </div>

                    <div
                      className={`${CLEAN_CARD_CLASS} p-5 space-y-2.5`}
                      style={PRISM_CARD_STYLE}
                    >
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-70"
                        style={PRISM_RIM_STYLE}
                      />
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-lg bg-amber-500/15 text-amber-400 inline-flex items-center justify-center shrink-0">
                          <Warning size={13} weight="fill" />
                        </span>
                        <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                          Riesgo principal
                        </h2>
                      </div>
                      <p className="text-sm leading-relaxed text-[var(--app-text-secondary)]">
                        {activeCity.operationalRisk}
                      </p>
                    </div>
                  </div>

                  {/* Amenity Premiums Chart for this city */}
                  {activeCityPremiums.length > 0 && (
                    <section
                      className={`${CLEAN_CARD_CLASS} p-5 space-y-3`}
                      style={PRISM_CARD_STYLE}
                    >
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-75"
                        style={PRISM_RIM_STYLE}
                      />
                      <div className="flex items-baseline justify-between gap-2 flex-wrap">
                        <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                          Prima por comodidades (USD / noche)
                        </h2>
                        <span className="text-xs text-[var(--app-text-secondary)]">
                          {activeCityPremiums.length} referencias comparables
                        </span>
                      </div>
                      <div className="w-full" style={{ height: Math.max(160, activeCityPremiums.length * 48) }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={activeCityPremiums} layout="vertical" margin={{ top: 0, right: 28, left: 10, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="var(--app-border)" horizontal={false} />
                            <XAxis type="number" tick={{ fill: 'var(--app-text-secondary)', fontSize: 12 }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${v}`} />
                            <YAxis type="category" dataKey="label" width={250} tick={{ fill: 'var(--app-text-primary)', fontSize: 12 }} axisLine={false} tickLine={false} />
                            <Tooltip
                              cursor={{ fill: 'var(--app-hover)' }}
                              content={
                                <ChartTooltip
                                  formatter={(payload: any[]) => {
                                    const item = payload[0]?.payload
                                    return (
                                      <div className="space-y-1 text-xs">
                                        <div className="font-semibold text-[var(--app-text-primary)]">
                                          ${item.premiumAdr}/noche · {item.premiumPctLabel}
                                        </div>
                                        <div className="text-[var(--app-text-secondary)] tabular-nums">
                                          Base ref.: ${item.baseAdr}/noche
                                        </div>
                                        <div className="text-[var(--app-text-primary)]/90 leading-snug">{item.detail}</div>
                                      </div>
                                    )
                                  }}
                                />
                              }
                            />
                            <Bar dataKey="premiumAdr" name="USD / noche" radius={[0, 4, 4, 0]} maxBarSize={24}>
                              {activeCityPremiums.map((item) => (
                                <Cell
                                  key={item.id}
                                  fill={item.tone === 'success' ? '#10b981' : item.tone === 'accent' ? '#7c3aed' : 'var(--app-border-strong)'}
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

              {/* Submarkets Tab */}
              {cityTab === 'barrios' && activeCitySubmarkets.length > 0 && (
                <section className="space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {activeCitySubmarkets.map((s) => {
                      const gap = computeAdrGap(s, activeCity.adrNumeric)
                      return (
                        <Card
                          key={s.id}
                          className={s.status === 'excluido' ? 'opacity-75' : undefined}
                        >
                          <CardHeader
                            icon={<MapPin size={16} weight="duotone" />}
                            title={s.name}
                            description={`${s.propertyTypes}. ${s.guestProfile}`}
                            action={
                              <span className="text-[13px] font-semibold tabular-nums text-emerald-400 whitespace-nowrap">
                                {s.targetAdrRange.replace(' USD/noche', '')}
                                <span className="font-normal text-[var(--app-text-muted)] ml-1">/noche</span>
                              </span>
                            }
                          />

                          {(s.operationalRisk || s.autonomyNote) && (
                            <CardContent className="pl-7 space-y-1.5 text-[12.5px] leading-relaxed text-[var(--app-text-secondary)]">
                              {s.operationalRisk && (
                                <div className="flex items-start gap-2">
                                  <Warning size={14} className="text-amber-400 shrink-0 mt-0.5" />
                                  <span>
                                    <strong className="font-medium text-[var(--app-text-primary)]">Riesgo: </strong>
                                    {s.operationalRisk}
                                  </span>
                                </div>
                              )}
                              {s.autonomyNote && (
                                <div className="flex items-start gap-2">
                                  <Lightning size={14} className="text-emerald-400 shrink-0 mt-0.5" />
                                  <span>
                                    <strong className="font-medium text-[var(--app-text-primary)]">Autonomía: </strong>
                                    {s.autonomyNote}
                                  </span>
                                </div>
                              )}
                            </CardContent>
                          )}

                          <CardFooter className="mt-auto">
                            {s.riskLevel && <Pill tone={riskTone(s.riskLevel)}>{riskLabel(s.riskLevel)}</Pill>}
                            {s.status === 'observacion' && <Pill tone="warning">En observación</Pill>}
                            {s.status === 'excluido' && <Pill tone="rose">Excluido</Pill>}
                            {gap && (
                              <span className="tabular-nums">
                                Media ${gap.avg} · {gap.multText} ({gap.gapText})
                              </span>
                            )}
                            <span className="ml-auto inline-flex items-center gap-1 tabular-nums">
                              <Users size={13} />
                              <strong className="font-medium text-[var(--app-text-primary)]">{s.activeLeads}</strong>
                              <span>{s.activeLeads === 1 ? 'lead' : 'leads'}</span>
                            </span>
                          </CardFooter>
                        </Card>
                      )
                    })}
                  </div>
                </section>
              )}

              {/* Top Listings Tab */}
              {cityTab === 'alojamientos' && (
              <section className="space-y-3">
                <div className={GRID_WRAP_CLASS}>
                  <table className="w-full border-collapse text-[13px] min-w-[620px]">
                    <thead>
                      <tr className={GRID_HEAD_ROW_CLASS}>
                        <th scope="col" className={GRID_TH_CLASS}>
                          <ThLabel icon={<HouseLine size={13} />}>Alojamiento</ThLabel>
                        </th>
                        <th scope="col" className={GRID_TH_CLASS}>
                          <ThLabel icon={<Tag size={13} />}>Destaca</ThLabel>
                        </th>
                        <th scope="col" className={`${GRID_TH_CLASS} text-right`}>
                          <ThLabel icon={<Bed size={13} />} align="right">Hab.</ThLabel>
                        </th>
                        <th scope="col" className={`${GRID_TH_CLASS} text-right`}>
                          <ThLabel icon={<Users size={13} />} align="right">Pers.</ThLabel>
                        </th>
                        <th scope="col" className={`${GRID_TH_CLASS} text-right`}>
                          <ThLabel icon={<Star size={13} />} align="right">Nota</ThLabel>
                        </th>
                        <th scope="col" className={`${GRID_TH_CLASS} text-right`}>
                          <ThLabel icon={<CurrencyDollar size={13} />} align="right">USD / noche</ThLabel>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeCityListings.map((l) => (
                        <tr key={l.id} className="hover:bg-[var(--app-hover)] transition-colors last:[&>th]:border-b-0 last:[&>td]:border-b-0">
                          <th scope="row" className={`${GRID_TD_CLASS} text-left font-medium text-[var(--app-text-primary)]`}>
                            <span>{l.name}</span>
                          </th>
                          <td className={`${GRID_TD_CLASS} whitespace-nowrap`}>
                            <Pill tone={l.tone}>{l.feat}</Pill>
                          </td>
                          <td className={`${GRID_TD_CLASS} text-right tabular-nums text-[var(--app-text-primary)]`}>{l.beds}</td>
                          <td className={`${GRID_TD_CLASS} text-right tabular-nums text-[var(--app-text-primary)]`}>{l.guests}</td>
                          <td className={`${GRID_TD_CLASS} text-right tabular-nums text-[var(--app-text-secondary)]`}>
                            {l.rating > 0 ? l.rating.toFixed(1) : '—'}
                          </td>
                          <td className={`${GRID_TD_CLASS} text-right tabular-nums font-semibold text-[var(--app-text-primary)]`}>${Math.round(l.adr)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* VIEW: SUBMERCADOS Y COMODIDADES                                */}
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
                <section className="space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-[var(--app-border)]">
                    <div>
                      <h1 className="text-base font-semibold">Submercados y barrios</h1>
                      <p className="text-xs text-[var(--app-text-muted)]">
                        Brecha frente a tarifa promedio real, riesgo operativo y autonomía energética por zona
                      </p>
                    </div>
                    <div
                      className="inline-flex flex-wrap items-center p-1 rounded-full bg-[var(--app-bg-overlay)]/85 backdrop-blur-md border border-[var(--app-border-strong)] gap-0.5"
                      style={PRISM_PILL_CONTAINER_STYLE}
                    >
                      {['Todos', ...Array.from(new Set(study.submarkets.map((s) => s.marketName)))].map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setSubmarketFilter(opt)}
                          className={`h-7 px-3 rounded-full text-xs cursor-pointer transition-all ${
                            submarketFilter === opt
                              ? 'text-white font-medium shadow-sm'
                              : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                          }`}
                          style={
                            submarketFilter === opt
                              ? { background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }
                              : undefined
                          }
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {filteredSubmarkets.map((s) => {
                      const gap = computeAdrGap(s, marketAvgById.get(s.marketId))
                      return (
                        <Card
                          key={s.id}
                          className={s.status === 'excluido' ? 'opacity-75' : undefined}
                        >
                          <CardHeader
                            icon={<MapPin size={16} weight="duotone" />}
                            title={
                              <span>
                                {s.name}{' '}
                                <span className="font-normal text-[var(--app-text-muted)]">· {s.marketName}</span>
                              </span>
                            }
                            description={`${s.propertyTypes}. ${s.bookingDynamics}`}
                            action={
                              <span className="text-[13px] font-semibold tabular-nums text-emerald-400 whitespace-nowrap">
                                {s.targetAdrRange.replace(' USD/noche', '')}
                                <span className="font-normal text-[var(--app-text-muted)] ml-1">/noche</span>
                              </span>
                            }
                          />

                          {(s.operationalRisk || s.autonomyNote) && (
                            <CardContent className="pl-7 space-y-1.5 text-[12.5px] leading-relaxed text-[var(--app-text-secondary)]">
                              {s.operationalRisk && (
                                <div className="flex items-start gap-2">
                                  <Warning size={14} className="text-amber-400 shrink-0 mt-0.5" />
                                  <span>
                                    <strong className="font-medium text-[var(--app-text-primary)]">Riesgo: </strong>
                                    {s.operationalRisk}
                                  </span>
                                </div>
                              )}
                              {s.autonomyNote && (
                                <div className="flex items-start gap-2">
                                  <Lightning size={14} className="text-emerald-400 shrink-0 mt-0.5" />
                                  <span>
                                    <strong className="font-medium text-[var(--app-text-primary)]">Autonomía: </strong>
                                    {s.autonomyNote}
                                  </span>
                                </div>
                              )}
                            </CardContent>
                          )}

                          <CardFooter className="mt-auto">
                            {s.riskLevel && <Pill tone={riskTone(s.riskLevel)}>{riskLabel(s.riskLevel)}</Pill>}
                            {s.status === 'observacion' && <Pill tone="warning">Observación</Pill>}
                            {s.status === 'excluido' && <Pill tone="rose">Excluido</Pill>}
                            {gap && (
                              <span className="tabular-nums">
                                {s.avgAdrLabel || 'Media'} ${gap.avg} · {gap.multText} ({gap.gapText})
                              </span>
                            )}
                            <span className="ml-auto inline-flex items-center gap-1 tabular-nums">
                              <Users size={13} />
                              <strong className="font-medium text-[var(--app-text-primary)]">{s.activeLeads}</strong>
                              <span>{s.activeLeads === 1 ? 'lead' : 'leads'}</span>
                            </span>
                          </CardFooter>
                        </Card>
                      )
                    })}
                  </div>
                  {study.submarketsFootnote && (
                    <p className="text-xs text-[var(--app-text-secondary)] pt-1">{study.submarketsFootnote}</p>
                  )}
                </section>

                <section className="space-y-4 pt-3 border-t border-[var(--app-border)]">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-1.5">
                      <Lightning size={15} className="text-emerald-500" weight="duotone" />
                      <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                        Prima por comodidades — {submarketFilter === 'Todos' ? '5 mercados' : submarketFilter} (USD / noche)
                      </h2>
                    </div>
                    <span className="text-[11px] text-[var(--app-text-muted)]">
                      {filteredPremiums.length} referencias comparables
                    </span>
                  </div>

                  <div className="w-full" style={{ height: Math.max(200, filteredPremiums.length * 36) }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={filteredPremiums} layout="vertical" margin={{ top: 0, right: 28, left: 10, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--app-border)" horizontal={false} />
                        <XAxis type="number" tick={{ fill: 'var(--app-text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${v}`} />
                        <YAxis
                          type="category"
                          dataKey="label"
                          width={260}
                          tick={{ fill: 'var(--app-text-secondary)', fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          cursor={{ fill: 'var(--app-hover)' }}
                          content={
                            <ChartTooltip
                              formatter={(payload: any[]) => {
                                const item = payload[0]?.payload
                                return (
                                  <div className="space-y-1 text-[11px]">
                                    <div className="font-semibold text-[var(--app-text-primary)]">
                                      {item.marketName}: ${item.premiumAdr}/noche ({item.premiumPctLabel})
                                    </div>
                                    <div className="text-[var(--app-text-muted)] tabular-nums">
                                      Base ref.: ${item.baseAdr}/noche
                                    </div>
                                    <div className="text-[var(--app-text-secondary)] leading-snug">{item.detail}</div>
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
                              fill={item.tone === 'success' ? '#10b981' : item.tone === 'accent' ? '#7c3aed' : 'var(--app-border-strong)'}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className={GRID_WRAP_CLASS}>
                    <table className="w-full border-collapse text-xs min-w-[700px]">
                      <thead>
                        <tr className={GRID_HEAD_ROW_CLASS}>
                          <th scope="col" className={GRID_TH_CLASS}>
                            <ThLabel icon={<Buildings size={13} />}>Mercado</ThLabel>
                          </th>
                          <th scope="col" className={GRID_TH_CLASS}>
                            <ThLabel icon={<Lightning size={13} />}>Configuración</ThLabel>
                          </th>
                          <th scope="col" className={`${GRID_TH_CLASS} text-right`}>
                            <ThLabel icon={<CurrencyDollar size={13} />} align="right">Base</ThLabel>
                          </th>
                          <th scope="col" className={`${GRID_TH_CLASS} text-right`}>
                            <ThLabel icon={<CurrencyDollar size={13} />} align="right">Tarifa</ThLabel>
                          </th>
                          <th scope="col" className={GRID_TH_CLASS}>
                            <ThLabel icon={<Tag size={13} />}>Prima</ThLabel>
                          </th>
                          <th scope="col" className={GRID_TH_CLASS}>
                            <ThLabel icon={<Sparkle size={13} />}>Evidencia</ThLabel>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredPremiums.map((item) => (
                          <tr key={item.id} className="hover:bg-[var(--app-hover)] transition-colors last:[&>th]:border-b-0 last:[&>td]:border-b-0">
                            <th scope="row" className={`${GRID_TD_CLASS} text-left font-medium text-[var(--app-text-primary)] whitespace-nowrap`}>
                              {item.marketName}
                            </th>
                            <td className={`${GRID_TD_CLASS} text-[var(--app-text-primary)]`}>{item.label}</td>
                            <td className={`${GRID_TD_CLASS} text-right tabular-nums text-[var(--app-text-muted)]`}>${item.baseAdr}</td>
                            <td className={`${GRID_TD_CLASS} text-right tabular-nums font-semibold text-[var(--app-text-primary)]`}>${item.premiumAdr}</td>
                            <td className={`${GRID_TD_CLASS} whitespace-nowrap`}>
                              <Pill tone={item.tone}>{item.premiumPctLabel}</Pill>
                            </td>
                            <td className={`${GRID_TD_CLASS} text-[var(--app-text-secondary)] max-w-[260px] leading-snug`}>
                              {item.detail}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            )
          })()}

          {/* ============================================================== */}
          {/* VIEW 3: COMPARADOR                                             */}
          {/* ============================================================== */}
          {nav === 'compare' && (
            <div className="space-y-8">
              <div className="flex items-center justify-between flex-wrap gap-3 pb-4 border-b border-[var(--app-border)]">
                <h1 className="text-base font-semibold">Comparador directo</h1>
                <div className="flex items-center gap-2">
                  <select
                    aria-label="Mercado 1"
                    value={compareLeftId}
                    onChange={(e) => setCompareLeftId(e.target.value)}
                    className="h-8 px-3 rounded-full border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)]/85 backdrop-blur-md text-xs outline-none focus:border-[var(--app-accent)]"
                  >
                    {marketsByRank.map((m) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                  <span className="text-xs text-[var(--app-text-muted)]">vs</span>
                  <select
                    aria-label="Mercado 2"
                    value={compareRightId}
                    onChange={(e) => setCompareRightId(e.target.value)}
                    className="h-8 px-3 rounded-full border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)]/85 backdrop-blur-md text-xs outline-none focus:border-[var(--app-accent)]"
                  >
                    {marketsByRank.map((m) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {compareLeft && compareRight && (
                <>
                  {/* Head-to-head visual winner strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {[
                      {
                        label: 'Ingreso anual',
                        leftVal: compareLeft.annualRevenue,
                        rightVal: compareRight.annualRevenue,
                        fmt: (v: number) => `$${v.toLocaleString()}`
                      },
                      {
                        label: 'Nota AirDNA',
                        leftVal: compareLeft.score,
                        rightVal: compareRight.score,
                        fmt: (v: number) => `${v}/100`
                      },
                      {
                        label: 'Estabilidad oferta',
                        leftVal: Number((100 - compareLeft.supplyDropPct).toFixed(1)),
                        rightVal: Number((100 - compareRight.supplyDropPct).toFixed(1)),
                        fmt: (v: number) => `${v}%`
                      }
                    ].map((stat) => {
                      const leftWins = stat.leftVal >= stat.rightVal
                      const total = stat.leftVal + stat.rightVal || 1
                      const leftPct = Math.round((stat.leftVal / total) * 100)
                      return (
                        <div
                          key={stat.label}
                          className={`${CLEAN_CARD_CLASS} px-4 py-3.5 space-y-2`}
                          style={PRISM_CARD_STYLE}
                        >
                          <div className="text-[10px] uppercase tracking-wider text-[var(--app-text-muted)] font-medium">
                            {stat.label}
                          </div>
                          <div className="flex items-baseline justify-between gap-2 text-xs tabular-nums">
                            <span className={leftWins ? 'font-semibold text-[var(--app-text-primary)]' : 'text-[var(--app-text-muted)]'}>
                              {compareLeft.name} · {stat.fmt(stat.leftVal)}
                            </span>
                            <span className={!leftWins ? 'font-semibold text-[var(--app-text-primary)]' : 'text-[var(--app-text-muted)]'}>
                              {stat.fmt(stat.rightVal)} · {compareRight.name}
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-[var(--app-bg-tertiary)] gap-px">
                            <div
                              className="h-full transition-all"
                              style={{ width: `${leftPct}%`, background: leftWins ? 'var(--app-accent)' : 'var(--app-border-strong)' }}
                            />
                            <div
                              className="h-full flex-1 transition-all"
                              style={{ background: !leftWins ? 'var(--app-accent)' : 'var(--app-border-strong)' }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <div className={GRID_WRAP_CLASS}>
                    <table className="w-full border-collapse text-xs min-w-[560px]">
                      <thead>
                        <tr className={GRID_HEAD_ROW_CLASS}>
                          <th scope="col" className={GRID_TH_CLASS}>
                            <ThLabel icon={<ChartBar size={13} />}>Métrica</ThLabel>
                          </th>
                          <th scope="col" className={`${GRID_TH_CLASS} text-[var(--app-text-primary)]`}>
                            <ThLabel icon={<Buildings size={13} />}>{compareLeft.name}</ThLabel>
                          </th>
                          <th scope="col" className={`${GRID_TH_CLASS} text-[var(--app-text-primary)]`}>
                            <ThLabel icon={<Buildings size={13} />}>{compareRight.name}</ThLabel>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {[
                          ['Ingreso anual / YoY', `$${compareLeft.annualRevenue.toLocaleString()} (${compareLeft.revenueYoY})`, `$${compareRight.annualRevenue.toLocaleString()} (${compareRight.revenueYoY})`],
                          ['Activos / Purga 1a', `${compareLeft.activeListings.toLocaleString()} (-${compareLeft.supplyDropPct}%)`, `${compareRight.activeListings.toLocaleString()} (-${compareRight.supplyDropPct}%)`],
                          ['ADR / Top 25%', `${compareLeft.adrLabel} · ${compareLeft.top25Range}`, `${compareRight.adrLabel} · ${compareRight.top25Range}`],
                          ['Ocupación / Estadía', `${compareLeft.occupancyLabel} · ${compareLeft.stayLength}`, `${compareRight.occupancyLabel} · ${compareRight.stayLength}`],
                          ['Leads A7RBNB', `${compareLeft.leadsActive} activos`, `${compareRight.leadsActive} activos`],
                          ['Oferta sugerida', compareLeft.idealOffer, compareRight.idealOffer]
                        ].map(([label, lv, rv]) => (
                          <tr key={label} className="hover:bg-[var(--app-hover)] transition-colors last:[&>th]:border-b-0 last:[&>td]:border-b-0">
                            <th scope="row" className={`${GRID_TD_CLASS} text-left font-medium text-[var(--app-text-secondary)] whitespace-nowrap`}>{label}</th>
                            <td className={`${GRID_TD_CLASS} text-[var(--app-text-primary)]`}>{lv}</td>
                            <td className={`${GRID_TD_CLASS} text-[var(--app-text-primary)]`}>{rv}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              <section className="space-y-2.5 pt-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                  Estructura interna: La Habana vs. Varadero
                </h2>
                <div className={GRID_WRAP_CLASS}>
                  <table className="w-full border-collapse text-xs min-w-[560px]">
                    <thead>
                      <tr className={GRID_HEAD_ROW_CLASS}>
                        <th scope="col" className={GRID_TH_CLASS}>
                          <ThLabel icon={<Tag size={13} />}>Dimensión</ThLabel>
                        </th>
                        <th scope="col" className={GRID_TH_CLASS}>
                          <ThLabel icon={<Buildings size={13} />}>La Habana</ThLabel>
                        </th>
                        <th scope="col" className={GRID_TH_CLASS}>
                          <ThLabel icon={<Buildings size={13} />}>Varadero</ThLabel>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {study.marketComparisons.map((row) => (
                        <tr key={row.id} className="hover:bg-[var(--app-hover)] transition-colors last:[&>th]:border-b-0 last:[&>td]:border-b-0">
                          <th scope="row" className={`${GRID_TD_CLASS} text-left font-medium text-[var(--app-text-secondary)] whitespace-nowrap`}>
                            {row.metric}
                          </th>
                          <td className={`${GRID_TD_CLASS} text-[var(--app-text-primary)]`}>{row.leftValue}</td>
                          <td className={`${GRID_TD_CLASS} text-[var(--app-text-primary)]`}>{row.rightValue}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* ============================================================== */}
          {/* VIEW 4: ALOJAMIENTOS LÍDERES (37)                              */}
          {/* ============================================================== */}
          {nav === 'listings' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--app-divider)]">
                <div className="flex flex-wrap items-center gap-2">
                  <div
                    className="inline-flex flex-wrap items-center p-1 rounded-full bg-[var(--app-bg-overlay)]/85 backdrop-blur-md border border-[var(--app-border-strong)] gap-0.5"
                    style={PRISM_PILL_CONTAINER_STYLE}
                  >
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
                          className={`h-7 px-3 rounded-full text-xs transition-all cursor-pointer tabular-nums ${
                            active
                              ? 'text-white font-medium shadow-sm'
                              : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                          }`}
                          style={
                            active
                              ? { background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }
                              : undefined
                          }
                        >
                          {mName} ({count})
                        </button>
                      )
                    })}
                  </div>
                  <span className="text-xs text-[var(--app-text-muted)] tabular-nums">
                    Prom: <strong className="text-[var(--app-text-primary)]">${avgFilteredAdr}/n</strong>
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative">
                    <MagnifyingGlass size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--app-text-muted)]" />
                    <input
                      type="search"
                      value={listingSearch}
                      onChange={(e) => setListingSearch(e.target.value)}
                      placeholder="Buscar..."
                      className="h-8 pl-8 pr-3 rounded-full border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)]/85 backdrop-blur-md text-xs w-44 focus:outline-none focus:border-[var(--app-accent)] transition"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsAddListingOpen(true)}
                    className="h-8 px-3.5 rounded-full text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer shadow-sm transition"
                    style={{ background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }}
                  >
                    <Plus size={13} weight="bold" />
                    Añadir
                  </button>
                </div>
              </div>

              <div className={GRID_WRAP_CLASS}>
                <table className="w-full border-collapse text-xs min-w-[740px]">
                  <thead>
                    <tr className={GRID_HEAD_ROW_CLASS}>
                      {(
                        [
                          ['name', 'Alojamiento', 'left', <HouseLine size={13} />],
                          ['market', 'Ciudad', 'left', <MapPin size={13} />],
                          ['feat', 'Destaca', 'left', <Tag size={13} />],
                          ['beds', 'Hab.', 'right', <Bed size={13} />],
                          ['guests', 'Pers.', 'right', <Users size={13} />],
                          ['rating', 'Nota', 'right', <Star size={13} />],
                          ['adr', 'USD / noche', 'right', <CurrencyDollar size={13} />]
                        ] as [keyof AirbnbTopListing, string, 'left' | 'right', React.ReactNode][]
                      ).map(([field, label, align]) => (
                        <th
                          key={field}
                          scope="col"
                          aria-sort={
                            listingSortField === field ? (listingSortAsc ? 'ascending' : 'descending') : undefined
                          }
                          className="p-0 text-[11px] font-medium text-[var(--app-text-muted)] border-b border-[var(--app-border)] whitespace-nowrap"
                        >
                          <button
                            type="button"
                            onClick={() => handleSortListings(field)}
                            className={`w-full py-2.5 px-3 inline-flex items-center gap-1 hover:text-[var(--app-text-primary)] cursor-pointer transition-colors ${
                              align === 'right' ? 'justify-end' : 'justify-start'
                            }`}
                          >
                            <span>{label}</span>
                            <SortIcon active={listingSortField === field} asc={listingSortAsc} />
                          </button>
                        </th>
                      ))}
                      <th scope="col" className={`${GRID_TH_CLASS} w-10`} aria-label="Acciones" />
                    </tr>
                  </thead>
                  <tbody>
                    {filteredListings.map((l) => (
                      <tr key={l.id} className="group hover:bg-[var(--app-hover)] transition-colors last:[&>th]:border-b-0 last:[&>td]:border-b-0">
                        <th scope="row" className={`${GRID_TD_CLASS} text-left font-medium text-[var(--app-text-primary)] whitespace-nowrap`}>
                          <span className="inline-flex items-center gap-2.5">
                            <EntityBadge label={l.name} tone={l.tone} />
                            <span>{l.name}</span>
                          </span>
                        </th>
                        <td className={`${GRID_TD_CLASS} text-[var(--app-text-secondary)] whitespace-nowrap`}>{l.market}</td>
                        <td className={`${GRID_TD_CLASS} whitespace-nowrap`}>
                          <Pill tone={l.tone}>{l.feat}</Pill>
                        </td>
                        <td className={`${GRID_TD_CLASS} text-right tabular-nums text-[var(--app-text-primary)]`}>{l.beds}</td>
                        <td className={`${GRID_TD_CLASS} text-right tabular-nums text-[var(--app-text-primary)]`}>{l.guests}</td>
                        <td className={`${GRID_TD_CLASS} text-right tabular-nums text-[var(--app-text-secondary)]`}>
                          {l.rating > 0 ? l.rating.toFixed(1) : '—'}
                        </td>
                        <td className={`${GRID_TD_CLASS} text-right tabular-nums font-semibold text-[var(--app-text-primary)]`}>${Math.round(l.adr)}</td>
                        <td className={`${GRID_TD_CLASS} px-2 text-center`}>
                          <button
                            type="button"
                            onClick={() => handleDeleteListing(l.id)}
                            aria-label={`Eliminar ${l.name}`}
                            className="p-1 rounded text-[var(--app-text-muted)] hover:text-rose-400 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 cursor-pointer transition-opacity"
                          >
                            <Trash size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* VIEW: OPORTUNIDADES Y ALERTAS DE CRECIMIENTO                   */}
          {/* ============================================================== */}
          {nav === 'opportunities' && (() => {
            const marketById = new Map(study.markets.map((m) => [m.id, m]))
            const growingMarkets = [...study.markets]
              .filter((m) => m.revenueYoYPositive)
              .sort((a, b) => (parseFloat(b.revenueYoY) || 0) - (parseFloat(a.revenueYoY) || 0))
            const topPurgeMarket = [...study.markets].sort((a, b) => b.supplyDropPct - a.supplyDropPct)[0]
            const zeroLeadMarkets = study.markets.filter((m) => m.leadsActive === 0)

            type OppTag = 'Crecimiento' | 'Sin leads' | 'Alta prima' | 'Revisar lead'
            interface OpportunityRow {
              id: string
              zone: string
              marketId: string
              marketName: string
              tag: OppTag
              tagTone: 'success' | 'accent' | 'info' | 'warning' | 'rose'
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
              let tagTone: OpportunityRow['tagTone'] = 'accent'
              let reason = s.adrGapNote || s.bookingDynamics
              let action = 'Priorizar captación con respaldo eléctrico confirmado.'

              if (s.status === 'excluido' || s.status === 'observacion') {
                tag = 'Revisar lead'
                tagTone = s.status === 'excluido' ? 'rose' : 'warning'
                reason =
                  s.status === 'excluido'
                    ? 'Prospecto ubicado fuera de la zona correcta; requiere reubicación en CRM.'
                    : s.adrGapNote || 'Zona en observación: exigir condición premium y autonomía antes de captar.'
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
                    : 'Ampliar cartera con casas con terraza/piscina y luz 24h.'
              } else if (s.activeLeads === 0 && multMax >= 2.2) {
                tag = 'Sin leads'
                tagTone = 'info'
                reason = `0 leads activos frente a un techo de hasta ${multMax.toFixed(1)}x la media ($${avg}/n).`
                action = 'Abrir prospección inicial (meta: 5–10 independientes).'
              } else if (multMax >= 3) {
                tag = 'Alta prima'
                tagTone = 'accent'
                reason = s.adrGapNote || `Potencial de hasta ${multMax.toFixed(1)}x sobre la tarifa promedio.`
                action = 'Ofrecer Vía A (Revenue Partner) si tiene energía 24h.'
              }

              // Simple transparent 0-100 opportunity score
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
                gapText: gap ? `${gap.gapText} (${gap.multText})` : s.targetAdrRange,
                multMax,
                riskLevel: s.riskLevel,
                activeLeads: s.activeLeads,
                reason,
                action,
                status: s.status
              }
            })

            const sortedRows = [...rows].sort((a, b) => b.score - a.score)
            const filteredRows =
              opportunityFilter === 'Todas'
                ? sortedRows
                : sortedRows.filter((r) => r.tag === opportunityFilter)

            const topGapRow = sortedRows.filter((r) => r.status === 'activo').sort((a, b) => b.multMax - a.multMax)[0]
            const untouchedActiveCount = study.submarkets.filter(
              (s) => s.status === 'activo' && s.activeLeads <= 1
            ).length

            const alerts = [
              ...growingMarkets.map((m) => ({
                id: `grow-${m.id}`,
                marketId: m.id,
                tone: 'success' as const,
                badge: `Crecimiento ${m.revenueYoY}`,
                title: `${m.name}: demanda en alza con menos competencia`,
                body: `Única plaza en expansión (${m.revenueYoY} YoY) tras salida de -${m.supplyDropPct}% de oferta. Quedan ${m.activeListings} anuncios activos y ${m.leadsActive} ${m.leadsActive === 1 ? 'lead' : 'leads'} en cartera.`,
                cta: 'Ver mercado'
              })),
              ...zeroLeadMarkets.slice(0, 1).map((m) => ({
                id: `zero-${m.id}`,
                marketId: m.id,
                tone: 'info' as const,
                badge: 'Hueco comercial',
                title: `${m.name}: #${m.rank} en ingresos y 0 leads activos`,
                body: `Promedia $${m.annualRevenue.toLocaleString()}/año y solo cayó -${m.supplyDropPct}% en oferta (el más estable del Top 5). Alta oportunidad en casas frente al mar y paneles solares.`,
                cta: 'Abrir ficha'
              })),
              {
                id: 'cleanup-leads',
                marketId: 'habana',
                tone: 'warning' as const,
                badge: 'Revisar pipeline',
                title: '2 prospectos sueltos requieren clasificación',
                body: 'Centro Habana tiene 1 lead en observación (riesgo alto) y Topes de Collantes tiene 1 lead guardado por error en la carpeta de Viñales (corresponde a Trinidad/Escambray).',
                cta: 'Ver submercados',
                target: 'submarkets' as NavTarget
              }
            ]

            return (
              <div className="space-y-6">
                <div className="flex items-start justify-between flex-wrap gap-3 pb-3 border-b border-[var(--app-border)]">
                  <div>
                    <h1 className="text-base font-semibold">Oportunidades y alertas de crecimiento</h1>
                    <p className="text-xs text-[var(--app-text-muted)]">
                      Señales calculadas automáticamente a partir de ingresos YoY, purga de oferta, brecha de tarifas y leads activos
                    </p>
                  </div>
                </div>

                {/* Prism Glass KPI Strip */}
                <div
                  className={`${CLEAN_CARD_CLASS} p-4 sm:p-5 grid grid-cols-2 sm:grid-cols-4 gap-y-4 sm:gap-y-0 sm:divide-x sm:divide-[var(--app-border)]`}
                  style={PRISM_CARD_STYLE}
                >
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-80"
                    style={PRISM_RIM_STYLE}
                  />
                  <div className="sm:pr-5">
                    <div className="text-[11px] text-[var(--app-text-muted)]">Alertas de crecimiento</div>
                    <div className="text-2xl font-semibold tabular-nums text-emerald-400 mt-0.5">
                      {growingMarkets.length}
                    </div>
                    <div className="text-[11px] text-[var(--app-text-secondary)] mt-0.5 truncate">
                      {growingMarkets.map((m) => `${m.name} ${m.revenueYoY}`).join(' · ') || 'Sin subidas'}
                    </div>
                  </div>
                  <div className="sm:px-5">
                    <div className="text-[11px] text-[var(--app-text-muted)]">Zonas sub-atendidas</div>
                    <div className="text-2xl font-semibold tabular-nums mt-0.5">
                      {untouchedActiveCount}
                    </div>
                    <div className="text-[11px] text-[var(--app-text-secondary)] mt-0.5">
                      Zonas activas con 0–1 lead
                    </div>
                  </div>
                  <div className="sm:px-5">
                    <div className="text-[11px] text-[var(--app-text-muted)]">Mayor purga de oferta</div>
                    <div className="text-2xl font-semibold tabular-nums text-amber-400 mt-0.5">
                      -{topPurgeMarket?.supplyDropPct ?? 0}%
                    </div>
                    <div className="text-[11px] text-[var(--app-text-secondary)] mt-0.5 truncate">
                      {topPurgeMarket?.name} · menos rivales
                    </div>
                  </div>
                  <div className="sm:pl-5">
                    <div className="text-[11px] text-[var(--app-text-muted)]">Mayor brecha ADR</div>
                    <div className="text-2xl font-semibold tabular-nums text-[var(--app-accent)] mt-0.5">
                      {topGapRow ? `${topGapRow.multMax.toFixed(1)}x` : '—'}
                    </div>
                    <div className="text-[11px] text-[var(--app-text-secondary)] mt-0.5 truncate">
                      {topGapRow ? topGapRow.zone : '—'}
                    </div>
                  </div>
                </div>

                {/* Alert Cards */}
                <section className="space-y-3">
                  <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                    Alertas prioritarias
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {alerts.map((al) => {
                      const targetNav = ('target' in al && al.target ? al.target : `market:${al.marketId}`) as NavTarget
                      return (
                        <Card key={al.id} interactive>
                          <CardHeader
                            icon={
                              al.tone === 'success' ? (
                                <TrendUp size={16} className="text-emerald-400" />
                              ) : al.tone === 'warning' ? (
                                <Warning size={16} className="text-amber-400" />
                              ) : (
                                <Target size={16} className="text-[var(--app-accent)]" />
                              )
                            }
                            title={
                              <button type="button" onClick={() => setNav(targetNav)}>
                                {al.title}
                              </button>
                            }
                            description={al.body}
                          />
                          <CardFooter className="mt-auto">
                            <Pill tone={al.tone}>{al.badge}</Pill>
                            <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-[var(--app-text-secondary)]">
                              <span>{al.cta}</span>
                              <ArrowRight size={12} />
                            </span>
                          </CardFooter>
                        </Card>
                      )
                    })}
                  </div>
                </section>

                {/* Prioritized Zones Matrix */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                      Zonas sugeridas por índice de oportunidad ({filteredRows.length})
                    </h2>
                    <div
                      className="inline-flex flex-wrap items-center p-1 rounded-full bg-[var(--app-bg-overlay)]/85 backdrop-blur-md border border-[var(--app-border-strong)] gap-0.5"
                      style={PRISM_PILL_CONTAINER_STYLE}
                    >
                      {(['Todas', 'Crecimiento', 'Sin leads', 'Alta prima', 'Revisar lead'] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setOpportunityFilter(opt)}
                          className={`h-7 px-3 rounded-full text-xs cursor-pointer transition-all ${
                            opportunityFilter === opt
                              ? 'text-white font-medium shadow-sm'
                              : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                          }`}
                          style={
                            opportunityFilter === opt
                              ? { background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }
                              : undefined
                          }
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {filteredRows.map((r) => (
                      <Card key={r.id} interactive>
                        <CardHeader
                          icon={<Sparkle size={16} weight="duotone" />}
                          title={
                            <button type="button" onClick={() => setNav(`market:${r.marketId}`)}>
                              {r.zone}{' '}
                              <span className="font-normal text-[var(--app-text-muted)]">· {r.marketName}</span>
                            </button>
                          }
                          description={r.reason}
                          action={
                            <span className="text-[13px] font-semibold tabular-nums text-[var(--app-text-primary)] whitespace-nowrap">
                              {r.score}
                              <span className="font-normal text-[var(--app-text-muted)]">/100</span>
                            </span>
                          }
                        />
                        <CardContent className="pl-7 flex items-start gap-1.5 text-[12.5px] text-[var(--app-text-secondary)]">
                          <ArrowUpRight size={14} className="text-[var(--app-accent)] shrink-0 mt-0.5" />
                          <span>
                            <strong className="font-medium text-[var(--app-text-primary)]">Acción: </strong>
                            {r.action}
                          </span>
                        </CardContent>
                        <CardFooter className="mt-auto">
                          <Pill tone={r.tagTone}>{r.tag}</Pill>
                          <Pill tone={riskTone(r.riskLevel)}>{riskLabel(r.riskLevel)}</Pill>
                          <span className="tabular-nums text-emerald-400 font-medium">{r.gapText}</span>
                          <span className="ml-auto inline-flex items-center gap-1 tabular-nums">
                            <Users size={13} />
                            <strong className="font-medium text-[var(--app-text-primary)]">{r.activeLeads}</strong>
                            <span>{r.activeLeads === 1 ? 'lead' : 'leads'}</span>
                          </span>
                        </CardFooter>
                      </Card>
                    ))}
                  </div>
                  <p className="text-xs text-[var(--app-text-secondary)]">
                    El índice de oportunidad (10–98) pondera crecimiento YoY del mercado, multiplicador de tarifa sobre la media, purga de oferta (&gt;50%), baja saturación de leads propios y riesgo operativo de la zona.
                  </p>
                </section>
              </div>
            )
          })()}

          {/* ============================================================== */}
          {/* VIEW 6: PLAN Y LEADS                                           */}
          {/* ============================================================== */}
          {nav === 'plan' && (
            <div className="space-y-8">
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                    Pipeline A7RBNB ({totalLeads} activos)
                  </h2>
                  <span className="text-[11px] text-[var(--app-text-muted)] tabular-nums">
                    Distribución por ciudad
                  </span>
                </div>
                <div className="h-2 w-full rounded-full overflow-hidden flex bg-[var(--app-bg-tertiary)] gap-px">
                  {marketsByRank
                    .filter((m) => m.leadsActive > 0)
                    .map((m) => (
                      <div
                        key={m.id}
                        title={`${m.name}: ${m.leadsActive} leads`}
                        style={{
                          width: `${(m.leadsActive / (totalLeads || 1)) * 100}%`,
                          background: priorityColor(m.priorityTone)
                        }}
                      />
                    ))}
                </div>
                <div className={GRID_WRAP_CLASS}>
                  <table className="w-full border-collapse text-xs min-w-[560px]">
                    <thead>
                      <tr className={GRID_HEAD_ROW_CLASS}>
                        <th scope="col" className={GRID_TH_CLASS}>
                          <ThLabel icon={<Buildings size={13} />}>Mercado</ThLabel>
                        </th>
                        <th scope="col" className={`${GRID_TH_CLASS} text-right`}>
                          <ThLabel icon={<Briefcase size={13} />} align="right">Activos</ThLabel>
                        </th>
                        <th scope="col" className={`${GRID_TH_CLASS} text-right`}>
                          <ThLabel icon={<Tag size={13} />} align="right">Cartera</ThLabel>
                        </th>
                        <th scope="col" className={GRID_TH_CLASS}>
                          <ThLabel icon={<ChartBar size={13} />}>Detalle</ThLabel>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {marketsByRank.map((m) => (
                        <tr key={m.id} className="hover:bg-[var(--app-hover)] transition-colors last:[&>th]:border-b-0 last:[&>td]:border-b-0">
                          <th scope="row" className={`${GRID_TD_CLASS} text-left font-medium text-[var(--app-text-primary)] whitespace-nowrap`}>
                            <span className="inline-flex items-center gap-2.5">
                              <EntityBadge label={m.name} tone={m.priorityTone} />
                              <span>{m.name}</span>
                            </span>
                          </th>
                          <td className={`${GRID_TD_CLASS} text-right whitespace-nowrap`}>
                            <Pill tone="accent">{m.leadsActive}</Pill>
                          </td>
                          <td className={`${GRID_TD_CLASS} text-right tabular-nums text-[var(--app-text-secondary)]`}>{m.leadsDiscarded}</td>
                          <td className={`${GRID_TD_CLASS} text-[var(--app-text-secondary)]`}>{m.leadsSummary}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="space-y-3">
                <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                  Plan 30 / 60 / 90 días
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {study.actionPlan.map((phase) => {
                    const status = phase.status || 'pending'
                    return (
                      <Card key={phase.id}>
                        <CardHeader
                          icon={<Target size={16} />}
                          title={phase.title}
                          description={phase.description}
                          action={
                            <span className="text-[11px] font-semibold text-[var(--app-accent)] whitespace-nowrap">
                              {phase.horizon}
                            </span>
                          }
                        />
                        <CardFooter className="mt-auto">
                          <button
                            type="button"
                            onClick={() => handleCyclePlanStatus(phase.id)}
                            className="ml-auto inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)]/60 hover:bg-[var(--app-hover)] text-xs cursor-pointer transition"
                          >
                            {status === 'done' ? <CheckCircle size={13} className="text-emerald-400" weight="fill" /> : status === 'in_progress' ? <Clock size={13} className="text-amber-400" weight="fill" /> : <Circle size={13} className="text-[var(--app-text-secondary)]" />}
                            {status === 'done' ? 'Hecho' : status === 'in_progress' ? 'En curso' : 'Pendiente'}
                          </button>
                        </CardFooter>
                      </Card>
                    )
                  })}
                </div>
              </section>

              <details className="group">
                <summary className="text-sm font-medium text-[var(--app-text-primary)] hover:text-[var(--app-accent)] cursor-pointer select-none list-none flex items-center justify-between py-2">
                  <span className="inline-flex items-center gap-2">
                    <Warning size={15} className="text-amber-400" weight="duotone" />
                    Riesgos operativos ({study.operationalRisks.length})
                  </span>
                  <CaretDown size={14} className="transition-transform group-open:rotate-180 text-[var(--app-text-secondary)]" />
                </summary>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3">
                  {study.operationalRisks.map((r) => (
                    <Card key={r.id}>
                      <CardHeader
                        icon={<Warning size={15} className="text-amber-400" />}
                        title={r.title}
                        description={r.description}
                      />
                    </Card>
                  ))}
                </div>
              </details>

              {study.customNotes.length > 0 && (
                <section className="space-y-2 text-xs">
                  <div className="inline-flex items-center gap-1.5 font-semibold text-[var(--app-text-muted)] uppercase text-[10px] tracking-wider">
                    <Robot size={13} className="text-[var(--app-accent)]" />
                    Actualizaciones del Bot
                  </div>
                  {study.customNotes.map((n) => (
                    <div key={n.id} className="py-2 border-b border-[var(--app-border)]">
                      <div className="font-semibold">{n.title}</div>
                      <p className="text-[var(--app-text-secondary)] whitespace-pre-wrap mt-0.5">{n.content}</p>
                    </div>
                  ))}
                </section>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* VIEW: ONEI · TAMI TUR (DATOS OFICIALES DE TURISMO CUBA)        */}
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

      {/* Add Listing Modal */}
      {isAddListingOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-listing-title"
        >
          <div
            className="sn-card relative w-full max-w-md rounded-2xl border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)]/95 backdrop-blur-xl shadow-2xl overflow-hidden"
            style={PRISM_CARD_STYLE}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-80"
              style={PRISM_RIM_STYLE}
            />
            <div className="px-4 py-3 border-b border-[var(--app-border)] flex items-center justify-between">
              <h3 id="add-listing-title" className="text-sm font-semibold">Añadir alojamiento</h3>
              <button
                type="button"
                onClick={() => setIsAddListingOpen(false)}
                aria-label="Cerrar"
                className="p-1 rounded-full text-[var(--app-text-muted)] hover:bg-[var(--app-hover)] cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>
            <form onSubmit={handleAddListingSubmit} className="p-4 space-y-3 text-xs">
              <input
                type="text"
                required
                value={newListing.name}
                onChange={(e) => setNewListing((p) => ({ ...p, name: e.target.value }))}
                placeholder="Nombre del alojamiento"
                className="w-full h-8 px-3 rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)]/80 outline-none focus:border-[var(--app-accent)]"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={newListing.marketId}
                  onChange={(e) => setNewListing((p) => ({ ...p, marketId: e.target.value }))}
                  className="h-8 px-2.5 rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)]/80 outline-none focus:border-[var(--app-accent)]"
                >
                  {marketsByRank.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  required
                  value={newListing.adr}
                  onChange={(e) => setNewListing((p) => ({ ...p, adr: Number(e.target.value) }))}
                  placeholder="USD / noche"
                  className="h-8 px-3 rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)]/80 outline-none focus:border-[var(--app-accent)]"
                />
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <input type="number" min={1} value={newListing.beds} onChange={(e) => setNewListing((p) => ({ ...p, beds: Number(e.target.value) }))} placeholder="Hab." className="h-8 px-3 rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)]/80 outline-none focus:border-[var(--app-accent)]" />
                <input type="number" min={1} value={newListing.guests} onChange={(e) => setNewListing((p) => ({ ...p, guests: Number(e.target.value) }))} placeholder="Pers." className="h-8 px-3 rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)]/80 outline-none focus:border-[var(--app-accent)]" />
                <input type="number" min={0} max={5} step={0.1} value={newListing.rating} onChange={(e) => setNewListing((p) => ({ ...p, rating: Number(e.target.value) }))} placeholder="Nota" className="h-8 px-3 rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)]/80 outline-none focus:border-[var(--app-accent)]" />
              </div>
              <input
                type="text"
                value={newListing.feat}
                onChange={(e) => setNewListing((p) => ({ ...p, feat: e.target.value }))}
                placeholder="Destaca por (ej. Luz 24h · Piscina)"
                className="w-full h-8 px-3 rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)]/80 outline-none focus:border-[var(--app-accent)]"
              />
              <div className="flex justify-end gap-2 pt-1">
                <button type="button" onClick={() => setIsAddListingOpen(false)} className="h-8 px-3.5 rounded-full border border-[var(--app-border-strong)] text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] cursor-pointer transition">
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="h-8 px-4 rounded-full text-white font-medium cursor-pointer shadow-sm transition"
                  style={{ background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }}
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
