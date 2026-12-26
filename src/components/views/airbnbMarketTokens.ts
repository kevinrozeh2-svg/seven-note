export type SemanticTone = 'success' | 'accent' | 'warning' | 'danger' | 'neutral'

export const PANEL_CLASS =
  'rounded-[10px] border border-[var(--app-border)] bg-[var(--app-bg-secondary)]'

export const TABLE_HEAD_CELL_CLASS =
  'py-2.5 px-3 text-left text-[12px] font-medium text-[var(--app-text-secondary)] border-b border-[var(--app-border)] bg-[var(--app-bg-tertiary)]/75 whitespace-nowrap'

export const TABLE_CELL_CLASS =
  'py-3 px-3 text-[13px] leading-5 border-b border-[var(--app-border)] align-top'

export function semanticToneTextClass(tone: SemanticTone): string {
  switch (tone) {
    case 'success':
      return 'text-emerald-700 dark:text-emerald-400'
    case 'accent':
      return 'text-[var(--app-accent)]'
    case 'warning':
      return 'text-amber-700 dark:text-amber-400'
    case 'danger':
      return 'text-rose-700 dark:text-rose-400'
    default:
      return 'text-[var(--app-text-secondary)]'
  }
}

export function semanticToneBadgeClass(tone: SemanticTone): string {
  switch (tone) {
    case 'success':
      return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20'
    case 'accent':
      return 'bg-[var(--app-accent-soft)] text-[var(--app-accent)] border-[var(--app-accent)]/25'
    case 'warning':
      return 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/25'
    case 'danger':
      return 'bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-500/25'
    default:
      return 'bg-[var(--app-bg-tertiary)] text-[var(--app-text-secondary)] border-[var(--app-border)]'
  }
}
