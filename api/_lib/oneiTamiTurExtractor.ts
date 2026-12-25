import zlib from 'node:zlib'

export const ONEI_PORTAL_URL = 'https://www.onei.gob.cu/tableros/tami-tur/'
export const ONEI_STUDY_ID = 'onei-tami-tur'

const USER_AGENT =
  'Mozilla/5.0 (compatible; SevenNoteOneiBot/1.0; +https://note.sevenestudio.com)'

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

function round(v: number | null | undefined, dec = 1): number | null {
  if (v === null || v === undefined || !Number.isFinite(v)) return null
  const f = 10 ** dec
  return Math.round(v * f) / f
}

interface RawTableRow {
  code: string
  label: string
  type: string
  level: number
  values: Array<number | null>
}

function mapTableRows(tableObj: any): RawTableRow[] {
  if (!tableObj?.tabla?.filas || !Array.isArray(tableObj.tabla.filas)) return []
  return tableObj.tabla.filas.map((r: any) => ({
    code: String(r.cod ?? ''),
    label: String(r.t ?? ''),
    type: String(r.tipo ?? 'grp'),
    level: Number(r.nivel ?? 0),
    values: Array.isArray(r.v)
      ? r.v.map((x: unknown) =>
          typeof x === 'number' && Number.isFinite(x) ? round(x, 2) : null
        )
      : [],
  }))
}

async function fetchTextWithTimeout(url: string, timeoutMs: number): Promise<string> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
        'Accept-Language': 'es-ES,es;q=0.9',
      },
    })
    if (!res.ok) {
      throw new Error(`ONEI HTTP ${res.status} al descargar ${url}`)
    }
    return await res.text()
  } finally {
    clearTimeout(timer)
  }
}

export async function discoverLatestOneiEmbedUrl(portalUrl = ONEI_PORTAL_URL): Promise<string> {
  const portalHtml = await fetchTextWithTimeout(portalUrl, 20000)
  const iframeMatch =
    portalHtml.match(/<iframe[^>]+src=["']([^"']*tami-tur[^"']*\.html[^"']*)["']/i) ||
    portalHtml.match(/<iframe[^>]+src=["']([^"']+\.html[^"']*)["']/i)

  if (!iframeMatch?.[1]) {
    throw new Error('No se encontró el iframe del tablero TAMI TUR en el portal ONEI.')
  }

  return new URL(iframeMatch[1], portalUrl).toString()
}

export function parseOneiTamiTurHtml(
  html: string,
  embedUrl: string,
  options?: {
    syncedBy?: string
    existingBotInsights?: string[]
  }
) {
  const pnrMatch = html.match(/<script[^>]*id=["']pnr-ia["'][^>]*>([\s\S]*?)<\/script>/i)
  let pnr: any = null
  if (pnrMatch?.[1]) {
    try {
      pnr = JSON.parse(pnrMatch[1])
    } catch {
      pnr = null
    }
  }

  const gzMatch = html.match(/window\.__TAMI_GZ="([^"]+)"/)
  if (!gzMatch?.[1]) {
    throw new Error('No se encontró window.__TAMI_GZ en el HTML del tablero ONEI TAMI TUR.')
  }

  const tamiJsonStr = zlib.gunzipSync(Buffer.from(gzMatch[1], 'base64')).toString('utf8')
  const tami = JSON.parse(tamiJsonStr)

  const periodKeys = Object.keys(tami.periodos || {})
  if (!periodKeys.length) {
    throw new Error('El dataset ONEI TAMI TUR no contiene períodos.')
  }

  const latestPeriodKey = periodKeys[0]
  const p = tami.periodos[latestPeriodKey]

  const m1 = p.m1?.tabla
  const m2 = p.m2?.tabla
  const c4 = p.c4?.tabla
  const c13 = p.c13?.tabla

  const m1Cols: string[] = (m1?.columnas || []).map((c: any) => String(c.t ?? ''))
  const prevYearLabel = m1Cols[0] || String((tami.info?.anio || new Date().getFullYear()) - 1)
  const currYearLabel = m1Cols[1] || String(tami.info?.anio || new Date().getFullYear())

  const m1Rows = mapTableRows(p.m1)
  const viajerosRow = m1Rows.find((r) => r.code === 'VIAJ')
  const visitantesRow = m1Rows.find((r) => r.code === 'VIS')
  const cceRow = m1Rows.find((r) => r.code === '247')
  const m4Total = mapTableRows(p.m4).find((r) => r.code === 'TOTAL')
  const c4Rows = mapTableRows(p.c4)
  const c4Per = c4Rows.find((r) => r.code === 'PER')
  const c4Toc = c4Rows.find((r) => r.code === 'TOC')
  const c4Ing = c4Rows.find((r) => r.code === '01')
  const c13Rows = mapTableRows(p.c13)
  const c13Total = c13Rows.find((r) => r.code === 'TOTAL')
  const c13Aloj = c13Rows.find((r) => r.code === '03')

  const annualSeries = (pnr?.datos?.series?.[0]?.puntos || []).map(
    ([period, val]: [string, number]) => ({
      period: String(period),
      year: Number(String(period).split('-')[0]),
      visitorsThousands: round(val, 1) ?? 0,
    })
  )

  const m2Cols: string[] = (m2?.columnas || []).map((c: any) => String(c.t ?? ''))
  const monthlyVisitors = (m2?.filas || [])
    .filter((r: any) => r.tipo !== 'total')
    .map((r: any) => {
      const byYear: Record<string, number | null> = {}
      m2Cols.forEach((yr, idx) => {
        byYear[yr] = num(r.v?.[idx])
      })
      return {
        monthCode: String(r.cod ?? ''),
        month: String(r.t ?? ''),
        byYear,
      }
    })

  const monthlyTotalsRow = (m2?.filas || []).find((r: any) => r.tipo === 'total')
  const monthlyTotals: Record<string, number | null> = {}
  m2Cols.forEach((yr, idx) => {
    monthlyTotals[yr] = num(monthlyTotalsRow?.v?.[idx])
  })

  const totalVisCurr = visitantesRow?.values?.[1] ?? 0

  const selectedMarkets = m1Rows
    .filter((r) => r.type === 'grp')
    .map((r) => ({
      code: r.code,
      name: r.label,
      prevYear: r.values[0] ?? 0,
      currYear: r.values[1] ?? 0,
      pctOfPrev: round(r.values[2], 1) ?? 0,
      yoyDeltaPct: r.values[2] != null ? (round(r.values[2] - 100, 1) ?? 0) : 0,
      sharePct: totalVisCurr > 0 ? (round(((r.values[1] ?? 0) / totalVisCurr) * 100, 1) ?? 0) : 0,
    }))

  const allCountries = mapTableRows(p.m3)
    .filter((r) => r.type === 'grp' && ((r.values[1] ?? 0) > 0 || (r.values[0] ?? 0) > 0))
    .map((r) => ({
      code: r.code,
      name: r.label,
      prevYear: r.values[0] ?? 0,
      currYear: r.values[1] ?? 0,
      pctOfPrev: round(r.values[2], 1) ?? 0,
      yoyDeltaPct: r.values[2] != null ? (round(r.values[2] - 100, 1) ?? 0) : 0,
      sharePct: totalVisCurr > 0 ? (round(((r.values[1] ?? 0) / totalVisCurr) * 100, 2) ?? 0) : 0,
    }))

  const cubanCommunityByEmbarkation = mapTableRows(p.c8)
    .filter((r) => r.type === 'grp')
    .map((r) => ({
      code: r.code,
      name: r.label,
      prevYear: r.values[0] ?? 0,
      currYear: r.values[1] ?? 0,
      pctOfPrev: round(r.values[2], 1) ?? 0,
    }))

  const regions = mapTableRows(p.c10)
    .filter((r) => r.type !== 'total')
    .map((r) => ({
      code: r.code,
      name: r.label,
      isMacroRegion: r.type === 'sec',
      prevYear: r.values[0] ?? 0,
      currYear: r.values[1] ?? 0,
      pctOfPrev: round(r.values[2], 1) ?? 0,
      sharePct: totalVisCurr > 0 ? (round(((r.values[1] ?? 0) / totalVisCurr) * 100, 1) ?? 0) : 0,
    }))

  const demographics = mapTableRows(p.c11)
    .filter((r) => r.type !== 'total')
    .map((r) => ({
      code: r.code,
      ageGroup: r.label,
      total: r.values[0] ?? 0,
      male: r.values[1] ?? 0,
      female: r.values[2] ?? 0,
    }))

  const travelPurposes = mapTableRows(p.c12)
    .filter((r) => r.type !== 'total')
    .map((r) => ({
      code: r.code,
      purpose: r.label,
      prevYear: r.values[0] ?? 0,
      currYear: r.values[1] ?? 0,
      pctOfPrev: round(r.values[2], 1) ?? 0,
      sharePct: totalVisCurr > 0 ? (round(((r.values[1] ?? 0) / totalVisCurr) * 100, 1) ?? 0) : 0,
    }))

  const residentDepartures = mapTableRows(p.m4)
    .filter((r) => r.type !== 'total')
    .map((r) => ({
      code: r.code,
      country: r.label,
      prevYear: r.values[0] ?? 0,
      currYear: r.values[1] ?? 0,
      pctOfPrev: round(r.values[2], 1) ?? 0,
    }))

  const internationalIndicators = c4Rows.map((r) => ({
    code: r.code,
    label: r.label,
    prevYear: r.values[0] ?? 0,
    currYear: r.values[1] ?? 0,
    pctOfPrev: round(r.values[2], 1) ?? 0,
  }))

  const nationalIndicators = mapTableRows(p.c1).map((r) => ({
    code: r.code,
    label: r.label,
    prevYear: r.values[0] ?? 0,
    currYear: r.values[1] ?? 0,
    pctOfPrev: round(r.values[2], 1) ?? 0,
  }))

  const nationalRevenueBreakdown = mapTableRows(p.c2)
    .filter((r) => r.type !== 'total')
    .map((r) => ({
      code: r.code,
      concept: r.label,
      prevYear: r.values[0] ?? 0,
      currYear: r.values[1] ?? 0,
      pctOfPrev: round(r.values[2], 1) ?? 0,
    }))

  const totalRevenueBreakdown = c13Rows
    .filter((r) => r.type !== 'total')
    .map((r) => ({
      code: r.code,
      concept: r.label,
      prevYear: r.values[0] ?? 0,
      currYear: r.values[1] ?? 0,
      pctOfPrev: round(r.values[2], 1) ?? 0,
    }))

  const top1 = selectedMarkets[0]
  const top2 = selectedMarkets[1]
  const defaultInsights: string[] = []
  if (top1 && top2) {
    defaultInsights.push(
      `${top1.name} lidera como emisor #1 en ${pnr?.diccionario?.conjunto?.rotulo || latestPeriodKey} (${top1.currYear.toLocaleString('es-ES')} visitantes, ${top1.sharePct}% del total y ${top1.pctOfPrev}% vs ${prevYearLabel}), seguido por ${top2.name} (${top2.currYear.toLocaleString('es-ES')}).`
    )
  }
  if (c4Toc?.values?.[1] != null) {
    defaultInsights.push(
      `La tasa de ocupación internacional reportada en entidades turísticas (Form. 1394) se ubica en ${round(c4Toc.values[1], 1)}% frente a ${round(c4Toc.values[0], 1)}% en ${prevYearLabel}.`
    )
  }

  return {
    id: ONEI_STUDY_ID,
    edition: String(pnr?.diccionario?.conjunto?.edicion || latestPeriodKey),
    periodLabel: String(pnr?.diccionario?.conjunto?.rotulo || latestPeriodKey),
    generatedDate: String(tami.info?.generado || pnr?.diccionario?.conjunto?.generado || ''),
    sourceUrl: ONEI_PORTAL_URL,
    embedUrl,
    prevYearLabel,
    currYearLabel,
    yearsAvailable: Array.isArray(tami.info?.anios_cargados) ? tami.info.anios_cargados : [],
    monthlyYears: m2Cols,
    form1394Notice: String(c4?.aviso_periodo || c13?.aviso_periodo || ''),
    notes: Array.isArray(m1?.notas) ? m1.notas.map(String) : [],
    kpis: {
      totalTravelers: {
        prev: viajerosRow?.values?.[0] ?? 0,
        curr: viajerosRow?.values?.[1] ?? 0,
        pctOfPrev: round(viajerosRow?.values?.[2], 1) ?? 0,
      },
      internationalVisitors: {
        prev: visitantesRow?.values?.[0] ?? 0,
        curr: visitantesRow?.values?.[1] ?? 0,
        pctOfPrev: round(visitantesRow?.values?.[2], 1) ?? 0,
      },
      cubanCommunity: {
        prev: cceRow?.values?.[0] ?? 0,
        curr: cceRow?.values?.[1] ?? 0,
        pctOfPrev: round(cceRow?.values?.[2], 1) ?? 0,
      },
      residentDepartures: {
        prev: m4Total?.values?.[0] ?? 0,
        curr: m4Total?.values?.[1] ?? 0,
        pctOfPrev: round(m4Total?.values?.[2], 1) ?? 0,
      },
      intlOvernights: {
        prev: c4Per?.values?.[0] ?? 0,
        curr: c4Per?.values?.[1] ?? 0,
        pctOfPrev: round(c4Per?.values?.[2], 1) ?? 0,
      },
      intlOccupancyRate: {
        prev: round(c4Toc?.values?.[0], 1) ?? 0,
        curr: round(c4Toc?.values?.[1], 1) ?? 0,
        pctOfPrev: round(c4Toc?.values?.[2], 1) ?? 0,
      },
      intlTourismRevenue: {
        prev: round(c4Ing?.values?.[0], 1) ?? 0,
        curr: round(c4Ing?.values?.[1], 1) ?? 0,
        pctOfPrev: round(c4Ing?.values?.[2], 1) ?? 0,
      },
      totalEntitiesRevenue: {
        prev: round(c13Total?.values?.[0], 1) ?? 0,
        curr: round(c13Total?.values?.[1], 1) ?? 0,
        pctOfPrev: round(c13Total?.values?.[2], 1) ?? 0,
      },
      lodgingRevenue: {
        prev: round(c13Aloj?.values?.[0], 1) ?? 0,
        curr: round(c13Aloj?.values?.[1], 1) ?? 0,
        pctOfPrev: round(c13Aloj?.values?.[2], 1) ?? 0,
      },
    },
    annualSeries,
    monthlyVisitors,
    monthlyTotals,
    selectedMarkets,
    allCountries,
    cubanCommunityByEmbarkation,
    regions,
    demographics,
    travelPurposes,
    residentDepartures,
    internationalIndicators,
    nationalIndicators,
    nationalRevenueBreakdown,
    totalRevenueBreakdown,
    botInsights:
      options?.existingBotInsights && options.existingBotInsights.length > 0
        ? options.existingBotInsights
        : defaultInsights,
    syncedAt: Date.now(),
    syncedBy: options?.syncedBy || 'AI Bot (MCP)',
  }
}

export async function fetchAndExtractOneiTamiTur(options?: {
  syncedBy?: string
  existingBotInsights?: string[]
  portalUrl?: string
}) {
  const embedUrl = await discoverLatestOneiEmbedUrl(options?.portalUrl || ONEI_PORTAL_URL)
  const embedHtml = await fetchTextWithTimeout(embedUrl, 55000)
  return parseOneiTamiTurHtml(embedHtml, embedUrl, options)
}
