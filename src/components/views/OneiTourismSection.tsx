import React, { useState, useMemo } from 'react'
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
  Legend,
  Cell
} from 'recharts'
import {
  ArrowsClockwise,
  ArrowUpRight,
  Buildings,
  ChartBar,
  ChartLineUp,
  GlobeHemisphereWest,
  MagnifyingGlass,
  Robot,
  Users,
  Warning,
  CaretUp,
  CaretDown,
  CaretUpDown,
  AirplaneTakeoff,
  CurrencyDollar
} from '@phosphor-icons/react'
import { type OneiTamiTurData } from '../../lib/oneiTamiTur'

interface OneiTourismSectionProps {
  data: OneiTamiTurData
  syncing: boolean
  onSync: () => void
}

type OneiSubTab = 'panorama' | 'emisores' | 'perfil' | 'alojamiento'
type EmisoresMode = 'top' | 'all' | 'cce' | 'regions'
type CountrySortField = 'name' | 'prevYear' | 'currYear' | 'pctOfPrev' | 'sharePct'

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

const GRID_TH_CLASS =
  'py-2.5 px-3 text-left text-xs font-medium text-[var(--app-text-secondary)] border-b border-[var(--app-border)] whitespace-nowrap'

const GRID_TD_CLASS =
  'py-3 px-3 text-sm leading-6 border-b border-[var(--app-border)]/70 align-middle'

const TEXT_COLLATOR = new Intl.Collator('es', { numeric: true, sensitivity: 'base' })

const YEAR_COLORS = ['#64748b', '#38bdf8', '#f59e0b', '#8b5cf6', '#10b981']

function fmtInt(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—'
  return Math.round(n).toLocaleString('es-ES')
}

function fmtDec(n: number | null | undefined, dec = 1): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—'
  return n.toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec })
}

function fmtCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}k`
  return String(n)
}

function formatSyncedTime(ts: number): string {
  if (!ts) return '—'
  try {
    return new Intl.DateTimeFormat('es-ES', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(ts))
  } catch {
    return ''
  }
}

function deltaTone(pctOfPrev: number): string {
  if (pctOfPrev >= 100) return 'text-emerald-400'
  if (pctOfPrev >= 65) return 'text-amber-400'
  return 'text-rose-400'
}

function deltaDot(pctOfPrev: number): string {
  if (pctOfPrev >= 100) return 'bg-emerald-400'
  if (pctOfPrev >= 65) return 'bg-amber-400'
  return 'bg-rose-400'
}

function DynamicsPill({ pctOfPrev }: { pctOfPrev: number }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium tabular-nums whitespace-nowrap ${deltaTone(pctOfPrev)}`}>
      <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full shrink-0 ${deltaDot(pctOfPrev)}`} />
      <span>{fmtDec(pctOfPrev, 1)}%</span>
    </span>
  )
}

function SortIcon({ active, asc }: { active: boolean; asc: boolean }) {
  if (!active) return <CaretUpDown size={11} className="opacity-35 shrink-0" aria-hidden="true" />
  return asc ? (
    <CaretUp size={11} className="text-[var(--app-accent)] shrink-0" aria-hidden="true" />
  ) : (
    <CaretDown size={11} className="text-[var(--app-accent)] shrink-0" aria-hidden="true" />
  )
}

function OneiTooltip({ active, payload, label, unit }: any) {
  if (!active || !payload?.length) return null
  return (
    <div
      className="rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)]/95 backdrop-blur-xl px-3 py-2 shadow-xl text-xs max-w-[260px]"
      style={PRISM_CARD_STYLE}
    >
      <div className="font-semibold text-[var(--app-text-primary)] mb-1">{label}</div>
      <div className="space-y-0.5">
        {payload.map((entry: any, idx: number) => (
          <div key={idx} className="flex items-center justify-between gap-4 tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-[var(--app-text-muted)]">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ background: entry.color || entry.fill }}
              />
              <span>{entry.name}</span>
            </span>
            <span className="font-semibold text-[var(--app-text-primary)]">
              {entry.value !== null && entry.value !== undefined
                ? `${Number(entry.value).toLocaleString('es-ES')}${unit ? ` ${unit}` : ''}`
                : '—'}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function OneiTourismSection({ data, syncing, onSync }: OneiTourismSectionProps) {
  const [subTab, setSubTab] = useState<OneiSubTab>('panorama')
  const [emisoresMode, setEmisoresMode] = useState<EmisoresMode>('top')
  const [countrySearch, setCountrySearch] = useState('')
  const [sortField, setSortField] = useState<CountrySortField>('currYear')
  const [sortAsc, setSortAsc] = useState(false)

  const monthlyChartData = useMemo(() => {
    return data.monthlyVisitors.map((row) => {
      const point: Record<string, any> = {
        month: row.month.slice(0, 3)
      }
      data.monthlyYears.forEach((yr) => {
        point[yr] = row.byYear[yr] ?? null
      })
      return point
    })
  }, [data.monthlyVisitors, data.monthlyYears])

  const topMarketsChartData = useMemo(() => {
    return data.selectedMarkets
      .filter((m) => m.code !== 'OTROS')
      .slice(0, 8)
      .map((m) => ({
        name: m.name === 'Comunidad Cubana en el Exterior' ? 'Comunidad Cubana' : m.name === 'Estados Unidos de América' ? 'EE.UU.' : m.name === 'Federación Rusa' ? 'Rusia' : m.name,
        fullName: m.name,
        [data.prevYearLabel]: m.prevYear,
        [data.currYearLabel]: m.currYear,
        sharePct: m.sharePct,
        pctOfPrev: m.pctOfPrev
      }))
  }, [data.selectedMarkets, data.prevYearLabel, data.currYearLabel])

  const filteredCountries = useMemo(() => {
    const source = emisoresMode === 'top' ? data.selectedMarkets : data.allCountries
    const q = countrySearch.trim().toLowerCase()
    const rows = q ? source.filter((c) => c.name.toLowerCase().includes(q)) : [...source]
    rows.sort((a, b) => {
      const va = a[sortField]
      const vb = b[sortField]
      const factor = sortAsc ? 1 : -1
      if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * factor
      return TEXT_COLLATOR.compare(String(va), String(vb)) * factor
    })
    return rows
  }, [emisoresMode, data.selectedMarkets, data.allCountries, countrySearch, sortField, sortAsc])

  const handleSort = (field: CountrySortField) => {
    if (sortField === field) setSortAsc((prev) => !prev)
    else {
      setSortField(field)
      setSortAsc(field === 'name')
    }
  }

  const demographicsTotals = useMemo(() => {
    const male = data.demographics.reduce((s, d) => s + d.male, 0)
    const female = data.demographics.reduce((s, d) => s + d.female, 0)
    const total = male + female
    return {
      male,
      female,
      total,
      malePct: total > 0 ? Math.round((male / total) * 1000) / 10 : 0,
      femalePct: total > 0 ? Math.round((female / total) * 1000) / 10 : 0
    }
  }, [data.demographics])

  const revenueChartData = useMemo(() => {
    return data.totalRevenueBreakdown.map((r) => ({
      name: r.concept.replace('Comercio Minorista', 'Comercio'),
      [data.prevYearLabel]: Math.round(r.prevYear),
      [data.currYearLabel]: Math.round(r.currYear)
    }))
  }, [data.totalRevenueBreakdown, data.prevYearLabel, data.currYearLabel])

  const yoyVis = Math.round((data.kpis.internationalVisitors.pctOfPrev - 100) * 10) / 10
  const cceShare =
    data.kpis.internationalVisitors.curr > 0
      ? Math.round((data.kpis.cubanCommunity.curr / data.kpis.internationalVisitors.curr) * 1000) / 10
      : 0

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 pb-4 border-b border-[var(--app-divider)]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              aria-hidden="true"
              className="w-8 h-8 rounded-lg text-white flex items-center justify-center shrink-0 shadow-sm"
              style={{ background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }}
            >
              <ChartLineUp size={17} weight="fill" />
            </span>
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-[21px] font-medium tracking-tight text-[var(--app-text-primary)]">
                  ONEI · TAMI TUR
                </h1>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--app-bg-overlay)] border border-[var(--app-border-strong)] text-[var(--app-accent)]">
                  {data.periodLabel}
                </span>
              </div>
              <p className="text-xs text-[var(--app-text-secondary)]">
                Oficina Nacional de Estadística e Información · Corte {data.edition} · Generado ONEI {data.generatedDate || '—'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
            <a
              href={data.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)]/85 backdrop-blur-md text-xs text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition"
            >
              <span>Portal ONEI</span>
              <ArrowUpRight size={13} />
            </a>
            <button
              type="button"
              disabled={syncing}
              onClick={onSync}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full text-xs font-medium text-white shadow-sm transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              style={{ background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }}
            >
              <ArrowsClockwise size={14} className={syncing ? 'animate-spin' : ''} />
              <span>{syncing ? 'Sincronizando…' : 'Actualizar ONEI'}</span>
            </button>
          </div>
        </div>

        {/* Bot Sync Banner + Sub-tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 text-[11.5px] text-[var(--app-text-muted)]">
            <Robot size={14} className="text-[var(--app-accent)] shrink-0" />
            <span>
              Actualizado por <strong className="font-medium text-[var(--app-text-secondary)]">{data.syncedBy}</strong>
              {data.syncedAt ? ` · ${formatSyncedTime(data.syncedAt)}` : ''}
            </span>
          </div>

          <div
            role="tablist"
            aria-label="Secciones ONEI TAMI TUR"
            className="inline-flex items-center p-1 rounded-full bg-[var(--app-bg-overlay)]/85 backdrop-blur-md border border-[var(--app-border-strong)] select-none self-start sm:self-auto overflow-x-auto max-w-full"
            style={PRISM_PILL_CONTAINER_STYLE}
          >
            {(
              [
                ['panorama', 'Panorama'],
                ['emisores', 'Emisores'],
                ['perfil', 'Perfil'],
                ['alojamiento', 'Alojamiento']
              ] as [OneiSubTab, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={subTab === key}
                onClick={() => setSubTab(key)}
                className={`h-7 px-3 rounded-full text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                  subTab === key
                    ? 'text-white shadow-sm'
                    : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
                }`}
                style={
                  subTab === key
                    ? { background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }
                    : undefined
                }
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ================================================================== */}
      {/* TAB 1: PANORAMA                                                    */}
      {/* ================================================================== */}
      {subTab === 'panorama' && (
        <div className="space-y-6">
          {/* KPI Strip */}
          <div
            className={`${CLEAN_CARD_CLASS} p-4 sm:p-5 grid grid-cols-2 lg:grid-cols-4 gap-y-4 lg:gap-y-0 lg:divide-x lg:divide-[var(--app-border)]`}
            style={PRISM_CARD_STYLE}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-80"
              style={PRISM_RIM_STYLE}
            />
            <div className="lg:pr-5">
              <div className="text-[11px] text-[var(--app-text-muted)]">
                Visitantes internacionales ({data.currYearLabel})
              </div>
              <div className="text-2xl font-semibold tabular-nums tracking-tight mt-0.5">
                {fmtInt(data.kpis.internationalVisitors.curr)}
              </div>
              <div className="text-[11px] mt-0.5 flex items-center gap-1.5 flex-wrap">
                <span className={deltaTone(data.kpis.internationalVisitors.pctOfPrev)}>
                  {yoyVis > 0 ? '+' : ''}
                  {fmtDec(yoyVis, 1)}% YoY
                </span>
                <span className="text-[var(--app-text-muted)]">
                  · vs {fmtInt(data.kpis.internationalVisitors.prev)}
                </span>
              </div>
            </div>

            <div className="lg:px-5">
              <div className="text-[11px] text-[var(--app-text-muted)]">
                Total de viajeros ({data.currYearLabel})
              </div>
              <div className="text-2xl font-semibold tabular-nums tracking-tight mt-0.5">
                {fmtInt(data.kpis.totalTravelers.curr)}
              </div>
              <div className="text-[11px] mt-0.5 flex items-center gap-1.5 flex-wrap">
                <span className={deltaTone(data.kpis.totalTravelers.pctOfPrev)}>
                  {fmtDec(data.kpis.totalTravelers.pctOfPrev, 1)}% del {data.prevYearLabel}
                </span>
              </div>
            </div>

            <div className="lg:px-5">
              <div className="text-[11px] text-[var(--app-text-muted)]">
                Comunidad Cubana Exterior
              </div>
              <div className="text-2xl font-semibold tabular-nums tracking-tight text-emerald-400 mt-0.5">
                {fmtInt(data.kpis.cubanCommunity.curr)}
              </div>
              <div className="text-[11px] text-[var(--app-text-secondary)] mt-0.5">
                {fmtDec(cceShare, 1)}% del total · {fmtDec(data.kpis.cubanCommunity.pctOfPrev, 1)}% vs {data.prevYearLabel}
              </div>
            </div>

            <div className="lg:pl-5">
              <div className="text-[11px] text-[var(--app-text-muted)]">
                Ocupación hotelera int. (1394)
              </div>
              <div className="text-2xl font-semibold tabular-nums tracking-tight mt-0.5">
                {fmtDec(data.kpis.intlOccupancyRate.curr, 1)}%
              </div>
              <div className="text-[11px] text-[var(--app-text-secondary)] mt-0.5">
                vs {fmtDec(data.kpis.intlOccupancyRate.prev, 1)}% ({data.prevYearLabel}) · {fmtCompact(data.kpis.intlOvernights.curr)} pernoct.
              </div>
            </div>
          </div>

          {/* Bot Insights */}
          {data.botInsights.length > 0 && (
            <section className={`${CLEAN_CARD_CLASS} p-4 sm:p-5 space-y-2.5`} style={PRISM_CARD_STYLE}>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-70"
                style={PRISM_RIM_STYLE}
              />
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--app-accent)]">
                  <Robot size={15} weight="fill" />
                  <span>Lectura del Bot · ONEI × Airbnb Cuba</span>
                </div>
                <span className="text-[11px] text-[var(--app-text-muted)]">MCP `sync_onei_tami_tur`</span>
              </div>
              <div className="space-y-2 text-[13px] leading-relaxed text-[var(--app-text-secondary)]">
                {data.botInsights.map((note, idx) => (
                  <p key={idx}>{note}</p>
                ))}
              </div>
            </section>
          )}

          {/* Monthly Multi-Year Comparison Chart */}
          <section className={`${CLEAN_CARD_CLASS} p-4 sm:p-5 space-y-3`} style={PRISM_CARD_STYLE}>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-75"
              style={PRISM_RIM_STYLE}
            />
            <div className="flex items-baseline justify-between flex-wrap gap-2">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                  Llegadas mensuales de visitantes internacionales
                </h2>
                <p className="text-[11px] text-[var(--app-text-muted)] mt-0.5">
                  Comparativa mensual oficial ({data.monthlyYears.join(' · ')}) — Tabla M2 ONEI
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px] tabular-nums text-[var(--app-text-secondary)] flex-wrap">
                {data.monthlyYears.map((yr, idx) => (
                  <span key={yr} className="inline-flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ background: YEAR_COLORS[idx % YEAR_COLORS.length] }}
                    />
                    <span>
                      {yr}: <strong>{fmtCompact(data.monthlyTotals[yr] || 0)}</strong>
                    </span>
                  </span>
                ))}
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyChartData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                  <defs>
                    {data.monthlyYears.map((yr, idx) => (
                      <linearGradient key={yr} id={`oneiYr_${yr}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={YEAR_COLORS[idx % YEAR_COLORS.length]} stopOpacity={idx === data.monthlyYears.length - 1 ? 0.35 : 0.12} />
                        <stop offset="95%" stopColor={YEAR_COLORS[idx % YEAR_COLORS.length]} stopOpacity={0} />
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--app-border)" vertical={false} />
                  <XAxis dataKey="month" tick={{ fill: 'var(--app-text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: 'var(--app-text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={fmtCompact} />
                  <Tooltip content={<OneiTooltip unit="vis." />} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  {data.monthlyYears.map((yr, idx) => {
                    const isLatest = idx === data.monthlyYears.length - 1
                    const color = YEAR_COLORS[idx % YEAR_COLORS.length]
                    return (
                      <Area
                        key={yr}
                        type="monotone"
                        dataKey={yr}
                        name={yr}
                        stroke={color}
                        strokeWidth={isLatest ? 2.5 : 1.5}
                        strokeDasharray={isLatest ? undefined : '4 3'}
                        fill={`url(#oneiYr_${yr})`}
                        connectNulls={false}
                      />
                    )
                  })}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Annual Evolution + Top Markets */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Annual accumulated */}
            <div className={`${CLEAN_CARD_CLASS} p-4 sm:p-5 space-y-3`} style={PRISM_CARD_STYLE}>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-75"
                style={PRISM_RIM_STYLE}
              />
              <div className="flex items-baseline justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                  Serie anual al mismo mes de corte (miles)
                </h3>
                <span className="text-[11px] text-[var(--app-text-muted)]">
                  {data.annualSeries[0]?.year}–{data.annualSeries[data.annualSeries.length - 1]?.year}
                </span>
              </div>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.annualSeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--app-border)" vertical={false} />
                    <XAxis dataKey="year" tick={{ fill: 'var(--app-text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: 'var(--app-text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}k`} />
                    <Tooltip content={<OneiTooltip unit="mil" />} />
                    <Bar dataKey="visitorsThousands" name="Visitantes (miles)" radius={[5, 5, 0, 0]} maxBarSize={42}>
                      {data.annualSeries.map((pt, i) => (
                        <Cell
                          key={pt.period}
                          fill={i === data.annualSeries.length - 1 ? '#8b5cf6' : 'var(--app-border-strong)'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Top Markets 2025 vs 2026 */}
            <div className={`${CLEAN_CARD_CLASS} p-4 sm:p-5 space-y-3`} style={PRISM_CARD_STYLE}>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-75"
                style={PRISM_RIM_STYLE}
              />
              <div className="flex items-baseline justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                  Top mercados emisores ({data.currYearLabel})
                </h3>
                <button
                  type="button"
                  onClick={() => setSubTab('emisores')}
                  className="text-[11px] text-[var(--app-accent)] hover:underline cursor-pointer"
                >
                  Ver todos ({data.allCountries.length}) →
                </button>
              </div>
              <div className="space-y-2.5 pt-1">
                {topMarketsChartData.slice(0, 7).map((m) => {
                  const curr = Number(m[data.currYearLabel]) || 0
                  const maxVal = Number(topMarketsChartData[0]?.[data.currYearLabel]) || 1
                  const widthPct = Math.max(4, Math.round((curr / maxVal) * 100))
                  return (
                    <div key={m.fullName} className="space-y-1">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="font-medium text-[var(--app-text-primary)] truncate">
                          {m.name}
                        </span>
                        <span className="tabular-nums text-[var(--app-text-secondary)] shrink-0">
                          <strong className="text-[var(--app-text-primary)]">{fmtInt(curr)}</strong>
                          <span className="text-[var(--app-text-muted)]"> ({m.sharePct}%) · </span>
                          <span className={deltaTone(m.pctOfPrev)}>{fmtDec(m.pctOfPrev, 1)}%</span>
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[var(--app-border)]/70 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${widthPct}%`, background: PRISM_GRADIENT }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 2: EMISORES (PAÍSES, COMUNIDAD CUBANA, REGIONES)               */}
      {/* ================================================================== */}
      {subTab === 'emisores' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div
              className="inline-flex items-center p-1 rounded-full bg-[var(--app-bg-overlay)]/85 border border-[var(--app-border-strong)] overflow-x-auto max-w-full"
              style={PRISM_PILL_CONTAINER_STYLE}
            >
              {(
                [
                  ['top', `Top seleccionados (${data.selectedMarkets.length})`],
                  ['all', `Todos los países (${data.allCountries.length})`],
                  ['cce', `Comunidad Cubana (${data.cubanCommunityByEmbarkation.length})`],
                  ['regions', `Regiones (${data.regions.length})`]
                ] as [EmisoresMode, string][]
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setEmisoresMode(mode)}
                  className={`h-7 px-3 rounded-full text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                    emisoresMode === mode
                      ? 'text-white shadow-sm'
                      : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
                  }`}
                  style={
                    emisoresMode === mode
                      ? { background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }
                      : undefined
                  }
                >
                  {label}
                </button>
              ))}
            </div>

            {(emisoresMode === 'top' || emisoresMode === 'all') && (
              <div className="relative w-full sm:w-64">
                <MagnifyingGlass
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--app-text-muted)]"
                />
                <input
                  type="text"
                  value={countrySearch}
                  onChange={(e) => setCountrySearch(e.target.value)}
                  placeholder="Buscar país..."
                  className="w-full h-8 pl-8 pr-3 rounded-full border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)]/85 text-xs text-[var(--app-text-primary)] placeholder:text-[var(--app-text-muted)] focus:outline-none focus:border-[var(--app-accent)]"
                />
              </div>
            )}
          </div>

          {(emisoresMode === 'top' || emisoresMode === 'all') && (
            <div className={GRID_WRAP_CLASS}>
              <table className="w-full border-collapse text-xs min-w-[600px]">
                <thead>
                  <tr>
                    <th scope="col" className={GRID_TH_CLASS}>
                      <button
                        type="button"
                        onClick={() => handleSort('name')}
                        className="inline-flex items-center gap-1 cursor-pointer hover:text-[var(--app-text-primary)]"
                      >
                        <span>País / Mercado</span>
                        <SortIcon active={sortField === 'name'} asc={sortAsc} />
                      </button>
                    </th>
                    <th scope="col" className={`${GRID_TH_CLASS} text-right`}>
                      <button
                        type="button"
                        onClick={() => handleSort('prevYear')}
                        className="inline-flex items-center justify-end gap-1 w-full cursor-pointer hover:text-[var(--app-text-primary)]"
                      >
                        <span>{data.prevYearLabel}</span>
                        <SortIcon active={sortField === 'prevYear'} asc={sortAsc} />
                      </button>
                    </th>
                    <th scope="col" className={`${GRID_TH_CLASS} text-right`}>
                      <button
                        type="button"
                        onClick={() => handleSort('currYear')}
                        className="inline-flex items-center justify-end gap-1 w-full cursor-pointer hover:text-[var(--app-text-primary)]"
                      >
                        <span>{data.currYearLabel}</span>
                        <SortIcon active={sortField === 'currYear'} asc={sortAsc} />
                      </button>
                    </th>
                    <th scope="col" className={`${GRID_TH_CLASS} text-right`}>
                      <button
                        type="button"
                        onClick={() => handleSort('pctOfPrev')}
                        className="inline-flex items-center justify-end gap-1 w-full cursor-pointer hover:text-[var(--app-text-primary)]"
                      >
                        <span>Dinámica ({data.currYearLabel.slice(-2)}/{data.prevYearLabel.slice(-2)})</span>
                        <SortIcon active={sortField === 'pctOfPrev'} asc={sortAsc} />
                      </button>
                    </th>
                    <th scope="col" className={`${GRID_TH_CLASS} text-right`}>
                      <button
                        type="button"
                        onClick={() => handleSort('sharePct')}
                        className="inline-flex items-center justify-end gap-1 w-full cursor-pointer hover:text-[var(--app-text-primary)]"
                      >
                        <span>Cuota {data.currYearLabel}</span>
                        <SortIcon active={sortField === 'sharePct'} asc={sortAsc} />
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCountries.slice(0, 100).map((c) => (
                    <tr key={`${c.code}-${c.name}`} className="hover:bg-[var(--app-hover)]/60 transition-colors">
                      <td className={`${GRID_TD_CLASS} font-medium text-[var(--app-text-primary)]`}>
                        {c.name}
                      </td>
                      <td className={`${GRID_TD_CLASS} text-right tabular-nums text-[var(--app-text-secondary)]`}>
                        {fmtInt(c.prevYear)}
                      </td>
                      <td className={`${GRID_TD_CLASS} text-right tabular-nums font-semibold text-[var(--app-text-primary)]`}>
                        {fmtInt(c.currYear)}
                      </td>
                      <td className={`${GRID_TD_CLASS} text-right`}>
                        <DynamicsPill pctOfPrev={c.pctOfPrev} />
                      </td>
                      <td className={`${GRID_TD_CLASS} text-right tabular-nums text-[var(--app-text-secondary)]`}>
                        {fmtDec(c.sharePct, emisoresMode === 'all' ? 2 : 1)}%
                      </td>
                    </tr>
                  ))}
                  {filteredCountries.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs text-[var(--app-text-muted)]">
                        No se encontraron países para "{countrySearch}".
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              {filteredCountries.length > 100 && (
                <div className="px-4 py-2 text-[11px] text-[var(--app-text-muted)] border-t border-[var(--app-border)]">
                  Mostrando los primeros 100 de {filteredCountries.length} países. Usa el buscador para filtrar.
                </div>
              )}
            </div>
          )}

          {emisoresMode === 'cce' && (
            <div className={GRID_WRAP_CLASS}>
              <table className="w-full border-collapse text-xs min-w-[540px]">
                <thead>
                  <tr>
                    <th scope="col" className={GRID_TH_CLASS}>País de embarque (Comunidad Cubana)</th>
                    <th scope="col" className={`${GRID_TH_CLASS} text-right`}>{data.prevYearLabel}</th>
                    <th scope="col" className={`${GRID_TH_CLASS} text-right`}>{data.currYearLabel}</th>
                    <th scope="col" className={`${GRID_TH_CLASS} text-right`}>Dinámica (%)</th>
                  </tr>
                </thead>
                <tbody>
                  {data.cubanCommunityByEmbarkation.map((row) => (
                    <tr key={row.code} className="hover:bg-[var(--app-hover)]/60 transition-colors">
                      <td className={`${GRID_TD_CLASS} font-medium text-[var(--app-text-primary)]`}>
                        {row.name}
                      </td>
                      <td className={`${GRID_TD_CLASS} text-right tabular-nums text-[var(--app-text-secondary)]`}>
                        {fmtInt(row.prevYear)}
                      </td>
                      <td className={`${GRID_TD_CLASS} text-right tabular-nums font-semibold text-[var(--app-text-primary)]`}>
                        {fmtInt(row.currYear)}
                      </td>
                      <td className={`${GRID_TD_CLASS} text-right`}>
                        <DynamicsPill pctOfPrev={row.pctOfPrev} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {emisoresMode === 'regions' && (
            <div className={GRID_WRAP_CLASS}>
              <table className="w-full border-collapse text-xs min-w-[580px]">
                <thead>
                  <tr>
                    <th scope="col" className={GRID_TH_CLASS}>Región geográfica</th>
                    <th scope="col" className={`${GRID_TH_CLASS} text-right`}>{data.prevYearLabel}</th>
                    <th scope="col" className={`${GRID_TH_CLASS} text-right`}>{data.currYearLabel}</th>
                    <th scope="col" className={`${GRID_TH_CLASS} text-right`}>Dinámica (%)</th>
                    <th scope="col" className={`${GRID_TH_CLASS} text-right`}>Cuota {data.currYearLabel}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.regions.map((r) => (
                    <tr
                      key={r.code}
                      className={`${
                        r.isMacroRegion ? 'bg-[var(--app-hover)]/45 font-semibold' : ''
                      } hover:bg-[var(--app-hover)]/70 transition-colors`}
                    >
                      <td
                        className={`${GRID_TD_CLASS} ${
                          r.isMacroRegion
                            ? 'text-[var(--app-text-primary)]'
                            : 'pl-6 text-[var(--app-text-secondary)]'
                        }`}
                      >
                        {r.name}
                      </td>
                      <td className={`${GRID_TD_CLASS} text-right tabular-nums text-[var(--app-text-secondary)]`}>
                        {fmtInt(r.prevYear)}
                      </td>
                      <td className={`${GRID_TD_CLASS} text-right tabular-nums text-[var(--app-text-primary)]`}>
                        {fmtInt(r.currYear)}
                      </td>
                      <td className={`${GRID_TD_CLASS} text-right`}>
                        <DynamicsPill pctOfPrev={r.pctOfPrev} />
                      </td>
                      <td className={`${GRID_TD_CLASS} text-right tabular-nums text-[var(--app-text-secondary)]`}>
                        {fmtDec(r.sharePct, 1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 3: PERFIL (MOTIVOS, EDADES/SEXO, SALIDAS DE RESIDENTES)        */}
      {/* ================================================================== */}
      {subTab === 'perfil' && (
        <div className="space-y-6">
          {/* Travel Purposes */}
          <section className={`${CLEAN_CARD_CLASS} p-4 sm:p-5 space-y-3`} style={PRISM_CARD_STYLE}>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-75"
              style={PRISM_RIM_STYLE}
            />
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                Motivos de viaje (Tabla C12)
              </h2>
              <span className="text-[11px] text-[var(--app-text-muted)]">
                {data.currYearLabel} vs {data.prevYearLabel}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {data.travelPurposes.map((p) => (
                <div
                  key={p.code}
                  className="rounded-xl border border-[var(--app-border)] bg-[var(--app-bg-secondary)]/55 p-3.5 space-y-1.5"
                >
                  <div className="text-xs font-medium text-[var(--app-text-secondary)] truncate" title={p.purpose}>
                    {p.purpose}
                  </div>
                  <div className="text-xl font-semibold tabular-nums text-[var(--app-text-primary)]">
                    {fmtInt(p.currYear)}
                  </div>
                  <div className="flex items-center justify-between text-[11px] pt-0.5">
                    <span className="text-[var(--app-text-muted)]">{fmtDec(p.sharePct, 1)}% del total</span>
                    <DynamicsPill pctOfPrev={p.pctOfPrev} />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Demographics: Age & Sex */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className={`${CLEAN_CARD_CLASS} p-4 sm:p-5 space-y-3`} style={PRISM_CARD_STYLE}>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-75"
                style={PRISM_RIM_STYLE}
              />
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--app-text-muted)] inline-flex items-center gap-1.5">
                  <Users size={14} />
                  <span>Visitantes por edad y sexo (Tabla C11)</span>
                </h3>
                <span className="text-[11px] text-[var(--app-text-muted)] tabular-nums">
                  H {demographicsTotals.malePct}% · M {demographicsTotals.femalePct}%
                </span>
              </div>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.demographics} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--app-border)" vertical={false} />
                    <XAxis dataKey="ageGroup" tick={{ fill: 'var(--app-text-muted)', fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: 'var(--app-text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={fmtCompact} />
                    <Tooltip content={<OneiTooltip unit="vis." />} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="male" name="Masculino" fill="#38bdf8" radius={[4, 4, 0, 0]} maxBarSize={24} />
                    <Bar dataKey="female" name="Femenino" fill="#c084fc" radius={[4, 4, 0, 0]} maxBarSize={24} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Resident Departures */}
            <div className={`${CLEAN_CARD_CLASS} p-4 sm:p-5 space-y-3`} style={PRISM_CARD_STYLE}>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-75"
                style={PRISM_RIM_STYLE}
              />
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--app-text-muted)] inline-flex items-center gap-1.5">
                  <AirplaneTakeoff size={14} />
                  <span>Salida de cubanos residentes (Tabla M4)</span>
                </h3>
                <span className="text-[11px] font-semibold tabular-nums text-[var(--app-text-primary)]">
                  {fmtInt(data.kpis.residentDepartures.curr)} ({fmtDec(data.kpis.residentDepartures.pctOfPrev, 1)}%)
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr>
                      <th scope="col" className={GRID_TH_CLASS}>Destino</th>
                      <th scope="col" className={`${GRID_TH_CLASS} text-right`}>{data.prevYearLabel}</th>
                      <th scope="col" className={`${GRID_TH_CLASS} text-right`}>{data.currYearLabel}</th>
                      <th scope="col" className={`${GRID_TH_CLASS} text-right`}>%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.residentDepartures.slice(0, 8).map((row) => (
                      <tr key={row.code} className="hover:bg-[var(--app-hover)]/50">
                        <td className="py-2 px-3 text-[var(--app-text-primary)] border-b border-[var(--app-border)]/60">
                          {row.country}
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums text-[var(--app-text-secondary)] border-b border-[var(--app-border)]/60">
                          {fmtInt(row.prevYear)}
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums font-semibold text-[var(--app-text-primary)] border-b border-[var(--app-border)]/60">
                          {fmtInt(row.currYear)}
                        </td>
                        <td className="py-2 px-3 text-right border-b border-[var(--app-border)]/60">
                          <DynamicsPill pctOfPrev={row.pctOfPrev} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 4: ALOJAMIENTO E INGRESOS (FORM 1394)                          */}
      {/* ================================================================== */}
      {subTab === 'alojamiento' && (
        <div className="space-y-6">
          {data.form1394Notice && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex items-start gap-2.5">
              <Warning size={16} className="text-amber-400 shrink-0 mt-0.5" />
              <span>{data.form1394Notice}</span>
            </div>
          )}

          {/* International vs National Indicators */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2.5">
              <h2 className="text-sm font-semibold text-[var(--app-text-primary)] inline-flex items-center gap-2">
                <GlobeHemisphereWest size={15} className="text-[var(--app-accent)]" />
                <span>Turismo Internacional (Tabla C4)</span>
              </h2>
              <div className={GRID_WRAP_CLASS}>
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr>
                      <th scope="col" className={GRID_TH_CLASS}>Indicador</th>
                      <th scope="col" className={`${GRID_TH_CLASS} text-right`}>{data.prevYearLabel}</th>
                      <th scope="col" className={`${GRID_TH_CLASS} text-right`}>{data.currYearLabel}</th>
                      <th scope="col" className={`${GRID_TH_CLASS} text-right`}>%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.internationalIndicators.map((row) => (
                      <tr key={row.code} className="hover:bg-[var(--app-hover)]/50">
                        <td className={`${GRID_TD_CLASS} font-medium text-[var(--app-text-primary)]`}>
                          {row.label}
                        </td>
                        <td className={`${GRID_TD_CLASS} text-right tabular-nums text-[var(--app-text-secondary)]`}>
                          {row.code === 'TOC' ? `${fmtDec(row.prevYear, 1)}%` : fmtInt(row.prevYear)}
                        </td>
                        <td className={`${GRID_TD_CLASS} text-right tabular-nums font-semibold text-[var(--app-text-primary)]`}>
                          {row.code === 'TOC' ? `${fmtDec(row.currYear, 1)}%` : fmtInt(row.currYear)}
                        </td>
                        <td className={`${GRID_TD_CLASS} text-right`}>
                          <DynamicsPill pctOfPrev={row.pctOfPrev} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-2.5">
              <h2 className="text-sm font-semibold text-[var(--app-text-primary)] inline-flex items-center gap-2">
                <Buildings size={15} className="text-emerald-400" />
                <span>Turismo Nacional (Tabla C1)</span>
              </h2>
              <div className={GRID_WRAP_CLASS}>
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr>
                      <th scope="col" className={GRID_TH_CLASS}>Indicador</th>
                      <th scope="col" className={`${GRID_TH_CLASS} text-right`}>{data.prevYearLabel}</th>
                      <th scope="col" className={`${GRID_TH_CLASS} text-right`}>{data.currYearLabel}</th>
                      <th scope="col" className={`${GRID_TH_CLASS} text-right`}>%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.nationalIndicators.map((row) => (
                      <tr key={row.code} className="hover:bg-[var(--app-hover)]/50">
                        <td className={`${GRID_TD_CLASS} font-medium text-[var(--app-text-primary)]`}>
                          {row.label}
                        </td>
                        <td className={`${GRID_TD_CLASS} text-right tabular-nums text-[var(--app-text-secondary)]`}>
                          {row.code === 'TOC' ? `${fmtDec(row.prevYear, 1)}%` : fmtInt(row.prevYear)}
                        </td>
                        <td className={`${GRID_TD_CLASS} text-right tabular-nums font-semibold text-[var(--app-text-primary)]`}>
                          {row.code === 'TOC' ? `${fmtDec(row.currYear, 1)}%` : fmtInt(row.currYear)}
                        </td>
                        <td className={`${GRID_TD_CLASS} text-right`}>
                          <DynamicsPill pctOfPrev={row.pctOfPrev} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* Revenues Chart & Breakdown */}
          <section className={`${CLEAN_CARD_CLASS} p-4 sm:p-5 space-y-4`} style={PRISM_CARD_STYLE}>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-75"
              style={PRISM_RIM_STYLE}
            />
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--app-text-muted)] inline-flex items-center gap-1.5">
                <CurrencyDollar size={14} />
                <span>Ingresos de entidades turísticas por concepto (Miles de pesos · Tabla C13)</span>
              </h3>
              <span className="text-xs font-semibold tabular-nums text-[var(--app-text-primary)]">
                Total: {fmtDec(data.kpis.totalEntitiesRevenue.curr, 1)} MP ({fmtDec(data.kpis.totalEntitiesRevenue.pctOfPrev, 1)}%)
              </span>
            </div>

            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={revenueChartData} margin={{ top: 8, right: 8, left: -4, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--app-border)" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: 'var(--app-text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: 'var(--app-text-muted)', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={fmtCompact} />
                  <Tooltip content={<OneiTooltip unit="MP" />} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey={data.prevYearLabel} name={data.prevYearLabel} fill="var(--app-border-strong)" radius={[4, 4, 0, 0]} maxBarSize={28} />
                  <Bar dataKey={data.currYearLabel} name={data.currYearLabel} fill="#8b5cf6" radius={[4, 4, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Official Notes */}
          {data.notes.length > 0 && (
            <div className="text-[11px] text-[var(--app-text-muted)] space-y-1 px-1">
              <div className="font-medium text-[var(--app-text-secondary)] inline-flex items-center gap-1.5">
                <ChartBar size={13} />
                <span>Fuentes y notas oficiales ONEI</span>
              </div>
              {data.notes.map((n, i) => (
                <p key={i}>• {n}</p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
