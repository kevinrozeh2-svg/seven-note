import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import type { Editor } from '@tiptap/react'
import { CellSelection } from '@tiptap/pm/tables'
import { toSafeExternalUrl } from '../../lib/securityUtils'
import { detectLinkBrand, LinkBrandLogo } from '../../lib/linkBrands'
import {
  Highlighter,
  ChevronDown,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Code,
  Link2,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  MoreHorizontal,
  X,
  RemoveFormatting,
  Copy,
  List,
  ListOrdered,
  CheckSquare,
  Quote,
  Type,
  Heading1,
  Heading2,
  Heading3,
  Superscript,
  Subscript,
  ExternalLink,
  Unlink,
  Check,
  CaseUpper,
  CaseLower,
  CaseSensitive,
  Tag,
  MessageSquare
} from 'lucide-react'
import { INSERT_COLORS, type InsertColorId } from './NoteInsertsExtensions'
import { toast } from '../../lib/toast'
import { AppleEmoji } from '../ui/AppleEmoji'

interface FloatingSelectionMenuProps {
  editor: Editor | null
  workspaceId: string
  readOnly?: boolean
  activeTextColor: string | null
  isColorPickerOpen: boolean
  colorBtnRef: React.RefObject<HTMLButtonElement | null>
  onToggleColorPicker: () => void
  onOpenEmojiPicker: () => void
  onAddInlineComment?: (quote: string, range: { from: number; to: number }) => void
}

type SubMenuType = null | 'highlight' | 'block' | 'align' | 'link' | 'more' | 'chip'

const HIGHLIGHT_SWATCHES = [
  { label: 'Amarillo', color: '#fef08a' },
  { label: 'Menta', color: '#bbf7d0' },
  { label: 'Cielo', color: '#bae6fd' },
  { label: 'Lavanda', color: '#ddd6fe' },
  { label: 'Rosa', color: '#fbcfe8' },
  { label: 'Durazno', color: '#fed7aa' }
]

interface AnchorRect {
  top: number
  bottom: number
  left: number
  right: number
  width: number
}

interface SubMenuAnchor {
  type: Exclude<SubMenuType, null>
  triggerRect: DOMRect
}

export const FloatingSelectionMenu: React.FC<FloatingSelectionMenuProps> = ({
  editor,
  workspaceId,
  readOnly = false,
  activeTextColor,
  isColorPickerOpen,
  colorBtnRef,
  onToggleColorPicker,
  onOpenEmojiPicker,
  onAddInlineComment
}) => {
  const [selectionRect, setSelectionRect] = useState<AnchorRect | null>(null)
  const [menuCoords, setMenuCoords] = useState<{ left: number; top: number; ready: boolean }>({
    left: 0,
    top: 0,
    ready: false
  })
  const [subMenuAnchor, setSubMenuAnchor] = useState<SubMenuAnchor | null>(null)
  const [subMenuPos, setSubMenuPos] = useState<{ top: number; left: number; ready: boolean }>({
    top: 0,
    left: 0,
    ready: false
  })
  const [lastHighlightColor, setLastHighlightColor] = useState('#fef08a')
  const [linkUrl, setLinkUrl] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const [, forceUpdate] = useState(0)

  const openSubMenu: SubMenuType = subMenuAnchor?.type ?? null

  const menuRef = useRef<HTMLDivElement | null>(null)
  const subMenuRef = useRef<HTMLDivElement | null>(null)
  const isPointerDownRef = useRef(false)
  const dismissedSelectionKeyRef = useRef<string | null>(null)
  const rafRef = useRef<number | null>(null)
  const syncTimersRef = useRef<Array<ReturnType<typeof setTimeout>>>([])
  const selectionRectRef = useRef<AnchorRect | null>(null)
  const openSubMenuRef = useRef<SubMenuType>(null)

  useEffect(() => {
    selectionRectRef.current = selectionRect
  }, [selectionRect])

  useEffect(() => {
    openSubMenuRef.current = openSubMenu
  }, [openSubMenu])

  const clearPendingSyncTimers = useCallback(() => {
    for (const t of syncTimersRef.current) clearTimeout(t)
    syncTimersRef.current = []
  }, [])

  const closeSubMenu = useCallback(() => {
    setSubMenuAnchor(null)
    setSubMenuPos((prev) => ({ ...prev, ready: false }))
  }, [])

  const closeAll = useCallback(() => {
    setSelectionRect(null)
    setSubMenuAnchor(null)
    setSubMenuPos((prev) => ({ ...prev, ready: false }))
    setMenuCoords((prev) => ({ ...prev, ready: false }))
  }, [])

  // Reset when switching workspace or readOnly changes
  useEffect(() => {
    dismissedSelectionKeyRef.current = null
    isPointerDownRef.current = false
    clearPendingSyncTimers()
    const frame = requestAnimationFrame(() => closeAll())
    return () => cancelAnimationFrame(frame)
  }, [workspaceId, readOnly, closeAll, clearPendingSyncTimers])

  // Compute current valid text selection bounding rect (viewport-safe for multi-line & scrolled selections)
  const computeSelectionRect = useCallback((): AnchorRect | null => {
    if (!editor || editor.isDestroyed || readOnly || !editor.isEditable) return null
    const { selection } = editor.state
    if (selection.empty) return null
    // Ignore NodeSelection (images, horizontal rules, etc.) and table CellSelection
    if ('node' in selection && (selection as any).node) return null
    if (selection instanceof CellSelection) return null
    // Ignore code blocks
    if (editor.isActive('codeBlock')) return null

    const selectedText = editor.state.doc.textBetween(selection.from, selection.to, ' ').trim()
    if (!selectedText) return null

    const vh = window.innerHeight
    const vw = window.innerWidth
    const minTopVisible = 40
    const maxBottomVisible = vh - 8

    // 1. Prefer DOM Range client rects (accurately handles multi-block & partially scrolled selections)
    try {
      const domSel = window.getSelection()
      if (domSel && domSel.rangeCount > 0 && !domSel.isCollapsed) {
        const range = domSel.getRangeAt(0)
        const ancestor = range.commonAncestorContainer
        const editorDom = editor.view.dom
        const isInEditor =
          editorDom.contains(ancestor) ||
          (ancestor instanceof Node && ancestor.contains(editorDom))

        if (isInEditor) {
          const rawRects = Array.from(range.getClientRects()).filter(
            (r) => (r.width > 0.5 || r.height > 0.5) && r.right >= 0 && r.left <= vw
          )
          const visibleRects = rawRects.filter(
            (r) => r.bottom >= minTopVisible && r.top <= maxBottomVisible
          )

          if (visibleRects.length > 0) {
            let top = Infinity
            let bottom = -Infinity
            let left = Infinity
            let right = -Infinity
            for (const r of visibleRects) {
              if (r.top < top) top = r.top
              if (r.bottom > bottom) bottom = r.bottom
              if (r.left < left) left = r.left
              if (r.right > right) right = r.right
            }
            return {
              top,
              bottom,
              left,
              right,
              width: Math.max(1, right - left)
            }
          }

          // Fallback to single bounding rect if getClientRects was empty
          const rect = range.getBoundingClientRect()
          if (rect.width > 0 || rect.height > 0) {
            if (rect.bottom < minTopVisible || rect.top > maxBottomVisible) {
              return null
            }
            return {
              top: Math.max(minTopVisible, rect.top),
              bottom: Math.min(maxBottomVisible, rect.bottom),
              left: rect.left,
              right: rect.right,
              width: Math.max(1, rect.width)
            }
          }
        }
      }
    } catch {
      // Fall through to ProseMirror coordsAtPos
    }

    // 2. Reliable ProseMirror fallback (Ctrl+A, triple-click, programmatic selection)
    try {
      const start = editor.view.coordsAtPos(selection.from)
      const end = editor.view.coordsAtPos(selection.to)
      const top = Math.min(start.top, end.top)
      const bottom = Math.max(start.bottom, end.bottom)
      const left = Math.min(start.left, end.left)
      const right = Math.max(start.right, end.right)
      if (bottom < minTopVisible || top > maxBottomVisible) return null
      return {
        top: Math.max(minTopVisible, top),
        bottom: Math.min(maxBottomVisible, bottom),
        left,
        right,
        width: Math.max(1, right - left)
      }
    } catch {
      return null
    }
  }, [editor, readOnly])

  const syncMenuFromEditor = useCallback(() => {
    if (!editor || editor.isDestroyed) return
    if (isPointerDownRef.current) return

    const { from, to, empty } = editor.state.selection
    if (empty) {
      dismissedSelectionKeyRef.current = null
      if (selectionRectRef.current !== null || openSubMenuRef.current !== null) {
        closeAll()
      }
      return
    }

    const selKey = `${from}:${to}`
    if (dismissedSelectionKeyRef.current === selKey) {
      return
    }
    if (dismissedSelectionKeyRef.current && dismissedSelectionKeyRef.current !== selKey) {
      dismissedSelectionKeyRef.current = null
    }

    const rect = computeSelectionRect()
    if (!rect) {
      if (selectionRectRef.current !== null || openSubMenuRef.current !== null) {
        closeAll()
      }
    } else {
      setSelectionRect(rect)
      forceUpdate((n) => (n + 1) % 100000)
    }
  }, [editor, computeSelectionRect, closeAll])

  const scheduleSyncPasses = useCallback(
    (delays: number[] = [0, 48]) => {
      clearPendingSyncTimers()
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      rafRef.current = requestAnimationFrame(() => {
        if (!isPointerDownRef.current) {
          syncMenuFromEditor()
        }
      })
      for (const delay of delays) {
        if (delay <= 0) continue
        const timer = setTimeout(() => {
          if (!isPointerDownRef.current) {
            syncMenuFromEditor()
          }
        }, delay)
        syncTimersRef.current.push(timer)
      }
    },
    [clearPendingSyncTimers, syncMenuFromEditor]
  )

  // Subscribe to TipTap selection/transaction/blur events + DOM selectionchange
  useEffect(() => {
    if (!editor || readOnly) return

    const onSelectionUpdate = () => {
      if (isPointerDownRef.current) return
      syncMenuFromEditor()
    }

    const onTransaction = ({ transaction }: { transaction: { docChanged: boolean; selectionSet: boolean } }) => {
      if (isPointerDownRef.current) return
      if (transaction.docChanged || transaction.selectionSet) {
        syncMenuFromEditor()
      } else if (selectionRectRef.current) {
        forceUpdate((n) => (n + 1) % 100000)
      }
    }

    const onBlur = () => {
      // Wait one micro-frame so document.activeElement reflects the new focus target
      requestAnimationFrame(() => {
        if (isPointerDownRef.current) return
        const active = document.activeElement
        const stayedInsideToolbar =
          active &&
          (menuRef.current?.contains(active) ||
            subMenuRef.current?.contains(active) ||
            (active as HTMLElement)?.closest?.('[data-text-color-popover]'))
        if (stayedInsideToolbar) return
        if (!editor.isDestroyed && !editor.isFocused) {
          closeAll()
        }
      })
    }

    const onDomSelectionChange = () => {
      if (isPointerDownRef.current) return
      scheduleSyncPasses([28])
    }

    editor.on('selectionUpdate', onSelectionUpdate)
    editor.on('transaction', onTransaction)
    editor.on('blur', onBlur)
    document.addEventListener('selectionchange', onDomSelectionChange)
    return () => {
      editor.off('selectionUpdate', onSelectionUpdate)
      editor.off('transaction', onTransaction)
      editor.off('blur', onBlur)
      document.removeEventListener('selectionchange', onDomSelectionChange)
      clearPendingSyncTimers()
    }
  }, [editor, readOnly, syncMenuFromEditor, scheduleSyncPasses, closeAll, clearPendingSyncTimers])

  // Global pointer, drag, focus, and keyboard lifecycle (never torn down on selectionRect changes)
  useEffect(() => {
    if (!editor || readOnly) return

    const isInsideOverlayUi = (target: Node | null): boolean => {
      if (!target) return false
      if (menuRef.current?.contains(target) || subMenuRef.current?.contains(target)) return true
      if ((target as HTMLElement)?.closest?.('[data-text-color-popover]')) return true
      return false
    }

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null
      if (!target) return

      // Clicking inside the floating menu, its sub-popovers, or the color picker keeps it open
      if (isInsideOverlayUi(target)) {
        return
      }

      // Only primary button drags should suppress the menu until pointerup.
      // Right-clicks (button === 2) must NEVER latch isPointerDownRef because the OS menu swallows pointerup.
      if (e.button === 0) {
        isPointerDownRef.current = true
        // Hide stale toolbar immediately when starting a new click/drag so it never freezes in place
        if (selectionRectRef.current !== null || openSubMenuRef.current !== null) {
          closeAll()
        }
      } else {
        isPointerDownRef.current = false
        closeAll()
      }
    }

    const finishPointerInteraction = (e?: Event) => {
      const target = (e?.target as Node | null) ?? null
      const wasDown = isPointerDownRef.current
      isPointerDownRef.current = false

      if (target && isInsideOverlayUi(target)) {
        return
      }

      // Always re-sync after primary pointer release (also covers margin-to-text drags)
      if (wasDown || (target && editor.view.dom.contains(target))) {
        scheduleSyncPasses([0, 48, 120])
      }
    }

    // Safety net: if pointerup was swallowed (e.g. released outside window), pointermove with buttons===0 unlocks immediately
    const onPointerMove = (e: PointerEvent) => {
      if (isPointerDownRef.current && e.buttons === 0) {
        isPointerDownRef.current = false
        scheduleSyncPasses([0, 40])
      }
    }

    const onDragStart = () => {
      isPointerDownRef.current = false
      closeAll()
    }

    const onDragEnd = () => {
      isPointerDownRef.current = false
      scheduleSyncPasses([0, 50])
    }

    const onContextMenu = () => {
      isPointerDownRef.current = false
    }

    const onWindowBlur = () => {
      isPointerDownRef.current = false
    }

    const onDblClick = (e: MouseEvent) => {
      const target = e.target as Node | null
      if (target && editor.view.dom.contains(target)) {
        isPointerDownRef.current = false
        scheduleSyncPasses([0, 40, 110])
      }
    }

    const onKeyUp = (e: KeyboardEvent) => {
      if (
        e.key === 'Shift' ||
        e.key.startsWith('Arrow') ||
        e.key === 'Home' ||
        e.key === 'End' ||
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a')
      ) {
        isPointerDownRef.current = false
        scheduleSyncPasses([0, 32])
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (openSubMenuRef.current) {
          e.stopPropagation()
          closeSubMenu()
        } else if (selectionRectRef.current) {
          const { from, to } = editor.state.selection
          dismissedSelectionKeyRef.current = `${from}:${to}`
          closeAll()
        }
      }
    }

    document.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('pointerup', finishPointerInteraction, true)
    window.addEventListener('pointercancel', finishPointerInteraction, true)
    window.addEventListener('mouseup', finishPointerInteraction, true)
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('dragstart', onDragStart, true)
    window.addEventListener('dragend', onDragEnd, true)
    window.addEventListener('contextmenu', onContextMenu, true)
    window.addEventListener('blur', onWindowBlur)
    document.addEventListener('dblclick', onDblClick, true)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('keydown', onKeyDown)

    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('pointerup', finishPointerInteraction, true)
      window.removeEventListener('pointercancel', finishPointerInteraction, true)
      window.removeEventListener('mouseup', finishPointerInteraction, true)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('dragstart', onDragStart, true)
      window.removeEventListener('dragend', onDragEnd, true)
      window.removeEventListener('contextmenu', onContextMenu, true)
      window.removeEventListener('blur', onWindowBlur)
      document.removeEventListener('dblclick', onDblClick, true)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [editor, readOnly, closeAll, closeSubMenu, scheduleSyncPasses])

  // Reposition smoothly on scroll and resize; close orphaned sub-menus on scroll
  const hasSelectionRect = selectionRect !== null
  useEffect(() => {
    if (!hasSelectionRect) return

    const handleScroll = (e: Event) => {
      // Ignore scrolling inside the toolbar itself or its sub-popovers
      const target = e.target as Node | null
      if (target && (menuRef.current?.contains(target) || subMenuRef.current?.contains(target))) {
        return
      }
      if (openSubMenuRef.current) {
        closeSubMenu()
      }
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      rafRef.current = requestAnimationFrame(() => {
        if (isPointerDownRef.current) return
        const nextRect = computeSelectionRect()
        if (!nextRect) {
          closeAll()
        } else {
          setSelectionRect(nextRect)
        }
      })
    }

    const handleResize = () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      rafRef.current = requestAnimationFrame(() => {
        if (isPointerDownRef.current) return
        const nextRect = computeSelectionRect()
        if (!nextRect) {
          closeAll()
        } else {
          setSelectionRect(nextRect)
        }
      })
    }

    window.addEventListener('scroll', handleScroll, true)
    window.addEventListener('resize', handleResize)
    return () => {
      window.removeEventListener('scroll', handleScroll, true)
      window.removeEventListener('resize', handleResize)
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [hasSelectionRect, computeSelectionRect, closeAll, closeSubMenu])

  // Measure actual toolbar dimensions and clamp cleanly inside viewport (auto-flip below if near top)
  useLayoutEffect(() => {
    if (!selectionRect || !menuRef.current) return

    const menuEl = menuRef.current
    const menuW = Math.min(menuEl.offsetWidth || 440, window.innerWidth - 24)
    const menuH = menuEl.offsetHeight || 40
    const margin = 12
    const gap = 10

    const centerX = selectionRect.left + selectionRect.width / 2
    const left = Math.max(margin, Math.min(window.innerWidth - menuW - margin, centerX - menuW / 2))

    let top = selectionRect.top - menuH - gap
    if (top < 54) {
      top = selectionRect.bottom + gap
      if (top + menuH > window.innerHeight - margin) {
        top = Math.max(54, window.innerHeight - menuH - margin)
      }
    }

    setMenuCoords({ left, top, ready: true })
  }, [selectionRect])

  // Measure actual sub-popover dimensions so tall menus (like Block Type) auto-flip & never clip
  useLayoutEffect(() => {
    if (!subMenuAnchor || !subMenuRef.current) return

    const popEl = subMenuRef.current
    const popW = popEl.offsetWidth || 200
    const popH = popEl.offsetHeight || 180
    const rect = subMenuAnchor.triggerRect
    const margin = 12
    const gap = 8

    const left = Math.max(
      margin,
      Math.min(window.innerWidth - popW - margin, rect.left + rect.width / 2 - popW / 2)
    )

    let top = rect.bottom + gap
    if (top + popH > window.innerHeight - margin) {
      const aboveTop = rect.top - gap - popH
      top = aboveTop >= 54 ? aboveTop : Math.max(54, window.innerHeight - popH - margin)
    }

    setSubMenuPos({ top, left, ready: true })
  }, [subMenuAnchor])

  // Roving tabindex fallback for browsers without native focusgroup support
  useEffect(() => {
    const bar = menuRef.current
    if (!hasSelectionRect || !bar) return
    if ('focusGroup' in HTMLElement.prototype) return

    const getItems = () =>
      Array.from(bar.querySelectorAll<HTMLButtonElement>('button:not([disabled])'))

    const items = getItems()
    items.forEach((b, i) => {
      b.tabIndex = i === 0 ? 0 : -1
    })

    const onFocusIn = (e: FocusEvent) => {
      const currentItems = getItems()
      const target = e.target as HTMLButtonElement | null
      if (target && currentItems.includes(target)) {
        currentItems.forEach((b) => {
          b.tabIndex = b === target ? 0 : -1
        })
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      const currentItems = getItems()
      const idx = currentItems.indexOf(document.activeElement as HTMLButtonElement)
      if (idx === -1) return

      const rtl = getComputedStyle(bar).direction === 'rtl'
      let nextIdx = -1
      if (e.key === 'ArrowRight') nextIdx = (idx + (rtl ? -1 : 1) + currentItems.length) % currentItems.length
      else if (e.key === 'ArrowLeft') nextIdx = (idx + (rtl ? 1 : -1) + currentItems.length) % currentItems.length
      else if (e.key === 'Home') nextIdx = 0
      else if (e.key === 'End') nextIdx = currentItems.length - 1

      if (nextIdx !== -1) {
        e.preventDefault()
        currentItems[nextIdx]?.focus()
      }
    }

    bar.addEventListener('focusin', onFocusIn)
    bar.addEventListener('keydown', onKeyDown)
    return () => {
      bar.removeEventListener('focusin', onFocusIn)
      bar.removeEventListener('keydown', onKeyDown)
    }
  }, [hasSelectionRect])

  const openAnchoredSubMenu = (type: Exclude<SubMenuType, null>, triggerEl: HTMLElement | null) => {
    if (openSubMenu === type) {
      closeSubMenu()
      return
    }
    if (!triggerEl) return
    if (type === 'link' && editor) {
      setLinkUrl(editor.getAttributes('link')?.href || '')
    }
    setSubMenuPos((prev) => ({ ...prev, ready: false }))
    setSubMenuAnchor({ type, triggerRect: triggerEl.getBoundingClientRect() })
  }

  // Text case transform helper
  const transformSelectedCase = (mode: 'upper' | 'lower' | 'title') => {
    if (!editor) return
    const { from, to } = editor.state.selection
    const text = editor.state.doc.textBetween(from, to, '\n')
    if (!text) return
    let next = text
    if (mode === 'upper') next = text.toUpperCase()
    else if (mode === 'lower') next = text.toLowerCase()
    else if (mode === 'title') {
      next = text.replace(/\b\p{L}/gu, (c) => c.toUpperCase())
    }
    editor.chain().focus().insertContentAt({ from, to }, next).run()
    closeSubMenu()
  }

  const handleCopySelection = async () => {
    if (!editor) return
    const { from, to } = editor.state.selection
    const text = editor.state.doc.textBetween(from, to, '\n')
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      toast.success('Texto copiado')
      setStatusMessage('Texto copiado')
    } catch {
      toast.error('No se pudo copiar')
      setStatusMessage('No se pudo copiar')
    }
    closeSubMenu()
  }

  const handleApplyLink = () => {
    if (!editor) return
    const trimmed = linkUrl.trim()
    if (!trimmed) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run()
      closeSubMenu()
      return
    }
    const normalized = /^(https?:\/\/|mailto:|tel:|#)/i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`
    editor.chain().focus().extendMarkRange('link').setLink({ href: normalized }).run()
    closeSubMenu()
    toast.success('Enlace aplicado')
    setStatusMessage('Enlace aplicado')
  }

  const handleConvertSelectionToChip = (color: InsertColorId) => {
    if (!editor) return
    const { from, to } = editor.state.selection
    const selectedText = editor.state.doc.textBetween(from, to, ' ').trim()
    if (!selectedText) return
    const existingHref = editor.isActive('link') ? String(editor.getAttributes('link')?.href || '') : ''
    editor
      .chain()
      .focus()
      .deleteRange({ from, to })
      .insertContentAt(from, {
        type: 'inlineChip',
        attrs: {
          label: selectedText.slice(0, 80),
          color,
          shape: 'rounded',
          icon: 'square',
          href: existingHref
        }
      })
      .run()
    closeAll()
  }

  if (!editor || readOnly || !selectionRect) return null

  const activeBlockLabel = editor.isActive('heading', { level: 1 })
    ? 'H1'
    : editor.isActive('heading', { level: 2 })
    ? 'H2'
    : editor.isActive('heading', { level: 3 })
    ? 'H3'
    : editor.isActive('bulletList')
    ? 'Lista'
    : editor.isActive('orderedList')
    ? '1. Lista'
    : editor.isActive('taskList')
    ? 'Tareas'
    : editor.isActive('calloutBlock')
    ? 'Destacado'
    : editor.isActive('blockquote')
    ? 'Cita'
    : 'Texto'

  const activeAlign = editor.isActive({ textAlign: 'center' })
    ? 'center'
    : editor.isActive({ textAlign: 'right' })
    ? 'right'
    : editor.isActive({ textAlign: 'justify' })
    ? 'justify'
    : 'left'

  const AlignActiveIcon =
    activeAlign === 'center'
      ? AlignCenter
      : activeAlign === 'right'
      ? AlignRight
      : activeAlign === 'justify'
      ? AlignJustify
      : AlignLeft

  const isHighlighted = editor.isActive('highlight')
  const activeHighlightColor = isHighlighted
    ? (editor.getAttributes('highlight')?.color as string | undefined) || lastHighlightColor
    : lastHighlightColor
  const isLinkActive = editor.isActive('link')

  const isBold = editor.isActive('bold')
  const isItalic = editor.isActive('italic')
  const isUnderline = editor.isActive('underline')
  const isStrike = editor.isActive('strike')
  const isCode = editor.isActive('code')

  return createPortal(
    <>
      {/* Accessible live region outside the toolbar for action feedback */}
      <p role="status" className="sr-only">
        {statusMessage}
      </p>

      <div
        ref={menuRef}
        role="toolbar"
        aria-label="Formato de texto"
        {...({ focusgroup: 'toolbar wrap' } as Record<string, string>)}
        onMouseDown={(e) => {
          // Prevent stealing focus from TipTap editor
          e.preventDefault()
        }}
        style={{
          position: 'fixed',
          left: `${menuCoords.left}px`,
          top: `${menuCoords.top}px`,
          opacity: menuCoords.ready ? 1 : 0,
          transform: menuCoords.ready ? 'translate3d(0, 0, 0)' : 'translate3d(0, 4px, 0)'
        }}
        className="sn-selection-toolbar pill-capsule-bar z-[95] flex items-center gap-0.5 px-1.5 py-1 max-w-[calc(100vw-24px)] overflow-x-auto no-scrollbar select-none"
      >
        {/* Group 1: Highlight & Block Type */}
        <div role="group" aria-label="Resaltado y bloque" className="flex items-center gap-0.5 shrink-0">
          {/* Refined Split Highlight Control (no neon halo, live swatch dot) */}
          <div
            className="sn-sel-split-highlight flex items-center shrink-0 rounded-[7px] border transition-colors"
            data-active={isHighlighted ? 'true' : 'false'}
          >
            <button
              type="button"
              aria-pressed={isHighlighted}
              aria-label="Destacar texto seleccionado"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() =>
                (editor.chain().focus() as any)
                  .toggleMark('highlight', { color: lastHighlightColor })
                  .run()
              }
              className="sn-sel-btn sn-sel-highlight-main h-7 pl-2 pr-1.5 rounded-l-[6px] text-[12px] font-medium flex items-center gap-1.5 cursor-pointer"
              title="Destacar texto seleccionado"
            >
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-black/15 dark:ring-white/20"
                style={{ backgroundColor: activeHighlightColor }}
                aria-hidden="true"
              />
              <Highlighter className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline tracking-[-0.01em]">Destacar</span>
            </button>
            <button
              type="button"
              aria-label="Elegir color de resaltado"
              aria-expanded={openSubMenu === 'highlight'}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => openAnchoredSubMenu('highlight', e.currentTarget)}
              className="sn-sel-btn sn-sel-highlight-caret h-7 px-1 rounded-r-[6px] flex items-center justify-center cursor-pointer"
              title="Elegir color de resaltado"
            >
              <ChevronDown className="w-3 h-3 opacity-75" aria-hidden="true" />
            </button>
          </div>

          {/* Block Type Dropdown ("Texto ▾" / H1 / H2 / H3 / Lists / Quote) */}
          <button
            type="button"
            aria-label={`Tipo de bloque: ${activeBlockLabel}`}
            aria-expanded={openSubMenu === 'block'}
            data-active={openSubMenu === 'block' || activeBlockLabel !== 'Texto' ? 'true' : 'false'}
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => openAnchoredSubMenu('block', e.currentTarget)}
            className="sn-sel-btn h-7 px-2 rounded-[7px] text-[12px] font-medium flex items-center gap-1 cursor-pointer shrink-0 tracking-[-0.01em]"
            title="Cambiar tipo de bloque (H1, H2, H3, Lista, Cita)"
          >
            <span>{activeBlockLabel}</span>
            <ChevronDown className="w-3 h-3 opacity-65" aria-hidden="true" />
          </button>
        </div>

        <span role="separator" aria-orientation="vertical" className="sn-sel-divider" />

        {/* Group 2: Inline Formatting */}
        <div role="group" aria-label="Estilo de texto" className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            aria-pressed={isBold}
            aria-label="Negrita"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleBold().run()}
            className="sn-sel-btn"
            title="Negrita (Ctrl+B)"
          >
            <Bold className="w-3.5 h-3.5" strokeWidth={2.25} aria-hidden="true" />
          </button>

          <button
            type="button"
            aria-pressed={isItalic}
            aria-label="Cursiva"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleItalic().run()}
            className="sn-sel-btn"
            title="Cursiva (Ctrl+I)"
          >
            <Italic className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            aria-pressed={isUnderline}
            aria-label="Subrayado"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleUnderline().run()}
            className="sn-sel-btn"
            title="Subrayado (Ctrl+U)"
          >
            <Underline className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            aria-pressed={isStrike}
            aria-label="Tachado"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleStrike().run()}
            className="sn-sel-btn"
            title="Tachado (Ctrl+Shift+S)"
          >
            <Strikethrough className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            aria-pressed={isCode}
            aria-label="Código en línea"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => editor.chain().focus().toggleCode().run()}
            className="sn-sel-btn"
            title="Código en línea (Ctrl+E)"
          >
            <Code className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <span role="separator" aria-orientation="vertical" className="sn-sel-divider" />

        {/* Group 3: Link, Chip & Text Color */}
        <div role="group" aria-label="Enlace, cápsula y color" className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            aria-pressed={isLinkActive}
            aria-expanded={openSubMenu === 'link'}
            aria-label="Añadir o editar enlace"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => openAnchoredSubMenu('link', e.currentTarget)}
            className="sn-sel-btn"
            title="Añadir o editar enlace"
          >
            <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            aria-expanded={openSubMenu === 'chip'}
            data-active={openSubMenu === 'chip' ? 'true' : 'false'}
            aria-label="Convertir en cápsula con color y forma"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => openAnchoredSubMenu('chip', e.currentTarget)}
            className="sn-sel-btn"
            title="Convertir en cápsula con color y forma"
          >
            <Tag className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          {onAddInlineComment && (
            <button
              type="button"
              aria-label="Añadir comentario al texto seleccionado"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const { from, to } = editor.state.selection
                const quote = editor.state.doc.textBetween(from, to, ' ').trim()
                if (!quote) return
                onAddInlineComment(quote, { from, to })
                closeAll()
              }}
              className="sn-sel-btn px-1.5 gap-1"
              title="Añadir comentario inline"
            >
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="text-[11px] font-medium hidden sm:inline">Comentar</span>
            </button>
          )}

          <button
            ref={colorBtnRef}
            type="button"
            aria-expanded={isColorPickerOpen}
            data-active={isColorPickerOpen || Boolean(activeTextColor) ? 'true' : 'false'}
            aria-label="Color de texto"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              closeSubMenu()
              onToggleColorPicker()
            }}
            className="sn-sel-btn flex-col gap-[1px]"
            title="Color de texto"
          >
            <span className="text-[11px] font-bold leading-none" aria-hidden="true">
              A
            </span>
            <span
              className="w-3.5 h-[2.5px] rounded-full"
              style={{ backgroundColor: activeTextColor || 'currentColor' }}
              aria-hidden="true"
            />
          </button>
        </div>

        <span role="separator" aria-orientation="vertical" className="sn-sel-divider" />

        {/* Group 4: Alignment, More Actions & Dismiss */}
        <div role="group" aria-label="Alineación y más opciones" className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            aria-expanded={openSubMenu === 'align'}
            data-active={openSubMenu === 'align' ? 'true' : 'false'}
            aria-label="Alineación de texto"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => openAnchoredSubMenu('align', e.currentTarget)}
            className="sn-sel-btn px-1.5 gap-0.5"
            title="Alineación de texto"
          >
            <AlignActiveIcon className="w-3.5 h-3.5" aria-hidden="true" />
            <ChevronDown className="w-2.5 h-2.5 opacity-65" aria-hidden="true" />
          </button>

          <button
            type="button"
            aria-expanded={openSubMenu === 'more'}
            data-active={openSubMenu === 'more' ? 'true' : 'false'}
            aria-label="Más opciones"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => openAnchoredSubMenu('more', e.currentTarget)}
            className="sn-sel-btn"
            title="Más opciones (Mayúsculas, Superíndice, Copiar, Limpiar formato)"
          >
            <MoreHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            aria-label="Cerrar barra"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              const { from, to } = editor.state.selection
              dismissedSelectionKeyRef.current = `${from}:${to}`
              closeAll()
            }}
            className="sn-sel-btn sn-sel-close"
            title="Cerrar barra (Esc)"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Portal Sub-Popovers (viewport-clamped & theme-aware) */}
      {openSubMenu && (
        <div
          ref={subMenuRef}
          onMouseDown={(e) => {
            // Allow focusing the URL input inside the link popover
            if (openSubMenu !== 'link') e.preventDefault()
          }}
          style={{
            position: 'fixed',
            top: `${subMenuPos.top}px`,
            left: `${subMenuPos.left}px`,
            opacity: subMenuPos.ready ? 1 : 0,
            transform: subMenuPos.ready ? 'translate3d(0, 0, 0)' : 'translate3d(0, 3px, 0)'
          }}
          className="sn-selection-popover z-[110] rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)] text-[var(--app-text-primary)] shadow-[var(--app-shadow-popover)] select-none"
        >
          {/* INLINE CHIP / PILL POPOVER */}
          {openSubMenu === 'chip' && (
            <div className="p-2.5 w-[216px] space-y-2">
              <div className="text-[11px] font-semibold text-[var(--app-text-secondary)]">
                Convertir en cápsula
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {INSERT_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleConvertSelectionToChip(c.id)}
                    className="w-6 h-6 rounded-md border border-black/15 dark:border-white/15 hover:scale-110 transition-transform cursor-pointer"
                    style={{ backgroundColor: c.swatch }}
                    title={c.label}
                    aria-label={`Cápsula color ${c.label}`}
                  />
                ))}
              </div>
              <div className="text-[11px] text-[var(--app-text-muted)] leading-snug">
                Haz clic en la cápsula creada para cambiar su forma o ícono.
              </div>
            </div>
          )}

          {/* HIGHLIGHT COLORS POPOVER */}
          {openSubMenu === 'highlight' && (
            <div className="p-2.5 w-[204px] space-y-2">
              <div className="text-[11px] font-semibold text-[var(--app-text-secondary)]">
                Color de resaltado
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {HIGHLIGHT_SWATCHES.map((s) => {
                  const selected = activeHighlightColor.toLowerCase() === s.color.toLowerCase()
                  return (
                    <button
                      key={s.color}
                      type="button"
                      aria-label={s.label}
                      aria-pressed={selected}
                      onClick={() => {
                        setLastHighlightColor(s.color)
                        ;(editor.chain().focus() as any)
                          .setMark('highlight', { color: s.color })
                          .run()
                        closeSubMenu()
                      }}
                      className={`w-6 h-6 rounded-md border border-black/15 dark:border-white/15 hover:scale-110 transition-transform cursor-pointer flex items-center justify-center ${
                        selected ? 'ring-2 ring-[var(--app-accent)] ring-offset-1 ring-offset-[var(--app-bg-overlay)]' : ''
                      }`}
                      style={{ backgroundColor: s.color }}
                      title={s.label}
                    >
                      {selected && <Check className="w-3 h-3 text-neutral-900" strokeWidth={2.5} aria-hidden="true" />}
                    </button>
                  )
                })}
              </div>
              {isHighlighted && (
                <button
                  type="button"
                  onClick={() => {
                    ;(editor.chain().focus() as any).unsetMark('highlight').run()
                    closeSubMenu()
                  }}
                  className="w-full py-1.5 rounded-md text-[11.5px] font-medium text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition-colors cursor-pointer"
                >
                  Quitar resaltado
                </button>
              )}
            </div>
          )}

          {/* BLOCK TYPE / TURN INTO POPOVER */}
          {openSubMenu === 'block' && (
            <div className="p-1.5 w-[196px] space-y-0.5 text-xs">
              {[
                {
                  label: 'Párrafo',
                  icon: Type,
                  active: editor.isActive('paragraph') && !editor.isActive('blockquote'),
                  action: () => editor.chain().focus().setParagraph().run()
                },
                {
                  label: 'Título 1 (H1)',
                  icon: Heading1,
                  active: editor.isActive('heading', { level: 1 }),
                  action: () => editor.chain().focus().toggleHeading({ level: 1 }).run()
                },
                {
                  label: 'Título 2 (H2)',
                  icon: Heading2,
                  active: editor.isActive('heading', { level: 2 }),
                  action: () => editor.chain().focus().toggleHeading({ level: 2 }).run()
                },
                {
                  label: 'Título 3 (H3)',
                  icon: Heading3,
                  active: editor.isActive('heading', { level: 3 }),
                  action: () => editor.chain().focus().toggleHeading({ level: 3 }).run()
                },
                {
                  label: 'Lista con viñetas',
                  icon: List,
                  active: editor.isActive('bulletList'),
                  action: () => editor.chain().focus().toggleBulletList().run()
                },
                {
                  label: 'Lista numerada',
                  icon: ListOrdered,
                  active: editor.isActive('orderedList'),
                  action: () => editor.chain().focus().toggleOrderedList().run()
                },
                {
                  label: 'Lista de tareas',
                  icon: CheckSquare,
                  active: editor.isActive('taskList'),
                  action: () => editor.chain().focus().toggleTaskList().run()
                },
                {
                  label: 'Cita',
                  icon: Quote,
                  active: editor.isActive('blockquote'),
                  action: () => editor.chain().focus().toggleBlockquote().run()
                },
                {
                  label: 'Bloque destacado',
                  icon: MessageSquare,
                  active: editor.isActive('calloutBlock'),
                  action: () => {
                    if (editor.isActive('calloutBlock')) {
                      editor.chain().focus().lift('calloutBlock').run()
                    } else {
                      editor
                        .chain()
                        .focus()
                        .wrapIn('calloutBlock', { color: 'neutral', icon: 'coffee', variant: 'soft' })
                        .run()
                    }
                  }
                }
              ].map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.label}
                    type="button"
                    aria-pressed={item.active}
                    onClick={() => {
                      item.action()
                      closeSubMenu()
                    }}
                    className={`sn-sel-menu-item w-full px-2 py-1.5 rounded-md flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      item.active ? 'sn-sel-menu-item-active' : ''
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
                      <span>{item.label}</span>
                    </span>
                    {item.active && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                  </button>
                )
              })}
            </div>
          )}

          {/* ALIGNMENT POPOVER */}
          {openSubMenu === 'align' && (
            <div className="p-1.5 flex items-center gap-1" role="group" aria-label="Alineación">
              {(
                [
                  { id: 'left', label: 'Izquierda', icon: AlignLeft },
                  { id: 'center', label: 'Centro', icon: AlignCenter },
                  { id: 'right', label: 'Derecha', icon: AlignRight },
                  { id: 'justify', label: 'Justificar', icon: AlignJustify }
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = activeAlign === id
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    aria-label={label}
                    onClick={() => {
                      editor.chain().focus().setTextAlign(id).run()
                      closeSubMenu()
                    }}
                    className="sn-sel-btn"
                    title={label}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )
              })}
            </div>
          )}

          {/* LINK INPUT POPOVER */}
          {openSubMenu === 'link' && (
            <div className="p-2.5 w-[264px] space-y-2">
              <div className="text-[11px] font-semibold text-[var(--app-text-secondary)]">
                Insertar o editar enlace
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="url"
                  value={linkUrl}
                  onChange={(e) => setLinkUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      handleApplyLink()
                    }
                    if (e.key === 'Escape') closeSubMenu()
                  }}
                  placeholder="https://ejemplo.com"
                  autoFocus
                  className="flex-1 px-2.5 py-1.5 text-xs rounded-md bg-[var(--app-bg-secondary)] border border-[var(--app-border-strong)] text-[var(--app-text-primary)] placeholder:text-[var(--app-text-muted)] outline-none focus:border-[var(--app-accent)]"
                />
                <button
                  type="button"
                  onClick={handleApplyLink}
                  className="px-2.5 py-1.5 rounded-md bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-xs font-medium transition-colors cursor-pointer"
                >
                  OK
                </button>
              </div>
              {isLinkActive && (
                <div className="flex items-center justify-between pt-1.5 border-t border-[var(--app-divider)] text-[11px]">
                  {(() => {
                    const safeLinkHref = toSafeExternalUrl(editor.getAttributes('link')?.href, { allowMailto: true })
                    if (!safeLinkHref) {
                      return <span className="text-[var(--app-text-muted)] truncate max-w-[155px]">Enlace no válido</span>
                    }
                    const linkBrand = detectLinkBrand(safeLinkHref)
                    return (
                      <a
                        href={safeLinkHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1.5 text-[var(--app-accent)] hover:underline truncate max-w-[165px]"
                      >
                        {linkBrand ? (
                          <LinkBrandLogo brand={linkBrand.id} size={14} />
                        ) : (
                          <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                        )}
                        <span className="truncate">
                          {linkBrand
                            ? linkBrand.id === 'email'
                              ? 'Enviar correo'
                              : `Abrir en ${linkBrand.name}`
                            : 'Abrir enlace'}
                        </span>
                      </a>
                    )
                  })()}
                  <button
                    type="button"
                    onClick={() => {
                      editor.chain().focus().extendMarkRange('link').unsetLink().run()
                      closeSubMenu()
                    }}
                    className="flex items-center gap-1 text-rose-500 dark:text-rose-400 hover:underline cursor-pointer"
                  >
                    <Unlink className="w-3 h-3" aria-hidden="true" />
                    <span>Quitar</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* MORE ACTIONS POPOVER */}
          {openSubMenu === 'more' && (
            <div className="p-1.5 w-[204px] space-y-0.5 text-xs">
              <div className="grid grid-cols-2 gap-1 pb-1.5 mb-1 border-b border-[var(--app-divider)]">
                <button
                  type="button"
                  aria-pressed={editor.isActive('superscript')}
                  onClick={() => {
                    ;(editor.chain().focus() as any).toggleMark('superscript').run()
                    closeSubMenu()
                  }}
                  className={`sn-sel-menu-item py-1.5 px-2 rounded-md flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    editor.isActive('superscript') ? 'sn-sel-menu-item-active' : ''
                  }`}
                >
                  <Superscript className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="text-[11px]">Sup</span>
                </button>
                <button
                  type="button"
                  aria-pressed={editor.isActive('subscript')}
                  onClick={() => {
                    ;(editor.chain().focus() as any).toggleMark('subscript').run()
                    closeSubMenu()
                  }}
                  className={`sn-sel-menu-item py-1.5 px-2 rounded-md flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    editor.isActive('subscript') ? 'sn-sel-menu-item-active' : ''
                  }`}
                >
                  <Subscript className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="text-[11px]">Sub</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => transformSelectedCase('upper')}
                className="sn-sel-menu-item w-full px-2 py-1.5 rounded-md flex items-center gap-2 transition-colors cursor-pointer"
              >
                <CaseUpper className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
                <span>MAYÚSCULAS</span>
              </button>
              <button
                type="button"
                onClick={() => transformSelectedCase('lower')}
                className="sn-sel-menu-item w-full px-2 py-1.5 rounded-md flex items-center gap-2 transition-colors cursor-pointer"
              >
                <CaseLower className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
                <span>minúsculas</span>
              </button>
              <button
                type="button"
                onClick={() => transformSelectedCase('title')}
                className="sn-sel-menu-item w-full px-2 py-1.5 rounded-md flex items-center gap-2 transition-colors cursor-pointer"
              >
                <CaseSensitive className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
                <span>Capitalizar Palabras</span>
              </button>

              <div className="my-1 border-t border-[var(--app-divider)]" />

              <button
                type="button"
                onClick={handleCopySelection}
                className="sn-sel-menu-item w-full px-2 py-1.5 rounded-md flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
                <span>Copiar selección</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  closeSubMenu()
                  onOpenEmojiPicker()
                }}
                className="sn-sel-menu-item w-full px-2 py-1.5 rounded-md flex items-center gap-2 transition-colors cursor-pointer"
              >
                <AppleEmoji emoji="✨" size={14} />
                <span>Insertar Emoji</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  editor.chain().focus().unsetAllMarks().clearNodes().run()
                  closeSubMenu()
                  toast.success('Formato limpiado')
                  setStatusMessage('Formato limpiado')
                }}
                className="w-full px-2 py-1.5 rounded-md flex items-center gap-2 text-rose-500 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
              >
                <RemoveFormatting className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Limpiar formato</span>
              </button>
            </div>
          )}
        </div>
      )}
    </>,
    document.body
  )
}
