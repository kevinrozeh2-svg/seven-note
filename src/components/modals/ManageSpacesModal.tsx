import { useState, useRef, useMemo } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowDown,
  ArrowUp,
  Check,
  DotsSixVertical,
  Lock,
  MagnifyingGlass,
  PencilSimple,
  Plus,
  Shield,
  SortAscending,
  Trash,
  Users,
  X
} from '@phosphor-icons/react'
import type { SpaceItem } from '../../db'
import { canUserManageSpace, type TeamMember } from '../../lib/teamAuth'
import { getCustomEmojiBrand } from '../../lib/linkBrands'
import { AppleEmoji } from '../ui/AppleEmoji'
import { EmojiPickerPopover } from './EmojiPickerPopover'

const PRESET_COLORS = [
  { name: 'Violeta', value: '#7c3aed' },
  { name: 'Azul', value: '#1e96eb' },
  { name: 'Índigo', value: '#6366f1' },
  { name: 'Rosa', value: '#ec4899' },
  { name: 'Esmeralda', value: '#10b981' },
  { name: 'Ámbar', value: '#f59e0b' },
  { name: 'Cian', value: '#06b6d4' },
  { name: 'Rojo', value: '#f43f5e' }
]

interface ManageSpacesModalProps {
  isOpen: boolean
  onClose: () => void
  spaces: SpaceItem[]
  activeSpaceId: string
  onSelectSpace: (spaceId: string) => void
  onUpdateSpace: (
    spaceId: string,
    updates: Partial<Pick<SpaceItem, 'name' | 'icon' | 'color' | 'isPrivate' | 'adminOnly'>>
  ) => Promise<void>
  onReorderSpaces: (orderedSpaceIds: string[]) => Promise<void>
  onDeleteSpace: (spaceId: string) => Promise<void> | void
  onOpenCreateSpace: () => void
  isAdmin: boolean
  currentMember: TeamMember | null
  authUserId?: string
}

export function ManageSpacesModal({
  isOpen,
  onClose,
  spaces,
  activeSpaceId,
  onSelectSpace,
  onUpdateSpace,
  onReorderSpaces,
  onDeleteSpace,
  onOpenCreateSpace,
  isAdmin,
  currentMember,
  authUserId
}: ManageSpacesModalProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editIcon, setEditIcon] = useState('💼')
  const [editColor, setEditColor] = useState('#7c3aed')
  const [editIsPrivate, setEditIsPrivate] = useState(false)
  const [editAdminOnly, setEditAdminOnly] = useState(false)
  const [isPickerOpen, setIsPickerOpen] = useState(false)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [dragOverId, setDragOverId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const emojiBtnRef = useRef<HTMLButtonElement>(null)

  const filteredSpaces = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return spaces
    return spaces.filter((sp) => sp.name.toLowerCase().includes(q))
  }, [spaces, query])

  if (!isOpen) return null

  const isFiltering = query.trim().length > 0

  const startEditing = (sp: SpaceItem) => {
    setEditingId(sp.id)
    setEditName(sp.name)
    setEditIcon(sp.icon || '💼')
    setEditColor(sp.color || '#7c3aed')
    setEditIsPrivate(Boolean(sp.isPrivate))
    setEditAdminOnly(Boolean(sp.adminOnly))
    setIsPickerOpen(false)
  }

  const cancelEditing = () => {
    setEditingId(null)
    setIsPickerOpen(false)
  }

  const handleSaveEdit = async (sp: SpaceItem) => {
    const trimmed = editName.trim()
    if (!trimmed) return
    try {
      setSavingId(sp.id)
      await onUpdateSpace(sp.id, {
        name: trimmed,
        icon: editIcon,
        color: editColor,
        isPrivate: editIsPrivate,
        adminOnly: isAdmin ? !editIsPrivate && editAdminOnly : Boolean(sp.adminOnly)
      })
      setEditingId(null)
      setIsPickerOpen(false)
    } finally {
      setSavingId(null)
    }
  }

  const moveSpace = async (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction
    if (targetIndex < 0 || targetIndex >= spaces.length) return
    const next = [...spaces]
    const [moved] = next.splice(index, 1)
    next.splice(targetIndex, 0, moved)
    await onReorderSpaces(next.map((s) => s.id))
  }

  const handleSortAlphabetical = async () => {
    const sorted = [...spaces].sort((a, b) =>
      a.name.localeCompare(b.name, 'es', { sensitivity: 'base' })
    )
    await onReorderSpaces(sorted.map((s) => s.id))
  }

  const handleDropOnRow = async (targetId: string) => {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null)
      setDragOverId(null)
      return
    }
    const fromIndex = spaces.findIndex((s) => s.id === draggedId)
    const toIndex = spaces.findIndex((s) => s.id === targetId)
    if (fromIndex === -1 || toIndex === -1) {
      setDraggedId(null)
      setDragOverId(null)
      return
    }
    const next = [...spaces]
    const [moved] = next.splice(fromIndex, 1)
    next.splice(toIndex, 0, moved)
    setDraggedId(null)
    setDragOverId(null)
    await onReorderSpaces(next.map((s) => s.id))
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/55 backdrop-blur-xs animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Administrar espacios de trabajo"
        className="w-full max-w-xl rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)] text-[var(--app-text-primary)] shadow-[var(--app-shadow-popover)] overflow-hidden animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[86dvh] font-sans"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Minimalist Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--app-divider)] shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-[13.5px] font-semibold tracking-tight text-[var(--app-text-primary)]">
                Espacios de trabajo
              </h2>
              <span className="text-[11px] font-mono text-[var(--app-text-muted)] tabular-nums">
                {spaces.length}
              </span>
            </div>
            <p className="text-[11px] mt-0.5 text-[var(--app-text-muted)] truncate">
              Ordena, personaliza y controla la visibilidad de tus espacios.
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {spaces.length > 1 && (
              <button
                type="button"
                onClick={handleSortAlphabetical}
                className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-[11px] font-medium text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition-colors cursor-pointer"
                title="Ordenar espacios alfabéticamente (A–Z)"
                aria-label="Ordenar espacios alfabéticamente"
              >
                <SortAscending size={14} />
                <span className="hidden sm:inline">A–Z</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 inline-flex items-center justify-center rounded-md text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition-colors cursor-pointer"
              aria-label="Cerrar"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Quiet Inline Search (shown when 5+ spaces exist) */}
        {spaces.length >= 5 && (
          <div className="px-4 py-2 border-b border-[var(--app-divider)] bg-[var(--app-bg-secondary)]/50 shrink-0">
            <div className="relative flex items-center">
              <MagnifyingGlass
                size={13}
                className="absolute left-2.5 text-[var(--app-text-muted)] pointer-events-none"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filtrar espacios..."
                aria-label="Filtrar espacios"
                className="w-full h-7 pl-8 pr-7 rounded-md bg-transparent text-xs text-[var(--app-text-primary)] placeholder:text-[var(--app-text-muted)] outline-none focus:bg-[var(--app-bg-primary)]/70 transition-colors"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-1.5 w-5 h-5 inline-flex items-center justify-center rounded text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] cursor-pointer"
                  aria-label="Limpiar búsqueda"
                >
                  <X size={11} />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Unified Minimalist Space List */}
        <div className="overflow-y-auto flex-1 custom-scrollbar divide-y divide-[var(--app-divider)]">
          {filteredSpaces.length === 0 ? (
            <div className="py-12 px-5 text-center text-xs text-[var(--app-text-muted)]">
              No se encontraron espacios para &ldquo;{query}&rdquo;
            </div>
          ) : (
            filteredSpaces.map((sp) => {
              const originalIndex = spaces.findIndex((s) => s.id === sp.id)
              const isEditing = editingId === sp.id
              const canManage = canUserManageSpace(sp, currentMember, authUserId)
              const isActive = sp.id === activeSpaceId
              const isDragOver = dragOverId === sp.id && draggedId !== sp.id
              const spaceColor = sp.color || '#7c3aed'
              const isBrandIcon = Boolean(getCustomEmojiBrand(sp.icon))

              return (
                <div
                  key={sp.id}
                  draggable={!isEditing && !isFiltering}
                  onDragStart={(e) => {
                    if (isFiltering) return
                    setDraggedId(sp.id)
                    e.dataTransfer.effectAllowed = 'move'
                  }}
                  onDragOver={(e) => {
                    if (isFiltering) return
                    e.preventDefault()
                    if (draggedId && draggedId !== sp.id) {
                      setDragOverId(sp.id)
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverId === sp.id) setDragOverId(null)
                  }}
                  onDrop={(e) => {
                    if (isFiltering) return
                    e.preventDefault()
                    handleDropOnRow(sp.id)
                  }}
                  onDragEnd={() => {
                    setDraggedId(null)
                    setDragOverId(null)
                  }}
                  className={`group relative transition-colors ${
                    isDragOver
                      ? 'bg-[var(--app-accent-soft)]'
                      : isActive
                        ? 'bg-[var(--app-hover)]/70'
                        : 'hover:bg-[var(--app-hover)]/50'
                  } ${draggedId === sp.id ? 'opacity-40' : ''}`}
                >
                  {/* Subtle left accent bar for active space */}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-2 bottom-2 w-[2px] rounded-r bg-[var(--app-accent)]"
                    />
                  )}

                  {/* Row Content */}
                  <div className="flex items-center gap-2.5 px-4 py-2.5">
                    {/* Quiet drag handle (appears on hover) */}
                    {!isFiltering && (
                      <div
                        className="hidden sm:flex items-center justify-center w-4 cursor-grab active:cursor-grabbing text-[var(--app-text-muted)] opacity-0 group-hover:opacity-65 hover:!opacity-100 transition-opacity shrink-0"
                        title="Arrastra para reordenar"
                      >
                        <DotsSixVertical size={14} weight="bold" />
                      </div>
                    )}

                    {/* Space Icon Badge (refined subtle tint, or clean brand icon) */}
                    <button
                      type="button"
                      onClick={() => onSelectSpace(sp.id)}
                      className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 cursor-pointer transition-transform hover:scale-105"
                      style={
                        isBrandIcon
                          ? undefined
                          : {
                              backgroundColor: `${spaceColor}1c`,
                              border: `1px solid ${spaceColor}36`,
                              color: spaceColor
                            }
                      }
                      title="Abrir espacio"
                      aria-label={`Abrir espacio ${sp.name}`}
                    >
                      {sp.icon ? (
                        <AppleEmoji emoji={sp.icon} size={isBrandIcon ? 22 : 16} />
                      ) : (
                        <span className="text-xs font-semibold">
                          {sp.name.charAt(0).toUpperCase()}
                        </span>
                      )}
                    </button>

                    {/* Name & Quiet Inline Metadata */}
                    <div className="min-w-0 flex-1 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectSpace(sp.id)}
                        className="text-[13px] font-medium truncate text-left cursor-pointer text-[var(--app-text-primary)] hover:text-[var(--app-accent)] transition-colors"
                      >
                        {sp.name}
                      </button>

                      {isActive && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--app-accent)] shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-[var(--app-accent)]" />
                          <span className="hidden sm:inline">Activo</span>
                        </span>
                      )}
                    </div>

                    {/* Visibility Metadata (quiet, no noisy pill boxes) */}
                    <div className="hidden sm:flex items-center shrink-0 mr-1">
                      {sp.isPrivate ? (
                        <span
                          className="inline-flex items-center gap-1 text-[11px] text-amber-500/90"
                          title="Solo visible para su creador"
                        >
                          <Lock size={12} />
                          <span>Privado</span>
                        </span>
                      ) : sp.adminOnly ? (
                        <span
                          className="inline-flex items-center gap-1 text-[11px] text-[var(--app-text-secondary)]"
                          title="Solo visible para administradores"
                        >
                          <Shield size={12} />
                          <span>Admins</span>
                        </span>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 text-[11px] text-[var(--app-text-muted)]"
                          title="Visible para todo el equipo"
                        >
                          <Users size={12} />
                          <span>Equipo</span>
                        </span>
                      )}
                    </div>

                    {/* Progressive Disclosure Row Actions */}
                    <div
                      className={`flex items-center gap-0.5 shrink-0 transition-opacity ${
                        isEditing
                          ? 'opacity-100'
                          : 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100'
                      }`}
                    >
                      {!isFiltering && (
                        <>
                          <button
                            type="button"
                            disabled={originalIndex <= 0}
                            onClick={() => moveSpace(originalIndex, -1)}
                            className="w-6 h-6 inline-flex items-center justify-center rounded-md hover:bg-[var(--app-hover-filled)] text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] disabled:opacity-20 disabled:pointer-events-none transition-colors cursor-pointer"
                            title="Subir"
                            aria-label={`Subir ${sp.name}`}
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            disabled={originalIndex >= spaces.length - 1}
                            onClick={() => moveSpace(originalIndex, 1)}
                            className="w-6 h-6 inline-flex items-center justify-center rounded-md hover:bg-[var(--app-hover-filled)] text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] disabled:opacity-20 disabled:pointer-events-none transition-colors cursor-pointer"
                            title="Bajar"
                            aria-label={`Bajar ${sp.name}`}
                          >
                            <ArrowDown size={13} />
                          </button>
                        </>
                      )}

                      {canManage && (
                        <button
                          type="button"
                          onClick={() => (isEditing ? cancelEditing() : startEditing(sp))}
                          className={`w-6 h-6 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer ${
                            isEditing
                              ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                              : 'hover:bg-[var(--app-hover-filled)] text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                          }`}
                          title="Editar espacio"
                          aria-label={`Editar ${sp.name}`}
                        >
                          <PencilSimple size={13} />
                        </button>
                      )}

                      {canManage && spaces.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteSpace(sp.id)}
                          className="w-6 h-6 inline-flex items-center justify-center rounded-md hover:bg-rose-500/12 text-[var(--app-text-muted)] hover:text-rose-500 transition-colors cursor-pointer"
                          title="Eliminar espacio"
                          aria-label={`Eliminar ${sp.name}`}
                        >
                          <Trash size={13} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Clean Inline Editor */}
                  {isEditing && (
                    <div className="px-5 py-3.5 border-t border-[var(--app-divider)] bg-[var(--app-bg-primary)]/85 space-y-3">
                      {/* Icon + Name */}
                      <div className="flex items-center gap-2">
                        <button
                          ref={emojiBtnRef}
                          type="button"
                          onClick={() => setIsPickerOpen((p) => !p)}
                          className="w-8 h-8 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-secondary)] flex items-center justify-center shrink-0 hover:bg-[var(--app-hover)] transition-colors cursor-pointer"
                          title="Cambiar icono"
                          aria-label="Cambiar icono del espacio"
                        >
                          <AppleEmoji emoji={editIcon} size={18} />
                        </button>

                        {isPickerOpen &&
                          typeof document !== 'undefined' &&
                          createPortal(
                            <div
                              className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-100"
                              onClick={() => setIsPickerOpen(false)}
                            >
                              <div onClick={(e) => e.stopPropagation()} className="relative">
                                <EmojiPickerPopover
                                  currentIcon={editIcon}
                                  isOpen={isPickerOpen}
                                  onSelectEmoji={(emoji: string) => {
                                    setEditIcon(emoji)
                                    setIsPickerOpen(false)
                                  }}
                                  onClose={() => setIsPickerOpen(false)}
                                  title="Seleccionar icono"
                                  isModal={true}
                                />
                              </div>
                            </div>,
                            document.body
                          )}

                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveEdit(sp)
                            if (e.key === 'Escape') cancelEditing()
                          }}
                          placeholder="Nombre del espacio"
                          className="flex-1 h-8 px-2.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-secondary)] text-[var(--app-text-primary)] text-xs outline-none focus:border-[var(--app-accent)] transition-colors"
                        />
                      </div>

                      {/* Color Swatches + Visibility Segmented Control */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-[var(--app-text-muted)] mr-1">
                            Color
                          </span>
                          {PRESET_COLORS.map((c) => (
                            <button
                              key={c.value}
                              type="button"
                              onClick={() => setEditColor(c.value)}
                              title={c.name}
                              aria-label={`Color ${c.name}`}
                              className={`w-4 h-4 rounded-full transition-transform cursor-pointer ${
                                editColor === c.value
                                  ? 'scale-110 ring-2 ring-offset-2 ring-[var(--app-text-primary)] ring-offset-[var(--app-bg-primary)]'
                                  : 'opacity-70 hover:opacity-100'
                              }`}
                              style={{ backgroundColor: c.value }}
                            />
                          ))}
                        </div>

                        <div
                          role="radiogroup"
                          aria-label="Visibilidad del espacio"
                          className="inline-flex items-center p-0.5 rounded-md bg-[var(--app-bg-secondary)] border border-[var(--app-border)]"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setEditIsPrivate(false)
                              setEditAdminOnly(false)
                            }}
                            className={`inline-flex items-center gap-1 px-2 h-6 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                              !editIsPrivate && !editAdminOnly
                                ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                                : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
                            }`}
                          >
                            <Users size={12} />
                            <span>Equipo</span>
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditIsPrivate(false)
                                setEditAdminOnly(true)
                              }}
                              className={`inline-flex items-center gap-1 px-2 h-6 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                                !editIsPrivate && editAdminOnly
                                  ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                                  : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
                              }`}
                            >
                              <Shield size={12} />
                              <span>Admins</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditIsPrivate(true)
                              setEditAdminOnly(false)
                            }}
                            className={`inline-flex items-center gap-1 px-2 h-6 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                              editIsPrivate
                                ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                                : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
                            }`}
                          >
                            <Lock size={12} />
                            <span>Privado</span>
                          </button>
                        </div>
                      </div>

                      {/* Save / Cancel */}
                      <div className="flex items-center justify-end gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={cancelEditing}
                          className="h-7 px-2.5 rounded-md text-[11px] font-medium text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition-colors cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={!editName.trim() || savingId === sp.id}
                          onClick={() => handleSaveEdit(sp)}
                          className="inline-flex items-center gap-1 h-7 px-3 rounded-md text-[11px] font-medium bg-[var(--app-accent)] text-white hover:bg-[var(--app-accent-hover)] disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          <Check size={12} weight="bold" />
                          <span>{savingId === sp.id ? 'Guardando…' : 'Guardar'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>

        {/* Minimalist Footer */}
        <div className="px-5 py-2.5 border-t border-[var(--app-divider)] bg-[var(--app-bg-secondary)]/60 flex items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-[var(--app-text-muted)] hidden sm:inline">
            Arrastra una fila o usa las flechas para reordenar
          </span>
          <button
            type="button"
            onClick={() => {
              onClose()
              onOpenCreateSpace()
            }}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 h-7 px-3 rounded-md text-xs font-medium bg-[var(--app-accent)] text-white hover:bg-[var(--app-accent-hover)] transition-colors cursor-pointer"
          >
            <Plus size={13} weight="bold" />
            <span>Nuevo espacio</span>
          </button>
        </div>
      </div>
    </div>
  )
}
