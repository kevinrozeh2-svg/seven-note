export type QuickInboxKind = 'idea' | 'link' | 'todo'

export type QuickInboxColor =
  | 'yellow'
  | 'paper'
  | 'peach'
  | 'mint'
  | 'sky'
  | 'lavender'
  | 'rose'
  | 'graphite'

export interface QuickInboxItem {
  id: string
  content: string
  kind: QuickInboxKind
  color: QuickInboxColor
  pinned: boolean
  completed: boolean
  createdAt: number
  updatedAt: number
}

export const QUICK_INBOX_CHANGED_EVENT = 'seven_note_quick_inbox_changed'

export interface InboxColorStyle {
  id: QuickInboxColor
  label: string
  swatch: string
  cardClass: string
}

/**
 * Tactile palette matching DESIGN.md for both light and dark modes.
 */
export const INBOX_COLORS: readonly InboxColorStyle[] = [
  {
    id: 'yellow',
    label: 'Amarillo',
    swatch: '#F5EEAF',
    cardClass:
      'bg-[#FFF9DB]/95 border-[#F5EEAF] text-[#49420D] dark:bg-[#3A341B]/90 dark:border-[#574E22] dark:text-[#FEF08A]'
  },
  {
    id: 'paper',
    label: 'Papel',
    swatch: '#E8E7E4',
    cardClass:
      'bg-white/95 border-[#E8E7E4] text-[#2E3338] dark:bg-[#252525]/92 dark:border-[#3A3A3A] dark:text-[#DCDDDE]'
  },
  {
    id: 'peach',
    label: 'Durazno',
    swatch: '#FCD2AF',
    cardClass:
      'bg-[#FFE8D4]/95 border-[#FCD2AF] text-[#5C310B] dark:bg-[#3D271A]/90 dark:border-[#5E3820] dark:text-[#FED7AA]'
  },
  {
    id: 'mint',
    label: 'Menta',
    swatch: '#B6E8C4',
    cardClass:
      'bg-[#DCF5E3]/95 border-[#B6E8C4] text-[#184A25] dark:bg-[#1A3424]/90 dark:border-[#285338] dark:text-[#BBF7D0]'
  },
  {
    id: 'sky',
    label: 'Cielo',
    swatch: '#BDE0FB',
    cardClass:
      'bg-[#E0F0FD]/95 border-[#BDE0FB] text-[#11446E] dark:bg-[#183048]/90 dark:border-[#23496E] dark:text-[#BAE6FD]'
  },
  {
    id: 'lavender',
    label: 'Lavanda',
    swatch: '#D7C9F7',
    cardClass:
      'bg-[#EDE7FB]/95 border-[#D7C9F7] text-[#3D2870] dark:bg-[#2D2345]/90 dark:border-[#46346E] dark:text-[#E9D5FF]'
  },
  {
    id: 'rose',
    label: 'Rosa',
    swatch: '#F8B8CC',
    cardClass:
      'bg-[#FCE4EC]/95 border-[#F8B8CC] text-[#6E1D38] dark:bg-[#3D1D2B]/90 dark:border-[#612B43] dark:text-[#FBCFE8]'
  },
  {
    id: 'graphite',
    label: 'Grafito',
    swatch: '#9CA3AF',
    cardClass:
      'bg-[#F1F1EF]/95 border-[#E3E2DE] text-[#2E3338] dark:bg-[#2E2E2E]/92 dark:border-[#404040] dark:text-[#D4D4D4]'
  }
] as const

export function getInboxColorStyle(color: QuickInboxColor): InboxColorStyle {
  return INBOX_COLORS.find((c) => c.id === color) ?? INBOX_COLORS[0]
}

export function getQuickInboxStorageKey(userKey: string): string {
  const safeKey = (userKey || 'default').trim().toLowerCase()
  return `seven_note_quick_inbox_v1:${safeKey}`
}

export function loadQuickInboxItems(userKey: string): QuickInboxItem[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem(getQuickInboxStorageKey(userKey))
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as QuickInboxItem[]) : []
  } catch {
    return []
  }
}

export function saveQuickInboxItems(userKey: string, items: QuickInboxItem[]): void {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(getQuickInboxStorageKey(userKey), JSON.stringify(items))
    window.dispatchEvent(new CustomEvent(QUICK_INBOX_CHANGED_EVENT, { detail: { userKey } }))
  } catch {
    // ignore storage quota errors
  }
}

const URL_REGEX = /https?:\/\/[^\s<>"']+/gi

export function extractUrls(text: string): string[] {
  const matches = text.match(URL_REGEX)
  if (!matches) return []
  return Array.from(new Set(matches))
}

export function deriveTitleFromContent(content: string): string {
  const firstLine = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find(Boolean)
  if (!firstLine) return 'Idea rápida'
  return firstLine.length > 64 ? `${firstLine.slice(0, 61)}...` : firstLine
}
