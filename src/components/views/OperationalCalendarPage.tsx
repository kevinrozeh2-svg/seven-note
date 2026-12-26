import React, { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  CalendarBlank,
  CaretLeft,
  CaretRight,
  Plus,
  Trash,
  Megaphone,
  FileText,
  Clock,
  MapPin,
  Gear,
  X,
  Check,
  PlugsConnected,
  Funnel
} from '@phosphor-icons/react'
import {
  db,
  type CalendarEventCategory,
  type CalendarEventItem,
  type WorkspaceItem
} from '../../db'
import {
  CALENDAR_CATEGORY_META,
  callGoogleCalendarBridge,
  createOrUpdateCalendarEvent,
  deleteCalendarEvent,
  loadGoogleCalendarConfig,
  saveGoogleCalendarConfig,
  syncPullCalendarEvents,
  type GoogleCalendarSyncConfig
} from '../../lib/calendarEvents'
import {
  loadMarketingCampaigns,
  subscribeMarketingCampaigns,
  type MarketingCampaign
} from '../../lib/marketingCampaigns'
import type { TeamMember } from '../../lib/teamAuth'
import { toast } from '../../lib/toast'

interface OperationalCalendarPageProps {
  workspaces: WorkspaceItem[]
  currentMember?: TeamMember
  onOpenWorkspace: (workspaceId: string) => void
  onOpenMarketing?: () => void
  wallpaperHandledByShell?: boolean
}

type UnifiedCalendarSource = 'manual' | 'campaign_deliverable' | 'campaign_window' | 'database_task'

interface UnifiedCalendarEntry {
  id: string
  source: UnifiedCalendarSource
  title: string
  dateStr: string // YYYY-MM-DD
  timeLabel?: string
  category: CalendarEventCategory
  color: string
  subtitle?: string
  description?: string
  location?: string
  workspaceId?: string
  campaignId?: string
  manualEvent?: CalendarEventItem
}

const EMPTY_CALENDAR_EVENTS: CalendarEventItem[] = []

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
]

function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const OperationalCalendarPage: React.FC<OperationalCalendarPageProps> = ({
  workspaces,
  currentMember,
  onOpenWorkspace,
  onOpenMarketing,
  wallpaperHandledByShell = false
}) => {
  const [currentMonth, setCurrentMonth] = useState(() => new Date())
  const [todayStr] = useState(() => toIsoDate(new Date()))
  const [selectedDate, setSelectedDate] = useState<string>(() => toIsoDate(new Date()))
  const [sourceFilter, setSourceFilter] = useState<'all' | UnifiedCalendarSource>('all')
  const [campaigns, setCampaigns] = useState<MarketingCampaign[]>(() => loadMarketingCampaigns())

  // Event composer modal
  const [isComposerOpen, setIsComposerOpen] = useState(false)
  const [editingEventId, setEditingEventId] = useState<string | null>(null)
  const [draftTitle, setDraftTitle] = useState('')
  const [draftDate, setDraftDate] = useState(() => toIsoDate(new Date()))
  const [draftStartTime, setDraftStartTime] = useState('10:00')
  const [draftEndTime, setDraftEndTime] = useState('11:00')
  const [draftAllDay, setDraftAllDay] = useState(false)
  const [draftCategory, setDraftCategory] = useState<CalendarEventCategory>('operacion')
  const [draftLocation, setDraftLocation] = useState('')
  const [draftDescription, setDraftDescription] = useState('')
  const [draftWorkspaceId, setDraftWorkspaceId] = useState('')

  // Google Calendar Bridge config modal
  const [isGcalOpen, setIsGcalOpen] = useState(false)
  const [gcalConfig, setGcalConfig] = useState<GoogleCalendarSyncConfig>(() =>
    loadGoogleCalendarConfig()
  )
  const [gcalTesting, setGcalTesting] = useState(false)

  const manualEvents =
    useLiveQuery(
      () => db.calendarEvents.filter((e) => !e.isDeleted).toArray(),
      []
    ) ?? EMPTY_CALENDAR_EVENTS

  useEffect(() => {
    void syncPullCalendarEvents()
    return subscribeMarketingCampaigns(() => {
      setCampaigns(loadMarketingCampaigns())
    })
  }, [])

  // Build unified schedule from all sources
  const unifiedEntries = useMemo<UnifiedCalendarEntry[]>(() => {
    const list: UnifiedCalendarEntry[] = []

    // 1. Manual team events (Dexie / Supabase / Google Calendar)
    for (const ev of manualEvents) {
      const dateStr = (ev.startIso || '').slice(0, 10)
      if (!dateStr) continue
      const meta = CALENDAR_CATEGORY_META[ev.category] || CALENDAR_CATEGORY_META.operacion
      list.push({
        id: `manual:${ev.id}`,
        source: 'manual',
        title: ev.title,
        dateStr,
        timeLabel: ev.isAllDay ? 'Todo el día' : ev.startIso.slice(11, 16) || undefined,
        category: ev.category,
        color: ev.color || meta.color,
        subtitle: ev.googleEventId ? `${meta.label} · Google Calendar` : meta.label,
        description: ev.description,
        location: ev.location,
        workspaceId: ev.workspaceId,
        campaignId: ev.campaignId,
        manualEvent: ev
      })
    }

    // 2. Marketing Campaign Deliverables & Launch Dates
    for (const c of campaigns) {
      if (c.startDate) {
        list.push({
          id: `camp-start:${c.id}`,
          source: 'campaign_window',
          title: `Inicio: ${c.title}`,
          dateStr: c.startDate.slice(0, 10),
          category: 'campana',
          color: '#0ea5e9',
          subtitle: `Campaña · ${c.clientName}`,
          description: c.objective,
          campaignId: c.id
        })
      }
      if (c.endDate) {
        list.push({
          id: `camp-end:${c.id}`,
          source: 'campaign_window',
          title: `Cierre: ${c.title}`,
          dateStr: c.endDate.slice(0, 10),
          category: 'campana',
          color: '#0284c7',
          subtitle: `Campaña · ${c.clientName}`,
          campaignId: c.id
        })
      }
      for (const del of c.deliverables || []) {
        if (!del.dueDate) continue
        list.push({
          id: `del:${c.id}:${del.id}`,
          source: 'campaign_deliverable',
          title: del.title,
          dateStr: del.dueDate.slice(0, 10),
          category: 'entrega',
          color: '#f59e0b',
          subtitle: `${c.title} · ${del.assignee || 'Equipo'} (${del.status})`,
          campaignId: c.id
        })
      }
    }

    // 3. Database tasks with dates inside workspaces
    for (const ws of workspaces) {
      if (ws.isDeleted || !ws.databaseData?.items?.length) continue
      for (const item of ws.databaseData.items) {
        if (!item.date) continue
        list.push({
          id: `dbtask:${ws.id}:${item.id}`,
          source: 'database_task',
          title: item.title,
          dateStr: item.date.slice(0, 10),
          category: 'operacion',
          color: item.status === 'Completado' ? '#10b981' : '#7c3aed',
          subtitle: `Tabla en ${ws.title || 'Nota'} · ${item.status}`,
          description: item.description,
          workspaceId: ws.id
        })
      }
    }

    return list.filter((entry) => sourceFilter === 'all' || entry.source === sourceFilter)
  }, [manualEvents, campaigns, workspaces, sourceFilter])

  const entriesByDate = useMemo(() => {
    const map = new Map<string, UnifiedCalendarEntry[]>()
    for (const entry of unifiedEntries) {
      const bucket = map.get(entry.dateStr) || []
      bucket.push(entry)
      map.set(entry.dateStr, bucket)
    }
    return map
  }, [unifiedEntries])

  const calendarDays = useMemo(() => {
    const year = currentMonth.getFullYear()
    const month = currentMonth.getMonth()
    const firstDayIdx = (new Date(year, month, 1).getDay() + 6) % 7
    const totalDays = new Date(year, month + 1, 0).getDate()
    const cells: Array<{ day: number; dateStr: string; isCurrentMonth: boolean }> = []

    const prevDays = new Date(year, month, 0).getDate()
    for (let i = firstDayIdx - 1; i >= 0; i--) {
      const d = prevDays - i
      const m = month === 0 ? 12 : month
      const y = month === 0 ? year - 1 : year
      cells.push({
        day: d,
        dateStr: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        isCurrentMonth: false
      })
    }
    for (let i = 1; i <= totalDays; i++) {
      cells.push({
        day: i,
        dateStr: `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`,
        isCurrentMonth: true
      })
    }
    const remaining = 42 - cells.length
    for (let i = 1; i <= remaining; i++) {
      const m = month === 11 ? 1 : month + 2
      const y = month === 11 ? year + 1 : year
      cells.push({
        day: i,
        dateStr: `${y}-${String(m).padStart(2, '0')}-${String(i).padStart(2, '0')}`,
        isCurrentMonth: false
      })
    }
    return cells
  }, [currentMonth])

  const selectedDayEntries = entriesByDate.get(selectedDate) || []

  const openNewEventModal = (dateStr = selectedDate) => {
    setEditingEventId(null)
    setDraftTitle('')
    setDraftDate(dateStr)
    setDraftStartTime('10:00')
    setDraftEndTime('11:00')
    setDraftAllDay(false)
    setDraftCategory('operacion')
    setDraftLocation('')
    setDraftDescription('')
    setDraftWorkspaceId('')
    setIsComposerOpen(true)
  }

  const openEditEventModal = (ev: CalendarEventItem) => {
    setEditingEventId(ev.id)
    setDraftTitle(ev.title)
    setDraftDate((ev.startIso || todayStr).slice(0, 10))
    setDraftStartTime(ev.isAllDay ? '10:00' : (ev.startIso || '').slice(11, 16) || '10:00')
    setDraftEndTime(ev.isAllDay ? '11:00' : (ev.endIso || '').slice(11, 16) || '11:00')
    setDraftAllDay(Boolean(ev.isAllDay))
    setDraftCategory(ev.category || 'operacion')
    setDraftLocation(ev.location || '')
    setDraftDescription(ev.description || '')
    setDraftWorkspaceId(ev.workspaceId || '')
    setIsComposerOpen(true)
  }

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!draftTitle.trim()) return
    const meta = CALENDAR_CATEGORY_META[draftCategory] || CALENDAR_CATEGORY_META.operacion
    const startIso = draftAllDay ? `${draftDate}T00:00:00` : `${draftDate}T${draftStartTime || '09:00'}:00`
    const endIso = draftAllDay ? `${draftDate}T23:59:59` : `${draftDate}T${draftEndTime || '10:00'}:00`

    await createOrUpdateCalendarEvent({
      id: editingEventId || `cal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: draftTitle.trim(),
      description: draftDescription.trim(),
      location: draftLocation.trim(),
      startIso,
      endIso,
      isAllDay: draftAllDay,
      category: draftCategory,
      color: meta.color,
      workspaceId: draftWorkspaceId || undefined,
      createdBy: currentMember?.name || 'Equipo'
    })
    setIsComposerOpen(false)
    setSelectedDate(draftDate)
    toast.success(editingEventId ? 'Evento actualizado' : 'Evento programado')
  }

  const handleDeleteEvent = async (id: string) => {
    await deleteCalendarEvent(id)
    setIsComposerOpen(false)
    toast.info('Evento eliminado')
  }

  const handleTestGoogleCalendar = async () => {
    setGcalTesting(true)
    const res = await callGoogleCalendarBridge(gcalConfig, { action: 'ping' })
    setGcalTesting(false)
    if (res.ok) {
      saveGoogleCalendarConfig(gcalConfig)
      toast.success(res.message || 'Conexión activa con Google Calendar')
    } else {
      toast.error(res.error || 'No se pudo conectar con Google Calendar')
    }
  }

  const bgClass = wallpaperHandledByShell
    ? 'bg-[var(--app-bg-primary)]/85 backdrop-blur-md'
    : 'bg-[var(--app-bg-primary)]'

  return (
    <div className={`h-full w-full overflow-y-auto ${bgClass} text-[var(--app-text-primary)]`}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold tracking-tight flex items-center gap-2">
              <CalendarBlank size={20} weight="duotone" className="text-[var(--app-accent)]" />
              <span>Calendario Operativo Unificado</span>
            </h1>
            <p className="text-xs text-[var(--app-text-muted)] mt-0.5">
              Entregables de campañas, fechas de bases de datos, seguimiento comercial y eventos del equipo.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Source filter */}
            <div className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[var(--app-border)] bg-[var(--app-bg-secondary)] text-xs">
              <Funnel size={12} className="text-[var(--app-text-muted)]" />
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value as any)}
                aria-label="Filtrar origen de eventos"
                className="bg-transparent text-xs text-[var(--app-text-primary)] outline-none cursor-pointer"
              >
                <option value="all">Todas las fuentes ({unifiedEntries.length})</option>
                <option value="manual">Eventos del equipo</option>
                <option value="campaign_deliverable">Entregables de campañas</option>
                <option value="campaign_window">Hitos de campañas</option>
                <option value="database_task">Tareas de notas/tablas</option>
              </select>
            </div>

            <button
              type="button"
              onClick={() => setIsGcalOpen(true)}
              className={`h-8 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition ${
                gcalConfig.enabled
                  ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                  : 'border-[var(--app-border)] bg-[var(--app-bg-secondary)] text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)]'
              }`}
              title="Configurar puente con Google Calendar"
            >
              <PlugsConnected size={14} />
              <span className="hidden sm:inline">
                {gcalConfig.enabled ? 'Google Calendar activo' : 'Google Calendar'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => openNewEventModal(selectedDate)}
              className="h-8 px-3 rounded-md bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition"
            >
              <Plus size={14} weight="bold" />
              <span>Nuevo evento</span>
            </button>
          </div>
        </header>

        {/* Main Grid: Month Calendar + Selected Day Agenda */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-4 items-start">
          {/* Month Grid Card */}
          <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-bg-secondary)]/85 overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--app-border)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Mes anterior"
                  onClick={() =>
                    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1))
                  }
                  className="p-1.5 rounded-md border border-[var(--app-border)] hover:bg-[var(--app-hover)] cursor-pointer"
                >
                  <CaretLeft size={14} />
                </button>
                <span className="text-sm font-semibold min-w-[140px] text-center">
                  {MONTH_NAMES[currentMonth.getMonth()]} {currentMonth.getFullYear()}
                </span>
                <button
                  type="button"
                  aria-label="Mes siguiente"
                  onClick={() =>
                    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1))
                  }
                  className="p-1.5 rounded-md border border-[var(--app-border)] hover:bg-[var(--app-hover)] cursor-pointer"
                >
                  <CaretRight size={14} />
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  const now = new Date()
                  setCurrentMonth(now)
                  setSelectedDate(toIsoDate(now))
                }}
                className="px-2.5 py-1 rounded-md border border-[var(--app-border)] text-xs text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] cursor-pointer"
              >
                Hoy
              </button>
            </div>

            <div className="grid grid-cols-7 border-b border-[var(--app-border)] bg-[var(--app-bg-tertiary)]/60 text-center text-[11px] font-semibold text-[var(--app-text-muted)] py-2">
              <span>Lun</span><span>Mar</span><span>Mié</span><span>Jue</span><span>Vie</span><span>Sáb</span><span>Dom</span>
            </div>

            <div className="grid grid-cols-7 divide-x divide-y divide-[var(--app-border)]">
              {calendarDays.map((cell) => {
                const dayEvents = entriesByDate.get(cell.dateStr) || []
                const isToday = cell.dateStr === todayStr
                const isSelected = cell.dateStr === selectedDate
                return (
                  <div
                    key={cell.dateStr}
                    onClick={() => setSelectedDate(cell.dateStr)}
                    onDoubleClick={() => openNewEventModal(cell.dateStr)}
                    className={`min-h-[96px] p-1.5 flex flex-col gap-1 transition cursor-pointer ${
                      cell.isCurrentMonth ? 'bg-transparent' : 'opacity-40 bg-[var(--app-bg-tertiary)]/30'
                    } ${
                      isSelected
                        ? 'ring-1 ring-inset ring-[var(--app-accent)] bg-[var(--app-accent-soft)]/25'
                        : 'hover:bg-[var(--app-hover)]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded ${
                          isToday
                            ? 'bg-[var(--app-accent)] text-white font-semibold'
                            : 'text-[var(--app-text-secondary)]'
                        }`}
                      >
                        {cell.day}
                      </span>
                      {dayEvents.length > 3 && (
                        <span className="text-[10px] text-[var(--app-text-muted)] tabular-nums">
                          +{dayEvents.length - 3}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col gap-1 overflow-hidden">
                      {dayEvents.slice(0, 3).map((ev) => (
                        <div
                          key={ev.id}
                          style={{
                            borderLeftColor: ev.color,
                            backgroundColor: `${ev.color}18`
                          }}
                          className="border-l-2 px-1.5 py-0.5 rounded-r text-[10px] font-medium truncate text-[var(--app-text-primary)]"
                          title={`${ev.title}${ev.subtitle ? ` — ${ev.subtitle}` : ''}`}
                        >
                          {ev.title}
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Right Panel: Selected Day Agenda */}
          <aside className="rounded-xl border border-[var(--app-border)] bg-[var(--app-bg-secondary)]/85 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--app-border)]">
              <div>
                <p className="text-[11px] uppercase tracking-wider font-semibold text-[var(--app-text-muted)]">
                  Agenda del día
                </p>
                <p className="text-sm font-semibold tabular-nums">{selectedDate}</p>
              </div>
              <button
                type="button"
                onClick={() => openNewEventModal(selectedDate)}
                className="p-1.5 rounded-md bg-[var(--app-accent-soft)] text-[var(--app-accent)] hover:opacity-90 cursor-pointer"
                title="Añadir evento este día"
                aria-label="Añadir evento este día"
              >
                <Plus size={14} weight="bold" />
              </button>
            </div>

            {selectedDayEntries.length === 0 ? (
              <div className="py-10 text-center space-y-2 text-[var(--app-text-muted)]">
                <CalendarBlank size={24} className="mx-auto opacity-45" />
                <p className="text-xs">Sin actividades programadas para este día.</p>
                <button
                  type="button"
                  onClick={() => openNewEventModal(selectedDate)}
                  className="text-xs font-medium text-[var(--app-accent)] hover:underline cursor-pointer"
                >
                  Programar evento
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {selectedDayEntries.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-lg border border-[var(--app-border)] bg-[var(--app-bg-primary)] p-3 space-y-1.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: entry.color }}
                        />
                        <span className="font-semibold truncate">{entry.title}</span>
                      </div>
                      {entry.manualEvent && (
                        <button
                          type="button"
                          onClick={() => openEditEventModal(entry.manualEvent!)}
                          className="text-[11px] text-[var(--app-accent)] hover:underline cursor-pointer shrink-0"
                        >
                          Editar
                        </button>
                      )}
                    </div>

                    {entry.subtitle && (
                      <p className="text-[11px] text-[var(--app-text-muted)]">{entry.subtitle}</p>
                    )}

                    {(entry.timeLabel || entry.location) && (
                      <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-[var(--app-text-secondary)]">
                        {entry.timeLabel && (
                          <span className="inline-flex items-center gap-1 tabular-nums">
                            <Clock size={12} />
                            {entry.timeLabel}
                          </span>
                        )}
                        {entry.location && (
                          <span className="inline-flex items-center gap-1 truncate">
                            <MapPin size={12} />
                            {entry.location}
                          </span>
                        )}
                      </div>
                    )}

                    {entry.description && (
                      <p className="text-[11px] text-[var(--app-text-secondary)] line-clamp-2">
                        {entry.description}
                      </p>
                    )}

                    {(entry.workspaceId || entry.campaignId) && (
                      <div className="pt-1 flex items-center gap-2">
                        {entry.workspaceId && (
                          <button
                            type="button"
                            onClick={() => onOpenWorkspace(entry.workspaceId!)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--app-accent)] hover:underline cursor-pointer"
                          >
                            <FileText size={12} />
                            Abrir nota
                          </button>
                        )}
                        {entry.campaignId && onOpenMarketing && (
                          <button
                            type="button"
                            onClick={onOpenMarketing}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-500 hover:underline cursor-pointer"
                          >
                            <Megaphone size={12} />
                            Ver campaña
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </aside>
        </div>
      </div>

      {/* Create / Edit Manual Event Modal */}
      {isComposerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsComposerOpen(false)}
        >
          <form
            onSubmit={handleSaveEvent}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)] shadow-2xl p-5 space-y-3.5 text-xs"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">
                {editingEventId ? 'Editar evento' : 'Nuevo evento operativo'}
              </h2>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={() => setIsComposerOpen(false)}
                className="p-1 rounded-md text-[var(--app-text-muted)] hover:bg-[var(--app-hover)] cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-[var(--app-text-muted)]">Título</label>
              <input
                type="text"
                required
                autoFocus
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="Ej. Llamada dueño Miramar · Revisión campaña"
                className="w-full h-9 px-3 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-secondary)] text-[var(--app-text-primary)] outline-none focus:border-[var(--app-accent)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] text-[var(--app-text-muted)]">Fecha</label>
                <input
                  type="date"
                  required
                  value={draftDate}
                  onChange={(e) => setDraftDate(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-md border border-[var(--app-border)] bg-[var(--app-bg-secondary)] font-mono outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-[var(--app-text-muted)]">Categoría</label>
                <select
                  value={draftCategory}
                  onChange={(e) => setDraftCategory(e.target.value as CalendarEventCategory)}
                  className="w-full h-9 px-2.5 rounded-md border border-[var(--app-border)] bg-[var(--app-bg-secondary)] outline-none"
                >
                  {(Object.keys(CALENDAR_CATEGORY_META) as CalendarEventCategory[]).map((k) => (
                    <option key={k} value={k}>
                      {CALENDAR_CATEGORY_META[k].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftAllDay}
                  onChange={(e) => setDraftAllDay(e.target.checked)}
                  className="accent-[var(--app-accent)]"
                />
                <span>Todo el día</span>
              </label>
              {!draftAllDay && (
                <div className="flex items-center gap-1.5">
                  <input
                    type="time"
                    value={draftStartTime}
                    onChange={(e) => setDraftStartTime(e.target.value)}
                    className="h-8 px-2 rounded-md border border-[var(--app-border)] bg-[var(--app-bg-secondary)] font-mono"
                  />
                  <span>—</span>
                  <input
                    type="time"
                    value={draftEndTime}
                    onChange={(e) => setDraftEndTime(e.target.value)}
                    className="h-8 px-2 rounded-md border border-[var(--app-border)] bg-[var(--app-bg-secondary)] font-mono"
                  />
                </div>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-[var(--app-text-muted)]">Vincular nota (opcional)</label>
              <select
                value={draftWorkspaceId}
                onChange={(e) => setDraftWorkspaceId(e.target.value)}
                className="w-full h-9 px-2.5 rounded-md border border-[var(--app-border)] bg-[var(--app-bg-secondary)] outline-none"
              >
                <option value="">Ninguna</option>
                {workspaces
                  .filter((w) => !w.isDeleted)
                  .slice(0, 60)
                  .map((ws) => (
                    <option key={ws.id} value={ws.id}>
                      {ws.title || 'Sin título'}
                    </option>
                  ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-[var(--app-text-muted)]">Ubicación o enlace</label>
              <input
                type="text"
                value={draftLocation}
                onChange={(e) => setDraftLocation(e.target.value)}
                placeholder="Google Meet, Vedado, WhatsApp..."
                className="w-full h-8 px-3 rounded-md border border-[var(--app-border)] bg-[var(--app-bg-secondary)] outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-[var(--app-text-muted)]">Notas</label>
              <textarea
                rows={2}
                value={draftDescription}
                onChange={(e) => setDraftDescription(e.target.value)}
                placeholder="Detalles del seguimiento..."
                className="w-full p-2.5 rounded-md border border-[var(--app-border)] bg-[var(--app-bg-secondary)] outline-none resize-none"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              {editingEventId ? (
                <button
                  type="button"
                  onClick={() => handleDeleteEvent(editingEventId)}
                  className="px-2.5 py-1.5 rounded-md text-rose-500 hover:bg-rose-500/10 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash size={13} />
                  <span>Eliminar</span>
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsComposerOpen(false)}
                  className="px-3 py-1.5 rounded-md border border-[var(--app-border)] text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-md bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <Check size={13} weight="bold" />
                  <span>Guardar</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Google Calendar Apps Script Bridge Modal */}
      {isGcalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsGcalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)] shadow-2xl p-5 space-y-3.5 text-xs"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Gear size={16} className="text-[var(--app-accent)]" />
                <h2 className="text-sm font-semibold">Puente Google Calendar</h2>
              </div>
              <button
                type="button"
                aria-label="Cerrar"
                onClick={() => setIsGcalOpen(false)}
                className="p-1 rounded-md text-[var(--app-text-muted)] hover:bg-[var(--app-hover)] cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>

            <p className="text-[11px] text-[var(--app-text-muted)]">
              Conecta la URL de tu despliegue de{' '}
              <code className="px-1 py-0.5 rounded bg-[var(--app-bg-secondary)]">
                docs/google-apps-script-calendar-sync.gs
              </code>{' '}
              para reflejar tus eventos en Google Calendar automáticamente.
            </p>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={gcalConfig.enabled}
                onChange={(e) => setGcalConfig({ ...gcalConfig, enabled: e.target.checked })}
                className="accent-[var(--app-accent)]"
              />
              <span className="font-medium">Activar sincronización con Google Calendar</span>
            </label>

            <div className="space-y-1">
              <label className="text-[11px] text-[var(--app-text-muted)]">URL de la Web App (Apps Script)</label>
              <input
                type="url"
                value={gcalConfig.webhookUrl}
                onChange={(e) => setGcalConfig({ ...gcalConfig, webhookUrl: e.target.value })}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="w-full h-9 px-3 rounded-md border border-[var(--app-border)] bg-[var(--app-bg-secondary)] outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-[var(--app-text-muted)]">Token secreto</label>
              <input
                type="password"
                value={gcalConfig.secretToken}
                onChange={(e) => setGcalConfig({ ...gcalConfig, secretToken: e.target.value })}
                placeholder="SECRET_TOKEN configurado en el script"
                className="w-full h-9 px-3 rounded-md border border-[var(--app-border)] bg-[var(--app-bg-secondary)] outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-[var(--app-text-muted)]">ID de calendario (opcional, vacío = principal)</label>
              <input
                type="text"
                value={gcalConfig.googleCalendarId}
                onChange={(e) => setGcalConfig({ ...gcalConfig, googleCalendarId: e.target.value })}
                placeholder="equipo@estudioseven.com"
                className="w-full h-9 px-3 rounded-md border border-[var(--app-border)] bg-[var(--app-bg-secondary)] outline-none"
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={gcalTesting}
                onClick={handleTestGoogleCalendar}
                className="px-3 py-1.5 rounded-md border border-[var(--app-border-strong)] hover:bg-[var(--app-hover)] font-medium cursor-pointer disabled:opacity-50"
              >
                {gcalTesting ? 'Probando...' : 'Probar conexión'}
              </button>
              <button
                type="button"
                onClick={() => {
                  saveGoogleCalendarConfig(gcalConfig)
                  setIsGcalOpen(false)
                  toast.success('Configuración guardada')
                }}
                className="px-3.5 py-1.5 rounded-md bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white font-medium cursor-pointer"
              >
                Guardar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
