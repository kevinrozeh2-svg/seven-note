import {
  db,
  getPendingHardDeletes,
  recordPendingHardDeletes,
  clearPendingHardDeletes,
  type QuickInboxRecord
} from '../db'
import { getAuthUser, getSupabaseClient, isSupabaseConfigured } from './supabase'
import { ensureDexieModulesMigrated } from './dexieModulesMigration'

export type QuickInboxKind = 'idea' | 'link' | 'todo'

export type QuickInboxColor =
  | 'yellow'
  | 'paper'
  | 'peach'
  | 'mint'
  | 'sky'
  | 'lavender'
  | 'rose'
  | 'graphite'

export interface QuickInboxItem {
  id: string
  content: string
  kind: QuickInboxKind
  color: QuickInboxColor
  pinned: boolean
  completed: boolean
  createdAt: number
  updatedAt: number
}

export const QUICK_INBOX_CHANGED_EVENT = 'seven_note_quick_inbox_changed'

export interface InboxColorStyle {
  id: QuickInboxColor
  label: string
  swatch: string
  cardClass: string
}

/**
 * Tactile palette matching DESIGN.md for both light and dark modes.
 */
export const INBOX_COLORS: readonly InboxColorStyle[] = [
  {
    id: 'yellow',
    label: 'Amarillo',
    swatch: '#F5EEAF',
    cardClass:
      'bg-[#FFF9DB]/95 border-[#F5EEAF] text-[#49420D] dark:bg-[#3A341B]/90 dark:border-[#574E22] dark:text-[#FEF08A]'
  },
  {
    id: 'paper',
    label: 'Papel',
    swatch: '#E8E7E4',
    cardClass:
      'bg-white/95 border-[#E8E7E4] text-[#2E3338] dark:bg-[#252525]/92 dark:border-[#3A3A3A] dark:text-[#DCDDDE]'
  },
  {
    id: 'peach',
    label: 'Durazno',
    swatch: '#FCD2AF',
    cardClass:
      'bg-[#FFE8D4]/95 border-[#FCD2AF] text-[#5C310B] dark:bg-[#3D271A]/90 dark:border-[#5E3820] dark:text-[#FED7AA]'
  },
  {
    id: 'mint',
    label: 'Menta',
    swatch: '#B6E8C4',
    cardClass:
      'bg-[#DCF5E3]/95 border-[#B6E8C4] text-[#184A25] dark:bg-[#1A3424]/90 dark:border-[#285338] dark:text-[#BBF7D0]'
  },
  {
    id: 'sky',
    label: 'Cielo',
    swatch: '#BDE0FB',
    cardClass:
      'bg-[#E0F0FD]/95 border-[#BDE0FB] text-[#11446E] dark:bg-[#183048]/90 dark:border-[#23496E] dark:text-[#BAE6FD]'
  },
  {
    id: 'lavender',
    label: 'Lavanda',
    swatch: '#D7C9F7',
    cardClass:
      'bg-[#EDE7FB]/95 border-[#D7C9F7] text-[#3D2870] dark:bg-[#2D2345]/90 dark:border-[#46346E] dark:text-[#E9D5FF]'
  },
  {
    id: 'rose',
    label: 'Rosa',
    swatch: '#F8B8CC',
    cardClass:
      'bg-[#FCE4EC]/95 border-[#F8B8CC] text-[#6E1D38] dark:bg-[#3D1D2B]/90 dark:border-[#612B43] dark:text-[#FBCFE8]'
  },
  {
    id: 'graphite',
    label: 'Grafito',
    swatch: '#9CA3AF',
    cardClass:
      'bg-[#F1F1EF]/95 border-[#E3E2DE] text-[#2E3338] dark:bg-[#2E2E2E]/92 dark:border-[#404040] dark:text-[#D4D4D4]'
  }
] as const

const VALID_COLORS = new Set<QuickInboxColor>(INBOX_COLORS.map((c) => c.id))
const quickInboxMemoryCache = new Map<string, QuickInboxItem[]>()

function normalizeUserKey(userKey: string): string {
  return (userKey || 'default').trim().toLowerCase()
}

function normalizeInboxItem(raw: any): QuickInboxItem {
  const now = Date.now()
  const kind: QuickInboxKind =
    raw?.kind === 'link' || raw?.kind === 'todo' ? raw.kind : 'idea'
  const color: QuickInboxColor = VALID_COLORS.has(raw?.color) ? raw.color : 'yellow'
  return {
    id: typeof raw?.id === 'string' && raw.id.trim() ? raw.id : `qi-${now}-${Math.random().toString(36).slice(2, 7)}`,
    content: typeof raw?.content === 'string' ? raw.content : '',
    kind,
    color,
    pinned: Boolean(raw?.pinned),
    completed: Boolean(raw?.completed),
    createdAt: typeof raw?.createdAt === 'number' ? raw.createdAt : now,
    updatedAt: typeof raw?.updatedAt === 'number' ? raw.updatedAt : now
  }
}

function sortInboxItems(items: QuickInboxItem[]): QuickInboxItem[] {
  return [...items].sort((a, b) => {
    if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1
    return (b.updatedAt || 0) - (a.updatedAt || 0)
  })
}

export function getInboxColorStyle(color: QuickInboxColor): InboxColorStyle {
  return INBOX_COLORS.find((c) => c.id === color) ?? INBOX_COLORS[0]
}

export function getQuickInboxStorageKey(userKey: string): string {
  return `seven_note_quick_inbox_v1:${normalizeUserKey(userKey)}`
}

export function loadQuickInboxItems(userKey: string): QuickInboxItem[] {
  const safeKey = normalizeUserKey(userKey)
  const cached = quickInboxMemoryCache.get(safeKey)
  if (cached) return cached

  let initial: QuickInboxItem[] = []
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(getQuickInboxStorageKey(safeKey))
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) {
          initial = sortInboxItems(parsed.map(normalizeInboxItem))
        }
      }
    } catch {
      initial = []
    }
  }
  quickInboxMemoryCache.set(safeKey, initial)
  if (typeof window !== 'undefined') {
    void hydrateQuickInboxFromDexie(safeKey)
  }
  return initial
}

export async function hydrateQuickInboxFromDexie(userKey: string): Promise<QuickInboxItem[]> {
  const safeKey = normalizeUserKey(userKey)
  await ensureDexieModulesMigrated()
  try {
    const rows = await db.quickInboxItems
      .where('userKey')
      .equals(safeKey)
      .filter((r) => !r.isDeleted)
      .toArray()
    const items = sortInboxItems(rows.map(normalizeInboxItem))
    quickInboxMemoryCache.set(safeKey, items)
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(QUICK_INBOX_CHANGED_EVENT, { detail: { userKey: safeKey, items } }))
    }
    return items
  } catch {
    return quickInboxMemoryCache.get(safeKey) || []
  }
}

export function saveQuickInboxItems(
  userKey: string,
  items: QuickInboxItem[],
  options: { fromRemote?: boolean; deletedIds?: string[] } = {}
): void {
  const safeKey = normalizeUserKey(userKey)
  const normalized = sortInboxItems(items.map(normalizeInboxItem))
  quickInboxMemoryCache.set(safeKey, normalized)

  if (options.deletedIds && options.deletedIds.length > 0 && !options.fromRemote) {
    recordPendingHardDeletes('quickInboxItems', options.deletedIds)
  }

  const syncStatus = options.fromRemote ? ('synced' as const) : ('pending' as const)
  void db.transaction('rw', db.quickInboxItems, async () => {
    const existing = await db.quickInboxItems.where('userKey').equals(safeKey).toArray()
    const existingMap = new Map(existing.map((r) => [r.id, r]))
    const nextIds = new Set(normalized.map((i) => i.id))

    const toPut: QuickInboxRecord[] = normalized.map((item) => {
      const prev = existingMap.get(item.id)
      const nextStatus =
        options.fromRemote && prev?.syncStatus === 'pending' && prev.updatedAt > item.updatedAt
          ? 'pending'
          : syncStatus
      return {
        ...item,
        userKey: safeKey,
        isDeleted: false,
        syncStatus: nextStatus
      }
    })
    if (toPut.length > 0) {
      await db.quickInboxItems.bulkPut(toPut)
    }

    const removed = existing
      .filter((r) => !nextIds.has(r.id) && (options.fromRemote ? r.syncStatus === 'synced' : true))
      .map((r) => r.id)
    if (removed.length > 0) {
      if (!options.fromRemote) {
        recordPendingHardDeletes('quickInboxItems', removed)
      }
      await db.quickInboxItems.bulkDelete(removed)
    }
  }).catch((err) => {
    console.warn('[QuickInbox] Dexie persist failed:', err)
  })

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(QUICK_INBOX_CHANGED_EVENT, { detail: { userKey: safeKey, items: normalized } }))
  }

  if (!options.fromRemote) {
    void flushPendingQuickInbox(safeKey)
  }
}

export async function flushPendingQuickInbox(userKey?: string): Promise<{ pushed: number; deleted: number }> {
  let pushed = 0
  let deleted = 0
  if (!isSupabaseConfigured()) return { pushed, deleted }
  const supabase = getSupabaseClient()
  if (!supabase) return { pushed, deleted }
  const authUser = await getAuthUser()
  if (!authUser) return { pushed, deleted }

  await ensureDexieModulesMigrated()

  const pendingDeletes = getPendingHardDeletes('quickInboxItems')
  if (pendingDeletes.length > 0) {
    const { error } = await supabase
      .from('seven_quick_inbox')
      .delete()
      .in('id', pendingDeletes)
      .eq('user_id', authUser.id)
    if (!error) {
      clearPendingHardDeletes('quickInboxItems', pendingDeletes)
      deleted = pendingDeletes.length
    }
  }

  const allPending = await db.quickInboxItems.where('syncStatus').equals('pending').toArray()
  const scoped = userKey
    ? allPending.filter((r) => r.userKey === normalizeUserKey(userKey))
    : allPending

  for (const row of scoped) {
    if (row.isDeleted) continue
    const { error } = await supabase.from('seven_quick_inbox').upsert(
      {
        id: row.id,
        user_id: authUser.id,
        user_key: row.userKey,
        content: row.content,
        kind: row.kind,
        color: row.color,
        pinned: Boolean(row.pinned),
        completed: Boolean(row.completed),
        created_at: row.createdAt,
        updated_at: row.updatedAt,
        is_deleted: false
      },
      { onConflict: 'id' }
    )
    if (!error) {
      await db.quickInboxItems.update(row.id, { syncStatus: 'synced', userId: authUser.id })
      pushed += 1
    }
  }

  return { pushed, deleted }
}

export async function syncPullQuickInbox(userKey: string): Promise<QuickInboxItem[] | null> {
  const safeKey = normalizeUserKey(userKey)
  await hydrateQuickInboxFromDexie(safeKey)
  if (!isSupabaseConfigured()) return quickInboxMemoryCache.get(safeKey) || []
  const supabase = getSupabaseClient()
  if (!supabase) return quickInboxMemoryCache.get(safeKey) || []
  const authUser = await getAuthUser()
  if (!authUser) return quickInboxMemoryCache.get(safeKey) || []

  try {
    await flushPendingQuickInbox(safeKey)

    const { data, error } = await supabase
      .from('seven_quick_inbox')
      .select('*')
      .eq('user_id', authUser.id)
      .eq('is_deleted', false)
      .order('updated_at', { ascending: false })

    if (error || !Array.isArray(data)) return null

    const pendingDeletes = new Set(getPendingHardDeletes('quickInboxItems'))
    const remoteItems = data
      .filter((r: any) => !pendingDeletes.has(r.id))
      .map((r: any) =>
        normalizeInboxItem({
          id: r.id,
          content: r.content,
          kind: r.kind,
          color: r.color,
          pinned: r.pinned,
          completed: r.completed,
          createdAt: Number(r.created_at) || Date.now(),
          updatedAt: Number(r.updated_at) || Date.now()
        })
      )

    const localPending = await db.quickInboxItems
      .where('userKey')
      .equals(safeKey)
      .filter((r) => r.syncStatus === 'pending' && !r.isDeleted)
      .toArray()

    const mergedMap = new Map<string, QuickInboxItem>()
    for (const row of localPending) {
      mergedMap.set(row.id, normalizeInboxItem(row))
    }
    for (const item of remoteItems) {
      const prev = mergedMap.get(item.id)
      if (!prev || item.updatedAt >= prev.updatedAt) {
        mergedMap.set(item.id, item)
      }
    }

    const merged = sortInboxItems(Array.from(mergedMap.values()))
    saveQuickInboxItems(safeKey, merged, { fromRemote: true })
    return merged
  } catch {
    return null
  }
}

export function subscribeQuickInbox(
  userKey: string,
  onUpdate: (items: QuickInboxItem[]) => void
): () => void {
  const safeKey = normalizeUserKey(userKey)
  const onLocal = (e: Event) => {
    const detail = (e as CustomEvent).detail
    if (!detail || detail.userKey === safeKey) {
      onUpdate(detail?.items || loadQuickInboxItems(safeKey))
    }
  }
  window.addEventListener(QUICK_INBOX_CHANGED_EVENT, onLocal)
  void syncPullQuickInbox(safeKey)

  let channel: ReturnType<NonNullable<ReturnType<typeof getSupabaseClient>>['channel']> | null = null
  if (isSupabaseConfigured()) {
    const supabase = getSupabaseClient()
    if (supabase) {
      channel = supabase
        .channel(`seven_quick_inbox_${safeKey}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'seven_quick_inbox' },
          () => {
            void syncPullQuickInbox(safeKey)
          }
        )
        .subscribe()
    }
  }

  return () => {
    window.removeEventListener(QUICK_INBOX_CHANGED_EVENT, onLocal)
    if (channel) {
      const supabase = getSupabaseClient()
      supabase?.removeChannel(channel)
    }
  }
}

const URL_REGEX = /https?:\/\/[^\s<>"']+/gi

export function extractUrls(text: string): string[] {
  const matches = text.match(URL_REGEX)
  if (!matches) return []
  return Array.from(new Set(matches))
}

export function deriveTitleFromContent(content: string): string {
  const firstLine = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find(Boolean)
  if (!firstLine) return 'Idea rápida'
  return firstLine.length > 64 ? `${firstLine.slice(0, 61)}...` : firstLine
}
