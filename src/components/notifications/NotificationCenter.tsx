import { useState, useMemo, useEffect, useCallback } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { AnimatePresence, motion } from 'motion/react'
import {
  Bell,
  CaretDown,
  CaretRight,
  X
} from '@phosphor-icons/react'
import { toast } from '../../lib/toast'
import { UserAvatar } from '../ui/UserAvatar'
import { db, type NotificationItem, type SpaceItem, type WorkspaceItem } from '../../db'
import {
  notificationService,
  partitionMemberNotifications,
  resolveActorProfile,
  extractNoteTitleFromLegacyMessage,
  type ResolvedActorProfile
} from '../../lib/notificationService'
import { isSupabaseConfigured } from '../../lib/supabase'
import { refreshTeamProfiles, subscribeToTeamProfiles } from '../../lib/teamProfiles'
import { getCurrentMember, type TeamMember, type UserProfile } from '../../lib/teamAuth'

interface NotificationCenterProps {
  isOpen: boolean
  onClose: () => void
  onOpenSettings: () => void
  currentMember?: TeamMember | null
  authUserId?: string | null
  currentMemberId?: string
}

type TimeBucket = 'Hoy' | 'Ayer' | 'Anteriores'

interface EnrichedNotification {
  item: NotificationItem
  workspace?: WorkspaceItem
  space?: SpaceItem
  actor: ResolvedActorProfile
  noteTitle: string
  isDeletedTarget: boolean
  isNavigable: boolean
}

interface ActivityStack {
  kind: 'stack'
  id: string
  entries: EnrichedNotification[]
  actors: ResolvedActorProfile[]
  unreadCount: number
  newestCreatedAt: number
}

interface SingleCard {
  kind: 'item'
  id: string
  entry: EnrichedNotification
}

type FeedRow = ActivityStack | SingleCard

function formatRelativeTime(ts: number, now: number): string {
  const diff = Math.max(0, now - ts)
  const mins = Math.floor(diff / 60_000)
  if (mins < 1) return 'ahora'
  if (mins < 60) return `hace ${mins} min`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `hace ${hours} h`
  const days = Math.floor(hours / 24)
  if (days === 1) return 'ayer'
  if (days < 7) return `hace ${days} d`
  return new Date(ts).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
}

function getTimeBucket(ts: number, now: number): TimeBucket {
  const startOfToday = new Date(now)
  startOfToday.setHours(0, 0, 0, 0)
  const todayMs = startOfToday.getTime()
  const yesterdayMs = todayMs - 86_400_000
  if (ts >= todayMs) return 'Hoy'
  if (ts >= yesterdayMs) return 'Ayer'
  return 'Anteriores'
}

function getNotificationSummary(entry: EnrichedNotification): {
  headline: string
  body: string
  meta?: string
} {
  const { item, actor, noteTitle, space } = entry
  if (item.type === 'workspace_update') {
    const isCreated =
      (item.title || '').toLowerCase().includes('nueva') ||
      (item.message || '').toLowerCase().includes('creó')
    return {
      headline: actor.name || 'Equipo',
      body: isCreated ? `Creó «${noteTitle}»` : `Actualizó «${noteTitle}»`,
      meta: space?.name
    }
  }
  if (item.type === 'mention' || item.type === 'comment') {
    return {
      headline: actor.name || item.title || 'Mención',
      body: item.message || `Te mencionó en «${noteTitle}»`,
      meta: space?.name
    }
  }
  return {
    headline: item.title || actor.name || 'Notificación',
    body: item.message || noteTitle,
    meta: space?.name
  }
}

export function NotificationCenter({
  isOpen,
  onClose,
  currentMember,
  authUserId,
  currentMemberId
}: NotificationCenterProps) {
  const activeMember = useMemo(() => {
    if (currentMember) return currentMember
    const fallback = getCurrentMember()
    if (currentMemberId && fallback.id !== currentMemberId) {
      return { ...fallback, id: currentMemberId }
    }
    return fallback
  }, [currentMember, currentMemberId])

  const [expandedStacks, setExpandedStacks] = useState<Record<string, boolean>>({})
  const [profiles, setProfiles] = useState<UserProfile[]>([])
  const [nowTick, setNowTick] = useState(() => Date.now())

  useEffect(() => {
    if (!isOpen) return
    setNowTick(Date.now())
    const tickInterval = window.setInterval(() => setNowTick(Date.now()), 60_000)

    if (isSupabaseConfigured()) {
      void refreshTeamProfiles(true).then((rows) => {
        if (rows.length > 0) setProfiles(rows)
      })
    }
    const unsubProfiles = subscribeToTeamProfiles((next) => {
      if (next.length > 0) setProfiles(next)
    })

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      unsubProfiles()
      window.clearInterval(tickInterval)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen, onClose])

  const liveData = useLiveQuery(async () => {
    const [notifs, workspaces, spaces] = await Promise.all([
      db.notifications.orderBy('createdAt').reverse().toArray(),
      db.workspaces.toArray(),
      db.spaces.toArray()
    ])
    return { notifs, workspaces, spaces }
  }, [])

  const wsMap = useMemo(
    () => new Map((liveData?.workspaces || []).map((w) => [w.id, w])),
    [liveData?.workspaces]
  )
  const spaceMap = useMemo(
    () => new Map((liveData?.spaces || []).map((s) => [s.id, s])),
    [liveData?.spaces]
  )

  const partitioned = useMemo(() => {
    const rows = liveData?.notifs || []
    return partitionMemberNotifications(rows, wsMap, activeMember, authUserId, nowTick)
  }, [liveData?.notifs, wsMap, activeMember, authUserId, nowTick])

  const enrichedItems = useMemo<EnrichedNotification[]>(() => {
    const hasWorkspacesLoaded = (liveData?.workspaces?.length || 0) > 0
    return partitioned.active.map((item) => {
      const workspace = item.workspaceId ? wsMap.get(item.workspaceId) : undefined
      const resolvedSpaceId = item.spaceId || workspace?.spaceId
      const space = resolvedSpaceId ? spaceMap.get(resolvedSpaceId) : undefined
      const actor = resolveActorProfile(item.actorId, item.actorName, profiles)
      const isDeletedTarget = Boolean(
        item.workspaceId && (workspace?.isDeleted || (hasWorkspacesLoaded && !workspace))
      )
      const legacyTitle = extractNoteTitleFromLegacyMessage(item.message)
      const noteTitle =
        workspace?.title?.trim() ||
        legacyTitle ||
        (item.type === 'workspace_update' ? item.title : '') ||
        'Nota sin título'
      const isNavigable = Boolean(
        !isDeletedTarget &&
          ((item.actionPayload && item.actionPayload.type !== 'custom') || item.workspaceId)
      )
      return {
        item,
        workspace,
        space,
        actor,
        noteTitle,
        isDeletedTarget,
        isNavigable
      }
    })
  }, [partitioned.active, wsMap, spaceMap, profiles, liveData?.workspaces?.length])

  const unreadIds = useMemo(
    () => enrichedItems.filter((e) => !e.item.isRead).map((e) => e.item.id),
    [enrichedItems]
  )

  const groupedSections = useMemo(() => {
    const buckets: TimeBucket[] = ['Hoy', 'Ayer', 'Anteriores']
    const map = new Map<TimeBucket, EnrichedNotification[]>()
    for (const b of buckets) map.set(b, [])

    for (const entry of enrichedItems) {
      map.get(getTimeBucket(entry.item.createdAt, nowTick))!.push(entry)
    }

    const sections: Array<{ bucket: TimeBucket; rows: FeedRow[] }> = []

    for (const bucket of buckets) {
      const entries = map.get(bucket)!
      if (entries.length === 0) continue

      const rows: FeedRow[] = []
      let i = 0
      while (i < entries.length) {
        if (entries[i].item.type === 'workspace_update') {
          let j = i
          while (j < entries.length && entries[j].item.type === 'workspace_update') j++
          const run = entries.slice(i, j)
          if (run.length >= 2) {
            const seenActors = new Map<string, ResolvedActorProfile>()
            for (const e of run) {
              const key = e.actor.id || e.actor.name || 'team'
              if (!seenActors.has(key)) seenActors.set(key, e.actor)
            }
            rows.push({
              kind: 'stack',
              id: `stack-${bucket}-${run[0].item.id}`,
              entries: run,
              actors: Array.from(seenActors.values()),
              unreadCount: run.filter((e) => !e.item.isRead).length,
              newestCreatedAt: run[0].item.createdAt
            })
            i = j
            continue
          }
        }
        rows.push({ kind: 'item', id: entries[i].item.id, entry: entries[i] })
        i++
      }

      sections.push({ bucket, rows })
    }

    return sections
  }, [enrichedItems, nowTick])

  const dismissWithUndo = useCallback(async (ids: string[], message: string) => {
    const archivedIds = await notificationService.archiveNotifications(ids)
    if (archivedIds.length === 0) return
    toast(message, {
      action: {
        label: 'Deshacer',
        onClick: () => void notificationService.restoreNotifications(archivedIds)
      }
    })
  }, [])

  const openEntry = useCallback(
    (entry: EnrichedNotification) => {
      if (entry.isDeletedTarget) {
        toast.info('Esta nota fue eliminada o movida a la papelera')
        void notificationService.markAsRead(entry.item.id)
        return
      }
      if (!entry.isNavigable) {
        void notificationService.markAsRead(entry.item.id)
        return
      }
      notificationService.triggerAction(entry.item)
      onClose()
    },
    [onClose]
  )

  const handleClearAll = useCallback(() => {
    const allIds = enrichedItems.map((e) => e.item.id)
    if (allIds.length === 0) return
    void dismissWithUndo(
      allIds,
      allIds.length === 1 ? 'Notificación borrada' : `${allIds.length} notificaciones borradas`
    )
  }, [enrichedItems, dismissWithUndo])

  const renderCard = (entry: EnrichedNotification, compact = false, animIndex = 0) => {
    const { headline, body, meta } = getNotificationSummary(entry)
    const unread = !entry.item.isRead

    return (
      <motion.div
        key={entry.item.id}
        layout
        initial={{ opacity: 0, x: 34, y: -10, scale: 0.96 }}
        animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
        exit={{ opacity: 0, x: 28, scale: 0.95 }}
        transition={{
          duration: 0.22,
          delay: Math.min(animIndex * 0.035, 0.2),
          ease: [0.16, 1, 0.3, 1]
        }}
        role="button"
        tabIndex={0}
        onClick={() => openEntry(entry)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            openEntry(entry)
          }
        }}
        className={`sn-card pointer-events-auto group relative rounded-2xl border transition-colors duration-150 cursor-pointer select-none backdrop-blur-2xl ${
          compact ? 'px-3 py-2.5' : 'px-3.5 py-3'
        } ${
          unread
            ? 'bg-[var(--app-bg-overlay)]/88 border-[var(--app-border-strong)] shadow-[0_12px_32px_-8px_rgba(0,0,0,0.48)]'
            : 'bg-[var(--app-bg-overlay)]/74 border-[var(--app-border)] hover:bg-[var(--app-bg-overlay)]/86 shadow-[0_8px_24px_-8px_rgba(0,0,0,0.36)]'
        }`}
      >
        {/* macOS floating hover dismiss button (top-left so it never clips) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            void dismissWithUndo([entry.item.id], 'Notificación borrada')
          }}
          aria-label="Descartar notificación"
          title="Descartar"
          className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute -top-1.5 -left-1.5 z-20 w-5 h-5 rounded-full bg-[var(--app-bg-secondary)] border border-[var(--app-border-strong)] text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] shadow-md flex items-center justify-center transition cursor-pointer"
        >
          <X size={10} weight="bold" />
        </button>

        <div className="flex items-start gap-2.5">
          <div className="shrink-0 mt-0.5">
            <UserAvatar
              name={entry.actor.name}
              avatarUrl={entry.actor.avatarUrl}
              color={entry.actor.color}
              size={compact ? 'sm' : 'md'}
              shape="circle"
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12.5px] font-semibold text-[var(--app-text-primary)] truncate">
                {headline}
              </span>
              <span className="inline-flex items-center gap-1.5 text-[10.5px] text-[var(--app-text-muted)] shrink-0 tabular-nums">
                {unread && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--app-accent)] shrink-0" />
                )}
                {formatRelativeTime(entry.item.createdAt, nowTick)}
              </span>
            </div>

            <p className="text-[12px] text-[var(--app-text-secondary)] leading-snug line-clamp-2 mt-0.5">
              {body}
            </p>

            {meta && (
              <div className="text-[10.5px] text-[var(--app-text-muted)] truncate mt-1">
                {meta}
              </div>
            )}
          </div>
        </div>
      </motion.div>
    )
  }

  let cardIndex = 0

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Transparent click-outside backdrop — no background box or dimming */}
          <div
            key="notif-clickout"
            onClick={onClose}
            className="fixed inset-0 z-50 bg-transparent"
          />

          {/* Pure macOS floating column on the right — ONLY floating buttons & cards */}
          <aside
            role="dialog"
            aria-label="Notificaciones"
            className="pointer-events-none fixed top-3.5 right-3.5 bottom-3.5 z-50 w-[344px] max-w-[calc(100vw-28px)] flex flex-col gap-2.5 select-none"
          >
            {/* Floating macOS pill controls */}
            <motion.div
              initial={{ opacity: 0, x: 28, y: -10 }}
              animate={{ opacity: 1, x: 0, y: 0 }}
              exit={{ opacity: 0, x: 24, y: -8 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-auto flex items-center justify-between gap-2 px-0.5 shrink-0"
            >
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--app-bg-overlay)]/82 backdrop-blur-2xl border border-[var(--app-border-strong)] shadow-[0_8px_22px_-6px_rgba(0,0,0,0.4)]">
                <span className="text-[12px] font-semibold tracking-tight text-[var(--app-text-primary)]">
                  Notificaciones
                </span>
                {unreadIds.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-semibold tabular-nums bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                    {unreadIds.length}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {unreadIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void notificationService.markNotificationsAsRead(unreadIds)}
                    className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-[var(--app-bg-overlay)]/82 backdrop-blur-2xl border border-[var(--app-border-strong)] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-bg-overlay)] shadow-[0_8px_22px_-6px_rgba(0,0,0,0.4)] transition cursor-pointer"
                  >
                    Leer todas
                  </button>
                )}
                {enrichedItems.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-[var(--app-bg-overlay)]/82 backdrop-blur-2xl border border-[var(--app-border-strong)] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-bg-overlay)] shadow-[0_8px_22px_-6px_rgba(0,0,0,0.4)] transition cursor-pointer"
                  >
                    Limpiar
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Cerrar notificaciones"
                  className="w-7 h-7 rounded-full flex items-center justify-center bg-[var(--app-bg-overlay)]/82 backdrop-blur-2xl border border-[var(--app-border-strong)] text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-bg-overlay)] shadow-[0_8px_22px_-6px_rgba(0,0,0,0.4)] transition cursor-pointer"
                >
                  <X size={12} weight="bold" />
                </button>
              </div>
            </motion.div>

            {/* Floating Cards Stack */}
            <div className="flex-1 overflow-y-auto overflow-x-visible px-1.5 pt-1 pb-4 space-y-3.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {groupedSections.length === 0 ? (
                <motion.div
                  initial={{ opacity: 0, x: 30, y: -8, scale: 0.96 }}
                  animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                  exit={{ opacity: 0, x: 24, scale: 0.95 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="sn-card pointer-events-auto rounded-2xl border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)]/82 backdrop-blur-2xl shadow-[0_12px_32px_-8px_rgba(0,0,0,0.42)] px-5 py-6 flex flex-col items-center text-center gap-1.5"
                >
                  <div className="w-9 h-9 rounded-2xl bg-black/[0.06] dark:bg-white/[0.07] border border-[var(--app-border)] flex items-center justify-center text-[var(--app-text-muted)]">
                    <Bell size={17} />
                  </div>
                  <div className="text-[12.5px] font-semibold text-[var(--app-text-primary)]">
                    Sin notificaciones
                  </div>
                  <p className="text-[11px] text-[var(--app-text-muted)]">
                    Estás al día con tu espacio de trabajo.
                  </p>
                </motion.div>
              ) : (
                groupedSections.map(({ bucket, rows }) => (
                  <div key={bucket} className="space-y-2">
                    <div className="pointer-events-none px-0.5">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider bg-[var(--app-bg-overlay)]/88 backdrop-blur-2xl border border-[var(--app-border-strong)] text-[var(--app-text-primary)] shadow-[0_4px_14px_-4px_rgba(0,0,0,0.35)]">
                        {bucket}
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      {rows.map((row) => {
                        const idx = cardIndex++
                        if (row.kind === 'item') {
                          return renderCard(row.entry, false, idx)
                        }

                        const expanded = Boolean(expandedStacks[row.id])
                        const primaryActor = row.actors[0]?.name || 'Equipo'
                        const extraActors = row.actors.length - 1
                        const stackTitle =
                          extraActors > 0
                            ? `${primaryActor} y ${extraActors} más`
                            : primaryActor

                        return (
                          <motion.div
                            key={row.id}
                            layout
                            initial={{ opacity: 0, x: 34, y: -10, scale: 0.96 }}
                            animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                            exit={{ opacity: 0, x: 28, scale: 0.95 }}
                            transition={{
                              duration: 0.22,
                              delay: Math.min(idx * 0.035, 0.2),
                              ease: [0.16, 1, 0.3, 1]
                            }}
                            className="space-y-1.5"
                          >
                            {/* macOS Stacked Card */}
                            <div className="relative pointer-events-auto">
                              {!expanded && (
                                <div
                                  aria-hidden="true"
                                  className="pointer-events-none absolute -bottom-1.5 inset-x-3 h-3 rounded-b-2xl bg-[var(--app-bg-overlay)]/55 backdrop-blur-xl border-x border-b border-[var(--app-border)]"
                                />
                              )}
                              <div
                                role="button"
                                tabIndex={0}
                                onClick={() =>
                                  setExpandedStacks((prev) => ({
                                    ...prev,
                                    [row.id]: !prev[row.id]
                                  }))
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault()
                                    setExpandedStacks((prev) => ({
                                      ...prev,
                                      [row.id]: !prev[row.id]
                                    }))
                                  }
                                }}
                                className={`sn-card group relative z-10 rounded-2xl border px-3.5 py-3 backdrop-blur-2xl transition-colors duration-150 cursor-pointer ${
                                  row.unreadCount > 0
                                    ? 'bg-[var(--app-bg-overlay)]/88 border-[var(--app-border-strong)] shadow-[0_12px_32px_-8px_rgba(0,0,0,0.48)]'
                                    : 'bg-[var(--app-bg-overlay)]/74 border-[var(--app-border)] hover:bg-[var(--app-bg-overlay)]/86 shadow-[0_8px_24px_-8px_rgba(0,0,0,0.36)]'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    void dismissWithUndo(
                                      row.entries.map((x) => x.item.id),
                                      `${row.entries.length} notificaciones borradas`
                                    )
                                  }}
                                  aria-label="Descartar grupo"
                                  title="Descartar grupo"
                                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute -top-1.5 -left-1.5 z-20 w-5 h-5 rounded-full bg-[var(--app-bg-secondary)] border border-[var(--app-border-strong)] text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] shadow-md flex items-center justify-center transition cursor-pointer"
                                >
                                  <X size={10} weight="bold" />
                                </button>

                                <div className="flex items-start gap-2.5">
                                  <div className="flex items-center -space-x-2 shrink-0 mt-0.5">
                                    {row.actors.slice(0, 2).map((actor, actorIdx) => (
                                      <div
                                        key={`${actor.id || actor.name}-${actorIdx}`}
                                        className="rounded-full ring-2 ring-[var(--app-bg-overlay)]"
                                      >
                                        <UserAvatar
                                          name={actor.name}
                                          avatarUrl={actor.avatarUrl}
                                          color={actor.color}
                                          size="sm"
                                          shape="circle"
                                        />
                                      </div>
                                    ))}
                                  </div>

                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                      <span className="text-[12.5px] font-semibold text-[var(--app-text-primary)] truncate">
                                        {stackTitle}
                                      </span>
                                      <span className="inline-flex items-center gap-1.5 text-[10.5px] text-[var(--app-text-muted)] shrink-0 tabular-nums">
                                        {row.unreadCount > 0 && (
                                          <span className="w-1.5 h-1.5 rounded-full bg-[var(--app-accent)] shrink-0" />
                                        )}
                                        {formatRelativeTime(row.newestCreatedAt, nowTick)}
                                      </span>
                                    </div>

                                    <div className="flex items-center justify-between gap-2 mt-0.5">
                                      <p className="text-[12px] text-[var(--app-text-secondary)] truncate">
                                        {row.entries.length} notas actualizadas
                                      </p>
                                      <span className="text-[10.5px] text-[var(--app-text-muted)] inline-flex items-center gap-0.5 shrink-0">
                                        <span>{expanded ? 'Ocultar' : 'Ver'}</span>
                                        {expanded ? (
                                          <CaretDown size={11} />
                                        ) : (
                                          <CaretRight size={11} />
                                        )}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </div>

                            {expanded && (
                              <div className="pl-2.5 space-y-1.5 pt-0.5">
                                {row.entries.map((entry, subIdx) =>
                                  renderCard(entry, true, subIdx)
                                )}
                              </div>
                            )}
                          </motion.div>
                        )
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </aside>
        </>
      )}
    </AnimatePresence>
  )
}
