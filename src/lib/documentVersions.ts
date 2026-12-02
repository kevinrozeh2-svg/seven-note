import {
  db,
  getSafeTimestamp,
  type DocumentVersionAuthorType,
  type DocumentVersionChangeSource,
  type DocumentVersionItem,
  type WorkspaceItem
} from '../db'
import { getSupabaseClient, isSupabaseConfigured } from './supabase'
import { syncEngine } from './syncEngine'
import { getCurrentMember, type TeamMember } from './teamAuth'

export const DOCUMENT_VERSIONS_CHANGED_EVENT = 'seven_note_document_versions_changed'

const AUTO_SNAPSHOT_MIN_INTERVAL_MS = 3 * 60 * 1000 // 3 minutes between automatic human snapshots
const lastAutoSnapshotMap = new Map<string, { at: number; hash: string }>()

export interface DocumentVersionsResult {
  versions: DocumentVersionItem[]
  tableMissing: boolean
}

export interface DiffLine {
  type: 'unchanged' | 'added' | 'removed'
  text: string
}

export interface DocumentDiffResult {
  lines: DiffLine[]
  addedCount: number
  removedCount: number
  hasChanges: boolean
}

/**
 * Deterministic fast hash for browser deduplication of snapshots.
 */
export function computeDocumentContentHash(input: {
  title?: string | null
  docContent?: string | null
  folder?: string | null
  icon?: string | null
  tags?: string[]
}): string {
  const canonical = JSON.stringify({
    title: (input.title || '').trim(),
    docContent: (input.docContent || '').trim(),
    folder: input.folder || null,
    icon: input.icon || null,
    tags: Array.isArray(input.tags) ? [...input.tags].sort() : []
  })
  let h1 = 0xdeadbeef ^ canonical.length
  let h2 = 0x41c6ce57 ^ canonical.length
  for (let i = 0; i < canonical.length; i++) {
    const ch = canonical.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0')
}

function isMissingVersionsTableError(error: any): boolean {
  if (!error) return false
  const code = String(error.code || '')
  const msg = String(error.message || '').toLowerCase()
  return (
    code === '42P01' ||
    code === '42883' ||
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    msg.includes('seven_document_versions') ||
    msg.includes('create_document_version')
  )
}

function emitVersionsChanged(workspaceId: string): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(DOCUMENT_VERSIONS_CHANGED_EVENT, { detail: { workspaceId } })
    )
  }
}

function mapRemoteRow(row: any): DocumentVersionItem {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    versionNumber: Number(row.version_number) || 1,
    title: row.title || 'Sin título',
    icon: row.icon || '📄',
    folder: row.folder ?? null,
    docContent: row.doc_content || '',
    metadata: row.metadata && typeof row.metadata === 'object' ? row.metadata : {},
    authorType: (row.author_type || 'user') as DocumentVersionAuthorType,
    authorName: row.author_name || 'Usuario',
    authorId: row.author_id || null,
    changeSource: (row.change_source || 'manual') as DocumentVersionChangeSource,
    changeSummary: row.change_summary || null,
    contentHash: row.content_hash || null,
    createdAt: Number(row.created_at) || Date.now(),
    syncStatus: 'synced'
  }
}

function getActorDisplayName(member?: TeamMember | null): string {
  const m = member || getCurrentMember()
  return (m?.fullName || m?.name || m?.email?.split('@')[0] || 'Usuario').trim()
}

async function getNextLocalVersionNumber(workspaceId: string): Promise<number> {
  const existing = await db.documentVersions
    .where('workspaceId')
    .equals(workspaceId)
    .toArray()
  let maxNum = 0
  for (const item of existing) {
    if (item.versionNumber > maxNum) maxNum = item.versionNumber
  }
  return maxNum + 1
}

/**
 * Crea un snapshot inmutable de un documento (local en Dexie + sincronizado a Supabase).
 */
export async function createDocumentVersionSnapshot(
  workspace: WorkspaceItem,
  options?: {
    authorType?: DocumentVersionAuthorType
    authorName?: string
    changeSource?: DocumentVersionChangeSource
    changeSummary?: string | null
    skipIfIdenticalToLatest?: boolean
    currentMember?: TeamMember | null
  }
): Promise<DocumentVersionItem | null> {
  if (!workspace?.id) return null

  const authorType: DocumentVersionAuthorType = options?.authorType || 'user'
  const authorName = options?.authorName?.trim() || getActorDisplayName(options?.currentMember)
  const changeSource: DocumentVersionChangeSource = options?.changeSource || 'manual'
  const tags = Array.isArray(workspace.tags) ? workspace.tags : []
  const contentHash = computeDocumentContentHash({
    title: workspace.title,
    docContent: workspace.docContent,
    folder: workspace.folder,
    icon: workspace.icon,
    tags
  })

  if (options?.skipIfIdenticalToLatest) {
    const localList = await db.documentVersions
      .where('workspaceId')
      .equals(workspace.id)
      .toArray()
    localList.sort((a, b) => b.versionNumber - a.versionNumber || b.createdAt - a.createdAt)
    if (localList[0]?.contentHash && localList[0].contentHash === contentHash) {
      return localList[0]
    }
  }

  const now = Date.now()
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `ver-${now}-${Math.random().toString(36).slice(2, 10)}`

  const metadata: Record<string, any> = {
    tags,
    createdBy: workspace.createdBy || null,
    lastEditedBy: authorName
  }

  let savedItem: DocumentVersionItem | null = null

  // 1. Intentar guardar en Supabase via RPC atómico para obtener el version_number global
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient()
    if (supabase) {
      try {
        const { data, error } = await supabase.rpc('create_document_version', {
          p_id: id,
          p_workspace_id: workspace.id,
          p_title: workspace.title || 'Sin título',
          p_icon: workspace.icon || '📄',
          p_folder: workspace.folder ?? null,
          p_doc_content: workspace.docContent || '<p></p>',
          p_metadata: metadata,
          p_author_type: authorType,
          p_author_name: authorName,
          p_change_source: changeSource,
          p_change_summary: options?.changeSummary || null,
          p_content_hash: contentHash,
          p_created_at: now
        })

        if (!error && data) {
          savedItem = mapRemoteRow(data)
        } else if (error && !isMissingVersionsTableError(error)) {
          console.warn('Error creating remote document version:', error.message)
        }
      } catch (err) {
        console.warn('Error syncing document version to Supabase:', err)
      }
    }
  }

  // 2. Guardar/cachear siempre en Dexie para acceso inmediato y offline
  if (!savedItem) {
    const nextNum = await getNextLocalVersionNumber(workspace.id)
    savedItem = {
      id,
      workspaceId: workspace.id,
      versionNumber: nextNum,
      title: workspace.title || 'Sin título',
      icon: workspace.icon || '📄',
      folder: workspace.folder ?? null,
      docContent: workspace.docContent || '<p></p>',
      metadata,
      authorType,
      authorName,
      changeSource,
      changeSummary: options?.changeSummary || null,
      contentHash,
      createdAt: now,
      syncStatus: 'pending'
    }
  }

  try {
    await db.documentVersions.put(savedItem)
  } catch (err) {
    console.warn('Error saving local document version:', err)
  }

  lastAutoSnapshotMap.set(workspace.id, { at: now, hash: contentHash })
  emitVersionsChanged(workspace.id)
  return savedItem
}

/**
 * Guarda un snapshot automático periódico tras ediciones humanas (con throttling para no saturar).
 */
export async function maybeRecordAutoVersion(workspaceId: string): Promise<void> {
  if (!workspaceId) return
  try {
    const ws = await db.workspaces.get(workspaceId)
    if (!ws || ws.isDeleted) return

    // Evitar crear snapshots de borradores completamente vacíos
    const plain = htmlToReadableLines(ws.docContent || '').join(' ').trim()
    if (!plain && (!ws.title || ws.title === 'Sin título' || ws.title === 'Untitled')) {
      return
    }

    const hash = computeDocumentContentHash({
      title: ws.title,
      docContent: ws.docContent,
      folder: ws.folder,
      icon: ws.icon,
      tags: ws.tags
    })

    const last = lastAutoSnapshotMap.get(workspaceId)
    const now = Date.now()
    if (last && (last.hash === hash || now - last.at < AUTO_SNAPSHOT_MIN_INTERVAL_MS)) {
      return
    }

    lastAutoSnapshotMap.set(workspaceId, { at: now, hash })
    await createDocumentVersionSnapshot(ws, {
      authorType: 'user',
      changeSource: 'autosave',
      changeSummary: 'Guardado automático',
      skipIfIdenticalToLatest: true
    })
  } catch {
    // non-fatal
  }
}

/**
 * Obtiene el historial completo de versiones combinando Supabase (remoto, incluyendo agentes MCP)
 * y Dexie (local/offline).
 */
export async function fetchDocumentVersions(
  workspaceId: string,
  limit = 100
): Promise<DocumentVersionsResult> {
  if (!workspaceId) return { versions: [], tableMissing: false }

  let tableMissing = false
  const merged = new Map<string, DocumentVersionItem>()

  // 1. Leer versiones remotas (incluye las generadas por agentes vía MCP)
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient()
    if (supabase) {
      try {
        const { data, error } = await supabase
          .from('seven_document_versions')
          .select('*')
          .eq('workspace_id', workspaceId)
          .order('version_number', { ascending: false })
          .limit(limit)

        if (error) {
          if (isMissingVersionsTableError(error)) {
            tableMissing = true
          } else {
            console.warn('Error fetching remote document versions:', error.message)
          }
        } else if (Array.isArray(data)) {
          const remoteItems = data.map(mapRemoteRow)
          for (const item of remoteItems) {
            merged.set(item.id, item)
          }
          // Cachear en Dexie para modo offline
          if (remoteItems.length > 0) {
            await db.documentVersions.bulkPut(remoteItems).catch(() => {})
          }
        }
      } catch (err) {
        console.warn('Error querying seven_document_versions:', err)
      }
    }
  }

  // 2. Combinar con versiones locales en Dexie
  try {
    const localItems = await db.documentVersions
      .where('workspaceId')
      .equals(workspaceId)
      .toArray()
    for (const item of localItems) {
      if (!merged.has(item.id)) {
        merged.set(item.id, item)
      }
    }
  } catch (err) {
    console.warn('Error reading local document versions:', err)
  }

  const versions = Array.from(merged.values()).sort(
    (a, b) => b.versionNumber - a.versionNumber || b.createdAt - a.createdAt
  )

  return { versions, tableMissing }
}

/**
 * Restaura un documento a una versión histórica.
 * Primero guarda automáticamente un respaldo de seguridad del estado actual para poder deshacer el rollback.
 */
export async function restoreDocumentToVersion(
  workspace: WorkspaceItem,
  targetVersion: DocumentVersionItem,
  currentMember?: TeamMember | null
): Promise<DocumentVersionItem | null> {
  if (!workspace?.id || !targetVersion) return null

  const actorName = getActorDisplayName(currentMember)

  // 1. Respaldo de seguridad del estado actual antes de sobrescribir
  await createDocumentVersionSnapshot(workspace, {
    authorType: 'user',
    authorName: actorName,
    changeSource: 'autosave',
    changeSummary: `Respaldo automático antes de restaurar a v${targetVersion.versionNumber}`,
    skipIfIdenticalToLatest: true,
    currentMember
  })

  // 2. Actualizar el documento en Dexie y programar sincronización inmediata
  const now = getSafeTimestamp(workspace.updatedAt)
  const restoredTags = Array.isArray(targetVersion.metadata?.tags)
    ? targetVersion.metadata.tags
    : workspace.tags

  const updates: Partial<WorkspaceItem> = {
    title: targetVersion.title || workspace.title,
    icon: targetVersion.icon ?? workspace.icon,
    folder: targetVersion.folder !== undefined ? targetVersion.folder : workspace.folder,
    docContent: targetVersion.docContent || '<p></p>',
    tags: restoredTags,
    lastEditedBy: actorName,
    updatedAt: now,
    syncStatus: 'pending'
  }

  await db.workspaces.update(workspace.id, updates)
  syncEngine.scheduleSync(300)

  // 3. Registrar la nueva versión indicando que fue restaurada
  const updatedWs: WorkspaceItem = { ...workspace, ...updates }
  const restoredSnapshot = await createDocumentVersionSnapshot(updatedWs, {
    authorType: 'user',
    authorName: actorName,
    changeSource: 'restore',
    changeSummary: `Restaurado a la versión v${targetVersion.versionNumber}`,
    currentMember
  })

  return restoredSnapshot
}

/**
 * Suscripción en tiempo real a nuevas versiones del documento (incluye cambios en vivo de agentes MCP).
 */
export function subscribeToDocumentVersions(
  workspaceId: string,
  onChange: () => void
): () => void {
  if (!workspaceId) return () => {}

  const handleLocalEvent = (e: Event) => {
    const detail = (e as CustomEvent<{ workspaceId?: string }>).detail
    if (!detail?.workspaceId || detail.workspaceId === workspaceId) {
      onChange()
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener(DOCUMENT_VERSIONS_CHANGED_EVENT, handleLocalEvent)
  }

  let channel: any = null
  const supabase = isSupabaseConfigured() ? getSupabaseClient() : null

  if (supabase) {
    try {
      channel = supabase
        .channel(`doc-versions:${workspaceId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'seven_document_versions',
            filter: `workspace_id=eq.${workspaceId}`
          },
          () => {
            onChange()
          }
        )
        .subscribe()
    } catch {
      // ignore if table not yet migrated
    }
  }

  return () => {
    if (typeof window !== 'undefined') {
      window.removeEventListener(DOCUMENT_VERSIONS_CHANGED_EVENT, handleLocalEvent)
    }
    if (channel && supabase) {
      try {
        supabase.removeChannel(channel)
      } catch {
        // ignore
      }
    }
  }
}

/**
 * Extrae líneas legibles desde HTML de TipTap para comparación visual (diff).
 */
export function htmlToReadableLines(html: string): string[] {
  if (!html) return []
  const normalized = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|li|blockquote|pre|tr)>/gi, '\n')
    .replace(/<hr[^>]*\/?>/gi, '\n---\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")

  return normalized
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length > 0)
}

/**
 * Calcula un diff línea por línea (LCS) entre dos contenidos HTML para mostrar
 * claramente qué añadió o eliminó un agente o usuario.
 */
export function computeDocumentLineDiff(oldHtml: string, newHtml: string): DocumentDiffResult {
  const oldLines = htmlToReadableLines(oldHtml)
  const newLines = htmlToReadableLines(newHtml)

  const m = oldLines.length
  const n = newLines.length

  // Guard for very large documents so UI stays instant
  if (m * n > 250_000) {
    const newSet = new Set(newLines)
    const oldSet = new Set(oldLines)
    const lines: DiffLine[] = []
    let addedCount = 0
    let removedCount = 0
    for (const l of oldLines) {
      if (!newSet.has(l)) {
        lines.push({ type: 'removed', text: l })
        removedCount++
      }
    }
    for (const l of newLines) {
      if (!oldSet.has(l)) {
        lines.push({ type: 'added', text: l })
        addedCount++
      } else {
        lines.push({ type: 'unchanged', text: l })
      }
    }
    return { lines, addedCount, removedCount, hasChanges: addedCount > 0 || removedCount > 0 }
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0))
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (oldLines[i] === newLines[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1])
      }
    }
  }

  const lines: DiffLine[] = []
  let i = 0
  let j = 0
  let addedCount = 0
  let removedCount = 0

  while (i < m && j < n) {
    if (oldLines[i] === newLines[j]) {
      lines.push({ type: 'unchanged', text: oldLines[i] })
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ type: 'removed', text: oldLines[i] })
      removedCount++
      i++
    } else {
      lines.push({ type: 'added', text: newLines[j] })
      addedCount++
      j++
    }
  }
  while (i < m) {
    lines.push({ type: 'removed', text: oldLines[i++] })
    removedCount++
  }
  while (j < n) {
    lines.push({ type: 'added', text: newLines[j++] })
    addedCount++
  }

  return {
    lines,
    addedCount,
    removedCount,
    hasChanges: addedCount > 0 || removedCount > 0
  }
}

export function formatVersionRelativeTime(timestampMs: number): string {
  if (!timestampMs || timestampMs <= 0) return ''
  const diffMs = Date.now() - timestampMs
  if (diffMs < 60_000) return 'Ahora mismo'
  const mins = Math.floor(diffMs / 60_000)
  if (mins < 60) return `Hace ${mins} min`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `Hace ${hours} h`
  const days = Math.floor(hours / 24)
  if (days === 1) return 'Ayer'
  if (days < 7) return `Hace ${days} días`

  try {
    return new Intl.DateTimeFormat('es-ES', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(timestampMs))
  } catch {
    return new Date(timestampMs).toLocaleDateString()
  }
}

export function formatVersionExactTime(timestampMs: number): string {
  if (!timestampMs || timestampMs <= 0) return ''
  try {
    return new Intl.DateTimeFormat('es-ES', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(timestampMs))
  } catch {
    return new Date(timestampMs).toLocaleString()
  }
}

export function getChangeSourceLabel(source: DocumentVersionChangeSource): string {
  switch (source) {
    case 'mcp_create':
      return 'Creado por agente'
    case 'mcp_update':
      return 'Edición de agente'
    case 'mcp_pre_update':
      return 'Respaldo previo'
    case 'mcp_restore':
      return 'Rollback de agente'
    case 'restore':
      return 'Restauración'
    case 'autosave':
      return 'Guardado automático'
    case 'manual':
    default:
      return 'Punto de control'
  }
}
