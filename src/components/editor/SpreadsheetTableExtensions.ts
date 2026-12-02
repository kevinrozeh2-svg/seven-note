import { Table } from '@tiptap/extension-table'
import { TableCell } from '@tiptap/extension-table-cell'
import { TableHeader } from '@tiptap/extension-table-header'
import { Plugin, PluginKey, TextSelection, type EditorState } from '@tiptap/pm/state'
import {
  CellSelection,
  TableMap,
  addColumnAfter,
  addColumnBefore,
  addRowAfter,
  addRowBefore,
  deleteColumn,
  deleteRow
} from '@tiptap/pm/tables'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { Node as PMNode, Mark as PMMark } from '@tiptap/pm/model'
import type { Editor } from '@tiptap/react'
import {
  evaluateTableGrid,
  extractFormulaReferences,
  formatCalculatedValue,
  formatCellRef,
  parseNumericCellValue,
  type CellFormat,
  type FormulaErrorCode,
  type TableCellInput,
  type TableErrorEntry
} from '../../lib/tableFormulaEngine'

export const SPREADSHEET_PLUGIN_KEY = new PluginKey('sevenSpreadsheetTable')
export const SPREADSHEET_RECALC_META = 'sevenSpreadsheetRecalc'

export type CellBgKey =
  | 'neutral'
  | 'amber'
  | 'orange'
  | 'emerald'
  | 'sky'
  | 'indigo'
  | 'violet'
  | 'rose'
export type CellAlignKey = 'left' | 'center' | 'right'

export const CELL_BG_OPTIONS: Array<{
  key: CellBgKey | null
  label: string
  swatch: string
}> = [
  { key: null, label: 'Sin color', swatch: 'transparent' },
  { key: 'neutral', label: 'Grafito', swatch: 'rgba(148, 163, 184, 0.28)' },
  { key: 'amber', label: 'Ámbar', swatch: 'rgba(245, 158, 11, 0.30)' },
  { key: 'orange', label: 'Naranja', swatch: 'rgba(249, 115, 22, 0.28)' },
  { key: 'emerald', label: 'Esmeralda', swatch: 'rgba(16, 185, 129, 0.28)' },
  { key: 'sky', label: 'Cielo', swatch: 'rgba(56, 189, 248, 0.28)' },
  { key: 'indigo', label: 'Índigo', swatch: 'rgba(99, 102, 241, 0.30)' },
  { key: 'violet', label: 'Violeta', swatch: 'rgba(124, 58, 237, 0.30)' },
  { key: 'rose', label: 'Rosa', swatch: 'rgba(244, 63, 94, 0.28)' }
]

export interface TableCellCoords {
  pos: number
  node: PMNode
  row: number
  col: number
  colspan: number
  text: string
  formula: string | null
  cellFormat: CellFormat
  cellBg: CellBgKey | null
  cellAlign: CellAlignKey | null
  cellError: FormulaErrorCode | null
  cellErrorMsg: string | null
}

export interface SelectionStats {
  cellCount: number
  nonEmptyCount: number
  numericCount: number
  sum: number
  avg: number
  min: number
  max: number
  currencySymbol: string | null
  isPercent: boolean
}

export interface ActiveTableSnapshot {
  tablePos: number
  rowCount: number
  colCount: number
  showCoords: boolean
  activeRow: number
  activeCol: number
  activeCellPos: number
  activeCellRef: string
  selectionRangeRef: string
  selectedCellCount: number
  selectedRowStart: number
  selectedRowEnd: number
  selectedColStart: number
  selectedColEnd: number
  isMultiCellSelection: boolean
  isFullRowSelected: boolean
  isFullColSelected: boolean
  isWholeTableSelected: boolean
  selectionStats: SelectionStats | null
  activeFormula: string | null
  activeText: string
  activeFormat: CellFormat
  activeBg: CellBgKey | null
  activeAlign: CellAlignKey | null
  activeError: FormulaErrorCode | null
  activeErrorMsg: string | null
  hasHeaderRow: boolean
  errors: TableErrorEntry[]
  formulaCount: number
}

// ============================================================================
// Shared Cell Attributes for TableCell & TableHeader
// ============================================================================

const spreadsheetCellAttributes = {
  formula: {
    default: null as string | null,
    parseHTML: (el: HTMLElement) => el.getAttribute('data-formula') || null,
    renderHTML: (attrs: Record<string, any>) =>
      attrs.formula ? { 'data-formula': attrs.formula } : {}
  },
  cellFormat: {
    default: 'auto' as CellFormat,
    parseHTML: (el: HTMLElement) => (el.getAttribute('data-format') as CellFormat) || 'auto',
    renderHTML: (attrs: Record<string, any>) =>
      attrs.cellFormat && attrs.cellFormat !== 'auto' ? { 'data-format': attrs.cellFormat } : {}
  },
  cellBg: {
    default: null as CellBgKey | null,
    parseHTML: (el: HTMLElement) => (el.getAttribute('data-bg') as CellBgKey) || null,
    renderHTML: (attrs: Record<string, any>) => (attrs.cellBg ? { 'data-bg': attrs.cellBg } : {})
  },
  cellAlign: {
    default: null as CellAlignKey | null,
    parseHTML: (el: HTMLElement) => (el.getAttribute('data-align') as CellAlignKey) || null,
    renderHTML: (attrs: Record<string, any>) =>
      attrs.cellAlign ? { 'data-align': attrs.cellAlign } : {}
  },
  cellError: {
    default: null as FormulaErrorCode | null,
    parseHTML: (el: HTMLElement) => (el.getAttribute('data-error') as FormulaErrorCode) || null,
    renderHTML: (attrs: Record<string, any>) =>
      attrs.cellError ? { 'data-error': attrs.cellError } : {}
  },
  cellErrorMsg: {
    default: null as string | null,
    parseHTML: (el: HTMLElement) => el.getAttribute('data-error-msg') || null,
    renderHTML: (attrs: Record<string, any>) =>
      attrs.cellErrorMsg ? { 'data-error-msg': attrs.cellErrorMsg } : {}
  }
}

export const SpreadsheetTableCell = TableCell.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...spreadsheetCellAttributes
    }
  }
})

export const SpreadsheetTableHeader = TableHeader.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...spreadsheetCellAttributes
    }
  }
})

// ============================================================================
// Table Structure & Selection Extraction Helpers
// ============================================================================

function getCellText(cellNode: PMNode): string {
  return cellNode.textBetween(0, cellNode.content.size, '\n').trim()
}

function getFirstTextMarks(cellNode: PMNode): readonly PMMark[] {
  let found: readonly PMMark[] = []
  cellNode.descendants((node) => {
    if (found.length > 0) return false
    if (node.isText && node.marks.length > 0) {
      found = node.marks
      return false
    }
    return true
  })
  return found
}

function extractTableCells(tableNode: PMNode, tablePos: number): {
  rows: TableCellCoords[][]
  flat: TableCellCoords[]
  rowCount: number
  colCount: number
} {
  const rows: TableCellCoords[][] = []
  const flat: TableCellCoords[] = []
  let maxCols = 0

  let rowOffset = tablePos + 1
  for (let r = 0; r < tableNode.childCount; r++) {
    const rowNode = tableNode.child(r)
    const rowCells: TableCellCoords[] = []
    let colCursor = 0
    let cellOffset = rowOffset + 1

    for (let i = 0; i < rowNode.childCount; i++) {
      const cellNode = rowNode.child(i)
      const colspan = Math.max(1, Number(cellNode.attrs.colspan) || 1)
      const item: TableCellCoords = {
        pos: cellOffset,
        node: cellNode,
        row: r,
        col: colCursor,
        colspan,
        text: getCellText(cellNode),
        formula: cellNode.attrs.formula || null,
        cellFormat: (cellNode.attrs.cellFormat as CellFormat) || 'auto',
        cellBg: (cellNode.attrs.cellBg as CellBgKey) || null,
        cellAlign: (cellNode.attrs.cellAlign as CellAlignKey) || null,
        cellError: (cellNode.attrs.cellError as FormulaErrorCode) || null,
        cellErrorMsg: cellNode.attrs.cellErrorMsg || null
      }
      rowCells.push(item)
      flat.push(item)
      colCursor += colspan
      cellOffset += cellNode.nodeSize
    }

    if (colCursor > maxCols) maxCols = colCursor
    rows.push(rowCells)
    rowOffset += rowNode.nodeSize
  }

  return { rows, flat, rowCount: rows.length, colCount: maxCols }
}

function buildGridForEvaluation(
  rows: TableCellCoords[][],
  colCount: number
): { grid: TableCellInput[][]; cellMap: Map<string, TableCellCoords> } {
  const grid: TableCellInput[][] = []
  const cellMap = new Map<string, TableCellCoords>()

  for (let r = 0; r < rows.length; r++) {
    const rowInputs: TableCellInput[] = Array.from({ length: colCount }, () => ({
      text: '',
      formula: null,
      format: 'auto'
    }))
    for (const cell of rows[r]) {
      rowInputs[cell.col] = {
        text: cell.text,
        formula: cell.formula,
        format: cell.cellFormat
      }
      cellMap.set(`${r}:${cell.col}`, cell)
    }
    grid.push(rowInputs)
  }

  return { grid, cellMap }
}

export function findEnclosingTableAndCell(
  doc: PMNode,
  pos: number
): { tablePos: number; tableNode: PMNode; cellPos: number; cellNode: PMNode } | null {
  try {
    const clampedPos = Math.max(0, Math.min(pos, doc.content.size))
    const $pos = doc.resolve(clampedPos)
    let tablePos = -1
    let tableNode: PMNode | null = null
    let cellPos = -1
    let cellNode: PMNode | null = null

    for (let d = $pos.depth; d >= 0; d--) {
      const node = $pos.node(d)
      if (cellPos === -1 && (node.type.name === 'tableCell' || node.type.name === 'tableHeader')) {
        cellPos = $pos.before(d)
        cellNode = node
      }
      if (node.type.name === 'table') {
        tablePos = $pos.before(d)
        tableNode = node
        break
      }
    }

    if (tablePos !== -1 && tableNode && cellPos !== -1 && cellNode) {
      return { tablePos, tableNode, cellPos, cellNode }
    }
  } catch {
    // Invalid position
  }
  return null
}

function getActiveAnchorPos(state: EditorState): number {
  if (state.selection instanceof CellSelection) {
    return state.selection.$anchorCell.pos + 1
  }
  return state.selection.from
}

interface ResolvedTableSelection {
  tablePos: number
  tableNode: PMNode
  anchorCellPos: number
  anchorCell: TableCellCoords
  selectedCells: TableCellCoords[]
  rowStart: number
  rowEnd: number
  colStart: number
  colEnd: number
  rowCount: number
  colCount: number
  isMultiCell: boolean
  isFullRow: boolean
  isFullCol: boolean
  isWholeTable: boolean
}

function resolveTableSelection(state: EditorState): ResolvedTableSelection | null {
  const anchorProbe = getActiveAnchorPos(state)
  const active = findEnclosingTableAndCell(state.doc, anchorProbe)
  if (!active) return null

  const { flat, rowCount, colCount } = extractTableCells(active.tableNode, active.tablePos)
  const byPos = new Map<number, TableCellCoords>()
  for (const c of flat) byPos.set(c.pos, c)

  const anchorCell = byPos.get(active.cellPos)
  if (!anchorCell) return null

  if (state.selection instanceof CellSelection) {
    const selectedCells: TableCellCoords[] = []
    state.selection.forEachCell((_node, pos) => {
      const found = byPos.get(pos)
      if (found) selectedCells.push(found)
    })

    if (selectedCells.length > 0) {
      let rowStart = Infinity
      let rowEnd = -1
      let colStart = Infinity
      let colEnd = -1

      for (const c of selectedCells) {
        if (c.row < rowStart) rowStart = c.row
        if (c.row > rowEnd) rowEnd = c.row
        if (c.col < colStart) colStart = c.col
        const endC = c.col + c.colspan - 1
        if (endC > colEnd) colEnd = endC
      }

      const isFullRow = colStart === 0 && colEnd >= colCount - 1
      const isFullCol = rowStart === 0 && rowEnd >= rowCount - 1
      const isWholeTable = isFullRow && isFullCol

      return {
        tablePos: active.tablePos,
        tableNode: active.tableNode,
        anchorCellPos: anchorCell.pos,
        anchorCell,
        selectedCells,
        rowStart,
        rowEnd,
        colStart,
        colEnd,
        rowCount,
        colCount,
        isMultiCell: selectedCells.length > 1 || isFullRow || isFullCol,
        isFullRow,
        isFullCol,
        isWholeTable
      }
    }
  }

  return {
    tablePos: active.tablePos,
    tableNode: active.tableNode,
    anchorCellPos: anchorCell.pos,
    anchorCell,
    selectedCells: [anchorCell],
    rowStart: anchorCell.row,
    rowEnd: anchorCell.row,
    colStart: anchorCell.col,
    colEnd: anchorCell.col + anchorCell.colspan - 1,
    rowCount,
    colCount,
    isMultiCell: false,
    isFullRow: false,
    isFullCol: false,
    isWholeTable: false
  }
}

function computeSelectionStats(cells: TableCellCoords[]): SelectionStats | null {
  if (cells.length < 2) return null

  let nonEmptyCount = 0
  let numericCount = 0
  let sum = 0
  let min = Infinity
  let max = -Infinity
  let currencySymbol: string | null = null
  let percentCount = 0

  for (const c of cells) {
    if (c.text.length > 0) nonEmptyCount++
    if (c.cellError) continue
    const parsed = parseNumericCellValue(c.text)
    if (parsed.kind === 'number') {
      numericCount++
      sum += parsed.value
      if (parsed.value < min) min = parsed.value
      if (parsed.value > max) max = parsed.value
      if (parsed.currencySymbol && !currencySymbol) currencySymbol = parsed.currencySymbol
      if (parsed.isPercent || c.cellFormat === 'percent') percentCount++
    }
  }

  return {
    cellCount: cells.length,
    nonEmptyCount,
    numericCount,
    sum,
    avg: numericCount > 0 ? sum / numericCount : 0,
    min: numericCount > 0 ? min : 0,
    max: numericCount > 0 ? max : 0,
    currencySymbol,
    isPercent: numericCount > 0 && percentCount === numericCount
  }
}

/**
 * Checks if the cursor is inside a list item within a table cell (so Enter behaves as list split).
 */
function isInsideListInCell(state: EditorState): boolean {
  const { $from } = state.selection
  for (let d = $from.depth; d >= 0; d--) {
    const name = $from.node(d).type.name
    if (name === 'tableCell' || name === 'tableHeader') return false
    if (name === 'listItem' || name === 'taskItem') return true
  }
  return false
}

// ============================================================================
// SpreadsheetTable Extension (ProseMirror Plugin for Live Formulas + Excel UX)
// ============================================================================

export const SpreadsheetTable = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      showCoords: {
        default: true,
        parseHTML: (el: HTMLElement) => el.getAttribute('data-show-coords') !== 'false',
        renderHTML: (attrs: Record<string, any>) =>
          attrs.showCoords === false ? { 'data-show-coords': 'false' } : {}
      }
    }
  },

  addProseMirrorPlugins() {
    const parentPlugins = this.parent?.() ?? []

    const spreadsheetPlugin = new Plugin({
      key: SPREADSHEET_PLUGIN_KEY,

      props: {
        decorations(state) {
          const decorations: Decoration[] = []
          const sel = resolveTableSelection(state)
          let activeFormulaRefs = new Set<string>()
          const selectedPosSet = new Set<number>(sel ? sel.selectedCells.map((c) => c.pos) : [])

          state.doc.descendants((node, pos) => {
            if (node.type.name !== 'table') return true

            const isActiveTable = sel?.tablePos === pos
            const showCoords = isActiveTable && node.attrs.showCoords !== false
            const { rows, flat } = extractTableCells(node, pos)

            if (showCoords) {
              decorations.push(
                Decoration.node(pos, pos + node.nodeSize, {
                  class: 'sn-table-coords-active'
                })
              )
            }

            if (isActiveTable && sel) {
              const activeCell = sel.anchorCell
              const formulaSource =
                activeCell?.formula ||
                (activeCell?.text.startsWith('=') ? activeCell.text : null)
              if (formulaSource) {
                const refs = extractFormulaReferences(formulaSource, rows.length, 100)
                activeFormulaRefs = new Set(refs.map((r) => `${r.row}:${r.col}`))
              }
            }

            for (const cell of flat) {
              const attrs: Record<string, string> = {}
              const classes: string[] = []

              if (showCoords) {
                attrs['data-cell-ref'] = formatCellRef(cell.col, cell.row)
              }

              // Tabular numerals for numbers & formulas
              if (cell.formula || (cell.text && parseNumericCellValue(cell.text).kind === 'number')) {
                classes.push('sn-cell-numeric')
              }

              if (isActiveTable && sel) {
                const isAnchor = cell.pos === sel.anchorCellPos
                if (isAnchor && !sel.isMultiCell) {
                  classes.push('sn-cell-active')
                }

                // Crisp outer perimeter border around any multi-cell / row / col selection
                if (sel.isMultiCell && selectedPosSet.has(cell.pos)) {
                  classes.push('sn-sel-cell')
                  if (cell.row === sel.rowStart) classes.push('sn-sel-top')
                  if (cell.row === sel.rowEnd) classes.push('sn-sel-bottom')
                  if (cell.col === sel.colStart) classes.push('sn-sel-left')
                  if (cell.col + cell.colspan - 1 >= sel.colEnd) classes.push('sn-sel-right')
                  if (isAnchor) classes.push('sn-sel-anchor')
                }

                if (activeFormulaRefs.has(`${cell.row}:${cell.col}`)) {
                  classes.push('sn-cell-ref-highlight')
                }
              }

              if (cell.formula) {
                classes.push('sn-cell-formula')
                if (!cell.cellError) {
                  attrs['title'] = `Fórmula: ${cell.formula}`
                }
              }

              if (cell.cellError) {
                classes.push('sn-cell-error')
                attrs['title'] = `${cell.cellError} — ${cell.cellErrorMsg || 'Error de cálculo'}`
              }

              if (classes.length > 0) {
                attrs.class = classes.join(' ')
              }

              if (Object.keys(attrs).length > 0) {
                decorations.push(
                  Decoration.node(cell.pos, cell.pos + cell.node.nodeSize, attrs)
                )
              }
            }

            return false // don't descend into nested tables
          })

          return DecorationSet.create(state.doc, decorations)
        },

        handleKeyDown(view, event) {
          const { state } = view
          const sel = resolveTableSelection(state)
          if (!sel) return false

          const isMod = event.ctrlKey || event.metaKey

          // 1. Delete / Backspace on CellSelection -> clear content AND strip formulas cleanly
          if (
            state.selection instanceof CellSelection &&
            (event.key === 'Delete' || event.key === 'Backspace') &&
            !isMod
          ) {
            event.preventDefault()
            const tr = state.tr
            const cellPositions: number[] = []
            state.selection.forEachCell((_node, pos) => cellPositions.push(pos))
            const anchorPos = state.selection.$anchorCell.pos
            const headPos = state.selection.$headCell.pos

            // Process in descending order so positions stay valid
            cellPositions.sort((a, b) => b - a)
            const paragraphType = state.schema.nodes.paragraph

            for (const pos of cellPositions) {
              const cellNode = tr.doc.nodeAt(pos)
              if (!cellNode) continue
              const emptyPara = paragraphType.create()
              tr.replaceWith(pos + 1, pos + cellNode.nodeSize - 1, emptyPara)
              const updatedNode = tr.doc.nodeAt(pos)
              if (updatedNode) {
                tr.setNodeMarkup(pos, undefined, {
                  ...updatedNode.attrs,
                  formula: null,
                  cellError: null,
                  cellErrorMsg: null
                })
              }
            }

            // Preserve the CellSelection after clearing (Excel behavior)
            try {
              const mappedAnchor = tr.mapping.map(anchorPos)
              const mappedHead = tr.mapping.map(headPos)
              tr.setSelection(CellSelection.create(tr.doc, mappedAnchor, mappedHead))
            } catch {
              // Fallback to anchor text selection
            }

            view.dispatch(tr)
            return true
          }

          // 2. Ctrl+Backspace or Ctrl+- when full row(s) or full column(s) selected -> delete rows/cols
          if (
            state.selection instanceof CellSelection &&
            isMod &&
            (event.key === 'Backspace' || event.key === '-')
          ) {
            if (sel.isFullRow && !sel.isFullCol) {
              event.preventDefault()
              return deleteRow(state, view.dispatch)
            }
            if (sel.isFullCol && !sel.isFullRow) {
              event.preventDefault()
              return deleteColumn(state, view.dispatch)
            }
          }

          // 3. Escape collapses multi-cell selection back to anchor cell
          if (event.key === 'Escape' && state.selection instanceof CellSelection) {
            event.preventDefault()
            const tr = state.tr.setSelection(
              TextSelection.near(state.doc.resolve(sel.anchorCellPos + 1))
            )
            view.dispatch(tr)
            return true
          }

          // 4. Smart Ctrl+A inside a table: cell text -> whole table -> whole document
          if (isMod && event.key.toLowerCase() === 'a' && !event.shiftKey && !event.altKey) {
            if (state.selection instanceof CellSelection) {
              if (sel.isWholeTable) {
                // Already whole table selected -> let browser/ProseMirror select whole doc
                return false
              }
              event.preventDefault()
              const map = TableMap.get(sel.tableNode)
              const tableStart = sel.tablePos + 1
              const firstPos = tableStart + map.map[0]
              const lastPos = tableStart + map.map[map.height * map.width - 1]
              view.dispatch(state.tr.setSelection(CellSelection.create(state.doc, firstPos, lastPos)))
              return true
            }

            const cellStart = sel.anchorCellPos + 1
            const cellEnd = sel.anchorCellPos + sel.anchorCell.node.nodeSize - 1
            const isAllCellTextSelected =
              state.selection.from <= cellStart + 1 && state.selection.to >= cellEnd - 1

            if (sel.anchorCell.text.length > 0 && !isAllCellTextSelected) {
              event.preventDefault()
              const tr = state.tr.setSelection(TextSelection.create(state.doc, cellStart + 1, cellEnd - 1))
              view.dispatch(tr)
              return true
            }

            // Second press (or empty cell): select whole table
            event.preventDefault()
            const map = TableMap.get(sel.tableNode)
            const tableStart = sel.tablePos + 1
            const firstPos = tableStart + map.map[0]
            const lastPos = tableStart + map.map[map.height * map.width - 1]
            view.dispatch(state.tr.setSelection(CellSelection.create(state.doc, firstPos, lastPos)))
            return true
          }

          // 5. Delete/Backspace on single formula cell when all text is selected -> also clear formula attr
          if (
            !(state.selection instanceof CellSelection) &&
            (event.key === 'Delete' || event.key === 'Backspace') &&
            sel.anchorCell.formula
          ) {
            const cellStart = sel.anchorCellPos + 1
            const cellEnd = sel.anchorCellPos + sel.anchorCell.node.nodeSize - 1
            const selectsAll =
              state.selection.from <= cellStart + 1 && state.selection.to >= cellEnd - 1
            if (selectsAll) {
              event.preventDefault()
              const tr = state.tr
              tr.replaceWith(cellStart, cellEnd, state.schema.nodes.paragraph.create())
              tr.setNodeMarkup(sel.anchorCellPos, undefined, {
                ...sel.anchorCell.node.attrs,
                formula: null,
                cellError: null,
                cellErrorMsg: null
              })
              tr.setSelection(TextSelection.near(tr.doc.resolve(sel.anchorCellPos + 1)))
              view.dispatch(tr)
              return true
            }
          }

          // 6. Enter inside a table cell: commit formula or move down like Excel
          //    (Shift+Enter or Alt+Enter inserts a line break inside the cell)
          if (event.key === 'Enter' && !event.shiftKey && !event.altKey && !isMod) {
            if (isInsideListInCell(state)) return false

            // If in CellSelection, collapse and move to the cell below anchor
            if (state.selection instanceof CellSelection) {
              event.preventDefault()
              const { rows } = extractTableCells(sel.tableNode, sel.tablePos)
              const nextRow = Math.min(sel.anchorCell.row + 1, rows.length - 1)
              const target =
                rows[nextRow]?.find((c) => c.col === sel.anchorCell.col) || rows[nextRow]?.[0]
              if (target) {
                view.dispatch(
                  state.tr.setSelection(TextSelection.near(state.doc.resolve(target.pos + 1)))
                )
              }
              return true
            }

            const rawText = sel.anchorCell.text
            if (rawText.startsWith('=') && rawText.length > 1) {
              event.preventDefault()
              const tr = state.tr.setNodeMarkup(sel.anchorCellPos, undefined, {
                ...sel.anchorCell.node.attrs,
                formula: rawText
              })
              view.dispatch(tr)
            } else {
              event.preventDefault()
            }

            // Move to the cell below in the same column
            const afterSel = resolveTableSelection(view.state)
            if (afterSel) {
              const { rows } = extractTableCells(afterSel.tableNode, afterSel.tablePos)
              const curRow = afterSel.anchorCell.row
              const curCol = afterSel.anchorCell.col

              if (curRow + 1 < rows.length) {
                const targetCell =
                  rows[curRow + 1].find((c) => c.col === curCol) || rows[curRow + 1][0]
                if (targetCell) {
                  view.dispatch(
                    view.state.tr.setSelection(
                      TextSelection.near(view.state.doc.resolve(targetCell.pos + 1))
                    )
                  )
                }
              } else {
                // On the last row: if the row has any content, append a new row below and focus same col!
                const lastRowHasContent = rows[curRow]?.some((c) => c.text.length > 0)
                if (lastRowHasContent) {
                  addRowAfter(view.state, view.dispatch)
                  const nextSel = resolveTableSelection(view.state)
                  if (nextSel) {
                    const updated = extractTableCells(nextSel.tableNode, nextSel.tablePos)
                    const targetCell =
                      updated.rows[curRow + 1]?.find((c) => c.col === curCol) ||
                      updated.rows[curRow + 1]?.[0]
                    if (targetCell) {
                      view.dispatch(
                        view.state.tr.setSelection(
                          TextSelection.near(view.state.doc.resolve(targetCell.pos + 1))
                        )
                      )
                    }
                  }
                }
              }
            }
            return true
          }

          return false
        }
      },

      appendTransaction(transactions, oldState, newState) {
        if (transactions.some((t) => t.getMeta(SPREADSHEET_RECALC_META))) {
          return null
        }

        const docChanged = transactions.some((t) => t.docChanged)
        const oldActive = findEnclosingTableAndCell(oldState.doc, getActiveAnchorPos(oldState))
        const newActive = findEnclosingTableAndCell(newState.doc, getActiveAnchorPos(newState))
        const leftCell =
          oldActive && (!newActive || oldActive.cellPos !== newActive.cellPos)

        if (!docChanged && !leftCell) {
          return null
        }

        let tr = newState.tr
        let modified = false

        // 1. If the user left a cell whose raw text starts with '=', promote it to a formula!
        if (leftCell && oldActive) {
          let mappedPos = oldActive.cellPos
          for (const t of transactions) {
            mappedPos = t.mapping.map(mappedPos)
          }
          const cellStillHere = findEnclosingTableAndCell(
            newState.doc,
            Math.min(mappedPos + 1, newState.doc.content.size)
          )
          if (cellStillHere && cellStillHere.cellPos === mappedPos) {
            const rawText = getCellText(cellStillHere.cellNode)
            if (
              rawText.startsWith('=') &&
              rawText.length > 1 &&
              cellStillHere.cellNode.attrs.formula !== rawText
            ) {
              tr.setNodeMarkup(cellStillHere.cellPos, undefined, {
                ...cellStillHere.cellNode.attrs,
                formula: rawText
              })
              modified = true
            }
          }
        }

        // 2. If user manually typed plain text (not starting with '=') inside a cell that previously had a formula,
        // clear the stale formula attribute so it behaves just like Excel.
        if (docChanged && newActive) {
          const curCell = newActive.cellNode
          if (curCell.attrs.formula) {
            const oldCellText = oldActive ? getCellText(oldActive.cellNode) : null
            const newCellText = getCellText(curCell)
            const formulaAttrChanged =
              oldActive && oldActive.cellNode.attrs.formula !== curCell.attrs.formula

            if (!formulaAttrChanged && oldActive && oldCellText !== newCellText) {
              tr.setNodeMarkup(newActive.cellPos, undefined, {
                ...curCell.attrs,
                formula: null,
                cellError: null,
                cellErrorMsg: null
              })
              modified = true
            }
          }
        }

        // 3. Re-evaluate every table that has at least one formula cell (or error cell to clear)
        const docToEval = modified ? tr.doc : newState.doc
        const updates: Array<{
          cellPos: number
          cellNode: PMNode
          newText: string
          errorCode: FormulaErrorCode | null
          errorMessage: string | null
        }> = []

        docToEval.descendants((node, pos) => {
          if (node.type.name !== 'table') return true

          const { rows, flat, colCount } = extractTableCells(node, pos)
          const hasAnyFormulaOrError = flat.some((c) => Boolean(c.formula) || Boolean(c.cellError))
          if (!hasAnyFormulaOrError) return false

          const { grid, cellMap } = buildGridForEvaluation(rows, colCount)
          const result = evaluateTableGrid(grid)

          for (let r = 0; r < result.cells.length; r++) {
            for (let c = 0; c < result.cells[r].length; c++) {
              const evalCell = result.cells[r][c]
              const cellCoords = cellMap.get(`${r}:${c}`)
              if (!cellCoords) continue

              if (!evalCell.isFormula) {
                if (cellCoords.cellError || cellCoords.cellErrorMsg) {
                  updates.push({
                    cellPos: cellCoords.pos,
                    cellNode: cellCoords.node,
                    newText: cellCoords.text,
                    errorCode: null,
                    errorMessage: null
                  })
                }
                continue
              }

              const needsTextUpdate = cellCoords.text !== evalCell.displayText
              const needsErrorUpdate =
                cellCoords.cellError !== evalCell.errorCode ||
                cellCoords.cellErrorMsg !== evalCell.errorMessage

              if (needsTextUpdate || needsErrorUpdate) {
                updates.push({
                  cellPos: cellCoords.pos,
                  cellNode: cellCoords.node,
                  newText: evalCell.displayText,
                  errorCode: evalCell.errorCode,
                  errorMessage: evalCell.errorMessage
                })
              }
            }
          }

          return false
        })

        if (updates.length === 0 && !modified) {
          return null
        }

        updates.sort((a, b) => b.cellPos - a.cellPos)
        const schema = newState.schema

        for (const upd of updates) {
          const currentNode = tr.doc.nodeAt(upd.cellPos)
          if (!currentNode) continue

          const currentText = getCellText(currentNode)
          if (currentText !== upd.newText) {
            const marks = getFirstTextMarks(currentNode)
            const paragraphType = schema.nodes.paragraph
            const textNode = upd.newText ? schema.text(upd.newText, marks) : null
            const newParagraph = paragraphType.create(null, textNode ? [textNode] : [])
            const contentStart = upd.cellPos + 1
            const contentEnd = upd.cellPos + currentNode.nodeSize - 1
            tr.replaceWith(contentStart, contentEnd, newParagraph)
          }

          const updatedNode = tr.doc.nodeAt(upd.cellPos)
          if (
            updatedNode &&
            (updatedNode.attrs.cellError !== upd.errorCode ||
              updatedNode.attrs.cellErrorMsg !== upd.errorMessage)
          ) {
            tr.setNodeMarkup(upd.cellPos, undefined, {
              ...updatedNode.attrs,
              cellError: upd.errorCode,
              cellErrorMsg: upd.errorMessage
            })
          }
          modified = true
        }

        if (!modified) return null

        tr.setMeta(SPREADSHEET_RECALC_META, true)
        tr.setMeta('addToHistory', false)
        return tr
      }
    })

    return [...parentPlugins, spreadsheetPlugin]
  }
})

// ============================================================================
// High-Level Table Inspection & Manipulation Commands
// ============================================================================

export function getActiveTableSnapshot(editor: Editor | null): ActiveTableSnapshot | null {
  if (!editor || !editor.isActive('table')) return null

  const sel = resolveTableSelection(editor.state)
  if (!sel) return null

  const { rows, flat, rowCount, colCount } = extractTableCells(sel.tableNode, sel.tablePos)
  const { grid } = buildGridForEvaluation(rows, colCount)
  const evalResult = evaluateTableGrid(grid)

  const hasHeaderRow =
    rows.length > 0 && rows[0].every((c) => c.node.type.name === 'tableHeader')

  const formulaCount = flat.filter((c) => Boolean(c.formula)).length
  const activeCell = sel.anchorCell
  const activeCellRef = formatCellRef(activeCell.col, activeCell.row)

  const rangeStartRef = formatCellRef(sel.colStart, sel.rowStart)
  const rangeEndRef = formatCellRef(sel.colEnd, sel.rowEnd)
  const selectionRangeRef =
    sel.isMultiCell && rangeStartRef !== rangeEndRef
      ? `${rangeStartRef}:${rangeEndRef}`
      : activeCellRef

  const selectionStats = computeSelectionStats(sel.selectedCells)

  return {
    tablePos: sel.tablePos,
    rowCount,
    colCount,
    showCoords: sel.tableNode.attrs.showCoords !== false,
    activeRow: activeCell.row,
    activeCol: activeCell.col,
    activeCellPos: activeCell.pos,
    activeCellRef,
    selectionRangeRef,
    selectedCellCount: sel.selectedCells.length,
    selectedRowStart: sel.rowStart,
    selectedRowEnd: sel.rowEnd,
    selectedColStart: sel.colStart,
    selectedColEnd: sel.colEnd,
    isMultiCellSelection: sel.isMultiCell,
    isFullRowSelected: sel.isFullRow,
    isFullColSelected: sel.isFullCol,
    isWholeTableSelected: sel.isWholeTable,
    selectionStats,
    activeFormula: activeCell.formula,
    activeText: activeCell.text,
    activeFormat: activeCell.cellFormat,
    activeBg: activeCell.cellBg,
    activeAlign: activeCell.cellAlign,
    activeError: activeCell.cellError,
    activeErrorMsg: activeCell.cellErrorMsg,
    hasHeaderRow,
    errors: evalResult.errors,
    formulaCount
  }
}

// ============================================================================
// Excel-Style Row / Column / Table Selection Commands
// ============================================================================

export function selectTableRow(
  editor: Editor,
  rowIndex: number,
  extendFromRow?: number
): boolean {
  const sel = resolveTableSelection(editor.state)
  if (!sel) return false

  const map = TableMap.get(sel.tableNode)
  const r1 = Math.max(0, Math.min(extendFromRow ?? rowIndex, map.height - 1))
  const r2 = Math.max(0, Math.min(rowIndex, map.height - 1))
  const startR = Math.min(r1, r2)
  const endR = Math.max(r1, r2)

  const tableStart = sel.tablePos + 1
  const anchorPos = tableStart + map.map[startR * map.width]
  const headPos = tableStart + map.map[endR * map.width + (map.width - 1)]

  const tr = editor.state.tr.setSelection(CellSelection.create(editor.state.doc, anchorPos, headPos))
  editor.view.dispatch(tr)
  editor.commands.focus()
  return true
}

export function selectTableColumn(
  editor: Editor,
  colIndex: number,
  extendFromCol?: number
): boolean {
  const sel = resolveTableSelection(editor.state)
  if (!sel) return false

  const map = TableMap.get(sel.tableNode)
  const c1 = Math.max(0, Math.min(extendFromCol ?? colIndex, map.width - 1))
  const c2 = Math.max(0, Math.min(colIndex, map.width - 1))
  const startC = Math.min(c1, c2)
  const endC = Math.max(c1, c2)

  const tableStart = sel.tablePos + 1
  const anchorPos = tableStart + map.map[startC]
  const headPos = tableStart + map.map[(map.height - 1) * map.width + endC]

  const tr = editor.state.tr.setSelection(CellSelection.create(editor.state.doc, anchorPos, headPos))
  editor.view.dispatch(tr)
  editor.commands.focus()
  return true
}

export function selectWholeTable(editor: Editor): boolean {
  const sel = resolveTableSelection(editor.state)
  if (!sel) return false

  const map = TableMap.get(sel.tableNode)
  const tableStart = sel.tablePos + 1
  const anchorPos = tableStart + map.map[0]
  const headPos = tableStart + map.map[map.height * map.width - 1]

  const tr = editor.state.tr.setSelection(CellSelection.create(editor.state.doc, anchorPos, headPos))
  editor.view.dispatch(tr)
  editor.commands.focus()
  return true
}

/**
 * Clears text content AND formulas/errors of all currently selected cells (or active cell).
 */
export function clearSelectedCellsContent(editor: Editor): boolean {
  const sel = resolveTableSelection(editor.state)
  if (!sel) return false

  const { state, view } = editor
  const tr = state.tr
  const paragraphType = state.schema.nodes.paragraph

  const targets = [...sel.selectedCells].sort((a, b) => b.pos - a.pos)
  const cellSel = state.selection instanceof CellSelection ? state.selection : null
  const anchorCellPos = cellSel ? cellSel.$anchorCell.pos : sel.anchorCellPos
  const headCellPos = cellSel ? cellSel.$headCell.pos : sel.anchorCellPos

  for (const cell of targets) {
    const currentNode = tr.doc.nodeAt(cell.pos)
    if (!currentNode) continue
    tr.replaceWith(cell.pos + 1, cell.pos + currentNode.nodeSize - 1, paragraphType.create())
    const updatedNode = tr.doc.nodeAt(cell.pos)
    if (updatedNode) {
      tr.setNodeMarkup(cell.pos, undefined, {
        ...updatedNode.attrs,
        formula: null,
        cellError: null,
        cellErrorMsg: null
      })
    }
  }

  if (cellSel) {
    try {
      tr.setSelection(
        CellSelection.create(tr.doc, tr.mapping.map(anchorCellPos), tr.mapping.map(headCellPos))
      )
    } catch {
      // Fallback
    }
  } else {
    tr.setSelection(TextSelection.near(tr.doc.resolve(tr.mapping.map(anchorCellPos) + 1)))
  }

  view.dispatch(tr)
  editor.commands.focus()
  return true
}

/**
 * Clears visual formatting (background tint, alignment, number format) across all selected cells.
 */
export function clearSelectedCellsFormatting(editor: Editor): boolean {
  const sel = resolveTableSelection(editor.state)
  if (!sel) return false

  const { state, view } = editor
  const tr = state.tr

  for (const cell of sel.selectedCells) {
    const currentNode = tr.doc.nodeAt(cell.pos)
    if (!currentNode) continue
    tr.setNodeMarkup(cell.pos, undefined, {
      ...currentNode.attrs,
      cellFormat: 'auto',
      cellBg: null,
      cellAlign: null
    })
  }

  view.dispatch(tr)
  editor.commands.focus()
  return true
}

// ============================================================================
// Direct Row & Column Insert / Delete / Move Helpers
// ============================================================================

export function insertTableRowAt(
  editor: Editor,
  rowIndex: number,
  position: 'before' | 'after'
): boolean {
  if (!focusTableCell(editor, rowIndex, 0)) return false
  const cmd = position === 'before' ? addRowBefore : addRowAfter
  const ok = cmd(editor.state, editor.view.dispatch)
  if (ok) {
    const targetRow = position === 'before' ? rowIndex : rowIndex + 1
    focusTableCell(editor, targetRow, 0)
  }
  return ok
}

export function insertTableColumnAt(
  editor: Editor,
  colIndex: number,
  position: 'before' | 'after'
): boolean {
  if (!focusTableCell(editor, 0, colIndex)) return false
  const cmd = position === 'before' ? addColumnBefore : addColumnAfter
  const ok = cmd(editor.state, editor.view.dispatch)
  if (ok) {
    const targetCol = position === 'before' ? colIndex : colIndex + 1
    focusTableCell(editor, 0, targetCol)
  }
  return ok
}

export function deleteTableRows(editor: Editor, rowIndex?: number): boolean {
  const sel = resolveTableSelection(editor.state)
  if (!sel) return false

  // If targeting a specific row outside the current multi-row selection, focus that row first
  if (
    typeof rowIndex === 'number' &&
    !(sel.isMultiCell && rowIndex >= sel.rowStart && rowIndex <= sel.rowEnd)
  ) {
    focusTableCell(editor, rowIndex, 0)
  }

  const afterSel = resolveTableSelection(editor.state)
  if (!afterSel) return false

  const rowsToDelete = afterSel.rowEnd - afterSel.rowStart + 1
  if (rowsToDelete >= afterSel.rowCount) {
    return editor.chain().focus().deleteTable().run()
  }

  return deleteRow(editor.state, editor.view.dispatch)
}

export function deleteTableColumns(editor: Editor, colIndex?: number): boolean {
  const sel = resolveTableSelection(editor.state)
  if (!sel) return false

  if (
    typeof colIndex === 'number' &&
    !(sel.isMultiCell && colIndex >= sel.colStart && colIndex <= sel.colEnd)
  ) {
    focusTableCell(editor, 0, colIndex)
  }

  const afterSel = resolveTableSelection(editor.state)
  if (!afterSel) return false

  const colsToDelete = afterSel.colEnd - afterSel.colStart + 1
  if (colsToDelete >= afterSel.colCount) {
    return editor.chain().focus().deleteTable().run()
  }

  return deleteColumn(editor.state, editor.view.dispatch)
}

// ============================================================================
// Cell Value, Formula & Batch Attribute Updates
// ============================================================================

export function applyCellFormulaOrValue(editor: Editor, input: string): boolean {
  const active = findEnclosingTableAndCell(editor.state.doc, getActiveAnchorPos(editor.state))
  if (!active) return false

  const trimmed = input.trim()
  const { state, view } = editor
  const tr = state.tr

  if (trimmed.startsWith('=') && trimmed.length > 1) {
    tr.setNodeMarkup(active.cellPos, undefined, {
      ...active.cellNode.attrs,
      formula: trimmed
    })
    view.dispatch(tr)
    return true
  }

  const marks = getFirstTextMarks(active.cellNode)
  const paragraph = state.schema.nodes.paragraph.create(
    null,
    input ? [state.schema.text(input, marks)] : []
  )
  tr.replaceWith(active.cellPos + 1, active.cellPos + active.cellNode.nodeSize - 1, paragraph)
  tr.setNodeMarkup(active.cellPos, undefined, {
    ...active.cellNode.attrs,
    formula: null,
    cellError: null,
    cellErrorMsg: null
  })
  view.dispatch(tr)
  return true
}

/**
 * Updates cellFormat / cellBg / cellAlign across ALL selected cells in a CellSelection
 * (or the single active cell), preserving selection and reformatting numeric text immediately.
 */
export function updateActiveCellAttrs(
  editor: Editor,
  attrs: Partial<{
    cellFormat: CellFormat
    cellBg: CellBgKey | null
    cellAlign: CellAlignKey | null
  }>
): boolean {
  const sel = resolveTableSelection(editor.state)
  if (!sel) return false

  const { state, view } = editor
  const tr = state.tr
  const cellSel = state.selection instanceof CellSelection ? state.selection : null
  const anchorCellPos = cellSel ? cellSel.$anchorCell.pos : sel.anchorCellPos
  const headCellPos = cellSel ? cellSel.$headCell.pos : sel.anchorCellPos

  // Process in descending position order so text replacements never invalidate earlier positions
  const targets = [...sel.selectedCells].sort((a, b) => b.pos - a.pos)

  for (const cell of targets) {
    const currentNode = tr.doc.nodeAt(cell.pos)
    if (!currentNode) continue
    const hasFormula = Boolean(currentNode.attrs.formula)

    if (attrs.cellFormat && !hasFormula) {
      const rawText = getCellText(currentNode)
      const parsed = parseNumericCellValue(rawText)
      if (parsed.kind === 'number') {
        let formatted: string | null = null
        if (attrs.cellFormat === 'percent') {
          const pctRatio = parsed.isPercent
            ? parsed.value
            : Math.abs(parsed.value) >= 1
              ? parsed.value / 100
              : parsed.value
          formatted = formatCalculatedValue(pctRatio, 'percent')
        } else if (attrs.cellFormat === 'currency') {
          const val = parsed.isPercent ? parsed.value * 100 : parsed.value
          formatted = formatCalculatedValue(val, 'currency', parsed.currencySymbol || '$')
        } else if (attrs.cellFormat === 'number') {
          const val = parsed.isPercent ? parsed.value * 100 : parsed.value
          formatted = formatCalculatedValue(val, 'number')
        }

        if (formatted !== null && formatted !== rawText) {
          const marks = getFirstTextMarks(currentNode)
          const paragraph = state.schema.nodes.paragraph.create(
            null,
            [state.schema.text(formatted, marks)]
          )
          tr.replaceWith(cell.pos + 1, cell.pos + currentNode.nodeSize - 1, paragraph)
        }
      }
    }

    const updatedNode = tr.doc.nodeAt(cell.pos)
    if (updatedNode) {
      tr.setNodeMarkup(cell.pos, undefined, {
        ...updatedNode.attrs,
        ...attrs
      })
    }
  }

  if (cellSel) {
    try {
      tr.setSelection(
        CellSelection.create(tr.doc, tr.mapping.map(anchorCellPos), tr.mapping.map(headCellPos))
      )
    } catch {
      // Fallback
    }
  }

  view.dispatch(tr)
  return true
}

export function toggleTableCoords(editor: Editor): boolean {
  const active = findEnclosingTableAndCell(editor.state.doc, getActiveAnchorPos(editor.state))
  if (!active) return false

  const current = active.tableNode.attrs.showCoords !== false
  const tr = editor.state.tr.setNodeMarkup(active.tablePos, undefined, {
    ...active.tableNode.attrs,
    showCoords: !current
  })
  editor.view.dispatch(tr)
  return true
}

/**
 * Applies a background tint (or clears it with null) to an entire row
 * or all rows spanned by the current selection.
 */
export function applyRowBg(
  editor: Editor,
  cellBg: CellBgKey | null,
  explicitRowIndex?: number
): boolean {
  const sel = resolveTableSelection(editor.state)
  if (!sel) return false

  const { rows } = extractTableCells(sel.tableNode, sel.tablePos)
  const useSelectionRange =
    typeof explicitRowIndex !== 'number' ||
    (sel.isMultiCell && explicitRowIndex >= sel.rowStart && explicitRowIndex <= sel.rowEnd)

  const startRow = useSelectionRange ? sel.rowStart : explicitRowIndex
  const endRow = useSelectionRange ? sel.rowEnd : explicitRowIndex

  const { state, view } = editor
  const tr = state.tr
  let changed = false

  for (let r = startRow; r <= endRow; r++) {
    const rowCells = rows[r]
    if (!rowCells) continue
    for (const cell of rowCells) {
      const node = tr.doc.nodeAt(cell.pos)
      if (!node) continue
      tr.setNodeMarkup(cell.pos, undefined, {
        ...node.attrs,
        cellBg
      })
      changed = true
    }
  }

  if (changed) view.dispatch(tr)
  return changed
}

/**
 * Applies a background tint (or clears it with null) to an entire column
 * or all columns spanned by the current selection.
 */
export function applyColumnBg(
  editor: Editor,
  cellBg: CellBgKey | null,
  explicitColIndex?: number
): boolean {
  const sel = resolveTableSelection(editor.state)
  if (!sel) return false

  const { flat } = extractTableCells(sel.tableNode, sel.tablePos)
  const useSelectionRange =
    typeof explicitColIndex !== 'number' ||
    (sel.isMultiCell && explicitColIndex >= sel.colStart && explicitColIndex <= sel.colEnd)

  const startCol = useSelectionRange ? sel.colStart : explicitColIndex
  const endCol = useSelectionRange ? sel.colEnd : explicitColIndex

  const { state, view } = editor
  const tr = state.tr
  let changed = false

  for (const cell of flat) {
    const cellEndCol = cell.col + cell.colspan - 1
    if (cellEndCol >= startCol && cell.col <= endCol) {
      const node = tr.doc.nodeAt(cell.pos)
      if (!node) continue
      tr.setNodeMarkup(cell.pos, undefined, {
        ...node.attrs,
        cellBg
      })
      changed = true
    }
  }

  if (changed) view.dispatch(tr)
  return changed
}

export function focusTableCell(editor: Editor, targetRow: number, targetCol: number): boolean {
  const active = findEnclosingTableAndCell(editor.state.doc, getActiveAnchorPos(editor.state))
  if (!active) return false

  const { rows } = extractTableCells(active.tableNode, active.tablePos)
  const clampedRow = Math.max(0, Math.min(targetRow, rows.length - 1))
  const rowCells = rows[clampedRow]
  if (!rowCells) return false

  const cell = rowCells.find((c) => c.col === targetCol) || rowCells[0]
  if (!cell) return false

  const tr = editor.state.tr.setSelection(
    TextSelection.near(editor.state.doc.resolve(cell.pos + 1))
  )
  editor.view.dispatch(tr)
  editor.commands.focus()
  return true
}

/**
 * Inserts a quick formula (SUM, AVERAGE, PRODUCT, MIN, MAX) into the active cell
 * by automatically detecting the contiguous numeric range above (or to the left).
 */
export function insertQuickFormula(
  editor: Editor,
  fnName: 'SUM' | 'AVERAGE' | 'PRODUCT' | 'MIN' | 'MAX'
): string | null {
  const active = findEnclosingTableAndCell(editor.state.doc, getActiveAnchorPos(editor.state))
  if (!active) return null

  const { rows } = extractTableCells(active.tableNode, active.tablePos)
  const curCell = rows.flat().find((c) => c.pos === active.cellPos)
  if (!curCell) return null

  const aboveRows: number[] = []
  for (let r = curCell.row - 1; r >= 0; r--) {
    const candidate = rows[r]?.find((c) => c.col === curCell.col)
    if (!candidate) break
    if (candidate.node.type.name === 'tableHeader') break
    const parsed = parseNumericCellValue(candidate.text)
    if (parsed.kind === 'number' || candidate.formula) {
      aboveRows.unshift(r)
    } else if (aboveRows.length > 0) {
      break
    }
  }

  let rangeStr: string | null = null
  if (aboveRows.length > 0) {
    const startRef = formatCellRef(curCell.col, aboveRows[0])
    const endRef = formatCellRef(curCell.col, aboveRows[aboveRows.length - 1])
    rangeStr = startRef === endRef ? startRef : `${startRef}:${endRef}`
  } else {
    const leftCols: number[] = []
    for (let c = curCell.col - 1; c >= 0; c--) {
      const candidate = rows[curCell.row]?.find((x) => x.col === c)
      if (!candidate) break
      const parsed = parseNumericCellValue(candidate.text)
      if (parsed.kind === 'number' || candidate.formula) {
        leftCols.unshift(c)
      } else if (leftCols.length > 0) {
        break
      }
    }
    if (leftCols.length > 0) {
      const startRef = formatCellRef(leftCols[0], curCell.row)
      const endRef = formatCellRef(leftCols[leftCols.length - 1], curCell.row)
      rangeStr = startRef === endRef ? startRef : `${startRef}:${endRef}`
    }
  }

  const formula = rangeStr ? `=${fnName}(${rangeStr})` : `=${fnName}(A1:A2)`
  applyCellFormulaOrValue(editor, formula)
  return formula
}

/**
 * Appends a "Total" row at the bottom of the active table and populates
 * =SUM(...) formulas automatically for every numeric/percentage column.
 */
export function addAutoTotalRow(editor: Editor): boolean {
  const active = findEnclosingTableAndCell(editor.state.doc, getActiveAnchorPos(editor.state))
  if (!active) return false

  const { rows, rowCount, colCount } = extractTableCells(active.tableNode, active.tablePos)
  if (rowCount === 0 || colCount === 0) return false

  const hasHeader = rows[0].every((c) => c.node.type.name === 'tableHeader')
  const dataStartRow = hasHeader ? 1 : 0
  const dataEndRow = rowCount - 1

  const schema = editor.state.schema
  const boldMark = schema.marks.bold?.create()
  const newCells: PMNode[] = []

  for (let c = 0; c < colCount; c++) {
    let numericCount = 0
    let percentCount = 0
    let firstNumRow = -1
    let lastNumRow = -1

    for (let r = dataStartRow; r <= dataEndRow; r++) {
      const cell = rows[r]?.find((x) => x.col === c)
      if (!cell) continue
      const parsed = parseNumericCellValue(cell.text)
      if (parsed.kind === 'number' || cell.formula) {
        numericCount++
        if (parsed.isPercent || cell.cellFormat === 'percent') percentCount++
        if (firstNumRow === -1) firstNumRow = r
        lastNumRow = r
      }
    }

    const headerText = (rows[0]?.find((x) => x.col === c)?.text || '').trim().toLowerCase()
    const isPercentCol =
      percentCount > 0 ||
      headerText === '%' ||
      headerText.includes('%') ||
      headerText.includes('porcentaje')

    if (c === 0 && numericCount === 0) {
      const textNode = schema.text('Total', boldMark ? [boldMark] : [])
      const para = schema.nodes.paragraph.create(null, [textNode])
      newCells.push(schema.nodes.tableCell.create({ cellBg: 'neutral' }, [para]))
    } else if (numericCount > 0 && firstNumRow !== -1) {
      const startRef = formatCellRef(c, firstNumRow)
      const endRef = formatCellRef(c, lastNumRow)
      const formula = `=SUM(${startRef}:${endRef})`
      const textNode = schema.text('0', boldMark ? [boldMark] : [])
      const para = schema.nodes.paragraph.create(null, [textNode])
      newCells.push(
        schema.nodes.tableCell.create(
          { formula, cellBg: 'neutral', ...(isPercentCol ? { cellFormat: 'percent' } : {}) },
          [para]
        )
      )
    } else {
      const para = schema.nodes.paragraph.create()
      newCells.push(schema.nodes.tableCell.create({ cellBg: 'neutral' }, [para]))
    }
  }

  const newRow = schema.nodes.tableRow.create(null, newCells)
  const insertPos = active.tablePos + active.tableNode.nodeSize - 1
  const tr = editor.state.tr.insert(insertPos, newRow)
  editor.view.dispatch(tr)
  return true
}

/**
 * Moves the currently selected row (or specified rowIndex) up or down within the table.
 */
export function moveTableRow(
  editor: Editor,
  direction: 'up' | 'down',
  explicitRowIndex?: number
): boolean {
  const sel = resolveTableSelection(editor.state)
  if (!sel) return false

  const tableNode = sel.tableNode
  const rowIdx = typeof explicitRowIndex === 'number' ? explicitRowIndex : sel.anchorCell.row
  const targetIdx = direction === 'up' ? rowIdx - 1 : rowIdx + 1
  if (targetIdx < 0 || targetIdx >= tableNode.childCount) return false

  const rowNodes: PMNode[] = []
  for (let r = 0; r < tableNode.childCount; r++) {
    rowNodes.push(tableNode.child(r))
  }
  const [moved] = rowNodes.splice(rowIdx, 1)
  rowNodes.splice(targetIdx, 0, moved)

  const newTable = tableNode.type.create(tableNode.attrs, rowNodes)
  const tr = editor.state.tr.replaceWith(
    sel.tablePos,
    sel.tablePos + tableNode.nodeSize,
    newTable
  )
  editor.view.dispatch(tr)

  if (sel.isFullRow) {
    selectTableRow(editor, targetIdx)
  } else {
    focusTableCell(editor, targetIdx, sel.anchorCell.col)
  }
  return true
}

/**
 * Duplicates the currently selected row (or specified rowIndex) directly below it.
 */
export function duplicateTableRow(editor: Editor, explicitRowIndex?: number): boolean {
  const sel = resolveTableSelection(editor.state)
  if (!sel) return false

  const tableNode = sel.tableNode
  const rowIdx = typeof explicitRowIndex === 'number' ? explicitRowIndex : sel.anchorCell.row

  const rowNodes: PMNode[] = []
  for (let r = 0; r < tableNode.childCount; r++) {
    rowNodes.push(tableNode.child(r))
    if (r === rowIdx) {
      const srcRow = tableNode.child(r)
      const clonedCells: PMNode[] = []
      for (let i = 0; i < srcRow.childCount; i++) {
        const cell = srcRow.child(i)
        const targetType =
          cell.type.name === 'tableHeader'
            ? editor.state.schema.nodes.tableCell
            : cell.type
        clonedCells.push(targetType.create(cell.attrs, cell.content))
      }
      rowNodes.push(srcRow.type.create(srcRow.attrs, clonedCells))
    }
  }

  const newTable = tableNode.type.create(tableNode.attrs, rowNodes)
  const tr = editor.state.tr.replaceWith(
    sel.tablePos,
    sel.tablePos + tableNode.nodeSize,
    newTable
  )
  editor.view.dispatch(tr)
  focusTableCell(editor, rowIdx + 1, sel.anchorCell.col)
  return true
}

/**
 * Moves the currently selected column (or specified colIndex) left or right.
 */
export function moveTableColumn(
  editor: Editor,
  direction: 'left' | 'right',
  explicitColIndex?: number
): boolean {
  const sel = resolveTableSelection(editor.state)
  if (!sel) return false

  const tableNode = sel.tableNode
  const { colCount } = extractTableCells(tableNode, sel.tablePos)
  const colIdx = typeof explicitColIndex === 'number' ? explicitColIndex : sel.anchorCell.col
  const targetIdx = direction === 'left' ? colIdx - 1 : colIdx + 1
  if (targetIdx < 0 || targetIdx >= colCount) return false

  for (let r = 0; r < tableNode.childCount; r++) {
    const rowNode = tableNode.child(r)
    if (rowNode.childCount !== colCount) return false
  }

  const newRows: PMNode[] = []
  for (let r = 0; r < tableNode.childCount; r++) {
    const rowNode = tableNode.child(r)
    const cells: PMNode[] = []
    for (let c = 0; c < rowNode.childCount; c++) {
      cells.push(rowNode.child(c))
    }
    const [moved] = cells.splice(colIdx, 1)
    cells.splice(targetIdx, 0, moved)
    newRows.push(rowNode.type.create(rowNode.attrs, cells))
  }

  const newTable = tableNode.type.create(tableNode.attrs, newRows)
  const tr = editor.state.tr.replaceWith(
    sel.tablePos,
    sel.tablePos + tableNode.nodeSize,
    newTable
  )
  editor.view.dispatch(tr)

  if (sel.isFullCol) {
    selectTableColumn(editor, targetIdx)
  } else {
    focusTableCell(editor, sel.anchorCell.row, targetIdx)
  }
  return true
}

/**
 * Sorts table body rows by the currently selected column (or explicitColIndex).
 * Automatically preserves the header row at top and any "Total" summary row at bottom.
 */
export function sortTableByColumn(
  editor: Editor,
  direction: 'asc' | 'desc',
  explicitColIndex?: number
): boolean {
  const sel = resolveTableSelection(editor.state)
  if (!sel) return false

  const tableNode = sel.tableNode
  const { rows } = extractTableCells(tableNode, sel.tablePos)
  const colIdx = typeof explicitColIndex === 'number' ? explicitColIndex : sel.anchorCell.col
  const totalRows = tableNode.childCount
  if (totalRows <= 1) return false

  const hasHeader = rows[0].every((c) => c.node.type.name === 'tableHeader')
  const startIdx = hasHeader ? 1 : 0

  const lastRowFirstText = (rows[totalRows - 1]?.[0]?.text || '').toLowerCase()
  const lastRowHasSum = rows[totalRows - 1]?.some((c) =>
    /^=(sum|suma|total)/i.test(c.formula || '')
  )
  const keepLastPinned =
    totalRows - startIdx > 1 && (lastRowFirstText.startsWith('total') || lastRowHasSum)
  const endIdx = keepLastPinned ? totalRows - 1 : totalRows

  const sortable = []
  for (let r = startIdx; r < endIdx; r++) {
    const cell = rows[r]?.find((c) => c.col === colIdx)
    const text = cell?.text || ''
    const parsed = parseNumericCellValue(text)
    sortable.push({
      rowNode: tableNode.child(r),
      text,
      isNum: parsed.kind === 'number',
      numVal: parsed.value
    })
  }

  sortable.sort((a, b) => {
    let cmp = 0
    if (a.isNum && b.isNum) {
      cmp = a.numVal - b.numVal
    } else {
      cmp = a.text.localeCompare(b.text, 'es', { numeric: true, sensitivity: 'base' })
    }
    return direction === 'asc' ? cmp : -cmp
  })

  const newRows: PMNode[] = []
  if (hasHeader) newRows.push(tableNode.child(0))
  for (const item of sortable) newRows.push(item.rowNode)
  if (keepLastPinned) newRows.push(tableNode.child(totalRows - 1))

  const newTable = tableNode.type.create(tableNode.attrs, newRows)
  const tr = editor.state.tr.replaceWith(
    sel.tablePos,
    sel.tablePos + tableNode.nodeSize,
    newTable
  )
  editor.view.dispatch(tr)
  return true
}
