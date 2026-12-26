import React, { useState, useMemo } from 'react'
import {
  Plus,
  Trash,
  CalendarBlank,
  CaretLeft,
  CaretRight,
  MagnifyingGlass,
  CheckCircle,
  Circle,
  X,
  Funnel,
  ArrowsDownUp,
  ArrowUp,
  ArrowDown,
  Columns,
  Function as FunctionIcon,
  ArrowSquareOut,
  LinkSimple
} from '@phosphor-icons/react'
import type {
  NotionDatabaseColumn,
  NotionDatabaseColumnType,
  NotionDatabaseData,
  NotionDatabaseFilter,
  NotionDatabaseItem,
  NotionDatabaseViewType,
  WorkspaceItem
} from '../../db'
import {
  COLUMN_TYPE_META,
  computeColumnSummary,
  evaluateDatabaseFormula,
  filterAndSortDatabaseItems,
  formatColumnValue,
  slugifyColumnKey
} from '../../lib/databaseEngine'
import { loadMarketingCampaigns } from '../../lib/marketingCampaigns'
import { toSafeExternalUrl } from '../../lib/securityUtils'
import {
  NotionTableIcon,
  NotionBoardIcon,
  NotionListIcon,
  NotionTimelineIcon,
  NotionCalendarIcon,
  NotionGalleryIcon
} from './NotionIcons'

const VIEW_OPTIONS: Array<{
  id: NotionDatabaseViewType
  label: string
  desc: string
  Icon: React.FC<{ className?: string; size?: number }>
}> = [
  { id: 'table', label: 'Tabla', desc: 'Vista tabular con columnas dinámicas y fórmulas', Icon: NotionTableIcon },
  { id: 'board', label: 'Tablero', desc: 'Tablero Kanban agrupado por estados', Icon: NotionBoardIcon },
  { id: 'list', label: 'Lista', desc: 'Lista limpia y rápida de tareas', Icon: NotionListIcon },
  { id: 'timeline', label: 'Cronograma', desc: 'Cronograma horizontal por fechas', Icon: NotionTimelineIcon },
  { id: 'calendar', label: 'Calendario', desc: 'Calendario mensual interactivo', Icon: NotionCalendarIcon },
  { id: 'gallery', label: 'Galería', desc: 'Mosaico visual de tarjetas', Icon: NotionGalleryIcon }
]

const STATUS_CONFIG: Record<string, { label: string; bg: string; text: string; dot: string }> = {
  'Sin empezar': {
    label: 'Sin empezar',
    bg: 'bg-zinc-500/12 text-[var(--app-text-secondary)] border border-[var(--app-border)]',
    text: 'text-[var(--app-text-secondary)]',
    dot: 'bg-zinc-400'
  },
  'En progreso': {
    label: 'En progreso',
    bg: 'bg-sky-500/12 text-sky-600 dark:text-sky-300 border border-sky-500/25',
    text: 'text-sky-600 dark:text-sky-300',
    dot: 'bg-sky-500'
  },
  'En revisión': {
    label: 'En revisión',
    bg: 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/25',
    text: 'text-amber-600 dark:text-amber-300',
    dot: 'bg-amber-500'
  },
  Completado: {
    label: 'Completado',
    bg: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25',
    text: 'text-emerald-600 dark:text-emerald-300',
    dot: 'bg-emerald-500'
  }
}

const PRIORITY_CONFIG: Record<string, { label: string; badge: string }> = {
  Baja: { label: 'Baja', badge: 'bg-zinc-500/12 text-[var(--app-text-secondary)]' },
  Media: { label: 'Media', badge: 'bg-sky-500/12 text-sky-700 dark:text-sky-300' },
  Alta: { label: 'Alta', badge: 'bg-amber-500/12 text-amber-700 dark:text-amber-300' },
  Urgente: { label: 'Urgente', badge: 'bg-rose-500/12 text-rose-700 dark:text-rose-300' }
}

const FILTER_OPERATORS: Array<{ value: NotionDatabaseFilter['operator']; label: string }> = [
  { value: 'contains', label: 'contiene' },
  { value: 'equals', label: 'es igual a' },
  { value: 'not_equals', label: 'no es igual a' },
  { value: 'gt', label: 'mayor que' },
  { value: 'lt', label: 'menor que' },
  { value: 'is_not_empty', label: 'no está vacío' },
  { value: 'is_empty', label: 'está vacío' },
  { value: 'is_checked', label: 'marcado' }
]

interface NotionDatabaseViewProps {
  data: NotionDatabaseData
  onChange: (newData: NotionDatabaseData) => void
  onClose?: () => void
  allWorkspaces?: WorkspaceItem[]
  onNavigateWorkspace?: (workspaceId: string) => void
}

export const NotionDatabaseView: React.FC<NotionDatabaseViewProps> = ({
  data,
  onChange,
  onClose,
  allWorkspaces = [],
  onNavigateWorkspace
}) => {
  const [searchQuery, setSearchQuery] = useState('')
  const [isAddViewOpen, setIsAddViewOpen] = useState(false)
  const [isAddColOpen, setIsAddColOpen] = useState(false)
  const [showFiltersBar, setShowFiltersBar] = useState(false)
  const [editingItemId, setEditingItemId] = useState<string | null>(null)
  const [currentMonthDate, setCurrentMonthDate] = useState(() => new Date())
  const [todayDateStr] = useState(() => new Date().toISOString().split('T')[0])

  // New Column Form State
  const [newColName, setNewColName] = useState('')
  const [newColType, setNewColType] = useState<NotionDatabaseColumnType>('text')
  const [newColOptions, setNewColOptions] = useState('')
  const [newColFormula, setNewColFormula] = useState('')
  const [newColRelationTarget, setNewColRelationTarget] = useState<'workspace' | 'campaign'>('workspace')

  const activeView = data.activeView || 'table'
  const columns = useMemo(() => data.columns || [], [data.columns])
  const filters = useMemo(() => data.filters || [], [data.filters])
  const sortBy = data.sortBy || null

  const relationCampaigns = useMemo(() => loadMarketingCampaigns(), [])
  const relationWorkspaces = useMemo(
    () => allWorkspaces.filter((w) => !w.isDeleted),
    [allWorkspaces]
  )

  const filteredItems = useMemo(
    () =>
      filterAndSortDatabaseItems(data.items, {
        searchQuery,
        filters,
        sortBy,
        columns
      }),
    [data.items, searchQuery, filters, sortBy, columns]
  )

  const handleSelectView = (viewType: NotionDatabaseViewType) => {
    onChange({ ...data, activeView: viewType })
  }

  const handleToggleSort = (field: string) => {
    if (!sortBy || sortBy.field !== field) {
      onChange({ ...data, sortBy: { field, direction: 'asc' } })
    } else if (sortBy.direction === 'asc') {
      onChange({ ...data, sortBy: { field, direction: 'desc' } })
    } else {
      onChange({ ...data, sortBy: null })
    }
  }

  const handleAddFilter = () => {
    const nextFilter: NotionDatabaseFilter = {
      id: `flt-${Date.now()}`,
      field: 'status',
      operator: 'contains',
      value: ''
    }
    onChange({ ...data, filters: [...filters, nextFilter] })
    setShowFiltersBar(true)
  }

  const handleUpdateFilter = (id: string, patch: Partial<NotionDatabaseFilter>) => {
    onChange({
      ...data,
      filters: filters.map((f) => (f.id === id ? { ...f, ...patch } : f))
    })
  }

  const handleRemoveFilter = (id: string) => {
    onChange({ ...data, filters: filters.filter((f) => f.id !== id) })
  }

  const handleCreateColumn = (e: React.FormEvent) => {
    e.preventDefault()
    const cleanName = newColName.trim()
    if (!cleanName) return
    const slug = slugifyColumnKey(cleanName) || `col_${Date.now()}`
    const id = columns.some((c) => c.id === slug) ? `${slug}_${Date.now().toString(36)}` : slug
    const col: NotionDatabaseColumn = {
      id,
      name: cleanName,
      type: newColType,
      currency: newColType === 'currency' ? '$' : undefined,
      options:
        newColType === 'select' || newColType === 'multi_select'
          ? newColOptions
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
      relationTarget: newColType === 'relation' ? newColRelationTarget : undefined,
      formula: newColType === 'formula' ? newColFormula.trim() : undefined
    }
    onChange({ ...data, columns: [...columns, col] })
    setNewColName('')
    setNewColOptions('')
    setNewColFormula('')
    setNewColType('text')
    setIsAddColOpen(false)
  }

  const handleDeleteColumn = (colId: string) => {
    onChange({
      ...data,
      columns: columns.filter((c) => c.id !== colId),
      filters: filters.filter((f) => f.field !== colId),
      sortBy: sortBy?.field === colId ? null : sortBy
    })
  }

  const handleAddItem = (partial?: Partial<NotionDatabaseItem>) => {
    const today = new Date().toISOString().split('T')[0]
    const covers = [
      'from-slate-600 to-zinc-700',
      'from-sky-600 to-indigo-700',
      'from-emerald-600 to-teal-700',
      'from-amber-600 to-orange-700',
      'from-stone-600 to-neutral-700'
    ]
    const randomGrad = covers[data.items.length % covers.length]
    const newItem: NotionDatabaseItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: partial?.title || 'Nuevo elemento',
      status: partial?.status || 'Sin empezar',
      priority: partial?.priority || 'Media',
      date: partial?.date || today,
      endDate: partial?.endDate || today,
      tags: partial?.tags || ['Tarea'],
      assignee: partial?.assignee || 'Equipo',
      coverColor: randomGrad,
      description: partial?.description || '',
      completed: false,
      customValues: partial?.customValues || {}
    }
    onChange({ ...data, items: [newItem, ...data.items] })
    setEditingItemId(newItem.id)
  }

  const handleUpdateItem = (id: string, updates: Partial<NotionDatabaseItem>) => {
    onChange({
      ...data,
      items: data.items.map((item) => (item.id === id ? { ...item, ...updates } : item))
    })
  }

  const handleUpdateCustomValue = (itemId: string, colId: string, value: any) => {
    onChange({
      ...data,
      items: data.items.map((item) =>
        item.id === itemId
          ? {
              ...item,
              customValues: {
                ...(item.customValues || {}),
                [colId]: value
              }
            }
          : item
      )
    })
  }

  const handleDeleteItem = (id: string) => {
    onChange({ ...data, items: data.items.filter((item) => item.id !== id) })
  }

  const renderCustomCell = (item: NotionDatabaseItem, col: NotionDatabaseColumn) => {
    const val = item.customValues?.[col.id]

    if (col.type === 'formula') {
      const computed = evaluateDatabaseFormula(col.formula || '', item, columns, new Set([col.id]))
      return (
        <span
          className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--app-accent)] tabular-nums"
          title={`Fórmula: ${col.formula || '(vacía)'}`}
        >
          <FunctionIcon size={11} />
          {formatColumnValue(col, computed) || '—'}
        </span>
      )
    }

    if (col.type === 'checkbox') {
      return (
        <input
          type="checkbox"
          checked={Boolean(val)}
          onChange={(e) => handleUpdateCustomValue(item.id, col.id, e.target.checked)}
          className="w-3.5 h-3.5 rounded accent-[var(--app-accent)] cursor-pointer"
        />
      )
    }

    if (col.type === 'select') {
      const opts = col.options && col.options.length > 0 ? col.options : ['Opción A', 'Opción B', 'Opción C']
      return (
        <select
          value={String(val || '')}
          onChange={(e) => handleUpdateCustomValue(item.id, col.id, e.target.value)}
          className="w-full max-w-[140px] bg-[var(--app-bg-tertiary)] text-[var(--app-text-primary)] text-[11px] rounded-md px-1.5 py-0.5 border border-[var(--app-border)] outline-none cursor-pointer"
        >
          <option value="">—</option>
          {opts.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      )
    }

    if (col.type === 'relation') {
      const target = col.relationTarget || 'workspace'
      const currentVal = String(val || '')
      return (
        <div className="flex items-center gap-1">
          <select
            value={currentVal}
            onChange={(e) => handleUpdateCustomValue(item.id, col.id, e.target.value)}
            className="max-w-[140px] bg-[var(--app-bg-tertiary)] text-[var(--app-text-primary)] text-[11px] rounded-md px-1.5 py-0.5 border border-[var(--app-border)] outline-none cursor-pointer truncate"
          >
            <option value="">Sin vínculo</option>
            {target === 'workspace'
              ? relationWorkspaces.slice(0, 60).map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {ws.title || 'Sin título'}
                  </option>
                ))
              : relationCampaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))}
          </select>
          {currentVal && (
            <button
              type="button"
              onClick={() => {
                if (target === 'workspace' && onNavigateWorkspace) {
                  onNavigateWorkspace(currentVal)
                } else if (target === 'campaign') {
                  window.dispatchEvent(
                    new CustomEvent('seven-note-navigate-workspace', {
                      detail: { viewType: 'marketing', title: 'Campañas' }
                    })
                  )
                }
              }}
              aria-label="Abrir elemento vinculado"
              className="p-1 rounded text-[var(--app-text-muted)] hover:text-[var(--app-accent)] cursor-pointer"
              title="Abrir vínculo"
            >
              <LinkSimple size={12} />
            </button>
          )}
        </div>
      )
    }

    if (col.type === 'url') {
      const safe = toSafeExternalUrl(String(val || ''), { defaultHttps: true })
      return (
        <div className="flex items-center gap-1 min-w-[110px]">
          <input
            type="text"
            value={String(val || '')}
            onChange={(e) => handleUpdateCustomValue(item.id, col.id, e.target.value)}
            placeholder="https://..."
            className="w-full bg-transparent border-none outline-none text-[11px] text-[var(--app-text-secondary)] truncate"
          />
          {safe && (
            <a
              href={safe}
              target="_blank"
              rel="noopener noreferrer"
              className="p-0.5 text-[var(--app-accent)] hover:opacity-80 shrink-0"
              title={safe}
            >
              <ArrowSquareOut size={12} />
            </a>
          )}
        </div>
      )
    }

    if (col.type === 'date') {
      return (
        <input
          type="date"
          value={String(val || '')}
          onChange={(e) => handleUpdateCustomValue(item.id, col.id, e.target.value)}
          className="bg-transparent border-none outline-none text-[11px] font-mono text-[var(--app-text-secondary)] cursor-pointer"
        />
      )
    }

    if (col.type === 'number' || col.type === 'currency' || col.type === 'percent') {
      return (
        <div className="flex items-center gap-1">
          {col.type === 'currency' && (
            <span className="text-[11px] text-[var(--app-text-muted)]">{col.currency || '$'}</span>
          )}
          <input
            type="number"
            step="any"
            value={val ?? ''}
            onChange={(e) =>
              handleUpdateCustomValue(
                item.id,
                col.id,
                e.target.value === '' ? '' : Number(e.target.value)
              )
            }
            placeholder="0"
            className="w-20 bg-transparent border-none outline-none text-xs tabular-nums text-[var(--app-text-primary)]"
          />
          {col.type === 'percent' && (
            <span className="text-[11px] text-[var(--app-text-muted)]">%</span>
          )}
        </div>
      )
    }

    return (
      <input
        type="text"
        value={Array.isArray(val) ? val.join(', ') : String(val || '')}
        onChange={(e) =>
          handleUpdateCustomValue(
            item.id,
            col.id,
            col.type === 'multi_select'
              ? e.target.value
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean)
              : e.target.value
          )
        }
        placeholder="—"
        className="w-full min-w-[90px] bg-transparent border-none outline-none text-xs text-[var(--app-text-secondary)]"
      />
    )
  }

  const calendarDays = useMemo(() => {
    const year = currentMonthDate.getFullYear()
    const month = currentMonthDate.getMonth()
    const firstDayIndex = (new Date(year, month, 1).getDay() + 6) % 7
    const totalDays = new Date(year, month + 1, 0).getDate()
    const days: Array<{ day: number; dateStr: string; isCurrentMonth: boolean }> = []

    const prevMonthDays = new Date(year, month, 0).getDate()
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const d = prevMonthDays - i
      const m = month === 0 ? 12 : month
      const y = month === 0 ? year - 1 : year
      days.push({
        day: d,
        dateStr: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
        isCurrentMonth: false
      })
    }
    for (let i = 1; i <= totalDays; i++) {
      days.push({
        day: i,
        dateStr: `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`,
        isCurrentMonth: true
      })
    }
    const remaining = 42 - days.length
    for (let i = 1; i <= remaining; i++) {
      const m = month === 11 ? 1 : month + 2
      const y = month === 11 ? year + 1 : year
      days.push({
        day: i,
        dateStr: `${y}-${String(m).padStart(2, '0')}-${String(i).padStart(2, '0')}`,
        isCurrentMonth: false
      })
    }
    return days
  }, [currentMonthDate])

  const monthNames = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ]

  const allFieldChoices = [
    { id: 'title', label: 'Nombre' },
    { id: 'status', label: 'Estado' },
    { id: 'priority', label: 'Prioridad' },
    { id: 'date', label: 'Fecha' },
    { id: 'assignee', label: 'Responsable' },
    ...columns.map((c) => ({ id: c.id, label: c.name }))
  ]

  const renderSortButton = (field: string, label: string) => {
    const active = sortBy?.field === field
    return (
      <button
        type="button"
        onClick={() => handleToggleSort(field)}
        className="inline-flex items-center gap-1 hover:text-[var(--app-text-primary)] cursor-pointer transition"
      >
        <span>{label}</span>
        {active ? (
          sortBy.direction === 'asc' ? (
            <ArrowUp size={11} className="text-[var(--app-accent)]" />
          ) : (
            <ArrowDown size={11} className="text-[var(--app-accent)]" />
          )
        ) : (
          <ArrowsDownUp size={11} className="opacity-40" />
        )}
      </button>
    )
  }

  return (
    <div className="my-6 rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-bg-secondary)]/85 overflow-hidden transition select-none">
      {/* Top Navigation & View Bar */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--app-border)] bg-[var(--app-bg-tertiary)]/70 flex-wrap gap-2">
        <div className="flex items-center gap-1 overflow-x-auto custom-scrollbar py-0.5">
          {VIEW_OPTIONS.map((opt) => {
            const isActive = activeView === opt.id
            const Icon = opt.Icon
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handleSelectView(opt.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition cursor-pointer shrink-0 ${
                  isActive
                    ? 'bg-[var(--app-accent)] text-white font-semibold'
                    : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
                }`}
              >
                <Icon className={isActive ? 'text-white' : 'text-[var(--app-text-muted)]'} size={14} />
                <span>{opt.label}</span>
              </button>
            )
          })}

          <div className="relative">
            <button
              type="button"
              onClick={() => setIsAddViewOpen((prev) => !prev)}
              aria-label="Cambiar vista de base de datos"
              className="p-1.5 rounded-md text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition cursor-pointer ml-0.5"
              title="Cambiar vista"
            >
              <Plus size={14} />
            </button>
            {isAddViewOpen && (
              <div
                className="absolute left-0 top-full mt-1.5 z-50 min-w-[180px] bg-[var(--app-bg-overlay)] border border-[var(--app-border-strong)] rounded-xl shadow-xl p-1 flex flex-col gap-0.5"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-2 py-1 text-[10px] font-semibold text-[var(--app-text-muted)] uppercase tracking-wider">
                  Vistas disponibles
                </div>
                {VIEW_OPTIONS.map((opt) => {
                  const Icon = opt.Icon
                  const isCurrent = activeView === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        handleSelectView(opt.id)
                        setIsAddViewOpen(false)
                      }}
                      className={`flex items-center gap-2 px-2 py-1.5 rounded-md text-xs font-medium transition cursor-pointer text-left w-full ${
                        isCurrent
                          ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                          : 'text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
                      }`}
                    >
                      <Icon size={14} />
                      <span className="flex-1 truncate">{opt.label}</span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Controls: Filter, Columns, Search, New Item */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => (filters.length === 0 ? handleAddFilter() : setShowFiltersBar((v) => !v))}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border transition cursor-pointer ${
              filters.length > 0
                ? 'border-[var(--app-accent)]/40 bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                : 'border-[var(--app-border)] text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)]'
            }`}
            title="Filtrar filas"
          >
            <Funnel size={12} />
            <span>Filtros{filters.length > 0 ? ` (${filters.length})` : ''}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsAddColOpen((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium border border-[var(--app-border)] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
            title="Añadir columna tipada (moneda, URL, relación, fórmula...)"
          >
            <Columns size={12} />
            <span className="hidden sm:inline">+ Propiedad</span>
          </button>

          <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-[var(--app-bg-primary)] border border-[var(--app-border)] text-xs">
            <MagnifyingGlass size={12} className="text-[var(--app-text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar..."
              className="w-20 sm:w-28 bg-transparent border-none outline-none text-xs text-[var(--app-text-primary)] placeholder:text-[var(--app-text-muted)]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Limpiar búsqueda"
                onClick={() => setSearchQuery('')}
                className="text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] cursor-pointer"
              >
                <X size={11} />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleAddItem()}
            className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-xs font-medium transition cursor-pointer"
          >
            <Plus size={13} weight="bold" />
            <span className="hidden sm:inline">Nuevo</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Minimizar base de datos"
              className="p-1 rounded-md text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
              title="Minimizar base de datos"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Add Dynamic Column Drawer */}
      {isAddColOpen && (
        <form
          onSubmit={handleCreateColumn}
          className="px-3.5 py-3 border-b border-[var(--app-border)] bg-[var(--app-bg-primary)] flex flex-wrap items-end gap-2.5 text-xs"
        >
          <div className="flex flex-col gap-1 min-w-[150px] flex-1">
            <label className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
              Nombre de columna
            </label>
            <input
              type="text"
              required
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              placeholder="Ej. Tarifa USD, URL Airbnb, Margen..."
              className="h-8 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-secondary)] text-[var(--app-text-primary)] outline-none focus:border-[var(--app-accent)]"
            />
          </div>

          <div className="flex flex-col gap-1 min-w-[155px]">
            <label className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
              Tipo de propiedad
            </label>
            <select
              value={newColType}
              onChange={(e) => setNewColType(e.target.value as NotionDatabaseColumnType)}
              className="h-8 px-2 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-secondary)] text-[var(--app-text-primary)] outline-none"
            >
              {(Object.keys(COLUMN_TYPE_META) as NotionDatabaseColumnType[]).map((typeKey) => (
                <option key={typeKey} value={typeKey}>
                  {COLUMN_TYPE_META[typeKey].label}
                </option>
              ))}
            </select>
          </div>

          {(newColType === 'select' || newColType === 'multi_select') && (
            <div className="flex flex-col gap-1 min-w-[180px] flex-1">
              <label className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                Opciones (separadas por coma)
              </label>
              <input
                type="text"
                value={newColOptions}
                onChange={(e) => setNewColOptions(e.target.value)}
                placeholder="Vía A, Vía B, Descartado"
                className="h-8 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-secondary)] text-[var(--app-text-primary)] outline-none"
              />
            </div>
          )}

          {newColType === 'relation' && (
            <div className="flex flex-col gap-1 min-w-[150px]">
              <label className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                Conectar con
              </label>
              <select
                value={newColRelationTarget}
                onChange={(e) => setNewColRelationTarget(e.target.value as 'workspace' | 'campaign')}
                className="h-8 px-2 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-secondary)] text-[var(--app-text-primary)] outline-none"
              >
                <option value="workspace">Notas / Documentos</option>
                <option value="campaign">Campañas de Marketing</option>
              </select>
            </div>
          )}

          {newColType === 'formula' && (
            <div className="flex flex-col gap-1 min-w-[220px] flex-1">
              <label className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                Expresión (ej. presupuesto * avance / 100)
              </label>
              <input
                type="text"
                value={newColFormula}
                onChange={(e) => setNewColFormula(e.target.value)}
                placeholder="ROUND(presupuesto * 0.2, 2)"
                className="h-8 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-secondary)] font-mono text-[11px] text-[var(--app-text-primary)] outline-none"
              />
            </div>
          )}

          <div className="flex items-center gap-1.5">
            <button
              type="submit"
              className="h-8 px-3 rounded-md bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white font-medium cursor-pointer"
            >
              Añadir
            </button>
            <button
              type="button"
              onClick={() => setIsAddColOpen(false)}
              className="h-8 px-2.5 rounded-md border border-[var(--app-border)] text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {/* Active Filters Bar */}
      {(showFiltersBar || filters.length > 0) && (
        <div className="px-3.5 py-2 border-b border-[var(--app-border)] bg-[var(--app-bg-primary)]/60 flex flex-wrap items-center gap-2 text-xs">
          {filters.map((flt) => (
            <div
              key={flt.id}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-secondary)]"
            >
              <select
                value={flt.field}
                onChange={(e) => handleUpdateFilter(flt.id, { field: e.target.value })}
                className="bg-transparent text-[11px] font-medium text-[var(--app-text-primary)] outline-none cursor-pointer"
              >
                {allFieldChoices.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
              <select
                value={flt.operator}
                onChange={(e) =>
                  handleUpdateFilter(flt.id, {
                    operator: e.target.value as NotionDatabaseFilter['operator']
                  })
                }
                className="bg-transparent text-[11px] text-[var(--app-text-muted)] outline-none cursor-pointer"
              >
                {FILTER_OPERATORS.map((op) => (
                  <option key={op.value} value={op.value}>
                    {op.label}
                  </option>
                ))}
              </select>
              {!['is_empty', 'is_not_empty', 'is_checked'].includes(flt.operator) && (
                <input
                  type="text"
                  value={flt.value || ''}
                  onChange={(e) => handleUpdateFilter(flt.id, { value: e.target.value })}
                  placeholder="valor..."
                  className="w-20 bg-transparent border-b border-[var(--app-border)] text-[11px] text-[var(--app-text-primary)] outline-none"
                />
              )}
              <button
                type="button"
                aria-label="Eliminar filtro"
                onClick={() => handleRemoveFilter(flt.id)}
                className="text-[var(--app-text-muted)] hover:text-rose-500 cursor-pointer"
              >
                <X size={11} />
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={handleAddFilter}
            className="text-[11px] font-medium text-[var(--app-accent)] hover:underline cursor-pointer inline-flex items-center gap-1"
          >
            <Plus size={11} />
            Añadir filtro
          </button>
        </div>
      )}

      {/* VIEW CONTENT */}
      <div className="p-3.5 overflow-x-auto">
        {/* 1. TABLE VIEW */}
        {activeView === 'table' && (
          <div className="w-full">
            <div className="border border-[var(--app-border)] rounded-lg overflow-x-auto bg-[var(--app-bg-primary)]">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--app-border)] bg-[var(--app-bg-tertiary)]/60 text-[var(--app-text-muted)] font-semibold">
                    <th className="py-2 px-2.5 w-8">#</th>
                    <th className="py-2 px-2.5 min-w-[190px]">{renderSortButton('title', 'Nombre')}</th>
                    <th className="py-2 px-2.5 min-w-[125px]">{renderSortButton('status', 'Estado')}</th>
                    <th className="py-2 px-2.5 min-w-[110px]">{renderSortButton('date', 'Fecha')}</th>
                    <th className="py-2 px-2.5 min-w-[95px]">{renderSortButton('priority', 'Prioridad')}</th>
                    <th className="py-2 px-2.5 min-w-[110px]">{renderSortButton('assignee', 'Responsable')}</th>
                    {columns.map((col) => (
                      <th key={col.id} className="py-2 px-2.5 min-w-[120px] group/col">
                        <div className="flex items-center justify-between gap-1">
                          {renderSortButton(col.id, col.name)}
                          <button
                            type="button"
                            onClick={() => handleDeleteColumn(col.id)}
                            aria-label={`Eliminar columna ${col.name}`}
                            className="opacity-0 group-hover/col:opacity-100 group-focus-within/col:opacity-100 p-0.5 text-[var(--app-text-muted)] hover:text-rose-500 cursor-pointer"
                            title="Eliminar columna"
                          >
                            <X size={11} />
                          </button>
                        </div>
                      </th>
                    ))}
                    <th className="py-2 px-2 w-10 text-center"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--app-border)]">
                  {filteredItems.map((item, idx) => {
                    const statusInfo = STATUS_CONFIG[item.status] || STATUS_CONFIG['Sin empezar']
                    const priorityInfo = PRIORITY_CONFIG[item.priority || 'Media'] || PRIORITY_CONFIG.Media
                    return (
                      <tr key={item.id} className="hover:bg-[var(--app-hover)] transition group">
                        <td className="py-2 px-2.5 text-[var(--app-text-muted)] font-mono text-[11px] tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-2 px-2.5">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={item.title}
                              onChange={(e) => handleUpdateItem(item.id, { title: e.target.value })}
                              className="w-full bg-transparent border-none outline-none text-[var(--app-text-primary)] font-medium focus:ring-1 focus:ring-[var(--app-accent)] rounded px-1 -mx-1"
                            />
                            <button
                              type="button"
                              onClick={() => setEditingItemId(item.id)}
                              className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 text-[10px] px-1.5 py-0.5 rounded bg-[var(--app-bg-tertiary)] text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] cursor-pointer shrink-0"
                            >
                              Abrir
                            </button>
                          </div>
                        </td>
                        <td className="py-2 px-2.5">
                          <select
                            value={item.status}
                            onChange={(e) => handleUpdateItem(item.id, { status: e.target.value })}
                            className={`text-[11px] px-2 py-0.5 rounded-md font-medium cursor-pointer outline-none ${statusInfo.bg}`}
                          >
                            <option value="Sin empezar">Sin empezar</option>
                            <option value="En progreso">En progreso</option>
                            <option value="En revisión">En revisión</option>
                            <option value="Completado">Completado</option>
                          </select>
                        </td>
                        <td className="py-2 px-2.5">
                          <input
                            type="date"
                            value={item.date || ''}
                            onChange={(e) => handleUpdateItem(item.id, { date: e.target.value })}
                            className="bg-transparent border-none outline-none text-[var(--app-text-secondary)] text-[11px] cursor-pointer font-mono"
                          />
                        </td>
                        <td className="py-2 px-2.5">
                          <select
                            value={item.priority || 'Media'}
                            onChange={(e) => handleUpdateItem(item.id, { priority: e.target.value as any })}
                            className={`text-[11px] px-2 py-0.5 rounded-md font-medium cursor-pointer border-none outline-none ${priorityInfo.badge}`}
                          >
                            <option value="Baja">Baja</option>
                            <option value="Media">Media</option>
                            <option value="Alta">Alta</option>
                            <option value="Urgente">Urgente</option>
                          </select>
                        </td>
                        <td className="py-2 px-2.5">
                          <input
                            type="text"
                            value={item.assignee || ''}
                            onChange={(e) => handleUpdateItem(item.id, { assignee: e.target.value })}
                            placeholder="Sin asignar"
                            className="w-full bg-transparent border-none outline-none text-[var(--app-text-secondary)] text-xs"
                          />
                        </td>
                        {columns.map((col) => (
                          <td key={col.id} className="py-2 px-2.5">
                            {renderCustomCell(item, col)}
                          </td>
                        ))}
                        <td className="py-2 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleDeleteItem(item.id)}
                            aria-label="Eliminar fila"
                            className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 p-1 rounded-md text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                            title="Eliminar fila"
                          >
                            <Trash size={13} />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
                {/* Rollup Totals Row for Numeric / Currency / Percent / Formula Columns */}
                {columns.some((c) => COLUMN_TYPE_META[c.type]?.isNumeric) && (
                  <tfoot>
                    <tr className="border-t border-[var(--app-border-strong)] bg-[var(--app-bg-tertiary)]/50 text-[11px] text-[var(--app-text-muted)] font-mono tabular-nums">
                      <td className="py-1.5 px-2.5">Σ</td>
                      <td colSpan={5} className="py-1.5 px-2.5 font-sans">
                        Resumen ({filteredItems.length} filas)
                      </td>
                      {columns.map((col) => {
                        if (!COLUMN_TYPE_META[col.type]?.isNumeric) {
                          return <td key={col.id} className="py-1.5 px-2.5" />
                        }
                        const stats = computeColumnSummary(filteredItems, col, columns)
                        return (
                          <td
                            key={col.id}
                            className="py-1.5 px-2.5 text-[var(--app-text-primary)] font-semibold"
                            title={`Promedio: ${stats.avg}`}
                          >
                            {col.type === 'percent'
                              ? `Ø ${stats.avg}%`
                              : col.type === 'currency'
                              ? `${col.currency || '$'}${stats.sum.toLocaleString('es-ES')}`
                              : stats.sum.toLocaleString('es-ES')}
                          </td>
                        )
                      })}
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>

              <button
                type="button"
                onClick={() => handleAddItem()}
                className="w-full p-2.5 flex items-center gap-2 text-xs text-[var(--app-text-muted)] hover:text-[var(--app-accent)] hover:bg-[var(--app-hover)] cursor-pointer transition border-t border-[var(--app-border)]"
              >
                <Plus size={13} />
                <span className="font-medium">Nueva fila</span>
              </button>
            </div>
            <div className="text-[11px] text-[var(--app-text-muted)] mt-2 px-1 flex items-center justify-between">
              <span>
                {filteredItems.length} de {data.items.length} elementos · {columns.length} propiedades dinámicas
              </span>
              <span>Sincronizado con IndexedDB y Supabase</span>
            </div>
          </div>
        )}

        {/* 2. BOARD VIEW (KANBAN) */}
        {activeView === 'board' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-start">
            {['Sin empezar', 'En progreso', 'En revisión', 'Completado'].map((statusKey) => {
              const statusInfo = STATUS_CONFIG[statusKey]
              const itemsInStatus = filteredItems.filter((item) => (item.status || 'Sin empezar') === statusKey)
              return (
                <div
                  key={statusKey}
                  className="bg-[var(--app-bg-tertiary)]/55 border border-[var(--app-border)] rounded-lg p-2.5 flex flex-col gap-2 min-h-[240px]"
                >
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${statusInfo.dot}`} />
                      <span className="text-xs font-semibold text-[var(--app-text-primary)]">{statusKey}</span>
                    </div>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--app-bg-secondary)] text-[var(--app-text-muted)]">
                      {itemsInStatus.length}
                    </span>
                  </div>

                  <div className="flex flex-col gap-2 flex-1">
                    {itemsInStatus.map((item) => {
                      const priorityInfo = PRIORITY_CONFIG[item.priority || 'Media'] || PRIORITY_CONFIG.Media
                      return (
                        <div
                          key={item.id}
                          onClick={() => setEditingItemId(item.id)}
                          className="bg-[var(--app-bg-primary)] border border-[var(--app-border)] hover:border-[var(--app-border-strong)] rounded-lg p-2.5 transition group flex flex-col gap-2 cursor-pointer"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-semibold text-[var(--app-text-primary)] leading-snug">
                              {item.title}
                            </span>
                            <button
                              type="button"
                              aria-label="Eliminar tarjeta"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleDeleteItem(item.id)
                              }}
                              className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 p-0.5 text-[var(--app-text-muted)] hover:text-rose-500 transition cursor-pointer"
                            >
                              <Trash size={12} />
                            </button>
                          </div>

                          {columns.slice(0, 2).map((col) => {
                            const raw =
                              col.type === 'formula'
                                ? evaluateDatabaseFormula(col.formula || '', item, columns, new Set([col.id]))
                                : item.customValues?.[col.id]
                            const formatted = formatColumnValue(col, raw)
                            if (!formatted) return null
                            return (
                              <div key={col.id} className="flex items-center justify-between text-[10px] text-[var(--app-text-muted)]">
                                <span>{col.name}</span>
                                <span className="font-mono text-[var(--app-text-secondary)]">{formatted}</span>
                              </div>
                            )
                          })}

                          <div className="flex items-center justify-between pt-1 border-t border-[var(--app-border)] flex-wrap gap-1 text-[10px]">
                            <span className={`px-1.5 py-0.5 rounded ${priorityInfo.badge} font-medium`}>
                              {item.priority || 'Media'}
                            </span>
                            {item.date && (
                              <span className="flex items-center gap-1 text-[var(--app-text-muted)] font-mono">
                                <CalendarBlank size={11} />
                                {item.date}
                              </span>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleAddItem({ status: statusKey })}
                    className="flex items-center justify-center gap-1.5 py-1.5 rounded-md border border-dashed border-[var(--app-border-strong)] hover:border-[var(--app-accent)] text-xs text-[var(--app-text-muted)] hover:text-[var(--app-accent)] transition cursor-pointer"
                  >
                    <Plus size={12} />
                    <span>Añadir tarjeta</span>
                  </button>
                </div>
              )
            })}
          </div>
        )}

        {/* 3. LIST VIEW */}
        {activeView === 'list' && (
          <div className="flex flex-col gap-1.5 w-full">
            {filteredItems.map((item) => {
              const isDone = item.status === 'Completado' || item.completed
              const priorityInfo = PRIORITY_CONFIG[item.priority || 'Media'] || PRIORITY_CONFIG.Media
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between p-2 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg-primary)] hover:bg-[var(--app-hover)] transition group text-xs gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <button
                      type="button"
                      aria-label={isDone ? 'Marcar pendiente' : 'Marcar completado'}
                      onClick={() =>
                        handleUpdateItem(item.id, {
                          completed: !isDone,
                          status: !isDone ? 'Completado' : 'Sin empezar'
                        })
                      }
                      className="text-[var(--app-text-muted)] hover:text-[var(--app-accent)] transition shrink-0 cursor-pointer"
                    >
                      {isDone ? (
                        <CheckCircle size={16} weight="fill" className="text-emerald-500" />
                      ) : (
                        <Circle size={16} />
                      )}
                    </button>
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) => handleUpdateItem(item.id, { title: e.target.value })}
                      className={`w-full bg-transparent border-none outline-none font-medium truncate ${
                        isDone ? 'line-through text-[var(--app-text-muted)]' : 'text-[var(--app-text-primary)]'
                      }`}
                    />
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`px-2 py-0.5 rounded-md text-[10px] ${priorityInfo.badge} font-medium`}>
                      {item.priority || 'Media'}
                    </span>
                    {item.date && (
                      <span className="text-[11px] text-[var(--app-text-muted)] font-mono hidden sm:inline">
                        {item.date}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditingItemId(item.id)}
                      className="text-[11px] text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] cursor-pointer"
                    >
                      Detalles
                    </button>
                    <button
                      type="button"
                      aria-label="Eliminar elemento"
                      onClick={() => handleDeleteItem(item.id)}
                      className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 p-1 text-[var(--app-text-muted)] hover:text-rose-500 transition cursor-pointer"
                    >
                      <Trash size={13} />
                    </button>
                  </div>
                </div>
              )
            })}

            <button
              type="button"
              onClick={() => handleAddItem()}
              className="flex items-center gap-1.5 p-2 text-xs text-[var(--app-text-muted)] hover:text-[var(--app-accent)] transition cursor-pointer font-medium"
            >
              <Plus size={13} />
              <span>Nuevo elemento</span>
            </button>
          </div>
        )}

        {/* 4. TIMELINE VIEW */}
        {activeView === 'timeline' && (
          <div className="w-full overflow-x-auto">
            <div className="min-w-[640px] border border-[var(--app-border)] rounded-lg overflow-hidden bg-[var(--app-bg-primary)]">
              <div className="flex items-center border-b border-[var(--app-border)] bg-[var(--app-bg-tertiary)]/60 text-xs font-semibold text-[var(--app-text-muted)]">
                <div className="w-48 p-2 border-r border-[var(--app-border)]">Elemento</div>
                <div className="flex-1 grid grid-cols-7 text-center py-2 text-[11px]">
                  <span>Sem 1</span>
                  <span>Sem 2</span>
                  <span>Sem 3</span>
                  <span>Sem 4</span>
                  <span>Sem 5</span>
                  <span>Sem 6</span>
                  <span>Sem 7</span>
                </div>
              </div>
              <div className="divide-y divide-[var(--app-border)]">
                {filteredItems.map((item, idx) => {
                  const statusInfo = STATUS_CONFIG[item.status] || STATUS_CONFIG['Sin empezar']
                  const left = `${(idx * 12) % 55}%`
                  const width = `${Math.min(40, 22 + (idx % 3) * 8)}%`
                  return (
                    <div
                      key={item.id}
                      onClick={() => setEditingItemId(item.id)}
                      className="flex items-center h-10 hover:bg-[var(--app-hover)] transition cursor-pointer"
                    >
                      <div className="w-48 px-3 text-xs font-medium text-[var(--app-text-primary)] truncate border-r border-[var(--app-border)]">
                        {item.title}
                      </div>
                      <div className="flex-1 relative h-full flex items-center px-2">
                        <div
                          style={{ left, width }}
                          className={`absolute h-6 rounded-md ${statusInfo.bg} px-2 flex items-center justify-between text-[11px] font-medium`}
                        >
                          <span className="truncate">{item.title}</span>
                          <span className="text-[9px] opacity-75 font-mono ml-1">{item.date || item.status}</span>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        {/* 5. CALENDAR VIEW */}
        {activeView === 'calendar' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Mes anterior"
                  onClick={() =>
                    setCurrentMonthDate(
                      new Date(currentMonthDate.getFullYear(), currentMonthDate.getMonth() - 1, 1)
                    )
                  }
                  className="p-1.5 rounded-md border border-[var(--app-border)] hover:bg-[var(--app-hover)] text-[var(--app-text-secondary)] cursor-pointer"
                >
                  <CaretLeft size={14} />
                </button>
                <span className="text-sm font-semibold text-[var(--app-text-primary)] min-w-[130px] text-center">
                  {monthNames[currentMonthDate.getMonth()]} {currentMonthDate.getFullYear()}
                </span>
                <button
                  type="button"
                  aria-label="Mes siguiente"
                  onClick={() =>
                    setCurrentMonthDate(
                      new Date(currentMonthDate.getFullYear(), currentMonthDate.getMonth() + 1, 1)
                    )
                  }
                  className="p-1.5 rounded-md border border-[var(--app-border)] hover:bg-[var(--app-hover)] text-[var(--app-text-secondary)] cursor-pointer"
                >
                  <CaretRight size={14} />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setCurrentMonthDate(new Date())}
                className="px-2.5 py-1 rounded-md border border-[var(--app-border)] text-xs font-medium text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] cursor-pointer"
              >
                Hoy
              </button>
            </div>

            <div className="border border-[var(--app-border)] rounded-lg overflow-hidden bg-[var(--app-bg-primary)]">
              <div className="grid grid-cols-7 border-b border-[var(--app-border)] bg-[var(--app-bg-tertiary)]/60 text-center text-[11px] font-semibold text-[var(--app-text-muted)] py-1.5">
                <span>Lun</span><span>Mar</span><span>Mié</span><span>Jue</span><span>Vie</span><span>Sáb</span><span>Dom</span>
              </div>
              <div className="grid grid-cols-7 divide-x divide-y divide-[var(--app-border)]">
                {calendarDays.map((cell, idx) => {
                  const itemsOnDay = filteredItems.filter((i) => i.date === cell.dateStr)
                  const isToday = cell.dateStr === todayDateStr
                  return (
                    <div
                      key={idx}
                      onClick={() => handleAddItem({ date: cell.dateStr, title: `Tarea del ${cell.day}` })}
                      className={`min-h-[76px] p-1.5 flex flex-col gap-1 transition cursor-pointer hover:bg-[var(--app-hover)] ${
                        cell.isCurrentMonth ? '' : 'opacity-35'
                      }`}
                    >
                      <span
                        className={`text-[11px] font-mono w-fit px-1.5 rounded ${
                          isToday ? 'bg-[var(--app-accent)] text-white font-semibold' : 'text-[var(--app-text-muted)]'
                        }`}
                      >
                        {cell.day}
                      </span>
                      <div className="flex flex-col gap-1 overflow-y-auto max-h-[48px]">
                        {itemsOnDay.map((item) => {
                          const statusInfo = STATUS_CONFIG[item.status] || STATUS_CONFIG['Sin empezar']
                          return (
                            <div
                              key={item.id}
                              onClick={(e) => {
                                e.stopPropagation()
                                setEditingItemId(item.id)
                              }}
                              className={`px-1.5 py-0.5 rounded text-[10px] truncate font-medium ${statusInfo.bg}`}
                            >
                              {item.title}
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        {/* 6. GALLERY VIEW */}
        {activeView === 'gallery' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {filteredItems.map((item) => {
              const statusInfo = STATUS_CONFIG[item.status] || STATUS_CONFIG['Sin empezar']
              const priorityInfo = PRIORITY_CONFIG[item.priority || 'Media'] || PRIORITY_CONFIG.Media
              return (
                <div
                  key={item.id}
                  onClick={() => setEditingItemId(item.id)}
                  className="rounded-lg border border-[var(--app-border)] bg-[var(--app-bg-primary)] hover:border-[var(--app-border-strong)] overflow-hidden transition group flex flex-col cursor-pointer"
                >
                  <div className="h-14 bg-[var(--app-bg-tertiary)] border-b border-[var(--app-border)] px-3 flex items-center justify-between">
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-medium ${statusInfo.bg}`}>
                      {item.status}
                    </span>
                    <button
                      type="button"
                      aria-label="Eliminar tarjeta"
                      onClick={(e) => {
                        e.stopPropagation()
                        handleDeleteItem(item.id)
                      }}
                      className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 p-1 rounded-md text-[var(--app-text-muted)] hover:text-rose-500 transition cursor-pointer"
                    >
                      <Trash size={13} />
                    </button>
                  </div>
                  <div className="p-3 flex flex-col gap-2 flex-1">
                    <span className="text-xs font-semibold text-[var(--app-text-primary)]">{item.title}</span>
                    {item.description && (
                      <p className="text-[11px] text-[var(--app-text-muted)] line-clamp-2">{item.description}</p>
                    )}
                    <div className="flex items-center justify-between pt-2 border-t border-[var(--app-border)] text-[10px] mt-auto">
                      <span className={`px-1.5 py-0.5 rounded font-medium ${priorityInfo.badge}`}>
                        {item.priority || 'Media'}
                      </span>
                      <span className="text-[var(--app-text-muted)] font-mono">{item.date || ''}</span>
                    </div>
                  </div>
                </div>
              )
            })}
            <button
              type="button"
              onClick={() => handleAddItem()}
              className="rounded-lg border border-dashed border-[var(--app-border-strong)] hover:border-[var(--app-accent)] min-h-[140px] flex flex-col items-center justify-center gap-1.5 text-[var(--app-text-muted)] hover:text-[var(--app-accent)] transition cursor-pointer"
            >
              <Plus size={20} />
              <span className="text-xs font-medium">Nueva tarjeta</span>
            </button>
          </div>
        )}
      </div>

      {/* Item Detail Modal (includes all custom columns) */}
      {editingItemId && (() => {
        const currentItem = data.items.find((i) => i.id === editingItemId)
        if (!currentItem) return null
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4"
            onClick={() => setEditingItemId(null)}
          >
            <div
              className="w-full max-w-lg bg-[var(--app-bg-overlay)] border border-[var(--app-border-strong)] rounded-xl shadow-2xl overflow-hidden p-5 flex flex-col gap-4 text-xs select-text max-h-[85vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                  Propiedades del registro
                </span>
                <button
                  type="button"
                  aria-label="Cerrar detalle"
                  onClick={() => setEditingItemId(null)}
                  className="p-1 rounded-md text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] cursor-pointer"
                >
                  <X size={15} />
                </button>
              </div>

              <input
                type="text"
                value={currentItem.title}
                onChange={(e) => handleUpdateItem(currentItem.id, { title: e.target.value })}
                placeholder="Título del registro"
                className="text-base font-semibold bg-transparent border-none outline-none text-[var(--app-text-primary)]"
              />

              <div className="grid grid-cols-2 gap-3 py-3 border-y border-[var(--app-border)]">
                <div>
                  <label className="block text-[11px] text-[var(--app-text-muted)] mb-1">Estado</label>
                  <select
                    value={currentItem.status}
                    onChange={(e) => handleUpdateItem(currentItem.id, { status: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-md bg-[var(--app-bg-secondary)] border border-[var(--app-border)] text-xs text-[var(--app-text-primary)] outline-none"
                  >
                    <option value="Sin empezar">Sin empezar</option>
                    <option value="En progreso">En progreso</option>
                    <option value="En revisión">En revisión</option>
                    <option value="Completado">Completado</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-[var(--app-text-muted)] mb-1">Prioridad</label>
                  <select
                    value={currentItem.priority || 'Media'}
                    onChange={(e) => handleUpdateItem(currentItem.id, { priority: e.target.value as any })}
                    className="w-full px-2.5 py-1.5 rounded-md bg-[var(--app-bg-secondary)] border border-[var(--app-border)] text-xs text-[var(--app-text-primary)] outline-none"
                  >
                    <option value="Baja">Baja</option>
                    <option value="Media">Media</option>
                    <option value="Alta">Alta</option>
                    <option value="Urgente">Urgente</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] text-[var(--app-text-muted)] mb-1">Fecha</label>
                  <input
                    type="date"
                    value={currentItem.date || ''}
                    onChange={(e) => handleUpdateItem(currentItem.id, { date: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-md bg-[var(--app-bg-secondary)] border border-[var(--app-border)] text-xs font-mono text-[var(--app-text-primary)] outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-[var(--app-text-muted)] mb-1">Responsable</label>
                  <input
                    type="text"
                    value={currentItem.assignee || ''}
                    onChange={(e) => handleUpdateItem(currentItem.id, { assignee: e.target.value })}
                    placeholder="Nombre"
                    className="w-full px-2.5 py-1.5 rounded-md bg-[var(--app-bg-secondary)] border border-[var(--app-border)] text-xs text-[var(--app-text-primary)] outline-none"
                  />
                </div>

                {columns.map((col) => (
                  <div key={col.id} className="col-span-2 sm:col-span-1">
                    <label className="block text-[11px] text-[var(--app-text-muted)] mb-1">
                      {col.name}{' '}
                      <span className="opacity-60">({COLUMN_TYPE_META[col.type].shortLabel})</span>
                    </label>
                    <div className="px-2 py-1.5 rounded-md bg-[var(--app-bg-secondary)] border border-[var(--app-border)]">
                      {renderCustomCell(currentItem, col)}
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-[11px] text-[var(--app-text-muted)] mb-1">Notas</label>
                <textarea
                  rows={3}
                  value={currentItem.description || ''}
                  onChange={(e) => handleUpdateItem(currentItem.id, { description: e.target.value })}
                  placeholder="Detalles..."
                  className="w-full px-3 py-2 rounded-md bg-[var(--app-bg-secondary)] border border-[var(--app-border)] text-xs text-[var(--app-text-primary)] outline-none resize-none"
                />
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => {
                    handleDeleteItem(currentItem.id)
                    setEditingItemId(null)
                  }}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-rose-500 hover:bg-rose-500/10 cursor-pointer font-medium"
                >
                  <Trash size={13} />
                  <span>Eliminar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditingItemId(null)}
                  className="px-3.5 py-1.5 rounded-md bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white font-medium cursor-pointer"
                >
                  Listo
                </button>
              </div>
            </div>
          </div>
        )
      })()}
    </div>
  )
}
