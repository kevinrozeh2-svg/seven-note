import { db, type WorkspaceItem, type CanvasNodeItem, type CalendarEventItem } from '../db'
import { loadMarketingCampaigns, type MarketingCampaign } from './marketingCampaigns'
import { loadAgentArtifacts, type AgentArtifact } from './agentHub'
import { loadAirbnbMarketStudy, type AirbnbMarketStudy } from './airbnbMarket'
import { loadOneiTamiTurData, type OneiTamiTurData } from './oneiTamiTur'
import { getSupabaseClient } from './supabase'

export type UnifiedSearchSourceType =
  | 'document'
  | 'canvas'
  | 'campaign'
  | 'agent_artifact'
  | 'airbnb_market'
  | 'onei'
  | 'calendar'

export interface UnifiedSearchResult {
  id: string
  sourceType: UnifiedSearchSourceType
  sourceId: string
  title: string
  subtitle: string
  snippet: string
  tags: string[]
  score: number
  semanticSimilarity?: number
  updatedAt?: number
  metadata?: Record<string, any>
}

export interface SemanticSearchResponse {
  ok: boolean
  mode?: 'hybrid_pgvector' | 'postgres_fts' | 'live_fallback'
  embedding_provider?: 'gemini' | 'openai' | 'none'
  results: UnifiedSearchResult[]
  error?: string
}

function normalizeForMatch(value: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function stripHtmlFast(html?: string): string {
  if (!html) return ''
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

function scoreFields(query: string, terms: string[], title: string, body: string, tags: string[] = []): number {
  const nTitle = normalizeForMatch(title)
  const nBody = normalizeForMatch(body)
  const nTags = normalizeForMatch(tags.join(' '))
  let score = 0
  if (nTitle === query) score += 20
  else if (nTitle.includes(query)) score += 12
  if (nBody.includes(query)) score += 5
  for (const term of terms) {
    if (nTitle.includes(term)) score += 6
    if (nTags.includes(term)) score += 4
    if (nBody.includes(term)) score += 2
  }
  return score
}

function makeSnippet(text: string, query: string, maxLen = 150): string {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return ''
  const norm = normalizeForMatch(clean)
  const idx = norm.indexOf(normalizeForMatch(query))
  if (idx === -1) return clean.length > maxLen ? `${clean.slice(0, maxLen)}…` : clean
  const start = Math.max(0, idx - 45)
  const end = Math.min(clean.length, start + maxLen)
  return `${start > 0 ? '…' : ''}${clean.slice(start, end)}${end < clean.length ? '…' : ''}`
}

export interface LocalSearchDataset {
  workspaces: WorkspaceItem[]
  canvasNodes?: CanvasNodeItem[]
  campaigns?: MarketingCampaign[]
  artifacts?: AgentArtifact[]
  airbnbStudy?: AirbnbMarketStudy
  oneiData?: OneiTamiTurData
  calendarEvents?: CalendarEventItem[]
}

/**
 * 0ms offline unified search across all Seven Note modules:
 * Documents, Canvas cards, Marketing Campaigns, Agent Hub Skills/Contexts,
 * Airbnb Market Study (markets/submarkets/listings), ONEI TAMI TUR, and Operational Calendar.
 */
export function searchLocalUnified(
  rawQuery: string,
  dataset: LocalSearchDataset,
  options: { limit?: number; sourceTypes?: UnifiedSearchSourceType[] } = {}
): UnifiedSearchResult[] {
  const query = normalizeForMatch(rawQuery)
  if (!query) return []
  const terms = query.split(/\s+/).filter((t) => t.length >= 2)
  const effectiveTerms = terms.length > 0 ? terms : [query]
  const limit = options.limit ?? 24
  const allowed = options.sourceTypes?.length ? new Set(options.sourceTypes) : null
  const wants = (t: UnifiedSearchSourceType) => !allowed || allowed.has(t)

  const results: UnifiedSearchResult[] = []

  // 1. Documents
  if (wants('document')) {
    for (const ws of dataset.workspaces) {
      if (ws.isDeleted) continue
      const plain = stripHtmlFast(ws.docContent)
      const tags = ws.tags || []
      const score = scoreFields(query, effectiveTerms, ws.title || '', `${ws.folder || ''} ${plain}`, tags)
      if (score > 0) {
        results.push({
          id: `doc:${ws.id}`,
          sourceType: 'document',
          sourceId: ws.id,
          title: ws.title || 'Sin título',
          subtitle: ws.folder ? `Nota · ${ws.folder}` : 'Nota',
          snippet: makeSnippet(plain || ws.title, rawQuery),
          tags,
          score,
          updatedAt: ws.updatedAt
        })
      }
    }
  }

  // 2. Canvas Nodes
  if (wants('canvas') && dataset.canvasNodes) {
    const wsTitleMap = new Map(dataset.workspaces.map((w) => [w.id, w.title || 'Lienzo']))
    for (const node of dataset.canvasNodes) {
      if (node.isDeleted) continue
      const text = [
        node.data?.title || '',
        stripHtmlFast(node.data?.content || ''),
        node.data?.description || '',
        ...(Array.isArray(node.data?.todos) ? node.data.todos.map((t) => t.text) : [])
      ]
        .filter(Boolean)
        .join(' · ')
      if (!text) continue
      const score = scoreFields(query, effectiveTerms, node.data?.title || text.slice(0, 60), text)
      if (score > 0) {
        results.push({
          id: `canvas:${node.id}`,
          sourceType: 'canvas',
          sourceId: node.workspaceId,
          title: node.data?.title || text.slice(0, 60),
          subtitle: `Lienzo · ${wsTitleMap.get(node.workspaceId) || 'Tablero'}`,
          snippet: makeSnippet(text, rawQuery),
          tags: [node.type],
          score: score * 0.9,
          updatedAt: node.updatedAt
        })
      }
    }
  }

  // 3. Marketing Campaigns
  if (wants('campaign')) {
    const campaigns = dataset.campaigns ?? loadMarketingCampaigns()
    for (const c of campaigns) {
      const body = [
        c.subtitle,
        c.clientName,
        c.accountHandle,
        c.objective,
        c.audience,
        c.conceptQuote,
        c.conceptDescription,
        ...(c.keyMessages || []),
        ...(c.deliverables || []).map((d) => d.title)
      ]
        .filter(Boolean)
        .join(' · ')
      const tags = [c.clientName, c.status, ...(c.channels || [])].filter(Boolean)
      const score = scoreFields(query, effectiveTerms, c.title, body, tags)
      if (score > 0) {
        results.push({
          id: `campaign:${c.id}`,
          sourceType: 'campaign',
          sourceId: c.id,
          title: c.title,
          subtitle: `Campaña · ${c.clientName}`,
          snippet: makeSnippet(body, rawQuery),
          tags,
          score,
          updatedAt: c.updatedAt
        })
      }
    }
  }

  // 4. Agent Hub Artifacts (Skills & Contexts)
  if (wants('agent_artifact')) {
    const artifacts = dataset.artifacts ?? loadAgentArtifacts()
    for (const a of artifacts) {
      const body = [a.summary, a.content, a.agentName, a.category].filter(Boolean).join(' · ')
      const tags = [a.kind, a.category, ...(a.tags || [])].filter(Boolean)
      const score = scoreFields(query, effectiveTerms, a.title, body, tags)
      if (score > 0) {
        results.push({
          id: `agent:${a.id}`,
          sourceType: 'agent_artifact',
          sourceId: a.id,
          title: a.title,
          subtitle: `${a.kind === 'context' ? 'Contexto' : a.kind === 'prompt' ? 'Prompt' : 'Skill'} · ${a.agentName}`,
          snippet: makeSnippet(body, rawQuery),
          tags,
          score,
          updatedAt: a.updatedAt
        })
      }
    }
  }

  // 5. Airbnb Market Study (Markets, Submarkets & Listings)
  if (wants('airbnb_market')) {
    const study = dataset.airbnbStudy ?? loadAirbnbMarketStudy()
    for (const m of study.markets || []) {
      const body = [
        m.subname,
        m.region,
        m.adrLabel,
        m.top25Range,
        m.priority,
        m.idealOffer,
        m.advantages,
        m.operationalRisk,
        m.leadsSummary
      ]
        .filter(Boolean)
        .join(' · ')
      const score = scoreFields(query, effectiveTerms, `Mercado ${m.name}`, body, ['airbnb', 'airdna', m.region])
      if (score > 0) {
        results.push({
          id: `airbnb-m:${m.id}`,
          sourceType: 'airbnb_market',
          sourceId: m.id,
          title: `${m.name} (${m.adrLabel})`,
          subtitle: `Mercado Airbnb · ${m.priority}`,
          snippet: makeSnippet(body, rawQuery),
          tags: ['Airbnb', m.region],
          score,
          updatedAt: study.updatedAt,
          metadata: { marketId: m.id }
        })
      }
    }
    for (const s of study.submarkets || []) {
      const body = [s.marketName, s.propertyTypes, s.targetAdrRange, s.bookingDynamics, s.operationalRisk]
        .filter(Boolean)
        .join(' · ')
      const score = scoreFields(query, effectiveTerms, `${s.name} · ${s.marketName}`, body, ['airbnb', s.marketName])
      if (score > 0) {
        results.push({
          id: `airbnb-sub:${s.id}`,
          sourceType: 'airbnb_market',
          sourceId: s.marketId,
          title: `${s.name} (${s.marketName})`,
          subtitle: `Submercado Airbnb · ${s.targetAdrRange}`,
          snippet: makeSnippet(body, rawQuery),
          tags: ['Submercado', s.marketName],
          score: score * 0.92,
          updatedAt: study.updatedAt,
          metadata: { submarketId: s.id, marketId: s.marketId }
        })
      }
    }
    for (const l of study.listings || []) {
      const body = [l.market, l.feat, l.notes, `USD ${l.adr}/noche`].filter(Boolean).join(' · ')
      const score = scoreFields(query, effectiveTerms, l.name, body, ['airbnb', 'listing', l.market])
      if (score > 0) {
        results.push({
          id: `airbnb-l:${l.id}`,
          sourceType: 'airbnb_market',
          sourceId: l.marketId,
          title: l.name,
          subtitle: `Comparable AirDNA · ${l.market} · USD ${l.adr}/n`,
          snippet: makeSnippet(body, rawQuery),
          tags: ['Comparable', l.market],
          score: score * 0.88,
          updatedAt: study.updatedAt
        })
      }
    }
  }

  // 6. ONEI TAMI TUR
  if (wants('onei')) {
    const onei = dataset.oneiData ?? loadOneiTamiTurData()
    const body = [
      onei.edition,
      onei.periodLabel,
      ...(onei.botInsights || []),
      ...(onei.selectedMarkets || []).slice(0, 12).map((c) => `${c.name}: ${c.currYear} (${c.pctOfPrev}%)`)
    ]
      .filter(Boolean)
      .join(' · ')
    const score = scoreFields(query, effectiveTerms, `ONEI TAMI TUR · ${onei.periodLabel}`, body, ['onei', 'turismo', 'cuba'])
    if (score > 0) {
      results.push({
        id: 'onei:tami-tur',
        sourceType: 'onei',
        sourceId: 'onei-tami-tur',
        title: `ONEI TAMI TUR · ${onei.periodLabel}`,
        subtitle: `Turismo Oficial Cuba · ${onei.edition}`,
        snippet: makeSnippet(body, rawQuery),
        tags: ['ONEI', 'Turismo'],
        score,
        updatedAt: onei.syncedAt
      })
    }
  }

  // 7. Operational Calendar Events
  if (wants('calendar') && dataset.calendarEvents) {
    for (const ev of dataset.calendarEvents) {
      if (ev.isDeleted) continue
      const body = [ev.description, ev.location, ev.startIso.slice(0, 10)].filter(Boolean).join(' · ')
      const score = scoreFields(query, effectiveTerms, ev.title, body, [ev.category, 'calendario'])
      if (score > 0) {
        results.push({
          id: `cal:${ev.id}`,
          sourceType: 'calendar',
          sourceId: ev.id,
          title: ev.title,
          subtitle: `Calendario · ${ev.startIso.slice(0, 10)}`,
          snippet: makeSnippet(body, rawQuery),
          tags: [ev.category],
          score: score * 0.9,
          updatedAt: ev.updatedAt
        })
      }
    }
  }

  results.sort((a, b) => b.score - a.score || (b.updatedAt || 0) - (a.updatedAt || 0))
  return results.slice(0, limit)
}

export async function querySemanticBrain(
  query: string,
  options: { sourceTypes?: UnifiedSearchSourceType[]; spaceId?: string; limit?: number } = {}
): Promise<SemanticSearchResponse> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    const supabase = getSupabaseClient()
    if (supabase) {
      const { data: sessionData } = await supabase.auth.getSession()
      if (sessionData?.session?.access_token) {
        headers.Authorization = `Bearer ${sessionData.session.access_token}`
      }
    }

    const remoteTypes = options.sourceTypes?.filter((t) => t !== 'calendar')
    const res = await fetch('/api/semantic-search', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        action: 'search',
        query,
        sourceTypes: remoteTypes && remoteTypes.length > 0 ? remoteTypes : undefined,
        spaceId: options.spaceId,
        limit: options.limit ?? 12
      })
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || !json.ok) {
      return { ok: false, results: [], error: json.error || `HTTP ${res.status}` }
    }
    const mapped: UnifiedSearchResult[] = Array.isArray(json.results)
      ? json.results.map((r: any) => ({
          id: r.id,
          sourceType: r.source_type,
          sourceId: r.source_id,
          title: r.title,
          subtitle: formatRemoteSubtitle(r.source_type, r.metadata),
          snippet: r.snippet || '',
          tags: Array.isArray(r.tags) ? r.tags : [],
          score: Number(r.score) || 0,
          semanticSimilarity: Number(r.semantic_similarity) || 0,
          updatedAt: Number(r.updated_at) || 0,
          metadata: r.metadata || {}
        }))
      : []

    return {
      ok: true,
      mode: json.mode,
      embedding_provider: json.embedding_provider,
      results: mapped
    }
  } catch (err: any) {
    return { ok: false, results: [], error: err?.message || 'Error consultando Cerebro Seven' }
  }
}

export async function triggerSemanticReindex(): Promise<{
  ok: boolean
  totalChunks?: number
  upsertedChunks?: number
  embeddedChunks?: number
  provider?: string
  warning?: string
  error?: string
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
    const res = await fetch('/api/semantic-search', {
      method: 'POST',
      headers,
      body: JSON.stringify({ action: 'reindex' })
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      return { ok: false, error: json.error || `HTTP ${res.status}` }
    }
    return json
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Error al reindexar Cerebro Seven' }
  }
}

export async function loadAllLocalSearchData(workspaces: WorkspaceItem[]): Promise<LocalSearchDataset> {
  const [canvasNodes, calendarEvents] = await Promise.all([
    db.canvasNodes.filter((n) => !n.isDeleted).toArray().catch(() => []),
    db.calendarEvents.filter((e) => !e.isDeleted).toArray().catch(() => [])
  ])
  return {
    workspaces,
    canvasNodes,
    campaigns: loadMarketingCampaigns(),
    artifacts: loadAgentArtifacts(),
    airbnbStudy: loadAirbnbMarketStudy(),
    oneiData: loadOneiTamiTurData(),
    calendarEvents
  }
}

function formatRemoteSubtitle(sourceType: string, metadata: Record<string, any> = {}): string {
  switch (sourceType) {
    case 'document':
      return metadata?.folder ? `Nota · ${metadata.folder}` : 'Nota'
    case 'canvas':
      return 'Lienzo visual'
    case 'campaign':
      return metadata?.clientName ? `Campaña · ${metadata.clientName}` : 'Campaña de Marketing'
    case 'agent_artifact':
      return metadata?.agentName ? `Hub Agentes · ${metadata.agentName}` : 'Hub de Agentes'
    case 'airbnb_market':
      return metadata?.marketName ? `Mercado Airbnb · ${metadata.marketName}` : 'Estudio Airbnb'
    case 'onei':
      return metadata?.periodLabel ? `ONEI · ${metadata.periodLabel}` : 'ONEI TAMI TUR'
    default:
      return 'Cerebro Seven'
  }
}
