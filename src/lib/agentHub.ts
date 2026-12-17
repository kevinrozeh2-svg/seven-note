import { getSupabaseClient, isSupabaseConfigured } from './supabase'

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

export function loadAgentArtifacts(): AgentArtifact[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.map(normalizeAgentArtifact).sort((a, b) => {
      if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1
      return b.updatedAt - a.updatedAt
    })
  } catch {
    return []
  }
}

export function saveAgentArtifacts(items: AgentArtifact[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  } catch {
    // Ignore storage quota errors
  }
}

export async function syncPullAgentArtifacts(): Promise<AgentArtifact[] | null> {
  if (!isSupabaseConfigured()) return null
  const supabase = getSupabaseClient()
  if (!supabase) return null

  try {
    const { data, error } = await supabase
      .from(TABLE_NAME)
      .select('id, payload, updated_at')
      .order('updated_at', { ascending: false })

    if (error) {
      // Table might not exist yet in Supabase; fall back silently to localStorage
      console.warn('[AgentHub] syncPull fallback to local:', error.message)
      return null
    }

    const list = (data || [])
      .map((row: any) => (row?.payload ? normalizeAgentArtifact(row.payload) : null))
      .filter((item): item is AgentArtifact => Boolean(item))
      .sort((a, b) => {
        if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1
        return b.updatedAt - a.updatedAt
      })

    saveAgentArtifacts(list)
    return list
  } catch (err) {
    console.warn('[AgentHub] syncPull error:', err)
    return null
  }
}

export async function syncPushAgentArtifact(artifact: AgentArtifact): Promise<boolean> {
  if (!isSupabaseConfigured()) return false
  const supabase = getSupabaseClient()
  if (!supabase) return false

  try {
    const normalized = normalizeAgentArtifact(artifact)
    const { error } = await supabase.from(TABLE_NAME).upsert(
      {
        id: normalized.id,
        payload: normalized,
        updated_at: new Date(normalized.updatedAt).toISOString(),
      },
      { onConflict: 'id' }
    )

    if (error) {
      console.warn('[AgentHub] syncPush error:', error.message)
      return false
    }
    return true
  } catch (err) {
    console.warn('[AgentHub] syncPush exception:', err)
    return false
  }
}

export async function syncDeleteAgentArtifact(id: string): Promise<boolean> {
  if (!isSupabaseConfigured()) return false
  const supabase = getSupabaseClient()
  if (!supabase) return false

  try {
    const { error } = await supabase.from(TABLE_NAME).delete().eq('id', id)
    if (error) {
      console.warn('[AgentHub] syncDelete error:', error.message)
      return false
    }
    return true
  } catch (err) {
    console.warn('[AgentHub] syncDelete exception:', err)
    return false
  }
}

export function subscribeAgentArtifacts(onChange: () => void): () => void {
  if (!isSupabaseConfigured()) return () => {}
  const supabase = getSupabaseClient()
  if (!supabase) return () => {}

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
