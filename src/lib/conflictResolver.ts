import { db, type DocumentConflictItem, type WorkspaceItem } from '../db'

export const DOCUMENT_CONFLICT_CHANGED_EVENT = 'seven_note_document_conflict_changed'

export interface ConflictDetectionInput {
  local: Pick<WorkspaceItem, 'id' | 'title' | 'docContent' | 'updatedAt' | 'lastSyncedUpdatedAt' | 'syncStatus'>
  remote: {
    title: string
    docContent: string
    updatedAt: number
    authorName: string
    isBot: boolean
    raw?: Record<string, any>
  }
}

export interface ConflictDiffLine {
  kind: 'same' | 'local' | 'remote'
  text: string
}

/**
 * Strips whitespace noise and HTML tags to compare semantic text equivalence.
 */
export function normalizeComparableHtml(html?: string | null): string {
  return String(html || '')
    .replace(/\r\n/g, '\n')
    .replace(/>\s+</g, '><')
    .trim()
}

export function htmlToReadableLines(html?: string | null): string[] {
  const plain = String(html || '')
    .replace(/<\/(p|div|li|h[1-6]|blockquote|tr|pre)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
  return plain
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
}

/**
 * Determines whether a local pending edit and a remote/bot edit truly conflict
 * (i.e. both sides modified the same document since the last synced version
 * and the resulting title or content diverged).
 */
export function detectWorkspaceConflict(input: ConflictDetectionInput): boolean {
  const { local, remote } = input
  if (local.syncStatus !== 'pending') return false

  const baseTs = local.lastSyncedUpdatedAt || 0
  const remoteChangedSinceBase = baseTs > 0 ? remote.updatedAt > baseTs : remote.updatedAt > local.updatedAt

  if (!remoteChangedSinceBase) return false

  const titleDiffers = (local.title || '').trim() !== (remote.title || '').trim()
  const contentDiffers =
    normalizeComparableHtml(local.docContent) !== normalizeComparableHtml(remote.docContent)

  return titleDiffers || contentDiffers
}

/**
 * Computes a clean human-readable line diff between local and remote document text.
 */
export function computeReadableConflictDiff(
  localHtml: string,
  remoteHtml: string
): ConflictDiffLine[] {
  const localLines = htmlToReadableLines(localHtml)
  const remoteLines = htmlToReadableLines(remoteHtml)
  const localSet = new Set(localLines)
  const remoteSet = new Set(remoteLines)

  const out: ConflictDiffLine[] = []
  const maxLen = Math.max(localLines.length, remoteLines.length)

  for (let i = 0; i < maxLen; i++) {
    const l = localLines[i]
    const r = remoteLines[i]
    if (l === r && l !== undefined) {
      out.push({ kind: 'same', text: l })
      continue
    }
    if (l !== undefined && !remoteSet.has(l)) {
      out.push({ kind: 'local', text: l })
    }
    if (r !== undefined && !localSet.has(r)) {
      out.push({ kind: 'remote', text: r })
    } else if (l !== undefined && r !== undefined && l !== r && remoteSet.has(l) && localSet.has(r)) {
      out.push({ kind: 'same', text: l })
    }
  }
  return out
}

/**
 * Merges local and remote HTML safely without dropping content from either side,
 * wrapping divergent blocks with a clear section separator.
 */
export function mergeConflictingHtml(
  localHtml: string,
  remoteHtml: string,
  remoteAuthor: string
): string {
  const cleanLocal = (localHtml || '').trim()
  const cleanRemote = (remoteHtml || '').trim()
  if (!cleanLocal) return cleanRemote
  if (!cleanRemote) return cleanLocal
  if (normalizeComparableHtml(cleanLocal) === normalizeComparableHtml(cleanRemote)) {
    return cleanLocal
  }
  const safeAuthor = remoteAuthor.replace(/[<>&"]/g, '')
  return `${cleanLocal}<hr /><blockquote><p><strong>Fusión automática · Cambios de ${safeAuthor || 'versión remota'}:</strong></p></blockquote>${cleanRemote}`
}

export async function recordDocumentConflict(
  conflict: Omit<DocumentConflictItem, 'id' | 'detectedAt' | 'resolved'>
): Promise<DocumentConflictItem> {
  const existing = await db.documentConflicts
    .where('workspaceId')
    .equals(conflict.workspaceId)
    .filter((c) => !c.resolved)
    .first()

  const item: DocumentConflictItem = {
    id: existing?.id || `conflict-${conflict.workspaceId}`,
    ...conflict,
    detectedAt: Date.now(),
    resolved: false
  }
  await db.documentConflicts.put(item)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(DOCUMENT_CONFLICT_CHANGED_EVENT, { detail: { workspaceId: conflict.workspaceId } })
    )
  }
  return item
}

export async function resolveDocumentConflict(
  conflictId: string,
  resolution: 'keep_local' | 'accept_remote' | 'merge'
): Promise<WorkspaceItem | null> {
  const conflict = await db.documentConflicts.get(conflictId)
  if (!conflict) return null
  const local = await db.workspaces.get(conflict.workspaceId)
  if (!local) {
    await db.documentConflicts.update(conflictId, { resolved: true })
    return null
  }

  const now = Math.max(Date.now(), conflict.remoteUpdatedAt + 1, local.updatedAt + 1)
  let updated: WorkspaceItem

  if (resolution === 'keep_local') {
    updated = {
      ...local,
      updatedAt: now,
      lastSyncedUpdatedAt: conflict.remoteUpdatedAt,
      syncStatus: 'pending'
    }
  } else if (resolution === 'accept_remote') {
    updated = {
      ...local,
      title: conflict.remoteTitle,
      docContent: conflict.remoteContent,
      updatedAt: conflict.remoteUpdatedAt,
      lastSyncedUpdatedAt: conflict.remoteUpdatedAt,
      lastEditedBy: conflict.remoteAuthor,
      syncStatus: 'synced'
    }
  } else {
    const mergedHtml = mergeConflictingHtml(
      conflict.localContent,
      conflict.remoteContent,
      conflict.remoteAuthor
    )
    updated = {
      ...local,
      title: conflict.localTitle || conflict.remoteTitle,
      docContent: mergedHtml,
      updatedAt: now,
      lastSyncedUpdatedAt: conflict.remoteUpdatedAt,
      syncStatus: 'pending'
    }
  }

  await db.workspaces.put(updated)
  await db.documentConflicts.update(conflictId, { resolved: true })
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(DOCUMENT_CONFLICT_CHANGED_EVENT, { detail: { workspaceId: conflict.workspaceId } })
    )
  }
  return updated
}
