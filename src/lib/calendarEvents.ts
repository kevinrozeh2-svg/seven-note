import {
  db,
  getPendingHardDeletes,
  recordPendingHardDeletes,
  clearPendingHardDeletes,
  type CalendarEventItem,
  type CalendarEventCategory
} from '../db'
import { getAuthUser, getSupabaseClient, isSupabaseConfigured } from './supabase'

export const CALENDAR_EVENTS_CHANGED_EVENT = 'seven_note_calendar_events_changed'
const GCAL_SETTINGS_KEY = 'seven_note_google_calendar_sync_v1'

export interface GoogleCalendarSyncConfig {
  enabled: boolean
  webhookUrl: string
  secretToken: string
  googleCalendarId: string
}

export const CALENDAR_CATEGORY_META: Record<
  CalendarEventCategory,
  { label: string; color: string; pillClass: string }
> = {
  operacion: {
    label: 'Operación',
    color: '#7c3aed',
    pillClass: 'bg-violet-500/12 text-violet-600 dark:text-violet-300 border-violet-500/25'
  },
  campana: {
    label: 'Campaña',
    color: '#0ea5e9',
    pillClass: 'bg-sky-500/12 text-sky-600 dark:text-sky-300 border-sky-500/25'
  },
  airbnb: {
    label: 'Airbnb / A7RBNB',
    color: '#FF5A5F',
    pillClass: 'bg-rose-500/12 text-rose-600 dark:text-rose-300 border-rose-500/25'
  },
  reunion: {
    label: 'Reunión',
    color: '#10b981',
    pillClass: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300 border-emerald-500/25'
  },
  entrega: {
    label: 'Entregable',
    color: '#f59e0b',
    pillClass: 'bg-amber-500/12 text-amber-600 dark:text-amber-300 border-amber-500/25'
  },
  recordatorio: {
    label: 'Recordatorio',
    color: '#6366f1',
    pillClass: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-300 border-indigo-500/25'
  }
}

export function loadGoogleCalendarConfig(): GoogleCalendarSyncConfig {
  const empty: GoogleCalendarSyncConfig = {
    enabled: false,
    webhookUrl: '',
    secretToken: '',
    googleCalendarId: ''
  }
  if (typeof localStorage === 'undefined') return empty
  try {
    const raw = localStorage.getItem(GCAL_SETTINGS_KEY)
    if (!raw) return empty
    const parsed = JSON.parse(raw)
    return {
      enabled: Boolean(parsed?.enabled),
      webhookUrl: typeof parsed?.webhookUrl === 'string' ? parsed.webhookUrl : '',
      secretToken: typeof parsed?.secretToken === 'string' ? parsed.secretToken : '',
      googleCalendarId: typeof parsed?.googleCalendarId === 'string' ? parsed.googleCalendarId : ''
    }
  } catch {
    return empty
  }
}

export function saveGoogleCalendarConfig(config: GoogleCalendarSyncConfig): void {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(GCAL_SETTINGS_KEY, JSON.stringify(config))
  } catch {
    // ignore storage errors
  }
}

export async function callGoogleCalendarBridge(
  config: GoogleCalendarSyncConfig,
  payload: Record<string, any>
): Promise<{ ok: boolean; googleEventId?: string; message?: string; error?: string }> {
  if (!config.webhookUrl.trim()) {
    return { ok: false, error: 'Falta la URL de Google Apps Script.' }
  }
  try {
    const res = await fetch(config.webhookUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        secret: config.secretToken.trim(),
        googleCalendarId: config.googleCalendarId.trim() || undefined,
        ...payload
      })
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok || json.ok === false) {
      return { ok: false, error: json.error || `HTTP ${res.status}` }
    }
    return {
      ok: true,
      googleEventId: json.googleEventId,
      message: json.message
    }
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Error conectando con Google Calendar' }
  }
}

export async function createOrUpdateCalendarEvent(
  event: Omit<CalendarEventItem, 'syncStatus' | 'updatedAt' | 'createdAt'> & {
    createdAt?: number
    updatedAt?: number
  }
): Promise<CalendarEventItem> {
  const now = Date.now()
  const existing = await db.calendarEvents.get(event.id)
  const item: CalendarEventItem = {
    ...event,
    createdAt: existing?.createdAt ?? event.createdAt ?? now,
    updatedAt: now,
    isDeleted: false,
    syncStatus: 'pending'
  }

  // Optional push to Google Calendar bridge if enabled
  const gcal = loadGoogleCalendarConfig()
  if (gcal.enabled && gcal.webhookUrl.trim()) {
    const bridgeRes = await callGoogleCalendarBridge(gcal, {
      action: item.googleEventId ? 'update' : 'create',
      googleEventId: item.googleEventId,
      title: item.title,
      description: item.description,
      location: item.location,
      startIso: item.startIso,
      endIso: item.endIso,
      isAllDay: item.isAllDay
    })
    if (bridgeRes.ok && bridgeRes.googleEventId) {
      item.googleEventId = bridgeRes.googleEventId
    }
  }

  await db.calendarEvents.put(item)
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CALENDAR_EVENTS_CHANGED_EVENT))
  }
  void flushPendingCalendarEvents()
  return item
}

export async function deleteCalendarEvent(id: string): Promise<void> {
  const existing = await db.calendarEvents.get(id)
  if (existing?.googleEventId) {
    const gcal = loadGoogleCalendarConfig()
    if (gcal.enabled && gcal.webhookUrl.trim()) {
      void callGoogleCalendarBridge(gcal, {
        action: 'delete',
        googleEventId: existing.googleEventId
      })
    }
  }
  await db.calendarEvents.delete(id).catch(() => {})
  recordPendingHardDeletes('calendarEvents', [id])
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CALENDAR_EVENTS_CHANGED_EVENT))
  }
  void flushPendingCalendarEvents()
}

export async function flushPendingCalendarEvents(): Promise<{ pushed: number; deleted: number }> {
  let pushed = 0
  let deleted = 0
  if (!isSupabaseConfigured()) return { pushed, deleted }
  const supabase = getSupabaseClient()
  if (!supabase) return { pushed, deleted }
  const authUser = await getAuthUser()
  if (!authUser) return { pushed, deleted }

  const pendingDeletes = getPendingHardDeletes('calendarEvents')
  if (pendingDeletes.length > 0) {
    const { error } = await supabase.from('seven_calendar_events').delete().in('id', pendingDeletes)
    if (!error) {
      clearPendingHardDeletes('calendarEvents', pendingDeletes)
      deleted = pendingDeletes.length
    }
  }

  const pendingRows = await db.calendarEvents.where('syncStatus').equals('pending').toArray()
  for (const row of pendingRows) {
    if (row.isDeleted) continue
    const { error } = await supabase.from('seven_calendar_events').upsert(
      {
        id: row.id,
        user_id: authUser.id,
        title: row.title,
        description: row.description || '',
        location: row.location || '',
        start_iso: row.startIso,
        end_iso: row.endIso,
        is_all_day: Boolean(row.isAllDay),
        category: row.category || 'operacion',
        color: row.color || '#7c3aed',
        workspace_id: row.workspaceId || null,
        campaign_id: row.campaignId || null,
        google_event_id: row.googleEventId || null,
        created_by: row.createdBy || null,
        created_at: row.createdAt,
        updated_at: row.updatedAt,
        is_deleted: false
      },
      { onConflict: 'id' }
    )
    if (!error) {
      await db.calendarEvents.update(row.id, { syncStatus: 'synced' })
      pushed += 1
    }
  }
  return { pushed, deleted }
}

export async function syncPullCalendarEvents(): Promise<CalendarEventItem[]> {
  if (!isSupabaseConfigured()) {
    return db.calendarEvents.filter((e) => !e.isDeleted).toArray()
  }
  const supabase = getSupabaseClient()
  if (!supabase) {
    return db.calendarEvents.filter((e) => !e.isDeleted).toArray()
  }

  try {
    await flushPendingCalendarEvents()
    const { data, error } = await supabase
      .from('seven_calendar_events')
      .select('*')
      .eq('is_deleted', false)
      .order('start_iso', { ascending: true })

    if (!error && Array.isArray(data)) {
      const pendingDeletes = new Set(getPendingHardDeletes('calendarEvents'))
      const localPending = new Set(
        (await db.calendarEvents.where('syncStatus').equals('pending').toArray()).map((r) => r.id)
      )
      const toPut: CalendarEventItem[] = data
        .filter((r: any) => !pendingDeletes.has(r.id) && !localPending.has(r.id))
        .map((r: any) => ({
          id: r.id,
          title: r.title,
          description: r.description || '',
          location: r.location || '',
          startIso: r.start_iso,
          endIso: r.end_iso,
          isAllDay: Boolean(r.is_all_day),
          category: (r.category || 'operacion') as CalendarEventCategory,
          color: r.color || '#7c3aed',
          workspaceId: r.workspace_id || undefined,
          campaignId: r.campaign_id || undefined,
          googleEventId: r.google_event_id || undefined,
          createdBy: r.created_by || undefined,
          createdAt: Number(r.created_at) || Date.now(),
          updatedAt: Number(r.updated_at) || Date.now(),
          isDeleted: false,
          syncStatus: 'synced'
        }))
      if (toPut.length > 0) {
        await db.calendarEvents.bulkPut(toPut)
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent(CALENDAR_EVENTS_CHANGED_EVENT))
        }
      }
    }
  } catch {
    // Table may not be migrated yet in Supabase; continue offline seamlessly
  }

  return db.calendarEvents.filter((e) => !e.isDeleted).toArray()
}
