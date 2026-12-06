import React, { useEffect, useRef, useState } from 'react'
import type { Editor } from '@tiptap/react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CaretDown,
  Check,
  ColumnsPlusLeft,
  ColumnsPlusRight,
  Copy,
  Eraser,
  Function as FunctionIcon,
  GitMerge,
  GridFour,
  PaintBucket,
  Plus,
  Rows,
  RowsPlusBottom,
  RowsPlusTop,
  Sigma,
  SortAscending,
  SortDescending,
  SplitHorizontal,
  Table as TableIcon,
  TextAlignCenter,
  TextAlignLeft,
  TextAlignRight,
  Trash,
  WarningCircle,
  X,
  Columns
} from '@phosphor-icons/react'
import {
  FORMULA_CATALOG,
  formatCalculatedValue,
  type CellFormat
} from '../../lib/tableFormulaEngine'
import {
  CELL_BG_OPTIONS,
  addAutoTotalRow,
  applyCellFormulaOrValue,
  applyColumnBg,
  applyRowBg,
  clearSelectedCellsContent,
  deleteTableColumns,
  deleteTableRows,
  duplicateTableRow,
  focusTableCell,
  getActiveTableSnapshot,
  insertQuickFormula,
  moveTableColumn,
  moveTableRow,
  selectWholeTable,
  sortTableByColumn,
  toggleTableCoords,
  updateActiveCellAttrs,
  type ActiveTableSnapshot,
  type CellAlignKey,
  type CellBgKey
} from './SpreadsheetTableExtensions'
import { TableSpreadsheetOverlay } from './TableSpreadsheetOverlay'
import { toast } from '../../lib/toast'

interface TableSpreadsheetToolbarProps {
  editor: Editor
}

type OpenMenuKey = null | 'row' | 'col' | 'calc' | 'format' | 'fx' | 'bg' | 'errors'

const FORMAT_OPTIONS: Array<{ key: CellFormat; label: string; short: string; title: string }> = [
  { key: 'auto', label: 'Automático', short: 'Auto', title: 'Formato automático' },
  { key: 'number', label: 'Número (1.000)', short: '1.000', title: 'Formato numérico' },
  { key: 'currency', label: 'Moneda ($)', short: '$', title: 'Formato moneda' },
  { key: 'percent', label: 'Porcentaje (%)', short: '%', title: 'Formato porcentaje' }
]

export const TableSpreadsheetToolbar: React.FC<TableSpreadsheetToolbarProps> = ({ editor }) => {
  const [snapshot, setSnapshot] = useState<ActiveTableSnapshot | null>(() =>
    getActiveTableSnapshot(editor)
  )
  const [formulaDraft, setFormulaDraft] = useState('')
  const [isEditingFormula, setIsEditingFormula] = useState(false)
  const [isFormulaBarOpen, setIsFormulaBarOpen] = useState(false)
  const [openMenu, setOpenMenu] = useState<OpenMenuKey>(null)
  const [colorScope, setColorScope] = useState<'selection' | 'row' | 'col'>('selection')
  const [confirmDeleteTable, setConfirmDeleteTable] = useState(false)
  const formulaInputRef = useRef<HTMLInputElement>(null)
  const toolbarRef = useRef<HTMLDivElement>(null)

  // Keep snapshot in sync with TipTap selection & doc transactions
  useEffect(() => {
    const sync = () => {
      const next = getActiveTableSnapshot(editor)
      setSnapshot(next)
      if (next && document.activeElement !== formulaInputRef.current) {
        setFormulaDraft(next.activeFormula ?? next.activeText)
        setIsEditingFormula(false)
      }
      if (!next) {
        setConfirmDeleteTable(false)
        setOpenMenu(null)
        setIsFormulaBarOpen(false)
      }
    }

    sync()
    editor.on('selectionUpdate', sync)
    editor.on('transaction', sync)
    return () => {
      editor.off('selectionUpdate', sync)
      editor.off('transaction', sync)
    }
  }, [editor])

  // Close popovers & delete confirmation on outside click
  useEffect(() => {
    if (!openMenu && !confirmDeleteTable) return
    const onPointerDown = (e: PointerEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenMenu(null)
        setConfirmDeleteTable(false)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [openMenu, confirmDeleteTable])

  if (!snapshot) return null

  const keepSelection = (e: React.MouseEvent) => e.preventDefault()

  const commitFormulaDraft = () => {
    applyCellFormulaOrValue(editor, formulaDraft)
    setIsEditingFormula(false)
    editor.commands.focus()
  }

  const cancelFormulaDraft = () => {
    setFormulaDraft(snapshot.activeFormula ?? snapshot.activeText)
    setIsEditingFormula(false)
    editor.commands.focus()
  }

  const handleInsertCatalogFn = (syntax: string) => {
    const nextDraft = `=${syntax}`
    setFormulaDraft(nextDraft)
    setIsFormulaBarOpen(true)
    setIsEditingFormula(true)
    setOpenMenu(null)
    requestAnimationFrame(() => {
      const input = formulaInputRef.current
      if (input) {
        input.focus()
        const openIdx = nextDraft.indexOf('(')
        const closeIdx = nextDraft.lastIndexOf(')')
        if (openIdx !== -1 && closeIdx > openIdx) {
          input.setSelectionRange(openIdx + 1, closeIdx)
        }
      }
    })
  }

  const handleQuickFormula = (fn: 'SUM' | 'AVERAGE' | 'PRODUCT' | 'MIN' | 'MAX') => {
    const inserted = insertQuickFormula(editor, fn)
    setOpenMenu(null)
    if (inserted) {
      toast.success(`Fórmula insertada: ${inserted}`)
    }
  }

  const handleAddTotalRow = () => {
    setOpenMenu(null)
    if (addAutoTotalRow(editor)) {
      toast.success('Fila Total añadida con sumas automáticas')
    }
  }

  const handleSort = (dir: 'asc' | 'desc') => {
    setOpenMenu(null)
    if (sortTableByColumn(editor, dir)) {
      toast.success(dir === 'asc' ? 'Columna ordenada A → Z' : 'Columna ordenada Z → A')
    }
  }

  const selectedRowCount = snapshot.selectedRowEnd - snapshot.selectedRowStart + 1
  const selectedColCount = snapshot.selectedColEnd - snapshot.selectedColStart + 1
  const canMerge = editor.can().mergeCells()
  const canSplit = editor.can().splitCell()

  const stats = snapshot.selectionStats
  const statsFormat: CellFormat = stats?.isPercent
    ? 'percent'
    : stats?.currencySymbol
      ? 'currency'
      : 'number'

  const showFormulaDrawer =
    isFormulaBarOpen || Boolean(snapshot.activeFormula) || Boolean(snapshot.activeError)

  const activeFormatOpt =
    FORMAT_OPTIONS.find((f) => f.key === snapshot.activeFormat) ?? FORMAT_OPTIONS[0]

  const dividerCls = 'w-px h-4 bg-[var(--app-divider)] mx-0.5 shrink-0'
  const iconBtnCls =
    'inline-flex items-center justify-center w-7 h-7 rounded-lg transition-colors cursor-pointer select-none hover:bg-[var(--app-hover)] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] active:scale-[0.96] disabled:opacity-30 disabled:pointer-events-none'
  const pillBtnCls =
    'inline-flex items-center gap-1 px-2 h-7 rounded-lg text-[11px] font-medium transition-colors cursor-pointer select-none hover:bg-[var(--app-hover)] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] active:scale-[0.98]'
  const menuItemCls =
    'w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition-colors cursor-pointer disabled:opacity-35 disabled:pointer-events-none text-left'
  const dangerMenuItemCls =
    'w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer text-left'
  const popoverUpCls =
    'absolute bottom-full mb-2 rounded-xl bg-[var(--app-bg-overlay)]/98 backdrop-blur-xl border border-[var(--app-border-strong)] shadow-[0_14px_38px_-10px_rgba(0,0,0,0.5)] p-1.5 z-50 animate-in fade-in slide-in-from-bottom-1 duration-100'

  return (
    <>
      <div className="pointer-events-none sticky bottom-4 z-30 mt-auto w-full flex flex-col items-center gap-1.5 px-3 pb-1">
        <div
          ref={toolbarRef}
          className="pointer-events-auto flex flex-col items-center gap-1.5 max-w-full"
        >
          {/* Active Cell Calculation Error Banner (only when active cell has error) */}
          {snapshot.activeError && (
            <div className="flex items-center gap-2 px-3 py-1 rounded-xl bg-[var(--app-bg-overlay)]/95 backdrop-blur-xl border border-rose-500/35 shadow-lg text-[11px] max-w-[min(92vw,560px)]">
              <WarningCircle size={14} weight="fill" className="text-rose-500 shrink-0" />
              <span className="font-mono font-bold text-rose-500 shrink-0">
                {snapshot.activeError}
              </span>
              <span className="truncate text-[var(--app-text-primary)]">
                {snapshot.activeErrorMsg || 'Error al evaluar la fórmula'}
              </span>
            </div>
          )}

          {/* Multi-cell Selection Live Stats Pill */}
          {stats && (
            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--app-bg-overlay)]/95 backdrop-blur-xl border border-[var(--app-border-strong)] shadow-lg text-[11px] font-mono tabular-nums">
              <span className="text-[var(--app-accent)] font-semibold">
                {stats.cellCount} celdas
              </span>
              {stats.numericCount > 0 && (
                <>
                  <span className="text-[var(--app-border-strong)]">·</span>
                  <span className="text-[var(--app-text-secondary)]">
                    <span className="text-[var(--app-text-muted)] mr-1">Suma</span>
                    <strong className="text-[var(--app-text-primary)]">
                      {formatCalculatedValue(stats.sum, statsFormat, stats.currencySymbol)}
                    </strong>
                  </span>
                  <span className="text-[var(--app-border-strong)]">·</span>
                  <span className="text-[var(--app-text-secondary)]">
                    <span className="text-[var(--app-text-muted)] mr-1">Prom</span>
                    <strong className="text-[var(--app-text-primary)]">
                      {formatCalculatedValue(stats.avg, statsFormat, stats.currencySymbol)}
                    </strong>
                  </span>
                </>
              )}
            </div>
          )}

          {/* Collapsible Formula Drawer (opens on demand via fx or automatically on formula cells) */}
          {showFormulaDrawer && (
            <div className="w-[min(92vw,560px)] flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--app-bg-overlay)]/95 backdrop-blur-xl border border-[var(--app-border-strong)] shadow-[0_10px_30px_-8px_rgba(0,0,0,0.45)]">
              <div className="relative shrink-0">
                <button
                  type="button"
                  onMouseDown={keepSelection}
                  onClick={() => setOpenMenu((m) => (m === 'fx' ? null : 'fx'))}
                  className={`inline-flex items-center gap-1 px-1.5 h-6 rounded-md font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                    openMenu === 'fx'
                      ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                      : 'text-[var(--app-accent)] hover:bg-[var(--app-hover)]'
                  }`}
                  title="Catálogo de funciones (SUM, AVERAGE, PRODUCT, IF...)"
                  aria-label="Catálogo de funciones"
                >
                  <FunctionIcon size={13} weight="bold" />
                  <span>fx</span>
                </button>

                {openMenu === 'fx' && (
                  <div className={`${popoverUpCls} left-0 w-80 max-h-64 overflow-y-auto`}>
                    <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                      Funciones disponibles
                    </div>
                    {FORMULA_CATALOG.map((item) => (
                      <button
                        key={item.name}
                        type="button"
                        onClick={() => handleInsertCatalogFn(item.syntax)}
                        className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-[var(--app-hover)] transition-colors cursor-pointer flex flex-col gap-0.5"
                      >
                        <span className="font-mono text-[11px] font-semibold text-[var(--app-accent)]">
                          ={item.syntax}
                        </span>
                        <span className="text-[11px] text-[var(--app-text-secondary)] leading-tight">
                          {item.description}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <input
                ref={formulaInputRef}
                type="text"
                value={formulaDraft}
                onFocus={() => setIsEditingFormula(true)}
                onChange={(e) => {
                  setFormulaDraft(e.target.value)
                  setIsEditingFormula(true)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    commitFormulaDraft()
                  } else if (e.key === 'Escape') {
                    e.preventDefault()
                    cancelFormulaDraft()
                  }
                }}
                placeholder="Valor o fórmula (ej. =SUM(B2:B5), =B2*C2)"
                aria-label="Barra de fórmulas de la celda"
                className="flex-1 bg-transparent text-xs font-mono text-[var(--app-text-primary)] placeholder:text-[var(--app-text-muted)] focus:outline-none px-1 py-0.5 min-w-[120px]"
              />

              {isEditingFormula ? (
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onMouseDown={keepSelection}
                    onClick={commitFormulaDraft}
                    className="w-6 h-6 inline-flex items-center justify-center rounded-md bg-[var(--app-accent)] text-white hover:opacity-90 cursor-pointer"
                    title="Aplicar (Enter)"
                    aria-label="Aplicar fórmula"
                  >
                    <Check size={12} weight="bold" />
                  </button>
                  <button
                    type="button"
                    onMouseDown={keepSelection}
                    onClick={cancelFormulaDraft}
                    className="w-6 h-6 inline-flex items-center justify-center rounded-md hover:bg-[var(--app-hover)] text-[var(--app-text-secondary)] cursor-pointer"
                    title="Cancelar (Esc)"
                    aria-label="Cancelar edición de fórmula"
                  >
                    <X size={12} weight="bold" />
                  </button>
                </div>
              ) : (
                !snapshot.activeFormula &&
                !snapshot.activeError && (
                  <button
                    type="button"
                    onMouseDown={keepSelection}
                    onClick={() => setIsFormulaBarOpen(false)}
                    className="w-6 h-6 inline-flex items-center justify-center rounded-md hover:bg-[var(--app-hover)] text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] cursor-pointer shrink-0"
                    title="Ocultar barra de fórmulas"
                    aria-label="Ocultar barra de fórmulas"
                  >
                    <X size={12} />
                  </button>
                )
              )}
            </div>
          )}

          {/* MAIN FLOATING DOCK PILL */}
          <div className="inline-flex items-center gap-0.5 px-2 py-1.5 rounded-2xl bg-[var(--app-bg-overlay)]/92 backdrop-blur-xl border border-[var(--app-border-strong)] shadow-[0_14px_40px_-10px_rgba(0,0,0,0.5)] max-w-[96vw] flex-wrap sm:flex-nowrap justify-center">
            {/* Active Cell Reference Badge */}
            <button
              type="button"
              onMouseDown={keepSelection}
              onClick={() => selectWholeTable(editor)}
              className="px-2 h-7 rounded-lg bg-[var(--app-accent-soft)] font-mono text-[11px] font-semibold text-[var(--app-accent)] shrink-0 select-none hover:brightness-110 transition cursor-pointer"
              title={`Celda ${snapshot.selectionRangeRef} (Tabla ${snapshot.rowCount}×${snapshot.colCount}) — Clic para seleccionar toda la tabla`}
              aria-label={`Celda o rango activo ${snapshot.selectionRangeRef}`}
            >
              {snapshot.selectionRangeRef}
            </button>

            {/* Formula Bar Toggle (fx) */}
            <button
              type="button"
              onMouseDown={keepSelection}
              onClick={() => {
                setOpenMenu(null)
                setIsFormulaBarOpen((prev) => {
                  const next = !prev
                  if (next) {
                    requestAnimationFrame(() => formulaInputRef.current?.focus())
                  }
                  return next
                })
              }}
              className={`inline-flex items-center gap-0.5 px-2 h-7 rounded-lg font-mono text-[11px] font-semibold transition-colors cursor-pointer shrink-0 ${
                showFormulaDrawer
                  ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                  : 'text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text-primary)]'
              }`}
              title="Mostrar/ocultar barra de fórmulas (fx)"
              aria-label="Barra de fórmulas"
            >
              <FunctionIcon size={13} weight="bold" />
              <span>fx</span>
            </button>

            {/* Calculation Errors Audit Badge (when table has formula errors) */}
            {snapshot.errors.length > 0 && (
              <div className="relative shrink-0">
                <button
                  type="button"
                  onMouseDown={keepSelection}
                  onClick={() => setOpenMenu((m) => (m === 'errors' ? null : 'errors'))}
                  className="inline-flex items-center gap-1 px-2 h-7 rounded-lg text-[11px] font-semibold bg-rose-500/15 text-rose-500 hover:bg-rose-500/25 transition-colors cursor-pointer"
                  title="Ver errores de cálculo en esta tabla"
                  aria-label="Errores de cálculo en la tabla"
                >
                  <WarningCircle size={13} weight="fill" />
                  <span>{snapshot.errors.length}</span>
                </button>

                {openMenu === 'errors' && (
                  <div className={`${popoverUpCls} left-0 w-72 max-h-60 overflow-y-auto border-rose-500/30`}>
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-rose-500 flex items-center gap-1">
                      <WarningCircle size={12} weight="fill" />
                      <span>Errores de cálculo</span>
                    </div>
                    {snapshot.errors.map((err) => (
                      <button
                        key={`${err.row}:${err.col}`}
                        type="button"
                        onClick={() => {
                          focusTableCell(editor, err.row, err.col)
                          setOpenMenu(null)
                        }}
                        className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer flex flex-col gap-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-rose-500">
                            {err.ref} · {err.code}
                          </span>
                          <span className="font-mono text-[10px] text-[var(--app-text-muted)] truncate max-w-[120px]">
                            {err.formula}
                          </span>
                        </div>
                        <span className="text-[11px] text-[var(--app-text-secondary)] leading-tight">
                          {err.message}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className={dividerCls} />

            {/* Fila Popover */}
            <div className="relative">
              <button
                type="button"
                onMouseDown={keepSelection}
                onClick={() => setOpenMenu((m) => (m === 'row' ? null : 'row'))}
                className={`${pillBtnCls} ${openMenu === 'row' ? 'bg-[var(--app-hover)] text-[var(--app-text-primary)]' : ''}`}
                title="Opciones de fila"
                aria-label="Opciones de fila"
              >
                <Rows size={14} />
                <span>Fila</span>
                <CaretDown size={10} className="opacity-60" />
              </button>

              {openMenu === 'row' && (
                <div className={`${popoverUpCls} left-0 w-48`}>
                  <button
                    type="button"
                    onMouseDown={keepSelection}
                    onClick={() => {
                      editor.chain().focus().addRowBefore().run()
                      setOpenMenu(null)
                    }}
                    className={menuItemCls}
                  >
                    <RowsPlusTop size={14} className="text-[var(--app-text-muted)]" />
                    <span>Insertar arriba</span>
                  </button>
                  <button
                    type="button"
                    onMouseDown={keepSelection}
                    onClick={() => {
                      editor.chain().focus().addRowAfter().run()
                      setOpenMenu(null)
                    }}
                    className={menuItemCls}
                  >
                    <RowsPlusBottom size={14} className="text-[var(--app-text-muted)]" />
                    <span>Insertar abajo</span>
                  </button>
                  <div className="my-1 border-t border-[var(--app-divider)]" />
                  <button
                    type="button"
                    onMouseDown={keepSelection}
                    disabled={snapshot.activeRow === 0}
                    onClick={() => {
                      moveTableRow(editor, 'up')
                      setOpenMenu(null)
                    }}
                    className={menuItemCls}
                  >
                    <ArrowUp size={14} className="text-[var(--app-text-muted)]" />
                    <span>Mover arriba</span>
                  </button>
                  <button
                    type="button"
                    onMouseDown={keepSelection}
                    disabled={snapshot.activeRow >= snapshot.rowCount - 1}
                    onClick={() => {
                      moveTableRow(editor, 'down')
                      setOpenMenu(null)
                    }}
                    className={menuItemCls}
                  >
                    <ArrowDown size={14} className="text-[var(--app-text-muted)]" />
                    <span>Mover abajo</span>
                  </button>
                  <button
                    type="button"
                    onMouseDown={keepSelection}
                    onClick={() => {
                      duplicateTableRow(editor)
                      setOpenMenu(null)
                    }}
                    className={menuItemCls}
                  >
                    <Copy size={14} className="text-[var(--app-text-muted)]" />
                    <span>Duplicar fila</span>
                  </button>
                  <div className="my-1 border-t border-[var(--app-divider)]" />
                  <button
                    type="button"
                    onMouseDown={keepSelection}
                    onClick={() => {
                      deleteTableRows(editor)
                      setOpenMenu(null)
                    }}
                    className={dangerMenuItemCls}
                  >
                    <Trash size={14} />
                    <span>
                      {selectedRowCount > 1
                        ? `Eliminar ${selectedRowCount} filas`
                        : 'Eliminar fila'}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Columna Popover */}
            <div className="relative">
              <button
                type="button"
                onMouseDown={keepSelection}
                onClick={() => setOpenMenu((m) => (m === 'col' ? null : 'col'))}
                className={`${pillBtnCls} ${openMenu === 'col' ? 'bg-[var(--app-hover)] text-[var(--app-text-primary)]' : ''}`}
                title="Opciones de columna"
                aria-label="Opciones de columna"
              >
                <Columns size={14} />
                <span>Col</span>
                <CaretDown size={10} className="opacity-60" />
              </button>

              {openMenu === 'col' && (
                <div className={`${popoverUpCls} left-0 w-52`}>
                  <button
                    type="button"
                    onMouseDown={keepSelection}
                    onClick={() => {
                      editor.chain().focus().addColumnBefore().run()
                      setOpenMenu(null)
                    }}
                    className={menuItemCls}
                  >
                    <ColumnsPlusLeft size={14} className="text-[var(--app-text-muted)]" />
                    <span>Insertar a la izquierda</span>
                  </button>
                  <button
                    type="button"
                    onMouseDown={keepSelection}
                    onClick={() => {
                      editor.chain().focus().addColumnAfter().run()
                      setOpenMenu(null)
                    }}
                    className={menuItemCls}
                  >
                    <ColumnsPlusRight size={14} className="text-[var(--app-text-muted)]" />
                    <span>Insertar a la derecha</span>
                  </button>
                  <div className="my-1 border-t border-[var(--app-divider)]" />
                  <button
                    type="button"
                    onMouseDown={keepSelection}
                    disabled={snapshot.activeCol === 0}
                    onClick={() => {
                      moveTableColumn(editor, 'left')
                      setOpenMenu(null)
                    }}
                    className={menuItemCls}
                  >
                    <ArrowLeft size={14} className="text-[var(--app-text-muted)]" />
                    <span>Mover a la izquierda</span>
                  </button>
                  <button
                    type="button"
                    onMouseDown={keepSelection}
                    disabled={snapshot.activeCol >= snapshot.colCount - 1}
                    onClick={() => {
                      moveTableColumn(editor, 'right')
                      setOpenMenu(null)
                    }}
                    className={menuItemCls}
                  >
                    <ArrowRight size={14} className="text-[var(--app-text-muted)]" />
                    <span>Mover a la derecha</span>
                  </button>
                  <div className="my-1 border-t border-[var(--app-divider)]" />
                  <button
                    type="button"
                    onMouseDown={keepSelection}
                    onClick={() => handleSort('asc')}
                    className={menuItemCls}
                  >
                    <SortAscending size={14} className="text-[var(--app-text-muted)]" />
                    <span>Ordenar A → Z</span>
                  </button>
                  <button
                    type="button"
                    onMouseDown={keepSelection}
                    onClick={() => handleSort('desc')}
                    className={menuItemCls}
                  >
                    <SortDescending size={14} className="text-[var(--app-text-muted)]" />
                    <span>Ordenar Z → A</span>
                  </button>
                  <div className="my-1 border-t border-[var(--app-divider)]" />
                  <button
                    type="button"
                    onMouseDown={keepSelection}
                    onClick={() => {
                      deleteTableColumns(editor)
                      setOpenMenu(null)
                    }}
                    className={dangerMenuItemCls}
                  >
                    <Trash size={14} />
                    <span>
                      {selectedColCount > 1
                        ? `Eliminar ${selectedColCount} columnas`
                        : 'Eliminar columna'}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Quick Calculations Popover (Σ) */}
            <div className="relative">
              <button
                type="button"
                onMouseDown={keepSelection}
                onClick={() => setOpenMenu((m) => (m === 'calc' ? null : 'calc'))}
                className={`${pillBtnCls} ${openMenu === 'calc' ? 'bg-[var(--app-hover)] text-[var(--app-text-primary)]' : ''}`}
                title="Cálculos rápidos (Suma, Promedio, Fila Total)"
                aria-label="Cálculos rápidos"
              >
                <Sigma size={14} weight="bold" className="text-[var(--app-accent)]" />
                <CaretDown size={10} className="opacity-60" />
              </button>

              {openMenu === 'calc' && (
                <div className={`${popoverUpCls} left-0 w-48`}>
                  <button
                    type="button"
                    onMouseDown={keepSelection}
                    onClick={() => handleQuickFormula('SUM')}
                    className={menuItemCls}
                  >
                    <Sigma size={14} className="text-[var(--app-accent)]" />
                    <span>Insertar Suma</span>
                  </button>
                  <button
                    type="button"
                    onMouseDown={keepSelection}
                    onClick={() => handleQuickFormula('AVERAGE')}
                    className={menuItemCls}
                  >
                    <FunctionIcon size={14} className="text-[var(--app-text-muted)]" />
                    <span>Insertar Promedio</span>
                  </button>
                  <div className="my-1 border-t border-[var(--app-divider)]" />
                  <button
                    type="button"
                    onMouseDown={keepSelection}
                    onClick={handleAddTotalRow}
                    className={`${menuItemCls} text-[var(--app-accent)] font-medium`}
                  >
                    <Plus size={14} weight="bold" />
                    <span>Añadir fila Total</span>
                  </button>
                </div>
              )}
            </div>

            <div className={dividerCls} />

            {/* Cell Format Popover */}
            <div className="relative">
              <button
                type="button"
                onMouseDown={keepSelection}
                onClick={() => setOpenMenu((m) => (m === 'format' ? null : 'format'))}
                className={`${pillBtnCls} font-mono ${
                  snapshot.activeFormat !== 'auto'
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                    : ''
                }`}
                title="Formato de número"
                aria-label="Formato de celda"
              >
                <span>{activeFormatOpt.short}</span>
                <CaretDown size={10} className="opacity-60" />
              </button>

              {openMenu === 'format' && (
                <div className={`${popoverUpCls} left-1/2 -translate-x-1/2 w-44`}>
                  {FORMAT_OPTIONS.map((fmt) => (
                    <button
                      key={fmt.key}
                      type="button"
                      onMouseDown={keepSelection}
                      onClick={() => {
                        updateActiveCellAttrs(editor, { cellFormat: fmt.key })
                        setOpenMenu(null)
                      }}
                      className={`${menuItemCls} justify-between ${
                        snapshot.activeFormat === fmt.key
                          ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)] font-medium'
                          : ''
                      }`}
                    >
                      <span>{fmt.label}</span>
                      {snapshot.activeFormat === fmt.key && <Check size={12} weight="bold" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Alignment Buttons */}
            <div className="inline-flex items-center">
              {(
                [
                  { key: 'left', icon: TextAlignLeft, label: 'Alinear izquierda' },
                  { key: 'center', icon: TextAlignCenter, label: 'Centrar' },
                  { key: 'right', icon: TextAlignRight, label: 'Alinear derecha' }
                ] as Array<{ key: CellAlignKey; icon: any; label: string }>
              ).map(({ key, icon: Icon, label }) => (
                <button
                  key={key}
                  type="button"
                  onMouseDown={keepSelection}
                  onClick={() =>
                    updateActiveCellAttrs(editor, {
                      cellAlign: snapshot.activeAlign === key ? null : key
                    })
                  }
                  className={`${iconBtnCls} ${
                    snapshot.activeAlign === key
                      ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                      : ''
                  }`}
                  title={label}
                  aria-label={label}
                >
                  <Icon size={14} />
                </button>
              ))}
            </div>

            {/* Background Color Popover */}
            <div className="relative">
              <button
                type="button"
                onMouseDown={keepSelection}
                onClick={() => {
                  if (openMenu !== 'bg') {
                    if (snapshot.isFullRowSelected && !snapshot.isFullColSelected) {
                      setColorScope('row')
                    } else if (snapshot.isFullColSelected && !snapshot.isFullRowSelected) {
                      setColorScope('col')
                    } else {
                      setColorScope('selection')
                    }
                  }
                  setOpenMenu((m) => (m === 'bg' ? null : 'bg'))
                }}
                className={`${iconBtnCls} relative ${
                  snapshot.activeBg ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]' : ''
                }`}
                title="Color de fondo (celda, fila o columna)"
                aria-label="Color de fondo"
              >
                <PaintBucket size={14} />
                {snapshot.activeBg && (
                  <span
                    className="absolute bottom-1 right-1 w-1.5 h-1.5 rounded-full border border-[var(--app-bg-primary)]"
                    style={{
                      backgroundColor:
                        CELL_BG_OPTIONS.find((o) => o.key === snapshot.activeBg)?.swatch ||
                        'var(--app-accent)'
                    }}
                  />
                )}
              </button>

              {openMenu === 'bg' && (
                <div className={`${popoverUpCls} right-0 p-2.5 w-64`}>
                  <div className="flex items-center gap-0.5 p-0.5 mb-2 rounded-lg bg-[var(--app-bg-secondary)] border border-[var(--app-border)]">
                    {(
                      [
                        {
                          key: 'selection',
                          label: snapshot.isMultiCellSelection ? 'Selección' : 'Celda'
                        },
                        {
                          key: 'row',
                          label: selectedRowCount > 1 ? `Filas (${selectedRowCount})` : 'Fila'
                        },
                        {
                          key: 'col',
                          label:
                            selectedColCount > 1 ? `Cols (${selectedColCount})` : 'Columna'
                        }
                      ] as Array<{ key: 'selection' | 'row' | 'col'; label: string }>
                    ).map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onMouseDown={keepSelection}
                        onClick={() => setColorScope(tab.key)}
                        className={`flex-1 px-2 py-1 rounded-md text-[10px] font-medium transition-colors cursor-pointer ${
                          colorScope === tab.key
                            ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                            : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    {CELL_BG_OPTIONS.map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onMouseDown={keepSelection}
                        onClick={() => {
                          const bg: CellBgKey | null = opt.key
                          if (colorScope === 'row') {
                            applyRowBg(editor, bg)
                          } else if (colorScope === 'col') {
                            applyColumnBg(editor, bg)
                          } else {
                            updateActiveCellAttrs(editor, { cellBg: bg })
                          }
                          setOpenMenu(null)
                        }}
                        className={`w-6 h-6 rounded-md border transition-transform hover:scale-110 cursor-pointer flex items-center justify-center ${
                          snapshot.activeBg === opt.key
                            ? 'border-[var(--app-accent)] ring-1 ring-[var(--app-accent)]'
                            : 'border-[var(--app-border-strong)]'
                        }`}
                        style={{ backgroundColor: opt.swatch }}
                        title={opt.label}
                        aria-label={opt.label}
                      >
                        {opt.key === null && (
                          <X size={11} className="text-[var(--app-text-muted)]" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Clear Selected Cells */}
            <button
              type="button"
              onMouseDown={keepSelection}
              onClick={() => clearSelectedCellsContent(editor)}
              className={iconBtnCls}
              title="Limpiar contenido de celdas seleccionadas"
              aria-label="Limpiar contenido de celdas"
            >
              <Eraser size={14} />
            </button>

            {(canMerge || canSplit) && <div className={dividerCls} />}

            {canMerge && (
              <button
                type="button"
                onMouseDown={keepSelection}
                onClick={() => editor.chain().focus().mergeCells().run()}
                className={iconBtnCls}
                title="Combinar celdas seleccionadas"
                aria-label="Combinar celdas"
              >
                <GitMerge size={14} />
              </button>
            )}
            {canSplit && (
              <button
                type="button"
                onMouseDown={keepSelection}
                onClick={() => editor.chain().focus().splitCell().run()}
                className={iconBtnCls}
                title="Dividir celda combinada"
                aria-label="Dividir celda"
              >
                <SplitHorizontal size={14} />
              </button>
            )}

            <div className={dividerCls} />

            {/* Header Row Toggle */}
            <button
              type="button"
              onMouseDown={keepSelection}
              onClick={() => editor.chain().focus().toggleHeaderRow().run()}
              className={`${pillBtnCls} ${
                snapshot.hasHeaderRow
                  ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                  : ''
              }`}
              title="Alternar fila de encabezado"
              aria-label="Alternar fila de encabezado"
            >
              <TableIcon size={14} />
              <span className="hidden lg:inline">Encabezado</span>
            </button>

            {/* Excel Coords Toggle (A1) */}
            <button
              type="button"
              onMouseDown={keepSelection}
              onClick={() => toggleTableCoords(editor)}
              className={`${pillBtnCls} ${
                snapshot.showCoords
                  ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                  : ''
              }`}
              title="Mostrar/ocultar coordenadas de Excel (A, B, C / 1, 2, 3)"
              aria-label="Alternar coordenadas de Excel"
            >
              <GridFour size={14} />
              <span className="font-mono">A1</span>
            </button>

            <div className={dividerCls} />

            {/* Safe Delete Table */}
            {confirmDeleteTable ? (
              <div className="inline-flex items-center gap-1 pl-1">
                <span className="text-[11px] font-medium text-rose-500 select-none">
                  ¿Borrar?
                </span>
                <button
                  type="button"
                  onMouseDown={keepSelection}
                  onClick={() => {
                    setConfirmDeleteTable(false)
                    editor.chain().focus().deleteTable().run()
                  }}
                  className="w-6 h-6 inline-flex items-center justify-center rounded-md bg-rose-500 text-white hover:bg-rose-600 cursor-pointer"
                  title="Confirmar eliminar tabla"
                  aria-label="Confirmar eliminar tabla"
                >
                  <Check size={12} weight="bold" />
                </button>
                <button
                  type="button"
                  onMouseDown={keepSelection}
                  onClick={() => setConfirmDeleteTable(false)}
                  className="w-6 h-6 inline-flex items-center justify-center rounded-md hover:bg-[var(--app-hover)] text-[var(--app-text-secondary)] cursor-pointer"
                  title="Cancelar"
                  aria-label="Cancelar eliminación"
                >
                  <X size={12} weight="bold" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onMouseDown={keepSelection}
                onClick={() => setConfirmDeleteTable(true)}
                className="inline-flex items-center justify-center w-7 h-7 rounded-lg transition-colors cursor-pointer select-none text-rose-500/80 hover:text-rose-500 hover:bg-rose-500/12 active:scale-[0.96]"
                title="Eliminar tabla completa"
                aria-label="Eliminar tabla"
              >
                <Trash size={14} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Interactive Excel Column/Row Headers, Edge '+' Strips & Context Menus */}
      <TableSpreadsheetOverlay editor={editor} snapshot={snapshot} />
    </>
  )
}
