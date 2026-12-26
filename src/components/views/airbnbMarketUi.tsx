import React, { useRef } from 'react'
import { CaretDown, CaretUp, CaretUpDown } from '@phosphor-icons/react'
import { semanticToneBadgeClass, type SemanticTone } from './airbnbMarketTokens'

export function StatusTag({
  tone = 'neutral',
  children,
  className = ''
}: {
  tone?: SemanticTone
  children: React.ReactNode
  className?: string
}) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11.5px] font-medium leading-4 whitespace-nowrap ${semanticToneBadgeClass(tone)} ${className}`}
    >
      {children}
    </span>
  )
}

export function SortCaret({ active, asc }: { active: boolean; asc: boolean }) {
  if (!active) {
    return <CaretUpDown size={12} className="opacity-40 shrink-0" aria-hidden="true" />
  }
  return asc ? (
    <CaretUp size={12} className="text-[var(--app-accent)] shrink-0" aria-hidden="true" />
  ) : (
    <CaretDown size={12} className="text-[var(--app-accent)] shrink-0" aria-hidden="true" />
  )
}

export function DataTableRegion({
  label,
  children,
  className = ''
}: {
  label: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className={`overflow-x-auto rounded-[10px] border border-[var(--app-border)] bg-[var(--app-bg-primary)] focus-visible:outline-2 focus-visible:outline-[var(--app-accent)] focus-visible:outline-offset-2 ${className}`}
    >
      {children}
    </div>
  )
}

export interface TabOption<T extends string> {
  value: T
  label: string
  count?: number
}

export function UnderlineTabs<T extends string>({
  ariaLabel,
  value,
  options,
  onChange,
  className = ''
}: {
  ariaLabel: string
  value: T
  options: TabOption<T>[]
  onChange: (next: T) => void
  className?: string
}) {
  const listRef = useRef<HTMLDivElement>(null)

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null
    if (e.key === 'ArrowRight') nextIndex = (index + 1) % options.length
    else if (e.key === 'ArrowLeft') nextIndex = (index - 1 + options.length) % options.length
    else if (e.key === 'Home') nextIndex = 0
    else if (e.key === 'End') nextIndex = options.length - 1

    if (nextIndex !== null) {
      e.preventDefault()
      const nextOption = options[nextIndex]
      onChange(nextOption.value)
      const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
      buttons?.[nextIndex]?.focus()
    }
  }

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      className={`flex items-center gap-1 border-b border-[var(--app-border)] overflow-x-auto no-scrollbar ${className}`}
    >
      {options.map((opt, idx) => {
        const selected = opt.value === value
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`relative px-3 py-2 text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--app-accent)] focus-visible:outline-offset-[-2px] rounded-t-md ${
              selected
                ? 'text-[var(--app-text-primary)]'
                : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <span>{opt.label}</span>
              {typeof opt.count === 'number' && (
                <span className="text-[11px] tabular-nums text-[var(--app-text-muted)]">
                  {opt.count}
                </span>
              )}
            </span>
            {selected && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 border-b-2 border-[var(--app-accent)]"
              />
            )}
          </button>
        )
      })}
    </div>
  )
}

export function SegmentedFilter<T extends string>({
  ariaLabel,
  value,
  options,
  onChange,
  size = 'md'
}: {
  ariaLabel: string
  value: T
  options: TabOption<T>[]
  onChange: (next: T) => void
  size?: 'sm' | 'md'
}) {
  const heightClass = size === 'sm' ? 'h-7 px-2.5 text-[11.5px]' : 'h-8 px-3 text-[12px]'
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="inline-flex flex-wrap items-center gap-0.5 p-0.5 rounded-md border border-[var(--app-border)] bg-[var(--app-bg-tertiary)]"
    >
      {options.map((opt) => {
        const active = opt.value === value
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={`${heightClass} rounded-[5px] font-medium whitespace-nowrap transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--app-accent)] focus-visible:outline-offset-1 ${
              active
                ? 'bg-[var(--app-bg-primary)] text-[var(--app-text-primary)] shadow-[0_1px_2px_rgba(0,0,0,0.08)] border border-[var(--app-border-strong)]'
                : 'border border-transparent text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
            }`}
          >
            <span>{opt.label}</span>
            {typeof opt.count === 'number' && (
              <span className="ml-1 text-[11px] tabular-nums text-[var(--app-text-muted)]">
                {opt.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export function FlatChartTooltip({
  active,
  payload,
  label,
  unit,
  formatter
}: {
  active?: boolean
  payload?: any[]
  label?: string
  unit?: string
  formatter?: (payload: any[]) => React.ReactNode
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-[10px] border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)] px-3 py-2 shadow-[var(--app-shadow-popover)] text-xs max-w-[260px]">
      {label && <div className="font-semibold text-[var(--app-text-primary)] mb-1">{label}</div>}
      {formatter ? (
        formatter(payload)
      ) : (
        <div className="space-y-1">
          {payload.map((entry: any, idx: number) => (
            <div key={idx} className="flex items-center justify-between gap-4 tabular-nums">
              <span className="inline-flex items-center gap-1.5 text-[var(--app-text-secondary)]">
                <span
                  aria-hidden="true"
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ background: entry.color || entry.fill || 'var(--app-accent)' }}
                />
                <span>{entry.name}</span>
              </span>
              <span className="font-semibold text-[var(--app-text-primary)]">
                {entry.value !== null && entry.value !== undefined
                  ? `${Number(entry.value).toLocaleString('es-ES')}${unit ? ` ${unit}` : ''}`
                  : '—'}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
