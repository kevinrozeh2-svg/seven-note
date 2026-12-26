import React from 'react'
import { ArrowRight } from '@phosphor-icons/react'
import { type AirbnbMarket } from '../../lib/airbnbMarket'
import { CUBA_CORRIDOR_PROVINCES } from './cubaCorridorPaths'

export type MapMetricKey = 'rev' | 'active' | 'drop' | 'leads'

export interface MapMetricConfig {
  label: string
  caption: string
  baseColor: string
  max: number
  getVal: (m: AirbnbMarket) => number
  format: (m: AirbnbMarket) => string
}

interface CubaMarketMapProps {
  markets: AirbnbMarket[]
  selectedMarketId: string
  onSelectMarket: (id: string) => void
  onOpenMarket: (id: string) => void
  mapMetric: MapMetricKey
  metricConfig: MapMetricConfig
}

const PIN_COORDS: Record<
  string,
  { x: number; y: number; lx: number; ly: number; align: 'start' | 'middle' | 'end' }
> = {
  vinales: { x: 96, y: 52, lx: 64, ly: -18, align: 'middle' },
  habana: { x: 189, y: 14, lx: 188, ly: -24, align: 'middle' },
  varadero: { x: 252, y: 18, lx: 318, ly: -24, align: 'middle' },
  cienfuegos: { x: 320, y: 82, lx: 256, ly: 162, align: 'middle' },
  trinidad: { x: 380, y: 112, lx: 382, ly: 164, align: 'middle' }
}

const CHOROPLETH_STEPS = [22, 42, 65, 92]

function getChoroplethFill(baseColor: string, ratio: number): string {
  const step =
    ratio <= 0.15
      ? CHOROPLETH_STEPS[0]
      : ratio <= 0.45
      ? CHOROPLETH_STEPS[1]
      : ratio <= 0.75
      ? CHOROPLETH_STEPS[2]
      : CHOROPLETH_STEPS[3]
  return `color-mix(in srgb, ${baseColor} ${step}%, var(--app-bg-secondary))`
}

export function CubaMarketMap({
  markets,
  selectedMarketId,
  onSelectMarket,
  onOpenMarket,
  metricConfig
}: CubaMarketMapProps) {
  const marketById = (id: string | null) => (id ? markets.find((m) => m.id === id) : undefined)
  const selectedMarket = marketById(selectedMarketId) || markets[0]

  const getProvinceFill = (marketId: string | null) => {
    const m = marketById(marketId)
    if (!m) return 'color-mix(in srgb, var(--app-text-primary) 7%, var(--app-bg-secondary))'
    const ratio = metricConfig.getVal(m) / (metricConfig.max || 1)
    return getChoroplethFill(metricConfig.baseColor, ratio)
  }

  const handleKeyActivate = (e: React.KeyboardEvent, marketId: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      onSelectMarket(marketId)
    }
  }

  return (
    <div className="space-y-3">
      <div className="relative w-full rounded-[10px] overflow-hidden border border-[var(--app-border)] bg-[var(--app-bg-tertiary)]">
        <svg
          viewBox="-22 -48 476 238"
          className="w-full h-auto block select-none"
          role="group"
          aria-label="Mapa provincial interactivo del corredor Occidente–Centro de Cuba (Viñales hasta Trinidad)"
        >
          {/* Ocean Surface (Theme-aware) */}
          <rect x="-22" y="-48" width="476" height="238" fill="var(--app-bg-tertiary)" />

          {/* Subtle Cartographic Grid */}
          <g stroke="var(--app-border)" strokeWidth="0.6">
            <line x1="-22" y1="20" x2="454" y2="20" strokeDasharray="2 4" />
            <line x1="-22" y1="75" x2="454" y2="75" strokeDasharray="2 4" />
            <line x1="-22" y1="130" x2="454" y2="130" strokeDasharray="2 4" />
            <line x1="95" y1="-48" x2="95" y2="190" strokeDasharray="2 4" />
            <line x1="215" y1="-48" x2="215" y2="190" strokeDasharray="2 4" />
            <line x1="335" y1="-48" x2="335" y2="190" strokeDasharray="2 4" />
          </g>

          {/* Sea Labels */}
          <text
            x="12"
            y="168"
            fill="var(--app-text-muted)"
            fillOpacity="0.45"
            fontSize="6"
            letterSpacing="0.2em"
            fontWeight="600"
          >
            MAR CARIBE
          </text>
          <text
            x="386"
            y="18"
            fill="var(--app-text-muted)"
            fillOpacity="0.45"
            fontSize="6"
            letterSpacing="0.18em"
            fontWeight="600"
            textAnchor="end"
          >
            OCÉANO ATLÁNTICO
          </text>

          {/* Provincial Divisions */}
          <g>
            {CUBA_CORRIDOR_PROVINCES.map((prov) => {
              const isActiveMarket = Boolean(prov.marketId)
              const market = marketById(prov.marketId)
              const isSel = Boolean(prov.marketId && prov.marketId === selectedMarketId)
              return (
                <path
                  key={prov.key}
                  d={prov.d}
                  fill={getProvinceFill(prov.marketId)}
                  stroke={
                    isSel
                      ? 'var(--app-text-primary)'
                      : isActiveMarket
                      ? 'var(--app-border-strong)'
                      : 'var(--app-border)'
                  }
                  strokeWidth={isSel ? 1.35 : isActiveMarket ? 0.85 : 0.6}
                  strokeLinejoin="round"
                  tabIndex={isActiveMarket ? 0 : undefined}
                  role={isActiveMarket ? 'button' : undefined}
                  aria-pressed={isActiveMarket ? isSel : undefined}
                  aria-label={
                    market
                      ? `${market.name}: ${metricConfig.caption} ${metricConfig.format(market)}`
                      : undefined
                  }
                  className={
                    isActiveMarket
                      ? 'cursor-pointer transition-opacity duration-150 hover:opacity-90 focus-visible:outline-none'
                      : ''
                  }
                  onClick={
                    isActiveMarket && prov.marketId
                      ? () => onSelectMarket(prov.marketId!)
                      : undefined
                  }
                  onDoubleClick={
                    isActiveMarket && prov.marketId
                      ? () => onOpenMarket(prov.marketId!)
                      : undefined
                  }
                  onKeyDown={
                    isActiveMarket && prov.marketId
                      ? (e) => handleKeyActivate(e, prov.marketId!)
                      : undefined
                  }
                >
                  <title>{prov.name}</title>
                </path>
              )
            })}
          </g>

          {/* Corridor Route */}
          <path
            d="M 96,52 Q 146,24 189,14 Q 222,12 252,18 Q 290,52 320,82 Q 352,98 380,112"
            fill="none"
            stroke="var(--app-text-muted)"
            strokeOpacity="0.45"
            strokeWidth="0.9"
            strokeDasharray="2.5 2.5"
            pointerEvents="none"
          />

          {/* Market Pins & Callouts */}
          {markets.map((m) => {
            const pos = PIN_COORDS[m.id]
            if (!pos) return null
            const isSel = m.id === selectedMarketId
            const ratio = metricConfig.getVal(m) / (metricConfig.max || 1)
            const r = Math.max(3, Math.min(5.2, 3 + ratio * 2.2))
            const valText = metricConfig.format(m)

            const pillW = 88
            const pillH = 24
            const pillX =
              pos.align === 'start'
                ? pos.lx
                : pos.align === 'end'
                ? pos.lx - pillW
                : pos.lx - pillW / 2
            const pillY = pos.ly - pillH / 2
            const leaderEndY = pos.ly < pos.y ? pillY + pillH : pillY

            return (
              <g
                key={m.id}
                role="button"
                tabIndex={0}
                aria-pressed={isSel}
                aria-label={`${m.name}: ${metricConfig.caption} ${valText}`}
                className="cursor-pointer focus-visible:outline-none"
                onClick={() => onSelectMarket(m.id)}
                onDoubleClick={() => onOpenMarket(m.id)}
                onKeyDown={(e) => handleKeyActivate(e, m.id)}
              >
                <line
                  x1={pos.x}
                  y1={pos.y}
                  x2={pillX + pillW / 2}
                  y2={leaderEndY}
                  stroke={isSel ? 'var(--app-accent)' : 'var(--app-border-strong)'}
                  strokeWidth={isSel ? 1 : 0.7}
                  strokeDasharray={isSel ? undefined : '1.5 1.5'}
                />

                {isSel && (
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r={r + 3}
                    fill="none"
                    stroke="var(--app-accent)"
                    strokeWidth="1"
                  />
                )}

                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={r}
                  fill={isSel ? 'var(--app-accent)' : 'var(--app-text-primary)'}
                  stroke="var(--app-bg-primary)"
                  strokeWidth="1.2"
                />

                <rect
                  x={pillX}
                  y={pillY}
                  width={pillW}
                  height={pillH}
                  rx="4"
                  fill="var(--app-bg-overlay)"
                  stroke={isSel ? 'var(--app-accent)' : 'var(--app-border-strong)'}
                  strokeWidth={isSel ? 1.1 : 0.7}
                />
                <text
                  x={pillX + 6}
                  y={pillY + 9.8}
                  fontSize="7.4"
                  fontWeight="600"
                  fill="var(--app-text-primary)"
                >
                  #{m.rank} {m.name}
                </text>
                <text
                  x={pillX + 6}
                  y={pillY + 19.2}
                  fontSize="7"
                  fontWeight="500"
                  fill={isSel ? 'var(--app-accent)' : 'var(--app-text-secondary)'}
                >
                  {valText}
                </text>
              </g>
            )
          })}
        </svg>

        {/* Scale Legend */}
        <div className="flex items-center justify-between gap-3 flex-wrap px-3.5 py-2 border-t border-[var(--app-border)] bg-[var(--app-bg-secondary)] text-[11px] text-[var(--app-text-secondary)]">
          <span>{metricConfig.caption}</span>
          <div className="flex items-center gap-1.5">
            <span className="text-[var(--app-text-muted)]">Menor</span>
            <div className="flex items-center gap-1" aria-hidden="true">
              {CHOROPLETH_STEPS.map((pct) => (
                <span
                  key={pct}
                  className="w-3.5 h-2 rounded-[2px] border border-[var(--app-border)]"
                  style={{
                    background: `color-mix(in srgb, ${metricConfig.baseColor} ${pct}%, var(--app-bg-secondary))`
                  }}
                />
              ))}
            </div>
            <span className="text-[var(--app-text-muted)]">Mayor</span>
          </div>
        </div>
      </div>

      {/* Selected Market Quick Preview Strip */}
      {selectedMarket && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-3.5 py-2.5 rounded-[10px] border border-[var(--app-border)] bg-[var(--app-bg-primary)]">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
            <div className="font-semibold text-[var(--app-text-primary)]">
              #{selectedMarket.rank} {selectedMarket.name}
              <span className="font-normal text-[var(--app-text-muted)] ml-1.5">
                {selectedMarket.subname}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[var(--app-text-secondary)] tabular-nums">
              <span>
                Ingreso{' '}
                <strong className="font-medium text-[var(--app-text-primary)]">
                  ${selectedMarket.annualRevenue.toLocaleString('en-US')}
                </strong>{' '}
                <span
                  className={
                    selectedMarket.revenueYoYPositive
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }
                >
                  ({selectedMarket.revenueYoY})
                </span>
              </span>
              <span>
                Activos{' '}
                <strong className="font-medium text-[var(--app-text-primary)]">
                  {selectedMarket.activeListings.toLocaleString('en-US')}
                </strong>
              </span>
              <span>
                Purga{' '}
                <strong className="font-medium text-amber-700 dark:text-amber-400">
                  -{selectedMarket.supplyDropPct}%
                </strong>
              </span>
              <span>
                Leads{' '}
                <strong className="font-medium text-[var(--app-text-primary)]">
                  {selectedMarket.leadsActive}
                </strong>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenMarket(selectedMarket.id)}
            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-secondary)] hover:bg-[var(--app-hover)] text-xs font-medium text-[var(--app-text-primary)] transition-colors cursor-pointer self-start sm:self-auto shrink-0"
          >
            <span>Abrir ficha</span>
            <ArrowRight size={12} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  )
}
