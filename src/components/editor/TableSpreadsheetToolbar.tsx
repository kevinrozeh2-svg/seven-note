import React, { useEffect, useRef, useState } from 'react'
import type { Editor } from '@tiptap/react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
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
  X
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

const FORMAT_OPTIONS: Array<{ key: CellFormat; label: string; title: string }> = [
  { key: 'auto', label: 'Auto', title: 'Formato automático' },
  { key: 'number', label: '1.000', title: 'Formato numérico' },
  { key: 'currency', label: '$', title: 'Formato moneda' },
  { key: 'percent', label: '%', title: 'Formato porcentaje' }
]

export const TableSpreadsheetToolbar: React.FC<TableSpreadsheetToolbarProps> = ({ editor }) => {
  const [snapshot, setSnapshot] = useState<ActiveTableSnapshot | null>(() =>
    getActiveTableSnapshot(editor)
  )
  const [formulaDraft, setFormulaDraft] = useState('')
  const [isEditingFormula, setIsEditingFormula] = useState(false)
  const [openMenu, setOpenMenu] = useState<null | 'fx' | 'bg' | 'errors'>(null)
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
    if (inserted) {
      toast.success(`Fórmula insertada: ${inserted}`)
    }
  }

  const handleAddTotalRow = () => {
    if (addAutoTotalRow(editor)) {
      toast.success('Fila Total añadida con sumas automáticas')
    }
  }

  const handleSort = (dir: 'asc' | 'desc') => {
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

  const groupCls =
    'inline-flex items-center gap-0.5 px-1 py-0.5 rounded-md bg-[var(--app-bg-primary)]/70 border border-[var(--app-border)]'
  const groupLabelCls =
    'hidden xl:inline-block px-1 text-[10px] font-medium text-[var(--app-text-muted)] select-none'
  const iconBtnCls =
    'inline-flex items-center justify-center w-6 h-6 rounded-md transition-colors cursor-pointer select-none hover:bg-[var(--app-hover)] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] active:scale-[0.96] disabled:opacity-30 disabled:pointer-events-none'
  const dangerIconBtnCls =
    'inline-flex items-center justify-center gap-0.5 h-6 px-1.5 rounded-md transition-colors cursor-pointer select-none text-rose-500 hover:bg-rose-500/12 active:scale-[0.96]'
  const pillBtnCls =
    'inline-flex items-center gap-1 px-2 h-6 rounded-md text-[11px] font-medium transition-colors cursor-pointer select-none hover:bg-[var(--app-hover)] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] active:scale-[0.98]'

  return (
    <>
      <div
        ref={toolbarRef}
        className="sticky top-11 z-20 px-3 py-1.5 bg-[var(--app-bg-primary)]/92 backdrop-blur-md border-b border-[var(--app-border)]"
      >
        <div className="max-w-4xl mx-auto flex flex-col gap-1.5">
          {/* ROW 1: Formula Bar (Name Box + fx + Input + Live Selection Stats / Quick Formulas) */}
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[var(--app-bg-secondary)] border border-[var(--app-border-strong)] shadow-xs">
            {/* Active Cell / Range Name Box */}
            <button
              type="button"
              onMouseDown={keepSelection}
              onClick={() => selectWholeTable(editor)}
              className="px-2 py-0.5 rounded-md bg-[var(--app-bg-primary)] border border-[var(--app-border-strong)] font-mono text-[11px] font-semibold text-[var(--app-accent)] shrink-0 select-none hover:border-[var(--app-accent)]/50 transition-colors cursor-pointer"
              title={`Selección ${snapshot.selectionRangeRef} (Tabla ${snapshot.rowCount}×${snapshot.colCount}) — Clic para seleccionar toda la tabla`}
              aria-label={`Celda o rango activo ${snapshot.selectionRangeRef}`}
            >
              {snapshot.selectionRangeRef}
            </button>

            {/* Function Catalog Button (fx) */}
            <div className="relative shrink-0">
              <button
                type="button"
                onMouseDown={keepSelection}
                onClick={() => setOpenMenu((m) => (m === 'fx' ? null : 'fx'))}
                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                  openMenu === 'fx' || snapshot.activeFormula
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                    : 'text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text-primary)]'
                }`}
                title="Catálogo de funciones (SUM, AVERAGE, PRODUCT, IF...)"
                aria-label="Catálogo de funciones"
              >
                <FunctionIcon size={14} weight="bold" />
                <span>fx</span>
              </button>

              {openMenu === 'fx' && (
                <div className="absolute left-0 top-full mt-1.5 w-80 max-h-72 overflow-y-auto rounded-xl bg-[var(--app-bg-overlay)] border border-[var(--app-border-strong)] shadow-xl p-1.5 z-50">
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                    Funciones disponibles (inglés y español)
                  </div>
                  {FORMULA_CATALOG.map((item) => (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => handleInsertCatalogFn(item.syntax)}
                      className="w-full text-left px-2 py-1.5 rounded-md hover:bg-[var(--app-hover)] transition-colors cursor-pointer flex flex-col gap-0.5"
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

            {/* Formula Input */}
            <div className="flex-1 flex items-center gap-1 min-w-0">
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
                className="w-full bg-transparent text-xs font-mono text-[var(--app-text-primary)] placeholder:text-[var(--app-text-muted)] focus:outline-none px-1 py-0.5 min-w-[120px]"
              />

              {isEditingFormula && (
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    onMouseDown={keepSelection}
                    onClick={commitFormulaDraft}
                    className="w-5 h-5 inline-flex items-center justify-center rounded-md bg-[var(--app-accent)] text-white hover:opacity-90 cursor-pointer"
                    title="Aplicar (Enter)"
                    aria-label="Aplicar fórmula"
                  >
                    <Check size={12} weight="bold" />
                  </button>
                  <button
                    type="button"
                    onMouseDown={keepSelection}
                    onClick={cancelFormulaDraft}
                    className="w-5 h-5 inline-flex items-center justify-center rounded-md hover:bg-[var(--app-hover)] text-[var(--app-text-secondary)] cursor-pointer"
                    title="Cancelar (Esc)"
                    aria-label="Cancelar edición de fórmula"
                  >
                    <X size={12} weight="bold" />
                  </button>
                </div>
              )}
            </div>

            {/* Live Excel Selection Stats (when 2+ cells are selected) OR Quick Formulas */}
            {stats ? (
              <div className="hidden sm:flex items-center gap-1.5 pl-2 border-l border-[var(--app-border-strong)] shrink-0 text-[11px] font-mono tabular-nums">
                <span className="px-1.5 py-0.5 rounded bg-[var(--app-accent-soft)] text-[var(--app-accent)] font-semibold">
                  {stats.cellCount} celdas
                </span>
                {stats.numericCount > 0 && (
                  <>
                    <span className="text-[var(--app-text-secondary)]" title="Suma de celdas numéricas seleccionadas">
                      <span className="text-[var(--app-text-muted)] mr-1">Suma</span>
                      <strong className="text-[var(--app-text-primary)]">
                        {formatCalculatedValue(stats.sum, statsFormat, stats.currencySymbol)}
                      </strong>
                    </span>
                    <span className="text-[var(--app-border-strong)]">·</span>
                    <span className="text-[var(--app-text-secondary)]" title="Promedio de celdas numéricas seleccionadas">
                      <span className="text-[var(--app-text-muted)] mr-1">Prom</span>
                      <strong className="text-[var(--app-text-primary)]">
                        {formatCalculatedValue(stats.avg, statsFormat, stats.currencySymbol)}
                      </strong>
                    </span>
                  </>
                )}
              </div>
            ) : (
              <div className="hidden md:flex items-center gap-0.5 pl-2 border-l border-[var(--app-border-strong)] shrink-0">
                <button
                  type="button"
                  onMouseDown={keepSelection}
                  onClick={() => handleQuickFormula('SUM')}
                  className={pillBtnCls}
                  title="Insertar =SUM(...) automático en esta celda"
                >
                  <Sigma size={13} weight="bold" className="text-[var(--app-accent)]" />
                  <span>Suma</span>
                </button>
                <button
                  type="button"
                  onMouseDown={keepSelection}
                  onClick={() => handleQuickFormula('AVERAGE')}
                  className={pillBtnCls}
                  title="Insertar =AVERAGE(...) automático en esta celda"
                >
                  <span>Prom</span>
                </button>
                <button
                  type="button"
                  onMouseDown={keepSelection}
                  onClick={handleAddTotalRow}
                  className="inline-flex items-center gap-1 px-2 h-6 rounded-md text-[11px] font-medium transition-colors cursor-pointer bg-[var(--app-accent-soft)] text-[var(--app-accent)] hover:brightness-110 active:scale-[0.98]"
                  title="Añadir fila Total abajo con =SUM() en todas las columnas numéricas"
                >
                  <Plus size={12} weight="bold" />
                  <span>Total</span>
                </button>
              </div>
            )}

            {/* Calculation Error Audit Badge */}
            {snapshot.errors.length > 0 && (
              <div className="relative shrink-0">
                <button
                  type="button"
                  onMouseDown={keepSelection}
                  onClick={() => setOpenMenu((m) => (m === 'errors' ? null : 'errors'))}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-rose-500/15 text-rose-500 border border-rose-500/30 hover:bg-rose-500/25 transition-colors cursor-pointer"
                  title="Ver errores de cálculo en esta tabla"
                  aria-label="Errores de cálculo en la tabla"
                >
                  <WarningCircle size={14} weight="fill" />
                  <span>
                    {snapshot.errors.length}{' '}
                    {snapshot.errors.length === 1 ? 'error' : 'errores'}
                  </span>
                </button>

                {openMenu === 'errors' && (
                  <div className="absolute right-0 top-full mt-1.5 w-80 max-h-64 overflow-y-auto rounded-xl bg-[var(--app-bg-overlay)] border border-rose-500/30 shadow-xl p-1.5 z-50">
                    <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-rose-500 flex items-center gap-1">
                      <WarningCircle size={13} weight="fill" />
                      <span>Errores de cálculo detectados</span>
                    </div>
                    {snapshot.errors.map((err) => (
                      <button
                        key={`${err.row}:${err.col}`}
                        type="button"
                        onClick={() => {
                          focusTableCell(editor, err.row, err.col)
                          setOpenMenu(null)
                        }}
                        className="w-full text-left px-2 py-1.5 rounded-md hover:bg-rose-500/10 transition-colors cursor-pointer flex flex-col gap-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-rose-500">
                            {err.ref} · {err.code}
                          </span>
                          <span className="font-mono text-[10px] text-[var(--app-text-muted)] truncate max-w-[140px]">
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
          </div>

          {/* Inline Active Cell Error Banner */}
          {snapshot.activeError && (
            <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-md bg-rose-500/10 border border-rose-500/25 text-[11px] text-rose-400">
              <div className="flex items-center gap-1.5 min-w-0">
                <WarningCircle size={14} weight="fill" className="text-rose-500 shrink-0" />
                <span className="font-mono font-bold text-rose-500 shrink-0">
                  {snapshot.activeError}
                </span>
                <span className="truncate text-[var(--app-text-primary)]">
                  {snapshot.activeErrorMsg || 'Error al evaluar la fórmula'}
                </span>
              </div>
              {snapshot.activeFormula && (
                <span className="font-mono text-[10px] text-[var(--app-text-muted)] shrink-0">
                  {snapshot.activeFormula}
                </span>
              )}
            </div>
          )}

          {/* ROW 2: Segmented Structural & Formatting Controls */}
          <div className="flex items-center justify-between gap-1.5 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              {/* Row Controls Group */}
              <div className={groupCls} role="group" aria-label="Controles de filas">
                <span className={groupLabelCls}>Fila</span>
                <button
                  type="button"
                  onMouseDown={keepSelection}
                  onClick={() => editor.chain().focus().addRowBefore().run()}
                  className={iconBtnCls}
                  title="Insertar fila arriba"
                  aria-label="Insertar fila arriba"
                >
                  <RowsPlusTop size={14} />
                </button>
                <button
                  type="button"
                  onMouseDown={keepSelection}
                  onClick={() => editor.chain().focus().addRowAfter().run()}
                  className={iconBtnCls}
                  title="Insertar fila abajo"
                  aria-label="Insertar fila abajo"
                >
                  <RowsPlusBottom size={14} />
                </button>
                <button
                  type="button"
                  onMouseDown={keepSelection}
                  disabled={snapshot.activeRow === 0}
                  onClick={() => moveTableRow(editor, 'up')}
                  className={iconBtnCls}
                  title="Mover fila hacia arriba"
                  aria-label="Mover fila hacia arriba"
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  type="button"
                  onMouseDown={keepSelection}
                  disabled={snapshot.activeRow >= snapshot.rowCount - 1}
                  onClick={() => moveTableRow(editor, 'down')}
                  className={iconBtnCls}
                  title="Mover fila hacia abajo"
                  aria-label="Mover fila hacia abajo"
                >
                  <ArrowDown size={13} />
                </button>
                <button
                  type="button"
                  onMouseDown={keepSelection}
                  onClick={() => duplicateTableRow(editor)}
                  className={iconBtnCls}
                  title="Duplicar fila actual"
                  aria-label="Duplicar fila actual"
                >
                  <Copy size={13} />
                </button>
                <button
                  type="button"
                  onMouseDown={keepSelection}
                  onClick={() => deleteTableRows(editor)}
                  className={dangerIconBtnCls}
                  title={
                    selectedRowCount > 1
                      ? `Eliminar ${selectedRowCount} filas seleccionadas`
                      : 'Eliminar fila actual'
                  }
                  aria-label={
                    selectedRowCount > 1
                      ? `Eliminar ${selectedRowCount} filas`
                      : 'Eliminar fila actual'
                  }
                >
                  <Trash size={13} />
                  {selectedRowCount > 1 && (
                    <span className="text-[10px] font-mono font-semibold">{selectedRowCount}</span>
                  )}
                </button>
              </div>

              {/* Column Controls Group */}
              <div className={groupCls} role="group" aria-label="Controles de columnas">
                <span className={groupLabelCls}>Col</span>
                <button
                  type="button"
                  onMouseDown={keepSelection}
                  onClick={() => editor.chain().focus().addColumnBefore().run()}
                  className={iconBtnCls}
                  title="Insertar columna a la izquierda"
                  aria-label="Insertar columna a la izquierda"
                >
                  <ColumnsPlusLeft size={14} />
                </button>
                <button
                  type="button"
                  onMouseDown={keepSelection}
                  onClick={() => editor.chain().focus().addColumnAfter().run()}
                  className={iconBtnCls}
                  title="Insertar columna a la derecha"
                  aria-label="Insertar columna a la derecha"
                >
                  <ColumnsPlusRight size={14} />
                </button>
                <button
                  type="button"
                  onMouseDown={keepSelection}
                  disabled={snapshot.activeCol === 0}
                  onClick={() => moveTableColumn(editor, 'left')}
                  className={iconBtnCls}
                  title="Mover columna a la izquierda"
                  aria-label="Mover columna a la izquierda"
                >
                  <ArrowLeft size={13} />
                </button>
                <button
                  type="button"
                  onMouseDown={keepSelection}
                  disabled={snapshot.activeCol >= snapshot.colCount - 1}
                  onClick={() => moveTableColumn(editor, 'right')}
                  className={iconBtnCls}
                  title="Mover columna a la derecha"
                  aria-label="Mover columna a la derecha"
                >
                  <ArrowRight size={13} />
                </button>
                <button
                  type="button"
                  onMouseDown={keepSelection}
                  onClick={() => handleSort('asc')}
                  className={iconBtnCls}
                  title="Ordenar columna ascendente (A→Z / menor→mayor)"
                  aria-label="Ordenar columna ascendente"
                >
                  <SortAscending size={14} />
                </button>
                <button
                  type="button"
                  onMouseDown={keepSelection}
                  onClick={() => handleSort('desc')}
                  className={iconBtnCls}
                  title="Ordenar columna descendente (Z→A / mayor→menor)"
                  aria-label="Ordenar columna descendente"
                >
                  <SortDescending size={14} />
                </button>
                <button
                  type="button"
                  onMouseDown={keepSelection}
                  onClick={() => deleteTableColumns(editor)}
                  className={dangerIconBtnCls}
                  title={
                    selectedColCount > 1
                      ? `Eliminar ${selectedColCount} columnas seleccionadas`
                      : 'Eliminar columna actual'
                  }
                  aria-label={
                    selectedColCount > 1
                      ? `Eliminar ${selectedColCount} columnas`
                      : 'Eliminar columna actual'
                  }
                >
                  <Trash size={13} />
                  {selectedColCount > 1 && (
                    <span className="text-[10px] font-mono font-semibold">{selectedColCount}</span>
                  )}
                </button>
              </div>

              {/* Format, Alignment, Background & Clear Group */}
              <div className={groupCls} role="group" aria-label="Formato de celdas">
                {FORMAT_OPTIONS.map((fmt) => (
                  <button
                    key={fmt.key}
                    type="button"
                    onMouseDown={keepSelection}
                    onClick={() => updateActiveCellAttrs(editor, { cellFormat: fmt.key })}
                    className={`px-1.5 h-6 rounded text-[10px] font-mono font-medium transition-colors cursor-pointer ${
                      snapshot.activeFormat === fmt.key
                        ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                        : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
                    }`}
                    title={fmt.title}
                  >
                    {fmt.label}
                  </button>
                ))}

                <div className="w-[1px] h-3.5 bg-[var(--app-border-strong)] mx-0.5" />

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
                    <Icon size={13} />
                  </button>
                ))}

                {/* Cell / Row / Column Background Tint */}
                <div className="relative">
                  <button
                    type="button"
                    onMouseDown={keepSelection}
                    onClick={() => {
                      if (openMenu !== 'bg') {
                        // Smart default scope based on active selection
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
                    aria-label="Color de fondo de celda, fila o columna"
                  >
                    <PaintBucket size={13} />
                    {snapshot.activeBg && (
                      <span
                        className="absolute bottom-0.5 right-0.5 w-1.5 h-1.5 rounded-full border border-[var(--app-bg-primary)]"
                        style={{
                          backgroundColor:
                            CELL_BG_OPTIONS.find((o) => o.key === snapshot.activeBg)?.swatch ||
                            'var(--app-accent)'
                        }}
                      />
                    )}
                  </button>

                  {openMenu === 'bg' && (
                    <div className="absolute right-0 top-full mt-1.5 p-2.5 rounded-xl bg-[var(--app-bg-overlay)] border border-[var(--app-border-strong)] shadow-xl z-50 w-64">
                      {/* Scope Selector: Celda/Rango | Fila | Columna */}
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

                      {/* Color Swatches */}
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

                {/* Clear Selected Cells Content & Formulas */}
                <button
                  type="button"
                  onMouseDown={keepSelection}
                  onClick={() => clearSelectedCellsContent(editor)}
                  className={iconBtnCls}
                  title="Limpiar contenido y fórmulas de celdas seleccionadas (Del)"
                  aria-label="Limpiar contenido de celdas"
                >
                  <Eraser size={13} />
                </button>
              </div>
            </div>

            {/* Right Group: Merge/Split, Header Row, Excel Coords, Safe Delete Table */}
            <div className={groupCls} role="group" aria-label="Opciones de tabla">
              {canMerge && (
                <button
                  type="button"
                  onMouseDown={keepSelection}
                  onClick={() => editor.chain().focus().mergeCells().run()}
                  className={iconBtnCls}
                  title="Combinar celdas seleccionadas"
                  aria-label="Combinar celdas"
                >
                  <GitMerge size={13} />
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
                  <SplitHorizontal size={13} />
                </button>
              )}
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
              >
                <TableIcon size={13} />
                <span className="hidden sm:inline">Encabezado</span>
              </button>
              <button
                type="button"
                onMouseDown={keepSelection}
                onClick={() => toggleTableCoords(editor)}
                className={`${pillBtnCls} ${
                  snapshot.showCoords
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                    : ''
                }`}
                title="Mostrar/ocultar cabeceras interactivas de Excel (A, B, C / 1, 2, 3)"
                aria-label="Alternar coordenadas de Excel"
              >
                <GridFour size={13} />
                <span className="font-mono">A1</span>
              </button>

              <div className="w-[1px] h-3.5 bg-[var(--app-border-strong)] mx-0.5" />

              {confirmDeleteTable ? (
                <div className="inline-flex items-center gap-0.5 pl-1">
                  <span className="text-[10px] font-medium text-rose-500 select-none">
                    ¿Borrar?
                  </span>
                  <button
                    type="button"
                    onMouseDown={keepSelection}
                    onClick={() => {
                      setConfirmDeleteTable(false)
                      editor.chain().focus().deleteTable().run()
                    }}
                    className="w-5 h-5 inline-flex items-center justify-center rounded bg-rose-500 text-white hover:bg-rose-600 cursor-pointer"
                    title="Confirmar eliminar tabla"
                    aria-label="Confirmar eliminar tabla"
                  >
                    <Check size={11} weight="bold" />
                  </button>
                  <button
                    type="button"
                    onMouseDown={keepSelection}
                    onClick={() => setConfirmDeleteTable(false)}
                    className="w-5 h-5 inline-flex items-center justify-center rounded hover:bg-[var(--app-hover)] text-[var(--app-text-secondary)] cursor-pointer"
                    title="Cancelar"
                    aria-label="Cancelar eliminación"
                  >
                    <X size={11} weight="bold" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onMouseDown={keepSelection}
                  onClick={() => setConfirmDeleteTable(true)}
                  className={dangerIconBtnCls}
                  title="Eliminar tabla completa"
                  aria-label="Eliminar tabla"
                >
                  <Trash size={13} />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Excel Column/Row Headers, Edge '+' Strips & Context Menus */}
      <TableSpreadsheetOverlay editor={editor} snapshot={snapshot} />
    </>
  )
}
