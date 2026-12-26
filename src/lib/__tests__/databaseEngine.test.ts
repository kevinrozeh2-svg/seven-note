import { describe, it, expect } from 'vitest'
import {
  evaluateDatabaseFormula,
  filterAndSortDatabaseItems,
  computeColumnSummary,
  formatColumnValue,
  slugifyColumnKey
} from '../databaseEngine'
import type { NotionDatabaseColumn, NotionDatabaseItem } from '../../db'

const COLUMNS: NotionDatabaseColumn[] = [
  { id: 'col_adr', name: 'Tarifa ADR', type: 'currency', currency: '$' },
  { id: 'col_occ', name: 'Ocupacion', type: 'percent' },
  { id: 'col_rev', name: 'Ingreso Mensual', type: 'formula', formula: 'ROUND(tarifa_adr * 30 * ocupacion / 100, 2)' },
  { id: 'col_tier', name: 'Nivel', type: 'formula', formula: 'IF(ingreso_mensual >= 2000, 1, 0)' }
]

const ITEMS: NotionDatabaseItem[] = [
  {
    id: '1',
    title: 'Villa Miramar Solar',
    status: 'En progreso',
    priority: 'Urgente',
    date: '2026-12-20',
    assignee: 'Kevin',
    customValues: { col_adr: 180, col_occ: 55 }
  },
  {
    id: '2',
    title: 'Apto Vedado 23',
    status: 'Completado',
    priority: 'Media',
    date: '2026-12-10',
    assignee: 'Maikol',
    customValues: { col_adr: 85, col_occ: 60 }
  },
  {
    id: '3',
    title: 'Casa Varadero Playa',
    status: 'Sin empezar',
    priority: 'Alta',
    date: '2026-12-28',
    assignee: 'Marcos',
    customValues: { col_adr: 240, col_occ: 40 }
  }
]

describe('databaseEngine', () => {
  it('slugifies accented column names cleanly', () => {
    expect(slugifyColumnKey('Tarifa ADR ($)')).toBe('tarifa_adr')
    expect(slugifyColumnKey('Ocupación Mensual')).toBe('ocupacion_mensual')
  })

  it('evaluates nested formulas, functions, and operator precedence safely', () => {
    const rev1 = evaluateDatabaseFormula(COLUMNS[2].formula!, ITEMS[0], COLUMNS)
    expect(rev1).toBe(2970) // 180 * 30 * 0.55

    const tier1 = evaluateDatabaseFormula(COLUMNS[3].formula!, ITEMS[0], COLUMNS)
    expect(tier1).toBe(1)

    const tier2 = evaluateDatabaseFormula(COLUMNS[3].formula!, ITEMS[1], COLUMNS)
    expect(tier2).toBe(0) // 85 * 30 * 0.60 = 1530 < 2000
  })

  it('handles division by zero and circular formula references without throwing', () => {
    expect(evaluateDatabaseFormula('100 / 0', ITEMS[0], COLUMNS)).toBe(0)
    const circular: NotionDatabaseColumn[] = [
      { id: 'a', name: 'A', type: 'formula', formula: 'b + 1' },
      { id: 'b', name: 'B', type: 'formula', formula: 'a + 1' }
    ]
    expect(evaluateDatabaseFormula('a + 1', ITEMS[0], circular)).toBeTypeOf('number')
  })

  it('filters by built-in and numeric custom columns and sorts accurately', () => {
    const filtered = filterAndSortDatabaseItems(ITEMS, {
      columns: COLUMNS,
      filters: [{ id: 'f1', field: 'col_adr', operator: 'gt', value: '100' }],
      sortBy: { field: 'col_rev', direction: 'desc' }
    })
    expect(filtered.map((i) => i.id)).toEqual(['1', '3'])
  })

  it('computes column summaries (sum, avg, count) over formula and currency columns', () => {
    const adrSummary = computeColumnSummary(ITEMS, COLUMNS[0], COLUMNS)
    expect(adrSummary.sum).toBe(505)
    expect(adrSummary.count).toBe(3)

    const revSummary = computeColumnSummary(ITEMS, COLUMNS[2], COLUMNS)
    expect(revSummary.sum).toBe(7380) // 2970 + 1530 + 2880
  })

  it('formats currency and percentage column values', () => {
    expect(formatColumnValue(COLUMNS[0], 250)).toContain('$')
    expect(formatColumnValue(COLUMNS[1], 45)).toBe('45%')
  })
})
