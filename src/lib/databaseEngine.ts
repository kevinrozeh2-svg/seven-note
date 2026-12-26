import type {
  NotionDatabaseColumn,
  NotionDatabaseColumnType,
  NotionDatabaseData,
  NotionDatabaseFilter,
  NotionDatabaseItem,
  NotionDatabaseSort,
  NotionDatabaseViewType
} from '../db'

export function getDefaultDatabaseData(initialView: NotionDatabaseViewType = 'table'): NotionDatabaseData {
  const today = new Date().toISOString().split('T')[0]
  const tomorrow = new Date(Date.now() + 86400000 * 2).toISOString().split('T')[0]
  const nextWeek = new Date(Date.now() + 86400000 * 6).toISOString().split('T')[0]

  return {
    enabled: true,
    activeView: initialView,
    views: [
      { id: 'v1', name: 'Tabla', type: 'table' },
      { id: 'v2', name: 'Tablero', type: 'board' },
      { id: 'v3', name: 'Lista', type: 'list' },
      { id: 'v4', name: 'Cronograma', type: 'timeline' },
      { id: 'v5', name: 'Calendario', type: 'calendar' },
      { id: 'v6', name: 'Galería', type: 'gallery' }
    ],
    columns: [
      { id: 'col_presupuesto', name: 'Presupuesto', type: 'currency', currency: '$' },
      { id: 'col_progreso', name: 'Avance', type: 'percent' },
      { id: 'col_ponderado', name: 'Valor ponderado', type: 'formula', formula: 'ROUND(presupuesto * avance / 100, 2)' },
      { id: 'col_enlace', name: 'Enlace', type: 'url' }
    ],
    filters: [],
    sortBy: null,
    items: [
      {
        id: 'db-1',
        title: 'Investigar requerimientos del proyecto',
        status: 'Completado',
        priority: 'Media',
        date: today,
        endDate: today,
        tags: ['Diseño', 'Docs'],
        assignee: 'Kevin',
        coverColor: 'from-slate-600 to-zinc-700',
        description: 'Recopilar especificaciones y necesidades clave del usuario.',
        customValues: { col_presupuesto: 1200, col_progreso: 100 }
      },
      {
        id: 'db-2',
        title: 'Crear vistas interactivas con propiedades dinámicas',
        status: 'En progreso',
        priority: 'Urgente',
        date: today,
        endDate: tomorrow,
        tags: ['Frontend', 'Vistas'],
        assignee: 'Kevin',
        coverColor: 'from-sky-600 to-indigo-700',
        description: 'Tabla, Tablero Kanban, Lista, Cronograma, Calendario y Galería.',
        customValues: { col_presupuesto: 2400, col_progreso: 65 }
      },
      {
        id: 'db-3',
        title: 'Revisión con el equipo y retroalimentación',
        status: 'En revisión',
        priority: 'Alta',
        date: tomorrow,
        endDate: nextWeek,
        tags: ['Equipo', 'Review'],
        assignee: 'Maikol',
        coverColor: 'from-emerald-600 to-teal-700',
        description: 'Validar componentes en dispositivos móviles y de escritorio.',
        customValues: { col_presupuesto: 900, col_progreso: 40 }
      },
      {
        id: 'db-4',
        title: 'Despliegue y documentación final',
        status: 'Sin empezar',
        priority: 'Baja',
        date: nextWeek,
        endDate: nextWeek,
        tags: ['Release'],
        assignee: 'Marcos',
        coverColor: 'from-amber-600 to-orange-700',
        description: 'Publicar actualización y escribir guía de usuario.',
        customValues: { col_presupuesto: 600, col_progreso: 0 }
      }
    ]
  }
}

export const COLUMN_TYPE_META: Record<
  NotionDatabaseColumnType,
  { label: string; shortLabel: string; isNumeric?: boolean }
> = {
  text: { label: 'Texto', shortLabel: 'Texto' },
  number: { label: 'Número', shortLabel: 'Núm', isNumeric: true },
  currency: { label: 'Moneda (USD)', shortLabel: 'USD', isNumeric: true },
  percent: { label: 'Porcentaje (%)', shortLabel: '%', isNumeric: true },
  select: { label: 'Selección', shortLabel: 'Select' },
  multi_select: { label: 'Multi-selección', shortLabel: 'Tags' },
  checkbox: { label: 'Casilla', shortLabel: 'Check' },
  date: { label: 'Fecha', shortLabel: 'Fecha' },
  url: { label: 'Enlace URL', shortLabel: 'URL' },
  person: { label: 'Responsable', shortLabel: 'Persona' },
  relation: { label: 'Relación (Nota / Campaña)', shortLabel: 'Relación' },
  formula: { label: 'Fórmula calculada', shortLabel: 'fx', isNumeric: true }
}

export function slugifyColumnKey(name: string): string {
  return (name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

function toNumeric(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0
  if (typeof val === 'boolean') return val ? 1 : 0
  if (typeof val === 'string') {
    const cleaned = val.replace(/[$,%\s,]/g, '').trim()
    if (!cleaned) return 0
    const parsed = Number(cleaned)
    return Number.isFinite(parsed) ? parsed : 0
  }
  return 0
}

/**
 * Safe recursive-descent formula evaluator (no eval, no new Function).
 * Supports arithmetic (+, -, *, /), comparisons (>, <, >=, <=, ==, !=),
 * parentheses, numeric literals, column references, and functions:
 * ROUND(x, decimals?), MIN(a, b, ...), MAX(a, b, ...), ABS(x), IF(cond, thenVal, elseVal).
 */
export function evaluateDatabaseFormula(
  expression: string,
  item: NotionDatabaseItem,
  columns: NotionDatabaseColumn[],
  visited = new Set<string>()
): number | string {
  const expr = (expression || '').trim()
  if (!expr) return ''

  // Build lookup dictionary of numeric variables from columns & built-in fields
  const vars = new Map<string, number>()
  vars.set('completed', item.completed || item.status === 'Completado' ? 1 : 0)
  for (const col of columns) {
    const raw =
      col.type === 'formula'
        ? visited.has(col.id)
          ? 0
          : evaluateDatabaseFormula(
              col.formula || '',
              item,
              columns,
              new Set([...visited, col.id])
            )
        : item.customValues?.[col.id]
    const num = toNumeric(raw)
    vars.set(col.id.toLowerCase(), num)
    const slug = slugifyColumnKey(col.name)
    if (slug) vars.set(slug, num)
  }

  type Token =
    | { type: 'num'; value: number }
    | { type: 'ident'; value: string }
    | { type: 'op'; value: string }
    | { type: 'paren'; value: '(' | ')' }
    | { type: 'comma' }

  const tokens: Token[] = []
  let i = 0
  while (i < expr.length) {
    const ch = expr[i]
    if (/\s/.test(ch)) {
      i++
      continue
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = ''
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        numStr += expr[i++]
      }
      const parsed = Number(numStr)
      if (!Number.isFinite(parsed)) return '#ERR'
      tokens.push({ type: 'num', value: parsed })
      continue
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let id = ''
      while (i < expr.length && /[a-zA-Z0-9_-]/.test(expr[i])) {
        id += expr[i++]
      }
      tokens.push({ type: 'ident', value: id })
      continue
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch })
      i++
      continue
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' })
      i++
      continue
    }
    const two = expr.slice(i, i + 2)
    if (two === '>=' || two === '<=' || two === '==' || two === '!=') {
      tokens.push({ type: 'op', value: two })
      i += 2
      continue
    }
    if ('+-*/><'.includes(ch)) {
      tokens.push({ type: 'op', value: ch })
      i++
      continue
    }
    return '#ERR'
  }

  let pos = 0
  const peek = () => tokens[pos]
  const consume = () => tokens[pos++]

  const parseComparison = (): number => {
    let left = parseAdditive()
    while (
      peek()?.type === 'op' &&
      ['>', '<', '>=', '<=', '==', '!='].includes((peek() as any).value)
    ) {
      const op = (consume() as any).value
      const right = parseAdditive()
      switch (op) {
        case '>':
          left = left > right ? 1 : 0
          break
        case '<':
          left = left < right ? 1 : 0
          break
        case '>=':
          left = left >= right ? 1 : 0
          break
        case '<=':
          left = left <= right ? 1 : 0
          break
        case '==':
          left = Math.abs(left - right) < 1e-9 ? 1 : 0
          break
        case '!=':
          left = Math.abs(left - right) >= 1e-9 ? 1 : 0
          break
      }
    }
    return left
  }

  const parseAdditive = (): number => {
    let left = parseMultiplicative()
    while (peek()?.type === 'op' && ((peek() as any).value === '+' || (peek() as any).value === '-')) {
      const op = (consume() as any).value
      const right = parseMultiplicative()
      left = op === '+' ? left + right : left - right
    }
    return left
  }

  const parseMultiplicative = (): number => {
    let left = parseUnary()
    while (peek()?.type === 'op' && ((peek() as any).value === '*' || (peek() as any).value === '/')) {
      const op = (consume() as any).value
      const right = parseUnary()
      if (op === '/') {
        left = right === 0 ? 0 : left / right
      } else {
        left = left * right
      }
    }
    return left
  }

  const parseUnary = (): number => {
    if (peek()?.type === 'op' && (peek() as any).value === '-') {
      consume()
      return -parseUnary()
    }
    if (peek()?.type === 'op' && (peek() as any).value === '+') {
      consume()
      return parseUnary()
    }
    return parsePrimary()
  }

  const parsePrimary = (): number => {
    const tok = peek()
    if (!tok) return 0
    if (tok.type === 'num') {
      consume()
      return tok.value
    }
    if (tok.type === 'paren' && tok.value === '(') {
      consume()
      const val = parseComparison()
      if (peek()?.type === 'paren' && (peek() as any).value === ')') consume()
      return val
    }
    if (tok.type === 'ident') {
      consume()
      const nameLower = tok.value.toLowerCase()
      if (peek()?.type === 'paren' && (peek() as any).value === '(') {
        consume()
        const args: number[] = []
        if (!(peek()?.type === 'paren' && (peek() as any).value === ')')) {
          args.push(parseComparison())
          while (peek()?.type === 'comma') {
            consume()
            args.push(parseComparison())
          }
        }
        if (peek()?.type === 'paren' && (peek() as any).value === ')') consume()
        switch (nameLower) {
          case 'round': {
            const decimals = args[1] ?? 0
            const factor = Math.pow(10, Math.max(0, Math.min(6, Math.floor(decimals))))
            return Math.round((args[0] ?? 0) * factor) / factor
          }
          case 'min':
            return args.length ? Math.min(...args) : 0
          case 'max':
            return args.length ? Math.max(...args) : 0
          case 'abs':
            return Math.abs(args[0] ?? 0)
          case 'if':
            return (args[0] ?? 0) !== 0 ? (args[1] ?? 0) : (args[2] ?? 0)
          default:
            return 0
        }
      }
      return vars.get(nameLower) ?? 0
    }
    return 0
  }

  try {
    const result = parseComparison()
    if (!Number.isFinite(result)) return '#ERR'
    return Math.round(result * 100) / 100
  } catch {
    return '#ERR'
  }
}

export function getDatabaseFieldValue(
  item: NotionDatabaseItem,
  field: string,
  columns: NotionDatabaseColumn[] = []
): any {
  switch (field) {
    case 'title':
      return item.title || ''
    case 'status':
      return item.status || ''
    case 'priority':
      return item.priority || ''
    case 'date':
      return item.date || ''
    case 'assignee':
      return item.assignee || ''
    case 'tags':
      return (item.tags || []).join(', ')
    default: {
      const col = columns.find((c) => c.id === field)
      if (col?.type === 'formula') {
        return evaluateDatabaseFormula(col.formula || '', item, columns, new Set([col.id]))
      }
      return item.customValues?.[field]
    }
  }
}

export function formatColumnValue(
  col: NotionDatabaseColumn,
  value: any
): string {
  if (value === null || value === undefined || value === '') return ''
  switch (col.type) {
    case 'currency': {
      const num = toNumeric(value)
      const sym = col.currency || '$'
      return `${sym}${num.toLocaleString('es-ES', { maximumFractionDigits: 2 })}`
    }
    case 'percent': {
      const num = toNumeric(value)
      return `${num.toLocaleString('es-ES', { maximumFractionDigits: 2 })}%`
    }
    case 'number':
    case 'formula': {
      if (typeof value === 'string' && value.startsWith('#')) return value
      const num = toNumeric(value)
      return num.toLocaleString('es-ES', { maximumFractionDigits: 2 })
    }
    case 'checkbox':
      return value ? 'Sí' : 'No'
    case 'multi_select':
      return Array.isArray(value) ? value.join(', ') : String(value)
    default:
      return String(value)
  }
}

export function filterAndSortDatabaseItems(
  items: NotionDatabaseItem[],
  options: {
    searchQuery?: string
    filters?: NotionDatabaseFilter[]
    sortBy?: NotionDatabaseSort | null
    columns?: NotionDatabaseColumn[]
  }
): NotionDatabaseItem[] {
  const columns = options.columns || []
  const q = (options.searchQuery || '').trim().toLowerCase()
  const filters = options.filters || []

  let result = items.filter((item) => {
    if (q) {
      const customSearch = columns
        .map((c) => String(getDatabaseFieldValue(item, c.id, columns) ?? ''))
        .join(' ')
      const haystack = [
        item.title,
        item.description || '',
        item.status || '',
        item.priority || '',
        item.assignee || '',
        (item.tags || []).join(' '),
        customSearch
      ]
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(q)) return false
    }

    for (const f of filters) {
      const raw = getDatabaseFieldValue(item, f.field, columns)
      const strVal = Array.isArray(raw) ? raw.join(', ').toLowerCase() : String(raw ?? '').toLowerCase()
      const cmp = (f.value || '').trim().toLowerCase()
      switch (f.operator) {
        case 'contains':
          if (cmp && !strVal.includes(cmp)) return false
          break
        case 'equals':
          if (strVal !== cmp) return false
          break
        case 'not_equals':
          if (strVal === cmp) return false
          break
        case 'gt':
          if (!(toNumeric(raw) > toNumeric(f.value))) return false
          break
        case 'lt':
          if (!(toNumeric(raw) < toNumeric(f.value))) return false
          break
        case 'is_empty':
          if (strVal.trim() !== '') return false
          break
        case 'is_not_empty':
          if (strVal.trim() === '') return false
          break
        case 'is_checked':
          if (!raw) return false
          break
      }
    }

    return true
  })

  if (options.sortBy?.field) {
    const { field, direction } = options.sortBy
    const mult = direction === 'desc' ? -1 : 1
    const col = columns.find((c) => c.id === field)
    const isNumeric = Boolean(col && COLUMN_TYPE_META[col.type]?.isNumeric)

    const PRIORITY_RANK: Record<string, number> = {
      Baja: 1,
      Media: 2,
      Alta: 3,
      Urgente: 4
    }

    result = [...result].sort((a, b) => {
      const va = getDatabaseFieldValue(a, field, columns)
      const vb = getDatabaseFieldValue(b, field, columns)
      if (field === 'priority') {
        return ((PRIORITY_RANK[String(va)] || 0) - (PRIORITY_RANK[String(vb)] || 0)) * mult
      }
      if (isNumeric) {
        return (toNumeric(va) - toNumeric(vb)) * mult
      }
      if (col?.type === 'checkbox') {
        return (Number(Boolean(va)) - Number(Boolean(vb))) * mult
      }
      return String(va ?? '').localeCompare(String(vb ?? ''), 'es', { numeric: true }) * mult
    })
  }

  return result
}

export function computeColumnSummary(
  items: NotionDatabaseItem[],
  col: NotionDatabaseColumn,
  columns: NotionDatabaseColumn[]
): { sum: number; avg: number; count: number } {
  const nums: number[] = []
  for (const item of items) {
    const val = getDatabaseFieldValue(item, col.id, columns)
    if (val !== undefined && val !== null && val !== '' && typeof val !== 'string' || (typeof val === 'string' && !val.startsWith('#') && val.trim() !== '')) {
      nums.push(toNumeric(val))
    }
  }
  const sum = nums.reduce((acc, n) => acc + n, 0)
  return {
    sum: Math.round(sum * 100) / 100,
    avg: nums.length ? Math.round((sum / nums.length) * 100) / 100 : 0,
    count: nums.length
  }
}
