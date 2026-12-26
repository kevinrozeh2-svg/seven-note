import crypto from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'

export type KnowledgeSourceType =
  | 'document'
  | 'canvas'
  | 'campaign'
  | 'agent_artifact'
  | 'airbnb_market'
  | 'onei'

export interface KnowledgeChunkInput {
  id: string
  source_type: KnowledgeSourceType
  source_id: string
  chunk_index: number
  space_id: string | null
  title: string
  content: string
  tags: string[]
  metadata: Record<string, any>
  is_private: boolean
  admin_only: boolean
  owner_user_id: string | null
  content_hash: string
  updated_at: number
}

export interface UnifiedBrainSearchResult {
  id: string
  source_type: KnowledgeSourceType
  source_id: string
  title: string
  space_id: string | null
  snippet: string
  tags: string[]
  metadata: Record<string, any>
  updated_at: number
  fts_rank: number
  semantic_similarity: number
  score: number
}

export interface BrainSearchResponse {
  query: string
  mode: 'hybrid_pgvector' | 'postgres_fts' | 'live_fallback'
  embedding_provider: 'gemini' | 'openai' | 'none'
  total_matches: number
  results: UnifiedBrainSearchResult[]
}

const EMBEDDING_DIM = 768

function getEnv(name: string): string {
  return (process.env[name] || '').trim()
}

export function getActiveEmbeddingProvider(): 'gemini' | 'openai' | 'none' {
  if (getEnv('GEMINI_API_KEY') || getEnv('GOOGLE_GENERATIVE_AI_API_KEY')) return 'gemini'
  if (getEnv('OPENAI_API_KEY')) return 'openai'
  return 'none'
}

export function stripHtmlToText(raw: string): string {
  if (!raw) return ''
  let text = String(raw)
  if (text.trim().startsWith('{') && text.trim().endsWith('}')) {
    try {
      const parsed = JSON.parse(text)
      if (parsed?.type === 'doc') {
        const extract = (node: any): string => {
          if (!node) return ''
          if (node.type === 'text') return node.text || ''
          const kids = Array.isArray(node.content) ? node.content.map(extract).join(' ') : ''
          return kids
        }
        text = extract(parsed)
      }
    } catch {
      // fall through
    }
  }
  return text
    .replace(/<div[^>]*data-type=["']html-embed["'][^>]*>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|blockquote|tr|pre)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

/**
 * Splits long text into overlapping semantic chunks cleanly on paragraph/sentence boundaries.
 */
export function chunkTextForEmbedding(
  text: string,
  maxChars = 1200,
  overlapChars = 180
): string[] {
  const clean = (text || '').trim()
  if (!clean) return []
  if (clean.length <= maxChars) return [clean]

  const chunks: string[] = []
  let start = 0
  while (start < clean.length) {
    let end = Math.min(clean.length, start + maxChars)
    if (end < clean.length) {
      const paraBreak = clean.lastIndexOf('\n\n', end)
      const lineBreak = clean.lastIndexOf('\n', end)
      const sentBreak = clean.lastIndexOf('. ', end)
      const bestBreak = Math.max(paraBreak, lineBreak, sentBreak)
      if (bestBreak > start + Math.floor(maxChars * 0.45)) {
        end = bestBreak + 1
      }
    }
    const piece = clean.slice(start, end).trim()
    if (piece) chunks.push(piece)
    if (end >= clean.length) break
    start = Math.max(end - overlapChars, start + 1)
  }
  return chunks
}

export function hashChunk(sourceType: string, sourceId: string, title: string, content: string): string {
  return crypto
    .createHash('sha256')
    .update(`${sourceType}|${sourceId}|${title}|${content}`)
    .digest('hex')
    .slice(0, 24)
}

export function buildMatchSnippet(text: string, query: string, maxLen = 260): string {
  const clean = (text || '').replace(/\s+/g, ' ').trim()
  if (!clean) return ''
  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2)
  const lower = clean.toLowerCase()
  let bestIdx = -1
  for (const term of terms) {
    const idx = lower.indexOf(term)
    if (idx !== -1 && (bestIdx === -1 || idx < bestIdx)) bestIdx = idx
  }
  if (bestIdx === -1) {
    return clean.length > maxLen ? `${clean.slice(0, maxLen)}…` : clean
  }
  const start = Math.max(0, bestIdx - 70)
  const end = Math.min(clean.length, start + maxLen)
  return `${start > 0 ? '…' : ''}${clean.slice(start, end)}${end < clean.length ? '…' : ''}`
}

/**
 * Computes a 768-dimensional semantic embedding using Gemini or OpenAI (zero external SDK deps).
 * Returns null if no provider key is configured or on transient provider error.
 */
export async function computeEmbedding(
  text: string,
  taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY' = 'RETRIEVAL_QUERY'
): Promise<number[] | null> {
  const cleaned = text.trim().slice(0, 8000)
  if (!cleaned) return null

  const geminiKey = getEnv('GEMINI_API_KEY') || getEnv('GOOGLE_GENERATIVE_AI_API_KEY')
  if (geminiKey) {
    const models = ['gemini-embedding-001', 'text-embedding-004']
    for (const model of models) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: `models/${model}`,
              content: { parts: [{ text: cleaned }] },
              taskType,
              outputDimensionality: EMBEDDING_DIM
            })
          }
        )
        if (!res.ok) continue
        const json: any = await res.json()
        const values = json?.embedding?.values
        if (Array.isArray(values) && values.length === EMBEDDING_DIM) {
          return values
        }
      } catch {
        // try next model or fallback
      }
    }
  }

  const openaiKey = getEnv('OPENAI_API_KEY')
  if (openaiKey) {
    try {
      const res = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`
        },
        body: JSON.stringify({
          model: 'text-embedding-3-small',
          input: cleaned,
          dimensions: EMBEDDING_DIM
        })
      })
      if (res.ok) {
        const json: any = await res.json()
        const values = json?.data?.[0]?.embedding
        if (Array.isArray(values) && values.length === EMBEDDING_DIM) {
          return values
        }
      }
    } catch {
      // fall through
    }
  }

  return null
}

export function formatPgVector(values: number[] | null): string | null {
  if (!values || values.length === 0) return null
  return `[${values.map((v) => (Number.isFinite(v) ? Number(v.toFixed(6)) : 0)).join(',')}]`
}

export function buildCampaignSearchableText(c: any): string {
  if (!c || typeof c !== 'object') return ''
  const parts: string[] = [
    c.title,
    c.subtitle,
    c.clientName ? `Cliente: ${c.clientName}` : '',
    c.accountHandle,
    c.objective ? `Objetivo: ${c.objective}` : '',
    c.audience ? `Público: ${c.audience}` : '',
    c.enemySummary ? `Enemigo: ${c.enemySummary}` : '',
    ...(Array.isArray(c.enemyPoints) ? c.enemyPoints : []),
    c.conceptQuote,
    c.conceptDescription,
    ...(Array.isArray(c.keyMessages) ? c.keyMessages : []),
    ...(Array.isArray(c.feeds)
      ? c.feeds.map((f: any) => `${f.name || ''} (${f.topic || ''}): ${f.description || ''}`)
      : []),
    c.visualIdentity,
    c.verbalIdentity,
    c.learnings,
    ...(Array.isArray(c.deliverables)
      ? c.deliverables.map((d: any) => `Entregable: ${d.title || ''} (${d.channel || ''}, ${d.status || ''})`)
      : []),
    ...(Array.isArray(c.customBlocks)
      ? c.customBlocks.map((b: any) => `${b.title || ''}: ${b.content || ''}`)
      : [])
  ]
  return parts.filter(Boolean).join('\n').trim()
}

export function buildAirbnbStudyChunks(rowId: string, payload: any, updatedAt: number): KnowledgeChunkInput[] {
  if (!payload || typeof payload !== 'object') return []
  const chunks: KnowledgeChunkInput[] = []

  // ONEI TAMI TUR study
  if (rowId === 'onei-tami-tur' || payload.kpis?.internationalVisitors) {
    const kpiSummary = [
      `ONEI TAMI TUR ${payload.edition || ''} (${payload.periodLabel || ''})`,
      ...(Array.isArray(payload.botInsights) ? payload.botInsights : []),
      ...(Array.isArray(payload.selectedMarkets)
        ? payload.selectedMarkets
            .slice(0, 15)
            .map((m: any) => `${m.name}: ${m.currYear} (${m.pctOfPrev}% vs año ant., cuota ${m.sharePct}%)`)
        : []),
      ...(Array.isArray(payload.notes) ? payload.notes : [])
    ]
      .filter(Boolean)
      .join('\n')

    const parts = chunkTextForEmbedding(kpiSummary)
    parts.forEach((content, idx) => {
      const title = `ONEI TAMI TUR · ${payload.periodLabel || payload.edition || 'Turismo Cuba'}`
      chunks.push({
        id: `onei:${rowId}:${idx}`,
        source_type: 'onei',
        source_id: rowId,
        chunk_index: idx,
        space_id: null,
        title,
        content,
        tags: ['onei', 'turismo', 'cuba', 'airbnb'],
        metadata: { edition: payload.edition, periodLabel: payload.periodLabel },
        is_private: false,
        admin_only: false,
        owner_user_id: null,
        content_hash: hashChunk('onei', rowId, title, content),
        updated_at: updatedAt
      })
    })
    return chunks
  }

  // AirDNA Cuba Market Study: overview + per-market + submarkets + top listings
  const overviewText = [
    payload.title,
    payload.subtitle,
    ...(Array.isArray(payload.executiveSummary) ? payload.executiveSummary : []),
    ...(Array.isArray(payload.operationalRisks)
      ? payload.operationalRisks.map((r: any) => `Riesgo ${r.title}: ${r.description}`)
      : []),
    ...(Array.isArray(payload.actionPlan)
      ? payload.actionPlan.map((p: any) => `Plan ${p.horizon} ${p.title}: ${p.description}`)
      : []),
    ...(Array.isArray(payload.customNotes)
      ? payload.customNotes.map((n: any) => `${n.title}: ${n.content}`)
      : [])
  ]
    .filter(Boolean)
    .join('\n')

  chunkTextForEmbedding(overviewText).forEach((content, idx) => {
    const title = payload.title || 'Estudio de Mercado Airbnb (Cuba)'
    chunks.push({
      id: `airbnb_market:${rowId}:overview:${idx}`,
      source_type: 'airbnb_market',
      source_id: rowId,
      chunk_index: idx,
      space_id: null,
      title,
      content,
      tags: ['airbnb', 'airdna', 'cuba', 'mercado'],
      metadata: { section: 'overview' },
      is_private: false,
      admin_only: false,
      owner_user_id: null,
      content_hash: hashChunk('airbnb_market', `${rowId}:overview:${idx}`, title, content),
      updated_at: updatedAt
    })
  })

  if (Array.isArray(payload.markets)) {
    payload.markets.forEach((m: any, mIdx: number) => {
      const submarkets = Array.isArray(payload.submarkets)
        ? payload.submarkets.filter((s: any) => s.marketId === m.id)
        : []
      const marketText = [
        `Mercado ${m.name} (${m.subname || m.region || ''}) · Score ${m.score}/100`,
        `Ingreso anual: USD ${m.annualRevenue} (${m.revenueYoY}), Activos: ${m.activeListings}, ADR: ${m.adrLabel}, Top 25%: ${m.top25Range}, Ocupación: ${m.occupancyLabel}`,
        `Prioridad: ${m.priority}. Leads activos: ${m.leadsActive}. ${m.leadsSummary || ''}`,
        `Oferta ideal: ${m.idealOffer || ''}`,
        `Ventajas: ${m.advantages || ''}`,
        `Riesgo operativo: ${m.operationalRisk || ''}`,
        ...submarkets.map(
          (s: any) =>
            `Submercado ${s.name}: ${s.targetAdrRange} · ${s.propertyTypes} · ${s.bookingDynamics} · Riesgo: ${s.operationalRisk || ''}`
        )
      ]
        .filter(Boolean)
        .join('\n')

      const title = `Mercado Airbnb · ${m.name}`
      chunks.push({
        id: `airbnb_market:${rowId}:m:${m.id || mIdx}`,
        source_type: 'airbnb_market',
        source_id: `${rowId}#market:${m.id || mIdx}`,
        chunk_index: 100 + mIdx,
        space_id: null,
        title,
        content: marketText,
        tags: ['airbnb', 'airdna', String(m.name || '').toLowerCase()],
        metadata: { section: 'market', marketId: m.id, marketName: m.name },
        is_private: false,
        admin_only: false,
        owner_user_id: null,
        content_hash: hashChunk('airbnb_market', m.id || String(mIdx), title, marketText),
        updated_at: updatedAt
      })
    })
  }

  return chunks
}

function isMissingChunksTableError(error: any): boolean {
  if (!error) return false
  const code = String(error.code || '')
  const msg = String(error.message || '').toLowerCase()
  return (
    code === '42P01' ||
    code === '42883' ||
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    msg.includes('seven_knowledge_chunks') ||
    msg.includes('hybrid_search_knowledge')
  )
}

/**
 * Incrementally indexes all Seven Note sources (documents, canvas notes, marketing campaigns,
 * agent artifacts, Airbnb/ONEI studies) into public.seven_knowledge_chunks.
 */
export async function reindexKnowledgeBase(
  supabase: SupabaseClient,
  options: { includePrivate?: boolean; maxEmbeddingsPerRun?: number } = {}
): Promise<{
  ok: boolean
  tableReady: boolean
  totalChunks: number
  upsertedChunks: number
  embeddedChunks: number
  deletedOrphans: number
  provider: 'gemini' | 'openai' | 'none'
  warning?: string
}> {
  const provider = getActiveEmbeddingProvider()
  const maxEmbeddings = options.maxEmbeddingsPerRun ?? 60

  const [spacesRes, docsRes, nodesRes, campaignsRes, artifactsRes, studiesRes] = await Promise.all([
    supabase.from('seven_spaces').select('id, is_private, admin_only, is_deleted').eq('is_deleted', false),
    supabase
      .from('seven_workspaces')
      .select('id, space_id, folder, title, doc_content, metadata, is_private, user_id, updated_at')
      .eq('is_deleted', false)
      .limit(1000),
    supabase
      .from('seven_canvas_nodes')
      .select('id, workspace_id, type, data, updated_at')
      .eq('is_deleted', false)
      .limit(2000),
    supabase.from('marketing_campaigns').select('id, payload, updated_at').limit(300),
    supabase.from('agent_artifacts').select('id, payload, updated_at').limit(300),
    supabase.from('airbnb_market_studies').select('id, payload, updated_at').limit(50)
  ])

  const spaceMap = new Map<string, { is_private: boolean; admin_only: boolean }>()
  for (const sp of spacesRes.data || []) {
    spaceMap.set(sp.id, {
      is_private: Boolean(sp.is_private),
      admin_only: Boolean(sp.admin_only)
    })
  }

  const desiredChunks: KnowledgeChunkInput[] = []
  const docPrivacyMap = new Map<string, { space_id: string | null; title: string; is_private: boolean; admin_only: boolean; owner_user_id: string | null }>()

  // 1. Documents
  for (const doc of docsRes.data || []) {
    const sp = doc.space_id ? spaceMap.get(doc.space_id) : undefined
    const isPrivate = Boolean(doc.is_private || sp?.is_private)
    const adminOnly = Boolean(sp?.admin_only)
    docPrivacyMap.set(doc.id, {
      space_id: doc.space_id || null,
      title: doc.title || 'Sin título',
      is_private: isPrivate,
      admin_only: adminOnly,
      owner_user_id: doc.user_id || null
    })
    if (isPrivate && !options.includePrivate) continue

    const meta = doc.metadata || {}
    const tags: string[] = Array.isArray(meta.tags) ? meta.tags.map(String) : []
    const plain = stripHtmlToText(doc.doc_content || '')
    const fullText = [doc.folder ? `Carpeta: ${doc.folder}` : '', plain].filter(Boolean).join('\n')
    const pieces = chunkTextForEmbedding(fullText || doc.title || '')
    const updatedAt = Number(doc.updated_at) || Date.now()

    pieces.forEach((content, idx) => {
      const title = doc.title || 'Sin título'
      desiredChunks.push({
        id: `document:${doc.id}:${idx}`,
        source_type: 'document',
        source_id: doc.id,
        chunk_index: idx,
        space_id: doc.space_id || null,
        title,
        content,
        tags,
        metadata: { folder: doc.folder || null },
        is_private: isPrivate,
        admin_only: adminOnly,
        owner_user_id: doc.user_id || null,
        content_hash: hashChunk('document', doc.id, title, content),
        updated_at: updatedAt
      })
    })
  }

  // 2. Canvas notes grouped by workspace
  const canvasGrouped = new Map<string, string[]>()
  const canvasUpdated = new Map<string, number>()
  for (const node of nodesRes.data || []) {
    const d = node.data || {}
    const lines: string[] = []
    if (d.title) lines.push(String(d.title))
    if (d.content) lines.push(stripHtmlToText(String(d.content)))
    if (d.description) lines.push(String(d.description))
    if (Array.isArray(d.todos)) {
      for (const t of d.todos) {
        if (t?.text) lines.push(`${t.completed ? '[x]' : '[ ]'} ${t.text}`)
      }
    }
    const text = lines.join(' — ').trim()
    if (!text) continue
    const arr = canvasGrouped.get(node.workspace_id) || []
    arr.push(text)
    canvasGrouped.set(node.workspace_id, arr)
    const ts = Number(node.updated_at) || 0
    if (ts > (canvasUpdated.get(node.workspace_id) || 0)) {
      canvasUpdated.set(node.workspace_id, ts)
    }
  }
  for (const [wsId, notes] of canvasGrouped.entries()) {
    const parent = docPrivacyMap.get(wsId)
    if (!parent) continue
    if (parent.is_private && !options.includePrivate) continue
    const joined = notes.join('\n')
    chunkTextForEmbedding(joined).forEach((content, idx) => {
      const title = `Lienzo · ${parent.title}`
      desiredChunks.push({
        id: `canvas:${wsId}:${idx}`,
        source_type: 'canvas',
        source_id: wsId,
        chunk_index: idx,
        space_id: parent.space_id,
        title,
        content,
        tags: ['canvas', 'lienzo'],
        metadata: { workspace_id: wsId },
        is_private: parent.is_private,
        admin_only: parent.admin_only,
        owner_user_id: parent.owner_user_id,
        content_hash: hashChunk('canvas', wsId, title, content),
        updated_at: canvasUpdated.get(wsId) || Date.now()
      })
    })
  }

  // 3. Marketing Campaigns
  for (const row of campaignsRes.data || []) {
    const c = row.payload
    if (!c) continue
    const text = buildCampaignSearchableText(c)
    if (!text) continue
    const updatedAt = typeof c.updatedAt === 'number' ? c.updatedAt : Date.parse(row.updated_at) || Date.now()
    chunkTextForEmbedding(text).forEach((content, idx) => {
      const title = `Campaña · ${c.title || 'Sin título'}`
      desiredChunks.push({
        id: `campaign:${row.id}:${idx}`,
        source_type: 'campaign',
        source_id: row.id,
        chunk_index: idx,
        space_id: null,
        title,
        content,
        tags: [c.ownerScope === 'client' ? 'cliente' : 'estudio-seven', c.status || 'planning', ...(Array.isArray(c.channels) ? c.channels : [])],
        metadata: { clientName: c.clientName, status: c.status, ownerScope: c.ownerScope },
        is_private: false,
        admin_only: false,
        owner_user_id: null,
        content_hash: hashChunk('campaign', row.id, title, content),
        updated_at: updatedAt
      })
    })
  }

  // 4. Agent Hub Artifacts (Skills & Contexts)
  for (const row of artifactsRes.data || []) {
    const a = row.payload
    if (!a) continue
    const text = [a.title, a.summary, a.category, a.agentName, a.content].filter(Boolean).join('\n')
    const updatedAt = typeof a.updatedAt === 'number' ? a.updatedAt : Date.parse(row.updated_at) || Date.now()
    chunkTextForEmbedding(text).forEach((content, idx) => {
      const title = `${a.kind === 'context' ? 'Contexto' : a.kind === 'prompt' ? 'Prompt' : 'Skill'} · ${a.title || a.slug}`
      desiredChunks.push({
        id: `agent_artifact:${row.id}:${idx}`,
        source_type: 'agent_artifact',
        source_id: row.id,
        chunk_index: idx,
        space_id: null,
        title,
        content,
        tags: [a.kind || 'skill', a.category || 'General', ...(Array.isArray(a.tags) ? a.tags : [])],
        metadata: { kind: a.kind, slug: a.slug, agentName: a.agentName },
        is_private: false,
        admin_only: false,
        owner_user_id: null,
        content_hash: hashChunk('agent_artifact', row.id, title, content),
        updated_at: updatedAt
      })
    })
  }

  // 5. Airbnb Market & ONEI TAMI TUR
  for (const row of studiesRes.data || []) {
    const ts = Date.parse(row.updated_at) || Date.now()
    desiredChunks.push(...buildAirbnbStudyChunks(row.id, row.payload, ts))
  }

  // Check existing hashes so unchanged chunks keep their existing embeddings
  const { data: existingRows, error: existErr } = await supabase
    .from('seven_knowledge_chunks')
    .select('id, content_hash, embedding')

  if (existErr) {
    if (isMissingChunksTableError(existErr)) {
      return {
        ok: false,
        tableReady: false,
        totalChunks: desiredChunks.length,
        upsertedChunks: 0,
        embeddedChunks: 0,
        deletedOrphans: 0,
        provider,
        warning: 'La tabla seven_knowledge_chunks aún no existe en Supabase. Ejecuta la sección 20 de src/supabase_schema.sql.'
      }
    }
    throw new Error(`Error leyendo seven_knowledge_chunks: ${existErr.message}`)
  }

  const existingMap = new Map<string, { content_hash: string | null; hasEmbedding: boolean }>()
  for (const r of existingRows || []) {
    existingMap.set(r.id, {
      content_hash: r.content_hash || null,
      hasEmbedding: Boolean(r.embedding)
    })
  }

  const desiredIds = new Set(desiredChunks.map((c) => c.id))
  const orphanIds = (existingRows || []).map((r: any) => r.id).filter((id: string) => !desiredIds.has(id))

  let deletedOrphans = 0
  if (orphanIds.length > 0) {
    for (let i = 0; i < orphanIds.length; i += 100) {
      const batch = orphanIds.slice(i, i + 100)
      const { error: delErr } = await supabase.from('seven_knowledge_chunks').delete().in('id', batch)
      if (!delErr) deletedOrphans += batch.length
    }
  }

  let upsertedChunks = 0
  let embeddedChunks = 0
  const toUpsert: any[] = []

  for (const chunk of desiredChunks) {
    const prev = existingMap.get(chunk.id)
    const unchanged = prev && prev.content_hash === chunk.content_hash
    const needsEmbedding = provider !== 'none' && (!unchanged || !prev?.hasEmbedding) && embeddedChunks < maxEmbeddings

    if (unchanged && !needsEmbedding) {
      continue
    }

    let embeddingStr: string | null | undefined = undefined
    if (needsEmbedding) {
      const vec = await computeEmbedding(`${chunk.title}\n\n${chunk.content}`, 'RETRIEVAL_DOCUMENT')
      if (vec) {
        embeddingStr = formatPgVector(vec)
        embeddedChunks += 1
      }
    }

    const rowPayload: Record<string, any> = { ...chunk }
    if (embeddingStr !== undefined) {
      rowPayload.embedding = embeddingStr
    }
    toUpsert.push(rowPayload)
  }

  for (let i = 0; i < toUpsert.length; i += 50) {
    const batch = toUpsert.slice(i, i + 50)
    const { error: upErr } = await supabase
      .from('seven_knowledge_chunks')
      .upsert(batch, { onConflict: 'id' })
    if (!upErr) {
      upsertedChunks += batch.length
    }
  }

  return {
    ok: true,
    tableReady: true,
    totalChunks: desiredChunks.length,
    upsertedChunks,
    embeddedChunks,
    deletedOrphans,
    provider
  }
}

/**
 * Unified hybrid search ("Cerebro Seven"):
 * 1. Tries Postgres RPC hybrid_search_knowledge (FTS + pgvector cosine RRF)
 * 2. Falls back cleanly to live cross-module search if chunks table is empty or not migrated yet.
 */
export async function hybridSearchBrain(
  supabase: SupabaseClient,
  params: {
    query: string
    sourceTypes?: KnowledgeSourceType[]
    spaceId?: string
    includePrivate?: boolean
    limit?: number
  }
): Promise<BrainSearchResponse> {
  const query = params.query.trim()
  const limit = Math.max(1, Math.min(params.limit ?? 12, 30))
  const provider = getActiveEmbeddingProvider()

  if (!query) {
    return { query, mode: 'live_fallback', embedding_provider: provider, total_matches: 0, results: [] }
  }

  // 1. Compute query embedding if configured
  const queryVector = provider !== 'none' ? await computeEmbedding(query, 'RETRIEVAL_QUERY') : null
  const vectorParam = formatPgVector(queryVector)

  // 2. Try Postgres hybrid RPC (FTS + pgvector)
  try {
    const { data: rpcRows, error: rpcErr } = await supabase.rpc('hybrid_search_knowledge', {
      p_query_text: query,
      p_query_embedding: vectorParam,
      p_match_count: limit * 2,
      p_source_types: params.sourceTypes && params.sourceTypes.length > 0 ? params.sourceTypes : null,
      p_space_id: params.spaceId || null,
      p_include_private: Boolean(params.includePrivate),
      p_rrf_k: 50
    })

    if (!rpcErr && Array.isArray(rpcRows) && rpcRows.length > 0) {
      // Deduplicate by (source_type, source_id), keeping best scoring chunk per entity
      const seen = new Set<string>()
      const deduped: UnifiedBrainSearchResult[] = []
      for (const r of rpcRows) {
        const key = `${r.source_type}:${r.source_id}`
        if (seen.has(key)) continue
        seen.add(key)
        deduped.push({
          id: r.id,
          source_type: r.source_type as KnowledgeSourceType,
          source_id: r.source_id,
          title: r.title || 'Sin título',
          space_id: r.space_id || null,
          snippet: buildMatchSnippet(r.content || '', query),
          tags: Array.isArray(r.tags) ? r.tags : [],
          metadata: r.metadata || {},
          updated_at: Number(r.updated_at) || 0,
          fts_rank: Number(r.fts_rank) || 0,
          semantic_similarity: Number(r.semantic_similarity) || 0,
          score: Number(r.combined_score) || 0
        })
        if (deduped.length >= limit) break
      }

      const usedVector = Boolean(vectorParam && deduped.some((d) => d.semantic_similarity > 0))
      return {
        query,
        mode: usedVector ? 'hybrid_pgvector' : 'postgres_fts',
        embedding_provider: provider,
        total_matches: deduped.length,
        results: deduped
      }
    }
  } catch {
    // Fall through to live cross-module search
  }

  // 3. Live cross-module fallback (works immediately even before running reindex or SQL v20)
  return liveFallbackUnifiedSearch(supabase, {
    query,
    sourceTypes: params.sourceTypes,
    spaceId: params.spaceId,
    includePrivate: Boolean(params.includePrivate),
    limit,
    provider
  })
}

async function liveFallbackUnifiedSearch(
  supabase: SupabaseClient,
  params: {
    query: string
    sourceTypes?: KnowledgeSourceType[]
    spaceId?: string
    includePrivate: boolean
    limit: number
    provider: 'gemini' | 'openai' | 'none'
  }
): Promise<BrainSearchResponse> {
  const allowedTypes = params.sourceTypes?.length
    ? new Set<KnowledgeSourceType>(params.sourceTypes)
    : null
  const wants = (t: KnowledgeSourceType) => !allowedTypes || allowedTypes.has(t)

  const normalizedQuery = params.query
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
  const terms = normalizedQuery
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2)
  const effectiveTerms = terms.length > 0 ? terms : [normalizedQuery]

  const scoreText = (title: string, body: string, tags: string[]): number => {
    const normTitle = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    const normBody = body.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    const normTags = tags.join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    let score = 0
    if (normTitle.includes(normalizedQuery)) score += 12
    if (normBody.includes(normalizedQuery)) score += 5
    for (const term of effectiveTerms) {
      if (normTitle.includes(term)) score += 6
      if (normTags.includes(term)) score += 4
      if (normBody.includes(term)) score += 2
    }
    return score
  }

  const hits: UnifiedBrainSearchResult[] = []

  const { data: privateSpaces } = await supabase
    .from('seven_spaces')
    .select('id')
    .eq('is_private', true)
  const privateSpaceIds = new Set((privateSpaces || []).map((s: any) => s.id))

  // Documents & Canvas
  if (wants('document') || wants('canvas')) {
    let q = supabase
      .from('seven_workspaces')
      .select('id, space_id, folder, title, doc_content, metadata, updated_at, is_private')
      .eq('is_deleted', false)
      .order('updated_at', { ascending: false })
      .limit(400)
    if (!params.includePrivate) q = q.eq('is_private', false)
    if (params.spaceId) q = q.eq('space_id', params.spaceId)

    const { data: docs } = await q
    for (const d of docs || []) {
      if (!params.includePrivate && d.space_id && privateSpaceIds.has(d.space_id)) continue
      const plain = stripHtmlToText(d.doc_content || '')
      const tags: string[] = Array.isArray(d.metadata?.tags) ? d.metadata.tags : []
      const s = scoreText(d.title || '', `${d.folder || ''} ${plain}`, tags)
      if (s > 0 && wants('document')) {
        hits.push({
          id: `document:${d.id}`,
          source_type: 'document',
          source_id: d.id,
          title: d.title || 'Sin título',
          space_id: d.space_id || null,
          snippet: buildMatchSnippet(plain || d.title || '', params.query),
          tags,
          metadata: { folder: d.folder || null },
          updated_at: Number(d.updated_at) || 0,
          fts_rank: s,
          semantic_similarity: 0,
          score: s
        })
      }
    }
  }

  // Marketing Campaigns
  if (wants('campaign') && !params.spaceId) {
    const { data: campaigns } = await supabase.from('marketing_campaigns').select('id, payload, updated_at').limit(200)
    for (const row of campaigns || []) {
      const c = row.payload
      if (!c) continue
      const text = buildCampaignSearchableText(c)
      const tags = [c.clientName || '', c.status || '', ...(Array.isArray(c.channels) ? c.channels : [])].filter(Boolean)
      const s = scoreText(c.title || '', text, tags)
      if (s > 0) {
        hits.push({
          id: `campaign:${row.id}`,
          source_type: 'campaign',
          source_id: row.id,
          title: `Campaña · ${c.title || 'Sin título'}`,
          space_id: null,
          snippet: buildMatchSnippet(text, params.query),
          tags,
          metadata: { clientName: c.clientName, status: c.status },
          updated_at: typeof c.updatedAt === 'number' ? c.updatedAt : Date.parse(row.updated_at) || 0,
          fts_rank: s,
          semantic_similarity: 0,
          score: s
        })
      }
    }
  }

  // Agent Artifacts
  if (wants('agent_artifact') && !params.spaceId) {
    const { data: artifacts } = await supabase.from('agent_artifacts').select('id, payload, updated_at').limit(200)
    for (const row of artifacts || []) {
      const a = row.payload
      if (!a) continue
      const text = [a.summary, a.content, a.agentName, a.category].filter(Boolean).join('\n')
      const tags = [a.kind || 'skill', ...(Array.isArray(a.tags) ? a.tags : [])]
      const s = scoreText(a.title || a.slug || '', text, tags)
      if (s > 0) {
        hits.push({
          id: `agent_artifact:${row.id}`,
          source_type: 'agent_artifact',
          source_id: row.id,
          title: `${a.kind === 'context' ? 'Contexto' : 'Skill'} · ${a.title || a.slug}`,
          space_id: null,
          snippet: buildMatchSnippet(text, params.query),
          tags,
          metadata: { kind: a.kind, slug: a.slug, agentName: a.agentName },
          updated_at: typeof a.updatedAt === 'number' ? a.updatedAt : Date.parse(row.updated_at) || 0,
          fts_rank: s,
          semantic_similarity: 0,
          score: s
        })
      }
    }
  }

  // Airbnb Market & ONEI
  if ((wants('airbnb_market') || wants('onei')) && !params.spaceId) {
    const { data: studies } = await supabase.from('airbnb_market_studies').select('id, payload, updated_at').limit(30)
    for (const row of studies || []) {
      const chunks = buildAirbnbStudyChunks(row.id, row.payload, Date.parse(row.updated_at) || Date.now())
      for (const ch of chunks) {
        if (!wants(ch.source_type)) continue
        const s = scoreText(ch.title, ch.content, ch.tags)
        if (s > 0) {
          hits.push({
            id: ch.id,
            source_type: ch.source_type,
            source_id: ch.source_id,
            title: ch.title,
            space_id: null,
            snippet: buildMatchSnippet(ch.content, params.query),
            tags: ch.tags,
            metadata: ch.metadata,
            updated_at: ch.updated_at,
            fts_rank: s,
            semantic_similarity: 0,
            score: s
          })
        }
      }
    }
  }

  hits.sort((a, b) => b.score - a.score || b.updated_at - a.updated_at)
  const sliced = hits.slice(0, params.limit)
  return {
    query: params.query,
    mode: 'live_fallback',
    embedding_provider: params.provider,
    total_matches: sliced.length,
    results: sliced
  }
}
