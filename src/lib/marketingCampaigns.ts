import { getSupabaseClient, isSupabaseConfigured } from './supabase'
import {
  db,
  getPendingHardDeletes,
  recordPendingHardDeletes,
  clearPendingHardDeletes
} from '../db'
import { ensureDexieModulesMigrated } from './dexieModulesMigration'

export type CampaignStatus = 'idea' | 'planning' | 'active' | 'paused' | 'completed'

export type CampaignOwnerScope = 'internal' | 'client'

export type CampaignChannel =
  | 'instagram'
  | 'meta-ads'
  | 'tiktok'
  | 'google-ads'
  | 'email'
  | 'youtube'
  | 'linkedin'
  | 'organic'
  | 'web'

export type DeliverableStatus = 'todo' | 'in_progress' | 'review' | 'published'

export interface CampaignDeliverable {
  id: string
  title: string
  feedTag?: string
  channel: CampaignChannel
  assignee: string
  dueDate: string
  status: DeliverableStatus
}

export interface CampaignFeedPillar {
  id: string
  name: string // e.g. "ROOM 0 — Marcos" or "Día a Día (IRL)"
  owner: string // e.g. "Marcos", "Kevin", "Equipo"
  topic: string // e.g. "Marketing, Branding y Posicionamiento"
  description: string
  kind: 'pillar' | 'irl'
}

export interface CampaignActionItem {
  id: string
  text: string
  done: boolean
}

export interface CampaignActionPhases {
  preparation: CampaignActionItem[] // A. Preparación antes de lanzar
  weeklyExecution: CampaignActionItem[] // B. Ejecución semanal
  publishingRules: string // Reglas de publicación
  conversionFollowUp: CampaignActionItem[] // C. Conversión y seguimiento
}

export interface CampaignExpectations {
  marketing: string // A nivel de Marketing (Atención y distribución)
  strategy: string // A nivel de Estrategia (Posicionamiento y autoridad)
  sales: string // A nivel de Ventas (Captación y cierre)
}

export interface CampaignMeasurementStage {
  id: string
  stage: 'reach' | 'interest' | 'action' | 'business'
  title: string
  description: string
  target: string
  actual: string
}

export interface CampaignCustomBlock {
  id: string
  title: string
  content: string
}

export interface MarketingCampaign {
  id: string
  title: string
  subtitle: string // e.g. "Campaña de Lanzamiento"
  status: CampaignStatus

  // ¿De quién es la campaña?
  ownerScope: CampaignOwnerScope // 'internal' (Seven) | 'client' (Cliente)
  clientName: string // e.g. "Estudio Seven" or "Hostal Casa Blanca"
  accountHandle: string // e.g. "@estudio_seven"
  websiteUrl: string // e.g. "https://www.sevenestudio.com/"
  durationLabel: string // e.g. "3 meses (con revisión mensual de resultados)"

  channels: CampaignChannel[]
  ownerName: string // Responsable interno
  startDate: string
  endDate: string

  // Bloques 1 - 5: Estrategia
  objective: string // 1. OBJETIVO
  audience: string // 2. PÚBLICO
  enemySummary: string // 3. EL ENEMIGO (resumen)
  enemyPoints: string[] // 3. EL ENEMIGO (puntos)
  conceptQuote: string // 4. CONCEPTO (frase principal)
  conceptDescription: string // 4. CONCEPTO (desarrollo)
  keyMessages: string[] // 5. MENSAJES CLAVE

  // Bloques 6 - 7: The Feeds e Identidad
  feeds: CampaignFeedPillar[] // 6. THE FEEDS
  visualIdentity: string // 7. IDENTIDAD VISUAL
  verbalIdentity: string // 7. IDENTIDAD VERBAL

  // Bloque 8: Acciones de la campaña + entregables
  actions: CampaignActionPhases
  deliverables: CampaignDeliverable[]

  // Bloque 9: Qué se espera
  expectations: CampaignExpectations

  // Bloque 10: Medición (funnel completo)
  measurement: CampaignMeasurementStage[]
  learnings: string

  // Bloques personalizados adicionales
  customBlocks: CampaignCustomBlock[]

  // Notas y lienzos vinculados de Seven Note
  linkedWorkspaceIds: string[]

  createdAt: number
  updatedAt: number
  createdBy: string
}

export const CAMPAIGN_STATUS_META: Record<
  CampaignStatus,
  {
    label: string
    shortLabel: string
    dotClass: string
    pillClass: string
  }
> = {
  idea: {
    label: 'Idea',
    shortLabel: 'Idea',
    dotClass: 'bg-neutral-400',
    pillClass: 'bg-neutral-500/12 text-neutral-600 dark:text-neutral-300 border-neutral-500/20'
  },
  planning: {
    label: 'En preparación',
    shortLabel: 'Preparación',
    dotClass: 'bg-amber-500',
    pillClass: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25'
  },
  active: {
    label: 'Activa',
    shortLabel: 'Activa',
    dotClass: 'bg-emerald-500',
    pillClass: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
  },
  paused: {
    label: 'Pausada',
    shortLabel: 'Pausada',
    dotClass: 'bg-sky-500',
    pillClass: 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25'
  },
  completed: {
    label: 'Finalizada',
    shortLabel: 'Finalizada',
    dotClass: 'bg-violet-500',
    pillClass: 'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25'
  }
}

export const CAMPAIGN_STATUS_ORDER: CampaignStatus[] = [
  'idea',
  'planning',
  'active',
  'paused',
  'completed'
]

export const CAMPAIGN_CHANNELS: readonly { id: CampaignChannel; label: string; short: string }[] = [
  { id: 'instagram', label: 'Instagram', short: 'IG' },
  { id: 'tiktok', label: 'TikTok', short: 'TikTok' },
  { id: 'youtube', label: 'YouTube', short: 'YT' },
  { id: 'meta-ads', label: 'Meta Ads', short: 'Meta' },
  { id: 'google-ads', label: 'Google Ads', short: 'Google' },
  { id: 'web', label: 'Web / Landing', short: 'Web' },
  { id: 'email', label: 'Email', short: 'Email' },
  { id: 'linkedin', label: 'LinkedIn', short: 'LI' },
  { id: 'organic', label: 'Orgánico', short: 'Org.' }
] as const

export const DELIVERABLE_STATUS_META: Record<
  DeliverableStatus,
  { label: string; dotClass: string; pillClass: string }
> = {
  todo: {
    label: 'Pendiente',
    dotClass: 'bg-neutral-400',
    pillClass: 'bg-neutral-500/12 text-neutral-600 dark:text-neutral-300 border-neutral-500/20'
  },
  in_progress: {
    label: 'En progreso',
    dotClass: 'bg-amber-500',
    pillClass: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25'
  },
  review: {
    label: 'Revisión',
    dotClass: 'bg-violet-500',
    pillClass: 'bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25'
  },
  published: {
    label: 'Publicado',
    dotClass: 'bg-emerald-500',
    pillClass: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25'
  }
}

export const DELIVERABLE_STATUS_ORDER: DeliverableStatus[] = [
  'todo',
  'in_progress',
  'review',
  'published'
]

export function getChannelLabel(channel: CampaignChannel): string {
  return CAMPAIGN_CHANNELS.find((c) => c.id === channel)?.label ?? channel
}

export function getChannelShort(channel: CampaignChannel): string {
  return CAMPAIGN_CHANNELS.find((c) => c.id === channel)?.short ?? channel
}

export function defaultMeasurementStages(): CampaignMeasurementStage[] {
  return [
    {
      id: crypto.randomUUID(),
      stage: 'reach',
      title: 'Alcance',
      description: 'Gente nueva (no seguidores) que descubre y ve los videos.',
      target: '',
      actual: ''
    },
    {
      id: crypto.randomUUID(),
      stage: 'interest',
      title: 'Interés y viralidad',
      description: 'Envíos por DM, guardados y visitas al perfil.',
      target: '',
      actual: ''
    },
    {
      id: crypto.randomUUID(),
      stage: 'action',
      title: 'Acción',
      description: 'Comentarios con palabra clave, DMs iniciados y registros en la web.',
      target: '',
      actual: ''
    },
    {
      id: crypto.randomUUID(),
      stage: 'business',
      title: 'Negocio',
      description: 'Reuniones agendadas y clientes nuevos cerrados.',
      target: '',
      actual: ''
    }
  ]
}

export function normalizeCampaign(raw: any): MarketingCampaign {
  const now = Date.now()
  return {
    id: typeof raw?.id === 'string' ? raw.id : crypto.randomUUID(),
    title: typeof raw?.title === 'string' ? raw.title : 'Campaña sin título',
    subtitle: typeof raw?.subtitle === 'string' ? raw.subtitle : '',
    status: CAMPAIGN_STATUS_ORDER.includes(raw?.status) ? raw.status : 'planning',
    ownerScope: raw?.ownerScope === 'client' ? 'client' : 'internal',
    clientName:
      typeof raw?.clientName === 'string' && raw.clientName.trim()
        ? raw.clientName
        : 'Estudio Seven',
    accountHandle: typeof raw?.accountHandle === 'string' ? raw.accountHandle : '',
    websiteUrl: typeof raw?.websiteUrl === 'string' ? raw.websiteUrl : '',
    durationLabel: typeof raw?.durationLabel === 'string' ? raw.durationLabel : '',
    channels:
      Array.isArray(raw?.channels) && raw.channels.length > 0 ? raw.channels : ['instagram'],
    ownerName: typeof raw?.ownerName === 'string' ? raw.ownerName : 'Equipo',
    startDate: typeof raw?.startDate === 'string' ? raw.startDate : '',
    endDate: typeof raw?.endDate === 'string' ? raw.endDate : '',
    objective: typeof raw?.objective === 'string' ? raw.objective : '',
    audience: typeof raw?.audience === 'string' ? raw.audience : '',
    enemySummary: typeof raw?.enemySummary === 'string' ? raw.enemySummary : '',
    enemyPoints: Array.isArray(raw?.enemyPoints) ? raw.enemyPoints : [],
    conceptQuote: typeof raw?.conceptQuote === 'string' ? raw.conceptQuote : '',
    conceptDescription: typeof raw?.conceptDescription === 'string' ? raw.conceptDescription : '',
    keyMessages: Array.isArray(raw?.keyMessages)
      ? raw.keyMessages
      : typeof raw?.keyMessage === 'string' && raw.keyMessage.trim()
      ? [raw.keyMessage.trim()]
      : [],
    feeds: Array.isArray(raw?.feeds) ? raw.feeds : [],
    visualIdentity: typeof raw?.visualIdentity === 'string' ? raw.visualIdentity : '',
    verbalIdentity: typeof raw?.verbalIdentity === 'string' ? raw.verbalIdentity : '',
    actions: {
      preparation: Array.isArray(raw?.actions?.preparation) ? raw.actions.preparation : [],
      weeklyExecution: Array.isArray(raw?.actions?.weeklyExecution) ? raw.actions.weeklyExecution : [],
      publishingRules: typeof raw?.actions?.publishingRules === 'string' ? raw.actions.publishingRules : '',
      conversionFollowUp: Array.isArray(raw?.actions?.conversionFollowUp) ? raw.actions.conversionFollowUp : []
    },
    deliverables: Array.isArray(raw?.deliverables) ? raw.deliverables : [],
    expectations: {
      marketing: typeof raw?.expectations?.marketing === 'string' ? raw.expectations.marketing : '',
      strategy: typeof raw?.expectations?.strategy === 'string' ? raw.expectations.strategy : '',
      sales: typeof raw?.expectations?.sales === 'string' ? raw.expectations.sales : ''
    },
    measurement:
      Array.isArray(raw?.measurement) && raw.measurement.length > 0
        ? raw.measurement
        : defaultMeasurementStages(),
    learnings: typeof raw?.learnings === 'string' ? raw.learnings : '',
    customBlocks: Array.isArray(raw?.customBlocks)
      ? raw.customBlocks.filter((b: any) => b && typeof b.id === 'string')
      : [],
    linkedWorkspaceIds: Array.isArray(raw?.linkedWorkspaceIds) ? raw.linkedWorkspaceIds : [],
    createdAt: typeof raw?.createdAt === 'number' ? raw.createdAt : now,
    updatedAt: typeof raw?.updatedAt === 'number' ? raw.updatedAt : now,
    createdBy: typeof raw?.createdBy === 'string' ? raw.createdBy : 'Admin'
  }
}

const STORAGE_KEY = 'seven_note_marketing_campaigns_v1'
export const MARKETING_CAMPAIGNS_CHANGED_EVENT = 'seven_note_marketing_campaigns_changed'

let campaignsMemoryCache: MarketingCampaign[] | null = null
let campaignsHydrated = false

function readLegacyCampaignsSync(): MarketingCampaign[] {
  if (typeof localStorage === 'undefined') return []
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((item) => Boolean(item && typeof item.id === 'string'))
      .map(normalizeCampaign)
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
  } catch {
    return []
  }
}

export function loadMarketingCampaigns(): MarketingCampaign[] {
  if (campaignsMemoryCache) return campaignsMemoryCache
  const initial = readLegacyCampaignsSync()
  campaignsMemoryCache = initial
  // Kick off async Dexie hydration once
  if (!campaignsHydrated && typeof window !== 'undefined') {
    void hydrateMarketingCampaignsFromDexie()
  }
  return initial
}

export async function hydrateMarketingCampaignsFromDexie(): Promise<MarketingCampaign[]> {
  await ensureDexieModulesMigrated()
  try {
    const rows = await db.marketingCampaigns.filter((r) => !r.isDeleted).toArray()
    const list = rows
      .map((r) => (r.payload ? normalizeCampaign(r.payload) : null))
      .filter((c): c is MarketingCampaign => Boolean(c))
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    campaignsHydrated = true
    campaignsMemoryCache = list
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(MARKETING_CAMPAIGNS_CHANGED_EVENT))
    }
    return list
  } catch {
    return campaignsMemoryCache || []
  }
}

export function saveMarketingCampaigns(
  campaigns: MarketingCampaign[],
  options: { fromRemote?: boolean } = {}
): void {
  const normalized = campaigns
    .map(normalizeCampaign)
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
  campaignsMemoryCache = normalized
  campaignsHydrated = true

  const syncStatus = options.fromRemote ? ('synced' as const) : ('pending' as const)
  void db.transaction('rw', db.marketingCampaigns, async () => {
    const existing = await db.marketingCampaigns.toArray()
    const existingMap = new Map(existing.map((r) => [r.id, r]))
    const nextIds = new Set(normalized.map((c) => c.id))
    const toPut = normalized.map((c) => {
      const prev = existingMap.get(c.id)
      // Preserve pending status if local record has unsynced edits newer than remote
      const nextStatus =
        options.fromRemote && prev?.syncStatus === 'pending' && prev.updatedAt > c.updatedAt
          ? 'pending'
          : syncStatus
      return {
        id: c.id,
        payload: c,
        updatedAt: c.updatedAt || Date.now(),
        isDeleted: false,
        syncStatus: nextStatus
      }
    })
    if (toPut.length > 0) {
      await db.marketingCampaigns.bulkPut(toPut)
    }
    const removedIds = existing
      .filter((r) => !nextIds.has(r.id) && (options.fromRemote ? r.syncStatus === 'synced' : true))
      .map((r) => r.id)
    if (removedIds.length > 0) {
      await db.marketingCampaigns.bulkDelete(removedIds)
    }
  }).catch((err) => {
    console.warn('[MarketingCampaigns] Dexie persist failed:', err)
  })

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(MARKETING_CAMPAIGNS_CHANGED_EVENT))
  }
}

export function subscribeMarketingCampaigns(cb: () => void): () => void {
  const onCustom = () => cb()
  window.addEventListener(MARKETING_CAMPAIGNS_CHANGED_EVENT, onCustom)
  void hydrateMarketingCampaignsFromDexie()
  return () => {
    window.removeEventListener(MARKETING_CAMPAIGNS_CHANGED_EVENT, onCustom)
  }
}

export async function flushPendingMarketingCampaigns(): Promise<{ pushed: number; deleted: number }> {
  let pushed = 0
  let deleted = 0
  if (!isSupabaseConfigured()) return { pushed, deleted }
  const supabase = getSupabaseClient()
  if (!supabase) return { pushed, deleted }

  await ensureDexieModulesMigrated()

  // 1. Flush offline hard deletes
  const pendingDeletes = getPendingHardDeletes('marketingCampaigns')
  if (pendingDeletes.length > 0) {
    const { error } = await supabase.from('marketing_campaigns').delete().in('id', pendingDeletes)
    if (!error) {
      clearPendingHardDeletes('marketingCampaigns', pendingDeletes)
      deleted = pendingDeletes.length
    }
  }

  // 2. Push pending upserts
  const pendingRows = await db.marketingCampaigns.where('syncStatus').equals('pending').toArray()
  for (const row of pendingRows) {
    if (row.isDeleted) continue
    const campaign = normalizeCampaign(row.payload)
    const { error } = await supabase.from('marketing_campaigns').upsert(
      {
        id: campaign.id,
        payload: campaign,
        updated_at: new Date(campaign.updatedAt || Date.now()).toISOString()
      },
      { onConflict: 'id' }
    )
    if (!error) {
      await db.marketingCampaigns.update(row.id, { syncStatus: 'synced' })
      pushed += 1
    }
  }

  return { pushed, deleted }
}

export async function syncPullMarketingCampaigns(): Promise<MarketingCampaign[] | null> {
  await hydrateMarketingCampaignsFromDexie()
  if (!isSupabaseConfigured()) return campaignsMemoryCache
  const supabase = getSupabaseClient()
  if (!supabase) return campaignsMemoryCache
  try {
    // First push any queued offline mutations before pulling remote state
    await flushPendingMarketingCampaigns()

    const { data, error } = await supabase
      .from('marketing_campaigns')
      .select('id, payload, updated_at')
      .order('updated_at', { ascending: false })
    if (error || !Array.isArray(data)) return null
    const pendingDeletes = new Set(getPendingHardDeletes('marketingCampaigns'))
    const remote = data
      .map((row: any) => (row?.payload ? normalizeCampaign(row.payload) : null))
      .filter((c): c is MarketingCampaign => c !== null && !pendingDeletes.has(c.id))
    const localRows = await db.marketingCampaigns.filter((r) => !r.isDeleted).toArray()
    const mergedMap = new Map<string, MarketingCampaign>()
    for (const row of localRows) {
      if (row.syncStatus === 'pending' && row.payload) {
        mergedMap.set(row.id, normalizeCampaign(row.payload))
      }
    }
    for (const c of remote) {
      const prev = mergedMap.get(c.id)
      if (!prev || (c.updatedAt || 0) >= (prev.updatedAt || 0)) {
        mergedMap.set(c.id, c)
      }
    }
    const merged = Array.from(mergedMap.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    saveMarketingCampaigns(merged, { fromRemote: true })
    return merged
  } catch {
    return null
  }
}

export async function syncPushMarketingCampaign(campaign: MarketingCampaign): Promise<void> {
  const normalized = normalizeCampaign(campaign)
  await db.marketingCampaigns
    .put({
      id: normalized.id,
      payload: normalized,
      updatedAt: normalized.updatedAt || Date.now(),
      isDeleted: false,
      syncStatus: 'pending'
    })
    .catch(() => {})

  if (!isSupabaseConfigured()) return
  const supabase = getSupabaseClient()
  if (!supabase) return
  try {
    const { error } = await supabase.from('marketing_campaigns').upsert({
      id: normalized.id,
      payload: normalized,
      updated_at: new Date(normalized.updatedAt).toISOString()
    })
    if (!error) {
      await db.marketingCampaigns.update(normalized.id, { syncStatus: 'synced' }).catch(() => {})
    }
  } catch {
    // Stays 'pending' in Dexie for offline retry on reconnect
  }
}

export async function syncDeleteMarketingCampaign(campaignId: string): Promise<void> {
  await db.marketingCampaigns.delete(campaignId).catch(() => {})
  recordPendingHardDeletes('marketingCampaigns', [campaignId])

  if (!isSupabaseConfigured()) return
  const supabase = getSupabaseClient()
  if (!supabase) return
  try {
    const { error } = await supabase.from('marketing_campaigns').delete().eq('id', campaignId)
    if (!error) {
      clearPendingHardDeletes('marketingCampaigns', [campaignId])
    }
  } catch {
    // Kept in pending hard deletes queue for next sync
  }
}

export function createStructuredCampaign(options: {
  title: string
  subtitle?: string
  ownerScope: CampaignOwnerScope
  clientName: string
  accountHandle?: string
  websiteUrl?: string
  durationLabel?: string
  status?: CampaignStatus
  channels?: CampaignChannel[]
  ownerName?: string
  createdBy: string
  useSevenBlueprint?: boolean
  cloneFrom?: MarketingCampaign | null
}): MarketingCampaign {
  const now = Date.now()
  if (options.cloneFrom) {
    const src = options.cloneFrom
    return {
      ...src,
      id: crypto.randomUUID(),
      title: options.title.trim() || `${src.title} (Copia)`,
      subtitle: options.subtitle?.trim() ?? src.subtitle,
      ownerScope: options.ownerScope,
      clientName: options.clientName.trim() || src.clientName,
      accountHandle: options.accountHandle?.trim() ?? src.accountHandle,
      websiteUrl: options.websiteUrl?.trim() ?? src.websiteUrl,
      durationLabel: options.durationLabel?.trim() ?? src.durationLabel,
      status: options.status || 'planning',
      channels: options.channels && options.channels.length > 0 ? options.channels : [...src.channels],
      ownerName: options.ownerName || src.ownerName,
      feeds: src.feeds.map((f) => ({ ...f, id: crypto.randomUUID() })),
      actions: {
        preparation: src.actions.preparation.map((a) => ({ ...a, id: crypto.randomUUID(), done: false })),
        weeklyExecution: src.actions.weeklyExecution.map((a) => ({ ...a, id: crypto.randomUUID(), done: false })),
        publishingRules: src.actions.publishingRules,
        conversionFollowUp: src.actions.conversionFollowUp.map((a) => ({ ...a, id: crypto.randomUUID(), done: false }))
      },
      deliverables: [],
      measurement: src.measurement.map((m) => ({ ...m, id: crypto.randomUUID(), actual: '' })),
      customBlocks: src.customBlocks.map((b) => ({ ...b, id: crypto.randomUUID() })),
      linkedWorkspaceIds: [],
      createdAt: now,
      updatedAt: now,
      createdBy: options.createdBy
    }
  }

  const useBlueprint = options.useSevenBlueprint !== false

  return {
    id: crypto.randomUUID(),
    title: options.title.trim() || 'Nueva campaña',
    subtitle: options.subtitle?.trim() || 'Campaña de Lanzamiento',
    status: options.status || 'planning',
    ownerScope: options.ownerScope,
    clientName:
      options.clientName.trim() || (options.ownerScope === 'internal' ? 'Estudio Seven' : 'Cliente'),
    accountHandle: options.accountHandle?.trim() || '',
    websiteUrl: options.websiteUrl?.trim() || '',
    durationLabel: options.durationLabel?.trim() || '3 meses (con revisión mensual de resultados)',
    channels: options.channels && options.channels.length > 0 ? options.channels : ['instagram', 'web'],
    ownerName: options.ownerName || options.createdBy,
    startDate: '',
    endDate: '',
    objective: '',
    audience: '',
    enemySummary: '',
    enemyPoints: [],
    conceptQuote: '',
    conceptDescription: '',
    keyMessages: [],
    feeds: useBlueprint
      ? [
          {
            id: crypto.randomUUID(),
            name: 'Pilar 1',
            owner: options.ownerName || options.createdBy,
            topic: 'Posicionamiento y Marca',
            description: '',
            kind: 'pillar'
          },
          {
            id: crypto.randomUUID(),
            name: 'Contenido del día a día (IRL)',
            owner: 'Equipo',
            topic: 'Día a Día / Behind the Scenes',
            description: '',
            kind: 'irl'
          }
        ]
      : [],
    visualIdentity: '',
    verbalIdentity: '',
    actions: {
      preparation: useBlueprint
        ? [
            { id: crypto.randomUUID(), text: 'Actualizar bio de la cuenta con propuesta y CTA de la campaña', done: false },
            { id: crypto.randomUUID(), text: 'Preparar sección / landing conectada al enlace de la bio', done: false },
            { id: crypto.randomUUID(), text: 'Definir lista de 12–16 temas concretos del primer mes', done: false },
            { id: crypto.randomUUID(), text: 'Agendar sesión de grabación en bloque', done: false }
          ]
        : [],
      weeklyExecution: useBlueprint
        ? [
            { id: crypto.randomUUID(), text: '2 Reels de pilares principales (casos reales / opinión clara)', done: false },
            { id: crypto.randomUUID(), text: '1 Reel de Behind the Scenes o Día a Día', done: false },
            { id: crypto.randomUUID(), text: '1 Carrusel 4:3 de 7–10 láminas orientado a guardados', done: false },
            { id: crypto.randomUUID(), text: 'Historias diarias para mantener activa la distribución', done: false }
          ]
        : [],
      publishingRules: useBlueprint
        ? 'Retener en los primeros 1.7 a 3 segundos, usar palabras clave reales en el copy (SEO), cerrar con CTA claro (palabra clave en comentarios, DM o enlace web) y activar conversación en los primeros 15–30 minutos tras publicar.'
        : '',
      conversionFollowUp: useBlueprint
        ? [
            { id: crypto.randomUUID(), text: 'Responder rápido cada comentario y DM para llevar a la web o llamada', done: false },
            { id: crypto.randomUUID(), text: 'Revisión mensual de envíos por DM, guardados, registros y cierres', done: false }
          ]
        : []
    },
    deliverables: [],
    expectations: {
      marketing: '',
      strategy: '',
      sales: ''
    },
    measurement: defaultMeasurementStages(),
    learnings: '',
    customBlocks: [],
    linkedWorkspaceIds: [],
    createdAt: now,
    updatedAt: now,
    createdBy: options.createdBy
  }
}

export function getCampaignActionProgress(c: MarketingCampaign): { done: number; total: number } {
  const all = [
    ...c.actions.preparation,
    ...c.actions.weeklyExecution,
    ...c.actions.conversionFollowUp
  ]
  const done = all.filter((i) => i.done).length
  return { done, total: all.length }
}

export function formatShortDateRange(startDate?: string, endDate?: string): string {
  const fmt = (iso: string) => {
    const parts = iso.split('-')
    if (parts.length !== 3) return iso
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
    if (Number.isNaN(d.getTime())) return iso
    return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
  }
  if (startDate && endDate) return `${fmt(startDate)} — ${fmt(endDate)}`
  if (startDate) return `Desde ${fmt(startDate)}`
  if (endDate) return `Hasta ${fmt(endDate)}`
  return ''
}

/**
 * Parses a pasted campaign document (like Seven's 10-block format) into a structured MarketingCampaign.
 */
export function parseCampaignFromText(
  rawText: string,
  defaults: {
    ownerScope: CampaignOwnerScope
    clientName: string
    ownerName: string
    createdBy: string
  }
): MarketingCampaign {
  const text = rawText.replace(/\r\n/g, '\n').trim()
  const lines = text.split('\n').map((l) => l.trim())
  const nonEmptyLines = lines.filter(Boolean)

  // Title & subtitle from first line
  const firstLine = nonEmptyLines[0] || 'Nueva campaña'
  const titleParts = firstLine.split(/\s+[—–-]\s+/)
  const title = (titleParts[0] || firstLine).trim()
  const subtitle = (titleParts.slice(1).join(' — ') || '').replace(/\(@[^)]+\)/g, '').trim()

  // Extract metadata lines (Cuenta, Web, Duración)
  const accountMatch = text.match(/Cuenta:\s*(@[\w._-]+)/i) || firstLine.match(/(@[\w._-]+)/)
  const webMatch = text.match(/Web:\s*(https?:\/\/\S+|[\w.-]+\.[a-z]{2,}\S*)/i)
  const durationMatch = text.match(/Duraci[oó]n:\s*(.+)/i)

  const accountHandle = accountMatch ? accountMatch[1].trim() : ''
  const websiteUrl = webMatch ? webMatch[1].trim() : ''
  const durationLabel = durationMatch ? durationMatch[1].trim() : ''

  // Split by numbered sections 1. ... 10.
  const sectionRegex = /^(10|[1-9])\.\s+(.+)$/
  const sections: Record<number, string> = {}
  let currentNum: number | null = null
  const buffer: string[] = []

  const flush = () => {
    if (currentNum !== null) {
      sections[currentNum] = buffer.join('\n').trim()
    }
    buffer.length = 0
  }

  for (const line of lines) {
    const m = line.match(sectionRegex)
    if (m) {
      flush()
      currentNum = Number(m[1])
      continue
    }
    if (currentNum !== null) {
      buffer.push(line)
    }
  }
  flush()

  const cleanBlock = (n: number) =>
    (sections[n] || '')
      .replace(/\n{3,}/g, '\n\n')
      .trim()

  // Block 3: Enemy
  const enemyRaw = cleanBlock(3)
  const enemyLines = enemyRaw.split('\n').map((l) => l.replace(/^[-•*]\s*/, '').trim()).filter(Boolean)
  const enemySummary = enemyLines[0] || ''
  const enemyPoints = enemyLines.slice(1)

  // Block 4: Concept
  const conceptRaw = cleanBlock(4)
  const conceptLines = conceptRaw.split('\n').map((l) => l.trim()).filter(Boolean)
  const conceptQuote = conceptLines[0] || ''
  const conceptDescription = conceptLines.slice(1).join('\n\n')

  // Block 5: Key messages
  const keyMessages = cleanBlock(5)
    .split('\n')
    .map((l) => l.replace(/^[-•*]\s*/, '').trim())
    .filter(Boolean)

  // Block 6: Feeds
  const feedsRaw = cleanBlock(6)
  const feeds: CampaignFeedPillar[] = []
  let inIrl = false
  for (const rawLine of feedsRaw.split('\n')) {
    const line = rawLine.replace(/^[-•*]\s*/, '').trim()
    if (!line) continue
    if (/contenido del d[ií]a a d[ií]a|irl/i.test(line) && line.endsWith(':')) {
      inIrl = true
      continue
    }
    const colonIdx = line.indexOf(':')
    if (colonIdx > 0 && colonIdx < 80) {
      const heading = line.slice(0, colonIdx).trim()
      const desc = line.slice(colonIdx + 1).trim()
      const topicMatch = heading.match(/\(([^)]+)\)/)
      const cleanName = heading.replace(/\([^)]+\)/g, '').trim()
      feeds.push({
        id: crypto.randomUUID(),
        name: cleanName,
        owner: inIrl ? 'Equipo' : defaults.ownerName,
        topic: topicMatch ? topicMatch[1].trim() : inIrl ? 'IRL' : 'Pilar',
        description: desc,
        kind: inIrl ? 'irl' : 'pillar'
      })
    } else if (feeds.length > 0) {
      feeds[feeds.length - 1].description = `${feeds[feeds.length - 1].description}\n${line}`.trim()
    }
  }

  // Block 7: Identity
  const idRaw = cleanBlock(7)
  const visualMatch = idRaw.match(/Visual:\s*([\s\S]*?)(?=\n\s*Verbal:|$)/i)
  const verbalMatch = idRaw.match(/Verbal:\s*([\s\S]*)$/i)
  const visualIdentity = visualMatch ? visualMatch[1].trim() : idRaw
  const verbalIdentity = verbalMatch ? verbalMatch[1].trim() : ''

  // Block 8: Actions (A, B, C)
  const actionsRaw = cleanBlock(8)
  const prepMatch = actionsRaw.match(/A\.\s*[^\n]*\n([\s\S]*?)(?=\nB\.|$)/i)
  const weeklyMatch = actionsRaw.match(/B\.\s*[^\n]*\n([\s\S]*?)(?=\nC\.|$)/i)
  const convMatch = actionsRaw.match(/C\.\s*[^\n]*\n([\s\S]*)$/i)

  const toActionItems = (chunk?: string): CampaignActionItem[] =>
    (chunk || '')
      .split('\n')
      .map((l) => l.replace(/^[-•*]\s*/, '').trim())
      .filter((l) => l.length > 0 && !/^Reglas de publicaci[oó]n:/i.test(l))
      .map((textLine) => ({ id: crypto.randomUUID(), text: textLine, done: false }))

  const rulesMatch = (weeklyMatch?.[1] || actionsRaw).match(/Reglas de publicaci[oó]n:\s*([\s\S]*?)(?=\nC\.|$)/i)
  const publishingRules = rulesMatch ? rulesMatch[1].trim() : ''
  const weeklyWithoutRules = (weeklyMatch?.[1] || '').replace(/Reglas de publicaci[oó]n:[\s\S]*$/i, '')

  // Block 9: Expectations
  const expRaw = cleanBlock(9)
  const expMkt = expRaw.match(/A nivel de Marketing[^:\n]*:\s*([\s\S]*?)(?=A nivel de Estrategia|$)/i)
  const expStr = expRaw.match(/A nivel de Estrategia[^:\n]*:\s*([\s\S]*?)(?=A nivel de Ventas|$)/i)
  const expSal = expRaw.match(/A nivel de Ventas[^:\n]*:\s*([\s\S]*)$/i)

  // Block 10: Measurement
  const measRaw = cleanBlock(10)
  const measurement = defaultMeasurementStages().map((stage) => {
    const keyMap: Record<CampaignMeasurementStage['stage'], RegExp> = {
      reach: /Alcance:\s*(.+)/i,
      interest: /Inter[eé]s[^:]*:\s*(.+)/i,
      action: /Acci[oó]n:\s*(.+)/i,
      business: /Negocio:\s*(.+)/i
    }
    const m = measRaw.match(keyMap[stage.stage])
    return m ? { ...stage, description: m[1].trim() } : stage
  })

  const base = createStructuredCampaign({
    title,
    subtitle: subtitle || 'Campaña de Marketing',
    ownerScope: defaults.ownerScope,
    clientName: defaults.clientName,
    accountHandle,
    websiteUrl,
    durationLabel,
    ownerName: defaults.ownerName,
    createdBy: defaults.createdBy,
    useSevenBlueprint: false
  })

  return {
    ...base,
    objective: cleanBlock(1),
    audience: cleanBlock(2),
    enemySummary,
    enemyPoints,
    conceptQuote,
    conceptDescription,
    keyMessages,
    feeds,
    visualIdentity,
    verbalIdentity,
    actions: {
      preparation: toActionItems(prepMatch?.[1]),
      weeklyExecution: toActionItems(weeklyWithoutRules),
      publishingRules,
      conversionFollowUp: toActionItems(convMatch?.[1])
    },
    expectations: {
      marketing: expMkt ? expMkt[1].trim() : expRaw,
      strategy: expStr ? expStr[1].trim() : '',
      sales: expSal ? expSal[1].trim() : ''
    },
    measurement
  }
}
