import { useState, useMemo } from 'react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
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
  MagnifyingGlass,
  Warning,
  X
} from '@phosphor-icons/react'
import { type OneiTamiTurData } from '../../lib/oneiTamiTur'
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
  TABLE_HEAD_CELL_CLASS
} from './airbnbMarketTokens'

interface OneiTourismSectionProps {
  data: OneiTamiTurData
  syncing: boolean
  onSync: () => void
}

type OneiSubTab = 'panorama' | 'emisores' | 'perfil' | 'alojamiento'
type EmisoresMode = 'top' | 'all' | 'cce' | 'regions'
type CountrySortField = 'name' | 'prevYear' | 'currYear' | 'pctOfPrev' | 'sharePct'

const TEXT_COLLATOR = new Intl.Collator('es', { numeric: true, sensitivity: 'base' })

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

function deltaToneClass(pctOfPrev: number): string {
  if (pctOfPrev >= 100) return 'text-emerald-700 dark:text-emerald-400'
  if (pctOfPrev >= 65) return 'text-amber-700 dark:text-amber-400'
  return 'text-rose-700 dark:text-rose-400'
}

function DynamicsValue({ pctOfPrev }: { pctOfPrev: number }) {
  return (
    <span className={`font-medium tabular-nums whitespace-nowrap ${deltaToneClass(pctOfPrev)}`}>
      {fmtDec(pctOfPrev, 1)}%
    </span>
  )
}

export function OneiTourismSection({ data, syncing, onSync }: OneiTourismSectionProps) {
  const [subTab, setSubTab] = useState<OneiSubTab>('panorama')
  const [emisoresMode, setEmisoresMode] = useState<EmisoresMode>('top')
  const [countrySearch, setCountrySearch] = useState('')
  const [showAllCountries, setShowAllCountries] = useState(false)
  const [sortField, setSortField] = useState<CountrySortField>('currYear')
  const [sortAsc, setSortAsc] = useState(false)

  const monthlyChartData = useMemo(() => {
    return data.monthlyVisitors.map((row) => {
      const point: Record<string, string | number | null> = {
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
        name:
          m.name === 'Comunidad Cubana en el Exterior'
            ? 'Comunidad Cubana'
            : m.name === 'Estados Unidos de América'
            ? 'EE.UU.'
            : m.name === 'Federación Rusa'
            ? 'Rusia'
            : m.name,
        fullName: m.name,
        curr: m.currYear,
        sharePct: m.sharePct,
        pctOfPrev: m.pctOfPrev
      }))
  }, [data.selectedMarkets])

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

  const visibleCountries = showAllCountries ? filteredCountries : filteredCountries.slice(0, 60)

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
      ? Math.round((data.kpis.cubanCommunity.curr / data.kpis.internationalVisitors.curr) * 1000) /
        10
      : 0

  const linePalette = (idx: number, total: number) => {
    if (idx === total - 1) return { color: 'var(--app-accent)', width: 2.25, dash: undefined }
    if (idx === total - 2) return { color: 'var(--app-text-secondary)', width: 1.6, dash: undefined }
    if (idx === total - 3) return { color: 'var(--app-text-muted)', width: 1.25, dash: '4 3' }
    return { color: 'var(--app-border-strong)', width: 1.2, dash: '2 3' }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="text-xl sm:text-[22px] font-semibold tracking-tight text-[var(--app-text-primary)]">
                ONEI · TAMI TUR
              </h1>
              <StatusTag tone="accent">{data.periodLabel}</StatusTag>
            </div>
            <p className="text-[12.5px] text-[var(--app-text-secondary)]">
              Oficina Nacional de Estadística e Información · Corte {data.edition} · Publicado{' '}
              {data.generatedDate || '—'} · Sincronizado por {data.syncedBy}
              {data.syncedAt ? ` (${formatSyncedTime(data.syncedAt)})` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <a
              href={data.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-secondary)] hover:bg-[var(--app-hover)] text-xs font-medium text-[var(--app-text-primary)] transition-colors"
            >
              <span>Portal ONEI</span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </a>
            <button
              type="button"
              disabled={syncing}
              onClick={onSync}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-xs font-medium text-white transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <ArrowsClockwise size={13} className={syncing ? 'animate-spin' : ''} aria-hidden="true" />
              <span>{syncing ? 'Sincronizando…' : 'Actualizar datos'}</span>
            </button>
          </div>
        </div>

        <UnderlineTabs
          ariaLabel="Secciones de ONEI TAMI TUR"
          value={subTab}
          onChange={setSubTab}
          options={[
            { value: 'panorama', label: 'Panorama' },
            { value: 'emisores', label: 'Emisores', count: data.allCountries.length },
            { value: 'perfil', label: 'Perfil del viajero' },
            { value: 'alojamiento', label: 'Alojamiento e ingresos' }
          ]}
        />
      </header>

      {/* ================================================================== */}
      {/* TAB 1: PANORAMA                                                    */}
      {/* ================================================================== */}
      {subTab === 'panorama' && (
        <div role="tabpanel" className="space-y-6">
          {/* KPI Strip */}
          <div
            className={`${PANEL_CLASS} grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--app-border)]`}
          >
            <div className="p-4">
              <div className="text-xs text-[var(--app-text-secondary)]">
                Visitantes internacionales ({data.currYearLabel})
              </div>
              <div className="text-2xl font-semibold tabular-nums tracking-tight text-[var(--app-text-primary)] mt-1">
                {fmtInt(data.kpis.internationalVisitors.curr)}
              </div>
              <div className="text-xs mt-1 tabular-nums flex items-center gap-1.5 flex-wrap">
                <span className={`font-medium ${deltaToneClass(data.kpis.internationalVisitors.pctOfPrev)}`}>
                  {yoyVis > 0 ? '+' : ''}
                  {fmtDec(yoyVis, 1)}% YoY
                </span>
                <span className="text-[var(--app-text-muted)]">
                  · vs {fmtInt(data.kpis.internationalVisitors.prev)}
                </span>
              </div>
            </div>

            <div className="p-4">
              <div className="text-xs text-[var(--app-text-secondary)]">
                Total de viajeros ({data.currYearLabel})
              </div>
              <div className="text-2xl font-semibold tabular-nums tracking-tight text-[var(--app-text-primary)] mt-1">
                {fmtInt(data.kpis.totalTravelers.curr)}
              </div>
              <div className="text-xs mt-1 tabular-nums">
                <span className={`font-medium ${deltaToneClass(data.kpis.totalTravelers.pctOfPrev)}`}>
                  {fmtDec(data.kpis.totalTravelers.pctOfPrev, 1)}%
                </span>
                <span className="text-[var(--app-text-muted)]"> respecto a {data.prevYearLabel}</span>
              </div>
            </div>

            <div className="p-4">
              <div className="text-xs text-[var(--app-text-secondary)]">
                Comunidad Cubana Exterior
              </div>
              <div className="text-2xl font-semibold tabular-nums tracking-tight text-[var(--app-text-primary)] mt-1">
                {fmtInt(data.kpis.cubanCommunity.curr)}
              </div>
              <div className="text-xs text-[var(--app-text-secondary)] mt-1 tabular-nums">
                {fmtDec(cceShare, 1)}% del total ·{' '}
                <span className={`font-medium ${deltaToneClass(data.kpis.cubanCommunity.pctOfPrev)}`}>
                  {fmtDec(data.kpis.cubanCommunity.pctOfPrev, 1)}%
                </span>{' '}
                vs {data.prevYearLabel}
              </div>
            </div>

            <div className="p-4">
              <div className="text-xs text-[var(--app-text-secondary)]">
                Ocupación hotelera internacional
              </div>
              <div className="text-2xl font-semibold tabular-nums tracking-tight text-[var(--app-text-primary)] mt-1">
                {fmtDec(data.kpis.intlOccupancyRate.curr, 1)}%
              </div>
              <div className="text-xs text-[var(--app-text-secondary)] mt-1 tabular-nums">
                vs {fmtDec(data.kpis.intlOccupancyRate.prev, 1)}% ({data.prevYearLabel}) ·{' '}
                {fmtCompact(data.kpis.intlOvernights.curr)} pernoct.
              </div>
            </div>
          </div>

          {/* Strategic Insights */}
          {data.botInsights.length > 0 && (
            <section className={`${PANEL_CLASS} p-4 sm:p-5 space-y-2.5`}>
              <div className="flex items-baseline justify-between gap-2 flex-wrap">
                <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                  Lectura estratégica · ONEI × Airbnb Cuba
                </h2>
                <span className="text-xs text-[var(--app-text-muted)]">
                  Cruce con edición {data.edition}
                </span>
              </div>
              <div className="space-y-2 text-[13px] leading-relaxed text-[var(--app-text-secondary)] max-w-[75ch]">
                {data.botInsights.map((note, idx) => (
                  <p key={idx}>{note}</p>
                ))}
              </div>
            </section>
          )}

          {/* Monthly Multi-Year Comparison (Clean LineChart) */}
          <section className={`${PANEL_CLASS} p-4 sm:p-5 space-y-3`}>
            <div className="flex items-baseline justify-between flex-wrap gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                  Llegadas mensuales de visitantes internacionales
                </h2>
                <p className="text-xs text-[var(--app-text-secondary)] mt-0.5">
                  Serie mensual oficial ({data.monthlyYears.join(' · ')}) — Tabla M2 ONEI
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs tabular-nums text-[var(--app-text-secondary)] flex-wrap">
                {data.monthlyYears.map((yr, idx) => {
                  const style = linePalette(idx, data.monthlyYears.length)
                  return (
                    <span key={yr} className="inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="w-3 h-[2px] rounded-full"
                        style={{ background: style.color }}
                      />
                      <span>
                        {yr}:{' '}
                        <strong className="font-semibold text-[var(--app-text-primary)]">
                          {fmtCompact(data.monthlyTotals[yr] || 0)}
                        </strong>
                      </span>
                    </span>
                  )
                })}
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={monthlyChartData} margin={{ top: 10, right: 12, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--app-border)" vertical={false} />
                  <XAxis
                    dataKey="month"
                    tick={{ fill: 'var(--app-text-secondary)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: 'var(--app-text-secondary)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={fmtCompact}
                  />
                  <Tooltip content={<FlatChartTooltip unit="vis." />} />
                  {data.monthlyYears.map((yr, idx) => {
                    const style = linePalette(idx, data.monthlyYears.length)
                    const isLatest = idx === data.monthlyYears.length - 1
                    return (
                      <Line
                        key={yr}
                        type="monotone"
                        dataKey={yr}
                        name={yr}
                        stroke={style.color}
                        strokeWidth={style.width}
                        strokeDasharray={style.dash}
                        dot={isLatest ? { r: 2.5, fill: style.color, strokeWidth: 0 } : false}
                        activeDot={{ r: 4, fill: style.color, stroke: 'var(--app-bg-primary)', strokeWidth: 2 }}
                        connectNulls={false}
                      />
                    )
                  })}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Annual Evolution + Top Markets */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className={`${PANEL_CLASS} p-4 sm:p-5 space-y-3`}>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                  Serie anual al mismo corte (miles)
                </h2>
                <span className="text-xs text-[var(--app-text-muted)] tabular-nums">
                  {data.annualSeries[0]?.year}–{data.annualSeries[data.annualSeries.length - 1]?.year}
                </span>
              </div>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.annualSeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--app-border)" vertical={false} />
                    <XAxis
                      dataKey="year"
                      tick={{ fill: 'var(--app-text-secondary)', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: 'var(--app-text-secondary)', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${v}k`}
                    />
                    <Tooltip
                      cursor={{ fill: 'var(--app-hover)' }}
                      content={<FlatChartTooltip unit="mil" />}
                    />
                    <Bar dataKey="visitorsThousands" name="Visitantes (miles)" radius={[4, 4, 0, 0]} maxBarSize={42}>
                      {data.annualSeries.map((pt, i) => (
                        <Cell
                          key={pt.period}
                          fill={
                            i === data.annualSeries.length - 1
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

            <div className={`${PANEL_CLASS} p-4 sm:p-5 space-y-3`}>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                  Principales mercados emisores ({data.currYearLabel})
                </h2>
                <button
                  type="button"
                  onClick={() => setSubTab('emisores')}
                  className="text-xs font-medium text-[var(--app-accent)] hover:underline cursor-pointer"
                >
                  Ver todos ({data.allCountries.length})
                </button>
              </div>
              <div className="space-y-3 pt-1">
                {topMarketsChartData.slice(0, 7).map((m, idx) => {
                  const maxVal = topMarketsChartData[0]?.curr || 1
                  const widthPct = Math.max(3, Math.round((m.curr / maxVal) * 100))
                  return (
                    <div key={m.fullName} className="space-y-1">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="font-medium text-[var(--app-text-primary)] truncate">
                          {m.name}
                        </span>
                        <span className="tabular-nums text-[var(--app-text-secondary)] shrink-0">
                          <strong className="font-semibold text-[var(--app-text-primary)]">
                            {fmtInt(m.curr)}
                          </strong>
                          <span className="text-[var(--app-text-muted)]"> · {fmtDec(m.sharePct, 1)}% · </span>
                          <DynamicsValue pctOfPrev={m.pctOfPrev} />
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-[var(--app-bg-tertiary)] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${widthPct}%`,
                            background: idx === 0 ? 'var(--app-accent)' : 'var(--app-text-muted)'
                          }}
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
      {/* TAB 2: EMISORES                                                    */}
      {/* ================================================================== */}
      {subTab === 'emisores' && (
        <div role="tabpanel" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <SegmentedFilter
              ariaLabel="Agrupación de mercados emisores"
              value={emisoresMode}
              onChange={(mode) => {
                setEmisoresMode(mode)
                setShowAllCountries(false)
              }}
              options={[
                { value: 'top', label: 'Seleccionados', count: data.selectedMarkets.length },
                { value: 'all', label: 'Todos los países', count: data.allCountries.length },
                { value: 'cce', label: 'Comunidad Cubana', count: data.cubanCommunityByEmbarkation.length },
                { value: 'regions', label: 'Regiones', count: data.regions.length }
              ]}
            />

            {(emisoresMode === 'top' || emisoresMode === 'all') && (
              <div className="relative w-full sm:w-64">
                <MagnifyingGlass
                  size={14}
                  aria-hidden="true"
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--app-text-muted)] pointer-events-none"
                />
                <input
                  type="search"
                  aria-label="Buscar país emisor"
                  value={countrySearch}
                  onChange={(e) => setCountrySearch(e.target.value)}
                  placeholder="Filtrar país..."
                  className="w-full h-8 pl-8 pr-7 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] text-xs text-[var(--app-text-primary)] placeholder:text-[var(--app-text-muted)] focus:outline-none focus:border-[var(--app-accent)]"
                />
                {countrySearch && (
                  <button
                    type="button"
                    onClick={() => setCountrySearch('')}
                    aria-label="Limpiar búsqueda"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
            )}
          </div>

          <p className="text-xs text-[var(--app-text-muted)]">
            La columna «% vs {data.prevYearLabel}» muestra el volumen actual como porcentaje del mismo período de {data.prevYearLabel} (100% = sin cambios).
          </p>

          {(emisoresMode === 'top' || emisoresMode === 'all') && (
            <DataTableRegion label="Tabla de países emisores ONEI">
              <table className="w-full border-collapse min-w-[600px]">
                <caption className="sr-only">
                  Visitantes internacionales por país emisor ({data.currYearLabel} vs {data.prevYearLabel})
                </caption>
                <thead>
                  <tr>
                    {(
                      [
                        ['name', 'País / Mercado', 'left'],
                        ['prevYear', data.prevYearLabel, 'right'],
                        ['currYear', data.currYearLabel, 'right'],
                        ['pctOfPrev', `% vs ${data.prevYearLabel}`, 'right'],
                        ['sharePct', `Cuota ${data.currYearLabel}`, 'right']
                      ] as [CountrySortField, string, 'left' | 'right'][]
                    ).map(([field, label, align]) => (
                      <th
                        key={field}
                        scope="col"
                        aria-sort={
                          sortField === field ? (sortAsc ? 'ascending' : 'descending') : undefined
                        }
                        className="p-0 border-b border-[var(--app-border)] bg-[var(--app-bg-tertiary)]/75 whitespace-nowrap"
                      >
                        <button
                          type="button"
                          aria-description="Ordenable"
                          onClick={() => handleSort(field)}
                          className={`w-full py-2.5 px-3 text-[12px] font-medium text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] inline-flex items-center gap-1 cursor-pointer transition-colors ${
                            align === 'right' ? 'justify-end' : 'justify-start'
                          }`}
                        >
                          <span>{label}</span>
                          <SortCaret active={sortField === field} asc={sortAsc} />
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visibleCountries.map((c) => (
                    <tr
                      key={`${c.code}-${c.name}`}
                      className="hover:bg-[var(--app-hover)] transition-colors last:[&>th]:border-b-0 last:[&>td]:border-b-0"
                    >
                      <th scope="row" className={`${TABLE_CELL_CLASS} text-left font-medium text-[var(--app-text-primary)]`}>
                        {c.name}
                      </th>
                      <td className={`${TABLE_CELL_CLASS} text-right tabular-nums text-[var(--app-text-secondary)]`}>
                        {fmtInt(c.prevYear)}
                      </td>
                      <td className={`${TABLE_CELL_CLASS} text-right tabular-nums font-semibold text-[var(--app-text-primary)]`}>
                        {fmtInt(c.currYear)}
                      </td>
                      <td className={`${TABLE_CELL_CLASS} text-right`}>
                        <DynamicsValue pctOfPrev={c.pctOfPrev} />
                      </td>
                      <td className={`${TABLE_CELL_CLASS} text-right tabular-nums text-[var(--app-text-secondary)]`}>
                        {fmtDec(c.sharePct, emisoresMode === 'all' ? 2 : 1)}%
                      </td>
                    </tr>
                  ))}
                  {filteredCountries.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs text-[var(--app-text-muted)]">
                        No se encontraron países para «{countrySearch}».
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>

              {filteredCountries.length > 60 && (
                <div className="px-3.5 py-2.5 border-t border-[var(--app-border)] bg-[var(--app-bg-secondary)] flex items-center justify-between text-xs text-[var(--app-text-secondary)]">
                  <span>
                    Mostrando {visibleCountries.length} de {filteredCountries.length} países
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAllCountries((v) => !v)}
                    className="font-medium text-[var(--app-accent)] hover:underline cursor-pointer"
                  >
                    {showAllCountries ? 'Mostrar menos' : `Mostrar todos (${filteredCountries.length})`}
                  </button>
                </div>
              )}
            </DataTableRegion>
          )}

          {emisoresMode === 'cce' && (
            <DataTableRegion label="Comunidad Cubana por país de embarque">
              <table className="w-full border-collapse min-w-[540px]">
                <caption className="sr-only">
                  Llegadas de la Comunidad Cubana en el Exterior por país de embarque
                </caption>
                <thead>
                  <tr>
                    <th scope="col" className={TABLE_HEAD_CELL_CLASS}>País de embarque</th>
                    <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>{data.prevYearLabel}</th>
                    <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>{data.currYearLabel}</th>
                    <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>% vs {data.prevYearLabel}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.cubanCommunityByEmbarkation.map((row) => (
                    <tr
                      key={row.code}
                      className="hover:bg-[var(--app-hover)] transition-colors last:[&>th]:border-b-0 last:[&>td]:border-b-0"
                    >
                      <th scope="row" className={`${TABLE_CELL_CLASS} text-left font-medium text-[var(--app-text-primary)]`}>
                        {row.name}
                      </th>
                      <td className={`${TABLE_CELL_CLASS} text-right tabular-nums text-[var(--app-text-secondary)]`}>
                        {fmtInt(row.prevYear)}
                      </td>
                      <td className={`${TABLE_CELL_CLASS} text-right tabular-nums font-semibold text-[var(--app-text-primary)]`}>
                        {fmtInt(row.currYear)}
                      </td>
                      <td className={`${TABLE_CELL_CLASS} text-right`}>
                        <DynamicsValue pctOfPrev={row.pctOfPrev} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </DataTableRegion>
          )}

          {emisoresMode === 'regions' && (
            <DataTableRegion label="Visitantes por región geográfica">
              <table className="w-full border-collapse min-w-[580px]">
                <caption className="sr-only">Visitantes internacionales por región geográfica</caption>
                <thead>
                  <tr>
                    <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Región geográfica</th>
                    <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>{data.prevYearLabel}</th>
                    <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>{data.currYearLabel}</th>
                    <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>% vs {data.prevYearLabel}</th>
                    <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>Cuota {data.currYearLabel}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.regions.map((r) => (
                    <tr
                      key={r.code}
                      className={`${
                        r.isMacroRegion ? 'bg-[var(--app-bg-secondary)] font-semibold' : ''
                      } hover:bg-[var(--app-hover)] transition-colors last:[&>th]:border-b-0 last:[&>td]:border-b-0`}
                    >
                      <th
                        scope="row"
                        className={`${TABLE_CELL_CLASS} text-left ${
                          r.isMacroRegion
                            ? 'font-semibold text-[var(--app-text-primary)]'
                            : 'pl-6 font-normal text-[var(--app-text-secondary)]'
                        }`}
                      >
                        {r.name}
                      </th>
                      <td className={`${TABLE_CELL_CLASS} text-right tabular-nums text-[var(--app-text-secondary)]`}>
                        {fmtInt(r.prevYear)}
                      </td>
                      <td className={`${TABLE_CELL_CLASS} text-right tabular-nums text-[var(--app-text-primary)]`}>
                        {fmtInt(r.currYear)}
                      </td>
                      <td className={`${TABLE_CELL_CLASS} text-right`}>
                        <DynamicsValue pctOfPrev={r.pctOfPrev} />
                      </td>
                      <td className={`${TABLE_CELL_CLASS} text-right tabular-nums text-[var(--app-text-secondary)]`}>
                        {fmtDec(r.sharePct, 1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </DataTableRegion>
          )}
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 3: PERFIL DEL VIAJERO                                          */}
      {/* ================================================================== */}
      {subTab === 'perfil' && (
        <div role="tabpanel" className="space-y-6">
          {/* Travel Purposes — flat hairline-divided grid, no nested cards */}
          <section className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                Motivos de viaje (Tabla C12)
              </h2>
              <span className="text-xs text-[var(--app-text-muted)]">
                {data.currYearLabel} vs {data.prevYearLabel}
              </span>
            </div>
            <div
              className={`${PANEL_CLASS} grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--app-border)]`}
            >
              {data.travelPurposes.map((p) => (
                <div key={p.code} className="p-4 space-y-1">
                  <div className="text-xs text-[var(--app-text-secondary)] truncate" title={p.purpose}>
                    {p.purpose}
                  </div>
                  <div className="text-xl font-semibold tabular-nums text-[var(--app-text-primary)]">
                    {fmtInt(p.currYear)}
                  </div>
                  <div className="flex items-center justify-between text-xs pt-0.5 tabular-nums">
                    <span className="text-[var(--app-text-muted)]">{fmtDec(p.sharePct, 1)}% cuota</span>
                    <DynamicsValue pctOfPrev={p.pctOfPrev} />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Demographics + Resident Departures */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            <div className={`${PANEL_CLASS} p-4 sm:p-5 space-y-3`}>
              <div className="flex items-baseline justify-between gap-2 flex-wrap">
                <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                  Visitantes por edad y sexo (Tabla C11)
                </h2>
                <span className="text-xs text-[var(--app-text-secondary)] tabular-nums">
                  H {demographicsTotals.malePct}% · M {demographicsTotals.femalePct}%
                </span>
              </div>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.demographics} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--app-border)" vertical={false} />
                    <XAxis
                      dataKey="ageGroup"
                      tick={{ fill: 'var(--app-text-secondary)', fontSize: 10.5 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: 'var(--app-text-secondary)', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={fmtCompact}
                    />
                    <Tooltip
                      cursor={{ fill: 'var(--app-hover)' }}
                      content={<FlatChartTooltip unit="vis." />}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="male" name="Masculino" fill="var(--app-accent)" radius={[3, 3, 0, 0]} maxBarSize={22} />
                    <Bar dataKey="female" name="Femenino" fill="var(--app-text-muted)" radius={[3, 3, 0, 0]} maxBarSize={22} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-baseline justify-between gap-2 flex-wrap">
                <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                  Salida de cubanos residentes (Tabla M4)
                </h2>
                <span className="text-xs font-medium tabular-nums text-[var(--app-text-secondary)]">
                  Total: <strong className="text-[var(--app-text-primary)]">{fmtInt(data.kpis.residentDepartures.curr)}</strong> ({fmtDec(data.kpis.residentDepartures.pctOfPrev, 1)}%)
                </span>
              </div>
              <DataTableRegion label="Destinos de salida de cubanos residentes">
                <table className="w-full border-collapse min-w-[360px]">
                  <caption className="sr-only">Salida de cubanos residentes por país de destino</caption>
                  <thead>
                    <tr>
                      <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Destino</th>
                      <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>{data.prevYearLabel}</th>
                      <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>{data.currYearLabel}</th>
                      <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>% vs {data.prevYearLabel}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.residentDepartures.slice(0, 8).map((row) => (
                      <tr
                        key={row.code}
                        className="hover:bg-[var(--app-hover)] transition-colors last:[&>th]:border-b-0 last:[&>td]:border-b-0"
                      >
                        <th scope="row" className={`${TABLE_CELL_CLASS} text-left font-medium text-[var(--app-text-primary)]`}>
                          {row.country}
                        </th>
                        <td className={`${TABLE_CELL_CLASS} text-right tabular-nums text-[var(--app-text-secondary)]`}>
                          {fmtInt(row.prevYear)}
                        </td>
                        <td className={`${TABLE_CELL_CLASS} text-right tabular-nums font-semibold text-[var(--app-text-primary)]`}>
                          {fmtInt(row.currYear)}
                        </td>
                        <td className={`${TABLE_CELL_CLASS} text-right`}>
                          <DynamicsValue pctOfPrev={row.pctOfPrev} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </DataTableRegion>
            </div>
          </section>
        </div>
      )}

      {/* ================================================================== */}
      {/* TAB 4: ALOJAMIENTO E INGRESOS                                      */}
      {/* ================================================================== */}
      {subTab === 'alojamiento' && (
        <div role="tabpanel" className="space-y-6">
          {data.form1394Notice && (
            <div className="rounded-[10px] border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
              <Warning size={15} className="text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{data.form1394Notice}</span>
            </div>
          )}

          {/* International vs National Indicators */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2.5">
              <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                Turismo Internacional (Tabla C4)
              </h2>
              <DataTableRegion label="Indicadores hoteleros de turismo internacional">
                <table className="w-full border-collapse min-w-[400px]">
                  <caption className="sr-only">Indicadores de turismo internacional</caption>
                  <thead>
                    <tr>
                      <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Indicador</th>
                      <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>{data.prevYearLabel}</th>
                      <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>{data.currYearLabel}</th>
                      <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.internationalIndicators.map((row) => (
                      <tr
                        key={row.code}
                        className="hover:bg-[var(--app-hover)] transition-colors last:[&>th]:border-b-0 last:[&>td]:border-b-0"
                      >
                        <th scope="row" className={`${TABLE_CELL_CLASS} text-left font-medium text-[var(--app-text-primary)]`}>
                          {row.label}
                        </th>
                        <td className={`${TABLE_CELL_CLASS} text-right tabular-nums text-[var(--app-text-secondary)]`}>
                          {row.code === 'TOC' ? `${fmtDec(row.prevYear, 1)}%` : fmtInt(row.prevYear)}
                        </td>
                        <td className={`${TABLE_CELL_CLASS} text-right tabular-nums font-semibold text-[var(--app-text-primary)]`}>
                          {row.code === 'TOC' ? `${fmtDec(row.currYear, 1)}%` : fmtInt(row.currYear)}
                        </td>
                        <td className={`${TABLE_CELL_CLASS} text-right`}>
                          <DynamicsValue pctOfPrev={row.pctOfPrev} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </DataTableRegion>
            </div>

            <div className="space-y-2.5">
              <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                Turismo Nacional (Tabla C1)
              </h2>
              <DataTableRegion label="Indicadores hoteleros de turismo nacional">
                <table className="w-full border-collapse min-w-[400px]">
                  <caption className="sr-only">Indicadores de turismo nacional</caption>
                  <thead>
                    <tr>
                      <th scope="col" className={TABLE_HEAD_CELL_CLASS}>Indicador</th>
                      <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>{data.prevYearLabel}</th>
                      <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>{data.currYearLabel}</th>
                      <th scope="col" className={`${TABLE_HEAD_CELL_CLASS} text-right`}>%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.nationalIndicators.map((row) => (
                      <tr
                        key={row.code}
                        className="hover:bg-[var(--app-hover)] transition-colors last:[&>th]:border-b-0 last:[&>td]:border-b-0"
                      >
                        <th scope="row" className={`${TABLE_CELL_CLASS} text-left font-medium text-[var(--app-text-primary)]`}>
                          {row.label}
                        </th>
                        <td className={`${TABLE_CELL_CLASS} text-right tabular-nums text-[var(--app-text-secondary)]`}>
                          {row.code === 'TOC' ? `${fmtDec(row.prevYear, 1)}%` : fmtInt(row.prevYear)}
                        </td>
                        <td className={`${TABLE_CELL_CLASS} text-right tabular-nums font-semibold text-[var(--app-text-primary)]`}>
                          {row.code === 'TOC' ? `${fmtDec(row.currYear, 1)}%` : fmtInt(row.currYear)}
                        </td>
                        <td className={`${TABLE_CELL_CLASS} text-right`}>
                          <DynamicsValue pctOfPrev={row.pctOfPrev} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </DataTableRegion>
            </div>
          </section>

          {/* Revenues Chart */}
          <section className={`${PANEL_CLASS} p-4 sm:p-5 space-y-4`}>
            <div className="flex items-baseline justify-between flex-wrap gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                  Ingresos de entidades turísticas por concepto (Tabla C13)
                </h2>
                <p className="text-xs text-[var(--app-text-secondary)] mt-0.5">
                  Expresado en miles de pesos (MP) · Alojamiento:{' '}
                  {fmtDec(data.kpis.lodgingRevenue.curr, 1)} MP ({fmtDec(data.kpis.lodgingRevenue.pctOfPrev, 1)}%)
                </p>
              </div>
              <span className="text-xs font-semibold tabular-nums text-[var(--app-text-primary)]">
                Total: {fmtDec(data.kpis.totalEntitiesRevenue.curr, 1)} MP (
                <DynamicsValue pctOfPrev={data.kpis.totalEntitiesRevenue.pctOfPrev} />)
              </span>
            </div>

            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={revenueChartData} margin={{ top: 8, right: 8, left: -4, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--app-border)" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: 'var(--app-text-secondary)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: 'var(--app-text-secondary)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={fmtCompact}
                  />
                  <Tooltip
                    cursor={{ fill: 'var(--app-hover)' }}
                    content={<FlatChartTooltip unit="MP" />}
                  />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar
                    dataKey={data.prevYearLabel}
                    name={data.prevYearLabel}
                    fill="var(--app-border-strong)"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={28}
                  />
                  <Bar
                    dataKey={data.currYearLabel}
                    name={data.currYearLabel}
                    fill="var(--app-accent)"
                    radius={[3, 3, 0, 0]}
                    maxBarSize={28}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Official Notes */}
          {data.notes.length > 0 && (
            <footer className="text-xs text-[var(--app-text-muted)] space-y-1 border-t border-[var(--app-border)] pt-3">
              <div className="font-medium text-[var(--app-text-secondary)]">
                Fuentes y notas oficiales ONEI
              </div>
              {data.notes.map((n, i) => (
                <p key={i}>{n}</p>
              ))}
            </footer>
          )}
        </div>
      )}
    </div>
  )
}
