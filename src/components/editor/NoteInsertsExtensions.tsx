import React, { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Node, mergeAttributes } from '@tiptap/core'
import {
  ReactNodeViewRenderer,
  NodeViewWrapper,
  NodeViewContent,
  type NodeViewProps
} from '@tiptap/react'
import {
  Coffee,
  Lightbulb,
  Info,
  CheckCircle,
  Warning,
  Sparkle,
  PushPin,
  MusicNote,
  BookmarkSimple,
  Flame,
  Heart,
  Star,
  Tag,
  User,
  LinkSimple,
  Trash,
  TextT,
  Circle,
  Square,
  Diamond,
  Palette,
  ArrowSquareOut
} from '@phosphor-icons/react'
import { toSafeExternalUrl } from '../../lib/securityUtils'

// ============================================================================
// Shared Tactile Color Palette (aligned with DESIGN.md light & dark tokens)
// ============================================================================
export type InsertColorId =
  | 'neutral'
  | 'peach'
  | 'amber'
  | 'mint'
  | 'sky'
  | 'lavender'
  | 'rose'

export interface InsertColorOption {
  id: InsertColorId
  label: string
  swatch: string
}

export const INSERT_COLORS: InsertColorOption[] = [
  { id: 'neutral', label: 'Grafito', swatch: '#9ca3af' },
  { id: 'peach', label: 'Durazno', swatch: '#d97757' },
  { id: 'amber', label: 'Ámbar', swatch: '#d97706' },
  { id: 'mint', label: 'Menta', swatch: '#10b981' },
  { id: 'sky', label: 'Cielo', swatch: '#0ea5e9' },
  { id: 'lavender', label: 'Lavanda', swatch: '#8b5cf6' },
  { id: 'rose', label: 'Rosa', swatch: '#ec4899' }
]

export type InsertIconId =
  | 'coffee'
  | 'lightbulb'
  | 'info'
  | 'check'
  | 'warning'
  | 'sparkle'
  | 'pin'
  | 'music'
  | 'bookmark'
  | 'flame'
  | 'heart'
  | 'star'
  | 'tag'
  | 'user'
  | 'dot'
  | 'square'
  | 'diamond'
  | 'none'

export type ChipShapeId = 'rounded' | 'pill' | 'soft'
export type CalloutStyleId = 'soft' | 'outlined' | 'accent'

interface IconOption {
  id: InsertIconId
  label: string
}

export const CALLOUT_ICONS: IconOption[] = [
  { id: 'coffee', label: 'Café' },
  { id: 'lightbulb', label: 'Idea' },
  { id: 'info', label: 'Nota' },
  { id: 'check', label: 'Éxito' },
  { id: 'warning', label: 'Alerta' },
  { id: 'sparkle', label: 'Destacado' },
  { id: 'pin', label: 'Fijado' },
  { id: 'music', label: 'Música' },
  { id: 'bookmark', label: 'Referencia' },
  { id: 'flame', label: 'Prioridad' },
  { id: 'heart', label: 'Favorito' },
  { id: 'star', label: 'Clave' }
]

export const CHIP_ICONS: IconOption[] = [
  { id: 'dot', label: 'Punto' },
  { id: 'square', label: 'Cuadro' },
  { id: 'diamond', label: 'Rombo' },
  { id: 'tag', label: 'Etiqueta' },
  { id: 'user', label: 'Persona' },
  { id: 'music', label: 'Música' },
  { id: 'coffee', label: 'Café' },
  { id: 'sparkle', label: 'Destacado' },
  { id: 'pin', label: 'Pin' },
  { id: 'bookmark', label: 'Marca' },
  { id: 'star', label: 'Estrella' },
  { id: 'heart', label: 'Corazón' },
  { id: 'flame', label: 'Fuego' },
  { id: 'lightbulb', label: 'Idea' },
  { id: 'check', label: 'Listo' },
  { id: 'none', label: 'Sin ícono' }
]

export function renderInsertIcon(iconId: string, size = 14): React.ReactNode {
  switch (iconId) {
    case 'coffee':
      return <Coffee size={size} weight="regular" />
    case 'lightbulb':
      return <Lightbulb size={size} weight="regular" />
    case 'info':
      return <Info size={size} weight="regular" />
    case 'check':
      return <CheckCircle size={size} weight="regular" />
    case 'warning':
      return <Warning size={size} weight="regular" />
    case 'sparkle':
      return <Sparkle size={size} weight="regular" />
    case 'pin':
      return <PushPin size={size} weight="regular" />
    case 'music':
      return <MusicNote size={size} weight="regular" />
    case 'bookmark':
      return <BookmarkSimple size={size} weight="regular" />
    case 'flame':
      return <Flame size={size} weight="regular" />
    case 'heart':
      return <Heart size={size} weight="regular" />
    case 'star':
      return <Star size={size} weight="regular" />
    case 'tag':
      return <Tag size={size} weight="regular" />
    case 'user':
      return <User size={size} weight="regular" />
    case 'dot':
      return <Circle size={Math.max(8, size - 4)} weight="fill" />
    case 'square':
      return <Square size={Math.max(9, size - 3)} weight="fill" />
    case 'diamond':
      return <Diamond size={Math.max(9, size - 3)} weight="fill" />
    case 'none':
      return null
    default:
      return <Sparkle size={size} weight="regular" />
  }
}

// ============================================================================
// Helper: Popover positioning clamped to viewport
// ============================================================================
function computePopoverCoords(anchorEl: HTMLElement, width: number, estimatedHeight = 260) {
  const rect = anchorEl.getBoundingClientRect()
  const margin = 10
  let left = rect.left
  if (left + width > window.innerWidth - margin) {
    left = window.innerWidth - width - margin
  }
  if (left < margin) left = margin

  const spaceBelow = window.innerHeight - rect.bottom
  const top =
    spaceBelow >= estimatedHeight + margin
      ? rect.bottom + 6
      : Math.max(margin, rect.top - estimatedHeight - 6)

  return { left, top }
}

// ============================================================================
// 1. InlineChip: Tactile inline pill/badge with color, shape, icon & optional link
// ============================================================================
const InlineChipView: React.FC<NodeViewProps> = ({
  node,
  selected,
  editor,
  updateAttributes,
  deleteNode,
  getPos
}) => {
  const label = String(node.attrs.label || 'Etiqueta')
  const color = (node.attrs.color as InsertColorId) || 'peach'
  const shape = (node.attrs.shape as ChipShapeId) || 'rounded'
  const icon = (node.attrs.icon as InsertIconId) || 'square'
  const href = String(node.attrs.href || '')
  const isEditable = editor.isEditable

  const [popoverOpen, setPopoverOpen] = useState(false)
  const [popoverPos, setPopoverPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 })
  const [draftLabel, setDraftLabel] = useState(label)
  const [draftHref, setDraftHref] = useState(href)

  const chipRef = useRef<HTMLSpanElement | null>(null)
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    setDraftLabel(label)
    setDraftHref(href)
  }, [label, href])

  useEffect(() => {
    if (!popoverOpen) return
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as globalThis.Node | null
      if (!target) return
      if (popoverRef.current?.contains(target) || chipRef.current?.contains(target)) return
      setPopoverOpen(false)
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopoverOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey)
    }
  }, [popoverOpen])

  useEffect(() => {
    if (popoverOpen) {
      requestAnimationFrame(() => {
        inputRef.current?.focus()
        inputRef.current?.select()
      })
    }
  }, [popoverOpen])

  const openEditorPopover = () => {
    if (!chipRef.current) return
    setPopoverPos(computePopoverCoords(chipRef.current, 272, 290))
    setPopoverOpen(true)
  }

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()

    // In read-only mode or Ctrl/Cmd+Click, open external link if present
    const safeUrl = toSafeExternalUrl(href, { defaultHttps: true })
    if ((!isEditable || e.metaKey || e.ctrlKey) && safeUrl) {
      window.open(safeUrl, '_blank', 'noopener,noreferrer')
      return
    }

    if (!isEditable) return
    if (popoverOpen) {
      setPopoverOpen(false)
    } else {
      openEditorPopover()
    }
  }

  const handleSaveText = () => {
    const nextLabel = draftLabel.trim() || 'Etiqueta'
    const nextHref = draftHref.trim()
    updateAttributes({ label: nextLabel, href: nextHref })
  }

  const handleUnwrapToText = () => {
    const pos = typeof getPos === 'function' ? getPos() : null
    setPopoverOpen(false)
    if (typeof pos === 'number') {
      editor
        .chain()
        .focus()
        .deleteRange({ from: pos, to: pos + node.nodeSize })
        .insertContentAt(pos, label)
        .run()
    } else {
      deleteNode()
    }
  }

  const iconEl = renderInsertIcon(icon, 12)
  const hasSwatchBox = icon === 'square' || icon === 'dot' || icon === 'diamond'

  return (
    <NodeViewWrapper
      as="span"
      className="inline-flex align-baseline mx-[2px] not-prose"
      data-type="inline-chip"
      contentEditable={false}
    >
      <span
        ref={chipRef}
        role="button"
        tabIndex={0}
        onClick={handleClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            handleClick(e as unknown as React.MouseEvent)
          }
        }}
        data-chip-color={color}
        data-chip-shape={shape}
        title={
          href
            ? `${label} · ${href}${isEditable ? ' (Ctrl+Clic para abrir)' : ''}`
            : isEditable
            ? 'Clic para personalizar cápsula'
            : label
        }
        className={`sn-inline-chip sn-chip-${color} sn-chip-shape-${shape} ${
          selected ? 'sn-chip-selected' : ''
        }`}
      >
        {icon !== 'none' && (
          <span
            className={`sn-inline-chip-icon ${hasSwatchBox ? 'sn-inline-chip-swatch' : ''}`}
            aria-hidden="true"
          >
            {iconEl}
          </span>
        )}
        <span className="sn-inline-chip-label">{label}</span>
        {href && (
          <ArrowSquareOut
            size={10}
            weight="bold"
            className="opacity-65 shrink-0 ml-0.5"
            aria-hidden="true"
          />
        )}
      </span>

      {popoverOpen &&
        isEditable &&
        createPortal(
          <div
            ref={popoverRef}
            onMouseDown={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              left: `${popoverPos.left}px`,
              top: `${popoverPos.top}px`
            }}
            className="z-[110] w-[272px] rounded-xl bg-[var(--app-bg-overlay)] border border-[var(--app-border-strong)] p-3 text-[var(--app-text-primary)] select-none"
          >
            <div className="space-y-2.5">
              {/* Label input */}
              <div>
                <label className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] mb-1">
                  Texto
                </label>
                <input
                  ref={inputRef}
                  type="text"
                  value={draftLabel}
                  onChange={(e) => {
                    setDraftLabel(e.target.value)
                    updateAttributes({ label: e.target.value || 'Etiqueta' })
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      handleSaveText()
                      setPopoverOpen(false)
                    }
                  }}
                  placeholder="Nombre o referencia..."
                  className="w-full px-2.5 py-1.5 rounded-md text-xs bg-[var(--app-bg-secondary)] border border-[var(--app-border-strong)] text-[var(--app-text-primary)] focus:outline-none focus:border-[var(--app-accent)]"
                />
              </div>

              {/* Color swatches */}
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] mb-1.5">
                  Color
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {INSERT_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => updateAttributes({ color: c.id })}
                      title={c.label}
                      aria-label={`Color ${c.label}`}
                      className={`w-6 h-6 rounded-md flex items-center justify-center transition cursor-pointer ${
                        color === c.id
                          ? 'ring-2 ring-[var(--app-accent)] ring-offset-1 ring-offset-[var(--app-bg-overlay)] scale-105'
                          : 'hover:scale-105 opacity-85 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c.swatch }}
                    />
                  ))}
                </div>
              </div>

              {/* Shape selector */}
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] mb-1.5">
                  Forma
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'rounded', label: 'Tarjeta' },
                      { id: 'pill', label: 'Cápsula' },
                      { id: 'soft', label: 'Sutil' }
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateAttributes({ shape: opt.id })}
                      className={`px-2 py-1 rounded-md text-[11px] font-medium border transition cursor-pointer ${
                        shape === opt.id
                          ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)] border-[var(--app-accent)]/40'
                          : 'bg-[var(--app-bg-secondary)] text-[var(--app-text-secondary)] border-[var(--app-border)] hover:bg-[var(--app-hover)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Icon / geometric mark selector */}
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] mb-1.5">
                  Ícono o forma
                </div>
                <div className="grid grid-cols-8 gap-1">
                  {CHIP_ICONS.map((ic) => (
                    <button
                      key={ic.id}
                      type="button"
                      onClick={() => updateAttributes({ icon: ic.id })}
                      title={ic.label}
                      aria-label={ic.label}
                      className={`h-7 rounded-md flex items-center justify-center transition cursor-pointer ${
                        icon === ic.id
                          ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)] ring-1 ring-[var(--app-accent)]/40'
                          : 'text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text-primary)]'
                      }`}
                    >
                      {ic.id === 'none' ? (
                        <span className="text-[10px] font-mono opacity-60">∅</span>
                      ) : (
                        renderInsertIcon(ic.id, 13)
                      )}
                    </button>
                  ))}
                </div>
              </div>

              {/* Optional URL */}
              <div>
                <label className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] mb-1">
                  <LinkSimple size={11} />
                  <span>Enlace opcional</span>
                </label>
                <input
                  type="url"
                  value={draftHref}
                  onChange={(e) => {
                    setDraftHref(e.target.value)
                    updateAttributes({ href: e.target.value.trim() })
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      handleSaveText()
                      setPopoverOpen(false)
                    }
                  }}
                  placeholder="https://..."
                  className="w-full px-2.5 py-1.5 rounded-md text-xs bg-[var(--app-bg-secondary)] border border-[var(--app-border-strong)] text-[var(--app-text-primary)] focus:outline-none focus:border-[var(--app-accent)]"
                />
              </div>

              {/* Footer actions */}
              <div className="flex items-center justify-between pt-1.5 border-t border-[var(--app-border)]">
                <button
                  type="button"
                  onClick={handleUnwrapToText}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text-primary)] transition cursor-pointer"
                  title="Convertir de nuevo a texto plano"
                >
                  <TextT size={12} />
                  <span>Texto plano</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPopoverOpen(false)
                    deleteNode()
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                  title="Eliminar cápsula"
                >
                  <Trash size={12} />
                  <span>Quitar</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </NodeViewWrapper>
  )
}

export const InlineChip = Node.create({
  name: 'inlineChip',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addAttributes() {
    return {
      label: {
        default: 'Etiqueta',
        parseHTML: (el) => el.getAttribute('data-label') || el.textContent?.trim() || 'Etiqueta',
        renderHTML: (attrs) => ({ 'data-label': String(attrs.label || 'Etiqueta') })
      },
      color: {
        default: 'peach',
        parseHTML: (el) => el.getAttribute('data-color') || 'peach',
        renderHTML: (attrs) => ({ 'data-color': String(attrs.color || 'peach') })
      },
      shape: {
        default: 'rounded',
        parseHTML: (el) => el.getAttribute('data-shape') || 'rounded',
        renderHTML: (attrs) => ({ 'data-shape': String(attrs.shape || 'rounded') })
      },
      icon: {
        default: 'square',
        parseHTML: (el) => el.getAttribute('data-icon') || 'square',
        renderHTML: (attrs) => ({ 'data-icon': String(attrs.icon || 'square') })
      },
      href: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-href') || '',
        renderHTML: (attrs) => (attrs.href ? { 'data-href': String(attrs.href) } : {})
      }
    }
  },

  parseHTML() {
    return [{ tag: 'span[data-type="inline-chip"]' }]
  },

  renderHTML({ HTMLAttributes, node }) {
    const color = String(node.attrs.color || 'peach')
    const shape = String(node.attrs.shape || 'rounded')
    const label = String(node.attrs.label || 'Etiqueta')
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        'data-type': 'inline-chip',
        class: `sn-inline-chip sn-chip-${color} sn-chip-shape-${shape}`
      }),
      label
    ]
  },

  addNodeView() {
    return ReactNodeViewRenderer(InlineChipView)
  }
})

// ============================================================================
// 2. CalloutBlock: Calm minimal tinted block with editable rich content,
//    selectable Phosphor icon, tactile color, and style variant
// ============================================================================
const CalloutBlockView: React.FC<NodeViewProps> = ({
  node,
  selected,
  editor,
  updateAttributes,
  deleteNode
}) => {
  const color = (node.attrs.color as InsertColorId) || 'neutral'
  const icon = (node.attrs.icon as InsertIconId) || 'coffee'
  const variant = (node.attrs.variant as CalloutStyleId) || 'soft'
  const isEditable = editor.isEditable

  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerPos, setPickerPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 })
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const pickerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!pickerOpen) return
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as globalThis.Node | null
      if (!target) return
      if (pickerRef.current?.contains(target) || triggerRef.current?.contains(target)) return
      setPickerOpen(false)
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPickerOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey)
    }
  }, [pickerOpen])

  const togglePicker = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (!isEditable) return
    if (pickerOpen) {
      setPickerOpen(false)
      return
    }
    if (triggerRef.current) {
      setPickerPos(computePopoverCoords(triggerRef.current, 264, 240))
    }
    setPickerOpen(true)
  }

  return (
    <NodeViewWrapper
      as="div"
      data-type="callout-block"
      data-callout-color={color}
      data-callout-variant={variant}
      className={`sn-callout sn-callout-${color} sn-callout-variant-${variant} group relative my-3 ${
        selected ? 'sn-callout-selected' : ''
      }`}
    >
      <div className="sn-callout-inner">
        <button
          ref={triggerRef}
          type="button"
          contentEditable={false}
          onClick={togglePicker}
          disabled={!isEditable}
          aria-label="Cambiar ícono y color del bloque destacado"
          title={isEditable ? 'Cambiar ícono, color o estilo' : undefined}
          className={`sn-callout-icon-btn ${isEditable ? 'cursor-pointer' : 'cursor-default'}`}
        >
          {renderInsertIcon(icon, 17)}
        </button>

        <div className="sn-callout-body">
          <NodeViewContent className="sn-callout-content" />
        </div>
      </div>

      {/* Discreet hover controls */}
      {isEditable && (
        <div
          contentEditable={false}
          className="absolute top-2 right-2 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity"
        >
          <button
            type="button"
            onClick={togglePicker}
            aria-label="Personalizar color y forma del bloque"
            title="Color y estilo"
            className="p-1 rounded-md text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
          >
            <Palette size={13} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              deleteNode()
            }}
            aria-label="Eliminar bloque destacado"
            title="Eliminar bloque"
            className="p-1 rounded-md text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
          >
            <Trash size={13} />
          </button>
        </div>
      )}

      {pickerOpen &&
        isEditable &&
        createPortal(
          <div
            ref={pickerRef}
            onMouseDown={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              left: `${pickerPos.left}px`,
              top: `${pickerPos.top}px`
            }}
            className="z-[110] w-[264px] rounded-xl bg-[var(--app-bg-overlay)] border border-[var(--app-border-strong)] p-3 text-[var(--app-text-primary)] select-none"
          >
            <div className="space-y-2.5">
              {/* Color */}
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] mb-1.5">
                  Color del bloque
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {INSERT_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => updateAttributes({ color: c.id })}
                      title={c.label}
                      aria-label={`Color ${c.label}`}
                      className={`w-6 h-6 rounded-md transition cursor-pointer ${
                        color === c.id
                          ? 'ring-2 ring-[var(--app-accent)] ring-offset-1 ring-offset-[var(--app-bg-overlay)] scale-105'
                          : 'hover:scale-105 opacity-85 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c.swatch }}
                    />
                  ))}
                </div>
              </div>

              {/* Variant / shape */}
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] mb-1.5">
                  Estilo
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'soft', label: 'Suave' },
                      { id: 'outlined', label: 'Borde' },
                      { id: 'accent', label: 'Barra' }
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateAttributes({ variant: opt.id })}
                      className={`px-2 py-1 rounded-md text-[11px] font-medium border transition cursor-pointer ${
                        variant === opt.id
                          ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)] border-[var(--app-accent)]/40'
                          : 'bg-[var(--app-bg-secondary)] text-[var(--app-text-secondary)] border-[var(--app-border)] hover:bg-[var(--app-hover)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Icon */}
              <div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)] mb-1.5">
                  Ícono
                </div>
                <div className="grid grid-cols-6 gap-1">
                  {CALLOUT_ICONS.map((ic) => (
                    <button
                      key={ic.id}
                      type="button"
                      onClick={() => updateAttributes({ icon: ic.id })}
                      title={ic.label}
                      aria-label={ic.label}
                      className={`h-7 rounded-md flex items-center justify-center transition cursor-pointer ${
                        icon === ic.id
                          ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)] ring-1 ring-[var(--app-accent)]/40'
                          : 'text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text-primary)]'
                      }`}
                    >
                      {renderInsertIcon(ic.id, 15)}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </NodeViewWrapper>
  )
}

export const CalloutBlock = Node.create({
  name: 'calloutBlock',
  group: 'block',
  content: 'block+',
  defining: true,
  draggable: true,

  addAttributes() {
    return {
      color: {
        default: 'neutral',
        parseHTML: (el) => {
          const attr = el.getAttribute('data-color')
          if (attr) return attr
          if (el.classList.contains('callout-idea')) return 'amber'
          if (el.classList.contains('callout-info')) return 'sky'
          if (el.classList.contains('callout-warning')) return 'rose'
          if (el.classList.contains('callout-success')) return 'mint'
          return 'neutral'
        },
        renderHTML: (attrs) => ({ 'data-color': String(attrs.color || 'neutral') })
      },
      icon: {
        default: 'coffee',
        parseHTML: (el) => {
          const attr = el.getAttribute('data-icon')
          if (attr) return attr
          if (el.classList.contains('callout-idea')) return 'lightbulb'
          if (el.classList.contains('callout-info')) return 'info'
          if (el.classList.contains('callout-warning')) return 'warning'
          if (el.classList.contains('callout-success')) return 'check'
          return 'coffee'
        },
        renderHTML: (attrs) => ({ 'data-icon': String(attrs.icon || 'coffee') })
      },
      variant: {
        default: 'soft',
        parseHTML: (el) => el.getAttribute('data-variant') || 'soft',
        renderHTML: (attrs) => ({ 'data-variant': String(attrs.variant || 'soft') })
      }
    }
  },

  parseHTML() {
    return [
      { tag: 'div[data-type="callout-block"]' },
      { tag: 'div.callout' }
    ]
  },

  renderHTML({ HTMLAttributes, node }) {
    const color = String(node.attrs.color || 'neutral')
    const variant = String(node.attrs.variant || 'soft')
    return [
      'div',
      mergeAttributes(HTMLAttributes, {
        'data-type': 'callout-block',
        class: `sn-callout sn-callout-${color} sn-callout-variant-${variant}`
      }),
      0
    ]
  },

  addKeyboardShortcuts() {
    return {
      // Pressing Backspace at the very start of an empty callout lifts it cleanly back to a paragraph
      Backspace: ({ editor }) => {
        const { selection } = editor.state
        const { $from, empty } = selection
        if (!empty || $from.parentOffset !== 0) return false
        for (let depth = $from.depth; depth > 0; depth--) {
          if ($from.node(depth).type.name === this.name) {
            const node = $from.node(depth)
            if (node.textContent.trim().length === 0) {
              return editor.commands.lift(this.name)
            }
            break
          }
        }
        return false
      }
    }
  },

  addNodeView() {
    return ReactNodeViewRenderer(CalloutBlockView)
  }
})
