import { db } from '../db'

const MIGRATION_FLAG_KEY = 'seven_note_dexie_modules_migrated_v1'

const LEGACY_KEYS = {
  marketingCampaigns: 'seven_note_marketing_campaigns_v1',
  agentArtifacts: 'seven-note-agent-hub-v1',
  airbnbStudy: 'seven_note_airbnb_market_study_v1',
  oneiStudy: 'seven_note_onei_tami_tur_v1',
  quickInboxPrefix: 'seven_note_quick_inbox_v1:'
} as const

let migrationPromise: Promise<void> | null = null

export interface MigrationReport {
  marketingCampaigns: number
  agentArtifacts: number
  airbnbStudies: number
  quickInboxItems: number
}

/**
 * Idempotently migrates legacy localStorage data for Marketing Campaigns,
 * Agent Hub Artifacts, Airbnb/ONEI Market Studies, and Quick Inbox into Dexie (IndexedDB).
 * Safe to call multiple times; never overwrites newer Dexie records.
 */
export async function migrateLegacyLocalStorageToDexie(): Promise<MigrationReport> {
  const report: MigrationReport = {
    marketingCampaigns: 0,
    agentArtifacts: 0,
    airbnbStudies: 0,
    quickInboxItems: 0
  }

  if (typeof localStorage === 'undefined') return report

  try {
    // 1. Marketing Campaigns
    const rawCampaigns = localStorage.getItem(LEGACY_KEYS.marketingCampaigns)
    if (rawCampaigns) {
      const parsed = JSON.parse(rawCampaigns)
      if (Array.isArray(parsed) && parsed.length > 0) {
        const existingIds = new Set(await db.marketingCampaigns.toCollection().primaryKeys())
        const toAdd = parsed
          .filter((c: any) => c && typeof c.id === 'string' && !existingIds.has(c.id))
          .map((c: any) => ({
            id: c.id,
            payload: c,
            updatedAt: typeof c.updatedAt === 'number' ? c.updatedAt : Date.now(),
            isDeleted: false,
            syncStatus: 'pending' as const
          }))
        if (toAdd.length > 0) {
          await db.marketingCampaigns.bulkPut(toAdd)
          report.marketingCampaigns = toAdd.length
        }
      }
    }
  } catch (err) {
    console.warn('[DexieMigration] marketingCampaigns:', err)
  }

  try {
    // 2. Agent Hub Artifacts
    const rawAgents = localStorage.getItem(LEGACY_KEYS.agentArtifacts)
    if (rawAgents) {
      const parsed = JSON.parse(rawAgents)
      if (Array.isArray(parsed) && parsed.length > 0) {
        const existingIds = new Set(await db.agentArtifacts.toCollection().primaryKeys())
        const toAdd = parsed
          .filter((a: any) => a && typeof a.id === 'string' && !existingIds.has(a.id))
          .map((a: any) => ({
            id: a.id,
            kind: typeof a.kind === 'string' ? a.kind : 'skill',
            slug: typeof a.slug === 'string' ? a.slug : a.id,
            payload: a,
            updatedAt: typeof a.updatedAt === 'number' ? a.updatedAt : Date.now(),
            isDeleted: false,
            syncStatus: 'pending' as const
          }))
        if (toAdd.length > 0) {
          await db.agentArtifacts.bulkPut(toAdd)
          report.agentArtifacts = toAdd.length
        }
      }
    }
  } catch (err) {
    console.warn('[DexieMigration] agentArtifacts:', err)
  }

  try {
    // 3. Airbnb Market Study & ONEI TAMI TUR
    const studyEntries: Array<{ key: string; fallbackId: string }> = [
      { key: LEGACY_KEYS.airbnbStudy, fallbackId: 'cuba-airdna-2026' },
      { key: LEGACY_KEYS.oneiStudy, fallbackId: 'onei-tami-tur' }
    ]
    for (const entry of studyEntries) {
      const raw = localStorage.getItem(entry.key)
      if (!raw) continue
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') {
        const id = typeof parsed.id === 'string' && parsed.id.trim() ? parsed.id : entry.fallbackId
        const existing = await db.airbnbStudies.get(id)
        if (!existing) {
          await db.airbnbStudies.put({
            id,
            payload: parsed,
            updatedAt:
              typeof parsed.updatedAt === 'number'
                ? parsed.updatedAt
                : typeof parsed.syncedAt === 'number'
                ? parsed.syncedAt
                : Date.now(),
            syncStatus: 'synced'
          })
          report.airbnbStudies += 1
        }
      }
    }
  } catch (err) {
    console.warn('[DexieMigration] airbnbStudies:', err)
  }

  try {
    // 4. Quick Inbox items across all legacy user keys
    const existingIds = new Set(await db.quickInboxItems.toCollection().primaryKeys())
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key || !key.startsWith(LEGACY_KEYS.quickInboxPrefix)) continue
      const userKey = key.slice(LEGACY_KEYS.quickInboxPrefix.length) || 'default'
      const raw = localStorage.getItem(key)
      if (!raw) continue
      const parsed = JSON.parse(raw)
      if (!Array.isArray(parsed)) continue
      const toAdd = parsed
        .filter((item: any) => item && typeof item.id === 'string' && !existingIds.has(item.id))
        .map((item: any) => ({
          id: item.id,
          userKey,
          content: String(item.content || ''),
          kind: (item.kind === 'link' || item.kind === 'todo' ? item.kind : 'idea') as 'idea' | 'link' | 'todo',
          color: String(item.color || 'yellow'),
          pinned: Boolean(item.pinned),
          completed: Boolean(item.completed),
          createdAt: typeof item.createdAt === 'number' ? item.createdAt : Date.now(),
          updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
          isDeleted: false,
          syncStatus: 'pending' as const
        }))
      if (toAdd.length > 0) {
        await db.quickInboxItems.bulkPut(toAdd)
        for (const row of toAdd) existingIds.add(row.id)
        report.quickInboxItems += toAdd.length
      }
    }
  } catch (err) {
    console.warn('[DexieMigration] quickInboxItems:', err)
  }

  try {
    localStorage.setItem(MIGRATION_FLAG_KEY, String(Date.now()))
  } catch {
    // ignore
  }

  return report
}

export function ensureDexieModulesMigrated(): Promise<void> {
  if (!migrationPromise) {
    migrationPromise = migrateLegacyLocalStorageToDexie()
      .then(() => undefined)
      .catch(() => undefined)
  }
  return migrationPromise
}

export function resetDexieMigrationForTests(): void {
  migrationPromise = null
}
