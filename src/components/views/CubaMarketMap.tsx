import { type AirbnbMarket } from '../../lib/airbnbMarket'
import { CUBA_CORRIDOR_PROVINCES } from './cubaCorridorPaths'

export type MapMetricKey = 'rev' | 'active' | 'drop' | 'leads'

export interface MapMetricConfig {
  label: string
  caption: string
  palette: string[]
  max: number
  getVal: (m: AirbnbMarket) => number
  format: (m: AirbnbMarket) => string
}

interface CubaMarketMapProps {
  markets: AirbnbMarket[]
  selectedMarketId: string
  onSelectMarket: (id: string) => void
  mapMetric: MapMetricKey
  metricConfig: MapMetricConfig
}

// Exact pin & non-overlapping callout positions in the PNG coordinate space (x: 0..430, y: 6..141)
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

export function CubaMarketMap({
  markets,
  selectedMarketId,
  onSelectMarket,
  metricConfig
}: CubaMarketMapProps) {
  const marketById = (id: string | null) => (id ? markets.find((m) => m.id === id) : undefined)

  const getProvinceFill = (marketId: string | null) => {
    const m = marketById(marketId)
    if (!m) return '#222224'
    const ratio = metricConfig.getVal(m) / (metricConfig.max || 1)
    if (ratio <= 0.15) return metricConfig.palette[0]
    if (ratio <= 0.45) return metricConfig.palette[1]
    if (ratio <= 0.75) return metricConfig.palette[2]
    return metricConfig.palette[3]
  }

  return (
    <div className="relative w-full rounded-xl overflow-hidden border border-[var(--app-border-strong)] bg-[var(--app-bg-tertiary)]">
      <svg
        viewBox="-22 -48 476 238"
        className="w-full h-auto block select-none"
        role="img"
        aria-label="Mapa provincial interactivo del corredor Occidente–Centro de Cuba (Viñales hasta Trinidad)"
      >
        <defs>
          <radialGradient id="cuba-corridor-ocean" cx="46%" cy="48%" r="65%">
            <stop offset="0%" stopColor="#1c1c1e" stopOpacity="1" />
            <stop offset="100%" stopColor="#121213" stopOpacity="1" />
          </radialGradient>

          <filter id="corridor-shadow" x="-8%" y="-12%" width="116%" height="128%">
            <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#000000" floodOpacity="0.55" />
          </filter>

          <filter id="corridor-pin-glow" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Deep Ocean Background */}
        <rect x="-22" y="-48" width="476" height="238" fill="url(#cuba-corridor-ocean)" />

        {/* Subtle Cartographic Grid */}
        <g stroke="rgba(255,255,255,0.035)" strokeWidth="0.6">
          <line x1="-22" y1="20" x2="454" y2="20" strokeDasharray="2 4" />
          <line x1="-22" y1="75" x2="454" y2="75" strokeDasharray="2 4" />
          <line x1="-22" y1="130" x2="454" y2="130" strokeDasharray="2 4" />
          <line x1="95" y1="-48" x2="95" y2="190" strokeDasharray="2 4" />
          <line x1="215" y1="-48" x2="215" y2="190" strokeDasharray="2 4" />
          <line x1="335" y1="-48" x2="335" y2="190" strokeDasharray="2 4" />
        </g>

        {/* Subtle Sea Labels */}
        <text x="12" y="168" fill="rgba(255,255,255,0.14)" fontSize="6.2" letterSpacing="0.24em" fontWeight="600">
          MAR CARIBE
        </text>
        <text x="386" y="18" fill="rgba(255,255,255,0.14)" fontSize="6.2" letterSpacing="0.2em" fontWeight="600" textAnchor="end">
          OCÉANO ATLÁNTICO
        </text>

        {/* Exact Provincial Divisions from Pinar del Río to Sancti Spíritus (Trinidad) */}
        <g filter="url(#corridor-shadow)">
          {CUBA_CORRIDOR_PROVINCES.map((prov) => {
            const isActiveMarket = Boolean(prov.marketId)
            const isSel = Boolean(prov.marketId && prov.marketId === selectedMarketId)
            return (
              <path
                key={prov.key}
                d={prov.d}
                fill={getProvinceFill(prov.marketId)}
                stroke={
                  isSel
                    ? '#ffffff'
                    : isActiveMarket
                    ? 'rgba(255,255,255,0.34)'
                    : 'rgba(255,255,255,0.14)'
                }
                strokeWidth={isSel ? 1.4 : isActiveMarket ? 0.85 : 0.65}
                strokeLinejoin="round"
                className={
                  isActiveMarket
                    ? 'cursor-pointer transition-all duration-150 hover:brightness-125'
                    : ''
                }
                onClick={isActiveMarket && prov.marketId ? () => onSelectMarket(prov.marketId!) : undefined}
              >
                <title>{prov.name}</title>
              </path>
            )
          })}
        </g>

        {/* Tourist Corridor Connecting Route */}
        <path
          d="M 96,52 Q 146,24 189,14 Q 222,12 252,18 Q 290,52 320,82 Q 352,98 380,112"
          fill="none"
          stroke="rgba(196, 181, 253, 0.45)"
          strokeWidth="1"
          strokeDasharray="2.5 2.5"
          pointerEvents="none"
        />

        {/* Market Pins & Crisp Callout Pills */}
        {markets.map((m) => {
          const pos = PIN_COORDS[m.id]
          if (!pos) return null
          const isSel = m.id === selectedMarketId
          const ratio = metricConfig.getVal(m) / (metricConfig.max || 1)
          const r = Math.max(3.2, Math.min(5.6, 3.2 + ratio * 2.4))
          const valText = metricConfig.format(m)

          const pillW = 86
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
              className="cursor-pointer"
              onClick={() => onSelectMarket(m.id)}
            >
              {/* Leader line */}
              <line
                x1={pos.x}
                y1={pos.y}
                x2={pillX + pillW / 2}
                y2={leaderEndY}
                stroke={isSel ? '#c4b5fd' : 'rgba(255,255,255,0.32)'}
                strokeWidth={isSel ? 1 : 0.7}
                strokeDasharray={isSel ? undefined : '1.5 1.5'}
              />

              {/* Selected halo */}
              {isSel && (
                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={r + 3.8}
                  fill="rgba(139, 92, 246, 0.34)"
                  stroke="#c4b5fd"
                  strokeWidth="0.9"
                  filter="url(#corridor-pin-glow)"
                />
              )}

              {/* Pin dot */}
              <circle
                cx={pos.x}
                cy={pos.y}
                r={r}
                fill={isSel ? '#a78bfa' : '#f8fafc'}
                stroke="#07090e"
                strokeWidth="1.2"
              />

              {/* Callout Pill */}
              <rect
                x={pillX}
                y={pillY}
                width={pillW}
                height={pillH}
                rx="4"
                fill={isSel ? '#231a38' : '#18181a'}
                stroke={isSel ? '#8b5cf6' : 'rgba(255,255,255,0.14)'}
                strokeWidth={isSel ? 1 : 0.7}
              />
              <text
                x={pillX + 6}
                y={pillY + 9.8}
                fontSize="7.4"
                fontWeight="600"
                fill="#f8fafc"
              >
                #{m.rank} {m.name}
              </text>
              <text
                x={pillX + 6}
                y={pillY + 19.2}
                fontSize="7"
                fontWeight="600"
                fill={isSel ? '#c4b5fd' : '#94a3b8'}
              >
                {valText}
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
