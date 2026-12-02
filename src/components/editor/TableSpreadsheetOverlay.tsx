import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { Editor } from '@tiptap/react'
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Broom,
  ColumnsPlusLeft,
  ColumnsPlusRight,
  Copy,
  DotsThree,
  Eraser,
  GitMerge,
  Plus,
  RowsPlusBottom,
  RowsPlusTop,
  SortAscending,
  SortDescending,
  SplitHorizontal,
  Trash,
  X
} from '@phosphor-icons/react'
import { colIndexToLetter } from '../../lib/tableFormulaEngine'
import {
  CELL_BG_OPTIONS,
  applyColumnBg,
  applyRowBg,
  clearSelectedCellsContent,
  clearSelectedCellsFormatting,
  deleteTableColumns,
  deleteTableRows,
  duplicateTableRow,
  insertTableColumnAt,
  insertTableRowAt,
  moveTableColumn,
  moveTableRow,
  selectTableColumn,
  selectTableRow,
  selectWholeTable,
  sortTableByColumn,
  updateActiveCellAttrs,
  type ActiveTableSnapshot,
  type CellBgKey
} from './SpreadsheetTableExtensions'
import { toast } from '../../lib/toast'

interface TableSpreadsheetOverlayProps {
  editor: Editor
  snapshot: ActiveTableSnapshot
}

interface ColMeasure {
  index: number
  left: number
  width: number
}

interface RowMeasure {
  index: number
  top: number
  height: number
}

interface TableGeometry {
  tableLeft: number
  tableTop: number
  tableWidth: number
  tableHeight: number
  cols: ColMeasure[]
  rows: RowMeasure[]
}

interface ContextMenuState {
  kind: 'row' | 'col' | 'cell'
  index: number
  x: number
  y: number
}

const COL_HEADER_HEIGHT = 24
const ROW_HEADER_WIDTH = 30

export const TableSpreadsheetOverlay: React.FC<TableSpreadsheetOverlayProps> = ({
  editor,
  snapshot
}) => {
  const [hostEl, setHostEl] = useState<HTMLDivElement | null>(null)
  const [geometry, setGeometry] = useState<TableGeometry | null>(null)
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null)

  const tableElRef = useRef<HTMLTableElement | null>(null)
  const wrapperElRef = useRef<HTMLElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const dragModeRef = useRef<{ type: 'row' | 'col'; anchorIndex: number } | null>(null)

  // Measure table cells relative to .tableWrapper
  const measureGeometry = useCallback(() => {
    const tableEl = tableElRef.current
    const wrapperEl = wrapperElRef.current
    if (!tableEl || !wrapperEl || !tableEl.isConnected) {
      setGeometry(null)
      return
    }

    const wrapperRect = wrapperEl.getBoundingClientRect()
    const tableRect = tableEl.getBoundingClientRect()
    const scrollLeft = wrapperEl.scrollLeft
    const scrollTop = wrapperEl.scrollTop

    const tableLeft = tableRect.left - wrapperRect.left + scrollLeft
    const tableTop = tableRect.top - wrapperRect.top + scrollTop
    const tableWidth = tableRect.width
    const tableHeight = tableRect.height

    const trList = Array.from(tableEl.querySelectorAll('tr')) as HTMLTableRowElement[]
    const rows: RowMeasure[] = trList.map((tr, idx) => {
      const rRect = tr.getBoundingClientRect()
      return {
        index: idx,
        top: rRect.top - wrapperRect.top + scrollTop,
        height: rRect.height
      }
    })

    // Find a row without merged cells if possible for accurate column positions
    const colCount = snapshot.colCount
    const cols: ColMeasure[] = []
    const bestRow =
      trList.find((tr) => tr.children.length === colCount) || trList[0]

    if (bestRow) {
      let colIdx = 0
      const cells = Array.from(bestRow.children) as HTMLTableCellElement[]
      for (const cell of cells) {
        const span = Math.max(1, cell.colSpan || 1)
        const cRect = cell.getBoundingClientRect()
        const cellLeft = cRect.left - wrapperRect.left + scrollLeft
        const sliceWidth = cRect.width / span
        for (let s = 0; s < span && colIdx < colCount; s++) {
          cols.push({
            index: colIdx,
            left: cellLeft + s * sliceWidth,
            width: sliceWidth
          })
          colIdx++
        }
      }
    }

    setGeometry({
      tableLeft,
      tableTop,
      tableWidth,
      tableHeight,
      cols,
      rows
    })
  }, [snapshot.colCount])

  // Attach portal host inside the active .tableWrapper
  useLayoutEffect(() => {
    let domNode: Node | null = null
    try {
      domNode = editor.view.nodeDOM(snapshot.tablePos)
    } catch {
      domNode = null
    }
    if (!domNode || !(domNode instanceof HTMLElement)) {
      setHostEl(null)
      return
    }

    const wrapperEl = domNode.classList.contains('tableWrapper')
      ? domNode
      : (domNode.closest('.tableWrapper') as HTMLElement | null) || domNode.parentElement
    const tableEl =
      domNode.tagName === 'TABLE'
        ? (domNode as HTMLTableElement)
        : (domNode.querySelector('table') as HTMLTableElement | null)

    if (!wrapperEl || !tableEl) {
      setHostEl(null)
      return
    }

    wrapperElRef.current = wrapperEl
    tableElRef.current = tableEl

    // Create non-editable chrome host as sibling of <table> inside .tableWrapper
    let host = wrapperEl.querySelector(':scope > .sn-table-chrome-host') as HTMLDivElement | null
    if (!host) {
      host = document.createElement('div')
      host.className = 'sn-table-chrome-host'
      host.setAttribute('contenteditable', 'false')
      host.setAttribute('data-sn-table-chrome', 'true')
      wrapperEl.appendChild(host)
    }
    setHostEl(host)

    // Measure immediately & watch resizes
    measureGeometry()
    const ro = new ResizeObserver(() => {
      measureGeometry()
    })
    ro.observe(tableEl)
    ro.observe(wrapperEl)

    // Right-click inside any table cell opens our Excel context menu
    const handleContextMenu = (e: MouseEvent) => {
      if (e.shiftKey) return // allow native menu with Shift+Right-Click
      const target = e.target as HTMLElement | null
      if (!target || !tableEl.contains(target)) return
      const cellEl = target.closest('td, th') as HTMLElement | null
      if (!cellEl) return
      e.preventDefault()

      // If the right-clicked cell is not already part of the current selection, move focus to it (Excel behavior)
      try {
        const isAlreadySelected =
          cellEl.classList.contains('selectedCell') ||
          cellEl.classList.contains('sn-sel-cell') ||
          cellEl.classList.contains('sn-cell-active')
        if (!isAlreadySelected) {
          const cellPos = editor.view.posAtDOM(cellEl, 0)
          if (typeof cellPos === 'number' && cellPos >= 0) {
            editor.commands.setTextSelection(cellPos)
          }
        }
      } catch {
        // Ignore if DOM position lookup fails
      }

      setContextMenu({
        kind: 'cell',
        index: 0,
        x: e.clientX,
        y: e.clientY
      })
    }
    tableEl.addEventListener('contextmenu', handleContextMenu)

    return () => {
      ro.disconnect()
      tableEl.removeEventListener('contextmenu', handleContextMenu)
      if (host && host.parentElement === wrapperEl) {
        wrapperEl.removeChild(host)
      }
      tableElRef.current = null
      wrapperElRef.current = null
      setHostEl(null)
    }
  }, [editor, snapshot.tablePos, measureGeometry])

  // Re-measure when rows/cols/coords change
  useEffect(() => {
    const id = requestAnimationFrame(measureGeometry)
    return () => cancelAnimationFrame(id)
  }, [
    snapshot.rowCount,
    snapshot.colCount,
    snapshot.showCoords,
    snapshot.activeRow,
    snapshot.activeCol,
    measureGeometry
  ])

  // End header drag selection on global mouseup
  useEffect(() => {
    const onMouseUp = () => {
      dragModeRef.current = null
    }
    window.addEventListener('mouseup', onMouseUp)
    return () => window.removeEventListener('mouseup', onMouseUp)
  }, [])

  // Close context menu on outside click or Escape
  useEffect(() => {
    if (!contextMenu) return
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setContextMenu(null)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [contextMenu])

  const openHeaderContextMenu = (
    e: React.MouseEvent,
    kind: 'row' | 'col',
    index: number
  ) => {
    e.preventDefault()
    e.stopPropagation()

    // Ensure the clicked row/col is selected if it's not already inside the active selection
    if (kind === 'row') {
      const alreadyInRange =
        snapshot.isFullRowSelected &&
        index >= snapshot.selectedRowStart &&
        index <= snapshot.selectedRowEnd
      if (!alreadyInRange) {
        selectTableRow(editor, index)
      }
    } else {
      const alreadyInRange =
        snapshot.isFullColSelected &&
        index >= snapshot.selectedColStart &&
        index <= snapshot.selectedColEnd
      if (!alreadyInRange) {
        selectTableColumn(editor, index)
      }
    }

    setContextMenu({
      kind,
      index,
      x: e.clientX,
      y: e.clientY
    })
  }

  const handleAppendRow = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    insertTableRowAt(editor, snapshot.rowCount - 1, 'after')
  }

  const handleAppendColumn = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    insertTableColumnAt(editor, snapshot.colCount - 1, 'after')
  }

  // Clamp context menu inside viewport
  const getSafeMenuPosition = (x: number, y: number) => {
    const menuWidth = 244
    const menuHeight = 380
    const left = Math.max(8, Math.min(x, window.innerWidth - menuWidth - 8))
    const top = Math.max(8, Math.min(y, window.innerHeight - menuHeight - 8))
    return { left, top }
  }

  const selectedRowCount = snapshot.selectedRowEnd - snapshot.selectedRowStart + 1
  const selectedColCount = snapshot.selectedColEnd - snapshot.selectedColStart + 1
  const canMerge = editor.can().mergeCells()
  const canSplit = editor.can().splitCell()

  const chromeLayer =
    hostEl && geometry
      ? createPortal(
          <>
            {/* Interactive Excel Column & Row Headers (when showCoords is on) */}
            {snapshot.showCoords && (
              <>
                {/* Top-Left Select-All Corner */}
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    selectWholeTable(editor)
                  }}
                  style={{
                    left: `${geometry.tableLeft - ROW_HEADER_WIDTH}px`,
                    top: `${geometry.tableTop - COL_HEADER_HEIGHT}px`,
                    width: `${ROW_HEADER_WIDTH}px`,
                    height: `${COL_HEADER_HEIGHT}px`
                  }}
                  className={`sn-sheet-corner ${
                    snapshot.isWholeTableSelected ? 'is-selected' : ''
                  }`}
                  title="Seleccionar toda la tabla (Ctrl+A)"
                  aria-label="Seleccionar toda la tabla"
                >
                  <span className="sn-sheet-corner-tri" />
                </button>

                {/* Column Headers: A, B, C... */}
                {geometry.cols.map((col) => {
                  const inSelection =
                    col.index >= snapshot.selectedColStart &&
                    col.index <= snapshot.selectedColEnd
                  const isFullSelected = inSelection && snapshot.isFullColSelected
                  const letter = colIndexToLetter(col.index)

                  return (
                    <div
                      key={`col-${col.index}`}
                      style={{
                        left: `${col.left}px`,
                        top: `${geometry.tableTop - COL_HEADER_HEIGHT}px`,
                        width: `${col.width}px`,
                        height: `${COL_HEADER_HEIGHT}px`
                      }}
                      onMouseDown={(e) => {
                        if (e.button !== 0) return
                        e.preventDefault()
                        e.stopPropagation()
                        if (e.shiftKey) {
                          selectTableColumn(editor, col.index, snapshot.selectedColStart)
                        } else {
                          dragModeRef.current = { type: 'col', anchorIndex: col.index }
                          selectTableColumn(editor, col.index)
                        }
                      }}
                      onMouseEnter={() => {
                        if (dragModeRef.current?.type === 'col') {
                          selectTableColumn(editor, col.index, dragModeRef.current.anchorIndex)
                        }
                      }}
                      onContextMenu={(e) => openHeaderContextMenu(e, 'col', col.index)}
                      className={`sn-sheet-col-header group ${
                        isFullSelected
                          ? 'is-full-selected'
                          : inSelection
                            ? 'is-active'
                            : ''
                      }`}
                      title={`Columna ${letter} — Clic para seleccionar, clic derecho para opciones`}
                    >
                      <span className="sn-sheet-header-label">{letter}</span>
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                        }}
                        onClick={(e) => openHeaderContextMenu(e, 'col', col.index)}
                        className="sn-sheet-header-menu-btn"
                        title={`Opciones de columna ${letter}`}
                        aria-label={`Opciones de columna ${letter}`}
                      >
                        <DotsThree size={13} weight="bold" />
                      </button>
                    </div>
                  )
                })}

                {/* Row Headers: 1, 2, 3... */}
                {geometry.rows.map((row) => {
                  const inSelection =
                    row.index >= snapshot.selectedRowStart &&
                    row.index <= snapshot.selectedRowEnd
                  const isFullSelected = inSelection && snapshot.isFullRowSelected

                  return (
                    <div
                      key={`row-${row.index}`}
                      style={{
                        left: `${geometry.tableLeft - ROW_HEADER_WIDTH}px`,
                        top: `${row.top}px`,
                        width: `${ROW_HEADER_WIDTH}px`,
                        height: `${row.height}px`
                      }}
                      onMouseDown={(e) => {
                        if (e.button !== 0) return
                        e.preventDefault()
                        e.stopPropagation()
                        if (e.shiftKey) {
                          selectTableRow(editor, row.index, snapshot.selectedRowStart)
                        } else {
                          dragModeRef.current = { type: 'row', anchorIndex: row.index }
                          selectTableRow(editor, row.index)
                        }
                      }}
                      onMouseEnter={() => {
                        if (dragModeRef.current?.type === 'row') {
                          selectTableRow(editor, row.index, dragModeRef.current.anchorIndex)
                        }
                      }}
                      onContextMenu={(e) => openHeaderContextMenu(e, 'row', row.index)}
                      className={`sn-sheet-row-header group ${
                        isFullSelected
                          ? 'is-full-selected'
                          : inSelection
                            ? 'is-active'
                            : ''
                      }`}
                      title={`Fila ${row.index + 1} — Clic para seleccionar, clic derecho para opciones`}
                    >
                      <span className="sn-sheet-header-label">{row.index + 1}</span>
                    </div>
                  )
                })}
              </>
            )}

            {/* Quick Add Column Strip (Right Edge) */}
            <button
              type="button"
              onMouseDown={handleAppendColumn}
              style={{
                left: `${geometry.tableLeft + geometry.tableWidth + 4}px`,
                top: `${geometry.tableTop}px`,
                height: `${geometry.tableHeight}px`
              }}
              className="sn-sheet-add-col-strip"
              title="Añadir columna a la derecha"
              aria-label="Añadir columna a la derecha"
            >
              <Plus size={12} weight="bold" />
            </button>

            {/* Quick Add Row Strip (Bottom Edge) */}
            <button
              type="button"
              onMouseDown={handleAppendRow}
              style={{
                left: `${geometry.tableLeft}px`,
                top: `${geometry.tableTop + geometry.tableHeight + 4}px`,
                width: `${geometry.tableWidth}px`
              }}
              className="sn-sheet-add-row-strip"
              title="Añadir fila al final"
              aria-label="Añadir fila al final"
            >
              <Plus size={12} weight="bold" />
              <span>Añadir fila</span>
            </button>
          </>,
          hostEl
        )
      : null

  // Floating Context Menu (Portal to document.body so never clipped by horizontal scroll)
  const menuPortal = contextMenu
    ? createPortal(
        (() => {
          const pos = getSafeMenuPosition(contextMenu.x, contextMenu.y)
          const itemCls =
            'w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-xs text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition-colors cursor-pointer text-left'
          const dangerCls =
            'w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-xs text-rose-500 hover:bg-rose-500/12 transition-colors cursor-pointer text-left font-medium'
          const sepCls = 'my-1 h-[1px] bg-[var(--app-border)]'

          const headerTitle =
            contextMenu.kind === 'col'
              ? selectedColCount > 1 && snapshot.isFullColSelected
                ? `Columnas ${colIndexToLetter(snapshot.selectedColStart)}–${colIndexToLetter(snapshot.selectedColEnd)} (${selectedColCount})`
                : `Columna ${colIndexToLetter(contextMenu.index)}`
              : contextMenu.kind === 'row'
                ? selectedRowCount > 1 && snapshot.isFullRowSelected
                  ? `Filas ${snapshot.selectedRowStart + 1}–${snapshot.selectedRowEnd + 1} (${selectedRowCount})`
                  : `Fila ${contextMenu.index + 1}`
                : snapshot.isMultiCellSelection
                  ? `Rango ${snapshot.selectionRangeRef} (${snapshot.selectedCellCount} celdas)`
                  : `Celda ${snapshot.activeCellRef}`

          const close = () => setContextMenu(null)

          const applyContextColor = (bg: CellBgKey | null) => {
            if (contextMenu.kind === 'row') {
              applyRowBg(editor, bg, contextMenu.index)
            } else if (contextMenu.kind === 'col') {
              applyColumnBg(editor, bg, contextMenu.index)
            } else {
              updateActiveCellAttrs(editor, { cellBg: bg })
            }
            close()
          }

          const colorSectionLabel =
            contextMenu.kind === 'row'
              ? selectedRowCount > 1
                ? `Color de ${selectedRowCount} filas`
                : 'Color de fila'
              : contextMenu.kind === 'col'
                ? selectedColCount > 1
                  ? `Color de ${selectedColCount} columnas`
                  : 'Color de columna'
                : snapshot.isMultiCellSelection
                  ? 'Color de selección'
                  : 'Color de celda'

          return (
            <div
              ref={menuRef}
              style={{ left: `${pos.left}px`, top: `${pos.top}px` }}
              className="fixed z-[100] w-60 rounded-xl bg-[var(--app-bg-overlay)] border border-[var(--app-border-strong)] shadow-xl p-1.5 select-none animate-in fade-in zoom-in-95 duration-100"
              onContextMenu={(e) => e.preventDefault()}
            >
              <div className="px-2.5 py-1 text-[10px] font-mono font-semibold uppercase tracking-wider text-[var(--app-text-muted)] flex items-center justify-between">
                <span>{headerTitle}</span>
              </div>

              {/* Inline Color Swatch Strip for Row / Column / Selection */}
              <div className="px-2 py-1.5">
                <div className="text-[10px] font-medium text-[var(--app-text-secondary)] mb-1.5">
                  {colorSectionLabel}
                </div>
                <div className="flex items-center gap-1 flex-wrap">
                  {CELL_BG_OPTIONS.map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyContextColor(opt.key)}
                      className={`w-5 h-5 rounded-md border transition-transform hover:scale-110 cursor-pointer flex items-center justify-center ${
                        snapshot.activeBg === opt.key
                          ? 'border-[var(--app-accent)] ring-1 ring-[var(--app-accent)]'
                          : 'border-[var(--app-border-strong)]'
                      }`}
                      style={{ backgroundColor: opt.swatch }}
                      title={opt.label}
                      aria-label={`${colorSectionLabel}: ${opt.label}`}
                    >
                      {opt.key === null && (
                        <X size={10} className="text-[var(--app-text-muted)]" />
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div className={sepCls} />

              {/* Clear Content / Formatting */}
              <button
                type="button"
                className={itemCls}
                onClick={() => {
                  clearSelectedCellsContent(editor)
                  close()
                }}
              >
                <span className="flex items-center gap-2">
                  <Eraser size={14} className="text-[var(--app-text-secondary)]" />
                  <span>Limpiar contenido</span>
                </span>
                <kbd className="text-[10px] font-mono text-[var(--app-text-muted)]">Del</kbd>
              </button>

              <button
                type="button"
                className={itemCls}
                onClick={() => {
                  clearSelectedCellsFormatting(editor)
                  close()
                }}
              >
                <span className="flex items-center gap-2">
                  <Broom size={14} className="text-[var(--app-text-secondary)]" />
                  <span>Limpiar formato</span>
                </span>
              </button>

              <div className={sepCls} />

              {/* Row Actions (shown in Row & Cell context) */}
              {(contextMenu.kind === 'row' || contextMenu.kind === 'cell') && (
                <>
                  <button
                    type="button"
                    className={itemCls}
                    onClick={() => {
                      insertTableRowAt(
                        editor,
                        contextMenu.kind === 'row' ? contextMenu.index : snapshot.activeRow,
                        'before'
                      )
                      close()
                    }}
                  >
                    <span className="flex items-center gap-2">
                      <RowsPlusTop size={14} className="text-[var(--app-text-secondary)]" />
                      <span>Insertar fila arriba</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className={itemCls}
                    onClick={() => {
                      insertTableRowAt(
                        editor,
                        contextMenu.kind === 'row' ? contextMenu.index : snapshot.activeRow,
                        'after'
                      )
                      close()
                    }}
                  >
                    <span className="flex items-center gap-2">
                      <RowsPlusBottom size={14} className="text-[var(--app-text-secondary)]" />
                      <span>Insertar fila abajo</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className={itemCls}
                    onClick={() => {
                      duplicateTableRow(
                        editor,
                        contextMenu.kind === 'row' ? contextMenu.index : snapshot.activeRow
                      )
                      close()
                    }}
                  >
                    <span className="flex items-center gap-2">
                      <Copy size={14} className="text-[var(--app-text-secondary)]" />
                      <span>Duplicar fila</span>
                    </span>
                  </button>
                  {contextMenu.kind === 'row' && (
                    <div className="flex items-center gap-1 px-1 py-0.5">
                      <button
                        type="button"
                        disabled={contextMenu.index === 0}
                        onClick={() => {
                          moveTableRow(editor, 'up', contextMenu.index)
                          close()
                        }}
                        className="flex-1 flex items-center justify-center gap-1 py-1 rounded-md text-[11px] text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text-primary)] disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowUp size={12} />
                        <span>Subir</span>
                      </button>
                      <button
                        type="button"
                        disabled={contextMenu.index >= snapshot.rowCount - 1}
                        onClick={() => {
                          moveTableRow(editor, 'down', contextMenu.index)
                          close()
                        }}
                        className="flex-1 flex items-center justify-center gap-1 py-1 rounded-md text-[11px] text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text-primary)] disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowDown size={12} />
                        <span>Bajar</span>
                      </button>
                    </div>
                  )}
                </>
              )}

              {/* Column Actions (shown in Col & Cell context) */}
              {(contextMenu.kind === 'col' || contextMenu.kind === 'cell') && (
                <>
                  {contextMenu.kind === 'cell' && <div className={sepCls} />}
                  <button
                    type="button"
                    className={itemCls}
                    onClick={() => {
                      insertTableColumnAt(
                        editor,
                        contextMenu.kind === 'col' ? contextMenu.index : snapshot.activeCol,
                        'before'
                      )
                      close()
                    }}
                  >
                    <span className="flex items-center gap-2">
                      <ColumnsPlusLeft size={14} className="text-[var(--app-text-secondary)]" />
                      <span>Insertar col. izquierda</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className={itemCls}
                    onClick={() => {
                      insertTableColumnAt(
                        editor,
                        contextMenu.kind === 'col' ? contextMenu.index : snapshot.activeCol,
                        'after'
                      )
                      close()
                    }}
                  >
                    <span className="flex items-center gap-2">
                      <ColumnsPlusRight size={14} className="text-[var(--app-text-secondary)]" />
                      <span>Insertar col. derecha</span>
                    </span>
                  </button>
                  {contextMenu.kind === 'col' && (
                    <>
                      <div className="flex items-center gap-1 px-1 py-0.5">
                        <button
                          type="button"
                          disabled={contextMenu.index === 0}
                          onClick={() => {
                            moveTableColumn(editor, 'left', contextMenu.index)
                            close()
                          }}
                          className="flex-1 flex items-center justify-center gap-1 py-1 rounded-md text-[11px] text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text-primary)] disabled:opacity-35 cursor-pointer"
                        >
                          <ArrowLeft size={12} />
                          <span>Mover izq.</span>
                        </button>
                        <button
                          type="button"
                          disabled={contextMenu.index >= snapshot.colCount - 1}
                          onClick={() => {
                            moveTableColumn(editor, 'right', contextMenu.index)
                            close()
                          }}
                          className="flex-1 flex items-center justify-center gap-1 py-1 rounded-md text-[11px] text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text-primary)] disabled:opacity-35 cursor-pointer"
                        >
                          <ArrowRight size={12} />
                          <span>Mover der.</span>
                        </button>
                      </div>
                      <button
                        type="button"
                        className={itemCls}
                        onClick={() => {
                          if (sortTableByColumn(editor, 'asc', contextMenu.index)) {
                            toast.success('Columna ordenada A → Z')
                          }
                          close()
                        }}
                      >
                        <span className="flex items-center gap-2">
                          <SortAscending size={14} className="text-[var(--app-text-secondary)]" />
                          <span>Ordenar A → Z</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        className={itemCls}
                        onClick={() => {
                          if (sortTableByColumn(editor, 'desc', contextMenu.index)) {
                            toast.success('Columna ordenada Z → A')
                          }
                          close()
                        }}
                      >
                        <span className="flex items-center gap-2">
                          <SortDescending size={14} className="text-[var(--app-text-secondary)]" />
                          <span>Ordenar Z → A</span>
                        </span>
                      </button>
                    </>
                  )}
                </>
              )}

              {/* Merge / Split */}
              {(canMerge || canSplit) && (
                <>
                  <div className={sepCls} />
                  {canMerge && (
                    <button
                      type="button"
                      className={itemCls}
                      onClick={() => {
                        editor.chain().focus().mergeCells().run()
                        close()
                      }}
                    >
                      <span className="flex items-center gap-2">
                        <GitMerge size={14} className="text-[var(--app-text-secondary)]" />
                        <span>Combinar celdas</span>
                      </span>
                    </button>
                  )}
                  {canSplit && (
                    <button
                      type="button"
                      className={itemCls}
                      onClick={() => {
                        editor.chain().focus().splitCell().run()
                        close()
                      }}
                    >
                      <span className="flex items-center gap-2">
                        <SplitHorizontal size={14} className="text-[var(--app-text-secondary)]" />
                        <span>Dividir celda</span>
                      </span>
                    </button>
                  )}
                </>
              )}

              <div className={sepCls} />

              {/* Destructive Row / Column Deletion */}
              {(contextMenu.kind === 'row' || contextMenu.kind === 'cell') && (
                <button
                  type="button"
                  className={dangerCls}
                  onClick={() => {
                    deleteTableRows(
                      editor,
                      contextMenu.kind === 'row' ? contextMenu.index : undefined
                    )
                    close()
                  }}
                >
                  <span className="flex items-center gap-2">
                    <Trash size={14} />
                    <span>
                      {selectedRowCount > 1
                        ? `Eliminar ${selectedRowCount} filas`
                        : 'Eliminar fila'}
                    </span>
                  </span>
                </button>
              )}

              {(contextMenu.kind === 'col' || contextMenu.kind === 'cell') && (
                <button
                  type="button"
                  className={dangerCls}
                  onClick={() => {
                    deleteTableColumns(
                      editor,
                      contextMenu.kind === 'col' ? contextMenu.index : undefined
                    )
                    close()
                  }}
                >
                  <span className="flex items-center gap-2">
                    <Trash size={14} />
                    <span>
                      {selectedColCount > 1
                        ? `Eliminar ${selectedColCount} columnas`
                        : 'Eliminar columna'}
                    </span>
                  </span>
                </button>
              )}
            </div>
          )
        })(),
        document.body
      )
    : null

  return (
    <>
      {chromeLayer}
      {menuPortal}
    </>
  )
}
