import { getSupabaseClient, isSupabaseConfigured } from './supabase'
import {
  db,
  getPendingHardDeletes,
  recordPendingHardDeletes,
  clearPendingHardDeletes
} from '../db'
import { ensureDexieModulesMigrated } from './dexieModulesMigration'

export type AgentArtifactKind = 'skill' | 'context' | 'prompt'

export interface AgentArtifact {
  id: string
  kind: AgentArtifactKind
  title: string
  slug: string
  summary: string
  content: string
  category: string
  tags: string[]
  agentName: string
  version: string
  visibility: 'public'
  pinned?: boolean
  createdAt: number
  updatedAt: number
  createdBy: string
}

export const AGENT_ARTIFACT_KINDS: {
  id: AgentArtifactKind
  label: string
  plural: string
  description: string
  badgeColor: string
}[] = [
  {
    id: 'skill',
    label: 'Skill',
    plural: 'Skills',
    description: 'Instrucciones reutilizables (SKILL.md) y procedimientos para agentes.',
    badgeColor: '#8b5cf6',
  },
  {
    id: 'context',
    label: 'Contexto',
    plural: 'Contextos',
    description: 'Contexto específico de marca, producto, arquitectura o reglas del equipo.',
    badgeColor: '#0ea5e9',
  },
  {
    id: 'prompt',
    label: 'Prompt',
    plural: 'Prompts',
    description: 'Prompts del sistema o plantillas listas para copiar y usar con cualquier agente.',
    badgeColor: '#10b981',
  },
]

export const AGENT_CATEGORIES = [
  'General',
  'Desarrollo',
  'Diseño',
  'Marketing',
  'Producto',
  'Operaciones',
  'Investigación',
] as const

const STORAGE_KEY = 'seven-note-agent-hub-v1'
const TABLE_NAME = 'agent_artifacts'
export const AGENT_ARTIFACTS_CHANGED_EVENT = 'seven_note_agent_artifacts_changed'

export function slugifyArtifact(text: string): string {
  return (
    text
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || 'artifact'
  )
}

export function normalizeAgentArtifact(raw: any): AgentArtifact {
  const now = Date.now()
  const kind: AgentArtifactKind =
    raw?.kind === 'skill' || raw?.kind === 'context' || raw?.kind === 'prompt'
      ? raw.kind
      : 'skill'
  const title = typeof raw?.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Sin título'
  const slug =
    typeof raw?.slug === 'string' && raw.slug.trim()
      ? slugifyArtifact(raw.slug)
      : slugifyArtifact(title)

  return {
    id: typeof raw?.id === 'string' && raw.id.trim() ? raw.id : `agent-${now}-${Math.random().toString(36).slice(2, 8)}`,
    kind,
    title,
    slug,
    summary: typeof raw?.summary === 'string' ? raw.summary : '',
    content: typeof raw?.content === 'string' ? raw.content : '',
    category: typeof raw?.category === 'string' && raw.category.trim() ? raw.category.trim() : 'General',
    tags: Array.isArray(raw?.tags)
      ? raw.tags.map((t: any) => String(t).trim()).filter(Boolean)
      : [],
    agentName: typeof raw?.agentName === 'string' && raw.agentName.trim() ? raw.agentName.trim() : 'Agente IA',
    version: typeof raw?.version === 'string' && raw.version.trim() ? raw.version.trim() : '1.0.0',
    visibility: 'public',
    pinned: Boolean(raw?.pinned),
    createdAt: typeof raw?.createdAt === 'number' ? raw.createdAt : now,
    updatedAt: typeof raw?.updatedAt === 'number' ? raw.updatedAt : now,
    createdBy: typeof raw?.createdBy === 'string' && raw.createdBy.trim() ? raw.createdBy.trim() : 'Equipo',
  }
}

export function createAgentArtifact(partial: Partial<AgentArtifact> = {}): AgentArtifact {
  const now = Date.now()
  const title = partial.title?.trim() || (partial.kind === 'context' ? 'Nuevo Contexto Público' : 'Nueva Skill de Agente')
  return normalizeAgentArtifact({
    id: `agent-${now}-${Math.random().toString(36).slice(2, 8)}`,
    kind: partial.kind || 'skill',
    title,
    slug: partial.slug || slugifyArtifact(title),
    summary: partial.summary || '',
    content: partial.content || '',
    category: partial.category || 'General',
    tags: partial.tags || [],
    agentName: partial.agentName || 'Antigravity',
    version: partial.version || '1.0.0',
    visibility: 'public',
    pinned: Boolean(partial.pinned),
    createdAt: now,
    updatedAt: now,
    createdBy: partial.createdBy || 'Equipo',
  })
}

let artifactsMemoryCache: AgentArtifact[] | null = null
let artifactsHydrated = false

function sortArtifacts(items: AgentArtifact[]): AgentArtifact[] {
  return [...items].sort((a, b) => {
    if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1
    return b.updatedAt - a.updatedAt
  })
}

function readLegacyArtifactsSync(): AgentArtifact[] {
  if (typeof localStorage === 'undefined') return []
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return sortArtifacts(parsed.map(normalizeAgentArtifact))
  } catch {
    return []
  }
}

export function loadAgentArtifacts(): AgentArtifact[] {
  if (artifactsMemoryCache) return artifactsMemoryCache
  const initial = readLegacyArtifactsSync()
  artifactsMemoryCache = initial
  if (!artifactsHydrated && typeof window !== 'undefined') {
    void hydrateAgentArtifactsFromDexie()
  }
  return initial
}

export async function hydrateAgentArtifactsFromDexie(): Promise<AgentArtifact[]> {
  await ensureDexieModulesMigrated()
  try {
    const rows = await db.agentArtifacts.filter((r) => !r.isDeleted).toArray()
    const list = sortArtifacts(
      rows
        .map((r) => (r.payload ? normalizeAgentArtifact(r.payload) : null))
        .filter((a): a is AgentArtifact => Boolean(a))
    )
    artifactsHydrated = true
    artifactsMemoryCache = list
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(AGENT_ARTIFACTS_CHANGED_EVENT))
    }
    return list
  } catch {
    return artifactsMemoryCache || []
  }
}

export function saveAgentArtifacts(
  items: AgentArtifact[],
  options: { fromRemote?: boolean } = {}
): void {
  const normalized = sortArtifacts(items.map(normalizeAgentArtifact))
  artifactsMemoryCache = normalized
  artifactsHydrated = true

  const syncStatus = options.fromRemote ? ('synced' as const) : ('pending' as const)
  void db.transaction('rw', db.agentArtifacts, async () => {
    const existing = await db.agentArtifacts.toArray()
    const existingMap = new Map(existing.map((r) => [r.id, r]))
    const nextIds = new Set(normalized.map((a) => a.id))
    const toPut = normalized.map((a) => {
      const prev = existingMap.get(a.id)
      const nextStatus =
        options.fromRemote && prev?.syncStatus === 'pending' && prev.updatedAt > a.updatedAt
          ? 'pending'
          : syncStatus
      return {
        id: a.id,
        kind: a.kind,
        slug: a.slug,
        payload: a,
        updatedAt: a.updatedAt || Date.now(),
        isDeleted: false,
        syncStatus: nextStatus
      }
    })
    if (toPut.length > 0) {
      await db.agentArtifacts.bulkPut(toPut)
    }
    const removedIds = existing
      .filter((r) => !nextIds.has(r.id) && (options.fromRemote ? r.syncStatus === 'synced' : true))
      .map((r) => r.id)
    if (removedIds.length > 0) {
      await db.agentArtifacts.bulkDelete(removedIds)
    }
  }).catch((err) => {
    console.warn('[AgentHub] Dexie persist failed:', err)
  })

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(AGENT_ARTIFACTS_CHANGED_EVENT))
  }
}

export async function flushPendingAgentArtifacts(): Promise<{ pushed: number; deleted: number }> {
  let pushed = 0
  let deleted = 0
  if (!isSupabaseConfigured()) return { pushed, deleted }
  const supabase = getSupabaseClient()
  if (!supabase) return { pushed, deleted }

  await ensureDexieModulesMigrated()

  const pendingDeletes = getPendingHardDeletes('agentArtifacts')
  if (pendingDeletes.length > 0) {
    const { error } = await supabase.from(TABLE_NAME).delete().in('id', pendingDeletes)
    if (!error) {
      clearPendingHardDeletes('agentArtifacts', pendingDeletes)
      deleted = pendingDeletes.length
    }
  }

  const pendingRows = await db.agentArtifacts.where('syncStatus').equals('pending').toArray()
  for (const row of pendingRows) {
    if (row.isDeleted) continue
    const normalized = normalizeAgentArtifact(row.payload)
    const { error } = await supabase.from(TABLE_NAME).upsert(
      {
        id: normalized.id,
        payload: normalized,
        updated_at: new Date(normalized.updatedAt).toISOString()
      },
      { onConflict: 'id' }
    )
    if (!error) {
      await db.agentArtifacts.update(row.id, { syncStatus: 'synced' })
      pushed += 1
    }
  }
  return { pushed, deleted }
}

export async function syncPullAgentArtifacts(): Promise<AgentArtifact[] | null> {
  await hydrateAgentArtifactsFromDexie()
  if (!isSupabaseConfigured()) return artifactsMemoryCache
  const supabase = getSupabaseClient()
  if (!supabase) return artifactsMemoryCache

  try {
    await flushPendingAgentArtifacts()

    const { data, error } = await supabase
      .from(TABLE_NAME)
      .select('id, payload, updated_at')
      .order('updated_at', { ascending: false })

    if (error) {
      console.warn('[AgentHub] syncPull fallback to Dexie:', error.message)
      return artifactsMemoryCache
    }

    const pendingDeletes = new Set(getPendingHardDeletes('agentArtifacts'))
    const remote = (data || [])
      .map((row: any) => (row?.payload ? normalizeAgentArtifact(row.payload) : null))
      .filter((item): item is AgentArtifact => item !== null && !pendingDeletes.has(item.id))

    const localPending = await db.agentArtifacts.where('syncStatus').equals('pending').toArray()
    const mergedMap = new Map<string, AgentArtifact>()
    for (const row of localPending) {
      if (!row.isDeleted && row.payload) {
        mergedMap.set(row.id, normalizeAgentArtifact(row.payload))
      }
    }
    for (const item of remote) {
      const prev = mergedMap.get(item.id)
      if (!prev || item.updatedAt >= prev.updatedAt) {
        mergedMap.set(item.id, item)
      }
    }

    const list = sortArtifacts(Array.from(mergedMap.values()))
    saveAgentArtifacts(list, { fromRemote: true })
    return list
  } catch (err) {
    console.warn('[AgentHub] syncPull error:', err)
    return artifactsMemoryCache
  }
}

export async function syncPushAgentArtifact(artifact: AgentArtifact): Promise<boolean> {
  const normalized = normalizeAgentArtifact(artifact)
  await db.agentArtifacts
    .put({
      id: normalized.id,
      kind: normalized.kind,
      slug: normalized.slug,
      payload: normalized,
      updatedAt: normalized.updatedAt || Date.now(),
      isDeleted: false,
      syncStatus: 'pending'
    })
    .catch(() => {})

  if (!isSupabaseConfigured()) return false
  const supabase = getSupabaseClient()
  if (!supabase) return false

  try {
    const { error } = await supabase.from(TABLE_NAME).upsert(
      {
        id: normalized.id,
        payload: normalized,
        updated_at: new Date(normalized.updatedAt).toISOString()
      },
      { onConflict: 'id' }
    )

    if (error) {
      console.warn('[AgentHub] syncPush error:', error.message)
      return false
    }
    await db.agentArtifacts.update(normalized.id, { syncStatus: 'synced' }).catch(() => {})
    return true
  } catch (err) {
    console.warn('[AgentHub] syncPush exception:', err)
    return false
  }
}

export async function syncDeleteAgentArtifact(id: string): Promise<boolean> {
  await db.agentArtifacts.delete(id).catch(() => {})
  recordPendingHardDeletes('agentArtifacts', [id])

  if (!isSupabaseConfigured()) return false
  const supabase = getSupabaseClient()
  if (!supabase) return false

  try {
    const { error } = await supabase.from(TABLE_NAME).delete().eq('id', id)
    if (error) {
      console.warn('[AgentHub] syncDelete error:', error.message)
      return false
    }
    clearPendingHardDeletes('agentArtifacts', [id])
    return true
  } catch (err) {
    console.warn('[AgentHub] syncDelete exception:', err)
    return false
  }
}

export function subscribeAgentArtifacts(onChange: () => void): () => void {
  const onLocal = () => onChange()
  window.addEventListener(AGENT_ARTIFACTS_CHANGED_EVENT, onLocal)
  void hydrateAgentArtifactsFromDexie()

  if (!isSupabaseConfigured()) {
    return () => window.removeEventListener(AGENT_ARTIFACTS_CHANGED_EVENT, onLocal)
  }
  const supabase = getSupabaseClient()
  if (!supabase) {
    return () => window.removeEventListener(AGENT_ARTIFACTS_CHANGED_EVENT, onLocal)
  }

  const channel = supabase
    .channel('seven-note-agent-artifacts-realtime')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: TABLE_NAME },
      () => {
        onChange()
      }
    )
    .subscribe()

  return () => {
    window.removeEventListener(AGENT_ARTIFACTS_CHANGED_EVENT, onLocal)
    supabase.removeChannel(channel)
  }
}

export function getStarterTemplate(kind: AgentArtifactKind): string {
  if (kind === 'skill') {
    return `---
name: nombre-de-la-skill
description: Cuándo y cómo debe usar esta skill cualquier agente.
---

# Objetivo
Describe qué resuelve esta skill y cuál es el resultado esperado.

## Cuándo usarla
- Caso de uso 1
- Caso de uso 2

## Pasos
1. Paso inicial de verificación
2. Ejecución principal
3. Validación final

## Reglas importantes
- Mantén el formato limpio y consistente.
`
  }

  if (kind === 'context') {
    return `# Contexto Público

## Resumen
Información clave que cualquier agente o miembro del equipo debe conocer antes de trabajar en este tema.

## Reglas y restricciones
- Regla 1
- Regla 2

## Recursos y referencias
- Enlace o documento relevante
`
  }

  return `# Prompt del Sistema

Actúa como un experto en [área].

## Instrucciones
- Sé directo y estructurado.
- Prioriza ejemplos concretos.
`
}
