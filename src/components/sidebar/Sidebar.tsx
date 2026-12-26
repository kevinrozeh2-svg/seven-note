import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import {
  MagnifyingGlass,
  Plus,
  Star,
  Trash,
  Folder,
  FolderSimplePlus,
  CaretDown,
  CaretUpDown,
  CaretRight,
  CalendarBlank,
  Tag,
  ArrowsClockwise,
  PencilSimple,
  Check,
  Lock,
  FilmSlate,
  RocketLaunch,
  Lightning,
  Lightbulb,
  Sparkle,
  ChartBar,
  PushPin,
  Kanban,
  Copy,
  ArrowSquareOut,
  DotsThree,
  NotePencil,
  ArrowsDownUp,
  CaretDoubleUp,
  SortAscending,
  SortDescending,
  Clock,
  Calendar,
  Folders,
  Shield,
  SlidersHorizontal,
  Flag,
  X
} from '@phosphor-icons/react'
import {
  db,
  type WorkspaceItem,
  type SpaceItem,
  DEFAULT_SPACE_ID,
  updateSpace,
  normalizeFolderPath,
  normalizeFolderColorsMap,
  getSafeTimestamp
} from '../../db'
import { isItemUnread, NewBadge, NewDot, useUnreadTrigger } from '../../lib/unreadTracker'
import { type SyncEngineStatus, syncEngine } from '../../lib/syncEngine'
import { AppleEmoji, isEmoji, isImageIcon, renderWithAppleEmoji } from '../ui/AppleEmoji'
import { EmojiPickerPopover } from '../modals/EmojiPickerPopover'
import { NoteIconPickerModal } from '../editor/NoteIconPickerModal'
import {
  PastelFolderIcon,
  PastelFileIcon,
  FOLDER_PALETTE,
  folderColorIndex,
  getLegacyFolderColors
} from '../ui/PastelIcons'
import {
  getCurrentMember,
  type TeamMember,
  isUserAdmin,
  isWorkspaceOwner,
  isWorkspaceVisible,
  isSpaceVisible,
  canUserEditWorkspace,
  canUserDeleteWorkspace,
  canUserTogglePrivacy,
  canUserManageSpace
} from '../../lib/teamAuth'
import { toast } from '../../lib/toast'
import { AmbientGlowBackdrop } from '../ui/AmbientGlowBackdrop'

export interface SidebarProps {
  spaces?: SpaceItem[]
  currentSpaceId?: string
  onSelectSpace?: (id: string) => void
  currentMember?: TeamMember
  onSelectMember?: (id: string) => void
  authUser?: any
  onOpenAuthModal?: () => void
  onOpenProfileModal?: () => void
  onOpenUserManagementModal?: () => void
  onSignOut?: () => void
  onOpenCreateSpace?: () => void
  onOpenManageSpaces?: () => void
  onRenameSpace?: (id: string, newName: string) => void
  onDeleteSpace?: (id: string) => void
  workspaces: WorkspaceItem[]
  currentWorkspaceId: string
  onSelectWorkspace: (id: string, spaceId?: string, workspaceItem?: WorkspaceItem) => void
  onToggleSidebar: () => void
  onOpenSettings: () => void
  onOpenSearch?: () => void
  onOpenAllDocs?: () => void
  onOpenTrash?: () => void
  onOpenImport?: () => void
  onOpenTemplates?: () => void
  onOpenShortcuts?: () => void

  onOpenKnowledgeGraph?: () => void
  syncStatus: SyncEngineStatus
  isLoading?: boolean
  darkMode: boolean
  onToggleDarkMode: () => void
  activeNavigation?: string
  onSelectNavigation?: (nav: string) => void
}

function DocumentItemIcon({
  icon,
  viewMode,
  title,
  size = 15,
  isPrivate = false,
  className = 'text-neutral-500 dark:text-neutral-400 shrink-0',
  onClick
}: {
  icon?: string | null
  viewMode?: string
  title?: string
  size?: number
  isPrivate?: boolean
  className?: string
  onClick?: (e: React.MouseEvent) => void
}) {
  const renderIcon = () => {
    if (isPrivate && (!icon || icon === '🔒')) {
      return <Lock size={size} weight="duotone" className={className} />
    }

    if (isImageIcon(icon)) {
      return (
        <img
          src={icon.trim()}
          alt=""
          style={{ width: size, height: size }}
          className="rounded-[4px] object-cover shrink-0 select-none"
          draggable={false}
        />
      )
    }

    // Sidebar: always use the unified file-style icon by type when default
    const s = size + 3
    const CANVAS_ICONS = ['🎨', '🖼️', '🖼', 'canvas', 'palette', 'board', 'whiteboard']
    const NOTE_ICONS = ['📝', '📄', '📃', '🗒️', '🗒', '📋', '🧾', 'doc', 'file-text', 'note', 'page']
    if (icon && isEmoji(icon) && !NOTE_ICONS.includes(icon) && !CANVAS_ICONS.includes(icon)) {
      return <AppleEmoji emoji={icon} size={size} className="shrink-0" />
    }
    if (viewMode === 'canvas' || (icon && CANVAS_ICONS.includes(icon))) {
      return <PastelFileIcon kind="canvas" size={s} />
    }
    if (viewMode === 'split') return <PastelFileIcon kind="split" size={s} />
    if (!icon || NOTE_ICONS.includes(icon) || CANVAS_ICONS.includes(icon)) {
      return <PastelFileIcon kind="doc" size={s} />
    }

    if (icon && isEmoji(icon)) {
      return <AppleEmoji emoji={icon} size={size} className="shrink-0" />
    }

    switch (icon) {
      case '📅':
      case 'calendar':
        return <CalendarBlank size={size} weight="duotone" className={className} />
      case '🎨':
      case 'palette':
      case 'canvas':
        return <Kanban size={size} weight="duotone" className={className} />
      case '🔍':
      case 'search':
      case 'research':
        return <MagnifyingGlass size={size} weight="duotone" className={className} />
      case '🎬':
      case 'clapperboard':
      case 'project':
        return <FilmSlate size={size} weight="duotone" className={className} />
      case '🚀':
      case 'rocket':
        return <RocketLaunch size={size} weight="duotone" className={className} />
      case '🔒':
      case 'lock':
        return <Lock size={size} weight="duotone" className={className} />
      case '⚡':
      case 'lightning':
        return <Lightning size={size} weight="duotone" className={className} />
      case '🔄':
      case 'sync':
        return <ArrowsClockwise size={size} weight="duotone" className={className} />
      case '💡':
      case 'idea':
        return <Lightbulb size={size} weight="duotone" className={className} />
      case '✨':
      case '✦':
      case 'sparkle':
      case 'sparkles':
        return <Sparkle size={size} weight="duotone" className={className} />
      case '⭐':
      case 'star':
        return <Star size={size} weight="duotone" className={className} />
      case '📁':
      case 'folder':
        return <PastelFolderIcon name={title || ''} size={size + 3} />
      case '🏷️':
      case 'tag':
        return <Tag size={size} weight="duotone" className={className} />
      case '📊':
      case 'chart':
        return <ChartBar size={size} weight="duotone" className={className} />
      case '📌':
      case 'pin':
        return <PushPin size={size} weight="duotone" className={className} />
      case '📝':
      case '📄':
      case 'doc':
      case 'file-text':
        return <PastelFileIcon kind="doc" size={size + 3} />
    }

    const lower = (title || '').toLowerCase()
    if (lower.includes('diario') || lower.includes('journal')) {
      return <CalendarBlank size={size} weight="duotone" className={className} />
    }
    if (lower.includes('investig') || lower.includes('research')) {
      return <MagnifyingGlass size={size} weight="duotone" className={className} />
    }
    if (lower.includes('plano') || lower.includes('proyecto')) {
      return <FilmSlate size={size} weight="duotone" className={className} />
    }
    if (lower.includes('tablero') || lower.includes('inspiraci')) {
      return <PastelFileIcon kind="canvas" size={size + 3} />
    }

    if (viewMode === 'canvas') {
      return <PastelFileIcon kind="canvas" size={size + 3} />
    }
    if (viewMode === 'split') {
      return <PastelFileIcon kind="split" size={size + 3} />
    }

    return <PastelFileIcon kind="doc" size={size + 3} />
  }

  if (onClick) {
    return (
      <span
        onClick={onClick}
        className="shrink-0 hover:scale-120 transition-transform cursor-pointer p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 flex items-center justify-center"
        title="Cambiar icono de nota"
      >
        {renderIcon()}
      </span>
    )
  }

  return renderIcon()
}

export type DocSortMode =
  | 'custom'
  | 'title-asc'
  | 'title-desc'
  | 'updated-desc'
  | 'updated-asc'
  | 'created-desc'
  | 'created-asc'

export interface SortOptionItem {
  id: DocSortMode
  label: string
  desc?: string
  icon: React.ReactNode
}

export const SORT_OPTIONS: SortOptionItem[] = [
  { id: 'custom', label: 'Personalizado', desc: 'Arrastrar y soltar libremente', icon: <ArrowsDownUp size={14} /> },
  { id: 'title-asc', label: 'Título / Nombre (A → Z)', desc: 'Alfabético ascendente', icon: <SortAscending size={14} /> },
  { id: 'title-desc', label: 'Título / Nombre (Z → A)', desc: 'Alfabético descendente', icon: <SortDescending size={14} /> },
  { id: 'updated-desc', label: 'Última edición (Recientes)', desc: 'Notas modificadas recientemente', icon: <Clock size={14} /> },
  { id: 'updated-asc', label: 'Última edición (Antiguos)', desc: 'Notas menos recientes primero', icon: <Clock size={14} /> },
  { id: 'created-desc', label: 'Fecha de creación (Nuevos)', desc: 'Notas creadas recientemente', icon: <Calendar size={14} /> },
  { id: 'created-asc', label: 'Fecha de creación (Antiguos)', desc: 'Notas más antiguas primero', icon: <Calendar size={14} /> }
]

export function Sidebar({
  spaces = [],
  currentSpaceId = DEFAULT_SPACE_ID,
  onSelectSpace,
  currentMember,
  onSelectMember: _onSelectMember,
  authUser,
  onOpenAuthModal: _onOpenAuthModal,
  onOpenProfileModal: _onOpenProfileModal,
  onOpenUserManagementModal: _onOpenUserManagementModal,
  onSignOut: _onSignOut,
  onOpenCreateSpace,
  onOpenManageSpaces,
  onRenameSpace,
  onDeleteSpace,
  workspaces,
  currentWorkspaceId,
  onSelectWorkspace,
  onToggleSidebar,
  onOpenSettings: _onOpenSettings,
  onOpenSearch: _onOpenSearch,
  onOpenAllDocs: _onOpenAllDocs,
  onOpenTrash: _onOpenTrash,
  onOpenImport: _onOpenImport,
  onOpenTemplates: _onOpenTemplates,
  onOpenShortcuts: _onOpenShortcuts,
  onOpenKnowledgeGraph: _onOpenKnowledgeGraph,
  syncStatus,
  isLoading = false,
  darkMode: _darkMode,
  onToggleDarkMode: _onToggleDarkMode,
  activeNavigation: _activeNavigation,
  onSelectNavigation
}: SidebarProps) {
  // Collapsible sections state
  const [favoritesOpen, setFavoritesOpen] = useState(true)
  const [privateNotesOpen, setPrivateNotesOpen] = useState(true)
  const [pagesOpen, setPagesOpen] = useState(true)
  const [folderOpenMap, setFolderOpenMap] = useState<Record<string, boolean>>({ 'First Folder': true })
  const [isCreatingFolder, setIsCreatingFolder] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')
  const [creatingSubfolderParent, setCreatingSubfolderParent] = useState<string | null>(null)
  const [newSubfolderName, setNewSubfolderName] = useState('')

  const [docSortMode, setDocSortMode] = useState<DocSortMode>(() => {
    try {
      const saved = localStorage.getItem('seven_note_doc_sort_mode')
      if (saved) {
        if (saved === 'title') return 'title-asc'
        if (saved === 'date') return 'updated-desc'
        return saved as DocSortMode
      }
    } catch {}
    return 'custom'
  })
  const [sortFoldersToo, setSortFoldersToo] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('seven_note_sort_folders_too')
      if (saved !== null) return saved === 'true'
    } catch {}
    return true
  })
  const [foldersFirst, setFoldersFirst] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('seven_note_folders_first')
      if (saved !== null) return saved === 'true'
    } catch {}
    return true
  })
  const [isSortMenuOpen, setIsSortMenuOpen] = useState(false)

  useEffect(() => {
    try {
      localStorage.setItem('seven_note_doc_sort_mode', docSortMode)
    } catch {}
  }, [docSortMode])

  useEffect(() => {
    try {
      localStorage.setItem('seven_note_sort_folders_too', String(sortFoldersToo))
    } catch {}
  }, [sortFoldersToo])

  useEffect(() => {
    try {
      localStorage.setItem('seven_note_folders_first', String(foldersFirst))
    } catch {}
  }, [foldersFirst])

  // Context / Click Menu for Notes and Folders (Obsidian style)
  const [activeItemMenu, setActiveItemMenu] = useState<{
    type: 'doc' | 'folder'
    id?: string
    path?: string
    name?: string
    x: number
    y: number
    isPrivate?: boolean
  } | null>(null)
  const [isMoveSpaceExpanded, setIsMoveSpaceExpanded] = useState(false)

  useEffect(() => {
    setIsMoveSpaceExpanded(false)
  }, [activeItemMenu])

  useEffect(() => {
    const handleCloseMenu = () => setActiveItemMenu(null)
    window.addEventListener('click', handleCloseMenu)
    window.addEventListener('contextmenu', handleCloseMenu)
    return () => {
      window.removeEventListener('click', handleCloseMenu)
      window.removeEventListener('contextmenu', handleCloseMenu)
    }
  }, [])

  // Resizable sidebar state (min: 200px, max: 600px)
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('seven_note_sidebar_width')
      if (saved) {
        const parsed = parseInt(saved, 10)
        if (!isNaN(parsed) && parsed >= 180 && parsed <= 700) {
          return parsed
        }
      }
    } catch {
      // ignore
    }
    return 260
  })
  const [isResizing, setIsResizing] = useState(false)

  useEffect(() => {
    if (!isResizing) return

    const handleMouseMove = (e: MouseEvent) => {
      // Sidebar is on the left, so width is directly mouse X position
      const clampedWidth = Math.min(Math.max(e.clientX, 180), 650)
      setSidebarWidth(clampedWidth)
    }

    const handleMouseUp = () => {
      setIsResizing(false)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }

    document.body.style.cursor = 'col-resize'
    document.body.style.userSelect = 'none'

    window.addEventListener('mousemove', handleMouseMove)
    window.addEventListener('mouseup', handleMouseUp)

    return () => {
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseup', handleMouseUp)
      document.body.style.cursor = ''
      document.body.style.userSelect = ''
    }
  }, [isResizing])

  // Save width to localStorage when resizing ends or changes
  useEffect(() => {
    try {
      localStorage.setItem('seven_note_sidebar_width', sidebarWidth.toString())
    } catch {
      // ignore
    }
  }, [sidebarWidth])

  const activeMember = currentMember || getCurrentMember()
  useUnreadTrigger()

  // Workspace switcher dropdown state
  const [showSpaceMenu, setShowSpaceMenu] = useState(false)
  const [editingSpaceId, setEditingSpaceId] = useState<string | null>(null)
  const [editingSpaceName, setEditingSpaceName] = useState('')
  const [emojiPickerTarget, setEmojiPickerTarget] = useState<{ id: string; type: 'space' | 'doc'; currentIcon?: string } | null>(null)

  const visibleSpaces = useMemo(
    () => spaces.filter((s) => !s.isDeleted && isSpaceVisible(s, activeMember, authUser?.id)),
    [spaces, activeMember, authUser?.id]
  )

  const currentSpace = useMemo(
    () =>
      visibleSpaces.find((s) => s.id === currentSpaceId) ||
      visibleSpaces[0] || {
        id: DEFAULT_SPACE_ID,
        name: 'Espacio Principal',
        icon: '✦',
        color: '#1e96eb'
      },
    [visibleSpaces, currentSpaceId]
  )

  // Per-user pinned spaces (stored only locally for the active user)
  const pinnedSpacesUserKey = authUser?.id || activeMember?.id || 'local'
  const pinnedSpacesStorageKey = `seven_note_pinned_spaces_${pinnedSpacesUserKey}`
  const [pinnedSpaceOverrides, setPinnedSpaceOverrides] = useState<Record<string, string[]>>({})
  const readPinnedSpacesFromStorage = (storageKey: string): string[] => {
    try {
      const raw = localStorage.getItem(storageKey)
      if (!raw) return []
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []
    } catch {
      return []
    }
  }
  const pinnedSpaceIds =
    pinnedSpaceOverrides[pinnedSpacesStorageKey] ?? readPinnedSpacesFromStorage(pinnedSpacesStorageKey)

  const togglePinSpace = (spaceId: string) => {
    const currentIds =
      pinnedSpaceOverrides[pinnedSpacesStorageKey] ?? readPinnedSpacesFromStorage(pinnedSpacesStorageKey)
    const isPinned = currentIds.includes(spaceId)
    const nextIds = isPinned
      ? currentIds.filter((id) => id !== spaceId)
      : [...currentIds, spaceId]
    try {
      localStorage.setItem(pinnedSpacesStorageKey, JSON.stringify(nextIds))
    } catch {}
    setPinnedSpaceOverrides((prev) => ({ ...prev, [pinnedSpacesStorageKey]: nextIds }))
    toast.success(isPinned ? 'Espacio desanclado' : 'Espacio anclado solo para ti')
  }

  const pinnedSpaces = pinnedSpaceIds
    .map((id) => visibleSpaces.find((s) => s.id === id))
    .filter((s): s is SpaceItem => Boolean(s))

  const isCurrentSpacePrivate = Boolean(currentSpace.isPrivate)

  // Drag and Drop state & refs (direct grab & move)
  const [draggedDocId, setDraggedDocId] = useState<string | null>(null)
  const [draggedFolderName, setDraggedFolderName] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<{
    type: 'doc' | 'folder' | 'folderHeader' | 'root'
    id?: string
    folder?: string | null
    position?: 'before' | 'after' | 'inside'
  } | null>(null)

  const draggedDocIdRef = useRef<string | null>(null)
  const draggedFolderNameRef = useRef<string | null>(null)
  const hasJustDraggedRef = useRef<boolean>(false)
  const folderSubmitLockRef = useRef<boolean>(false)
  const spaceRenameLockRef = useRef<boolean>(false)

  // Persisted folder order for current space (synced via db.spaces + Supabase)
  const spaceFolderOrder = (currentSpace as SpaceItem).folderOrder
  const [localFallbackFolderOrder, setLocalFallbackFolderOrder] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(`seven_note_folder_order_${currentSpace.id}`)
      const parsed = saved ? JSON.parse(saved) : []
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  })

  const folderOrder = useMemo(() => {
    if (Array.isArray(spaceFolderOrder)) {
      return spaceFolderOrder
        .map((f) => normalizeFolderPath(f))
        .filter((f): f is string => Boolean(f))
    }
    return localFallbackFolderOrder
  }, [spaceFolderOrder, localFallbackFolderOrder])

  useEffect(() => {
    if (Array.isArray(spaceFolderOrder)) {
      try {
        localStorage.setItem(`seven_note_folder_order_${currentSpace.id}`, JSON.stringify(spaceFolderOrder))
      } catch {}
      return
    }

    try {
      const saved = localStorage.getItem(`seven_note_folder_order_${currentSpace.id}`)
      const parsed: string[] = saved ? JSON.parse(saved) : []
      setLocalFallbackFolderOrder(Array.isArray(parsed) ? parsed : [])
    } catch {
      setLocalFallbackFolderOrder([])
    }
  }, [currentSpace.id, spaceFolderOrder])

  const persistFolderOrder = useCallback(
    (nextOrUpdater: string[] | ((prev: string[]) => string[])) => {
      const rawNext = typeof nextOrUpdater === 'function' ? nextOrUpdater(folderOrder) : nextOrUpdater
      const next = Array.from(
        new Set(rawNext.map((f) => normalizeFolderPath(f)).filter((f): f is string => Boolean(f)))
      )
      setLocalFallbackFolderOrder(next)
      try {
        localStorage.setItem(`seven_note_folder_order_${currentSpace.id}`, JSON.stringify(next))
      } catch (err) {
        console.warn('Error saving folder order', err)
      }
      const spObj = visibleSpaces.find((s) => s.id === currentSpace.id)
      if (spObj && canUserManageSpace(spObj, activeMember, authUser?.id)) {
        db.spaces
          .update(currentSpace.id, {
            folderOrder: next,
            updatedAt: getSafeTimestamp(spObj.updatedAt),
            syncStatus: 'pending'
          })
          .then(() => syncEngine.scheduleSync(50))
          .catch((err) => console.warn('Error syncing folder order', err))
      }
    },
    [currentSpace.id, folderOrder, visibleSpaces, activeMember, authUser?.id]
  )

  // Persisted folder colors for current space (synced via db.spaces + Supabase)
  const spaceFolderColors = (currentSpace as SpaceItem).folderColors
  const [localFallbackFolderColors, setLocalFallbackFolderColors] = useState<Record<string, number>>(() => {
    try {
      const saved = localStorage.getItem(`seven_note_folder_colors_${currentSpace.id}`)
      if (saved) {
        return normalizeFolderColorsMap(saved) || {}
      }
      return normalizeFolderColorsMap(getLegacyFolderColors()) || {}
    } catch {
      return {}
    }
  })

  const folderColors = useMemo(() => {
    if (spaceFolderColors && typeof spaceFolderColors === 'object') {
      return normalizeFolderColorsMap(spaceFolderColors) || {}
    }
    return localFallbackFolderColors
  }, [spaceFolderColors, localFallbackFolderColors])

  useEffect(() => {
    if (spaceFolderColors && typeof spaceFolderColors === 'object') {
      const normalized = normalizeFolderColorsMap(spaceFolderColors) || {}
      try {
        localStorage.setItem(`seven_note_folder_colors_${currentSpace.id}`, JSON.stringify(normalized))
      } catch {}
      return
    }

    try {
      const saved = localStorage.getItem(`seven_note_folder_colors_${currentSpace.id}`)
      if (saved) {
        setLocalFallbackFolderColors(normalizeFolderColorsMap(saved) || {})
      } else {
        setLocalFallbackFolderColors(normalizeFolderColorsMap(getLegacyFolderColors()) || {})
      }
    } catch {
      setLocalFallbackFolderColors({})
    }
  }, [currentSpace.id, spaceFolderColors])

  const migratedLegacyColorsRef = useRef<Set<string>>(new Set())

  // Migrate pre-existing local-only folder colors (from PC localStorage) into synced db.spaces.folderColors
  useEffect(() => {
    if (syncStatus?.state === 'syncing') return
    const legacyColors = normalizeFolderColorsMap(getLegacyFolderColors())
    if (!legacyColors || Object.keys(legacyColors).length === 0) return

    const spacesToMigrate = visibleSpaces.filter(
      (sp) =>
        sp.folderColors === undefined &&
        !migratedLegacyColorsRef.current.has(sp.id) &&
        canUserManageSpace(sp, activeMember, authUser?.id)
    )
    if (spacesToMigrate.length === 0) return

    let didUpdate = false
    const run = async () => {
      for (const sp of spacesToMigrate) {
        const spaceFolders = new Set<string>()
        if (Array.isArray(sp.folderOrder)) {
          for (const f of sp.folderOrder) {
            const norm = normalizeFolderPath(f)
            if (norm) {
              const parts = norm.split('/')
              for (let i = 1; i <= parts.length; i++) {
                spaceFolders.add(parts.slice(0, i).join('/'))
              }
            }
          }
        }
        for (const w of workspaces) {
          if ((w.spaceId || DEFAULT_SPACE_ID) !== sp.id || w.isDeleted) continue
          const norm = normalizeFolderPath(w.folder)
          if (norm) {
            const parts = norm.split('/')
            for (let i = 1; i <= parts.length; i++) {
              spaceFolders.add(parts.slice(0, i).join('/'))
            }
          }
        }

        const matched: Record<string, number> = {}
        for (const folderPath of spaceFolders) {
          if (legacyColors[folderPath] !== undefined) {
            matched[folderPath] = legacyColors[folderPath]
          }
        }

        migratedLegacyColorsRef.current.add(sp.id)
        if (Object.keys(matched).length > 0) {
          try {
            localStorage.setItem(`seven_note_folder_colors_${sp.id}`, JSON.stringify(matched))
          } catch {}
          await db.spaces
            .update(sp.id, {
              folderColors: matched,
              updatedAt: getSafeTimestamp(sp.updatedAt),
              syncStatus: 'pending'
            })
            .catch(() => {})
          didUpdate = true
        }
      }
      if (didUpdate) {
        syncEngine.scheduleSync(150)
      }
    }
    void run()
  }, [visibleSpaces, workspaces, activeMember, authUser?.id, syncStatus?.state, syncStatus?.lastSyncTime])

  const persistFolderColors = useCallback(
    (nextOrUpdater: Record<string, number> | ((prev: Record<string, number>) => Record<string, number>)) => {
      const rawNext = typeof nextOrUpdater === 'function' ? nextOrUpdater(folderColors) : nextOrUpdater
      const next = normalizeFolderColorsMap(rawNext) || {}
      setLocalFallbackFolderColors(next)
      try {
        localStorage.setItem(`seven_note_folder_colors_${currentSpace.id}`, JSON.stringify(next))
      } catch (err) {
        console.warn('Error saving folder colors', err)
      }
      const spObj = visibleSpaces.find((s) => s.id === currentSpace.id)
      if (spObj && canUserManageSpace(spObj, activeMember, authUser?.id)) {
        db.spaces
          .update(currentSpace.id, {
            folderColors: next,
            updatedAt: getSafeTimestamp(spObj.updatedAt),
            syncStatus: 'pending'
          })
          .then(() => syncEngine.scheduleSync(50))
          .catch((err) => console.warn('Error syncing folder colors', err))
      }
    },
    [currentSpace.id, folderColors, visibleSpaces, activeMember, authUser?.id]
  )

  const [selectedFolderPath, setSelectedFolderPath] = useState<string | null>(null)
  const [importantFoldersMap, setImportantFoldersMap] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(`seven_note_important_folders_${currentSpace.id}`)
      return saved ? JSON.parse(saved) : {}
    } catch {
      return {}
    }
  })

  useEffect(() => {
    try {
      const saved = localStorage.getItem(`seven_note_important_folders_${currentSpace.id}`)
      setImportantFoldersMap(saved ? JSON.parse(saved) : {})
    } catch {
      setImportantFoldersMap({})
    }
    setSelectedFolderPath(null)
  }, [currentSpace.id])

  const handleToggleImportantFolder = useCallback(
    (e: React.MouseEvent, folderPath: string) => {
      e.stopPropagation()
      const normalized = normalizeFolderPath(folderPath) || folderPath
      setImportantFoldersMap((prev) => {
        const nextVal = !prev[normalized]
        const next = { ...prev }
        if (nextVal) {
          next[normalized] = true
        } else {
          delete next[normalized]
        }
        try {
          localStorage.setItem(`seven_note_important_folders_${currentSpace.id}`, JSON.stringify(next))
        } catch (err) {
          console.warn('Error saving important folders', err)
        }
        toast.success(nextVal ? 'Carpeta marcada como importante' : 'Etiqueta de carpeta quitada')
        return next
      })
    },
    [currentSpace.id]
  )



  // Create new page inside current workspace (can be private for activeMember or team document)
  const handleCreateWorkspace = async (
    parentId: string | null = null,
    folderName: string | null = null,
    viewMode: 'doc' | 'canvas' = 'doc',
    isPrivate: boolean = isCurrentSpacePrivate
  ) => {
    const cleanFolder = isPrivate ? null : normalizeFolderPath(folderName)
    const newId = crypto.randomUUID()
    const now = Date.now()
    const newWs: WorkspaceItem = {
      id: newId,
      parentId,
      spaceId: currentSpace.id,
      folder: cleanFolder,
      title: isPrivate
        ? (viewMode === 'canvas' ? 'Tablero privado sin título' : 'Nota privada sin título')
        : (viewMode === 'canvas' ? 'Tablero sin título' : 'Nota sin título'),
      icon: '',
      color: isPrivate ? activeMember.color : '#1e96eb',
      viewMode,
      docContent: '<p></p>',
      createdAt: now,
      updatedAt: now,
      isFavorite: false,
      isDeleted: false,
      syncStatus: 'pending',
      isPrivate,
      ownerMember: activeMember.id,
      ownerName: activeMember.name,
      createdBy: activeMember.name,
      userId: authUser?.id || undefined,
      viewedBy: [activeMember.id, activeMember.name, activeMember.email, authUser?.id].filter(Boolean) as string[],
      isNewItem: true,
      activeProperties: [
        'tags',
        'documentMode',
        'isJournal',
        'templateName',
        'createdAt',
        'updatedAt'
      ]
    }
    try {
      await db.workspaces.add(newWs)
      syncEngine.scheduleSync(500)
      if (cleanFolder) {
        setFolderOpenMap((prev) => {
          const next = { ...prev }
          const parts = cleanFolder.split('/')
          let curr = ''
          for (const p of parts) {
            curr = curr ? `${curr}/${p}` : p
            next[curr] = true
          }
          return next
        })
      }
      onSelectWorkspace(newId, currentSpace.id, newWs)
      if (onSelectNavigation) onSelectNavigation('workspace')
    } catch (err) {
      console.error('Error creating page', err)
    }
  }

  // Toggle favorite
  const handleToggleFavorite = async (e: React.MouseEvent, ws: WorkspaceItem) => {
    e.stopPropagation()
    try {
      const canSync = canUserEditWorkspace(ws, activeMember, authUser?.id)
      await db.workspaces.update(ws.id, {
        isFavorite: !ws.isFavorite,
        ...(canSync ? { updatedAt: Date.now(), syncStatus: 'pending' as const } : { syncStatus: ws.syncStatus || 'synced' })
      })
      if (canSync) syncEngine.scheduleSync(500)
    } catch (err) {
      console.error('Error toggling favorite', err)
    }
  }

  // Toggle super important label
  const handleToggleImportant = async (e: React.MouseEvent, ws: WorkspaceItem) => {
    e.stopPropagation()
    try {
      const nextImportant = !ws.isImportant
      const canSync = canUserEditWorkspace(ws, activeMember, authUser?.id)
      await db.workspaces.update(ws.id, {
        isImportant: nextImportant,
        ...(canSync ? { updatedAt: Date.now(), syncStatus: 'pending' as const } : { syncStatus: ws.syncStatus || 'synced' })
      })
      if (canSync) syncEngine.scheduleSync(500)
      toast.success(nextImportant ? 'Marcado como super importante' : 'Etiqueta de importante quitada')
    } catch (err) {
      console.error('Error toggling important label', err)
    }
  }

  // Toggle private vs team
  const handleTogglePrivateWorkspace = async (e: React.MouseEvent, ws: WorkspaceItem) => {
    e.stopPropagation()
    if (!canUserTogglePrivacy(ws, activeMember, authUser?.id)) {
      toast.error('Solo el creador original de la nota puede cambiar su privacidad.')
      return
    }
    const nextPrivate = !ws.isPrivate
    try {
      await db.workspaces.update(ws.id, {
        isPrivate: nextPrivate,
        ownerMember: nextPrivate ? (ws.ownerMember || activeMember.id) : (ws.ownerMember || activeMember.id),
        ownerName: nextPrivate ? (ws.ownerName || activeMember.name) : ws.ownerName,
        updatedAt: Date.now(),
        syncStatus: 'pending'
      })
      syncEngine.scheduleSync(500)
      toast.success(nextPrivate ? 'Nota cambiada a MODO PRIVADO (solo tú)' : 'Nota cambiada a MODO EQUIPO (pública)')
    } catch (err) {
      console.error('Error toggling private', err)
    }
  }

  // Duplicate a note
  const handleDuplicateWorkspace = async (docId: string) => {
    const doc = workspaces.find((w) => w.id === docId)
    if (!doc) return
    const newId = crypto.randomUUID()
    const now = Date.now()
    const dupWs: WorkspaceItem = {
      ...doc,
      id: newId,
      title: `${doc.title || 'Sin título'} (Copia)`,
      createdAt: now,
      updatedAt: now,
      isDeleted: false,
      isPublicShared: false,
      shareToken: undefined,
      sharePermission: undefined,
      syncStatus: 'pending',
      ownerMember: activeMember.id,
      ownerName: activeMember.name,
      createdBy: activeMember.name,
      userId: authUser?.id || undefined,
      isNewItem: true
    }
    await db.workspaces.add(dupWs)
    syncEngine.scheduleSync(500)
    onSelectWorkspace(newId, doc.spaceId || currentSpace.id, dupWs)
    toast.success('Copia de la nota creada')
  }

  // Move to trash
  const handleDeleteWorkspace = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    const targetWs = workspaces.find((w) => w.id === id)
    if (!canUserDeleteWorkspace(targetWs, activeMember, authUser?.id)) {
      toast.error('Solo el autor o un administrador pueden eliminar esta nota.')
      return
    }
    if (!confirm('¿Mover esta página a la papelera?')) return
    try {
      const now = getSafeTimestamp(targetWs?.updatedAt)
      await db.workspaces.update(id, {
        isDeleted: true,
        trashedFolder: undefined,
        trashedWithSpaceId: undefined,
        updatedAt: now,
        syncStatus: 'pending'
      })

      // Promover subpáginas activas para que no queden huérfanas e invisibles al borrar el padre
      const childPages = workspaces.filter((w) => w.parentId === id && !w.isDeleted)
      for (const child of childPages) {
        if (canUserEditWorkspace(child, activeMember, authUser?.id)) {
          await db.workspaces.update(child.id, {
            parentId: targetWs?.parentId || null,
            folder: child.folder || targetWs?.folder || null,
            updatedAt: getSafeTimestamp(child.updatedAt),
            syncStatus: 'pending'
          })
        }
      }

      syncEngine.scheduleSync(50)

      if (id === currentWorkspaceId) {
        const targetSpaceId = targetWs?.spaceId || currentSpace.id
        const remaining = workspaces.filter(
          (w) =>
            w.id !== id &&
            !w.isDeleted &&
            (w.spaceId || DEFAULT_SPACE_ID) === targetSpaceId &&
            isWorkspaceVisible(w, activeMember, authUser?.id)
        )
        if (remaining.length > 0) onSelectWorkspace(remaining[0].id, targetSpaceId)
      }
    } catch (err) {
      console.error('Error moving to trash', err)
    }
  }

  const getSortOrder = (item: WorkspaceItem) => {
    return typeof item.sortOrder === 'number' && !isNaN(item.sortOrder) ? item.sortOrder : (item.createdAt || 0)
  }

  const sortByOrder = useCallback(
    (a: WorkspaceItem, b: WorkspaceItem) => {
      if (docSortMode === 'title-asc' || (docSortMode as string) === 'title') {
        return (a.title || '').localeCompare(b.title || '', undefined, { numeric: true, sensitivity: 'base' })
      }
      if (docSortMode === 'title-desc') {
        return (b.title || '').localeCompare(a.title || '', undefined, { numeric: true, sensitivity: 'base' })
      }
      if (docSortMode === 'updated-desc' || (docSortMode as string) === 'date') {
        const timeA = a.updatedAt || a.createdAt || 0
        const timeB = b.updatedAt || b.createdAt || 0
        if (timeB !== timeA) return timeB - timeA
        return (a.title || '').localeCompare(b.title || '')
      }
      if (docSortMode === 'updated-asc') {
        const timeA = a.updatedAt || a.createdAt || 0
        const timeB = b.updatedAt || b.createdAt || 0
        if (timeA !== timeB) return timeA - timeB
        return (a.title || '').localeCompare(b.title || '')
      }
      if (docSortMode === 'created-desc') {
        const timeA = a.createdAt || 0
        const timeB = b.createdAt || 0
        if (timeB !== timeA) return timeB - timeA
        return (a.title || '').localeCompare(b.title || '')
      }
      if (docSortMode === 'created-asc') {
        const timeA = a.createdAt || 0
        const timeB = b.createdAt || 0
        if (timeA !== timeB) return timeA - timeB
        return (a.title || '').localeCompare(b.title || '')
      }
      const diff = getSortOrder(a) - getSortOrder(b)
      if (diff !== 0) return diff
      return (a.createdAt || 0) - (b.createdAt || 0)
    },
    [docSortMode]
  )

  // Filter: Visible items for activeMember (Team docs OR private docs owned by activeMember)
  const activeWorkspaces = workspaces.filter(
    (w) =>
      !w.isDeleted &&
      (w.spaceId || DEFAULT_SPACE_ID) === currentSpace.id &&
      isWorkspaceVisible(w, activeMember, authUser?.id)
  )
  const privateDocs = activeWorkspaces.filter((w) => w.isPrivate).sort(sortByOrder)
  const teamDocs = activeWorkspaces.filter((w) => !w.isPrivate)
  const favorites = activeWorkspaces.filter((w) => w.isFavorite)

  // Helper: folder date statistics based on notes inside it
  const getFolderTimestamps = useCallback(
    (folderPath: string) => {
      const insideDocs = teamDocs.filter((w) => {
        const f = normalizeFolderPath(w.folder)
        return f === folderPath || (f !== null && f.startsWith(folderPath + '/'))
      })
      if (insideDocs.length === 0) {
        return { maxUpdated: 0, minUpdated: 0, maxCreated: 0, minCreated: 0 }
      }
      const updatedTimes = insideDocs.map((w) => w.updatedAt || w.createdAt || 0)
      const createdTimes = insideDocs.map((w) => w.createdAt || 0)
      return {
        maxUpdated: Math.max(...updatedTimes),
        minUpdated: Math.min(...updatedTimes),
        maxCreated: Math.max(...createdTimes),
        minCreated: Math.min(...createdTimes)
      }
    },
    [teamDocs]
  )

  const getFolderLeafName = (path: string): string => {
    const parts = path.split('/')
    return parts[parts.length - 1] || path
  }

  const getParentFolderPath = (path: string): string | null => {
    const idx = path.lastIndexOf('/')
    if (idx === -1) return null
    return path.slice(0, idx)
  }

  const activeWorkspaceIds = useMemo(
    () => new Set(activeWorkspaces.map((w) => w.id)),
    [activeWorkspaces]
  )

  const allFolders = useMemo(() => {
    const rawList = new Set<string>()
    teamDocs.forEach((w) => {
      const normalized = normalizeFolderPath(w.folder)
      if (normalized) {
        rawList.add(normalized)
      }
    })
    const fullSet = new Set<string>()
    rawList.forEach((path) => {
      const parts = path.split('/')
      let cur = ''
      for (const part of parts) {
        cur = cur ? `${cur}/${part}` : part
        fullSet.add(cur)
      }
    })
    return Array.from(fullSet)
  }, [teamDocs])

  const sortFolders = useCallback(
    (folders: string[]) => {
      return [...folders].sort((a, b) => {
        if (!sortFoldersToo || docSortMode === 'custom') {
          const idxA = folderOrder.indexOf(a)
          const idxB = folderOrder.indexOf(b)
          if (idxA !== -1 && idxB !== -1) return idxA - idxB
          if (idxA !== -1) return -1
          if (idxB !== -1) return 1
          return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
        }

        const nameA = getFolderLeafName(a)
        const nameB = getFolderLeafName(b)

        if (docSortMode === 'title-asc' || (docSortMode as string) === 'title') {
          return nameA.localeCompare(nameB, undefined, { numeric: true, sensitivity: 'base' })
        }
        if (docSortMode === 'title-desc') {
          return nameB.localeCompare(nameA, undefined, { numeric: true, sensitivity: 'base' })
        }

        const statsA = getFolderTimestamps(a)
        const statsB = getFolderTimestamps(b)

        if (docSortMode === 'updated-desc' || (docSortMode as string) === 'date') {
          if (statsB.maxUpdated !== statsA.maxUpdated) return statsB.maxUpdated - statsA.maxUpdated
          return nameA.localeCompare(nameB)
        }
        if (docSortMode === 'updated-asc') {
          if (statsA.minUpdated !== statsB.minUpdated) return statsA.minUpdated - statsB.minUpdated
          return nameA.localeCompare(nameB)
        }
        if (docSortMode === 'created-desc') {
          if (statsB.maxCreated !== statsA.maxCreated) return statsB.maxCreated - statsA.maxCreated
          return nameA.localeCompare(nameB)
        }
        if (docSortMode === 'created-asc') {
          if (statsA.minCreated !== statsB.minCreated) return statsA.minCreated - statsB.minCreated
          return nameA.localeCompare(nameB)
        }

        return nameA.localeCompare(nameB)
      })
    },
    [folderOrder, docSortMode, sortFoldersToo, getFolderTimestamps]
  )

  type MixedExplorerItem =
    | { type: 'folder'; path: string; name: string; updated: number; created: number }
    | { type: 'doc'; doc: WorkspaceItem; name: string; updated: number; created: number }

  const sortMixedItems = useCallback(
    (items: MixedExplorerItem[]) => {
      return [...items].sort((a, b) => {
        if (foldersFirst) {
          if (a.type !== b.type) {
            return a.type === 'folder' ? -1 : 1
          }
        }

        if (docSortMode === 'title-asc' || (docSortMode as string) === 'title') {
          return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' })
        }
        if (docSortMode === 'title-desc') {
          return b.name.localeCompare(a.name, undefined, { numeric: true, sensitivity: 'base' })
        }
        if (docSortMode === 'updated-desc' || (docSortMode as string) === 'date') {
          if (b.updated !== a.updated) return b.updated - a.updated
          return a.name.localeCompare(b.name)
        }
        if (docSortMode === 'updated-asc') {
          if (a.updated !== b.updated) return a.updated - b.updated
          return a.name.localeCompare(b.name)
        }
        if (docSortMode === 'created-desc') {
          if (b.created !== a.created) return b.created - a.created
          return a.name.localeCompare(b.name)
        }
        if (docSortMode === 'created-asc') {
          if (a.created !== b.created) return a.created - b.created
          return a.name.localeCompare(b.name)
        }

        // custom:
        if (a.type === 'folder' && b.type === 'folder') {
          const idxA = folderOrder.indexOf(a.path)
          const idxB = folderOrder.indexOf(b.path)
          if (idxA !== -1 && idxB !== -1) return idxA - idxB
          if (idxA !== -1) return -1
          if (idxB !== -1) return 1
          return a.name.localeCompare(b.name)
        }
        if (a.type === 'doc' && b.type === 'doc') {
          return sortByOrder(a.doc, b.doc)
        }
        return a.type === 'folder' ? -1 : 1
      })
    },
    [foldersFirst, docSortMode, folderOrder, sortByOrder]
  )

  const rootPages = teamDocs
    .filter((w) => (!w.parentId || !activeWorkspaceIds.has(w.parentId)) && !normalizeFolderPath(w.folder))
    .sort(sortByOrder)

  // Direct grab & move Drag & Drop Handlers
  const handleDocDragStart = (e: React.DragEvent, doc: WorkspaceItem) => {
    draggedDocIdRef.current = doc.id
    draggedFolderNameRef.current = null
    hasJustDraggedRef.current = true
    e.dataTransfer.setData('text/plain', doc.id)
    e.dataTransfer.setData('application/seven-note-doc', doc.id)
    e.dataTransfer.effectAllowed = 'move'

    // Defer state update so HTML5 drag ghost image is created without layout flickering
    setTimeout(() => {
      setDraggedDocId(doc.id)
      setDraggedFolderName(null)
    }, 0)
  }

  const handleDocDragEnd = () => {
    draggedDocIdRef.current = null
    draggedFolderNameRef.current = null
    setDraggedDocId(null)
    setDraggedFolderName(null)
    setDropTarget(null)
    setTimeout(() => {
      hasJustDraggedRef.current = false
    }, 120)
  }

  const handleDocDragOver = (
    e: React.DragEvent,
    targetDoc: WorkspaceItem,
    targetFolder: string | null
  ) => {
    const currentDraggedId = draggedDocIdRef.current || draggedDocId
    if (!currentDraggedId || currentDraggedId === targetDoc.id) return
    e.preventDefault()
    e.stopPropagation()
    e.dataTransfer.dropEffect = 'move'

    const rect = e.currentTarget.getBoundingClientRect()
    const relY = e.clientY - rect.top
    const position: 'before' | 'after' = relY < rect.height / 2 ? 'before' : 'after'

    if (
      dropTarget?.type !== 'doc' ||
      dropTarget?.id !== targetDoc.id ||
      dropTarget?.position !== position ||
      dropTarget?.folder !== targetFolder
    ) {
      setDropTarget({
        type: 'doc',
        id: targetDoc.id,
        folder: targetFolder,
        position
      })
    }
  }

  const handleDocDrop = async (
    e: React.DragEvent,
    targetDoc: WorkspaceItem,
    targetFolder: string | null
  ) => {
    e.preventDefault()
    e.stopPropagation()

    const movingDocId =
      draggedDocIdRef.current ||
      e.dataTransfer.getData('application/seven-note-doc') ||
      e.dataTransfer.getData('text/plain') ||
      draggedDocId
    const currentPosition = dropTarget?.position || 'after'

    draggedDocIdRef.current = null
    draggedFolderNameRef.current = null
    setDraggedDocId(null)
    setDraggedFolderName(null)
    setDropTarget(null)
    setTimeout(() => {
      hasJustDraggedRef.current = false
    }, 120)

    if (!movingDocId || movingDocId === targetDoc.id) return

    const movingDoc = workspaces.find((w) => w.id === movingDocId)
    if (!movingDoc) return

    if (!canUserEditWorkspace(movingDoc, activeMember, authUser?.id)) {
      toast.error('Solo el autor o un administrador pueden mover esta nota.')
      return
    }

    // Prevent moving parent page into itself or any of its descendants
    let ancestorCursor: string | null | undefined = targetDoc.parentId
    const visitedAncestors = new Set<string>([targetDoc.id])
    while (ancestorCursor) {
      if (ancestorCursor === movingDocId) return
      if (visitedAncestors.has(ancestorCursor)) break
      visitedAncestors.add(ancestorCursor)
      const parentItem = workspaces.find((w) => w.id === ancestorCursor)
      ancestorCursor = parentItem?.parentId
    }

    const cleanTargetFolder = normalizeFolderPath(targetFolder)

    // Determine target group docs
    let groupDocs: WorkspaceItem[] = []
    if (movingDoc.isPrivate) {
      groupDocs = activeWorkspaces.filter((w) => w.isPrivate)
    } else if (targetDoc.parentId && activeWorkspaceIds.has(targetDoc.parentId)) {
      groupDocs = activeWorkspaces.filter((w) => w.parentId === targetDoc.parentId)
    } else if (cleanTargetFolder) {
      groupDocs = teamDocs.filter((w) => (!w.parentId || !activeWorkspaceIds.has(w.parentId)) && normalizeFolderPath(w.folder) === cleanTargetFolder)
    } else {
      groupDocs = teamDocs.filter((w) => (!w.parentId || !activeWorkspaceIds.has(w.parentId)) && !normalizeFolderPath(w.folder))
    }

    // Sort according to current order
    groupDocs.sort(sortByOrder)

    // Remove movingDoc if already in this group
    groupDocs = groupDocs.filter((w) => w.id !== movingDocId)

    // Insert movingDoc at target position relative to targetDoc
    const targetIdx = groupDocs.findIndex((w) => w.id === targetDoc.id)
    const insertIdx = targetIdx === -1
      ? groupDocs.length
      : currentPosition === 'before'
        ? targetIdx
        : targetIdx + 1

    const nextParentId = targetDoc.parentId && activeWorkspaceIds.has(targetDoc.parentId) ? targetDoc.parentId : null
    const updatedMovingDoc: WorkspaceItem = {
      ...movingDoc,
      folder: movingDoc.isPrivate ? null : cleanTargetFolder,
      parentId: movingDoc.isPrivate ? null : nextParentId
    }
    groupDocs.splice(insertIdx, 0, updatedMovingDoc)

    // Assign spaced sortOrder values only for editable docs, and only change folder/parentId on movingDoc
    const now = Date.now()
    const updates: Array<{ key: string; changes: Record<string, any> }> = []
    groupDocs.forEach((w, idx) => {
      if (w.id === movingDocId) {
        updates.push({
          key: w.id,
          changes: {
            folder: movingDoc.isPrivate ? null : cleanTargetFolder,
            parentId: movingDoc.isPrivate ? null : nextParentId,
            sortOrder: (idx + 1) * 1000,
            updatedAt: now,
            syncStatus: 'pending' as const
          }
        })
      } else if (canUserEditWorkspace(w, activeMember, authUser?.id)) {
        updates.push({
          key: w.id,
          changes: {
            sortOrder: (idx + 1) * 1000,
            updatedAt: now,
            syncStatus: 'pending' as const
          }
        })
      }
    })

    try {
      if (updates.length > 0) {
        await db.workspaces.bulkUpdate(updates)
        syncEngine.scheduleSync(500)
      }
      setDocSortMode('custom')
      try {
        localStorage.setItem('seven_note_doc_sort_mode', 'custom')
      } catch {}
    } catch (err) {
      console.error('Error reordering document', err)
    }
  }

  // Folder hierarchy move & rename handler
  const moveOrRenameFolderHierarchy = async (oldPathRaw: string, newPathRaw: string) => {
    const oldPath = normalizeFolderPath(oldPathRaw)
    const newPath = normalizeFolderPath(newPathRaw)
    if (!oldPath || !newPath || oldPath === newPath) return

    const spaceDocs = await db.workspaces
      .where('spaceId')
      .equals(currentSpace.id)
      .and((w) => !w.isPrivate)
      .toArray()

    const affectedDocs = spaceDocs.filter((w) => {
      const f = normalizeFolderPath(w.folder)
      return f === oldPath || (f !== null && f.startsWith(oldPath + '/'))
    })

    const uneditableActive = affectedDocs.filter(
      (w) => !w.isDeleted && !canUserEditWorkspace(w, activeMember, authUser?.id)
    )
    if (uneditableActive.length > 0) {
      toast.error('Esta carpeta contiene notas de otros miembros que no puedes modificar.')
      return
    }

    const updates = affectedDocs
      .filter((w) => canUserEditWorkspace(w, activeMember, authUser?.id))
      .map((w) => {
        const currentFolder = normalizeFolderPath(w.folder) || oldPath
        let updatedFolder = newPath
        if (currentFolder !== oldPath && currentFolder.startsWith(oldPath + '/')) {
          const suffix = currentFolder.slice(oldPath.length)
          updatedFolder = `${newPath}${suffix}`
        }
        return {
          key: w.id,
          changes: {
            folder: updatedFolder,
            updatedAt: getSafeTimestamp(w.updatedAt),
            syncStatus: 'pending' as const
          }
        }
      })

    if (updates.length > 0) {
      await db.workspaces.bulkUpdate(updates)
      syncEngine.scheduleSync(50)
    }

    // Update folderOrder in state, localStorage, and synced space
    persistFolderOrder((prev) => {
      const next = prev.map((f) => {
        if (f === oldPath) return newPath
        if (f.startsWith(oldPath + '/')) {
          return `${newPath}${f.slice(oldPath.length)}`
        }
        return f
      })
      if (!next.includes(newPath)) {
        next.push(newPath)
      }
      return next
    })

    // Update folderColors in state, localStorage, and synced space
    const hasAffectedColors = Object.keys(folderColors).some(
      (k) => k === oldPath || k.startsWith(oldPath + '/')
    )
    if (hasAffectedColors) {
      persistFolderColors((prev) => {
        const next: Record<string, number> = {}
        for (const [key, val] of Object.entries(prev)) {
          if (key === oldPath) {
            next[newPath] = val
          } else if (key.startsWith(oldPath + '/')) {
            next[`${newPath}${key.slice(oldPath.length)}`] = val
          } else {
            next[key] = val
          }
        }
        return next
      })
    }

    // Update folderOpenMap
    setFolderOpenMap((prev) => {
      const next = { ...prev }
      Object.keys(prev).forEach((key) => {
        if (key === oldPath) {
          next[newPath] = prev[oldPath]
          delete next[oldPath]
        } else if (key.startsWith(oldPath + '/')) {
          const mappedKey = `${newPath}${key.slice(oldPath.length)}`
          next[mappedKey] = prev[key]
          delete next[key]
        }
      })
      next[newPath] = true
      return next
    })
  }

  // Helper to construct a clean, hierarchical full folder order (DFS traversal)
  // that preserves previous order for all levels while updating the specific target parent level
  const buildFullFolderOrder = useCallback(
    (
      targetParent: string | null,
      newSiblingsOrder: string[],
      currentFolderOrder: string[],
      foldersPool: string[]
    ): string[] => {
      const getLevelFolders = (parent: string | null): string[] => {
        if (parent === targetParent) {
          return newSiblingsOrder
        }
        const siblings = foldersPool.filter((f) => getParentFolderPath(f) === parent)
        return [...siblings].sort((a, b) => {
          const idxA = currentFolderOrder.indexOf(a)
          const idxB = currentFolderOrder.indexOf(b)
          if (idxA !== -1 && idxB !== -1) return idxA - idxB
          if (idxA !== -1) return -1
          if (idxB !== -1) return 1
          return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
        })
      }

      const result: string[] = []
      const visited = new Set<string>()

      const traverse = (parent: string | null) => {
        const levelItems = getLevelFolders(parent)
        for (const item of levelItems) {
          if (!visited.has(item)) {
            visited.add(item)
            result.push(item)
            traverse(item)
          }
        }
      }

      traverse(null)

      for (const f of foldersPool) {
        if (!visited.has(f)) {
          visited.add(f)
          result.push(f)
        }
      }

      return result
    },
    []
  )

  // Folder header drag and drop handlers
  const handleFolderHeaderDragOver = (e: React.DragEvent, folderName: string) => {
    const currentDraggedDoc = draggedDocIdRef.current || draggedDocId
    const currentDraggedFolder = draggedFolderNameRef.current || draggedFolderName
    if (!currentDraggedDoc && !currentDraggedFolder) return
    e.preventDefault()
    e.stopPropagation()
    e.dataTransfer.dropEffect = 'move'

    if (currentDraggedDoc) {
      if (dropTarget?.type !== 'folderHeader' || dropTarget?.folder !== folderName) {
        setDropTarget({
          type: 'folderHeader',
          folder: folderName,
          position: 'inside'
        })
      }
    } else if (currentDraggedFolder && currentDraggedFolder !== folderName) {
      // Disallow dragging a folder into its own descendant
      if (folderName.startsWith(currentDraggedFolder + '/')) return

      const rect = e.currentTarget.getBoundingClientRect()
      const relY = e.clientY - rect.top
      const height = rect.height

      let position: 'before' | 'after' | 'inside'
      if (relY < height * 0.35) {
        position = 'before'
      } else if (relY > height * 0.65) {
        position = 'after'
      } else {
        position = 'inside'
      }

      if (dropTarget?.folder !== folderName || dropTarget?.position !== position) {
        setDropTarget({
          type: 'folder',
          folder: folderName,
          position
        })
      }
    }
  }

  const handleFolderHeaderDrop = async (e: React.DragEvent, folderName: string) => {
    e.preventDefault()
    e.stopPropagation()

    const movingFolder =
      draggedFolderNameRef.current ||
      draggedFolderName ||
      e.dataTransfer.getData('application/seven-note-folder')
    const movingDocId =
      draggedDocIdRef.current ||
      draggedDocId ||
      e.dataTransfer.getData('application/seven-note-doc') ||
      (!movingFolder ? e.dataTransfer.getData('text/plain') : null)
    const currentPosition = dropTarget?.position || 'after'

    draggedDocIdRef.current = null
    draggedFolderNameRef.current = null
    setDraggedDocId(null)
    setDraggedFolderName(null)
    setDropTarget(null)
    setTimeout(() => {
      hasJustDraggedRef.current = false
    }, 120)

    if (movingFolder && movingFolder !== folderName) {
      // Disallow moving into own descendant
      if (folderName.startsWith(movingFolder + '/')) return

      if (currentPosition === 'inside') {
        const leafName = getFolderLeafName(movingFolder)
        let targetPath = `${folderName}/${leafName}`
        if (allFolders.includes(targetPath) && targetPath !== movingFolder) {
          let count = 2
          while (allFolders.includes(`${targetPath} ${count}`)) {
            count++
          }
          targetPath = `${targetPath} ${count}`
        }
        await moveOrRenameFolderHierarchy(movingFolder, targetPath)
        setFolderOpenMap((prev) => ({ ...prev, [folderName]: true, [targetPath]: true }))
        toast.success(`Carpeta "${leafName}" movida dentro de "${getFolderLeafName(folderName)}"`)
        return
      }

      // Reorder before or after folderName at target folder's level
      const targetParent = getParentFolderPath(folderName)
      const movingParent = getParentFolderPath(movingFolder)
      const leafName = getFolderLeafName(movingFolder)

      let effectiveMovingFolder = movingFolder

      if (targetParent !== movingParent) {
        let newPath = targetParent ? `${targetParent}/${leafName}` : leafName
        if (allFolders.includes(newPath) && newPath !== movingFolder) {
          let count = 2
          while (allFolders.includes(`${newPath} ${count}`)) {
            count++
          }
          newPath = `${newPath} ${count}`
        }
        await moveOrRenameFolderHierarchy(movingFolder, newPath)
        effectiveMovingFolder = newPath
      }

      // Ensure all current folders are in the pool
      const foldersPoolSet = new Set<string>(allFolders)
      foldersPoolSet.add(effectiveMovingFolder)
      foldersPoolSet.add(folderName)
      const foldersPool = Array.from(foldersPoolSet)

      // Get siblings for this level
      const siblings = foldersPool.filter((f) => getParentFolderPath(f) === targetParent)
      // Visual current order of siblings
      const currentOrderedSiblings = sortFolders(siblings)

      // Remove moving folder from list of siblings
      const withoutMoving = currentOrderedSiblings.filter(
        (f) => f !== effectiveMovingFolder && f !== movingFolder
      )

      // Find index of target folder
      const targetIdx = withoutMoving.indexOf(folderName)
      const insertIndex =
        targetIdx === -1
          ? withoutMoving.length
          : currentPosition === 'before'
            ? targetIdx
            : targetIdx + 1

      const newSiblingsOrder = [...withoutMoving]
      newSiblingsOrder.splice(insertIndex, 0, effectiveMovingFolder)

      // Build complete consistent folder order
      const updatedFolderOrder = buildFullFolderOrder(
        targetParent,
        newSiblingsOrder,
        folderOrder,
        foldersPool
      )

      persistFolderOrder(updatedFolderOrder)
      setDocSortMode('custom')

      try {
        localStorage.setItem('seven_note_doc_sort_mode', 'custom')
      } catch (err) {
        console.warn('Error saving sort mode', err)
      }

      toast.success(
        `Carpeta "${leafName}" colocada ${currentPosition === 'before' ? 'encima' : 'debajo'} de "${getFolderLeafName(folderName)}"`
      )
      return
    }

    if (movingDocId) {
      const movingDoc = workspaces.find((w) => w.id === movingDocId)
      if (!movingDoc) return
      if (!canUserEditWorkspace(movingDoc, activeMember, authUser?.id)) {
        toast.error('Solo el autor o un administrador pueden mover esta nota.')
        return
      }
      if (movingDoc.isPrivate) {
        toast.info('Las notas privadas permanecen en "Mis Notas Privadas".')
        return
      }

      const cleanTargetFolder = normalizeFolderPath(folderName)
      const existingInFolder = teamDocs
        .filter((w) => normalizeFolderPath(w.folder) === cleanTargetFolder && w.id !== movingDocId)
        .sort(sortByOrder)

      const maxOrder = existingInFolder.length > 0
        ? Math.max(...existingInFolder.map((w, idx) => (typeof w.sortOrder === 'number' ? w.sortOrder : (idx + 1) * 1000)))
        : 0

      await db.workspaces.update(movingDocId, {
        folder: cleanTargetFolder,
        parentId: null,
        sortOrder: maxOrder + 1000,
        updatedAt: Date.now(),
        syncStatus: 'pending'
      })
      syncEngine.scheduleSync(500)
      if (cleanTargetFolder) {
        setFolderOpenMap((prev) => ({ ...prev, [cleanTargetFolder]: true }))
      }
    }
  }

  const handleFolderDragStart = (e: React.DragEvent, folderName: string) => {
    draggedFolderNameRef.current = folderName
    draggedDocIdRef.current = null
    hasJustDraggedRef.current = true
    e.dataTransfer.setData('application/seven-note-folder', folderName)
    e.dataTransfer.effectAllowed = 'move'
    setTimeout(() => {
      setDraggedFolderName(folderName)
      setDraggedDocId(null)
    }, 0)
  }

  const handleFolderDragEnd = () => {
    draggedFolderNameRef.current = null
    draggedDocIdRef.current = null
    setDraggedFolderName(null)
    setDraggedDocId(null)
    setDropTarget(null)
    setTimeout(() => {
      hasJustDraggedRef.current = false
    }, 120)
  }

  const handleEmptyFolderDragOver = (e: React.DragEvent, folderName: string) => {
    if (!draggedDocIdRef.current && !draggedDocId) return
    e.preventDefault()
    e.stopPropagation()
    e.dataTransfer.dropEffect = 'move'
    if (dropTarget?.type !== 'folderHeader' || dropTarget?.folder !== folderName) {
      setDropTarget({
        type: 'folderHeader',
        folder: folderName,
        position: 'inside'
      })
    }
  }

  const handleRootHeaderDragOver = (e: React.DragEvent) => {
    const currentDraggedDoc = draggedDocIdRef.current || draggedDocId
    const currentDraggedFolder = draggedFolderNameRef.current || draggedFolderName
    if (!currentDraggedDoc && !currentDraggedFolder) return
    e.preventDefault()
    e.stopPropagation()
    e.dataTransfer.dropEffect = 'move'
    if (dropTarget?.type !== 'root') {
      setDropTarget({
        type: 'root',
        position: 'inside'
      })
    }
  }

  const handleRootHeaderDrop = async (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()

    const movingFolder =
      draggedFolderNameRef.current ||
      draggedFolderName ||
      e.dataTransfer.getData('application/seven-note-folder')
    const movingDocId =
      draggedDocIdRef.current ||
      draggedDocId ||
      e.dataTransfer.getData('application/seven-note-doc') ||
      (!movingFolder ? e.dataTransfer.getData('text/plain') : null)

    draggedDocIdRef.current = null
    draggedFolderNameRef.current = null
    setDraggedDocId(null)
    setDraggedFolderName(null)
    setDropTarget(null)
    setTimeout(() => {
      hasJustDraggedRef.current = false
    }, 120)

    if (movingFolder) {
      if (movingFolder.includes('/')) {
        const leaf = getFolderLeafName(movingFolder)
        let newRoot = leaf
        if (allFolders.some((f) => f === newRoot && f !== movingFolder)) {
          let c = 2
          while (allFolders.some((f) => f === `${leaf} ${c}`)) {
            c++
          }
          newRoot = `${leaf} ${c}`
        }
        await moveOrRenameFolderHierarchy(movingFolder, newRoot)
        toast.success(`Carpeta "${leaf}" movida a la raíz`)
      }
      return
    }

    if (movingDocId) {
      const movingDoc = workspaces.find((w) => w.id === movingDocId)
      if (!movingDoc || (!normalizeFolderPath(movingDoc.folder) && !movingDoc.parentId)) return
      if (!canUserEditWorkspace(movingDoc, activeMember, authUser?.id)) {
        toast.error('Solo el autor o un administrador pueden mover esta nota.')
        return
      }

      const existingRoot = teamDocs
        .filter((w) => !w.parentId && !normalizeFolderPath(w.folder) && w.id !== movingDocId)
        .sort(sortByOrder)

      const maxOrder = existingRoot.length > 0
        ? Math.max(...existingRoot.map((w, idx) => (typeof w.sortOrder === 'number' ? w.sortOrder : (idx + 1) * 1000)))
        : 0

      await db.workspaces.update(movingDocId, {
        folder: null,
        parentId: null,
        sortOrder: maxOrder + 1000,
        updatedAt: Date.now(),
        syncStatus: 'pending'
      })
      syncEngine.scheduleSync(500)
      setDocSortMode('custom')
      try {
        localStorage.setItem('seven_note_doc_sort_mode', 'custom')
      } catch {}
      toast.success('Documento movido fuera de la carpeta')
    }
  }

  const toggleFolder = (folderName: string) => {
    setFolderOpenMap((prev) => ({
      ...prev,
      [folderName]: prev[folderName] === undefined ? false : !prev[folderName]
    }))
  }

  const handleCreateFolder = async (name: string) => {
    if (folderSubmitLockRef.current) return
    folderSubmitLockRef.current = true
    try {
      const trimmed = normalizeFolderPath(name.replace(/\//g, ' '))
      if (!trimmed) {
        setIsCreatingFolder(false)
        setNewFolderName('')
        return
      }

      setFolderOpenMap((prev) => ({ ...prev, [trimmed]: true }))
      setIsCreatingFolder(false)
      setNewFolderName('')

      persistFolderOrder((prev) => (prev.includes(trimmed) ? prev : [...prev, trimmed]))

      await handleCreateWorkspace(null, trimmed, 'doc', false)
      toast.success(`Carpeta "${trimmed}" creada`)
    } finally {
      setTimeout(() => {
        folderSubmitLockRef.current = false
      }, 150)
    }
  }

  const handleCreateSubfolder = async (parentPath: string, name: string) => {
    if (folderSubmitLockRef.current) return
    folderSubmitLockRef.current = true
    try {
      const trimmed = name.replace(/\//g, ' ').trim()
      if (!trimmed) {
        setCreatingSubfolderParent(null)
        setNewSubfolderName('')
        return
      }

      const fullPath = normalizeFolderPath(`${parentPath}/${trimmed}`)
      if (!fullPath) return
      setFolderOpenMap((prev) => ({ ...prev, [parentPath]: true, [fullPath]: true }))
      setCreatingSubfolderParent(null)
      setNewSubfolderName('')

      persistFolderOrder((prev) => (prev.includes(fullPath) ? prev : [...prev, fullPath]))

      await handleCreateWorkspace(null, fullPath, 'doc', false)
      toast.success(`Subcarpeta "${trimmed}" creada`)
    } finally {
      setTimeout(() => {
        folderSubmitLockRef.current = false
      }, 150)
    }
  }

  const handleRenameFolder = async (oldPath: string, newLeafName: string) => {
    const trimmed = newLeafName.replace(/\//g, ' ').trim()
    if (!trimmed) return
    const parent = getParentFolderPath(oldPath)
    const newPath = normalizeFolderPath(parent ? `${parent}/${trimmed}` : trimmed)
    if (!newPath || newPath === oldPath) return

    await moveOrRenameFolderHierarchy(oldPath, newPath)
    toast.success(`Carpeta renombrada a "${trimmed}"`)
  }

  const handleDeleteFolder = async (folderPath: string) => {
    const cleanPath = normalizeFolderPath(folderPath)
    if (!cleanPath) return
    const leaf = getFolderLeafName(cleanPath)
    if (!confirm(`¿Mover la carpeta "${leaf}" y sus notas a la papelera?`)) return

    const spaceDocs = await db.workspaces
      .where('spaceId')
      .equals(currentSpace.id)
      .toArray()

    const activeDocsInFolder = spaceDocs.filter((w) => {
      if (w.isDeleted) return false
      const f = normalizeFolderPath(w.folder)
      return f === cleanPath || (f !== null && f.startsWith(cleanPath + '/'))
    })

    const undeletableActive = activeDocsInFolder.filter(
      (w) => !canUserDeleteWorkspace(w, activeMember, authUser?.id)
    )
    if (undeletableActive.length > 0) {
      toast.error('Esta carpeta contiene notas de otros miembros que no puedes eliminar.')
      return
    }

    try {
      if (activeDocsInFolder.length > 0) {
        await db.workspaces.bulkUpdate(
          activeDocsInFolder.map((w) => ({
            key: w.id,
            changes: {
              isDeleted: true,
              trashedFolder: cleanPath,
              trashedWithSpaceId: undefined,
              updatedAt: getSafeTimestamp(w.updatedAt),
              syncStatus: 'pending' as const
            }
          }))
        )
        syncEngine.scheduleSync(50)
      }

      persistFolderOrder((prev) =>
        prev.filter((f) => f !== cleanPath && !f.startsWith(cleanPath + '/'))
      )

      setFolderOpenMap((prev) => {
        const next = { ...prev }
        Object.keys(next).forEach((k) => {
          if (k === cleanPath || k.startsWith(cleanPath + '/')) {
            delete next[k]
          }
        })
        return next
      })

      if (activeDocsInFolder.some((w) => w.id === currentWorkspaceId)) {
        const deletedIds = new Set(activeDocsInFolder.map((w) => w.id))
        const remaining = workspaces.filter(
          (w) =>
            !deletedIds.has(w.id) &&
            !w.isDeleted &&
            (w.spaceId || DEFAULT_SPACE_ID) === currentSpace.id &&
            isWorkspaceVisible(w, activeMember, authUser?.id)
        )
        if (remaining.length > 0) {
          onSelectWorkspace(remaining[0].id, currentSpace.id)
        }
      }

      toast.success(`Carpeta "${leaf}" movida a la papelera`)
    } catch (err) {
      console.error('Error moving folder to trash', err)
    }
  }

  // Permisos y acciones para mover archivos o carpetas a otros espacios de trabajo
  // - Admin: puede mover cualquier carpeta o archivo compartido (y sus propios archivos privados).
  // - Trabajador: solo puede mover carpetas o archivos que haya creado él mismo.
  const canMoveDocToOtherSpace = useCallback(
    (doc?: WorkspaceItem | null): boolean => {
      if (!doc || doc.isDeleted) return false
      if (!canUserEditWorkspace(doc, activeMember, authUser?.id)) return false
      if (isUserAdmin(activeMember)) return true

      // Verificar que todas las subpáginas activas del archivo también pertenezcan al trabajador
      const visited = new Set<string>([doc.id])
      const queue = [doc.id]
      while (queue.length > 0) {
        const pid = queue.shift()!
        for (const w of activeWorkspaces) {
          if (w.parentId === pid && !visited.has(w.id)) {
            if (!canUserEditWorkspace(w, activeMember, authUser?.id)) return false
            visited.add(w.id)
            queue.push(w.id)
          }
        }
      }
      return true
    },
    [activeMember, authUser?.id, activeWorkspaces]
  )

  const canMoveFolderToOtherSpace = useCallback(
    (folderPath?: string | null): boolean => {
      const cleanPath = normalizeFolderPath(folderPath)
      if (!cleanPath) return false
      if (isUserAdmin(activeMember)) return true

      const directDocs = teamDocs.filter((w) => {
        const f = normalizeFolderPath(w.folder)
        return f === cleanPath || (f !== null && f.startsWith(cleanPath + '/'))
      })

      if (directDocs.length === 0) {
        return canUserManageSpace(currentSpace, activeMember, authUser?.id)
      }

      const movedIds = new Set<string>(directDocs.map((w) => w.id))
      const queue = directDocs.map((w) => w.id)
      while (queue.length > 0) {
        const pid = queue.shift()!
        for (const w of activeWorkspaces) {
          if (w.parentId === pid && !movedIds.has(w.id)) {
            movedIds.add(w.id)
            queue.push(w.id)
          }
        }
      }

      for (const id of movedIds) {
        const doc = activeWorkspaces.find((w) => w.id === id)
        if (doc && !canUserEditWorkspace(doc, activeMember, authUser?.id)) {
          return false
        }
      }
      return true
    },
    [activeMember, authUser?.id, teamDocs, activeWorkspaces, currentSpace]
  )

  const handleMoveDocToSpace = async (docId: string, targetSpaceId: string) => {
    if (!docId || !targetSpaceId || targetSpaceId === currentSpace.id) return

    const [doc, targetSpace] = await Promise.all([
      db.workspaces.get(docId),
      db.spaces.get(targetSpaceId)
    ])

    if (!doc || doc.isDeleted) return
    if (!targetSpace || targetSpace.isDeleted || !isSpaceVisible(targetSpace, activeMember, authUser?.id)) {
      toast.error('No tienes acceso al espacio de destino.')
      return
    }

    if (!canUserEditWorkspace(doc, activeMember, authUser?.id)) {
      toast.error('Solo el autor o un administrador pueden mover este archivo.')
      return
    }

    const sourceSpaceId = doc.spaceId || currentSpace.id
    const sourceDocs = await db.workspaces
      .where('spaceId')
      .equals(sourceSpaceId)
      .and((w) => !w.isDeleted)
      .toArray()

    const descendantIds = new Set<string>()
    const queue = [doc.id]
    while (queue.length > 0) {
      const pid = queue.shift()!
      for (const candidate of sourceDocs) {
        if (candidate.parentId === pid && !descendantIds.has(candidate.id)) {
          descendantIds.add(candidate.id)
          queue.push(candidate.id)
        }
      }
    }

    const descendants = sourceDocs.filter((w) => descendantIds.has(w.id))
    if (
      targetSpace.isPrivate &&
      (!isWorkspaceOwner(doc, activeMember, authUser?.id) ||
        descendants.some((d) => !isWorkspaceOwner(d, activeMember, authUser?.id)))
    ) {
      toast.error('No puedes mover notas de otros usuarios a un espacio privado.')
      return
    }
    if (!isUserAdmin(activeMember) && descendants.some((d) => !canUserEditWorkspace(d, activeMember, authUser?.id))) {
      toast.error('Este archivo contiene subpáginas de otros miembros que no puedes mover.')
      return
    }

    const targetRootDocs = await db.workspaces
      .where('spaceId')
      .equals(targetSpaceId)
      .and((w) => !w.isDeleted && !w.parentId && !normalizeFolderPath(w.folder))
      .toArray()

    const maxOrder = targetRootDocs.reduce(
      (max, w, idx) => Math.max(max, typeof w.sortOrder === 'number' ? w.sortOrder : (idx + 1) * 1000),
      0
    )

    try {
      const updates: { key: string; changes: Partial<WorkspaceItem> }[] = [
        {
          key: doc.id,
          changes: {
            spaceId: targetSpaceId,
            parentId: null,
            folder: null,
            sortOrder: maxOrder + 1000,
            updatedAt: getSafeTimestamp(doc.updatedAt),
            syncStatus: 'pending' as const
          }
        },
        ...descendants.map((d) => ({
          key: d.id,
          changes: {
            spaceId: targetSpaceId,
            folder: null,
            updatedAt: getSafeTimestamp(d.updatedAt),
            syncStatus: 'pending' as const
          }
        }))
      ]

      await db.workspaces.bulkUpdate(updates)
      syncEngine.scheduleSync(50)

      if (currentWorkspaceId === doc.id || descendantIds.has(currentWorkspaceId)) {
        const movedSet = new Set([doc.id, ...descendantIds])
        const remaining = workspaces.filter(
          (w) =>
            !movedSet.has(w.id) &&
            !w.isDeleted &&
            (w.spaceId || DEFAULT_SPACE_ID) === currentSpace.id &&
            isWorkspaceVisible(w, activeMember, authUser?.id)
        )
        if (remaining.length > 0) {
          onSelectWorkspace(remaining[0].id, currentSpace.id)
        }
      }

      toast.success(`"${doc.title || 'Sin título'}" movido a "${targetSpace.name}"`, {
        action: {
          label: 'Ir',
          onClick: () => {
            onSelectSpace?.(targetSpaceId)
            onSelectWorkspace(doc.id, targetSpaceId)
          }
        }
      })
    } catch (err) {
      console.error('Error moving document to another space', err)
      toast.error('No se pudo mover el archivo.')
    }
  }

  const handleMoveFolderToSpace = async (folderPath: string, targetSpaceId: string) => {
    const cleanPath = normalizeFolderPath(folderPath)
    if (!cleanPath || !targetSpaceId || targetSpaceId === currentSpace.id) return

    const targetSpace = await db.spaces.get(targetSpaceId)
    if (!targetSpace || targetSpace.isDeleted || !isSpaceVisible(targetSpace, activeMember, authUser?.id)) {
      toast.error('No tienes acceso al espacio de destino.')
      return
    }

    const sourceDocs = await db.workspaces
      .where('spaceId')
      .equals(currentSpace.id)
      .and((w) => !w.isDeleted)
      .toArray()

    const directFolderDocs = sourceDocs.filter((w) => {
      if (w.isPrivate) return false
      const f = normalizeFolderPath(w.folder)
      return f === cleanPath || (f !== null && f.startsWith(cleanPath + '/'))
    })

    const movedIds = new Set<string>(directFolderDocs.map((w) => w.id))
    const queue = directFolderDocs.map((w) => w.id)
    while (queue.length > 0) {
      const pid = queue.shift()!
      for (const candidate of sourceDocs) {
        if (candidate.parentId === pid && !movedIds.has(candidate.id)) {
          movedIds.add(candidate.id)
          queue.push(candidate.id)
        }
      }
    }

    const allMovedDocs = sourceDocs.filter((w) => movedIds.has(w.id))

    if (
      targetSpace.isPrivate &&
      allMovedDocs.some((w) => !isWorkspaceOwner(w, activeMember, authUser?.id))
    ) {
      toast.error('Esta carpeta contiene notas de otros usuarios y no se puede mover a un espacio privado.')
      return
    }

    if (!isUserAdmin(activeMember)) {
      if (allMovedDocs.length === 0) {
        if (!canUserManageSpace(currentSpace, activeMember, authUser?.id)) {
          toast.error('Solo puedes mover carpetas que hayas creado.')
          return
        }
      } else if (allMovedDocs.some((w) => !canUserEditWorkspace(w, activeMember, authUser?.id))) {
        toast.error('Esta carpeta contiene notas de otros miembros que no puedes mover.')
        return
      }
    }

    // Calcular nombre único en el espacio de destino para evitar colisiones
    const targetSpaceDocs = await db.workspaces
      .where('spaceId')
      .equals(targetSpaceId)
      .and((w) => !w.isDeleted && !w.isPrivate)
      .toArray()

    const existingTargetFolders = new Set<string>()
    for (const w of targetSpaceDocs) {
      const f = normalizeFolderPath(w.folder)
      if (f) {
        const parts = f.split('/')
        let cur = ''
        for (const p of parts) {
          cur = cur ? `${cur}/${p}` : p
          existingTargetFolders.add(cur)
        }
      }
    }
    if (Array.isArray(targetSpace.folderOrder)) {
      for (const f of targetSpace.folderOrder) {
        const norm = normalizeFolderPath(f)
        if (norm) existingTargetFolders.add(norm)
      }
    }

    const leaf = getFolderLeafName(cleanPath)
    let destRootPath = leaf
    if (existingTargetFolders.has(destRootPath)) {
      let c = 2
      while (existingTargetFolders.has(`${leaf} ${c}`)) {
        c++
      }
      destRootPath = `${leaf} ${c}`
    }

    try {
      const mappedFolderPaths = new Set<string>([destRootPath])

      if (allMovedDocs.length > 0) {
        const updates = allMovedDocs.map((w) => {
          const currentFolder = normalizeFolderPath(w.folder)
          let updatedFolder: string | null = null
          if (currentFolder === cleanPath) {
            updatedFolder = destRootPath
          } else if (currentFolder && currentFolder.startsWith(cleanPath + '/')) {
            updatedFolder = `${destRootPath}${currentFolder.slice(cleanPath.length)}`
            mappedFolderPaths.add(updatedFolder)
          }

          const nextParentId = w.parentId && movedIds.has(w.parentId) ? w.parentId : null

          return {
            key: w.id,
            changes: {
              spaceId: targetSpaceId,
              folder: updatedFolder,
              parentId: nextParentId,
              updatedAt: getSafeTimestamp(w.updatedAt),
              syncStatus: 'pending' as const
            }
          }
        })
        await db.workspaces.bulkUpdate(updates)
      }

      // Preservar colores personalizados de carpeta (y subcarpetas) al mover de espacio
      const movedColors: Record<string, number> = {}
      const hasMovedColors = Object.keys(folderColors).some(
        (k) => k === cleanPath || k.startsWith(cleanPath + '/')
      )
      if (hasMovedColors) {
        for (const [k, v] of Object.entries(folderColors)) {
          if (k === cleanPath) {
            movedColors[destRootPath] = v
          } else if (k.startsWith(cleanPath + '/')) {
            movedColors[`${destRootPath}${k.slice(cleanPath.length)}`] = v
          }
        }
        persistFolderColors((prev) => {
          const next: Record<string, number> = {}
          for (const [k, v] of Object.entries(prev)) {
            if (k !== cleanPath && !k.startsWith(cleanPath + '/')) {
              next[k] = v
            }
          }
          return next
        })
      }

      // Actualizar folderOrder del espacio origen
      persistFolderOrder((prev) =>
        prev.filter((f) => f !== cleanPath && !f.startsWith(cleanPath + '/'))
      )

      // Actualizar folderOrder y folderColors del espacio destino
      const sourceSubfoldersInOrder = folderOrder
        .filter((f) => f === cleanPath || f.startsWith(cleanPath + '/'))
        .map((f) => (f === cleanPath ? destRootPath : `${destRootPath}${f.slice(cleanPath.length)}`))

      const destNewPaths = Array.from(new Set([destRootPath, ...sourceSubfoldersInOrder, ...mappedFolderPaths]))
      const prevTargetOrder = Array.isArray(targetSpace.folderOrder)
        ? targetSpace.folderOrder.map((f) => normalizeFolderPath(f)).filter((f): f is string => Boolean(f))
        : []
      const nextTargetOrder = Array.from(new Set([...prevTargetOrder, ...destNewPaths]))

      const prevTargetColors = normalizeFolderColorsMap(targetSpace.folderColors) || {}
      const nextTargetColors = hasMovedColors ? { ...prevTargetColors, ...movedColors } : undefined

      try {
        localStorage.setItem(`seven_note_folder_order_${targetSpaceId}`, JSON.stringify(nextTargetOrder))
        if (nextTargetColors) {
          localStorage.setItem(`seven_note_folder_colors_${targetSpaceId}`, JSON.stringify(nextTargetColors))
        }
      } catch {}

      if (canUserManageSpace(targetSpace, activeMember, authUser?.id)) {
        await db.spaces.update(targetSpaceId, {
          folderOrder: nextTargetOrder,
          ...(nextTargetColors ? { folderColors: nextTargetColors } : {}),
          updatedAt: getSafeTimestamp(targetSpace.updatedAt),
          syncStatus: 'pending'
        })
      }

      syncEngine.scheduleSync(50)

      setFolderOpenMap((prev) => {
        const next = { ...prev }
        Object.keys(next).forEach((k) => {
          if (k === cleanPath || k.startsWith(cleanPath + '/')) {
            delete next[k]
          }
        })
        next[destRootPath] = true
        return next
      })

      if (movedIds.has(currentWorkspaceId)) {
        const remaining = workspaces.filter(
          (w) =>
            !movedIds.has(w.id) &&
            !w.isDeleted &&
            (w.spaceId || DEFAULT_SPACE_ID) === currentSpace.id &&
            isWorkspaceVisible(w, activeMember, authUser?.id)
        )
        if (remaining.length > 0) {
          onSelectWorkspace(remaining[0].id, currentSpace.id)
        }
      }

      toast.success(`Carpeta "${leaf}" movida a "${targetSpace.name}"`, {
        action: {
          label: 'Ir',
          onClick: () => {
            onSelectSpace?.(targetSpaceId)
            if (allMovedDocs.length > 0) {
              onSelectWorkspace(allMovedDocs[0].id, targetSpaceId)
            }
          }
        }
      })
    } catch (err) {
      console.error('Error moving folder to another space', err)
      toast.error('No se pudo mover la carpeta.')
    }
  }

  // Document row renderer with subpages support
  const renderDocNode = (doc: WorkspaceItem, folderPath: string | null = null) => {
    const isActive = doc.id === currentWorkspaceId
    const isBeingDragged = draggedDocId === doc.id
    const isDropTargetBefore = dropTarget?.id === doc.id && dropTarget?.position === 'before'
    const isDropTargetAfter = dropTarget?.id === doc.id && dropTarget?.position === 'after'
    const subpages = activeWorkspaces
      .filter((w) => w.parentId === doc.id)
      .sort(sortByOrder)

    return (
      <div key={doc.id} className="space-y-0.5">
        <div
          draggable={true}
          onDragStart={(e) => handleDocDragStart(e, doc)}
          onDragEnd={handleDocDragEnd}
          onDragOver={(e) => handleDocDragOver(e, doc, folderPath)}
          onDrop={(e) => handleDocDrop(e, doc, folderPath)}
          onClick={() => {
            if (hasJustDraggedRef.current) return
            onSelectWorkspace(doc.id)
          }}
          onContextMenu={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setActiveItemMenu({
              type: 'doc',
              id: doc.id,
              name: doc.title,
              x: e.clientX,
              y: e.clientY,
              isPrivate: doc.isPrivate
            })
          }}
          data-active={isActive ? 'true' : undefined}
          data-important={doc.isImportant ? 'true' : undefined}
          data-dragging={isBeingDragged ? 'true' : undefined}
          className={`sn-tree-row sn-doc-row group relative flex items-center justify-between px-2.5 py-1.5 rounded-xl cursor-grab active:cursor-grabbing select-none ${
            isBeingDragged
              ? 'opacity-40 bg-black/[0.04] dark:bg-white/[0.04] scale-[0.98]'
              : isActive
              ? 'bg-white dark:bg-[#202024] text-neutral-900 dark:text-neutral-100 font-semibold shadow-xs border border-black/[0.04] dark:border-white/[0.06]'
              : doc.isImportant
              ? 'bg-rose-500/[0.06] dark:bg-rose-500/[0.08] text-neutral-800 dark:text-neutral-100 hover:bg-rose-500/[0.11] dark:hover:bg-rose-500/[0.14] font-medium'
              : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-black/[0.045] dark:hover:bg-white/[0.06] font-medium'
          }`}
        >
          {isDropTargetBefore && (
            <div className="absolute -top-1 left-1.5 right-1.5 h-[3px] bg-blue-500 dark:bg-blue-400 rounded-full z-40 pointer-events-none shadow-[0_0_8px_rgba(59,130,246,1)]">
              <div className="absolute -left-1 -top-[2.5px] w-2 h-2 rounded-full bg-blue-500 dark:bg-blue-400" />
            </div>
          )}
          {isDropTargetAfter && (
            <div className="absolute -bottom-1 left-1.5 right-1.5 h-[3px] bg-blue-500 dark:bg-blue-400 rounded-full z-40 pointer-events-none shadow-[0_0_8px_rgba(59,130,246,1)]">
              <div className="absolute -left-1 -top-[2.5px] w-2 h-2 rounded-full bg-blue-500 dark:bg-blue-400" />
            </div>
          )}

          <div className="sn-tree-content flex items-center gap-2 min-w-0 flex-1">
            <span className="sn-doc-icon flex items-center shrink-0">
              <DocumentItemIcon
                icon={doc.icon}
                viewMode={doc.viewMode}
                title={doc.title}
                isPrivate={doc.isPrivate}
                onClick={(e) => {
                  e.stopPropagation()
                  setEmojiPickerTarget({ id: doc.id, type: 'doc', currentIcon: doc.icon })
                }}
              />
            </span>
            <span className="truncate flex-1 text-[13px] select-none pointer-events-none">
              {renderWithAppleEmoji(doc.title || 'Untitled')}
            </span>
            {doc.isImportant && (
              <span
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wider bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-500/30 shrink-0 select-none ml-1"
                title="Archivo super importante"
              >
                <Flag size={9} weight="fill" className="shrink-0" aria-hidden="true" />
                Importante
              </span>
            )}
            {isItemUnread(doc, 'workspace', activeMember, authUser?.id) && (
              <NewBadge className="ml-1.5" />
            )}
          </div>
          <div
            className="sn-row-actions flex items-center gap-0.5 shrink-0"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              onClick={(e) => handleToggleImportant(e, doc)}
              className={`sn-row-action-btn p-1 rounded-md cursor-pointer ${
                doc.isImportant
                  ? 'text-rose-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10'
                  : 'text-neutral-400 hover:text-rose-500 hover:bg-black/[0.06] dark:hover:bg-white/[0.08]'
              }`}
              title={doc.isImportant ? 'Quitar etiqueta importante' : 'Marcar como super importante'}
              aria-label={doc.isImportant ? 'Quitar etiqueta importante' : 'Marcar como super importante'}
            >
              <Flag size={13} weight={doc.isImportant ? 'fill' : 'regular'} />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation()
                const rect = e.currentTarget.getBoundingClientRect()
                setActiveItemMenu({
                  type: 'doc',
                  id: doc.id,
                  name: doc.title,
                  x: rect.right + 4,
                  y: rect.top,
                  isPrivate: doc.isPrivate
                })
              }}
              className="sn-row-action-btn p-1 rounded-md text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
              title="Opciones de nota"
            >
              <DotsThree size={14} weight="bold" />
            </button>
          </div>
        </div>

        {/* Subpages indented */}
        {subpages.length > 0 && (
          <div className="pl-4 space-y-0.5 border-l border-black/[0.04] dark:border-white/[0.06] ml-3.5 my-0.5">
            {subpages.map((sub) => {
              const isSubActive = sub.id === currentWorkspaceId
              const isSubBeingDragged = draggedDocId === sub.id
              const isSubDropTargetBefore = dropTarget?.id === sub.id && dropTarget?.position === 'before'
              const isSubDropTargetAfter = dropTarget?.id === sub.id && dropTarget?.position === 'after'

              return (
                <div
                  key={sub.id}
                  draggable={true}
                  onDragStart={(e) => handleDocDragStart(e, sub)}
                  onDragEnd={handleDocDragEnd}
                  onDragOver={(e) => handleDocDragOver(e, sub, folderPath)}
                  onDrop={(e) => handleDocDrop(e, sub, folderPath)}
                  onClick={() => {
                    if (hasJustDraggedRef.current) return
                    onSelectWorkspace(sub.id)
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    setActiveItemMenu({
                      type: 'doc',
                      id: sub.id,
                      name: sub.title,
                      x: e.clientX,
                      y: e.clientY,
                      isPrivate: sub.isPrivate
                    })
                  }}
                  data-active={isSubActive ? 'true' : undefined}
                  data-important={sub.isImportant ? 'true' : undefined}
                  data-dragging={isSubBeingDragged ? 'true' : undefined}
                  className={`sn-tree-row sn-doc-row group relative flex items-center justify-between px-2.5 py-1 rounded-xl cursor-grab active:cursor-grabbing select-none ${
                    isSubBeingDragged
                      ? 'opacity-40 bg-black/[0.04] dark:bg-white/[0.04] scale-[0.98]'
                      : isSubActive
                      ? 'bg-white dark:bg-[#202024] text-neutral-900 dark:text-neutral-100 font-semibold shadow-xs border border-black/[0.04] dark:border-white/[0.06]'
                      : sub.isImportant
                      ? 'bg-rose-500/[0.06] dark:bg-rose-500/[0.08] text-neutral-800 dark:text-neutral-100 hover:bg-rose-500/[0.11] dark:hover:bg-rose-500/[0.14] font-medium'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-black/[0.045] dark:hover:bg-white/[0.06] font-medium'
                  }`}
                >
                  {isSubDropTargetBefore && (
                    <div className="absolute -top-1 left-1.5 right-1.5 h-[3px] bg-blue-500 dark:bg-blue-400 rounded-full z-40 pointer-events-none shadow-[0_0_8px_rgba(59,130,246,1)]">
                      <div className="absolute -left-1 -top-[2.5px] w-2 h-2 rounded-full bg-blue-500 dark:bg-blue-400" />
                    </div>
                  )}
                  {isSubDropTargetAfter && (
                    <div className="absolute -bottom-1 left-1.5 right-1.5 h-[3px] bg-blue-500 dark:bg-blue-400 rounded-full z-40 pointer-events-none shadow-[0_0_8px_rgba(59,130,246,1)]">
                      <div className="absolute -left-1 -top-[2.5px] w-2 h-2 rounded-full bg-blue-500 dark:bg-blue-400" />
                    </div>
                  )}

                  <div className="sn-tree-content flex items-center gap-2 min-w-0 flex-1">
                    <span className="sn-doc-icon flex items-center shrink-0">
                      <DocumentItemIcon
                        icon={sub.icon}
                        viewMode={sub.viewMode}
                        title={sub.title}
                        isPrivate={sub.isPrivate}
                        onClick={(e) => {
                          e.stopPropagation()
                          setEmojiPickerTarget({ id: sub.id, type: 'doc', currentIcon: sub.icon })
                        }}
                      />
                    </span>
                    <span className="truncate flex-1 select-none pointer-events-none">
                      {renderWithAppleEmoji(sub.title || 'Untitled')}
                    </span>
                    {sub.isImportant && (
                      <span
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wider bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-500/30 shrink-0 select-none ml-1"
                        title="Archivo super importante"
                      >
                        <Flag size={9} weight="fill" className="shrink-0" aria-hidden="true" />
                        Importante
                      </span>
                    )}
                    {isItemUnread(sub, 'workspace', activeMember, authUser?.id) && (
                      <NewBadge className="ml-1.5" />
                    )}
                  </div>
                  <div
                    className="sn-row-actions flex items-center gap-0.5 shrink-0"
                    onMouseDown={(e) => e.stopPropagation()}
                  >
                    <button
                      onClick={(e) => handleToggleImportant(e, sub)}
                      className={`sn-row-action-btn p-1 rounded-md cursor-pointer ${
                        sub.isImportant
                          ? 'text-rose-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10'
                          : 'text-neutral-400 hover:text-rose-500 hover:bg-black/[0.06] dark:hover:bg-white/[0.08]'
                      }`}
                      title={sub.isImportant ? 'Quitar etiqueta importante' : 'Marcar como super importante'}
                      aria-label={sub.isImportant ? 'Quitar etiqueta importante' : 'Marcar como super importante'}
                    >
                      <Flag size={13} weight={sub.isImportant ? 'fill' : 'regular'} />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        const rect = e.currentTarget.getBoundingClientRect()
                        setActiveItemMenu({
                          type: 'doc',
                          id: sub.id,
                          name: sub.title,
                          x: rect.right + 4,
                          y: rect.top,
                          isPrivate: sub.isPrivate
                        })
                      }}
                      className="sn-row-action-btn p-1 rounded-md text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                      title="Opciones de nota"
                    >
                      <DotsThree size={14} weight="bold" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  // Recursive renderer for folders and subfolders
  const renderFolderItem = (folderPath: string, level = 0): React.ReactNode => {
    const leafName = getFolderLeafName(folderPath)
    const folderDocs = teamDocs
      .filter((w) => (!w.parentId || !activeWorkspaceIds.has(w.parentId)) && normalizeFolderPath(w.folder) === folderPath)
      .sort(sortByOrder)
    const childFolders = sortFolders(allFolders.filter((f) => getParentFolderPath(f) === folderPath))
    const isFolderOpen = folderOpenMap[folderPath] !== false
    const isFolderImportant = Boolean(importantFoldersMap[folderPath])
    const isFolderSelected = selectedFolderPath === folderPath
    const hasImportantDescendant = teamDocs.some((d) => {
      if (!d.isImportant) return false
      const normalized = normalizeFolderPath(d.folder)
      return normalized === folderPath || Boolean(normalized && normalized.startsWith(`${folderPath}/`))
    })
    const isFolderTarget =
      (dropTarget?.type === 'folderHeader' ||
        (dropTarget?.type === 'folder' && dropTarget?.position === 'inside')) &&
      dropTarget?.folder === folderPath
    const isFolderDropBefore =
      dropTarget?.type === 'folder' && dropTarget?.folder === folderPath && dropTarget?.position === 'before'
    const isFolderDropAfter =
      dropTarget?.type === 'folder' && dropTarget?.folder === folderPath && dropTarget?.position === 'after'
    const isBeingDraggedFolder = draggedFolderName === folderPath
    const isInsideDropTarget =
      dropTarget?.type === 'folder' && dropTarget?.position === 'inside' && dropTarget?.folder === folderPath
    const totalDirectItems = childFolders.length + folderDocs.length
    const getStaggerStyle = (idx: number): React.CSSProperties =>
      ({
        '--sn-open-i': Math.min(idx, 8),
        '--sn-close-i': Math.min(Math.max(0, totalDirectItems - 1 - idx), 5)
      }) as React.CSSProperties

    return (
      <div key={`folder-${folderPath}`} className="sn-folder-group mb-0.5 relative">
        <div
          draggable={true}
          onDragStart={(e) => handleFolderDragStart(e, folderPath)}
          onDragEnd={handleFolderDragEnd}
          onDragOver={(e) => handleFolderHeaderDragOver(e, folderPath)}
          onDrop={(e) => handleFolderHeaderDrop(e, folderPath)}
          onClick={() => {
            if (hasJustDraggedRef.current) return
            setSelectedFolderPath(folderPath)
            toggleFolder(folderPath)
          }}
          onContextMenu={(e) => {
            e.preventDefault()
            e.stopPropagation()
            setSelectedFolderPath(folderPath)
            setActiveItemMenu({
              type: 'folder',
              path: folderPath,
              name: leafName,
              x: e.clientX,
              y: e.clientY
            })
          }}
          aria-expanded={isFolderOpen}
          data-selected={isFolderSelected ? 'true' : undefined}
          data-important={isFolderImportant ? 'true' : undefined}
          data-dragging={isBeingDraggedFolder ? 'true' : undefined}
          style={{ paddingLeft: `${10 + level * 14}px` }}
          className={`sn-tree-row sn-folder-row group relative flex items-center justify-between pr-2.5 py-1.5 rounded-[10px] cursor-grab active:cursor-grabbing ${
            isFolderImportant
              ? 'bg-rose-500/[0.06] dark:bg-rose-500/[0.08] hover:bg-rose-500/[0.11] dark:hover:bg-rose-500/[0.14]'
              : 'hover:bg-black/[0.05] dark:hover:bg-white/[0.065]'
          } text-neutral-600 dark:text-neutral-400 font-medium select-none ${
            isBeingDraggedFolder ? 'opacity-40 bg-black/[0.04] dark:bg-white/[0.04]' : ''
          } ${
            isFolderTarget
              ? 'bg-blue-500/15 dark:bg-blue-500/25 ring-1 ring-blue-500/60 text-blue-600 dark:text-blue-300'
              : ''
          }`}
        >
          {isFolderDropBefore && (
            <div className="absolute -top-1 left-1.5 right-1.5 h-[3px] bg-blue-500 dark:bg-blue-400 rounded-full z-40 pointer-events-none shadow-[0_0_8px_rgba(59,130,246,1)]">
              <div className="absolute -left-1 -top-[2.5px] w-2 h-2 rounded-full bg-blue-500 dark:bg-blue-400" />
            </div>
          )}
          {isFolderDropAfter && (
            <div className="absolute -bottom-1 left-1.5 right-1.5 h-[3px] bg-blue-500 dark:bg-blue-400 rounded-full z-40 pointer-events-none shadow-[0_0_8px_rgba(59,130,246,1)]">
              <div className="absolute -left-1 -top-[2.5px] w-2 h-2 rounded-full bg-blue-500 dark:bg-blue-400" />
            </div>
          )}

          <div className="sn-tree-content flex items-center gap-2 min-w-0 flex-1">
            <CaretRight
              size={11}
              weight="bold"
              className={`sn-folder-caret text-neutral-400 shrink-0 ${isFolderOpen ? 'rotate-90' : 'rotate-0'}`}
            />
            <PastelFolderIcon
              name={folderPath}
              colorIndex={folderColors[folderPath]}
              size={19}
              open={isFolderOpen}
            />
            <span className="truncate text-[13px] font-medium text-neutral-800 dark:text-neutral-200 group-hover:text-neutral-950 dark:group-hover:text-white transition-colors select-none pointer-events-none">{leafName}</span>
            {isFolderImportant ? (
              <span
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wider bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-500/30 shrink-0 select-none ml-1"
                title="Carpeta importante"
              >
                <Flag size={9} weight="fill" className="shrink-0" aria-hidden="true" />
                Importante
              </span>
            ) : (
              hasImportantDescendant && !isFolderOpen && (
                <span
                  className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-500/30 shrink-0 ml-1"
                  title="Contiene archivos super importantes"
                >
                  <Flag size={9} weight="fill" aria-hidden="true" />
                </span>
              )
            )}
            {folderDocs.some((d) => isItemUnread(d, 'workspace', activeMember, authUser?.id)) && !isFolderOpen && (
              <NewBadge className="ml-1" />
            )}
            {isFolderTarget && (
              <span className="text-[9px] bg-blue-500 text-white px-1.5 py-0.2 rounded-full font-medium ml-1">
                {isInsideDropTarget ? 'Mover dentro' : 'Mover aquí'}
              </span>
            )}
          </div>
          <div
            className="sn-folder-right-slot gap-1"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <span className="sn-folder-count text-[11px] text-neutral-400 dark:text-neutral-500 tabular-nums hidden md:inline">
              {folderDocs.length}
            </span>
            <div className="sn-row-actions flex items-center gap-0.5">
              <button
                onClick={(e) => handleToggleImportantFolder(e, folderPath)}
                className={`sn-row-action-btn p-1 rounded-md cursor-pointer ${
                  isFolderImportant
                    ? 'text-rose-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-500/10'
                    : 'text-neutral-400 hover:text-rose-500 hover:bg-black/[0.06] dark:hover:bg-white/[0.08]'
                }`}
                title={isFolderImportant ? 'Quitar etiqueta importante' : 'Marcar carpeta como importante'}
                aria-label={isFolderImportant ? 'Quitar etiqueta importante' : 'Marcar carpeta como importante'}
              >
                <Flag size={12} weight={isFolderImportant ? 'fill' : 'regular'} />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  handleCreateWorkspace(null, folderPath, 'doc', false)
                }}
                className="sn-row-action-btn p-1 rounded-md text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                title={`Crear nota en ${leafName}`}
              >
                <Plus size={12} />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  setCreatingSubfolderParent(folderPath)
                  setFolderOpenMap((prev) => ({ ...prev, [folderPath]: true }))
                  setNewSubfolderName('')
                }}
                className="sn-row-action-btn p-1 rounded-md text-neutral-400 hover:text-blue-500 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                title="Crear subcarpeta"
              >
                <FolderSimplePlus size={12} weight="duotone" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  const rect = e.currentTarget.getBoundingClientRect()
                  setActiveItemMenu({
                    type: 'folder',
                    path: folderPath,
                    name: leafName,
                    x: rect.right + 4,
                    y: rect.top
                  })
                }}
                className="sn-row-action-btn p-1 rounded-md text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                title="Opciones de carpeta"
              >
                <DotsThree size={14} weight="bold" />
              </button>
            </div>
          </div>
        </div>

        {/* Smooth collapsible wrapper for folder contents (notes, subfolders, inline input, empty state) */}
        <div
          className="sn-folder-collapse"
          data-open={isFolderOpen ? 'true' : 'false'}
          aria-hidden={!isFolderOpen}
          inert={!isFolderOpen ? true : undefined}
        >
          <div className="sn-folder-collapse-inner py-1">
            {(childFolders.length > 0 || folderDocs.length > 0) && (
              <div
                className="sn-folder-tree-rail"
                style={{ left: `${14 + level * 14}px` }}
                aria-hidden="true"
              />
            )}
            {/* Input inline para crear subcarpeta dentro de esta carpeta */}
            {creatingSubfolderParent === folderPath && (
              <div
                style={{ paddingLeft: `${14 + (level + 1) * 14}px` }}
                className="py-1 pr-2 my-0.5"
              >
                <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] border border-blue-500/40">
                  <PastelFolderIcon name="nueva" size={17} />
                  <input
                    type="text"
                    value={newSubfolderName}
                    onChange={(e) => setNewSubfolderName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        handleCreateSubfolder(folderPath, newSubfolderName)
                      } else if (e.key === 'Escape') {
                        folderSubmitLockRef.current = true
                        setCreatingSubfolderParent(null)
                        setNewSubfolderName('')
                        setTimeout(() => {
                          folderSubmitLockRef.current = false
                        }, 150)
                      }
                    }}
                    onBlur={() => {
                      if (folderSubmitLockRef.current) return
                      if (newSubfolderName.trim()) {
                        handleCreateSubfolder(folderPath, newSubfolderName)
                      } else {
                        setCreatingSubfolderParent(null)
                        setNewSubfolderName('')
                      }
                    }}
                    placeholder="Nombre de la subcarpeta..."
                    autoFocus
                    className="w-full bg-transparent text-xs text-neutral-900 dark:text-neutral-100 outline-none placeholder:text-neutral-400"
                  />
                </div>
              </div>
            )}

            {/* Empty placeholder */}
            {folderDocs.length === 0 &&
              childFolders.length === 0 &&
              creatingSubfolderParent !== folderPath && (
                <div
                  style={{ marginLeft: `${14 + (level + 1) * 14}px` }}
                  onDragOver={(e) => handleEmptyFolderDragOver(e, folderPath)}
                  onDrop={(e) => handleFolderHeaderDrop(e, folderPath)}
                  className="py-2 px-3 text-[11px] text-neutral-400 italic rounded-lg border border-dashed border-black/10 dark:border-white/10 my-1 mr-2 select-none"
                >
                  Carpeta vacía (arrastra notas o carpetas aquí)
                </div>
              )}

            {/* Folders and documents content */}
            {foldersFirst ? (
              <>
                {/* Child subfolders */}
                {childFolders.length > 0 && (
                  <div
                    className="sn-folder-stagger space-y-0.5 my-0.5"
                    data-open={isFolderOpen ? 'true' : 'false'}
                  >
                    {childFolders.map((childPath: string, idx: number) => (
                      <div key={`subwrap-${childPath}`} style={getStaggerStyle(idx)}>
                        {renderFolderItem(childPath, level + 1)}
                      </div>
                    ))}
                  </div>
                )}
                {/* Direct docs inside this folder */}
                {folderDocs.length > 0 && (
                  <div
                    style={{ marginLeft: `${19 + level * 14}px` }}
                    className="sn-folder-stagger space-y-0.5 my-0.5 mr-0.5"
                    data-open={isFolderOpen ? 'true' : 'false'}
                  >
                    {folderDocs.map((doc, idx) => (
                      <div key={`docwrap-${doc.id}`} style={getStaggerStyle(childFolders.length + idx)}>
                        {renderDocNode(doc, folderPath)}
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              /* Interleaved folders and documents */
              (childFolders.length > 0 || folderDocs.length > 0) && (
                <div
                  className="sn-folder-stagger space-y-0.5 my-0.5"
                  data-open={isFolderOpen ? 'true' : 'false'}
                >
                  {sortMixedItems([
                    ...childFolders.map((p) => {
                      const stats = getFolderTimestamps(p)
                      return {
                        type: 'folder' as const,
                        path: p,
                        name: getFolderLeafName(p),
                        updated: stats.maxUpdated,
                        created: stats.maxCreated
                      }
                    }),
                    ...folderDocs.map((doc) => ({
                      type: 'doc' as const,
                      doc,
                      name: doc.title || 'Untitled',
                      updated: doc.updatedAt || doc.createdAt || 0,
                      created: doc.createdAt || 0
                    }))
                  ]).map((item, idx) => {
                    if (item.type === 'folder') {
                      return (
                        <div key={`mix-folder-${item.path}`} style={getStaggerStyle(idx)}>
                          {renderFolderItem(item.path, level + 1)}
                        </div>
                      )
                    }
                    return (
                      <div
                        key={item.doc.id}
                        style={{ marginLeft: `${19 + level * 14}px`, ...getStaggerStyle(idx) }}
                        className="mr-0.5"
                      >
                        {renderDocNode(item.doc, folderPath)}
                      </div>
                    )
                  })}
                </div>
              )
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <aside
      style={{ '--sidebar-width': `${sidebarWidth}px` } as React.CSSProperties}
      className={`sn-sidebar relative overflow-hidden h-full w-[calc(100vw-48px)] md:w-[var(--sidebar-width)] flex flex-col bg-[var(--obsidian-sidebar-bg)] border-r border-[var(--app-border)] text-[var(--app-text-primary)] select-none shrink-0 text-[13px] font-sans shadow-2xl md:shadow-none ${
        isResizing ? '' : 'transition-[width] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]'
      }`}
    >
      <AmbientGlowBackdrop variant="subtle" />
      {/* 1. Workspace Bar */}
      <div className="px-3 pt-2 pb-1.5 relative">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowSpaceMenu(!showSpaceMenu)}
            className="flex-1 min-w-0 flex items-center justify-between px-2.5 py-2 rounded-md hover:bg-[var(--app-hover)] cursor-pointer transition text-left group"
            title="Cambiar espacio de trabajo"
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {currentSpace.icon && isEmoji(currentSpace.icon) ? (
                <AppleEmoji emoji={currentSpace.icon} size={16} className="shrink-0" />
              ) : currentSpace.icon ? (
                <span className="text-[15px] leading-none select-none shrink-0">{currentSpace.icon}</span>
              ) : (
                <AppleEmoji
                  emoji={isCurrentSpacePrivate ? '🔒' : currentSpace.adminOnly ? '🛡️' : '💼'}
                  size={16}
                  className="shrink-0"
                />
              )}
              <span className="font-semibold text-[var(--app-text-primary)] truncate text-sm tracking-tight">
                {currentSpace.name}
              </span>
              {isCurrentSpacePrivate && (
                <span className="text-amber-500 shrink-0" title="Espacio privado: Solo visible para ti">
                  <Lock size={12} weight="bold" />
                </span>
              )}
              {!isCurrentSpacePrivate && currentSpace.adminOnly && (
                <span className="text-indigo-400 shrink-0" title="Solo Admins: Oculto para empleados">
                  <Shield size={12} weight="bold" />
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 shrink-0 ml-1">
              {visibleSpaces.some((s) => s.id !== currentSpace.id && isItemUnread(s, 'space', activeMember, authUser?.id)) && (
                <NewDot title="Nuevos espacios de trabajo disponibles" />
              )}
              <CaretUpDown size={14} className="text-neutral-400 group-hover:text-neutral-700 dark:group-hover:text-neutral-300 transition shrink-0" />
            </div>
          </button>
          <button
            type="button"
            onClick={onToggleSidebar}
            className="md:hidden p-1.5 rounded-md text-neutral-400 hover:text-white hover:bg-white/10 transition shrink-0 cursor-pointer"
            title="Cerrar barra lateral"
            aria-label="Cerrar barra lateral"
          >
            <X size={16} weight="bold" />
          </button>
        </div>

        {/* Space Switcher Popover Dropdown (Obsidian Vaults Popover) */}
        {showSpaceMenu && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => {
                setShowSpaceMenu(false)
                setEditingSpaceId(null)
              }}
            />
            <div
              className="absolute left-3 right-3 top-10 z-50 bg-[var(--app-bg-overlay)] text-[var(--app-text-primary)] border border-[var(--app-border-strong)] rounded-xl shadow-[var(--app-shadow-popover)] p-1 animate-in fade-in zoom-in-95 duration-100 flex flex-col max-h-[calc(100vh-5rem)] overflow-y-auto custom-scrollbar"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="space-y-0.5">
                {visibleSpaces.map((sp) => {
                  const isSelected = sp.id === currentSpace.id
                  const isEditingThis = editingSpaceId === sp.id

                  if (isEditingThis) {
                    const commitSpaceRename = () => {
                      if (spaceRenameLockRef.current) return
                      spaceRenameLockRef.current = true
                      const trimmed = editingSpaceName.trim()
                      if (trimmed && trimmed !== sp.name && onRenameSpace) {
                        onRenameSpace(sp.id, trimmed)
                      }
                      setEditingSpaceId(null)
                      setTimeout(() => {
                        spaceRenameLockRef.current = false
                      }, 100)
                    }
                    return (
                      <div key={sp.id} className="p-1">
                        <input
                          type="text"
                          value={editingSpaceName}
                          onChange={(e) => setEditingSpaceName(e.target.value)}
                          onBlur={commitSpaceRename}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              commitSpaceRename()
                            } else if (e.key === 'Escape') {
                              spaceRenameLockRef.current = true
                              setEditingSpaceId(null)
                              setTimeout(() => {
                                spaceRenameLockRef.current = false
                              }, 100)
                            }
                          }}
                          autoFocus
                          className="w-full bg-black/30 border border-white/20 rounded px-2 py-1 text-xs text-white outline-none"
                        />
                      </div>
                    )
                  }

                  return (
                    <div
                      key={sp.id}
                      onClick={() => {
                        if (onSelectSpace) onSelectSpace(sp.id)
                        setShowSpaceMenu(false)
                      }}
                      className={`group w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs cursor-pointer transition ${
                        isSelected
                          ? 'bg-white/10 text-white font-medium'
                          : 'text-neutral-300 hover:text-white hover:bg-white/5'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {sp.icon && isEmoji(sp.icon) ? (
                          <AppleEmoji emoji={sp.icon} size={15} className="shrink-0" />
                        ) : sp.icon ? (
                          <span className="text-[14px] leading-none select-none shrink-0">{sp.icon}</span>
                        ) : (
                          <AppleEmoji
                            emoji={sp.isPrivate ? '🔒' : sp.adminOnly ? '🛡️' : '💼'}
                            size={15}
                            className="shrink-0"
                          />
                        )}
                        <span className="truncate text-left text-[13px]">{sp.name}</span>
                        {isItemUnread(sp, 'space', activeMember, authUser?.id) && (
                          <NewBadge className="ml-1" />
                        )}
                        {sp.isPrivate && (
                          <span
                            className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded text-[9px] font-semibold bg-amber-500/20 text-amber-400 shrink-0"
                            title="Espacio privado: Solo visible para ti"
                          >
                            <Lock size={9} weight="bold" />
                          </span>
                        )}
                        {!sp.isPrivate && sp.adminOnly && (
                          <span
                            className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded text-[9px] font-semibold bg-indigo-500/20 text-indigo-300 shrink-0"
                            title="Solo Admins: Oculto para empleados"
                          >
                            <Shield size={9} weight="bold" />
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0 ml-2">
                        {isSelected && <Check size={14} weight="bold" className="text-white shrink-0" />}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            togglePinSpace(sp.id)
                          }}
                          className={`p-1 rounded hover:bg-white/10 transition ${
                            pinnedSpaceIds.includes(sp.id)
                              ? 'opacity-100 text-blue-400 hover:text-blue-300'
                              : 'opacity-100 md:opacity-0 md:group-hover:opacity-100 text-neutral-400 hover:text-white'
                          }`}
                          title={pinnedSpaceIds.includes(sp.id) ? 'Desanclar espacio' : 'Anclar espacio (solo para ti)'}
                        >
                          <PushPin size={12} weight={pinnedSpaceIds.includes(sp.id) ? 'fill' : 'regular'} />
                        </button>
                        {canUserManageSpace(sp, activeMember, authUser?.id) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              setEditingSpaceId(sp.id)
                              setEditingSpaceName(sp.name)
                            }}
                            className="opacity-100 md:opacity-0 md:group-hover:opacity-100 p-1 rounded hover:bg-white/10 text-neutral-400 hover:text-white transition"
                            title="Renombrar espacio"
                          >
                            <PencilSimple size={12} weight="bold" />
                          </button>
                        )}
                        {visibleSpaces.length > 1 && canUserManageSpace(sp, activeMember, authUser?.id) && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              if (onDeleteSpace) onDeleteSpace(sp.id)
                            }}
                            className="opacity-100 md:opacity-0 md:group-hover:opacity-100 p-1 rounded hover:bg-rose-500/20 text-neutral-400 hover:text-rose-400 transition"
                            title="Eliminar espacio"
                          >
                            <Trash size={12} weight="bold" />
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="h-px bg-[var(--app-divider)] my-1.5" />

              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setShowSpaceMenu(false)
                    if (onOpenCreateSpace) onOpenCreateSpace()
                  }}
                  className="w-full text-left px-2.5 h-8 rounded-md hover:bg-[var(--app-hover)] text-[var(--app-text-primary)] transition-colors text-xs flex items-center gap-2 cursor-pointer font-medium"
                >
                  <span className="w-5 h-5 rounded-md bg-[var(--app-accent-soft)] text-[var(--app-accent)] inline-flex items-center justify-center shrink-0">
                    <Plus size={12} weight="bold" />
                  </span>
                  <span>Nuevo espacio</span>
                </button>

                {onOpenManageSpaces && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowSpaceMenu(false)
                      onOpenManageSpaces()
                    }}
                    className="w-full text-left px-2.5 h-8 rounded-md hover:bg-[var(--app-hover)] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] transition-colors text-xs flex items-center gap-2 cursor-pointer font-medium"
                  >
                    <span className="w-5 h-5 rounded-md bg-[var(--app-hover)] text-[var(--app-text-muted)] inline-flex items-center justify-center shrink-0">
                      <SlidersHorizontal size={12} weight="regular" />
                    </span>
                    <span>Administrar espacios</span>
                  </button>
                )}
              </div>
            </div>
          </>
        )}
      </div>

      {/* 1.5 Pinned Spaces (Per-user quick-switch icon tiles, Dia style) */}
      {pinnedSpaces.length > 0 && (
        <div
          className={`px-3 pt-1.5 pb-1 grid gap-1.5 shrink-0 ${
            pinnedSpaces.length <= 3 ? 'grid-cols-3' : 'grid-cols-4'
          }`}
        >
          {pinnedSpaces.map((sp) => {
            const isSelected = sp.id === currentSpace.id
            const hasUnread = !isSelected && isItemUnread(sp, 'space', activeMember, authUser?.id)
            return (
              <div key={`pinned-space-${sp.id}`} className="relative group">
                <button
                  type="button"
                  onClick={() => {
                    if (onSelectSpace) onSelectSpace(sp.id)
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    togglePinSpace(sp.id)
                  }}
                  title={`${sp.name} (clic derecho para desanclar)`}
                  aria-label={`Cambiar al espacio ${sp.name}`}
                  className={`w-full h-10 rounded-xl flex items-center justify-center border transition cursor-pointer ${
                    isSelected
                      ? 'bg-white dark:bg-[#2a2a2e] border-black/15 dark:border-white/20 shadow-sm ring-1 ring-black/5 dark:ring-white/10'
                      : 'bg-black/[0.04] dark:bg-white/[0.06] border-black/[0.06] dark:border-white/[0.08] hover:bg-black/[0.07] dark:hover:bg-white/[0.11] hover:border-black/10 dark:hover:border-white/15'
                  }`}
                >
                  {sp.icon && isEmoji(sp.icon) ? (
                    <AppleEmoji emoji={sp.icon} size={20} className="shrink-0" />
                  ) : sp.icon ? (
                    <span className="text-[17px] leading-none select-none">{sp.icon}</span>
                  ) : (
                    <AppleEmoji emoji="💼" size={20} className="shrink-0" />
                  )}
                </button>
                {hasUnread && (
                  <span className="absolute top-1.5 right-1.5 pointer-events-none">
                    <NewDot title="Novedades en este espacio" />
                  </span>
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    togglePinSpace(sp.id)
                  }}
                  title="Desanclar espacio"
                  aria-label={`Desanclar ${sp.name}`}
                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute -top-1 -right-1 w-4 h-4 rounded-full bg-neutral-800 dark:bg-neutral-200 text-white dark:text-neutral-900 flex items-center justify-center shadow-sm transition cursor-pointer"
                >
                  <X size={9} weight="bold" />
                </button>
              </div>
            )
          })}
        </div>
      )}

      {/* 2. Obsidian Action Toolbar (agrupado en el medio justo debajo de los espacios) */}
      <div className="px-3 py-1 flex items-center justify-center border-b border-black/[0.04] dark:border-white/[0.04] shrink-0 mb-1 relative">
        <div className="flex items-center gap-1 text-neutral-400">
          <button
            type="button"
            onClick={() => handleCreateWorkspace(null, null, 'doc', isCurrentSpacePrivate)}
            className="p-1.5 rounded hover:text-neutral-800 dark:hover:text-neutral-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition cursor-pointer"
            title="Nueva nota"
          >
            <NotePencil size={16} weight="regular" />
          </button>
          <button
            type="button"
            onClick={() => setIsCreatingFolder(true)}
            className="p-1.5 rounded hover:text-neutral-800 dark:hover:text-neutral-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition cursor-pointer"
            title="Nueva carpeta"
          >
            <FolderSimplePlus size={16} weight="regular" />
          </button>
          <button
            type="button"
            onClick={() => setIsSortMenuOpen(!isSortMenuOpen)}
            className={`p-1.5 rounded hover:text-neutral-800 dark:hover:text-neutral-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition cursor-pointer ${
              isSortMenuOpen || docSortMode !== 'custom'
                ? 'text-blue-500 dark:text-blue-400 bg-blue-500/10'
                : ''
            }`}
            title={`Cambiar orden de notas y carpetas (Activo: ${
              SORT_OPTIONS.find((o) => o.id === docSortMode)?.label || 'Personalizado'
            })`}
          >
            <ArrowsDownUp size={16} weight={docSortMode !== 'custom' ? 'bold' : 'regular'} />
          </button>
          <button
            type="button"
            onClick={() => {
              // Collapse all folders & sections
              const closedFolders: Record<string, boolean> = {}
              allFolders.forEach((f) => {
                closedFolders[f] = false
              })
              activeWorkspaces.forEach((w) => {
                if (w.folder && w.folder.trim()) {
                  closedFolders[w.folder.trim()] = false
                }
              })
              Object.keys(folderOpenMap).forEach((k) => {
                closedFolders[k] = false
              })
              setFolderOpenMap(closedFolders)
              setPagesOpen(false)
              setPrivateNotesOpen(false)
              setFavoritesOpen(false)
            }}
            className="p-1.5 rounded hover:text-neutral-800 dark:hover:text-neutral-200 hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition cursor-pointer"
            title="Plegar todo"
          >
            <CaretDoubleUp size={16} weight="regular" />
          </button>
        </div>

        {/* Popover / Menú desplegable para ordenar notas y carpetas */}
        {isSortMenuOpen && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setIsSortMenuOpen(false)}
            />
            <div className="absolute left-2 right-2 top-full mt-1 bg-white dark:bg-[#1e1e22] border border-black/10 dark:border-white/10 rounded-xl shadow-2xl p-1.5 z-50 text-xs backdrop-blur-md animate-in fade-in zoom-in-95 duration-100 max-h-[65dvh] sm:max-h-[460px] overflow-y-auto custom-scrollbar">
              <div className="px-2 py-1 text-[10px] font-semibold tracking-wider uppercase text-neutral-400 dark:text-neutral-500">
                Ordenar notas y carpetas
              </div>
              <div className="space-y-0.5">
                {SORT_OPTIONS.map((opt) => {
                  const isSelected = docSortMode === opt.id
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setDocSortMode(opt.id)
                        toast.success(`Orden: ${opt.label}`)
                        setIsSortMenuOpen(false)
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left transition cursor-pointer ${
                        isSelected
                          ? 'bg-blue-500/10 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 font-medium'
                          : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-neutral-700 dark:text-neutral-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={isSelected ? 'text-blue-500 dark:text-blue-400' : 'text-neutral-400'}>
                          {opt.icon}
                        </span>
                        <div className="truncate">
                          <div className="truncate text-xs">{opt.label}</div>
                          {opt.desc && (
                            <div className="text-[10px] text-neutral-400 dark:text-neutral-500 truncate">
                              {opt.desc}
                            </div>
                          )}
                        </div>
                      </div>
                      {isSelected && (
                        <Check size={14} weight="bold" className="text-blue-500 dark:text-blue-400 shrink-0 ml-2" />
                      )}
                    </button>
                  )
                })}
              </div>

              <div className="pt-1.5 mt-1.5 border-t border-black/[0.06] dark:border-white/[0.08] space-y-0.5">
                <div className="px-2 py-0.5 text-[10px] font-semibold tracking-wider uppercase text-neutral-400 dark:text-neutral-500">
                  Opciones de carpetas
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextVal = !sortFoldersToo
                    setSortFoldersToo(nextVal)
                    toast.info(nextVal ? 'Las carpetas seguirán el orden seleccionado' : 'Carpetas en orden manual')
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left text-xs hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition text-neutral-700 dark:text-neutral-300 cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <Folders size={14} className="text-neutral-400 shrink-0" />
                    <div className="flex flex-col">
                      <span>Ordenar también carpetas</span>
                      <span className="text-[10px] text-neutral-400 dark:text-neutral-500">Aplica el criterio a las carpetas</span>
                    </div>
                  </div>
                  <div
                    className={`w-4 h-4 rounded border flex items-center justify-center transition shrink-0 ml-2 ${
                      sortFoldersToo
                        ? 'bg-blue-500 border-blue-500 text-white'
                        : 'border-neutral-300 dark:border-neutral-600'
                    }`}
                  >
                    {sortFoldersToo && <Check size={12} weight="bold" />}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const nextVal = !foldersFirst
                    setFoldersFirst(nextVal)
                    toast.info(nextVal ? 'Carpetas agrupadas al inicio' : 'Carpetas y notas ordenadas juntas')
                  }}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left text-xs hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition text-neutral-700 dark:text-neutral-300 cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <Folder size={14} className="text-neutral-400 shrink-0" />
                    <div className="flex flex-col">
                      <span>Carpetas siempre arriba</span>
                      <span className="text-[10px] text-neutral-400 dark:text-neutral-500">Mantener carpetas sobre las notas</span>
                    </div>
                  </div>
                  <div
                    className={`w-4 h-4 rounded border flex items-center justify-center transition shrink-0 ml-2 ${
                      foldersFirst
                        ? 'bg-blue-500 border-blue-500 text-white'
                        : 'border-neutral-300 dark:border-neutral-600'
                    }`}
                  >
                    {foldersFirst && <Check size={12} weight="bold" />}
                  </div>
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* 6. Scrollable Structure: Favorites, Documents, Tags */}
      <div className="flex-1 overflow-y-auto px-2 space-y-4 custom-scrollbar">
        {isLoading ? (
          <div className="space-y-4 py-1 px-1 animate-pulse select-none" aria-label="Cargando notas">
            <div className="space-y-2">
              <div className="h-3 w-24 rounded bg-black/10 dark:bg-white/10" />
              <div className="h-7 w-full rounded-lg bg-black/[0.05] dark:bg-white/[0.05]" />
            </div>
            <div className="space-y-2">
              <div className="h-3 w-32 rounded bg-black/10 dark:bg-white/10" />
              <div className="h-7 w-full rounded-lg bg-black/[0.05] dark:bg-white/[0.05]" />
              <div className="h-7 w-5/6 rounded-lg bg-black/[0.05] dark:bg-white/[0.05]" />
              <div className="h-7 w-4/5 rounded-lg bg-black/[0.05] dark:bg-white/[0.05]" />
              <div className="h-7 w-full rounded-lg bg-black/[0.05] dark:bg-white/[0.05]" />
            </div>
          </div>
        ) : (
          <>
        {/* FAVORITES */}
        <div>
          <button
            type="button"
            aria-expanded={favoritesOpen}
            onClick={() => setFavoritesOpen(!favoritesOpen)}
            className="w-full flex items-center justify-between px-2.5 py-1.5 pb-2 mb-1.5 border-b border-[var(--app-divider)] text-[13px] font-semibold tracking-tight text-[var(--app-text-primary)] cursor-pointer transition group"
          >
            <div className="flex items-center gap-2">
              <Star size={15} className="text-[var(--app-text-secondary)] shrink-0" />
              <span>Favoritos</span>
            </div>
            <div className="flex items-center gap-1.5">
              {favorites.length > 0 && (
                <span className="text-[10px] font-mono font-normal text-[var(--app-text-muted)]">
                  {favorites.length}
                </span>
              )}
              <CaretRight
                size={12}
                className={`sn-folder-caret text-[var(--app-text-muted)] opacity-70 group-hover:opacity-100 ${favoritesOpen ? 'rotate-90' : 'rotate-0'}`}
              />
            </div>
          </button>

          <div
            className="sn-folder-collapse"
            data-open={favoritesOpen ? 'true' : 'false'}
            aria-hidden={!favoritesOpen}
            inert={!favoritesOpen ? true : undefined}
          >
            <div className="sn-folder-collapse-inner py-1">
              <div
                className="sn-section-stagger mt-1 space-y-0.5"
                data-open={favoritesOpen ? 'true' : 'false'}
              >
                {favorites.length === 0 ? (
                  <div className="px-3 py-1.5 text-[11px] text-neutral-400 italic">
                    Sin favoritos fijados
                  </div>
                ) : (
                  favorites.map((fav, idx) => {
                    const isActive = fav.id === currentWorkspaceId
                    return (
                      <div
                        key={`fav-${fav.id}`}
                        style={{
                          '--sn-open-i': Math.min(idx, 8),
                          '--sn-close-i': Math.min(Math.max(0, favorites.length - 1 - idx), 5)
                        } as React.CSSProperties}
                        onClick={() => onSelectWorkspace(fav.id)}
                        onContextMenu={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          setActiveItemMenu({
                            type: 'doc',
                            id: fav.id,
                            name: fav.title,
                            x: e.clientX,
                            y: e.clientY,
                            isPrivate: fav.isPrivate
                          })
                        }}
                        data-active={isActive ? 'true' : undefined}
                        className={`sn-tree-row sn-doc-row group flex items-center justify-between px-2.5 py-1.5 rounded-xl cursor-pointer ${
                          isActive
                            ? 'bg-white dark:bg-[#202024] text-neutral-900 dark:text-neutral-100 font-semibold shadow-xs border border-black/[0.04] dark:border-white/[0.06]'
                            : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-black/[0.045] dark:hover:bg-white/[0.06] font-medium'
                        }`}
                      >
                        <div className="sn-tree-content flex items-center gap-2 min-w-0 flex-1">
                          <span className="sn-doc-icon flex items-center shrink-0">
                            <DocumentItemIcon
                              icon={fav.icon}
                              viewMode={fav.viewMode}
                              title={fav.title}
                              onClick={(e) => {
                                e.stopPropagation()
                                setEmojiPickerTarget({ id: fav.id, type: 'doc', currentIcon: fav.icon })
                              }}
                            />
                          </span>
                          <span className="truncate flex-1">{renderWithAppleEmoji(fav.title || 'Untitled')}</span>
                          {fav.isImportant && (
                            <span
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-semibold uppercase tracking-wider bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-500/30 shrink-0 select-none ml-1"
                              title="Archivo super importante"
                            >
                              <Flag size={9} weight="fill" className="shrink-0" aria-hidden="true" />
                              Importante
                            </span>
                          )}
                          {isItemUnread(fav, 'workspace', activeMember, authUser?.id) && (
                            <NewBadge className="ml-1.5" />
                          )}
                        </div>
                        <button
                          onClick={(e) => handleToggleFavorite(e, fav)}
                          className="sn-row-actions sn-row-action-btn text-amber-500 p-1 rounded-md hover:bg-amber-500/10 cursor-pointer shrink-0"
                          title="Quitar de favoritos"
                        >
                          <Star size={13} weight="fill" className="text-amber-500" />
                        </button>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          </div>
        </div>

        {/* SECCIÓN 1: NOTAS PRIVADAS DEL MIEMBRO ACTIVO */}
        <div>
          <div
            aria-expanded={privateNotesOpen}
            onClick={() => setPrivateNotesOpen(!privateNotesOpen)}
            className="flex items-center justify-between px-2.5 py-1.5 pb-2 mb-1.5 border-b border-black/[0.06] dark:border-white/[0.08] text-[13px] font-semibold tracking-tight text-neutral-800 dark:text-neutral-200 hover:text-neutral-950 dark:hover:text-white cursor-pointer transition group"
          >
            <div className="flex items-center gap-2">
              <Lock size={15} className="text-neutral-500 dark:text-neutral-400 shrink-0" />
              <span>Privado</span>
            </div>
            <div className="flex items-center gap-1.5">
              {privateDocs.length > 0 && (
                <span className="text-[10px] font-mono font-normal text-neutral-400">
                  {privateDocs.length}
                </span>
              )}
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  handleCreateWorkspace(null, null, 'doc', true)
                }}
                className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 transition"
                title="Crear nueva nota privada"
              >
                <Plus size={13} />
              </button>
              <CaretRight
                size={12}
                className={`sn-folder-caret text-neutral-400 opacity-60 group-hover:opacity-100 ${privateNotesOpen ? 'rotate-90' : 'rotate-0'}`}
              />
            </div>
          </div>

          <div
            className="sn-folder-collapse"
            data-open={privateNotesOpen ? 'true' : 'false'}
            aria-hidden={!privateNotesOpen}
            inert={!privateNotesOpen ? true : undefined}
          >
            <div className="sn-folder-collapse-inner py-1">
              <div
                className="sn-section-stagger mt-1 space-y-0.5"
                data-open={privateNotesOpen ? 'true' : 'false'}
              >
                {privateDocs.length === 0 ? (
                  <div className="px-3 py-1.5 text-[11px] text-neutral-400 italic flex items-center justify-between">
                    <span>Sin notas privadas</span>
                    <button
                      onClick={() => handleCreateWorkspace(null, null, 'doc', true)}
                      className="text-blue-500 hover:underline not-italic text-[11px]"
                    >
                      + Crear
                    </button>
                  </div>
                ) : (
                  privateDocs.map((doc, idx) => {
                    const isActive = doc.id === currentWorkspaceId
                    const isBeingDragged = draggedDocId === doc.id
                    const isDropTargetBefore = dropTarget?.id === doc.id && dropTarget?.position === 'before'
                    const isDropTargetAfter = dropTarget?.id === doc.id && dropTarget?.position === 'after'

                    return (
                      <div
                        key={`priv-${doc.id}`}
                        style={{
                          '--sn-open-i': Math.min(idx, 8),
                          '--sn-close-i': Math.min(Math.max(0, privateDocs.length - 1 - idx), 5)
                        } as React.CSSProperties}
                        draggable={true}
                        onDragStart={(e) => handleDocDragStart(e, doc)}
                        onDragEnd={handleDocDragEnd}
                        onDragOver={(e) => handleDocDragOver(e, doc, null)}
                        onDrop={(e) => handleDocDrop(e, doc, null)}
                        onClick={() => {
                          if (hasJustDraggedRef.current) return
                          onSelectWorkspace(doc.id)
                        }}
                        onContextMenu={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          setActiveItemMenu({
                            type: 'doc',
                            id: doc.id,
                            name: doc.title,
                            x: e.clientX,
                            y: e.clientY,
                            isPrivate: true
                          })
                        }}
                        data-active={isActive ? 'true' : undefined}
                        data-dragging={isBeingDragged ? 'true' : undefined}
                        className={`sn-tree-row sn-doc-row group relative flex items-center justify-between px-2.5 py-1.5 rounded-xl cursor-grab active:cursor-grabbing select-none ${
                          isBeingDragged
                            ? 'opacity-40 bg-black/[0.04] dark:bg-white/[0.04] scale-[0.98]'
                            : isActive
                            ? 'bg-amber-500/10 dark:bg-amber-500/15 text-amber-900 dark:text-amber-200 font-semibold shadow-xs border border-amber-500/30'
                            : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 hover:bg-black/[0.045] dark:hover:bg-white/[0.06] font-medium'
                        }`}
                      >
                        {isDropTargetBefore && (
                          <div className="absolute -top-1 left-1.5 right-1.5 h-[3px] bg-amber-500 rounded-full z-40 pointer-events-none shadow-[0_0_8px_rgba(245,158,11,1)]">
                            <div className="absolute -left-1 -top-[2.5px] w-2 h-2 rounded-full bg-amber-500" />
                          </div>
                        )}
                        {isDropTargetAfter && (
                          <div className="absolute -bottom-1 left-1.5 right-1.5 h-[3px] bg-amber-500 rounded-full z-40 pointer-events-none shadow-[0_0_8px_rgba(245,158,11,1)]">
                            <div className="absolute -left-1 -top-[2.5px] w-2 h-2 rounded-full bg-amber-500" />
                          </div>
                        )}

                        <div className="sn-tree-content flex items-center gap-2 min-w-0 flex-1">
                          <span className="sn-doc-icon flex items-center shrink-0">
                            <DocumentItemIcon
                              icon={doc.icon}
                              viewMode={doc.viewMode}
                              title={doc.title}
                              isPrivate
                              onClick={(e) => {
                                e.stopPropagation()
                                setEmojiPickerTarget({ id: doc.id, type: 'doc', currentIcon: doc.icon })
                              }}
                            />
                          </span>
                          <span className="truncate flex-1 text-[13px] select-none pointer-events-none">{renderWithAppleEmoji(doc.title || 'Sin título')}</span>
                          {isItemUnread(doc, 'workspace', activeMember, authUser?.id) && (
                            <NewBadge className="ml-1.5" />
                          )}
                        </div>
                        <div
                          className="sn-row-actions flex items-center gap-0.5 shrink-0"
                          onMouseDown={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            aria-label={`Opciones de ${doc.title || 'nota'}`}
                            onClick={(e) => {
                              e.stopPropagation()
                              const rect = e.currentTarget.getBoundingClientRect()
                              setActiveItemMenu({
                                type: 'doc',
                                id: doc.id,
                                name: doc.title,
                                x: rect.right + 4,
                                y: rect.top,
                                isPrivate: true
                              })
                            }}
                            className="sn-row-action-btn p-1 rounded-md text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                            title="Opciones de nota"
                          >
                            <DotsThree size={14} weight="bold" />
                          </button>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          </div>
        </div>

        {/* SECCIÓN 2: DOCUMENTOS DE EQUIPO */}
        <div>
          <div
            aria-expanded={pagesOpen}
            onClick={() => setPagesOpen(!pagesOpen)}
            onDragOver={handleRootHeaderDragOver}
            onDrop={handleRootHeaderDrop}
            className={`flex items-center justify-between px-2.5 py-1.5 pb-2 mb-1.5 border-b border-black/[0.06] dark:border-white/[0.08] text-[13px] font-semibold tracking-tight text-neutral-800 dark:text-neutral-200 hover:text-neutral-950 dark:hover:text-white cursor-pointer transition group ${
              dropTarget?.type === 'root'
                ? 'bg-blue-500/15 dark:bg-blue-500/25 ring-1 ring-blue-500/50 text-blue-600 dark:text-blue-400 rounded-lg border-transparent'
                : ''
            }`}
            title="Documentos de equipo (arrastra una nota aquí para sacarla a la raíz)"
          >
            <div className="flex items-center gap-2">
              <NotePencil size={15} className="text-neutral-500 dark:text-neutral-400 shrink-0" />
              <span>Documentos</span>
              {dropTarget?.type === 'root' && (
                <span className="text-[9px] bg-blue-500 text-white px-1.5 py-0.2 rounded-full font-medium ml-1">
                  Mover a raíz
                </span>
              )}
            </div>
            <div className="flex items-center gap-1" onMouseDown={(e) => e.stopPropagation()}>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  setIsCreatingFolder(true)
                  setPagesOpen(true)
                }}
                className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 transition"
                title="Nueva Carpeta"
              >
                <FolderSimplePlus size={14} weight="duotone" />
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  handleCreateWorkspace(null, null, 'doc', false)
                }}
                className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10 text-neutral-400 hover:text-neutral-800 dark:hover:text-neutral-200 transition"
                title="Añadir nueva página de equipo"
              >
                <Plus size={13} />
              </button>
              <CaretRight
                size={12}
                className={`sn-folder-caret text-neutral-400 opacity-60 group-hover:opacity-100 ml-0.5 ${pagesOpen ? 'rotate-90' : 'rotate-0'}`}
              />
            </div>
          </div>

          <div
            className="sn-folder-collapse"
            data-open={pagesOpen ? 'true' : 'false'}
            aria-hidden={!pagesOpen}
            inert={!pagesOpen ? true : undefined}
          >
            <div className="sn-folder-collapse-inner py-1">
              <div className="mt-1 space-y-0.5">
                {/* Inline input for creating a new folder */}
                {isCreatingFolder && (
                  <div className="px-2 py-1 mb-1">
                    <div className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-white dark:bg-[#202024] border border-blue-500/40 shadow-xs">
                      <PastelFolderIcon name="nueva" size={17} />
                      <input
                        type="text"
                        value={newFolderName}
                        onChange={(e) => setNewFolderName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            handleCreateFolder(newFolderName)
                          } else if (e.key === 'Escape') {
                            folderSubmitLockRef.current = true
                            setIsCreatingFolder(false)
                            setNewFolderName('')
                            setTimeout(() => {
                              folderSubmitLockRef.current = false
                            }, 150)
                          }
                        }}
                        onBlur={() => {
                          if (folderSubmitLockRef.current) return
                          if (newFolderName.trim()) {
                            handleCreateFolder(newFolderName)
                          } else {
                            setIsCreatingFolder(false)
                            setNewFolderName('')
                          }
                        }}
                        placeholder="Nombre de la carpeta..."
                        autoFocus
                        className="w-full bg-transparent text-xs text-neutral-900 dark:text-neutral-100 outline-none placeholder:text-neutral-400"
                      />
                    </div>
                  </div>
                )}

                {foldersFirst ? (
                  <>
                    {/* Dynamic recursive folders list */}
                    {sortFolders(allFolders.filter((f: string) => getParentFolderPath(f) === null)).map((folderName: string) =>
                      renderFolderItem(folderName, 0)
                    )}

                    {/* Root pages */}
                    {rootPages.map((page) => renderDocNode(page, null))}
                  </>
                ) : (
                  <div className="space-y-0.5">
                    {sortMixedItems([
                      ...allFolders
                        .filter((f: string) => getParentFolderPath(f) === null)
                        .map((p) => {
                          const stats = getFolderTimestamps(p)
                          return {
                            type: 'folder' as const,
                            path: p,
                            name: getFolderLeafName(p),
                            updated: stats.maxUpdated,
                            created: stats.maxCreated
                          }
                        }),
                      ...rootPages.map((page) => ({
                        type: 'doc' as const,
                        doc: page,
                        name: page.title || 'Untitled',
                        updated: page.updatedAt || page.createdAt || 0,
                        created: page.createdAt || 0
                      }))
                    ]).map((item) => {
                      if (item.type === 'folder') {
                        return renderFolderItem(item.path, 0)
                      }
                      return renderDocNode(item.doc, null)
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
          </>
        )}
      </div>

      {/* Icon / Emoji Picker Modal for Spaces and Documents (Rendered in Portal to avoid clipping) */}
      {emojiPickerTarget && typeof document !== 'undefined' && (
        emojiPickerTarget.type === 'doc' ? (
          createPortal(
            <NoteIconPickerModal
              isOpen={Boolean(emojiPickerTarget)}
              onClose={() => setEmojiPickerTarget(null)}
              currentIcon={emojiPickerTarget.currentIcon}
              onSelectIcon={async (icon: string) => {
                const targetDoc = workspaces.find((w) => w.id === emojiPickerTarget.id)
                if (targetDoc && !canUserEditWorkspace(targetDoc, activeMember, authUser?.id)) {
                  toast.error('Solo el autor o un administrador pueden cambiar el icono.')
                  setEmojiPickerTarget(null)
                  return
                }
                await db.workspaces.update(emojiPickerTarget.id, {
                  icon,
                  updatedAt: getSafeTimestamp(targetDoc?.updatedAt),
                  syncStatus: 'pending'
                })
                syncEngine.scheduleSync(50)
                setEmojiPickerTarget(null)
              }}
              onRemoveIcon={async () => {
                const targetDoc = workspaces.find((w) => w.id === emojiPickerTarget.id)
                if (targetDoc && !canUserEditWorkspace(targetDoc, activeMember, authUser?.id)) {
                  toast.error('Solo el autor o un administrador pueden cambiar el icono.')
                  setEmojiPickerTarget(null)
                  return
                }
                await db.workspaces.update(emojiPickerTarget.id, {
                  icon: '',
                  updatedAt: getSafeTimestamp(targetDoc?.updatedAt),
                  syncStatus: 'pending'
                })
                syncEngine.scheduleSync(50)
                setEmojiPickerTarget(null)
              }}
            />,
            document.body
          )
        ) : (
          createPortal(
            <div
              className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-100"
              onClick={() => setEmojiPickerTarget(null)}
            >
              <div onClick={(e) => e.stopPropagation()} className="relative">
                <EmojiPickerPopover
                  currentIcon={emojiPickerTarget.currentIcon}
                  isOpen={Boolean(emojiPickerTarget)}
                  onClose={() => setEmojiPickerTarget(null)}
                  onSelectEmoji={async (emoji: string) => {
                    await updateSpace(emojiPickerTarget.id, { icon: emoji })
                    syncEngine.scheduleSync(50)
                    setEmojiPickerTarget(null)
                  }}
                  onRemoveEmoji={async () => {
                    await updateSpace(emojiPickerTarget.id, { icon: '' })
                    syncEngine.scheduleSync(50)
                    setEmojiPickerTarget(null)
                  }}
                  title="Icono del Espacio de Trabajo"
                  isModal={true}
                />
              </div>
            </div>,
            document.body
          )
        )
      )}

      {/* Resize Handle (Borde interactivo para estirar a la derecha y a la izquierda) */}
      <div
        onMouseDown={(e) => {
          e.preventDefault()
          setIsResizing(true)
        }}
        className={`hidden md:flex absolute top-0 right-0 w-2 h-full cursor-col-resize z-50 transition-colors group items-center justify-center hover:bg-blue-500/20 active:bg-blue-500/30 ${
          isResizing ? 'bg-blue-500/40 w-2.5' : ''
        }`}
        title="Arrastra para redimensionar la barra lateral"
      >
        <div className={`w-[2px] h-full transition-colors ${
          isResizing ? 'bg-blue-500' : 'group-hover:bg-blue-500/60 bg-transparent'
        }`} />
      </div>

      {/* Obsidian-Style Context / Dropdown Menu for Notes & Folders */}
      {activeItemMenu && typeof document !== 'undefined' && createPortal(
        (() => {
          const targetSpaces = visibleSpaces.filter((s) => s.id !== currentSpace.id)
          const renderMoveSpaceSection = (
            onPickSpace: (targetSpaceId: string) => void,
            allowPrivateSpaces: boolean = true
          ) => {
            const filteredTargetSpaces = allowPrivateSpaces
              ? targetSpaces
              : targetSpaces.filter((sp) => !sp.isPrivate)
            return (
            <div>
              <button
                onClick={() => setIsMoveSpaceExpanded((prev) => !prev)}
                className="w-full flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg hover:bg-white/10 text-left transition cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Folders size={15} className="shrink-0" />
                  <span className="truncate">Mover a espacio</span>
                </span>
                {isMoveSpaceExpanded ? (
                  <CaretDown size={12} className="text-white/50 shrink-0" />
                ) : (
                  <CaretRight size={12} className="text-white/50 shrink-0" />
                )}
              </button>

              {isMoveSpaceExpanded && (
                <div className="mt-0.5 ml-2 pl-2 border-l border-white/10 space-y-0.5 max-h-44 overflow-y-auto">
                  {filteredTargetSpaces.length === 0 ? (
                    <div className="px-2.5 py-1.5 text-[11px] text-white/40 italic">
                      No hay otros espacios
                    </div>
                  ) : (
                    filteredTargetSpaces.map((sp) => (
                      <button
                        key={sp.id}
                        onClick={() => {
                          onPickSpace(sp.id)
                          setActiveItemMenu(null)
                        }}
                        className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-left transition cursor-pointer"
                      >
                        <span className="shrink-0 flex items-center justify-center w-4 h-4">
                          {sp.icon && isEmoji(sp.icon) ? (
                            <AppleEmoji emoji={sp.icon} size={13} />
                          ) : (
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: sp.color || '#1e96eb' }}
                            />
                          )}
                        </span>
                        <span className="truncate flex-1 text-[11.5px]">{sp.name}</span>
                        {sp.isPrivate && <Lock size={11} className="text-amber-400 shrink-0" />}
                        {sp.adminOnly && !sp.isPrivate && <Shield size={11} className="text-violet-400 shrink-0" />}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
            )
          }

          return (
        <div
          className="fixed z-[99999] bg-[var(--app-bg-overlay)] border border-[var(--app-border-strong)] text-[var(--app-text-primary)] rounded-xl shadow-[var(--app-shadow-popover)] p-1 text-xs select-none w-56 max-h-[80vh] overflow-y-auto animate-in fade-in zoom-in-95 duration-75"
          style={{
            left: `${Math.max(8, Math.min(activeItemMenu.x, window.innerWidth - 236))}px`,
            top: `${Math.max(8, Math.min(activeItemMenu.y, window.innerHeight - (isMoveSpaceExpanded ? 440 : 360)))}px`
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {activeItemMenu.type === 'folder' ? (
            /* FOLDER ACTIONS (Identical to user's photo!) */
            <div className="space-y-0.5">
              <button
                onClick={() => {
                  if (activeItemMenu.path) {
                    handleCreateWorkspace(null, activeItemMenu.path, 'doc', false)
                  }
                  setActiveItemMenu(null)
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg hover:bg-white/10 text-left transition cursor-pointer"
              >
                <PencilSimple size={15} />
                <span>Nueva nota</span>
              </button>

              <button
                onClick={() => {
                  if (activeItemMenu.path) {
                    setCreatingSubfolderParent(activeItemMenu.path)
                    setFolderOpenMap((prev) => ({ ...prev, [activeItemMenu.path!]: true }))
                    setNewSubfolderName('')
                  }
                  setActiveItemMenu(null)
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg hover:bg-white/10 text-left transition cursor-pointer"
              >
                <Folder size={15} />
                <span>Nueva carpeta</span>
              </button>

              <button
                onClick={() => {
                  if (activeItemMenu.path) {
                    handleCreateWorkspace(null, activeItemMenu.path, 'canvas', false)
                  }
                  setActiveItemMenu(null)
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg hover:bg-white/10 text-left transition cursor-pointer"
              >
                <Kanban size={15} />
                <span>Nuevo lienzo</span>
              </button>

              {activeItemMenu.path && (() => {
                const path = normalizeFolderPath(activeItemMenu.path) || activeItemMenu.path
                const isImp = Boolean(importantFoldersMap[path])
                return (
                  <button
                    onClick={() => {
                      handleToggleImportantFolder({ stopPropagation: () => {} } as any, path)
                      setActiveItemMenu(null)
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-left transition cursor-pointer ${
                      isImp
                        ? 'bg-rose-500/15 text-rose-400 hover:bg-rose-500/25'
                        : 'hover:bg-white/10'
                    }`}
                  >
                    <Flag size={15} weight={isImp ? 'fill' : 'regular'} className={isImp ? 'text-rose-400' : ''} />
                    <span>{isImp ? 'Quitar importante' : 'Marcar carpeta importante'}</span>
                  </button>
                )
              })()}

              <div className="h-px bg-white/[0.06] my-1" />

              <div className="px-3 pt-1 pb-1.5">
                <div className="text-[10px] text-white/40 mb-1.5">Color de carpeta</div>
                <div className="grid grid-cols-9 gap-1">
                  {FOLDER_PALETTE.map((c, i) => {
                    const path = normalizeFolderPath(activeItemMenu.path) || activeItemMenu.path || ''
                    const current = folderColors[path] ?? folderColorIndex(path)
                    return (
                      <button
                        key={c.label}
                        title={c.label}
                        onClick={() => {
                          if (path) {
                            persistFolderColors((prev) => ({ ...prev, [path]: i }))
                          }
                        }}
                        className={`w-4 h-4 rounded-full border transition hover:scale-110 cursor-pointer ${
                          current === i ? 'ring-2 ring-white/80 ring-offset-1 ring-offset-[#252525]' : ''
                        }`}
                        style={{ background: c.bottom, borderColor: c.stroke }}
                      />
                    )
                  })}
                </div>
              </div>

              <div className="h-px bg-white/[0.06] my-1" />

              <button
                onClick={() => {
                  if (activeItemMenu.path) {
                    navigator.clipboard.writeText(activeItemMenu.path)
                    toast.success('Ruta de carpeta copiada')
                  }
                  setActiveItemMenu(null)
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg hover:bg-white/10 text-left transition cursor-pointer"
              >
                <Copy size={15} />
                <span>Copiar ruta</span>
              </button>

              {activeItemMenu.path && canMoveFolderToOtherSpace(activeItemMenu.path) && (
                <>
                  <div className="h-px bg-white/[0.06] my-1" />
                  {renderMoveSpaceSection((targetSpaceId) => {
                    if (activeItemMenu.path) {
                      handleMoveFolderToSpace(activeItemMenu.path, targetSpaceId)
                    }
                  })}
                </>
              )}

              <div className="h-px bg-white/[0.06] my-1" />

              <button
                onClick={() => {
                  if (activeItemMenu.path && activeItemMenu.name) {
                    const newName = prompt(`Renombrar carpeta "${activeItemMenu.name}":`, activeItemMenu.name)
                    if (newName) handleRenameFolder(activeItemMenu.path, newName)
                  }
                  setActiveItemMenu(null)
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg hover:bg-white/10 text-left transition cursor-pointer"
              >
                <PencilSimple size={15} />
                <span>Renombrar</span>
              </button>

              <button
                onClick={() => {
                  if (activeItemMenu.path) {
                    handleDeleteFolder(activeItemMenu.path)
                  }
                  setActiveItemMenu(null)
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg hover:bg-rose-500/20 text-rose-400 text-left transition cursor-pointer"
              >
                <Trash size={15} />
                <span>Borrar</span>
              </button>
            </div>
          ) : (
            /* NOTE / DOCUMENT ACTIONS (Obsidian Style) */
            <div className="space-y-0.5">
              <button
                onClick={() => {
                  if (activeItemMenu.id) {
                    onSelectWorkspace(activeItemMenu.id)
                  }
                  setActiveItemMenu(null)
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg hover:bg-white/10 text-left transition cursor-pointer"
              >
                <ArrowSquareOut size={15} />
                <span>Abrir nota</span>
              </button>

              <button
                onClick={() => {
                  if (activeItemMenu.id) {
                    handleDuplicateWorkspace(activeItemMenu.id)
                  }
                  setActiveItemMenu(null)
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg hover:bg-white/10 text-left transition cursor-pointer"
              >
                <Copy size={15} />
                <span>Hacer una copia</span>
              </button>

              <button
                onClick={() => {
                  const doc = workspaces.find((w) => w.id === activeItemMenu.id)
                  if (doc) {
                    handleToggleFavorite({ stopPropagation: () => {} } as any, doc)
                    toast.success(doc.isFavorite ? 'Quitado de favoritos' : 'Añadido a favoritos')
                  }
                  setActiveItemMenu(null)
                }}
                className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg hover:bg-white/10 text-left transition cursor-pointer"
              >
                <Star size={15} />
                <span>Marcar favorito</span>
              </button>

              {(() => {
                const doc = workspaces.find((w) => w.id === activeItemMenu.id)
                const isImp = Boolean(doc?.isImportant)
                return (
                  <button
                    onClick={() => {
                      if (doc) {
                        handleToggleImportant({ stopPropagation: () => {} } as any, doc)
                      }
                      setActiveItemMenu(null)
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg text-left transition cursor-pointer ${
                      isImp
                        ? 'bg-rose-500/15 text-rose-400 hover:bg-rose-500/25'
                        : 'hover:bg-white/10'
                    }`}
                  >
                    <Flag size={15} weight={isImp ? 'fill' : 'regular'} className={isImp ? 'text-rose-400' : ''} />
                    <span>{isImp ? 'Quitar importante' : 'Marcar super importante'}</span>
                  </button>
                )
              })()}

              {(() => {
                const targetDoc = workspaces.find((w) => w.id === activeItemMenu.id)
                const canEditDoc = canUserEditWorkspace(targetDoc, activeMember, authUser?.id)
                const canDeleteDoc = canUserDeleteWorkspace(targetDoc, activeMember, authUser?.id)
                const canTogglePriv = canUserTogglePrivacy(targetDoc, activeMember, authUser?.id)
                const canMoveDoc = canMoveDocToOtherSpace(targetDoc)

                return (
                  <>
                    {!canEditDoc && (
                      <div className="px-3 py-1.5 mb-1 rounded-lg bg-amber-400/10 border border-amber-400/20 text-amber-400 text-[11px] font-medium select-none">
                        Solo lectura ({targetDoc?.ownerName || 'otro autor'})
                      </div>
                    )}

                    {canTogglePriv && (
                      <button
                        onClick={() => {
                          if (targetDoc) {
                            handleTogglePrivateWorkspace({ stopPropagation: () => {} } as any, targetDoc)
                          }
                          setActiveItemMenu(null)
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg hover:bg-white/10 text-left transition cursor-pointer"
                      >
                        <Lock size={15} />
                        <span>{activeItemMenu.isPrivate ? 'Hacer pública (Equipo)' : 'Hacer privada (Solo tú)'}</span>
                      </button>
                    )}

                    {canEditDoc && (
                      <button
                        onClick={() => {
                          if (activeItemMenu.id) {
                            setEmojiPickerTarget({ id: activeItemMenu.id, type: 'doc' })
                          }
                          setActiveItemMenu(null)
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg hover:bg-white/10 text-left transition cursor-pointer"
                      >
                        <Tag size={15} />
                        <span>Cambiar icono...</span>
                      </button>
                    )}

                    {canMoveDoc && (
                      <>
                        <div className="h-px bg-white/[0.06] my-1" />
                        {renderMoveSpaceSection((targetSpaceId) => {
                          if (activeItemMenu.id) {
                            handleMoveDocToSpace(activeItemMenu.id, targetSpaceId)
                          }
                        }, canTogglePriv)}
                      </>
                    )}

                    {canEditDoc && <div className="h-px bg-white/[0.06] my-1" />}

                    {canEditDoc && (
                      <button
                        onClick={() => {
                          if (activeItemMenu.id) {
                            const currentTitle = activeItemMenu.name || 'Untitled'
                            const newTitle = prompt('Renombrar nota:', currentTitle)
                            if (newTitle && newTitle.trim()) {
                              db.workspaces.update(activeItemMenu.id, {
                                title: newTitle.trim(),
                                updatedAt: Date.now(),
                                syncStatus: 'pending'
                              })
                              syncEngine.scheduleSync(500)
                            }
                          }
                          setActiveItemMenu(null)
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg hover:bg-white/10 text-left transition cursor-pointer"
                      >
                        <PencilSimple size={15} />
                        <span>Renombrar</span>
                      </button>
                    )}

                    {canDeleteDoc && (
                      <button
                        onClick={() => {
                          if (activeItemMenu.id) {
                            handleDeleteWorkspace({ stopPropagation: () => {} } as any, activeItemMenu.id)
                          }
                          setActiveItemMenu(null)
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-1.5 rounded-lg hover:bg-rose-500/20 text-rose-400 text-left transition cursor-pointer"
                      >
                        <Trash size={15} />
                        <span>Borrar</span>
                      </button>
                    )}
                  </>
                )
              })()}
            </div>
          )}
        </div>
          )
        })(),
        document.body
      )}
    </aside>
  )
}
