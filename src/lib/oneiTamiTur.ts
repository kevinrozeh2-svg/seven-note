import { getSupabaseClient, isSupabaseConfigured } from './supabase'
import defaultSnapshotJson from './oneiTamiTurDefault.json'
import { db } from '../db'
import { ensureDexieModulesMigrated } from './dexieModulesMigration'

export interface OneiKpiValue {
  prev: number
  curr: number
  pctOfPrev: number
}

export interface OneiAnnualPoint {
  period: string
  year: number
  visitorsThousands: number
}

export interface OneiMonthlyRow {
  monthCode: string
  month: string
  byYear: Record<string, number | null>
}

export interface OneiCountryRow {
  code: string
  name: string
  prevYear: number
  currYear: number
  pctOfPrev: number
  yoyDeltaPct: number
  sharePct: number
}

export interface OneiEmbarkationRow {
  code: string
  name: string
  prevYear: number
  currYear: number
  pctOfPrev: number
}

export interface OneiRegionRow {
  code: string
  name: string
  isMacroRegion: boolean
  prevYear: number
  currYear: number
  pctOfPrev: number
  sharePct: number
}

export interface OneiDemographicRow {
  code: string
  ageGroup: string
  total: number
  male: number
  female: number
}

export interface OneiPurposeRow {
  code: string
  purpose: string
  prevYear: number
  currYear: number
  pctOfPrev: number
  sharePct: number
}

export interface OneiDepartureRow {
  code: string
  country: string
  prevYear: number
  currYear: number
  pctOfPrev: number
}

export interface OneiIndicatorRow {
  code: string
  label: string
  prevYear: number
  currYear: number
  pctOfPrev: number
}

export interface OneiRevenueRow {
  code: string
  concept: string
  prevYear: number
  currYear: number
  pctOfPrev: number
}

export interface OneiTamiTurData {
  id: string
  edition: string
  periodLabel: string
  generatedDate: string
  sourceUrl: string
  embedUrl: string
  prevYearLabel: string
  currYearLabel: string
  yearsAvailable: number[]
  monthlyYears: string[]
  form1394Notice: string
  notes: string[]
  kpis: {
    totalTravelers: OneiKpiValue
    internationalVisitors: OneiKpiValue
    cubanCommunity: OneiKpiValue
    residentDepartures: OneiKpiValue
    intlOvernights: OneiKpiValue
    intlOccupancyRate: OneiKpiValue
    intlTourismRevenue: OneiKpiValue
    totalEntitiesRevenue: OneiKpiValue
    lodgingRevenue: OneiKpiValue
  }
  annualSeries: OneiAnnualPoint[]
  monthlyVisitors: OneiMonthlyRow[]
  monthlyTotals: Record<string, number | null>
  selectedMarkets: OneiCountryRow[]
  allCountries: OneiCountryRow[]
  cubanCommunityByEmbarkation: OneiEmbarkationRow[]
  regions: OneiRegionRow[]
  demographics: OneiDemographicRow[]
  travelPurposes: OneiPurposeRow[]
  residentDepartures: OneiDepartureRow[]
  internationalIndicators: OneiIndicatorRow[]
  nationalIndicators: OneiIndicatorRow[]
  nationalRevenueBreakdown: OneiRevenueRow[]
  totalRevenueBreakdown: OneiRevenueRow[]
  botInsights: string[]
  syncedAt: number
  syncedBy: string
}

export const ONEI_STUDY_ID = 'onei-tami-tur'
const STORAGE_KEY = 'seven_note_onei_tami_tur_v1'
const UPDATE_EVENT = 'seven-note:onei-tami-tur-updated'

export const DEFAULT_ONEI_TAMI_TUR_DATA: OneiTamiTurData =
  defaultSnapshotJson as unknown as OneiTamiTurData

export function normalizeOneiTamiTurData(raw: any): OneiTamiTurData {
  if (!raw || typeof raw !== 'object') return DEFAULT_ONEI_TAMI_TUR_DATA
  return {
    ...DEFAULT_ONEI_TAMI_TUR_DATA,
    ...raw,
    id: ONEI_STUDY_ID,
    kpis: {
      ...DEFAULT_ONEI_TAMI_TUR_DATA.kpis,
      ...(raw.kpis && typeof raw.kpis === 'object' ? raw.kpis : {})
    },
    annualSeries:
      Array.isArray(raw.annualSeries) && raw.annualSeries.length
        ? raw.annualSeries
        : DEFAULT_ONEI_TAMI_TUR_DATA.annualSeries,
    monthlyVisitors:
      Array.isArray(raw.monthlyVisitors) && raw.monthlyVisitors.length
        ? raw.monthlyVisitors
        : DEFAULT_ONEI_TAMI_TUR_DATA.monthlyVisitors,
    monthlyTotals:
      raw.monthlyTotals && typeof raw.monthlyTotals === 'object'
        ? raw.monthlyTotals
        : DEFAULT_ONEI_TAMI_TUR_DATA.monthlyTotals,
    selectedMarkets:
      Array.isArray(raw.selectedMarkets) && raw.selectedMarkets.length
        ? raw.selectedMarkets
        : DEFAULT_ONEI_TAMI_TUR_DATA.selectedMarkets,
    allCountries:
      Array.isArray(raw.allCountries) && raw.allCountries.length
        ? raw.allCountries
        : DEFAULT_ONEI_TAMI_TUR_DATA.allCountries,
    cubanCommunityByEmbarkation: Array.isArray(raw.cubanCommunityByEmbarkation)
      ? raw.cubanCommunityByEmbarkation
      : DEFAULT_ONEI_TAMI_TUR_DATA.cubanCommunityByEmbarkation,
    regions: Array.isArray(raw.regions) ? raw.regions : DEFAULT_ONEI_TAMI_TUR_DATA.regions,
    demographics: Array.isArray(raw.demographics)
      ? raw.demographics
      : DEFAULT_ONEI_TAMI_TUR_DATA.demographics,
    travelPurposes: Array.isArray(raw.travelPurposes)
      ? raw.travelPurposes
      : DEFAULT_ONEI_TAMI_TUR_DATA.travelPurposes,
    residentDepartures: Array.isArray(raw.residentDepartures)
      ? raw.residentDepartures
      : DEFAULT_ONEI_TAMI_TUR_DATA.residentDepartures,
    internationalIndicators: Array.isArray(raw.internationalIndicators)
      ? raw.internationalIndicators
      : DEFAULT_ONEI_TAMI_TUR_DATA.internationalIndicators,
    nationalIndicators: Array.isArray(raw.nationalIndicators)
      ? raw.nationalIndicators
      : DEFAULT_ONEI_TAMI_TUR_DATA.nationalIndicators,
    nationalRevenueBreakdown: Array.isArray(raw.nationalRevenueBreakdown)
      ? raw.nationalRevenueBreakdown
      : DEFAULT_ONEI_TAMI_TUR_DATA.nationalRevenueBreakdown,
    totalRevenueBreakdown: Array.isArray(raw.totalRevenueBreakdown)
      ? raw.totalRevenueBreakdown
      : DEFAULT_ONEI_TAMI_TUR_DATA.totalRevenueBreakdown,
    botInsights: Array.isArray(raw.botInsights)
      ? raw.botInsights
      : DEFAULT_ONEI_TAMI_TUR_DATA.botInsights,
    syncedAt: typeof raw.syncedAt === 'number' ? raw.syncedAt : Date.now(),
    syncedBy: typeof raw.syncedBy === 'string' ? raw.syncedBy : 'Bot ONEI'
  }
}

let oneiMemoryCache: OneiTamiTurData | null = null
let oneiHydrated = false

export function loadOneiTamiTurData(): OneiTamiTurData {
  if (oneiMemoryCache) return oneiMemoryCache
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null
    const parsed = raw ? normalizeOneiTamiTurData(JSON.parse(raw)) : DEFAULT_ONEI_TAMI_TUR_DATA
    oneiMemoryCache = parsed
    if (!oneiHydrated && typeof window !== 'undefined') {
      void hydrateOneiTamiTurFromDexie()
    }
    return parsed
  } catch {
    return DEFAULT_ONEI_TAMI_TUR_DATA
  }
}

export async function hydrateOneiTamiTurFromDexie(): Promise<OneiTamiTurData> {
  await ensureDexieModulesMigrated()
  try {
    const row = await db.airbnbStudies.get(ONEI_STUDY_ID)
    if (row?.payload) {
      const normalized = normalizeOneiTamiTurData(row.payload)
      oneiMemoryCache = normalized
      oneiHydrated = true
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail: normalized }))
      }
      return normalized
    }
  } catch {
    // ignore
  }
  oneiHydrated = true
  return oneiMemoryCache || DEFAULT_ONEI_TAMI_TUR_DATA
}

export function saveOneiTamiTurData(
  data: OneiTamiTurData,
  options: { fromRemote?: boolean } = {}
): void {
  const normalized = normalizeOneiTamiTurData(data)
  oneiMemoryCache = normalized
  oneiHydrated = true

  void db.airbnbStudies
    .put({
      id: ONEI_STUDY_ID,
      payload: normalized,
      updatedAt: normalized.syncedAt || Date.now(),
      syncStatus: options.fromRemote ? 'synced' : 'pending'
    })
    .catch((err) => {
      console.warn('[OneiTamiTur] Dexie persist error:', err)
    })

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(UPDATE_EVENT, { detail: normalized }))
  }
}

export async function syncPullOneiTamiTurData(): Promise<OneiTamiTurData | null> {
  await hydrateOneiTamiTurFromDexie()
  if (!isSupabaseConfigured()) return oneiMemoryCache
  const supabase = getSupabaseClient()
  if (!supabase) return oneiMemoryCache

  try {
    const { data, error } = await supabase
      .from('airbnb_market_studies')
      .select('id, payload, updated_at')
      .eq('id', ONEI_STUDY_ID)
      .maybeSingle()

    if (error) {
      console.warn('[OneiTamiTur] Pull error:', error.message)
      return oneiMemoryCache
    }

    if (!data?.payload) {
      await syncPushOneiTamiTurData(DEFAULT_ONEI_TAMI_TUR_DATA)
      return DEFAULT_ONEI_TAMI_TUR_DATA
    }

    const normalized = normalizeOneiTamiTurData(data.payload)
    saveOneiTamiTurData(normalized, { fromRemote: true })
    return normalized
  } catch (err) {
    console.warn('[OneiTamiTur] Pull exception:', err)
    return oneiMemoryCache
  }
}

export async function syncPushOneiTamiTurData(data: OneiTamiTurData): Promise<boolean> {
  const normalized = normalizeOneiTamiTurData(data)
  saveOneiTamiTurData(normalized, { fromRemote: false })
  if (!isSupabaseConfigured()) return false
  const supabase = getSupabaseClient()
  if (!supabase) return false

  try {
    const { error } = await supabase.from('airbnb_market_studies').upsert(
      {
        id: ONEI_STUDY_ID,
        payload: normalized,
        updated_at: new Date(normalized.syncedAt || Date.now()).toISOString()
      },
      { onConflict: 'id' }
    )
    if (error) {
      console.warn('[OneiTamiTur] Push error:', error.message)
      return false
    }
    await db.airbnbStudies.update(ONEI_STUDY_ID, { syncStatus: 'synced' }).catch(() => {})
    return true
  } catch (err) {
    console.warn('[OneiTamiTur] Push exception:', err)
    return false
  }
}

export function subscribeOneiTamiTurData(onUpdate: (data: OneiTamiTurData) => void): () => void {
  const handleLocal = (e: Event) => {
    const custom = e as CustomEvent<OneiTamiTurData>
    if (custom.detail) {
      onUpdate(normalizeOneiTamiTurData(custom.detail))
    } else {
      onUpdate(loadOneiTamiTurData())
    }
  }
  window.addEventListener(UPDATE_EVENT, handleLocal)
  void hydrateOneiTamiTurFromDexie()

  let channel: ReturnType<NonNullable<ReturnType<typeof getSupabaseClient>>['channel']> | null =
    null
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient()
    if (supabase) {
      channel = supabase
        .channel(`airbnb_market_studies_${ONEI_STUDY_ID}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'airbnb_market_studies',
            filter: `id=eq.${ONEI_STUDY_ID}`
          },
          (payload: any) => {
            if (payload?.new?.payload) {
              const normalized = normalizeOneiTamiTurData(payload.new.payload)
              oneiMemoryCache = normalized
              void db.airbnbStudies
                .put({
                  id: ONEI_STUDY_ID,
                  payload: normalized,
                  updatedAt: normalized.syncedAt || Date.now(),
                  syncStatus: 'synced'
                })
                .catch(() => {})
              onUpdate(normalized)
            }
          }
        )
        .subscribe()
    }
  }

  return () => {
    window.removeEventListener(UPDATE_EVENT, handleLocal)
    if (channel) {
      const supabase = getSupabaseClient()
      supabase?.removeChannel(channel)
    }
  }
}

export async function triggerRemoteOneiSync(syncedBy?: string): Promise<{
  ok: boolean
  data?: OneiTamiTurData
  error?: string
  edition?: string
}> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    const supabase = getSupabaseClient()
    if (supabase) {
      const { data: sessionData } = await supabase.auth.getSession()
      if (sessionData?.session?.access_token) {
        headers.Authorization = `Bearer ${sessionData.session.access_token}`
      }
    }
    const res = await fetch('/api/onei-sync', {
      method: 'POST',
      headers,
      body: JSON.stringify({ syncedBy: syncedBy || 'Sincronización manual' })
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || !json.ok) {
      return { ok: false, error: json.error || `HTTP ${res.status}` }
    }
    if (json.data) {
      const normalized = normalizeOneiTamiTurData(json.data)
      saveOneiTamiTurData(normalized)
      return { ok: true, data: normalized, edition: normalized.edition }
    }
    return { ok: true, edition: json.edition }
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Error de red al sincronizar con ONEI' }
  }
}
