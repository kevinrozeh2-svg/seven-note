import { useEffect, useRef, useState, useCallback, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { getEditorPreferences, subscribeEditorPreferences } from '../../lib/editorPreferences'
import { useTeamProfiles, resolveTeamProfile } from '../../lib/teamProfiles'
import { getCurrentMember, isUserAdmin } from '../../lib/teamAuth'
import { UserAvatar } from '../ui/UserAvatar'
import { BotOrbAvatar } from '../ui/BotOrbAvatar'
import { DocumentConflictBanner } from '../modals/DocumentConflictBanner'
import { InlineCommentMark } from './InlineCommentMark'
import { InlineCommentsPanel } from './InlineCommentsPanel'
import { notificationService } from '../../lib/notificationService'
import { useEditor, EditorContent } from '@tiptap/react'
import { Extension, Mark, mergeAttributes } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import Placeholder from '@tiptap/extension-placeholder'
import Underline from '@tiptap/extension-underline'
import Link from '@tiptap/extension-link'
import { RichImage } from './RichImageExtension'
import { MathBlock, MathInline } from './MathExtensions'
import { NoteLinkCard, NoteMention, NoteLinkContext } from './NoteLinkExtensions'
import { InlineChip, CalloutBlock } from './NoteInsertsExtensions'
import { HtmlEmbedBlock } from './HtmlEmbedExtension'
import { Coffee, Tag, Sparkle, ChatText } from '@phosphor-icons/react'
import {
  computeBidirectionalLinks,
  extractSnippetFromHtml,
  buildWholeWordTitleRegex,
  type BidirectionalLinkItem,
  type UnlinkedMentionItem,
  type LinkRelation
} from '../../lib/bidirectionalLinks'
import { FloatingSelectionMenu } from './FloatingSelectionMenu'
import {
  LinkPreviewCard,
  isStandaloneHttpUrl,
  sanitizeExternalHttpUrl
} from './LinkPreviewExtension'
import TextAlign from '@tiptap/extension-text-align'
import { processAndUploadImage } from '../../lib/imageOptimizer'
import { DOMParser as PMDOMParser } from '@tiptap/pm/model'
import {
  cleanPastedHtml,
  cleanPastedText,
  prepareClipboardPaste,
  sanitizeHtmlContent
} from '../../lib/pasteUtils'
import {
  isNeutralTextColor,
  isNeutralBackgroundColor,
  parseCssLengthPx
} from '../../lib/pasteCssUtils'
import { TableRow } from '@tiptap/extension-table-row'
import {
  SpreadsheetTable,
  SpreadsheetTableCell,
  SpreadsheetTableHeader
} from './SpreadsheetTableExtensions'
import { TableSpreadsheetToolbar } from './TableSpreadsheetToolbar'
import { CodeBlockLowlight } from '@tiptap/extension-code-block-lowlight'
import { common, createLowlight } from 'lowlight'
import { toast } from '../../lib/toast'
import { toSafeExternalUrl } from '../../lib/securityUtils'
import confetti from 'canvas-confetti'
import {
  Lock,
  ChevronDown,
  Maximize2,
  Minimize2,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Palette,
  Edit3,
  Trash2,
  Smile
} from 'lucide-react'
import { CoverPickerPopover, type CoverConfig } from './CoverPickerPopover'
import { NoteIconPickerModal, renderNoteIcon } from './NoteIconPickerModal'
import { isImageIcon } from '../ui/AppleEmoji'
import {
  ToggleDownIcon,
  ToggleRightIcon,
  PlusIcon,
  OpenInNewIcon,
  BoldIcon,
  ItalicIcon,
  UnderLineIcon,
  CodeIcon,
  Heading1Icon,
  Heading2Icon,
  Heading3Icon,
  BulletedListIcon,
  CheckBoxCheckSolidIcon,
  QuoteIcon,
  TableIcon,
  InformationIcon,
  DividerIcon,
  CloseIcon,
  ImageIcon,
  LinkIcon,
  PageIcon,
  CopyIcon
} from '@blocksuite/icons/rc'
import {
  db,
  type WorkspaceItem,
  type SpaceItem,
  DEFAULT_SPACE_ID,
  type NotionDatabaseData,
  type NotionDatabaseViewType,
  type InlineCommentThread,
  getSafeTimestamp
} from '../../db'
import { syncEngine } from '../../lib/syncEngine'
import { maybeRecordAutoVersion } from '../../lib/documentVersions'
import { EmojiPickerPopover } from '../modals/EmojiPickerPopover'
import { AppleEmoji, renderWithAppleEmoji } from '../ui/AppleEmoji'
import { AppleEmojiExtension } from './AppleEmojiExtension'
import { AutoContactDecorations } from './AutoContactDecorations'
import { toWhatsAppUrl } from '../../lib/linkBrands'
import { NotionDatabaseView } from './NotionDatabaseView'
import { getDefaultDatabaseData } from '../../lib/databaseEngine'
import { NotionViewsDropdown, NOTION_TOOLS } from './NotionViewsDropdown'
import {
  NotionTableIcon,
  NotionBoardIcon,
  NotionListIcon,
  NotionTimelineIcon,
  NotionCalendarIcon,
  NotionGalleryIcon
} from './NotionIcons'

const lowlight = createLowlight(common)

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

interface DocEditorProps {
  workspace: WorkspaceItem
  allWorkspaces?: WorkspaceItem[]
  spaces?: SpaceItem[]
  onSelectWorkspace?: (id: string) => void
  onTitleChange?: (newTitle: string) => void
  onToggleViewMode?: () => void
  onOpenTemplatesModal?: () => void
  onOpenVersionHistory?: () => void
  readOnly?: boolean
  hideChrome?: boolean
  showFormattingToolbar?: boolean
}

// Custom Marks to preserve styles (color, highlight, sub, sup, indentation) during paste & editing
const TextStyle = Mark.create({
  name: 'textStyle',
  addOptions() {
    return {
      HTMLAttributes: {}
    }
  },
  parseHTML() {
    return []
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0]
  }
})

const TEXT_COLOR_PALETTE = [
  { id: 'slate', label: 'Gris', hex: '#71717a' },
  { id: 'red', label: 'Rojo', hex: '#ef4444' },
  { id: 'orange', label: 'Naranja', hex: '#f97316' },
  { id: 'amber', label: 'Ámbar', hex: '#eab308' },
  { id: 'green', label: 'Verde', hex: '#22c55e' },
  { id: 'teal', label: 'Turquesa', hex: '#14b8a6' },
  { id: 'blue', label: 'Azul', hex: '#3b82f6' },
  { id: 'indigo', label: 'Índigo', hex: '#6366f1' },
  { id: 'purple', label: 'Morado', hex: '#a855f7' },
  { id: 'pink', label: 'Rosa', hex: '#ec4899' }
] as const

const ColorMark = Mark.create({
  name: 'color',
  addOptions() {
    return {
      HTMLAttributes: {}
    }
  },
  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (element) => {
          const isUserColor = element.hasAttribute('data-user-color')
          const color = element.style.color || element.getAttribute('color')
          if (!color) return null
          return isUserColor || !isNeutralTextColor(color) ? color : null
        },
        renderHTML: (attributes) => {
          if (!attributes.color) return {}
          return {
            style: `color: ${attributes.color}`,
            'data-user-color': 'true'
          }
        }
      }
    }
  },
  parseHTML() {
    return [
      {
        tag: 'span[style*=color]',
        getAttrs: (element) => {
          const el = element as HTMLElement
          const color = el.style.color
          if (!color) return false
          return el.hasAttribute('data-user-color') || !isNeutralTextColor(color) ? { color } : false
        }
      },
      {
        tag: 'font[color]',
        getAttrs: (element) => {
          const el = element as HTMLElement
          const color = el.getAttribute('color')
          if (!color) return false
          return el.hasAttribute('data-user-color') || !isNeutralTextColor(color) ? { color } : false
        }
      }
    ]
  },
  renderHTML({ HTMLAttributes }) {
    return ['span', mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0]
  }
})

const HighlightMark = Mark.create({
  name: 'highlight',
  addOptions() {
    return {
      HTMLAttributes: {}
    }
  },
  addAttributes() {
    return {
      color: {
        default: null,
        parseHTML: (element) => {
          const bg = element.style.backgroundColor || element.style.background
          return bg && !isNeutralBackgroundColor(bg) ? bg : null
        },
        renderHTML: (attributes) => {
          if (!attributes.color) return {}
          return {
            style: `background-color: ${attributes.color}`
          }
        }
      }
    }
  },
  parseHTML() {
    return [
      {
        tag: 'mark',
        getAttrs: (element) => {
          const rawBg = (element as HTMLElement).style.backgroundColor || (element as HTMLElement).style.background
          const bg = rawBg && !isNeutralBackgroundColor(rawBg) ? rawBg : null
          return { color: bg }
        }
      },
      {
        tag: 'span[style*=background]',
        getAttrs: (element) => {
          const rawBg = (element as HTMLElement).style.backgroundColor || (element as HTMLElement).style.background
          return rawBg && !isNeutralBackgroundColor(rawBg) ? { color: rawBg } : false
        }
      }
    ]
  },
  renderHTML({ HTMLAttributes }) {
    return ['mark', mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0]
  }
})

const BlockLayout = Extension.create({
  name: 'blockLayout',
  addGlobalAttributes() {
    return [
      {
        types: ['paragraph', 'heading', 'blockquote'],
        attributes: {
          indent: {
            default: 0,
            parseHTML: (element) => {
              const ml = parseCssLengthPx(element.style.marginLeft)
              const pl = parseCssLengthPx(element.style.paddingLeft)
              const total = (ml ?? 0) + (pl ?? 0)
              if (total < 14) return 0
              return Math.min(6, Math.max(1, Math.round(total / 24)))
            },
            renderHTML: (attributes) => {
              const level = Number(attributes.indent || 0)
              if (!level || level <= 0) return {}
              const capped = Math.min(6, Math.max(1, Math.round(level)))
              return { style: `margin-left: ${capped * 1.5}rem` }
            }
          },
          textIndent: {
            default: false,
            parseHTML: (element) => {
              const ti = parseCssLengthPx(element.style.textIndent)
              return ti !== null && ti >= 10
            },
            renderHTML: (attributes) => {
              if (!attributes.textIndent) return {}
              return { style: 'text-indent: 1.5em' }
            }
          }
        }
      }
    ]
  }
})

const SubscriptMark = Mark.create({
  name: 'subscript',
  parseHTML() {
    return [{ tag: 'sub' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['sub', mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0]
  }
})

const SuperscriptMark = Mark.create({
  name: 'superscript',
  parseHTML() {
    return [{ tag: 'sup' }]
  },
  renderHTML({ HTMLAttributes }) {
    return ['sup', mergeAttributes(this.options.HTMLAttributes, HTMLAttributes), 0]
  }
})

interface HoverPopoverData {
  note: WorkspaceItem
  spaceName: string
  spaceIcon: string
  snippet: string
  top: number
  left: number
  width: number
}

export function DocEditor({
  workspace,
  allWorkspaces = [],
  spaces = [],
  onSelectWorkspace,
  onTitleChange,
  onOpenVersionHistory,
  readOnly = false,
  hideChrome = false,
  showFormattingToolbar = false
}: DocEditorProps) {
  const teamProfiles = useTeamProfiles()
  const hideEditControls = readOnly || hideChrome
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving'>('saved')
  const [isIconModalOpen, setIsIconModalOpen] = useState(false)
  const [isCoverPickerOpen, setIsCoverPickerOpen] = useState(false)
  const [coverImgError, setCoverImgError] = useState(false)
  const [isEditingBannerText, setIsEditingBannerText] = useState(false)
  const [tempBannerTitle, setTempBannerTitle] = useState(workspace.coverBannerTitle || 'PROJECTS &')
  const [tempBannerSubtitle, setTempBannerSubtitle] = useState(workspace.coverBannerSubtitle || 'SUB-PROJECTS')

  useEffect(() => {
    setCoverImgError(false)
  }, [workspace.coverUrl, workspace.coverType])

  useEffect(() => {
    setTempBannerTitle(workspace.coverBannerTitle || 'PROJECTS &')
    setTempBannerSubtitle(workspace.coverBannerSubtitle || 'SUB-PROJECTS')
  }, [workspace.coverBannerTitle, workspace.coverBannerSubtitle])
  const [isBodyEmojiPickerOpen, setIsBodyEmojiPickerOpen] = useState(false)
  const [liveDocHtml, setLiveDocHtml] = useState<string>(workspace.docContent || '')
  const [showBiDirectional, setShowBiDirectional] = useState<boolean>(
    workspace.biDirectionalLinksVisible ?? true
  )
  const [biDirectionalExplicitlySet, setBiDirectionalExplicitlySet] = useState<boolean>(
    typeof workspace.biDirectionalLinksVisible === 'boolean'
  )
  const [linkFilter, setLinkFilter] = useState<'all' | LinkRelation>('all')
  const [showUnlinkedMentions, setShowUnlinkedMentions] = useState(false)
  const [showLinkSelector, setShowLinkSelector] = useState(false)
  const [linkSearchQuery, setLinkSearchQuery] = useState('')

  // Inline [[wikilink]] autocomplete state
  const [wikiMenuOpen, setWikiMenuOpen] = useState(false)
  const [wikiQuery, setWikiQuery] = useState('')
  const [wikiMenuPos, setWikiMenuPos] = useState<{ x: number; y: number } | null>(null)
  const [wikiRange, setWikiRange] = useState<{ from: number; to: number } | null>(null)
  const [selectedWikiIdx, setSelectedWikiIdx] = useState(0)
  const wikiStateRef = useRef<{
    open: boolean
    range: { from: number; to: number } | null
    selectedIdx: number
    items: WorkspaceItem[]
  }>({ open: false, range: null, selectedIdx: 0, items: [] })

  // Hover Popover preview state
  const [hoverPopoverData, setHoverPopoverData] = useState<HoverPopoverData | null>(null)
  const closeTimerRef = useRef<any>(null)

  // Slash Menu state
  const [slashMenuOpen, setSlashMenuOpen] = useState(false)
  const [slashFilter, setSlashFilter] = useState('')
  const [slashMenuPos, setSlashMenuPos] = useState<{ x: number; y: number } | null>(null)
  const [selectedSlashIdx, setSelectedSlashIdx] = useState(0)

  // Text color picker popover state
  const [textColorMenuAnchor, setTextColorMenuAnchor] = useState<'toolbar' | 'floating' | null>(null)
  const [textColorPopoverPos, setTextColorPopoverPos] = useState<{ top: number; left: number } | null>(null)
  const toolbarColorBtnRef = useRef<HTMLButtonElement | null>(null)
  const floatingColorBtnRef = useRef<HTMLButtonElement | null>(null)
  const textColorPopoverRef = useRef<HTMLDivElement | null>(null)

  // Bookmark modal state
  const [isBookmarkModalOpen, setIsBookmarkModalOpen] = useState(false)
  const [bookmarkUrl, setBookmarkUrl] = useState('')
  const [bookmarkTitle, setBookmarkTitle] = useState('')
  const [bookmarkDesc, setBookmarkDesc] = useState('')

  // Embed doc modal state
  const [isEmbedDocModalOpen, setIsEmbedDocModalOpen] = useState(false)
  const [embedDocSearch, setEmbedDocSearch] = useState('')

  // Math / LaTeX modal state
  const [isMathModalOpen, setIsMathModalOpen] = useState(false)
  const [mathFormula, setMathFormula] = useState('E = mc^2')

  // Code block language state
  const [codeLanguage, setCodeLanguage] = useState('javascript')

  // Notion database state
  const [databaseData, setDatabaseData] = useState<NotionDatabaseData | null>(
    workspace.databaseData || null
  )
  const [isNotionMenuOpen, setIsNotionMenuOpen] = useState(false)

  const [localTitle, setLocalTitle] = useState(() =>
    workspace.title === 'Untitled' ? '' : workspace.title || ''
  )
  const isFirstRender = useRef(true)
  const saveTimeoutRef = useRef<any>(null)
  const pendingSaveRef = useRef<{ workspaceId: string; html: string } | null>(null)
  const titleSaveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pendingTitleRef = useRef<{ workspaceId: string; title: string } | null>(null)
  const isTitleFocusedRef = useRef(false)
  const lastWorkspaceIdForTitleRef = useRef(workspace.id)
  const onTitleChangeRef = useRef(onTitleChange)
  onTitleChangeRef.current = onTitleChange
  const currentWorkspaceIdRef = useRef(workspace.id)
  currentWorkspaceIdRef.current = workspace.id
  const editorImageInputRef = useRef<HTMLInputElement>(null)
  const titleTextareaRef = useRef<HTMLTextAreaElement>(null)
  const notionButtonRef = useRef<HTMLButtonElement>(null)

  const flushPendingTitle = useCallback(() => {
    if (titleSaveTimeoutRef.current) {
      clearTimeout(titleSaveTimeoutRef.current)
      titleSaveTimeoutRef.current = null
    }
    const pending = pendingTitleRef.current
    if (!pending) return
    pendingTitleRef.current = null

    if (pending.workspaceId === currentWorkspaceIdRef.current && onTitleChangeRef.current) {
      onTitleChangeRef.current(pending.title)
    } else {
      void db.workspaces
        .update(pending.workspaceId, {
          title: pending.title,
          updatedAt: Date.now(),
          syncStatus: 'pending'
        })
        .then(async () => {
          const docFrame = await db.canvasNodes.get(`docframe-${pending.workspaceId}`)
          if (docFrame) {
            await db.canvasNodes.update(`docframe-${pending.workspaceId}`, {
              data: { ...docFrame.data, title: pending.title },
              updatedAt: Date.now(),
              syncStatus: 'pending'
            })
          }
          syncEngine.scheduleSync(1500)
        })
        .catch(() => {})
    }
  }, [])

  useEffect(() => {
    const incoming = workspace.title === 'Untitled' ? '' : workspace.title || ''
    if (lastWorkspaceIdForTitleRef.current !== workspace.id) {
      lastWorkspaceIdForTitleRef.current = workspace.id
      setLocalTitle(incoming)
      return
    }
    if (!isTitleFocusedRef.current && !pendingTitleRef.current) {
      setLocalTitle(incoming)
    }
  }, [workspace.id, workspace.title])

  const handleEditorImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0 || !editor) return

    const imageFiles = Array.from(files).filter((file) => file.type.startsWith('image/'))
    e.target.value = ''
    if (imageFiles.length === 0) return

    const toastId = toast.loading(`Optimizando ${imageFiles.length} foto(s)...`)
    try {
      for (const file of imageFiles) {
        const result = await processAndUploadImage(file)
        editor.chain().focus().setImage({ src: result.url, alt: file.name }).run()
      }
      toast.success('Foto(s) insertadas — haz clic en la foto para cambiar aspecto, quitar fondo o editar', { id: toastId })
    } catch (err: any) {
      toast.error('Error insertando fotos: ' + (err?.message || 'Error'), { id: toastId })
    }
  }

  const editorRef = useRef<any>(null)

  const editor = useEditor({
    editable: !readOnly,
    extensions: [
      StarterKit.configure({
        bulletList: { keepMarks: true, keepAttributes: false },
        orderedList: { keepMarks: true, keepAttributes: false },
        codeBlock: false
      }),
      CodeBlockLowlight.configure({
        lowlight
      }),
      SpreadsheetTable.configure({
        resizable: true
      }),
      TableRow,
      SpreadsheetTableHeader,
      SpreadsheetTableCell,
      Underline,
      TextStyle,
      ColorMark,
      HighlightMark,
      SubscriptMark,
      SuperscriptMark,
      TaskList,
      TaskItem.configure({
        nested: true,
        onReadOnlyChecked: () => true
      }),
      Link.configure({
        openOnClick: false,
        autolink: true
      }),
      AppleEmojiExtension,
      AutoContactDecorations,
      RichImage.configure({
        allowBase64: true
      }),
      MathBlock,
      MathInline,
      NoteLinkCard,
      LinkPreviewCard,
      NoteMention,
      InlineChip,
      InlineCommentMark,
      CalloutBlock,
      HtmlEmbedBlock,
      TextAlign.configure({
        types: ['heading', 'paragraph', 'blockquote'],
        alignments: ['left', 'center', 'right', 'justify'],
        defaultAlignment: 'left'
      }),
      BlockLayout,
      Placeholder.configure({
        placeholder: 'Escribe algo o pulsa "/" para insertar bloques...'
      })
    ],
    content: workspace.docContent || '<p></p>',
    editorProps: {
      attributes: {
        class:
          'max-w-none focus:outline-none min-h-[350px] text-[var(--app-text-primary)] font-sans leading-relaxed text-sm selection:bg-blue-600/30',
        spellcheck: 'false'
      },
      transformPastedHTML: (html) => {
        if (html.includes('data-pm-slice')) return html
        return cleanPastedHtml(html)
      },
      transformPastedText: (text) => {
        return cleanPastedText(text)
      },
      handlePaste: (view, event) => {
        const html = event.clipboardData?.getData('text/html')
        const text = event.clipboardData?.getData('text/plain')

        // Inside a code block, preserve exact raw indentation & spacing as plain text
        if (view.state.selection.$from.parent.type.name === 'codeBlock') {
          if (text) {
            const rawCode = text.replace(/\r\n?/g, '\n').replace(/\u00A0/g, ' ')
            view.dispatch(view.state.tr.insertText(rawCode))
            return true
          }
          return false
        }

        const prepared = prepareClipboardPaste(html || '', text || '')

        // 1. Internal Seven Note / ProseMirror copy-paste -> handle natively untouched
        if (prepared.kind === 'internal') {
          return false
        }

        // 1a. Standalone external HTTP/HTTPS URL pasted with empty selection -> rich LinkPreviewCard
        if (view.state.selection.empty) {
          const standaloneUrl = isStandaloneHttpUrl(text || '', html || '')
          if (standaloneUrl) {
            const targetEditor = editorRef.current || editor
            if (targetEditor) {
              targetEditor
                .chain()
                .focus()
                .insertContent([
                  {
                    type: 'linkPreview',
                    attrs: { url: standaloneUrl, loading: true }
                  },
                  { type: 'paragraph' }
                ])
                .run()
              return true
            }
          }
        }

        // 1b. Standalone ASCII / Unicode box-drawing diagram -> insert as plaintext codeBlock
        // directly so every space, arrow, and box character keeps exact monospace alignment
        if (prepared.kind === 'diagram' && prepared.text) {
          const targetEditor = editorRef.current || editor
          if (targetEditor) {
            targetEditor
              .chain()
              .focus()
              .insertContent({
                type: 'codeBlock',
                attrs: { language: 'plaintext' },
                content: [{ type: 'text', text: prepared.text }]
              })
              .run()
          } else {
            const codeBlockType = view.state.schema.nodes.codeBlock
            if (codeBlockType) {
              const node = codeBlockType.create(
                { language: 'plaintext' },
                view.state.schema.text(prepared.text)
              )
              view.dispatch(view.state.tr.replaceSelectionWith(node))
            }
          }
          toast.success('Diagrama pegado conservando alineación')
          return true
        }

        // 1c. Standalone LaTeX math formula ($$...$$ or \[...\]) -> insert formatted KaTeX mathBlock
        if (prepared.kind === 'math' && prepared.text) {
          const targetEditor = editorRef.current || editor
          if (targetEditor) {
            targetEditor
              .chain()
              .focus()
              .insertContent([
                { type: 'mathBlock', attrs: { latex: prepared.text } },
                { type: 'paragraph' }
              ])
              .run()
          } else {
            const mathBlockType = view.state.schema.nodes.mathBlock
            if (mathBlockType) {
              const node = mathBlockType.create({ latex: prepared.text })
              view.dispatch(view.state.tr.replaceSelectionWith(node))
            }
          }
          toast.success('Fórmula matemática pegada con formato')
          return true
        }

        // 2. PDF paste (browser PDF viewer, Acrobat, Preview, Foxit, etc.)
        if (prepared.kind === 'pdf' && prepared.html && prepared.html.trim()) {
          const targetEditor = editorRef.current || editor
          if (targetEditor) {
            targetEditor.commands.insertContent(prepared.html, {
              parseOptions: { preserveWhitespace: false }
            })
          } else {
            const parsedDoc = new DOMParser().parseFromString(sanitizeHtmlContent(prepared.html), 'text/html')
            const slice = PMDOMParser.fromSchema(view.state.schema).parseSlice(parsedDoc.body, {
              preserveWhitespace: false
            })
            const tr = view.state.tr.replaceSelection(slice)
            view.dispatch(tr)
          }
          toast.success('Texto de PDF pegado conservando formato')
          return true
        }

        // 3. Rich HTML (Word, Google Docs, Notion, web) -> let ProseMirror parse transformPastedHTML cleanly
        if (prepared.kind === 'rich-html') {
          return false
        }

        // 4. Plain text wrapped in trivial HTML <span> -> preserve explicit line breaks instead of collapsing HTML newlines
        if (prepared.kind === 'plain-text' && html && prepared.text.includes('\n')) {
          const lineHtml = prepared.text
            .split('\n')
            .map((line) => {
              const trimmedLine = line.trim()
              if (!trimmedLine) return '<p></p>'
              const safe = line
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
              return `<p>${safe}</p>`
            })
            .join('')
          const targetEditor = editorRef.current || editor
          if (targetEditor) {
            targetEditor.commands.insertContent(lineHtml, {
              parseOptions: { preserveWhitespace: false }
            })
            return true
          }
        }

        // If the clipboard contains HTML or plain text, allow ProseMirror to handle paste
        if ((html && html.trim()) || (text && text.trim())) {
          return false
        }

        const files = event.clipboardData?.files
        if (files && files.length > 0) {
          for (const file of Array.from(files)) {
            if (file.type.startsWith('image/')) {
              const toastId = toast.loading('Optimizando imagen pegada...')
              processAndUploadImage(file)
                .then((result) => {
                  const node = view.state.schema.nodes.image.create({ src: result.url, alt: file.name })
                  const tr = view.state.tr.replaceSelectionWith(node)
                  view.dispatch(tr)
                  toast.success('Imagen optimizada pegada en el documento', { id: toastId })
                })
                .catch((err: any) => {
                  toast.error('Error al procesar imagen: ' + (err?.message || 'Error'), { id: toastId })
                })
              return true
            }
          }
        }
        return false
      },
      handleDrop: (view, event) => {
        const files = event.dataTransfer?.files
        if (files && files.length > 0) {
          for (const file of files) {
            if (file.type.startsWith('image/')) {
              const coords = view.posAtCoords({ left: event.clientX, top: event.clientY })
              const pos = coords ? coords.pos : view.state.selection.from
              const toastId = toast.loading('Optimizando imagen soltada...')
              processAndUploadImage(file)
                .then((result) => {
                  const node = view.state.schema.nodes.image.create({ src: result.url, alt: file.name })
                  const tr = view.state.tr.insert(pos, node)
                  view.dispatch(tr)
                  toast.success('Imagen optimizada insertada', { id: toastId })
                })
                .catch((err: any) => {
                  toast.error('Error al procesar imagen: ' + (err?.message || 'Error'), { id: toastId })
                })
              return true
            }
          }
        }
        return false
      },
      handleKeyDown: (view, event) => {
        // Handle inline [[wikilink]] autocomplete navigation
        const wikiState = wikiStateRef.current
        if (wikiState.open) {
          if (event.key === 'Escape') {
            event.preventDefault()
            setWikiMenuOpen(false)
            return true
          }
          if (wikiState.items.length > 0) {
            if (event.key === 'ArrowDown') {
              event.preventDefault()
              setSelectedWikiIdx((prev) => (prev + 1) % wikiState.items.length)
              return true
            }
            if (event.key === 'ArrowUp') {
              event.preventDefault()
              setSelectedWikiIdx((prev) => (prev - 1 + wikiState.items.length) % wikiState.items.length)
              return true
            }
            if (event.key === 'Enter' || event.key === 'Tab') {
              event.preventDefault()
              const chosen = wikiState.items[wikiState.selectedIdx] || wikiState.items[0]
              if (chosen && wikiState.range && editorRef.current) {
                editorRef.current
                  .chain()
                  .focus()
                  .deleteRange(wikiState.range)
                  .insertContent([
                    {
                      type: 'noteMention',
                      attrs: {
                        noteId: chosen.id,
                        noteTitle: chosen.title || 'Untitled'
                      }
                    },
                    { type: 'text', text: ' ' }
                  ])
                  .run()
                setWikiMenuOpen(false)
                setWikiQuery('')
                setWikiRange(null)
              }
              return true
            }
          }
        }

        if (event.key === '/') {
          const { from } = view.state.selection
          const resolved = view.state.doc.resolve(from)
          const lineStart = resolved.start()
          const textBefore = view.state.doc.textBetween(lineStart, from)
          if (textBefore.trim() === '' || textBefore.endsWith(' ')) {
            const domSelection = window.getSelection()
            if (domSelection && domSelection.rangeCount > 0) {
              const rect = domSelection.getRangeAt(0).getBoundingClientRect()
              setSlashMenuPos({ x: rect.left, y: rect.bottom + 8 })
            } else {
              setSlashMenuPos(null)
            }
            setSlashMenuOpen(true)
            setSlashFilter('')
            setSelectedSlashIdx(0)
          }
        } else if (event.key === 'Escape') {
          setSlashMenuOpen(false)
        }
        return false
      },
      handleClick: (_view, _pos, event) => {
        const target = event.target as HTMLElement
        const noteCard = target.closest('[data-note-id]') as HTMLElement | null
        if (noteCard) {
          const rawId = noteCard.getAttribute('data-note-id')
          const noteId = rawId ? decodeURIComponent(rawId) : null
          if (noteId && onSelectWorkspace) {
            event.preventDefault()
            setHoverPopoverData(null)
            onSelectWorkspace(noteId)
            return true
          }
        }
        const contactPill = target.closest('.sn-contact-pill[data-contact-href]') as HTMLElement | null
        if (contactPill && event.button === 0 && (readOnly || event.ctrlKey || event.metaKey)) {
          const contactHref = contactPill.getAttribute('data-contact-href')
          const safeContact = toSafeExternalUrl(contactHref, { allowMailto: true })
          if (safeContact) {
            event.preventDefault()
            window.open(safeContact, '_blank', 'noopener,noreferrer')
            return true
          }
        }
        const link = target.closest('a')
        if (link) {
          const href = link.getAttribute('href')
          if (href?.startsWith('#note=')) {
            const rawId = href.slice('#note='.length).split('&')[0]
            const noteId = rawId ? decodeURIComponent(rawId) : null
            if (noteId && onSelectWorkspace) {
              event.preventDefault()
              setHoverPopoverData(null)
              onSelectWorkspace(noteId)
              return true
            }
          }
          if (event.button === 0) {
            if (href && /^tel:/i.test(href)) {
              const waUrl = toWhatsAppUrl(href)
              if (waUrl) {
                event.preventDefault()
                window.open(waUrl, '_blank', 'noopener,noreferrer')
                return true
              }
            }
            const safeUrl = toSafeExternalUrl(href, { allowMailto: true, defaultHttps: true })
            if (safeUrl) {
              event.preventDefault()
              window.open(safeUrl, '_blank', 'noopener,noreferrer')
              return true
            }
          }
        }
        return false
      }
    },
    onUpdate: ({ editor }) => {
      setSaveStatus('saving')
      const html = editor.getHTML()
      setLiveDocHtml(html)

      // Detect inline [[wikilink trigger before cursor
      if (!readOnly) {
        const { from, empty } = editor.state.selection
        const resolved = editor.state.doc.resolve(from)
        const inCodeBlock = resolved.parent.type.name === 'codeBlock'
        if (empty && !inCodeBlock) {
          const textBefore = editor.state.doc.textBetween(resolved.start(), from, '\n', '\0')
          const wikiMatch = /\[\[([^[\]\n]{0,60})$/.exec(textBefore)
          if (wikiMatch) {
            const coords = editor.view.coordsAtPos(from)
            const menuWidth = 300
            const menuHeight = 260
            const x = Math.max(12, Math.min(window.innerWidth - menuWidth - 12, coords.left))
            const y =
              coords.bottom + menuHeight + 12 > window.innerHeight
                ? Math.max(12, coords.top - menuHeight - 8)
                : coords.bottom + 8
            setWikiMenuOpen(true)
            setWikiQuery(wikiMatch[1])
            setWikiRange({ from: from - wikiMatch[0].length, to: from })
            setWikiMenuPos({ x, y })
            setSelectedWikiIdx(0)
          } else {
            setWikiMenuOpen(false)
            setWikiRange(null)
          }
        } else {
          setWikiMenuOpen(false)
          setWikiRange(null)
        }
      }

      // Confetti on all tasks completed
      const taskInputs = editor.view.dom.querySelectorAll(
        'ul[data-type="taskList"] input[type="checkbox"]'
      )
      if (taskInputs.length > 0) {
        const allChecked = Array.from(taskInputs).every((input: any) => input.checked)
        if (allChecked) {
          confetti({
            particleCount: 50,
            spread: 60,
            origin: { y: 0.8 }
          })
        }
      }

      // Debounced save
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current)
      const targetWsId = workspace.id
      pendingSaveRef.current = { workspaceId: targetWsId, html }
      saveTimeoutRef.current = setTimeout(async () => {
        saveTimeoutRef.current = null
        const pending = pendingSaveRef.current
        if (!pending || pending.workspaceId !== targetWsId) return
        pendingSaveRef.current = null
        try {
          await db.workspaces.update(targetWsId, {
            docContent: html,
            updatedAt: Date.now(),
            syncStatus: 'pending'
          })
          syncEngine.scheduleSync(2000)
          void maybeRecordAutoVersion(targetWsId)
          setSaveStatus('saved')
        } catch (err) {
          console.error('Error saving doc content', err)
          setSaveStatus('saved')
        }
      }, 400)
    }
  })

  editorRef.current = editor

  const activeTextColor = (editor?.getAttributes('color')?.color as string | undefined) || null

  const toggleTextColorMenu = useCallback(
    (anchor: 'toolbar' | 'floating') => {
      if (textColorMenuAnchor === anchor) {
        setTextColorMenuAnchor(null)
        return
      }
      const btn = anchor === 'toolbar' ? toolbarColorBtnRef.current : floatingColorBtnRef.current
      if (!btn || typeof window === 'undefined') return
      const rect = btn.getBoundingClientRect()
      const popoverWidth = 216
      const popoverHeight = 164
      const left = Math.max(12, Math.min(window.innerWidth - popoverWidth - 12, rect.left))
      const top =
        rect.bottom + popoverHeight + 12 > window.innerHeight
          ? Math.max(12, rect.top - popoverHeight - 8)
          : rect.bottom + 8
      setTextColorPopoverPos({ top, left })
      setTextColorMenuAnchor(anchor)
    },
    [textColorMenuAnchor]
  )

  const applyTextColor = useCallback(
    (hex: string) => {
      if (!editor) return
      editor.chain().focus().setMark('color', { color: hex }).run()
      setTextColorMenuAnchor(null)
    },
    [editor]
  )

  const resetTextColor = useCallback(() => {
    if (!editor) return
    editor.chain().focus().unsetMark('color').run()
    setTextColorMenuAnchor(null)
  }, [editor])

  useEffect(() => {
    if (!textColorMenuAnchor) return
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        textColorPopoverRef.current?.contains(target) ||
        toolbarColorBtnRef.current?.contains(target) ||
        floatingColorBtnRef.current?.contains(target)
      ) {
        return
      }
      setTextColorMenuAnchor(null)
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTextColorMenuAnchor(null)
    }
    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [textColorMenuAnchor])

  // Flush any pending debounced content save on unmount or page hide so rapid navigation never loses edits
  useEffect(() => {
    const flushPendingSave = () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current)
        saveTimeoutRef.current = null
      }
      const pending = pendingSaveRef.current
      if (pending) {
        pendingSaveRef.current = null
        void db.workspaces
          .update(pending.workspaceId, {
            docContent: pending.html,
            updatedAt: Date.now(),
            syncStatus: 'pending'
          })
          .then(() => syncEngine.scheduleSync(500))
          .catch(() => {})
      }
      flushPendingTitle()
    }
    window.addEventListener('beforeunload', flushPendingSave)
    return () => {
      window.removeEventListener('beforeunload', flushPendingSave)
      flushPendingSave()
    }
  }, [workspace.id, flushPendingTitle])

  // Synchronize editor content when workspace changes
  useEffect(() => {
    if (editor && !isFirstRender.current) {
      // No sobrescribir ediciones locales pendientes de guardar mientras el usuario sigue escribiendo
      const hasUnsavedForCurrent = pendingSaveRef.current?.workspaceId === workspace.id
      if (!hasUnsavedForCurrent && editor.getHTML() !== workspace.docContent) {
        editor.commands.setContent(workspace.docContent || '<p></p>', { emitUpdate: false })
        setLiveDocHtml(workspace.docContent || '')
      }
      const hasExplicitToggle = typeof workspace.biDirectionalLinksVisible === 'boolean'
      setBiDirectionalExplicitlySet(hasExplicitToggle)
      setShowBiDirectional(hasExplicitToggle ? Boolean(workspace.biDirectionalLinksVisible) : true)
      setDatabaseData(workspace.databaseData || null)
    }
    isFirstRender.current = false
  }, [
    workspace.id,
    workspace.docContent,
    workspace.biDirectionalLinksVisible,
    workspace.databaseData,
    editor
  ])

  // Clear ephemeral popovers & filters when switching documents
  useEffect(() => {
    setHoverPopoverData(null)
    setWikiMenuOpen(false)
    setWikiQuery('')
    setWikiRange(null)
    setShowLinkSelector(false)
    setLinkSearchQuery('')
    setLinkFilter('all')
  }, [workspace.id])

  useEffect(() => {
    if (editor) {
      editor.setEditable(!readOnly)
    }
  }, [editor, readOnly])

  useEffect(() => {
    if (!editor) return
    const applySpell = (enabled: boolean) => {
      if (editor.view?.dom) {
        editor.view.dom.spellcheck = enabled
      }
    }
    applySpell(getEditorPreferences().spellCheck)
    return subscribeEditorPreferences((prefs) => applySpell(prefs.spellCheck))
  }, [editor])

  // Save Notion Database Data
  const handleSaveDatabaseData = async (newData: NotionDatabaseData) => {
    setDatabaseData(newData)
    try {
      await db.workspaces.update(workspace.id, {
        databaseData: newData,
        updatedAt: Date.now(),
        syncStatus: 'pending'
      })
      syncEngine.scheduleSync(1000)
    } catch (err) {
      console.error('Error saving databaseData', err)
    }
  }

  // Conflict detection live query & inline comment threads state
  const activeConflict = useLiveQuery(
    () =>
      db.documentConflicts
        .where('workspaceId')
        .equals(workspace.id)
        .filter((c) => !c.resolved)
        .first(),
    [workspace.id]
  )

  const [isCommentsOpen, setIsCommentsOpen] = useState(false)
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null)
  const [pendingCommentQuote, setPendingCommentQuote] = useState<string | null>(null)
  const pendingCommentRangeRef = useRef<{ from: number; to: number } | null>(null)

  const inlineComments: InlineCommentThread[] = useMemo(
    () => (Array.isArray(workspace.inlineComments) ? workspace.inlineComments : []),
    [workspace.inlineComments]
  )
  const openCommentsCount = useMemo(
    () => inlineComments.filter((c) => !c.resolved).length,
    [inlineComments]
  )

  const persistInlineComments = useCallback(
    async (nextComments: InlineCommentThread[], nextHtml?: string) => {
      const now = getSafeTimestamp(workspace.updatedAt)
      const patch: Partial<WorkspaceItem> = {
        inlineComments: nextComments,
        updatedAt: now,
        syncStatus: 'pending'
      }
      if (nextHtml !== undefined) {
        patch.docContent = nextHtml
      }
      await db.workspaces.update(workspace.id, patch)
      syncEngine.scheduleSync(800)
    },
    [workspace.id, workspace.updatedAt]
  )

  const handleStartInlineComment = useCallback((quote: string, range: { from: number; to: number }) => {
    pendingCommentRangeRef.current = range
    setPendingCommentQuote(quote)
    setIsCommentsOpen(true)
  }, [])

  const handleCreateInlineComment = useCallback(
    async (quote: string, body: string, mentions: string[]) => {
      const member = getCurrentMember()
      const id = `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
      const now = Date.now()
      let updatedHtml: string | undefined

      if (editor && pendingCommentRangeRef.current) {
        const { from, to } = pendingCommentRangeRef.current
        editor
          .chain()
          .focus()
          .setTextSelection({ from, to })
          .setInlineComment(id)
          .run()
        updatedHtml = editor.getHTML()
      }

      const thread: InlineCommentThread = {
        id,
        quote,
        authorName: member.name,
        authorId: member.id,
        authorColor: member.color,
        body,
        mentions,
        resolved: false,
        createdAt: now,
        updatedAt: now,
        replies: []
      }

      await persistInlineComments([thread, ...inlineComments], updatedHtml)
      setPendingCommentQuote(null)
      pendingCommentRangeRef.current = null
      setActiveCommentId(id)

      for (const recipientId of mentions) {
        if (recipientId === member.id) continue
        void notificationService.notify({
          type: 'mention',
          severity: 'info',
          title: `${member.name} te mencionó en "${workspace.title || 'Sin título'}"`,
          message: body.slice(0, 140),
          workspaceId: workspace.id,
          spaceId: workspace.spaceId,
          actorId: member.id,
          actorName: member.name,
          recipientId,
          actionLabel: 'Ver comentario',
          actionPayload: { type: 'open_workspace', workspaceId: workspace.id, spaceId: workspace.spaceId },
          dedupeKey: `inline-mention:${id}:${recipientId}`
        })
      }
      toast.success('Comentario añadido')
    },
    [editor, inlineComments, persistInlineComments, workspace.id, workspace.spaceId, workspace.title]
  )

  const handleReplyInlineComment = useCallback(
    async (threadId: string, body: string, mentions: string[]) => {
      const member = getCurrentMember()
      const now = Date.now()
      const replyId = `rep-${now}-${Math.random().toString(36).slice(2, 6)}`
      const next = inlineComments.map((t) =>
        t.id === threadId
          ? {
              ...t,
              updatedAt: now,
              replies: [
                ...t.replies,
                {
                  id: replyId,
                  authorName: member.name,
                  authorId: member.id,
                  authorColor: member.color,
                  body,
                  mentions,
                  createdAt: now
                }
              ]
            }
          : t
      )
      await persistInlineComments(next)

      for (const recipientId of mentions) {
        if (recipientId === member.id) continue
        void notificationService.notify({
          type: 'mention',
          severity: 'info',
          title: `${member.name} te mencionó en una respuesta`,
          message: body.slice(0, 140),
          workspaceId: workspace.id,
          spaceId: workspace.spaceId,
          actorId: member.id,
          actorName: member.name,
          recipientId,
          actionLabel: 'Abrir nota',
          actionPayload: { type: 'open_workspace', workspaceId: workspace.id, spaceId: workspace.spaceId },
          dedupeKey: `inline-reply:${replyId}:${recipientId}`
        })
      }
    },
    [inlineComments, persistInlineComments, workspace.id, workspace.spaceId]
  )

  const handleToggleResolveComment = useCallback(
    async (threadId: string) => {
      const member = getCurrentMember()
      const now = Date.now()
      const next = inlineComments.map((t) =>
        t.id === threadId
          ? {
              ...t,
              resolved: !t.resolved,
              resolvedBy: !t.resolved ? member.name : undefined,
              resolvedAt: !t.resolved ? now : undefined,
              updatedAt: now
            }
          : t
      )
      await persistInlineComments(next)
    },
    [inlineComments, persistInlineComments]
  )

  const handleDeleteInlineComment = useCallback(
    async (threadId: string) => {
      const next = inlineComments.filter((t) => t.id !== threadId)
      if (activeCommentId === threadId) setActiveCommentId(null)
      await persistInlineComments(next)
      toast.info('Comentario eliminado')
    },
    [activeCommentId, inlineComments, persistInlineComments]
  )

  const handleSelectCommentThread = useCallback((threadId: string) => {
    setActiveCommentId(threadId)
    const el = document.querySelector(`[data-comment-id="${threadId}"]`)
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [])

  // Activate specific Notion View (Table, Board, List, Timeline, Calendar, Gallery)
  const handleActivateNotionView = (viewType: NotionDatabaseViewType) => {
    let nextData: NotionDatabaseData
    if (databaseData) {
      nextData = {
        ...databaseData,
        enabled: true,
        activeView: viewType
      }
    } else {
      nextData = getDefaultDatabaseData(viewType)
    }
    handleSaveDatabaseData(nextData)
    const viewOption = NOTION_TOOLS.find((t) => t.id === viewType)
    toast.success(`Vista ${viewOption?.label || viewType} de Notion activada`)
  }

  // Cover handlers
  const handleSelectCover = async (config: CoverConfig) => {
    await db.workspaces.update(workspace.id, {
      hasCover: config.hasCover,
      coverType: config.coverType,
      coverUrl: config.coverUrl,
      coverColor: config.coverColor,
      coverBannerTitle: config.coverBannerTitle,
      coverBannerSubtitle: config.coverBannerSubtitle,
      coverBannerStyle: config.coverBannerStyle,
      coverPosition: config.coverPosition,
      updatedAt: getSafeTimestamp(workspace.updatedAt),
      syncStatus: 'pending'
    })
    syncEngine.scheduleSync(50)
  }

  const handleRemoveCover = async () => {
    try {
      await db.workspaces.update(workspace.id, {
        hasCover: false,
        coverUrl: undefined,
        coverColor: undefined,
        coverBannerTitle: undefined,
        coverBannerSubtitle: undefined,
        updatedAt: getSafeTimestamp(workspace.updatedAt),
        syncStatus: 'pending'
      })
      syncEngine.scheduleSync(50)
      toast.info('Portada eliminada')
    } catch (err) {
      console.error('Error removing cover', err)
      toast.error('No se pudo eliminar la portada')
    }
  }

  const handleAddDefaultCover = async () => {
    try {
      await db.workspaces.update(workspace.id, {
        hasCover: true,
        coverType: 'bannerText',
        coverBannerTitle: 'PROJECTS &',
        coverBannerSubtitle: 'SUB-PROJECTS',
        coverColor: '#ffffff',
        coverBannerStyle: 'minimal-light',
        updatedAt: getSafeTimestamp(workspace.updatedAt),
        syncStatus: 'pending'
      })
      syncEngine.scheduleSync(50)
      toast.success('Portada añadida (Estilo Proyectos)')
    } catch (err) {
      console.error('Error adding default cover', err)
      toast.error('No se pudo añadir la portada')
    }
  }

  // Icon handler
  const handleSelectIcon = async (emoji: string) => {
    await db.workspaces.update(workspace.id, {
      icon: emoji,
      updatedAt: Date.now(),
      syncStatus: 'pending'
    })
    syncEngine.scheduleSync(1000)
  }

  const handleRemoveIcon = async () => {
    await db.workspaces.update(workspace.id, {
      icon: '',
      updatedAt: Date.now(),
      syncStatus: 'pending'
    })
    syncEngine.scheduleSync(1000)
  }

  // Toggle Bi-Directional links visibility
  const handleToggleBiDirectional = async () => {
    const currentlyVisible = biDirectionalExplicitlySet
      ? showBiDirectional
      : bidirectionalLinks.length > 0 || unlinkedMentions.length > 0
    const nextVal = !currentlyVisible
    setBiDirectionalExplicitlySet(true)
    setShowBiDirectional(nextVal)
    await db.workspaces.update(workspace.id, {
      biDirectionalLinksVisible: nextVal,
      updatedAt: Date.now(),
      syncStatus: 'pending'
    })
    syncEngine.scheduleSync(1000)
  }

  // Bidirectional links & unlinked mentions computed live from current editor HTML + all visible workspaces
  const {
    links: bidirectionalLinks,
    unlinkedMentions,
    outgoingIds
  } = useMemo(
    () => computeBidirectionalLinks(workspace, liveDocHtml, allWorkspaces, spaces),
    [workspace, liveDocHtml, allWorkspaces, spaces]
  )

  const isBiDirectionalExpanded = biDirectionalExplicitlySet
    ? showBiDirectional
    : bidirectionalLinks.length > 0 || unlinkedMentions.length > 0

  const filteredBidirectionalLinks = useMemo(() => {
    if (linkFilter === 'all') return bidirectionalLinks
    return bidirectionalLinks.filter((item) => item.relation === linkFilter)
  }, [bidirectionalLinks, linkFilter])

  const relationCounts = useMemo(() => {
    let bidirectional = 0
    let incoming = 0
    let outgoing = 0
    for (const item of bidirectionalLinks) {
      if (item.relation === 'bidirectional') bidirectional++
      else if (item.relation === 'incoming') incoming++
      else outgoing++
    }
    return { bidirectional, incoming, outgoing }
  }, [bidirectionalLinks])

  // Candidates for inline [[wikilink]] autocomplete
  const wikiCandidates = useMemo(() => {
    const q = wikiQuery.trim().toLowerCase()
    return allWorkspaces
      .filter((w) => w.id !== workspace.id && !w.isDeleted)
      .filter((w) => {
        if (!q) return true
        const sp = spaces.find((s) => s.id === (w.spaceId || DEFAULT_SPACE_ID))
        return (
          (w.title || '').toLowerCase().includes(q) ||
          (sp?.name || '').toLowerCase().includes(q)
        )
      })
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .slice(0, 8)
  }, [allWorkspaces, workspace.id, wikiQuery, spaces])

  // Keep synchronous ref for ProseMirror handleKeyDown
  wikiStateRef.current = {
    open: wikiMenuOpen,
    range: wikiRange,
    selectedIdx: selectedWikiIdx,
    items: wikiCandidates
  }

  // Insert a real TipTap NoteLinkCard (block) or NoteMention (inline)
  const handleInsertLinkToNote = useCallback(
    (targetNote: WorkspaceItem, mode: 'card' | 'inline' = 'card', replaceRange?: { from: number; to: number } | null) => {
      if (!editor || readOnly) return
      const noteTitle = targetNote.title || 'Untitled'

      if (mode === 'inline') {
        const chain = editor.chain().focus()
        if (replaceRange) {
          chain.deleteRange(replaceRange)
        }
        chain
          .insertContent([
            {
              type: 'noteMention',
              attrs: { noteId: targetNote.id, noteTitle }
            },
            { type: 'text', text: ' ' }
          ])
          .run()
        toast.success(`Enlace a "${noteTitle}" insertado`)
      } else {
        const chain = editor.chain().focus()
        if (replaceRange) {
          chain.deleteRange(replaceRange)
        }
        chain
          .insertContent([
            {
              type: 'noteLinkCard',
              attrs: { noteId: targetNote.id, noteTitle }
            },
            { type: 'paragraph' }
          ])
          .run()
        toast.success(`Tarjeta vinculada a "${noteTitle}" insertada`)
      }

      setShowLinkSelector(false)
      setLinkSearchQuery('')
      setWikiMenuOpen(false)
      setWikiQuery('')
      setWikiRange(null)
    },
    [editor, readOnly]
  )

  // Convert an unlinked plain-text mention in another note into an explicit bidirectional link
  const handleConvertUnlinkedMention = useCallback(
    async (item: UnlinkedMentionItem) => {
      if (readOnly) return
      const targetTitle = (workspace.title || '').trim()
      if (!targetTitle) return

      const sourceHtml = item.workspace.docContent || ''
      const encodedId = encodeURIComponent(workspace.id)
      const safeTitleAttr = escapeHtml(targetTitle)
      const mentionHtml = `<a data-type="note-mention" data-note-id="${encodedId}" data-note-title="${safeTitleAttr}" href="#note=${encodedId}" class="seven-note-mention">${safeTitleAttr}</a>`

      // Replace the first matching plain-text occurrence inside text nodes (not inside HTML tags)
      let replaced = false
      const regex = buildWholeWordTitleRegex(targetTitle)
      const doc = new DOMParser().parseFromString(sourceHtml, 'text/html')
      const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
      let currentNode: Node | null = walker.nextNode()
      while (currentNode && !replaced) {
        const parentEl = currentNode.parentElement
        const insideLink = parentEl?.closest('a, [data-note-id], [data-type="note-mention"], [data-type="note-link-card"], code, pre')
        if (!insideLink && currentNode.nodeValue) {
          const match = regex.exec(currentNode.nodeValue)
          if (match) {
            const before = currentNode.nodeValue.slice(0, match.index)
            const after = currentNode.nodeValue.slice(match.index + match[0].length)
            const fragment = doc.createDocumentFragment()
            if (before) fragment.appendChild(doc.createTextNode(before))
            const wrapper = doc.createElement('span')
            wrapper.innerHTML = mentionHtml
            if (wrapper.firstChild) fragment.appendChild(wrapper.firstChild)
            if (after) fragment.appendChild(doc.createTextNode(after))
            currentNode.parentNode?.replaceChild(fragment, currentNode)
            replaced = true
          }
        }
        currentNode = walker.nextNode()
      }

      const nextHtml = replaced
        ? doc.body.innerHTML
        : `${sourceHtml}<p>${mentionHtml}</p>`

      try {
        await db.workspaces.update(item.workspace.id, {
          docContent: nextHtml,
          updatedAt: Date.now(),
          syncStatus: 'pending'
        })
        syncEngine.scheduleSync(1000)
        toast.success(`Mención en "${item.workspace.title || 'Untitled'}" convertida en enlace bidireccional`)
      } catch (err) {
        console.error('Error converting unlinked mention', err)
        toast.error('No se pudo vincular la mención')
      }
    },
    [readOnly, workspace.id, workspace.title]
  )

  // Handle mouse hover over any note link or preview card to show actionable preview popover
  const handleContainerMouseOver = useCallback((e: React.MouseEvent) => {
    const target = e.target as HTMLElement | null
    if (!target) return

    // If hovering inside the popover itself, keep it open
    if (target.closest('.seven-note-hover-popover')) {
      if (closeTimerRef.current) {
        clearTimeout(closeTimerRef.current)
        closeTimerRef.current = null
      }
      return
    }

    // Check if hovering over a note card, link, or backlink item
    const noteEl = target.closest('[data-note-id], a[href^="#note="], [data-backlink-id]') as HTMLElement | null
    if (!noteEl) {
      if (!closeTimerRef.current && hoverPopoverData) {
        closeTimerRef.current = setTimeout(() => {
          setHoverPopoverData(null)
        }, 220)
      }
      return
    }

    let rawId = noteEl.getAttribute('data-note-id') || noteEl.getAttribute('data-backlink-id')
    if (!rawId && noteEl.tagName.toLowerCase() === 'a') {
      const href = noteEl.getAttribute('href')
      if (href?.startsWith('#note=')) {
        rawId = href.replace('#note=', '')
      }
    }
    const noteId = rawId ? decodeURIComponent(rawId) : null
    if (!noteId) return

    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }

    if (hoverPopoverData?.note.id === noteId) return

    const targetNote = allWorkspaces.find((w) => w.id === noteId)
    if (!targetNote) return

    const targetSpace = spaces.find((s) => s.id === (targetNote.spaceId || DEFAULT_SPACE_ID))
    const rect = noteEl.getBoundingClientRect()
    const popoverWidth = 320
    const popoverHeight = 185

    const spaceAbove = rect.top
    const placeAbove = spaceAbove >= popoverHeight + 12

    let top = placeAbove ? rect.top - popoverHeight - 8 : rect.bottom + 8
    if (top < 8) top = 8
    if (top + popoverHeight > window.innerHeight - 8) {
      top = window.innerHeight - popoverHeight - 8
    }

    let left = rect.left + rect.width / 2 - popoverWidth / 2
    if (left < 16) left = 16
    if (left + popoverWidth > window.innerWidth - 16) {
      left = window.innerWidth - popoverWidth - 16
    }

    const snippet =
      targetNote.informationContent?.trim() ||
      extractSnippetFromHtml(targetNote.docContent, 100) ||
      'Sin contenido adicional en esta página.'

    setHoverPopoverData({
      note: targetNote,
      spaceName: targetSpace?.name || 'Espacio General',
      spaceIcon: targetSpace?.icon || '🌐',
      snippet,
      top,
      left,
      width: popoverWidth
    })
  }, [allWorkspaces, spaces, hoverPopoverData])

  const handleContainerMouseLeave = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current)
    }
    closeTimerRef.current = setTimeout(() => {
      setHoverPopoverData(null)
    }, 220)
  }, [])

  // Insert custom block into editor
  const insertBlock = useCallback(
    (type: string) => {
      if (!editor) return

      // If user typed "/" right before, remove it
      const { from } = editor.state.selection
      const textBefore = editor.state.doc.textBetween(Math.max(0, from - 1), from)
      if (textBefore === '/') {
        editor.commands.deleteRange({ from: from - 1, to: from })
      }

      switch (type) {
        case 'h1':
          editor.chain().focus().toggleHeading({ level: 1 }).run()
          break
        case 'h2':
          editor.chain().focus().toggleHeading({ level: 2 }).run()
          break
        case 'h3':
          editor.chain().focus().toggleHeading({ level: 3 }).run()
          break
        case 'taskList':
          editor.chain().focus().toggleTaskList().run()
          break
        case 'bulletList':
          editor.chain().focus().toggleBulletList().run()
          break
        case 'orderedList':
          editor.chain().focus().toggleOrderedList().run()
          break
        case 'blockquote':
          editor.chain().focus().toggleBlockquote().run()
          break
        case 'codeBlock':
          editor.chain().focus().toggleCodeBlock().run()
          break
        case 'html-embed':
          editor
            .chain()
            .focus()
            .insertContent([
              {
                type: 'htmlEmbed',
                attrs: { title: 'Dashboard / HTML Interactivo', height: 'auto' }
              },
              { type: 'paragraph' }
            ])
            .run()
          break
        case 'divider':
          editor.chain().focus().setHorizontalRule().run()
          break
        case 'inline-chip':
          editor
            .chain()
            .focus()
            .insertContent([
              {
                type: 'inlineChip',
                attrs: { label: 'Etiqueta', color: 'peach', shape: 'rounded', icon: 'square' }
              },
              { type: 'text', text: ' ' }
            ])
            .run()
          break
        case 'callout-note':
          editor
            .chain()
            .focus()
            .insertContent([
              {
                type: 'calloutBlock',
                attrs: { color: 'neutral', icon: 'coffee', variant: 'soft' },
                content: [
                  {
                    type: 'paragraph',
                    content: [{ type: 'text', text: 'Escribe aquí una nota o regla rápida...' }]
                  }
                ]
              },
              { type: 'paragraph' }
            ])
            .run()
          break
        case 'callout-idea':
          editor
            .chain()
            .focus()
            .insertContent([
              {
                type: 'calloutBlock',
                attrs: { color: 'amber', icon: 'lightbulb', variant: 'soft' },
                content: [
                  {
                    type: 'paragraph',
                    content: [
                      { type: 'text', marks: [{ type: 'bold' }], text: 'Idea clave: ' },
                      { type: 'text', text: 'Describe aquí una propuesta o reflexión importante.' }
                    ]
                  }
                ]
              },
              { type: 'paragraph' }
            ])
            .run()
          break
        case 'callout-info':
          editor
            .chain()
            .focus()
            .insertContent([
              {
                type: 'calloutBlock',
                attrs: { color: 'sky', icon: 'info', variant: 'soft' },
                content: [
                  {
                    type: 'paragraph',
                    content: [
                      { type: 'text', marks: [{ type: 'bold' }], text: 'Nota informativa: ' },
                      { type: 'text', text: 'Datos de contexto o instrucciones para el lector.' }
                    ]
                  }
                ]
              },
              { type: 'paragraph' }
            ])
            .run()
          break
        case 'callout-warning':
          editor
            .chain()
            .focus()
            .insertContent([
              {
                type: 'calloutBlock',
                attrs: { color: 'rose', icon: 'warning', variant: 'soft' },
                content: [
                  {
                    type: 'paragraph',
                    content: [
                      { type: 'text', marks: [{ type: 'bold' }], text: 'Advertencia: ' },
                      { type: 'text', text: 'Punto crítico a tener en cuenta antes de continuar.' }
                    ]
                  }
                ]
              },
              { type: 'paragraph' }
            ])
            .run()
          break
        case 'callout-success':
          editor
            .chain()
            .focus()
            .insertContent([
              {
                type: 'calloutBlock',
                attrs: { color: 'mint', icon: 'check', variant: 'soft' },
                content: [
                  {
                    type: 'paragraph',
                    content: [
                      { type: 'text', marks: [{ type: 'bold' }], text: 'Consejo / Éxito: ' },
                      { type: 'text', text: 'Práctica recomendada o hito alcanzado.' }
                    ]
                  }
                ]
              },
              { type: 'paragraph' }
            ])
            .run()
          break
        case 'toggle':
          editor.commands.insertContent(
            `<details class="toggle-block my-2.5 p-2.5 bg-[var(--app-bg-secondary)] border border-[var(--app-border)] rounded-md cursor-pointer">
              <summary class="font-medium text-[var(--app-text-primary)] text-sm">Elemento desplegable</summary>
              <div class="mt-1.5 text-[var(--app-text-secondary)] pl-3 border-l border-[var(--app-border-strong)] text-sm">Contenido oculto por defecto...</div>
            </details><p></p>`
          )
          break
        case 'table':
          editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
          toast.success('Tabla interactiva insertada')
          break
        case 'notion-table':
          handleActivateNotionView('table')
          break
        case 'notion-board':
          handleActivateNotionView('board')
          break
        case 'notion-list':
          handleActivateNotionView('list')
          break
        case 'notion-timeline':
          handleActivateNotionView('timeline')
          break
        case 'notion-calendar':
          handleActivateNotionView('calendar')
          break
        case 'notion-gallery':
          handleActivateNotionView('gallery')
          break
        case 'emoji':
          setIsBodyEmojiPickerOpen(true)
          break
        case 'bookmark':
          setIsBookmarkModalOpen(true)
          break
        case 'embed-doc':
          setIsEmbedDocModalOpen(true)
          break
        case 'math':
          setIsMathModalOpen(true)
          break
        case 'image':
          editorImageInputRef.current?.click()
          break
      }
      setSlashMenuOpen(false)
    },
    [editor]
  )

  const handleInsertBookmark = () => {
    if (!editor || !bookmarkUrl || readOnly) return
    const finalUrl = sanitizeExternalHttpUrl(bookmarkUrl)
    const manualTitle = bookmarkTitle.trim()
    const manualDesc = bookmarkDesc.trim()

    editor
      .chain()
      .focus()
      .insertContent([
        {
          type: 'linkPreview',
          attrs: {
            url: finalUrl,
            title: manualTitle,
            description: manualDesc,
            loading: !manualTitle
          }
        },
        { type: 'paragraph' }
      ])
      .run()

    setIsBookmarkModalOpen(false)
    setBookmarkUrl('')
    setBookmarkTitle('')
    setBookmarkDesc('')
    toast.success('Marcador web insertado')
  }

  const handleInsertEmbedDoc = (targetNote: WorkspaceItem) => {
    if (!editor || readOnly) return
    const noteTitle = targetNote.title || 'Untitled'
    editor
      .chain()
      .focus()
      .insertContent([
        {
          type: 'noteLinkCard',
          attrs: { noteId: targetNote.id, noteTitle }
        },
        { type: 'paragraph' }
      ])
      .run()
    setIsEmbedDocModalOpen(false)
    setEmbedDocSearch('')
    toast.success(`Nota "${noteTitle}" vinculada`)
  }

  const handleInsertMath = () => {
    if (!editor || readOnly) return
    const formula = mathFormula.trim() || 'E = mc^2'
    editor
      .chain()
      .focus()
      .insertContent([
        { type: 'mathBlock', attrs: { latex: formula } },
        { type: 'paragraph' }
      ])
      .run()
    setIsMathModalOpen(false)
    toast.success('Fórmula LaTeX insertada')
  }

  const handleCopyCodeSnippet = () => {
    if (!editor) return
    const { from } = editor.state.selection
    const node = editor.state.doc.nodeAt(from)
    if (node && node.type.name === 'codeBlock') {
      navigator.clipboard.writeText(node.textContent)
      toast.success('Código copiado al portapapeles')
    } else {
      const codeDom = editor.view.dom.querySelector('pre code')
      if (codeDom?.textContent) {
        navigator.clipboard.writeText(codeDom.textContent)
        toast.success('Código copiado al portapapeles')
      }
    }
  }

  const slashMenuItems = [
    { id: 'emoji', title: 'Emoji de Apple', desc: 'Insertar un emoji Apple de la lista completa (1,870 emojis)', icon: <AppleEmoji emoji="✨" size={16} /> },
    { id: 'notion-table', title: 'Table (Notion)', desc: 'Vista de tabla estructurada con columnas interactivas', icon: <NotionTableIcon className="w-4 h-4 text-[var(--app-accent)]" /> },
    { id: 'notion-board', title: 'Board (Notion)', desc: 'Tablero Kanban de tarjetas agrupadas por estado', icon: <NotionBoardIcon className="w-4 h-4 text-amber-500" /> },
    { id: 'notion-list', title: 'List (Notion)', desc: 'Lista limpia con checkboxes y estados', icon: <NotionListIcon className="w-4 h-4 text-emerald-500" /> },
    { id: 'notion-timeline', title: 'Timeline (Notion)', desc: 'Cronograma horizontal estilo diagrama de Gantt', icon: <NotionTimelineIcon className="w-4 h-4 text-purple-500" /> },
    { id: 'notion-calendar', title: 'Calendar (Notion)', desc: 'Calendario mensual interactivo con eventos', icon: <NotionCalendarIcon className="w-4 h-4 text-rose-500" /> },
    { id: 'notion-gallery', title: 'Gallery (Notion)', desc: 'Mosaico visual de tarjetas con portadas', icon: <NotionGalleryIcon className="w-4 h-4 text-sky-500" /> },
    { id: 'h1', title: 'Título 1', desc: 'Encabezado principal de sección', icon: <Heading1Icon className="w-4 h-4 text-[#1e96eb]" /> },
    { id: 'h2', title: 'Título 2', desc: 'Subtítulo mediano', icon: <Heading2Icon className="w-4 h-4 text-[#1e96eb]" /> },
    { id: 'h3', title: 'Título 3', desc: 'Subtítulo pequeño', icon: <Heading3Icon className="w-4 h-4 text-[#1e96eb]" /> },
    { id: 'bookmark', title: 'Marcador Web (Bookmark)', desc: 'Tarjeta interactiva de enlace con vista previa', icon: <LinkIcon className="w-4 h-4 text-sky-500" /> },
    { id: 'embed-doc', title: 'Incrustar Documento (Linked Doc)', desc: 'Referencia visual conectada a otra nota', icon: <PageIcon className="w-4 h-4 text-indigo-500" /> },
    { id: 'image', title: 'Foto / Imagen', desc: 'Subir foto desde PC o celular', icon: <ImageIcon className="w-4 h-4 text-sky-500" /> },
    { id: 'taskList', title: 'Lista de Tareas', desc: 'Checklist interactivo con casillas', icon: <CheckBoxCheckSolidIcon className="w-4 h-4 text-emerald-500" /> },
    { id: 'bulletList', title: 'Lista con Viñetas', desc: 'Lista desordenada estándar', icon: <BulletedListIcon className="w-4 h-4 text-[var(--affine-text-secondary-color)]" /> },
    { id: 'toggle', title: 'Lista Desplegable', desc: 'Bloque colapsable estilo AFFiNE', icon: <ToggleDownIcon className="w-4 h-4 text-indigo-500" /> },
    { id: 'inline-chip', title: 'Cápsula / Etiqueta inline', desc: 'Inserción pequeña con color, forma e ícono dentro del texto', icon: <Tag size={16} weight="duotone" className="text-[#d97757]" /> },
    { id: 'callout-note', title: 'Bloque Destacado (Callout)', desc: 'Caja suave con ícono y color personalizable', icon: <Coffee size={16} weight="regular" className="text-[var(--app-text-secondary)]" /> },
    { id: 'callout-idea', title: 'Destacado: Idea', desc: 'Bloque ámbar editable con ícono', icon: <InformationIcon className="w-4 h-4 text-amber-500" /> },
    { id: 'callout-info', title: 'Destacado: Nota', desc: 'Bloque cielo para contexto importante', icon: <InformationIcon className="w-4 h-4 text-[#1e96eb]" /> },
    { id: 'callout-success', title: 'Destacado: Éxito', desc: 'Bloque menta para consejos o hitos', icon: <CheckBoxCheckSolidIcon className="w-4 h-4 text-emerald-500" /> },
    { id: 'callout-warning', title: 'Destacado: Alerta', desc: 'Bloque rosa para avisos críticos', icon: <InformationIcon className="w-4 h-4 text-rose-500" /> },
    { id: 'codeBlock', title: 'Bloque de Código', desc: 'Contenedor monoespaciado para código', icon: <CodeIcon className="w-4 h-4 text-purple-500" /> },
    { id: 'html-embed', title: 'Dashboard / HTML Interactivo', desc: 'Inserta dashboards, gráficos o tablas interactivas en HTML/CSS/JS', icon: <Sparkle size={16} weight="duotone" className="text-indigo-500" /> },
    { id: 'table', title: 'Tabla / Matriz', desc: 'Tabla interactiva de 3 columnas', icon: <TableIcon className="w-4 h-4 text-indigo-500" /> },
    { id: 'math', title: 'Fórmula Matemática', desc: 'Bloque de notación LaTeX', icon: <CodeIcon className="w-4 h-4 text-pink-500" /> },
    { id: 'blockquote', title: 'Cita', desc: 'Párrafo en bloque destacado', icon: <QuoteIcon className="w-4 h-4 text-[var(--affine-text-secondary-color)]" /> },
    { id: 'divider', title: 'Separador Horizontal', desc: 'Línea de división de contenido', icon: <DividerIcon className="w-4 h-4 text-[var(--affine-text-secondary-color)]" /> }
  ].filter((item) => item.title.toLowerCase().includes(slashFilter.toLowerCase()) || item.desc.toLowerCase().includes(slashFilter.toLowerCase()))

  // Default to 'full' so the editor occupies the screen gracefully without huge empty black sidebars
  const effectivePageWidth = workspace.pageWidth || 'full'

  const handleTogglePageWidth = async () => {
    if (readOnly) return
    const nextWidth = effectivePageWidth === 'full' ? 'standard' : effectivePageWidth === 'wide' ? 'full' : 'wide'
    await db.workspaces.update(workspace.id, {
      pageWidth: nextWidth,
      updatedAt: Date.now(),
      syncStatus: 'pending'
    })
    syncEngine.scheduleSync(500)
    toast.success(
      nextWidth === 'full'
        ? 'Ancho completo activado (rellenando pantalla)'
        : nextWidth === 'wide'
        ? 'Ancho amplio activado'
        : 'Ancho estándar activado'
    )
  }

  const pageWidthClass =
    effectivePageWidth === 'standard'
      ? 'max-w-4xl px-4 sm:px-8'
      : effectivePageWidth === 'wide'
      ? 'max-w-6xl px-4 sm:px-8 md:px-12'
      : 'max-w-full w-full px-4 sm:px-8 md:px-12 lg:px-16 xl:px-20'

  if (!editor) return null

  return (
    <div className="sn-editor-surface flex flex-col h-full bg-[var(--app-bg-primary)] overflow-y-auto text-[var(--app-text-primary)] select-text relative">
      {/* Hidden file input for inline image uploads (always mounted regardless of toolbar visibility) */}
      {!hideEditControls && (
        <input
          type="file"
          ref={editorImageInputRef}
          onChange={handleEditorImageUpload}
          accept="image/*"
          multiple
          className="hidden"
        />
      )}

      {/* Optional Minimalist Formatting Toolbar (hidden by default; toggled from `··· -> Barra de formato`) */}
      {!hideEditControls && showFormattingToolbar && (
        <div className="sticky top-0 z-20 w-full px-3 sm:px-6 h-10 bg-[var(--app-bg-primary)]/95 backdrop-blur-md border-b border-[var(--app-border)] flex items-center justify-between gap-2 select-none shrink-0">
          <div className="flex items-center gap-0.5 flex-1 min-w-0 overflow-x-auto no-scrollbar">
            {/* Quick insert block button */}
            <button
              type="button"
              onClick={() => {
                setSlashMenuOpen(!slashMenuOpen)
                setSlashFilter('')
              }}
              className="h-7 px-2 rounded-md text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition flex items-center gap-1 text-xs font-medium cursor-pointer shrink-0"
              title="Insertar bloques de contenido (/)"
            >
              <PlusIcon className="w-3.5 h-3.5 text-[var(--app-accent)]" />
              <span>Bloque</span>
            </button>

            {/* Notion Views Dropdown */}
            <div className="relative shrink-0">
              <button
                ref={notionButtonRef}
                type="button"
                onClick={() => setIsNotionMenuOpen((prev) => !prev)}
                className="h-7 px-2 rounded-md text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition flex items-center gap-1 text-xs font-medium cursor-pointer shrink-0"
                title="Vistas (Tabla, Tablero, Lista, Línea de tiempo, Calendario, Galería)"
              >
                <NotionTableIcon className="w-3.5 h-3.5 text-[var(--app-accent)]" />
                <span>Vistas</span>
                <ChevronDown className="w-3 h-3 opacity-60" />
              </button>
            </div>

            <span className="w-px h-4 bg-[var(--app-divider)] mx-1 shrink-0" />

            {/* Formato de texto */}
            <div className="inline-flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                aria-label="Negrita"
                aria-pressed={editor.isActive('bold')}
                onClick={() => editor.chain().focus().toggleBold().run()}
                className={`w-7 h-7 rounded-md flex items-center justify-center transition cursor-pointer shrink-0 ${
                  editor.isActive('bold')
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)] font-bold'
                    : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
                }`}
                title="Negrita (Ctrl+B)"
              >
                <BoldIcon className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Cursiva"
                aria-pressed={editor.isActive('italic')}
                onClick={() => editor.chain().focus().toggleItalic().run()}
                className={`w-7 h-7 rounded-md flex items-center justify-center transition cursor-pointer shrink-0 ${
                  editor.isActive('italic')
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)] font-bold'
                    : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
                }`}
                title="Cursiva (Ctrl+I)"
              >
                <ItalicIcon className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Subrayado"
                aria-pressed={editor.isActive('underline')}
                onClick={() => editor.chain().focus().toggleUnderline().run()}
                className={`w-7 h-7 rounded-md flex items-center justify-center transition cursor-pointer shrink-0 ${
                  editor.isActive('underline')
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)] font-bold'
                    : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
                }`}
                title="Subrayado (Ctrl+U)"
              >
                <UnderLineIcon className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Código en línea"
                aria-pressed={editor.isActive('code')}
                onClick={() => editor.chain().focus().toggleCode().run()}
                className={`w-7 h-7 rounded-md flex items-center justify-center transition cursor-pointer shrink-0 ${
                  editor.isActive('code')
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)] font-bold'
                    : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
                }`}
                title="Código en línea"
              >
                <CodeIcon className="w-3.5 h-3.5" />
              </button>
              <button
                ref={toolbarColorBtnRef}
                type="button"
                aria-label="Color de texto"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => toggleTextColorMenu('toolbar')}
                className={`w-7 h-7 rounded-md flex flex-col items-center justify-center transition cursor-pointer shrink-0 ${
                  textColorMenuAnchor === 'toolbar'
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                    : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
                }`}
                title="Color de texto"
              >
                <span className="text-[11px] font-bold leading-none">A</span>
                <span
                  className="w-3.5 h-[2px] rounded-full mt-0.5"
                  style={{ backgroundColor: activeTextColor || 'currentColor' }}
                />
              </button>
            </div>

            <span className="w-px h-4 bg-[var(--app-divider)] mx-1 shrink-0" />

            {/* Alineación */}
            <div className="inline-flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                aria-label="Alinear a la izquierda"
                aria-pressed={editor.isActive({ textAlign: 'left' })}
                onClick={() => editor.chain().focus().setTextAlign('left').run()}
                className={`w-7 h-7 rounded-md flex items-center justify-center transition cursor-pointer shrink-0 ${
                  editor.isActive({ textAlign: 'left' })
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                    : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
                }`}
                title="Alinear a la izquierda"
              >
                <AlignLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Centrar texto"
                aria-pressed={editor.isActive({ textAlign: 'center' })}
                onClick={() => editor.chain().focus().setTextAlign('center').run()}
                className={`w-7 h-7 rounded-md flex items-center justify-center transition cursor-pointer shrink-0 ${
                  editor.isActive({ textAlign: 'center' })
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                    : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
                }`}
                title="Centrar texto"
              >
                <AlignCenter className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Alinear a la derecha"
                aria-pressed={editor.isActive({ textAlign: 'right' })}
                onClick={() => editor.chain().focus().setTextAlign('right').run()}
                className={`w-7 h-7 rounded-md flex items-center justify-center transition cursor-pointer shrink-0 ${
                  editor.isActive({ textAlign: 'right' })
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                    : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
                }`}
                title="Alinear a la derecha"
              >
                <AlignRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Justificar texto"
                aria-pressed={editor.isActive({ textAlign: 'justify' })}
                onClick={() => editor.chain().focus().setTextAlign('justify').run()}
                className={`w-7 h-7 rounded-md flex items-center justify-center transition cursor-pointer shrink-0 ${
                  editor.isActive({ textAlign: 'justify' })
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                    : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
                }`}
                title="Justificar texto"
              >
                <AlignJustify className="w-3.5 h-3.5" />
              </button>
            </div>

            <span className="w-px h-4 bg-[var(--app-divider)] mx-1 shrink-0" />

            {/* Encabezados, Listas e Imagen */}
            <div className="inline-flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                aria-label="Encabezado 1"
                aria-pressed={editor.isActive('heading', { level: 1 })}
                onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
                className={`w-7 h-7 rounded-md flex items-center justify-center transition cursor-pointer shrink-0 ${
                  editor.isActive('heading', { level: 1 })
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)] font-bold'
                    : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
                }`}
                title="Encabezado 1"
              >
                <Heading1Icon className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Encabezado 2"
                aria-pressed={editor.isActive('heading', { level: 2 })}
                onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                className={`w-7 h-7 rounded-md flex items-center justify-center transition cursor-pointer shrink-0 ${
                  editor.isActive('heading', { level: 2 })
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)] font-bold'
                    : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
                }`}
                title="Encabezado 2 (Subtítulo)"
              >
                <Heading2Icon className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Encabezado 3"
                aria-pressed={editor.isActive('heading', { level: 3 })}
                onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
                className={`w-7 h-7 rounded-md flex items-center justify-center transition cursor-pointer shrink-0 ${
                  editor.isActive('heading', { level: 3 })
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)] font-bold'
                    : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
                }`}
                title="Encabezado 3 (Sección menor)"
              >
                <Heading3Icon className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Lista de viñetas"
                aria-pressed={editor.isActive('bulletList')}
                onClick={() => editor.chain().focus().toggleBulletList().run()}
                className={`w-7 h-7 rounded-md flex items-center justify-center transition cursor-pointer shrink-0 ${
                  editor.isActive('bulletList')
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)] font-bold'
                    : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
                }`}
                title="Lista de viñetas"
              >
                <BulletedListIcon className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Lista de tareas"
                aria-pressed={editor.isActive('taskList')}
                onClick={() => editor.chain().focus().toggleTaskList().run()}
                className={`w-7 h-7 rounded-md flex items-center justify-center transition cursor-pointer shrink-0 ${
                  editor.isActive('taskList')
                    ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)] font-bold'
                    : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
                }`}
                title="Lista de tareas"
              >
                <CheckBoxCheckSolidIcon className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Añadir foto"
                onClick={() => editorImageInputRef.current?.click()}
                className="w-7 h-7 rounded-md flex items-center justify-center transition cursor-pointer text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] shrink-0"
                title="Añadir foto"
              >
                <ImageIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleTogglePageWidth}
              className="h-7 px-2 rounded-md text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition flex items-center gap-1 text-xs font-medium cursor-pointer shrink-0"
              title={`Ancho de página: ${effectivePageWidth === 'full' ? 'Completo' : effectivePageWidth === 'wide' ? 'Amplio' : 'Estándar'}. Clic para alternar`}
            >
              {effectivePageWidth === 'full' ? (
                <Minimize2 className="w-3.5 h-3.5 text-[var(--app-accent)]" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5 opacity-70" />
              )}
              <span className="hidden md:inline">
                {effectivePageWidth === 'full' ? 'Completo' : effectivePageWidth === 'wide' ? 'Amplio' : 'Estándar'}
              </span>
            </button>
            {saveStatus === 'saving' && (
              <span className="text-[11px] font-mono text-[var(--app-text-muted)] px-1.5">
                Guardando…
              </span>
            )}
          </div>
        </div>
      )}

      {/* Notion Views Dropdown Portal (works from both hover page controls and optional toolbar) */}
      <NotionViewsDropdown
        isOpen={isNotionMenuOpen}
        onClose={() => setIsNotionMenuOpen(false)}
        onSelectView={handleActivateNotionView}
        currentView={databaseData?.activeView}
        anchorRef={notionButtonRef}
        usePortal
      />

      {/* Interactive Sticky Code Block Toolbar when inside a code block */}
      {editor.isActive('codeBlock') && (
        <div
          className={`sticky ${
            showFormattingToolbar ? 'top-10' : 'top-0'
          } z-20 flex items-center justify-center py-1.5 px-3 bg-[var(--affine-background-primary-color)]/95 border-b border-[var(--affine-border-color)] backdrop-blur-md`}
        >
          <div className="flex items-center gap-2 p-1.5 rounded-xl bg-[var(--affine-background-secondary-color)] border border-[var(--affine-border-color)] text-xs text-[var(--affine-text-primary-color)] shadow-xs">
            <CodeIcon className="w-4 h-4 text-purple-400 ml-1" />
            <span className="text-[10px] uppercase font-bold text-[var(--affine-text-secondary-color)]">
              Lenguaje:
            </span>
            <select
              value={codeLanguage}
              onChange={(e) => {
                setCodeLanguage(e.target.value)
                editor.chain().focus().updateAttributes('codeBlock', { language: e.target.value }).run()
              }}
              className="bg-[var(--affine-background-primary-color)] text-[var(--affine-text-primary-color)] text-xs rounded-lg px-2 py-1 border border-[var(--affine-border-color)] outline-none"
            >
              <option value="javascript">JavaScript</option>
              <option value="typescript">TypeScript</option>
              <option value="python">Python</option>
              <option value="html">HTML</option>
              <option value="css">CSS</option>
              <option value="sql">SQL</option>
              <option value="json">JSON</option>
              <option value="rust">Rust</option>
              <option value="go">Go</option>
              <option value="bash">Bash / Shell</option>
              <option value="markdown">Markdown</option>
            </select>

            <button
              onClick={handleCopyCodeSnippet}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--affine-hover-color)] hover:bg-[#1e96eb] hover:text-white text-[var(--affine-text-primary-color)] transition text-xs font-medium ml-1"
              title="Copiar código al portapapeles"
            >
              <CopyIcon className="w-3.5 h-3.5" />
              <span>Copiar código</span>
            </button>
          </div>
        </div>
      )}

      {/* Floating Text Selection Bubble Toolbar (Responsive, Auto-Flip, Zero-Stuck) */}
      <FloatingSelectionMenu
        editor={editor}
        workspaceId={workspace.id}
        readOnly={readOnly}
        activeTextColor={activeTextColor}
        isColorPickerOpen={textColorMenuAnchor === 'floating'}
        colorBtnRef={floatingColorBtnRef}
        onToggleColorPicker={() => toggleTextColorMenu('floating')}
        onOpenEmojiPicker={() => setIsBodyEmojiPickerOpen(true)}
        onAddInlineComment={readOnly ? undefined : handleStartInlineComment}
      />

      {/* Text Color Picker Popover */}
      {textColorMenuAnchor &&
        textColorPopoverPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={textColorPopoverRef}
            data-text-color-popover="true"
            style={{
              position: 'fixed',
              top: `${textColorPopoverPos.top}px`,
              left: `${textColorPopoverPos.left}px`
            }}
            className="z-[120] w-[216px] p-2.5 rounded-2xl border border-black/10 dark:border-white/15 bg-white/95 dark:bg-[#1e1f24]/95 backdrop-blur-xl shadow-xl animate-in fade-in zoom-in-95 duration-100 select-none"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold text-neutral-600 dark:text-zinc-300">
                Color de texto
              </span>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={resetTextColor}
                className="text-[10.5px] font-medium px-2 py-0.5 rounded-full text-neutral-600 hover:text-neutral-900 dark:text-zinc-300 dark:hover:text-white bg-black/5 hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15 transition cursor-pointer"
                title="Volver al color predeterminado"
              >
                Predeterminado
              </button>
            </div>

            <div className="grid grid-cols-5 gap-2 mb-2.5">
              {TEXT_COLOR_PALETTE.map((c) => {
                const isActive = activeTextColor?.toLowerCase() === c.hex.toLowerCase()
                return (
                  <button
                    key={c.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyTextColor(c.hex)}
                    className={`w-7 h-7 rounded-full transition-transform hover:scale-110 active:scale-95 cursor-pointer border border-black/10 dark:border-white/15 ${
                      isActive ? 'ring-2 ring-[var(--app-accent)] ring-offset-2 ring-offset-white dark:ring-offset-[#1e1f24]' : ''
                    }`}
                    style={{ backgroundColor: c.hex }}
                    title={c.label}
                  />
                )
              })}
            </div>

            <label className="flex items-center justify-between gap-2 pt-2 border-t border-black/8 dark:border-white/10 cursor-pointer group">
              <span className="text-[11px] font-medium text-neutral-600 dark:text-zinc-300 group-hover:text-neutral-900 dark:group-hover:text-white transition">
                Personalizado
              </span>
              <div className="flex items-center gap-1.5">
                {activeTextColor && (
                  <span className="text-[10px] font-mono text-neutral-500 dark:text-zinc-400 uppercase">
                    {activeTextColor}
                  </span>
                )}
                <input
                  type="color"
                  value={activeTextColor && /^#[0-9a-f]{6}$/i.test(activeTextColor) ? activeTextColor : '#3b82f6'}
                  onChange={(e) => {
                    editor?.chain().focus().setMark('color', { color: e.target.value }).run()
                  }}
                  className="w-6 h-6 rounded-full cursor-pointer border-0 bg-transparent p-0"
                  title="Elegir color personalizado"
                />
              </div>
            </label>
          </div>,
          document.body
        )}

      {/* Body Emoji Picker Modal */}
      {isBodyEmojiPickerOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-100"
          onClick={() => setIsBodyEmojiPickerOpen(false)}
        >
          <div onClick={(e) => e.stopPropagation()} className="relative">
            <EmojiPickerPopover
              isOpen={isBodyEmojiPickerOpen}
              onClose={() => setIsBodyEmojiPickerOpen(false)}
              onSelectEmoji={(emoji) => {
                editor?.commands.insertContent(emoji)
                setIsBodyEmojiPickerOpen(false)
              }}
              title="Insertar Emoji Apple en la Nota"
              isModal={true}
            />
          </div>
        </div>,
        document.body
      )}

      {/* Slash Menu Popover Dialog (Notion Style) */}
      {slashMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/10"
          onClick={() => setSlashMenuOpen(false)}
        >
          <div
            style={
              slashMenuPos && typeof window !== 'undefined' && window.innerWidth >= 640
                ? {
                    position: 'fixed',
                    left: `${Math.min(window.innerWidth - 380, Math.max(20, slashMenuPos.x))}px`,
                    top: `${Math.min(window.innerHeight - 380, Math.max(20, slashMenuPos.y))}px`
                  }
                : undefined
            }
            className={`w-[calc(100vw-24px)] sm:w-full max-w-sm bg-white/95 dark:bg-[#1a1b1e]/95 border border-black/[0.08] dark:border-white/[0.1] rounded-2xl sm:rounded-3xl shadow-2xl backdrop-blur-2xl overflow-hidden flex flex-col max-h-[min(340px,50vh)] sm:max-h-[380px] p-1.5 sm:p-2 animate-in fade-in zoom-in-95 duration-100 ${
              !slashMenuPos || (typeof window !== 'undefined' && window.innerWidth < 640)
                ? 'fixed bottom-4 sm:top-24 left-1/2 -translate-x-1/2'
                : ''
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Search filter input */}
            <div className="p-1.5 sm:p-2 border-b border-black/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-1.5 sm:gap-2">
              <input
                autoFocus
                type="text"
                value={slashFilter}
                onChange={(e) => {
                  setSlashFilter(e.target.value)
                  setSelectedSlashIdx(0)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault()
                    setSelectedSlashIdx((prev) => Math.min(slashMenuItems.length - 1, prev + 1))
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault()
                    setSelectedSlashIdx((prev) => Math.max(0, prev - 1))
                  } else if (e.key === 'Enter') {
                    e.preventDefault()
                    if (slashMenuItems[selectedSlashIdx]) {
                      insertBlock(slashMenuItems[selectedSlashIdx].id)
                    }
                  } else if (e.key === 'Escape') {
                    setSlashMenuOpen(false)
                  }
                }}
                placeholder="Filtrar bloques..."
                className="w-full bg-black/[0.04] dark:bg-white/[0.06] rounded-full px-3 sm:px-3.5 py-1 sm:py-1.5 text-[11px] sm:text-xs text-[var(--app-text-primary)] placeholder:text-neutral-400 outline-none font-sans"
              />
              <button
                onClick={() => setSlashMenuOpen(false)}
                className="p-1 sm:p-1.5 rounded-full text-neutral-400 hover:text-neutral-800 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
              >
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Blocks menu list */}
            <div className="overflow-y-auto p-1 sm:p-1.5 space-y-0.5 sm:space-y-1 custom-scrollbar">
              {slashMenuItems.length === 0 ? (
                <div className="py-5 text-center text-xs text-neutral-400">
                  No se encontraron bloques para "{slashFilter}"
                </div>
              ) : (
                slashMenuItems.map((item, idx) => (
                  <button
                    key={item.id}
                    onClick={() => insertBlock(item.id)}
                    className={`w-full text-left p-1.5 sm:p-2 rounded-xl sm:rounded-2xl transition flex items-center gap-2 sm:gap-3 group text-xs cursor-pointer active:scale-[0.98] ${
                      idx === selectedSlashIdx ? 'bg-black/[0.06] dark:bg-white/[0.08] ring-1 ring-neutral-400' : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="p-1.5 sm:p-2 rounded-lg sm:rounded-xl bg-black/[0.04] dark:bg-white/[0.06] text-neutral-700 dark:text-neutral-200 group-hover:scale-105 shrink-0 transition">
                      {item.icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-neutral-800 dark:text-neutral-100 group-hover:text-[var(--app-accent)] transition text-xs sm:text-sm">
                        {item.title}
                      </div>
                      <div className="text-[11px] sm:text-xs text-neutral-500 truncate">{item.desc}</div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Insert Bookmark Card */}
      {isBookmarkModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-100">
          <div className="w-[calc(100vw-32px)] max-w-md bg-[var(--affine-background-overlay-panel-color)] border border-[var(--affine-border-color)] rounded-2xl shadow-[var(--affine-popover-shadow)] p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <LinkIcon className="w-5 h-5 text-sky-500" />
                <h3 className="font-bold text-sm text-[var(--affine-text-primary-color)]">
                  Insertar Marcador Web (Bookmark)
                </h3>
              </div>
              <button
                onClick={() => setIsBookmarkModalOpen(false)}
                className="p-1 rounded-lg text-[var(--affine-text-secondary-color)] hover:bg-[var(--affine-hover-color)]"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[var(--affine-text-secondary-color)] mb-1 font-medium">
                  URL del sitio web:
                </label>
                <input
                  type="url"
                  autoFocus
                  value={bookmarkUrl}
                  onChange={(e) => setBookmarkUrl(e.target.value)}
                  placeholder="https://ejemplo.com/articulo"
                  className="w-full px-3 py-2 rounded-xl bg-[var(--affine-background-secondary-color)] border border-[var(--affine-border-color)] text-[var(--affine-text-primary-color)] outline-none focus:border-[#1e96eb]"
                />
              </div>

              <div>
                <label className="block text-[var(--affine-text-secondary-color)] mb-1 font-medium">
                  Título de la tarjeta (opcional):
                </label>
                <input
                  type="text"
                  value={bookmarkTitle}
                  onChange={(e) => setBookmarkTitle(e.target.value)}
                  placeholder="Mi artículo o recurso favorito"
                  className="w-full px-3 py-2 rounded-xl bg-[var(--affine-background-secondary-color)] border border-[var(--affine-border-color)] text-[var(--affine-text-primary-color)] outline-none focus:border-[#1e96eb]"
                />
              </div>

              <div>
                <label className="block text-[var(--affine-text-secondary-color)] mb-1 font-medium">
                  Descripción (opcional):
                </label>
                <textarea
                  rows={2}
                  value={bookmarkDesc}
                  onChange={(e) => setBookmarkDesc(e.target.value)}
                  placeholder="Breve resumen o notas sobre este enlace..."
                  className="w-full px-3 py-2 rounded-xl bg-[var(--affine-background-secondary-color)] border border-[var(--affine-border-color)] text-[var(--affine-text-primary-color)] outline-none focus:border-[#1e96eb] resize-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--affine-divider-color)]">
              <button
                onClick={() => setIsBookmarkModalOpen(false)}
                className="px-3.5 py-1.5 rounded-xl text-xs text-[var(--affine-text-secondary-color)] hover:bg-[var(--affine-hover-color)] transition"
              >
                Cancelar
              </button>
              <button
                disabled={!bookmarkUrl.trim()}
                onClick={handleInsertBookmark}
                className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-[#1e96eb] hover:bg-[#1880ca] text-white disabled:opacity-40 transition shadow-xs"
              >
                Insertar marcador
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Insert Embed Document Card */}
      {isEmbedDocModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-100">
          <div className="w-[calc(100vw-32px)] max-w-md bg-[var(--affine-background-overlay-panel-color)] border border-[var(--affine-border-color)] rounded-2xl shadow-[var(--affine-popover-shadow)] p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <PageIcon className="w-5 h-5 text-indigo-500" />
                <h3 className="font-bold text-sm text-[var(--affine-text-primary-color)]">
                  Incrustar Documento (Linked Doc)
                </h3>
              </div>
              <button
                onClick={() => setIsEmbedDocModalOpen(false)}
                className="p-1 rounded-lg text-[var(--affine-text-secondary-color)] hover:bg-[var(--affine-hover-color)]"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            <input
              type="text"
              autoFocus
              value={embedDocSearch}
              onChange={(e) => setEmbedDocSearch(e.target.value)}
              placeholder="Buscar página para incrustar..."
              className="w-full px-3 py-2 rounded-xl bg-[var(--affine-background-secondary-color)] border border-[var(--affine-border-color)] text-xs text-[var(--affine-text-primary-color)] outline-none focus:border-[#1e96eb]"
            />

            <div className="max-h-60 overflow-y-auto space-y-1.5 text-xs py-1">
              {allWorkspaces
                .filter((w) => w.id !== workspace.id && !w.isDeleted)
                .filter((w) => !embedDocSearch || (w.title || '').toLowerCase().includes(embedDocSearch.toLowerCase()))
                .map((ws) => (
                  <div
                    key={ws.id}
                    onClick={() => handleInsertEmbedDoc(ws)}
                    className="p-2.5 rounded-xl bg-[var(--affine-background-secondary-color)] hover:bg-[var(--affine-hover-color)] border border-[var(--affine-border-color)] cursor-pointer transition flex items-center justify-between group"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="shrink-0"><AppleEmoji emoji={ws.icon || '📄'} size={20} /></span>
                      <div className="min-w-0">
                        <div className="font-semibold text-xs text-[var(--affine-text-primary-color)] group-hover:text-[#1e96eb] truncate">
                          {renderWithAppleEmoji(ws.title || 'Untitled')}
                        </div>
                        <div className="text-[10px] text-[var(--affine-text-secondary-color)] truncate">
                          {ws.informationContent || 'Página de Seven Note'}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] text-[#1e96eb] font-semibold px-2 py-0.5 rounded-md bg-[#1e96eb]/10 group-hover:bg-[#1e96eb] group-hover:text-white transition">
                      Incrustar
                    </span>
                  </div>
                ))}
            </div>

            <div className="flex justify-end pt-2 border-t border-[var(--affine-divider-color)]">
              <button
                onClick={() => setIsEmbedDocModalOpen(false)}
                className="px-3.5 py-1.5 rounded-xl text-xs text-[var(--affine-text-secondary-color)] hover:bg-[var(--affine-hover-color)] transition"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Insert LaTeX Math Formula */}
      {isMathModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-100">
          <div className="w-[calc(100vw-32px)] max-w-md bg-[var(--affine-background-overlay-panel-color)] border border-[var(--affine-border-color)] rounded-2xl shadow-[var(--affine-popover-shadow)] p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CodeIcon className="w-5 h-5 text-pink-500" />
                <h3 className="font-bold text-sm text-[var(--affine-text-primary-color)]">
                  Fórmula Matemática (LaTeX)
                </h3>
              </div>
              <button
                onClick={() => setIsMathModalOpen(false)}
                className="p-1 rounded-lg text-[var(--affine-text-secondary-color)] hover:bg-[var(--affine-hover-color)]"
              >
                <CloseIcon className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <span className="text-[var(--affine-text-secondary-color)] font-medium">Plantillas rápidas:</span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'Relatividad', val: 'E = mc^2' },
                  { label: 'Cuadrática', val: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}' },
                  { label: 'Euler', val: 'e^{i\\pi} + 1 = 0' },
                  { label: 'Integral', val: '\\int_{-\\infty}^{\\infty} e^{-x^2} dx = \\sqrt{\\pi}' },
                  { label: 'Matriz 2x2', val: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}' }
                ].map((item) => (
                  <button
                    key={item.label}
                    onClick={() => setMathFormula(item.val)}
                    className="px-2 py-1 rounded-lg bg-[var(--affine-background-secondary-color)] hover:bg-[#1e96eb] hover:text-white border border-[var(--affine-border-color)] text-[11px] transition"
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="pt-2">
                <label className="block text-[var(--affine-text-secondary-color)] mb-1 font-medium">
                  Expresión LaTeX:
                </label>
                <textarea
                  rows={3}
                  value={mathFormula}
                  onChange={(e) => setMathFormula(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[var(--affine-background-secondary-color)] border border-[var(--affine-border-color)] font-mono text-xs text-indigo-300 outline-none focus:border-[#1e96eb] resize-none"
                />
              </div>

              {/* Live Preview */}
              <div className="p-3 rounded-xl bg-zinc-950/80 border border-zinc-800 text-center font-mono text-xs text-indigo-200">
                $$ {mathFormula} $$
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--affine-divider-color)]">
              <button
                onClick={() => setIsMathModalOpen(false)}
                className="px-3.5 py-1.5 rounded-xl text-xs text-[var(--affine-text-secondary-color)] hover:bg-[var(--affine-hover-color)] transition"
              >
                Cancelar
              </button>
              <button
                onClick={handleInsertMath}
                className="px-4 py-1.5 rounded-xl text-xs font-semibold bg-[#1e96eb] hover:bg-[#1880ca] text-white transition shadow-xs"
              >
                Insertar fórmula
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 1. Cover Banner (Notion Style) */}
      {workspace.hasCover && (
        <div className="relative w-full h-44 sm:h-52 md:h-64 group/cover select-none shrink-0 overflow-hidden transition-all duration-300">
          {workspace.coverType === 'bannerText' ? (
            <div
              className="absolute inset-0 flex flex-col items-center justify-center transition-colors duration-300"
              style={{ backgroundColor: workspace.coverColor || '#ffffff' }}
            >
              {isEditingBannerText ? (
                <div
                  className="flex flex-col items-center justify-center gap-2 z-20 px-4"
                  onClick={(e) => e.stopPropagation()}
                >
                  <input
                    type="text"
                    value={tempBannerTitle}
                    onChange={(e) => setTempBannerTitle(e.target.value)}
                    placeholder="PROJECTS &"
                    className="font-serif italic tracking-[0.25em] text-lg sm:text-2xl text-center uppercase bg-black/5 dark:bg-white/10 px-3 py-1 rounded-lg border border-neutral-300 dark:border-neutral-600 outline-none w-full max-w-72 sm:max-w-96 text-neutral-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={tempBannerSubtitle}
                    onChange={(e) => setTempBannerSubtitle(e.target.value)}
                    placeholder="SUB-PROJECTS"
                    className="font-serif italic tracking-[0.25em] text-lg sm:text-2xl text-center uppercase bg-black/5 dark:bg-white/10 px-3 py-1 rounded-lg border border-neutral-300 dark:border-neutral-600 outline-none w-full max-w-72 sm:max-w-96 text-neutral-900 dark:text-white"
                  />
                  <div className="flex items-center gap-2 mt-1">
                    <button
                      onClick={async () => {
                        await db.workspaces.update(workspace.id, {
                          coverBannerTitle: tempBannerTitle.trim() || 'PROJECTS &',
                          coverBannerSubtitle: tempBannerSubtitle.trim() || 'SUB-PROJECTS',
                          updatedAt: getSafeTimestamp(workspace.updatedAt),
                          syncStatus: 'pending'
                        })
                        syncEngine.scheduleSync(50)
                        setIsEditingBannerText(false)
                        toast.success('Texto del banner guardado')
                      }}
                      className="px-3 py-1 bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 rounded-lg text-xs font-semibold shadow-xs"
                    >
                      Guardar
                    </button>
                    <button
                      onClick={() => setIsEditingBannerText(false)}
                      className="px-2.5 py-1 bg-neutral-200 dark:bg-neutral-800 text-neutral-700 dark:text-neutral-300 rounded-lg text-xs"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  onClick={() => {
                    if (!readOnly) setIsEditingBannerText(true)
                  }}
                  className="flex flex-col items-center justify-center cursor-pointer hover:opacity-85 transition select-text px-4 max-w-full"
                  title="Clic para editar el texto del banner"
                >
                  <span
                    className="font-serif italic tracking-[0.18em] sm:tracking-[0.25em] text-xl sm:text-3xl md:text-4xl uppercase font-light leading-snug drop-shadow-2xs text-center break-words max-w-full"
                    style={{
                      color:
                        workspace.coverColor === '#18181b'
                          ? '#f4f4f5'
                          : '#18181b'
                    }}
                  >
                    {workspace.coverBannerTitle || 'PROJECTS &'}
                  </span>
                  <span
                    className="font-serif italic tracking-[0.18em] sm:tracking-[0.25em] text-xl sm:text-3xl md:text-4xl uppercase font-light leading-snug drop-shadow-2xs text-center mt-0.5 break-words max-w-full"
                    style={{
                      color:
                        workspace.coverColor === '#18181b'
                          ? '#f4f4f5'
                          : '#18181b'
                    }}
                  >
                    {workspace.coverBannerSubtitle || 'SUB-PROJECTS'}
                  </span>
                </div>
              )}
            </div>
          ) : workspace.coverType === 'image' && workspace.coverUrl && !coverImgError ? (
            <img
              src={workspace.coverUrl}
              alt=""
              onError={() => setCoverImgError(true)}
              className="w-full h-full object-cover"
              style={{ objectPosition: `center ${workspace.coverPosition || 50}%` }}
            />
          ) : (
            <div
              className="w-full h-full"
              style={{
                background:
                  workspace.coverColor ||
                  'linear-gradient(135deg, #27272a 0%, #18181b 100%)'
              }}
            />
          )}

          {/* Smooth linear gradient fade into note background */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 -bottom-px h-24 sm:h-28 md:h-36 z-[5]"
            style={{
              background:
                'linear-gradient(to bottom, transparent 0%, color-mix(in srgb, var(--app-bg-primary) 22%, transparent) 38%, color-mix(in srgb, var(--app-bg-primary) 70%, transparent) 74%, var(--app-bg-primary) 98%, var(--app-bg-primary) 100%)'
            }}
          />

          {/* Banner Hover Floating Controls (always accessible on touch/mobile) */}
          {!hideEditControls && (
            <div className="absolute right-2.5 sm:right-4 bottom-2.5 sm:bottom-3 flex items-center gap-1 sm:gap-1.5 opacity-95 sm:opacity-0 sm:group-hover/cover:opacity-100 transition-opacity bg-black/65 dark:bg-neutral-900/85 backdrop-blur-md px-2 sm:px-2.5 py-1 rounded-xl text-white shadow-lg z-20">
              <button
                onClick={() => setIsCoverPickerOpen(true)}
                className="flex items-center gap-1 px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs hover:bg-white/20 rounded-lg transition font-medium cursor-pointer"
              >
                <Palette className="w-3.5 h-3.5" />
                <span className="hidden xs:inline sm:inline">Cambiar portada</span>
                <span className="xs:hidden sm:hidden">Portada</span>
              </button>
              {workspace.coverType === 'bannerText' && (
                <button
                  onClick={() => setIsEditingBannerText(true)}
                  className="flex items-center gap-1 px-2 sm:px-2.5 py-1 text-[11px] sm:text-xs hover:bg-white/20 rounded-lg transition font-medium cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Editar texto</span>
                </button>
              )}
              <button
                onClick={handleRemoveCover}
                className="flex items-center gap-1 px-2 py-1 text-xs hover:bg-rose-500/30 text-rose-300 rounded-lg transition cursor-pointer"
                title="Quitar portada"
                aria-label="Quitar portada"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Document Body Container */}
      <div className={`mx-auto w-full pb-24 ${pageWidthClass} ${workspace.hasCover ? 'pt-0' : 'pt-4 sm:pt-8'}`}>
        {/* Top: Icon & Actions Area */}
        <div
          className={`relative ${
            workspace.hasCover
              ? isImageIcon(workspace.icon)
                ? '-mt-14 sm:-mt-16 mb-3'
                : '-mt-10 sm:-mt-12 mb-3'
              : 'mb-4'
          }`}
        >
          {workspace.icon || workspace.hasCover ? (
            <div className="flex flex-col items-center gap-2 group/icon">
              {/* Clean transparent icon / large Apple emoji / large custom image */}
              <div
                onClick={() => {
                  if (!readOnly) setIsIconModalOpen(true)
                }}
                className={`relative flex items-center justify-center cursor-pointer hover:scale-105 active:scale-95 transition-all duration-200 shrink-0 z-10 ${
                  isImageIcon(workspace.icon)
                    ? 'w-28 h-28 sm:w-32 sm:h-32'
                    : 'w-16 h-16 sm:w-[72px] sm:h-[72px]'
                }`}
                title="Cambiar icono de la nota"
              >
                {renderNoteIcon(
                  workspace.icon || 'folder',
                  isImageIcon(workspace.icon) ? 128 : 64,
                  'text-[var(--app-text-primary)]'
                )}

                {!hideEditControls && (
                  <div className="absolute -bottom-2 opacity-0 group-hover/icon:opacity-100 transition-opacity bg-neutral-900 text-white text-[10px] font-medium py-0.5 px-2 rounded-full shadow-md whitespace-nowrap pointer-events-none">
                    Cambiar icono
                  </div>
                )}
              </div>

              {/* Action Buttons below icon */}
              {!hideEditControls && (
                <div className="flex flex-wrap items-center justify-center gap-1 pb-1 opacity-90 sm:opacity-0 sm:group-hover/icon:opacity-100 transition-opacity">
                  <button
                    onClick={() => setIsIconModalOpen(true)}
                    className="text-[11px] text-[var(--affine-text-secondary-color)] hover:text-[var(--affine-text-primary-color)] px-2 py-1 rounded-md hover:bg-[var(--affine-hover-color)] transition cursor-pointer"
                  >
                    Cambiar icono
                  </button>
                  <button
                    onClick={handleRemoveIcon}
                    className="text-[11px] text-rose-500 hover:text-rose-600 px-2 py-1 rounded-md hover:bg-rose-500/10 transition cursor-pointer"
                  >
                    Quitar icono
                  </button>
                  {!workspace.hasCover && (
                    <button
                      type="button"
                      onClick={handleAddDefaultCover}
                      className="text-[11px] text-[var(--affine-text-secondary-color)] hover:text-[var(--affine-text-primary-color)] px-2 py-1 rounded-md hover:bg-[var(--affine-hover-color)] transition flex items-center gap-1 cursor-pointer"
                    >
                      <Palette className="w-3 h-3" />
                      <span>Añadir portada</span>
                    </button>
                  )}
                  {!showFormattingToolbar && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setSlashMenuOpen(!slashMenuOpen)
                          setSlashFilter('')
                        }}
                        className="text-[11px] text-[var(--affine-text-secondary-color)] hover:text-[var(--affine-text-primary-color)] px-2 py-1 rounded-md hover:bg-[var(--affine-hover-color)] transition flex items-center gap-1 cursor-pointer"
                        title="Insertar bloque (/)"
                      >
                        <PlusIcon className="w-3 h-3" />
                        <span>Bloque</span>
                      </button>
                      <button
                        ref={notionButtonRef}
                        type="button"
                        onClick={() => setIsNotionMenuOpen((prev) => !prev)}
                        className="text-[11px] text-[var(--affine-text-secondary-color)] hover:text-[var(--affine-text-primary-color)] px-2 py-1 rounded-md hover:bg-[var(--affine-hover-color)] transition flex items-center gap-1 cursor-pointer"
                        title="Añadir vista (Tabla, Tablero, Lista, Calendario, Galería)"
                      >
                        <NotionTableIcon className="w-3 h-3" />
                        <span>Vistas</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          ) : !hideEditControls ? (
            /* Ghost action buttons when neither cover nor icon is present - visible on touch, hover on desktop */
            <div className="flex flex-wrap items-center justify-center gap-1.5 mb-2 opacity-75 sm:opacity-0 sm:hover:opacity-100 sm:focus-within:opacity-100 transition-opacity">
              <button
                type="button"
                onClick={() => setIsIconModalOpen(true)}
                className="flex items-center gap-1.5 text-xs text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] py-1 px-2 rounded-md hover:bg-[var(--app-hover)] transition font-normal cursor-pointer"
              >
                <Smile className="w-3.5 h-3.5" />
                <span>Añadir icono</span>
              </button>
              <button
                type="button"
                onClick={handleAddDefaultCover}
                className="flex items-center gap-1.5 text-xs text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] py-1 px-2 rounded-md hover:bg-[var(--app-hover)] transition font-normal cursor-pointer"
              >
                <Palette className="w-3.5 h-3.5" />
                <span>Añadir portada</span>
              </button>
              {!showFormattingToolbar && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setSlashMenuOpen(!slashMenuOpen)
                      setSlashFilter('')
                    }}
                    className="flex items-center gap-1.5 text-xs text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] py-1 px-2 rounded-md hover:bg-[var(--app-hover)] transition font-normal cursor-pointer"
                    title="Insertar bloque (/)"
                  >
                    <PlusIcon className="w-3.5 h-3.5" />
                    <span>Bloque</span>
                  </button>
                  <button
                    ref={notionButtonRef}
                    type="button"
                    onClick={() => setIsNotionMenuOpen((prev) => !prev)}
                    className="flex items-center gap-1.5 text-xs text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] py-1 px-2 rounded-md hover:bg-[var(--app-hover)] transition font-normal cursor-pointer"
                    title="Añadir vista (Tabla, Tablero, Lista, Calendario, Galería)"
                  >
                    <NotionTableIcon className="w-3.5 h-3.5" />
                    <span>Vistas</span>
                  </button>
                </>
              )}
            </div>
          ) : null}
        </div>

        {/* Big Title - Obsidian Style */}
        <div className="mb-4 grid">
          <div
            aria-hidden="true"
            className="col-start-1 row-start-1 min-w-0 w-full p-0 invisible pointer-events-none select-none text-center text-3xl sm:text-4xl font-bold tracking-tight leading-tight break-words whitespace-pre-wrap min-h-[1.25em]"
          >
            {(localTitle || 'Título de la nota...') + ' '}
          </div>
          <textarea
            ref={titleTextareaRef}
            rows={1}
            value={localTitle}
            onFocus={() => {
              isTitleFocusedRef.current = true
            }}
            onBlur={() => {
              isTitleFocusedRef.current = false
              flushPendingTitle()
            }}
            onChange={(e) => {
              if (readOnly) return
              const val = e.target.value
              setLocalTitle(val)
              pendingTitleRef.current = {
                workspaceId: workspace.id,
                title: val || 'Untitled'
              }
              if (titleSaveTimeoutRef.current) {
                clearTimeout(titleSaveTimeoutRef.current)
              }
              titleSaveTimeoutRef.current = setTimeout(() => {
                flushPendingTitle()
              }, 350)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                flushPendingTitle()
                editor?.commands.focus('start')
              }
            }}
            readOnly={readOnly}
            placeholder="Título de la nota..."
            className={`col-start-1 row-start-1 min-w-0 w-full h-full p-0 text-center text-3xl sm:text-4xl font-bold tracking-tight text-[var(--app-text-primary)] placeholder:text-[var(--app-text-muted)] bg-transparent border-none outline-none focus:outline-none resize-none overflow-hidden leading-tight break-words whitespace-pre-wrap block ${
              readOnly ? 'cursor-default' : ''
            }`}
          />
        </div>

        {/* Author & Metadata */}
        <div className="flex items-center justify-center gap-2 flex-wrap mb-6 opacity-75 hover:opacity-100 transition-opacity">
          {readOnly && (
            <span className="flex items-center gap-1 text-[11px] py-0.5 px-2 rounded-full font-medium text-amber-500 bg-amber-500/10 border border-amber-500/20 select-none">
              <Lock className="w-3 h-3 text-amber-500" />
              <span>Solo lectura</span>
            </span>
          )}

          {/* Creator attribution with synced user avatar */}
          {(workspace.ownerName || workspace.createdBy || workspace.ownerMember || workspace.userId) && (() => {
            const isLegacyDefaultOwner =
              !workspace.userId &&
              workspace.ownerMember === 'kevin' &&
              !workspace.ownerName &&
              Boolean(workspace.createdBy) &&
              !/^kevin\b/i.test(workspace.createdBy!.trim())
            const creatorProfile = resolveTeamProfile(
              {
                id: isLegacyDefaultOwner ? undefined : (workspace.userId || workspace.ownerMember),
                name: workspace.ownerName || workspace.createdBy
              },
              teamProfiles
            )
            const creatorName = creatorProfile?.fullName || workspace.ownerName || workspace.createdBy || 'Equipo'
            return (
              <span className="flex items-center gap-1.5 text-[11.5px] text-[var(--app-text-muted)]">
                <span>by</span>
                <UserAvatar
                  name={creatorName}
                  avatarUrl={creatorProfile?.avatarUrl}
                  color={creatorProfile?.color || '#7c3aed'}
                  size="xs"
                  shape="circle"
                />
                <span className="text-[var(--app-text-secondary)] font-medium">
                  {creatorName}
                </span>
              </span>
            )
          })()}

          {/* Admin-only note if a bot modified this document */}
          {(() => {
            if (!isUserAdmin(getCurrentMember())) return null
            const botName =
              workspace.lastBotEditedBy ||
              (workspace.lastEditedBy && /\bbot\b/i.test(workspace.lastEditedBy)
                ? workspace.lastEditedBy
                : null)
            if (!botName) return null
            const botTimestamp = workspace.lastBotEditedAt || workspace.updatedAt
            const botDate = botTimestamp ? new Date(botTimestamp) : null
            const formatBotTime = (date: Date): string => {
              const now = new Date()
              const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
              const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
              const diffDays = Math.round((startOfToday - startOfDate) / 86_400_000)

              if (diffDays <= 0) {
                const h24 = date.getHours()
                const mins = String(date.getMinutes()).padStart(2, '0')
                const suffix = h24 >= 12 ? 'pm' : 'am'
                const h12 = h24 % 12 || 12
                return `${h12}:${mins}${suffix}`
              }
              if (diffDays === 1) return 'ayer'
              if (diffDays === 2) return 'antier'
              if (diffDays < 30) return `hace ${diffDays} días`
              if (diffDays < 365) {
                const months = Math.floor(diffDays / 30)
                return months === 1 ? 'hace 1 mes' : `hace ${months} meses`
              }
              const years = Math.floor(diffDays / 365)
              return years === 1 ? 'hace 1 año' : `hace ${years} años`
            }
            const relativeTime = botDate ? formatBotTime(botDate) : null
            const fullDate = botDate
              ? botDate.toLocaleString('es-ES', {
                  dateStyle: 'medium',
                  timeStyle: 'short'
                })
              : ''
            return (
              <button
                type="button"
                onClick={() => onOpenVersionHistory?.()}
                title={`Solo visible para admins · Modificado por ${botName}${fullDate ? ` el ${fullDate}` : ''} · Clic para ver historial de versiones`}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] bg-[var(--app-accent-soft)] hover:bg-[var(--app-accent)]/20 text-[var(--app-text-secondary)] border border-[var(--app-accent)]/20 transition cursor-pointer"
              >
                <BotOrbAvatar size={15} />
                <span className="inline-flex items-center gap-1">
                  <span className="font-medium text-[var(--app-text-primary)]">{botName}</span>
                  {relativeTime && (
                    <span className="text-[var(--app-text-muted)] tabular-nums">{relativeTime}</span>
                  )}
                </span>
              </button>
            )
          })()}

          {/* Inline Comments Toggle Pill */}
          <button
            type="button"
            onClick={() => setIsCommentsOpen((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] border transition cursor-pointer ${
              isCommentsOpen || openCommentsCount > 0
                ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)] border-[var(--app-accent)]/25'
                : 'bg-transparent text-[var(--app-text-muted)] border-[var(--app-border)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
            }`}
            title="Abrir comentarios inline del documento"
          >
            <ChatText size={13} weight={openCommentsCount > 0 ? 'fill' : 'regular'} />
            <span>Comentarios{openCommentsCount > 0 ? ` (${openCommentsCount})` : ''}</span>
          </button>
        </div>

        {/* Conflict Resolution Banner (Human <-> Bot / Teammate concurrent edits) */}
        {activeConflict && !readOnly && (
          <DocumentConflictBanner
            conflict={activeConflict}
            onResolved={(_res, updatedContent, updatedTitle) => {
              if (updatedTitle !== undefined && onTitleChange) {
                onTitleChange(updatedTitle)
              }
              if (updatedContent !== undefined && editor) {
                editor.commands.setContent(updatedContent, { emitUpdate: false })
              }
            }}
          />
        )}

        {/* Cover & Icon Picker Popovers */}
        <CoverPickerPopover
          isOpen={isCoverPickerOpen}
          onClose={() => setIsCoverPickerOpen(false)}
          currentConfig={{
            hasCover: workspace.hasCover ?? false,
            coverType: workspace.coverType || 'bannerText',
            coverUrl: workspace.coverUrl,
            coverColor: workspace.coverColor,
            coverBannerTitle: workspace.coverBannerTitle,
            coverBannerSubtitle: workspace.coverBannerSubtitle,
            coverBannerStyle: workspace.coverBannerStyle,
            coverPosition: workspace.coverPosition
          }}
          onSelectCover={handleSelectCover}
          onRemoveCover={handleRemoveCover}
          noteTitle={workspace.title}
        />

        <NoteIconPickerModal
          isOpen={isIconModalOpen}
          onClose={() => setIsIconModalOpen(false)}
          currentIcon={workspace.icon}
          onSelectIcon={handleSelectIcon}
          onRemoveIcon={handleRemoveIcon}
        />

        {/* Interactive Notion Database Component Widget */}
        {databaseData?.enabled && (
          <NotionDatabaseView
            data={databaseData}
            onChange={handleSaveDatabaseData}
            allWorkspaces={allWorkspaces}
            onNavigateWorkspace={onSelectWorkspace}
            onClose={() => {
              handleSaveDatabaseData({ ...databaseData, enabled: false })
              toast.info('Base de datos minimizada')
            }}
          />
        )}

        {/* TipTap WYSIWYG Document Editor */}
        <NoteLinkContext.Provider
          value={{
            allWorkspaces,
            spaces,
            onSelectWorkspace: onSelectWorkspace
              ? (id: string) => {
                  setHoverPopoverData(null)
                  onSelectWorkspace(id)
                }
              : undefined,
            readOnly
          }}
        >
          <div className="flex flex-col lg:flex-row items-start gap-5">
            <div
              onMouseOver={handleContainerMouseOver}
              onMouseLeave={handleContainerMouseLeave}
              onClick={(e) => {
                const target = (e.target as HTMLElement | null)?.closest?.('[data-comment-id]')
                if (target) {
                  const cid = target.getAttribute('data-comment-id')
                  if (cid) {
                    setActiveCommentId(cid)
                    setIsCommentsOpen(true)
                  }
                }
              }}
              className="min-h-[280px] flex-1 min-w-0 w-full"
            >
              <EditorContent editor={editor} />
            </div>

            {isCommentsOpen && (
              <div className="w-full lg:w-80 lg:sticky lg:top-6 shrink-0">
                <InlineCommentsPanel
                  threads={inlineComments}
                  activeThreadId={activeCommentId}
                  pendingQuote={pendingCommentQuote}
                  readOnly={readOnly}
                  onSelectThread={handleSelectCommentThread}
                  onCreateThread={handleCreateInlineComment}
                  onCancelPending={() => {
                    setPendingCommentQuote(null)
                    pendingCommentRangeRef.current = null
                  }}
                  onReplyThread={handleReplyInlineComment}
                  onToggleResolve={handleToggleResolveComment}
                  onDeleteThread={handleDeleteInlineComment}
                  onClose={() => setIsCommentsOpen(false)}
                />
              </div>
            )}
          </div>
        </NoteLinkContext.Provider>

        {/* Inline [[wikilink]] Autocomplete Popover */}
        {wikiMenuOpen &&
          wikiMenuPos &&
          !readOnly &&
          createPortal(
            <div
              className="fixed z-[9998] w-[310px] rounded-xl bg-[var(--app-bg-overlay)] border border-[var(--app-border-strong)] p-1.5 text-[var(--app-text-primary)] animate-in fade-in zoom-in-95 duration-100 select-none"
              style={{
                top: `${wikiMenuPos.y}px`,
                left: `${wikiMenuPos.x}px`,
                boxShadow: 'var(--app-shadow-popover)'
              }}
              onMouseDown={(e) => e.preventDefault()}
            >
              <div className="flex items-center justify-between px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--app-text-muted)]">
                <span>Vincular nota ({wikiQuery ? `"${wikiQuery}"` : '[[...'})</span>
                <span className="font-normal normal-case">↑↓ · Enter · Esc</span>
              </div>
              {wikiCandidates.length === 0 ? (
                <div className="px-2.5 py-3 text-xs text-[var(--app-text-muted)] text-center">
                  No se encontraron notas coincidentes.
                </div>
              ) : (
                <div className="max-h-56 overflow-y-auto space-y-0.5">
                  {wikiCandidates.map((ws, idx) => {
                    const sp = spaces.find((s) => s.id === (ws.spaceId || DEFAULT_SPACE_ID))
                    const isSelected = idx === selectedWikiIdx
                    return (
                      <div
                        key={ws.id}
                        onMouseEnter={() => setSelectedWikiIdx(idx)}
                        onClick={() => handleInsertLinkToNote(ws, 'inline', wikiRange)}
                        className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg cursor-pointer transition ${
                          isSelected
                            ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                            : 'hover:bg-[var(--app-hover)] text-[var(--app-text-primary)]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="shrink-0">
                            <AppleEmoji emoji={ws.icon || '📄'} size={15} />
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-medium truncate">
                              {renderWithAppleEmoji(ws.title || 'Untitled')}
                            </div>
                            <div className="text-[10px] text-[var(--app-text-muted)] truncate">
                              {sp?.icon || '🌐'} {sp?.name || 'Espacio General'}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleInsertLinkToNote(ws, 'card', wikiRange)
                          }}
                          title="Insertar como tarjeta visual"
                          className="shrink-0 text-[10px] px-1.5 py-0.5 rounded bg-[var(--app-bg-tertiary)] hover:bg-[var(--app-accent)] hover:text-white text-[var(--app-text-secondary)] transition cursor-pointer"
                        >
                          Tarjeta
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>,
            document.body
          )}

        {/* Section: Bi-Directional Links */}
        <div
          onMouseOver={handleContainerMouseOver}
          onMouseLeave={handleContainerMouseLeave}
          className="mt-14 pt-6 border-t border-[var(--app-divider)]"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold text-[var(--app-text-primary)]">
                Enlaces bidireccionales
              </span>
              {bidirectionalLinks.length > 0 && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--app-accent-soft)] border border-[var(--app-accent)]/30 text-[var(--app-accent)] font-semibold">
                  {bidirectionalLinks.length}
                </span>
              )}
              {isBiDirectionalExpanded && bidirectionalLinks.length > 1 && (
                <div className="flex items-center gap-1 ml-1">
                  {(
                    [
                      { id: 'all', label: 'Todos', count: bidirectionalLinks.length },
                      { id: 'bidirectional', label: '⇄ Mutuos', count: relationCounts.bidirectional },
                      { id: 'incoming', label: '← Entrantes', count: relationCounts.incoming },
                      { id: 'outgoing', label: '→ Salientes', count: relationCounts.outgoing }
                    ] as const
                  )
                    .filter((tab) => tab.id === 'all' || tab.count > 0)
                    .map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setLinkFilter(tab.id)}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-medium transition cursor-pointer ${
                          linkFilter === tab.id
                            ? 'bg-[var(--app-accent)] text-white'
                            : 'bg-[var(--app-bg-tertiary)] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
                        }`}
                      >
                        {tab.label} ({tab.count})
                      </button>
                    ))}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              {isBiDirectionalExpanded && !readOnly && (
                <button
                  type="button"
                  onClick={() => setShowLinkSelector(!showLinkSelector)}
                  className="px-2.5 py-1 rounded-md bg-[var(--app-bg-secondary)] hover:bg-[var(--app-hover-filled)] text-[var(--app-text-primary)] text-xs flex items-center gap-1 border border-[var(--app-border-strong)] transition active:scale-95 cursor-pointer"
                >
                  <PlusIcon className="w-3 h-3 text-[var(--app-accent)]" />
                  <span>Vincular nota</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleToggleBiDirectional}
                className="px-3 py-1 rounded-md bg-[var(--app-bg-secondary)] hover:bg-[var(--app-hover-filled)] text-[var(--app-text-primary)] text-xs font-medium border border-[var(--app-border-strong)] transition active:scale-95 cursor-pointer"
              >
                {isBiDirectionalExpanded ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
          </div>

          {/* Bi-Directional Links expanded body */}
          {isBiDirectionalExpanded && (
            <div className="space-y-3 animate-in fade-in duration-100">
              {showLinkSelector && !readOnly && (
                <div
                  className="p-3.5 bg-[var(--app-bg-overlay)] border border-[var(--app-border-strong)] rounded-xl text-xs space-y-2.5 max-w-lg"
                  style={{ boxShadow: 'var(--app-shadow-popover)' }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[var(--app-text-primary)] font-semibold text-xs flex items-center gap-1.5">
                      <LinkIcon className="w-3.5 h-3.5 text-[var(--app-accent)]" />
                      Vincular otra nota
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowLinkSelector(false)}
                      className="text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] p-0.5 rounded transition cursor-pointer"
                    >
                      <CloseIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Filter search input */}
                  <div className="relative">
                    <input
                      type="text"
                      placeholder="Buscar nota por título o espacio..."
                      value={linkSearchQuery}
                      onChange={(e) => setLinkSearchQuery(e.target.value)}
                      className="w-full px-2.5 py-1.5 pl-7 bg-[var(--app-bg-primary)] border border-[var(--app-border-strong)] rounded-lg text-xs text-[var(--app-text-primary)] placeholder:text-[var(--app-text-muted)] focus:outline-none focus:border-[var(--app-accent)] transition"
                      autoFocus
                    />
                    <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[var(--app-text-muted)] pointer-events-none text-xs">
                      🔍
                    </span>
                  </div>

                  {/* List of linkable workspaces */}
                  <div className="max-h-56 overflow-y-auto space-y-1 divide-y divide-[var(--app-divider)]">
                    {allWorkspaces
                      .filter((w) => w.id !== workspace.id && !w.isDeleted)
                      .filter((w) => {
                        if (!linkSearchQuery.trim()) return true
                        const q = linkSearchQuery.toLowerCase()
                        const sp = spaces.find((s) => s.id === (w.spaceId || DEFAULT_SPACE_ID))
                        return (
                          (w.title || '').toLowerCase().includes(q) ||
                          (sp?.name || '').toLowerCase().includes(q)
                        )
                      })
                      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
                      .map((ws) => {
                        const sp = spaces.find((s) => s.id === (ws.spaceId || DEFAULT_SPACE_ID))
                        const spName = sp?.name || 'Espacio General'
                        const spIcon = sp?.icon || '🌐'
                        const snippet = ws.informationContent?.trim() || extractSnippetFromHtml(ws.docContent, 65)
                        const alreadyLinked = outgoingIds.has(ws.id)

                        return (
                          <div
                            key={ws.id}
                            className="flex items-center justify-between gap-2 p-2 pt-2.5 rounded-lg hover:bg-[var(--app-hover)] text-[var(--app-text-primary)] transition group"
                          >
                            <div
                              onClick={() => handleInsertLinkToNote(ws, 'card')}
                              className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer"
                            >
                              <span className="shrink-0 text-base">
                                <AppleEmoji emoji={ws.icon || '📄'} size={18} />
                              </span>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-medium text-xs truncate group-hover:text-[var(--app-accent)] transition-colors">
                                    {renderWithAppleEmoji(ws.title || 'Untitled')}
                                  </span>
                                  <span className="inline-flex items-center gap-0.5 text-[9px] px-1.5 py-0.5 rounded-full bg-[var(--app-accent-soft)] text-[var(--app-accent)] font-medium shrink-0">
                                    <span>{spIcon}</span>
                                    <span>{spName}</span>
                                  </span>
                                  {alreadyLinked && (
                                    <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-medium shrink-0">
                                      Vinculada
                                    </span>
                                  )}
                                </div>
                                {snippet && (
                                  <p className="text-[10px] text-[var(--app-text-secondary)] truncate mt-0.5">
                                    {snippet}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleInsertLinkToNote(ws, 'inline')}
                                className="text-[10px] font-medium text-[var(--app-text-secondary)] hover:text-[var(--app-accent)] px-2 py-1 rounded bg-[var(--app-bg-tertiary)] hover:bg-[var(--app-accent-soft)] transition cursor-pointer"
                                title="Insertar como enlace inline"
                              >
                                Inline
                              </button>
                              <button
                                type="button"
                                onClick={() => handleInsertLinkToNote(ws, 'card')}
                                className="text-[10px] font-medium text-[var(--app-accent)] px-2 py-1 rounded bg-[var(--app-accent-soft)] hover:bg-[var(--app-accent)] hover:text-white transition cursor-pointer"
                                title="Insertar como tarjeta visual"
                              >
                                + Tarjeta
                              </button>
                            </div>
                          </div>
                        )
                      })}
                  </div>

                  <p className="text-[10px] text-[var(--app-text-muted)] pt-1 border-t border-[var(--app-divider)]">
                    Tip: escribe <kbd className="px-1 py-0.5 rounded bg-[var(--app-bg-tertiary)] font-mono text-[10px]">[[</kbd> en cualquier parte del documento para vincular notas al instante.
                  </p>
                </div>
              )}

              {bidirectionalLinks.length === 0 ? (
                <div className="p-4 rounded-xl bg-[var(--app-bg-secondary)] border border-[var(--app-border)] text-center text-xs text-[var(--app-text-secondary)]">
                  No hay enlaces explícitos conectados a esta página todavía.
                  <br />
                  Escribe <kbd className="px-1 py-0.5 rounded bg-[var(--app-bg-tertiary)] font-mono text-[11px]">[[</kbd> en el texto o usa <span className="font-medium text-[var(--app-text-primary)]">"Vincular nota"</span> para conectar tus ideas.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {filteredBidirectionalLinks.map((item: BidirectionalLinkItem) => (
                    <div
                      key={item.workspace.id}
                      data-note-id={item.workspace.id}
                      onClick={() => {
                        setHoverPopoverData(null)
                        if (onSelectWorkspace) onSelectWorkspace(item.workspace.id)
                      }}
                      className="p-3 rounded-xl bg-[var(--app-bg-secondary)] border border-[var(--app-border)] hover:border-[var(--app-accent)]/60 hover:bg-[var(--app-hover-filled)] cursor-pointer transition flex flex-col justify-between group select-none"
                      style={{ boxShadow: 'var(--app-shadow-card)' }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0 flex-1">
                          <span className="shrink-0 mt-0.5">
                            <AppleEmoji emoji={item.workspace.icon || '📄'} size={18} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="font-semibold text-[var(--app-text-primary)] group-hover:text-[var(--app-accent)] truncate text-xs transition-colors">
                                {renderWithAppleEmoji(item.workspace.title || 'Untitled')}
                              </p>
                              <span className="inline-flex items-center gap-0.5 text-[9px] px-1.5 py-0.5 rounded-full bg-[var(--app-accent-soft)] text-[var(--app-accent)] font-medium shrink-0">
                                <span>{item.spaceIcon}</span>
                                <span>{item.spaceName}</span>
                              </span>
                            </div>
                            <p className="text-[11px] text-[var(--app-text-secondary)] line-clamp-2 mt-1 leading-snug">
                              {item.contextExcerpt || item.snippet}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <span
                            className={`text-[9px] px-1.5 py-0.5 rounded-full font-medium whitespace-nowrap ${
                              item.relation === 'bidirectional'
                                ? 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border border-purple-500/30'
                                : item.relation === 'incoming'
                                ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/30'
                                : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                            }`}
                          >
                            {item.relation === 'bidirectional'
                              ? '⇄ Bidireccional'
                              : item.relation === 'incoming'
                              ? '← Te menciona'
                              : '→ Enlazada'}
                          </span>
                          <OpenInNewIcon className="w-3.5 h-3.5 text-[var(--app-text-muted)] group-hover:text-[var(--app-accent)] transition-colors" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Optional Unlinked Mentions (plain-text title matches without explicit links) */}
              {unlinkedMentions.length > 0 && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setShowUnlinkedMentions((v) => !v)}
                    className="flex items-center gap-1.5 text-xs font-medium text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] transition cursor-pointer select-none"
                  >
                    {showUnlinkedMentions ? (
                      <ToggleDownIcon className="w-3.5 h-3.5" />
                    ) : (
                      <ToggleRightIcon className="w-3.5 h-3.5" />
                    )}
                    <span>Menciones sin vincular ({unlinkedMentions.length})</span>
                  </button>

                  {showUnlinkedMentions && (
                    <div className="mt-2 space-y-1.5">
                      {unlinkedMentions.map((item) => (
                        <div
                          key={item.workspace.id}
                          className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[var(--app-bg-secondary)] border border-dashed border-[var(--app-border-strong)] hover:border-[var(--app-accent)]/50 transition"
                        >
                          <div
                            onClick={() => {
                              setHoverPopoverData(null)
                              if (onSelectWorkspace) onSelectWorkspace(item.workspace.id)
                            }}
                            className="flex items-start gap-2 min-w-0 flex-1 cursor-pointer"
                          >
                            <span className="shrink-0 mt-0.5">
                              <AppleEmoji emoji={item.workspace.icon || '📄'} size={16} />
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-medium text-[var(--app-text-primary)] truncate">
                                  {renderWithAppleEmoji(item.workspace.title || 'Untitled')}
                                </span>
                                <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-[var(--app-bg-tertiary)] text-[var(--app-text-muted)]">
                                  {item.spaceIcon} {item.spaceName}
                                </span>
                              </div>
                              <p className="text-[11px] text-[var(--app-text-secondary)] truncate mt-0.5">
                                {item.contextExcerpt}
                              </p>
                            </div>
                          </div>
                          {!readOnly && (
                            <button
                              type="button"
                              onClick={() => handleConvertUnlinkedMention(item)}
                              className="shrink-0 text-[10px] font-medium px-2.5 py-1 rounded-lg bg-[var(--app-accent-soft)] text-[var(--app-accent)] hover:bg-[var(--app-accent)] hover:text-white transition cursor-pointer"
                            >
                              Vincular
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Actionable Hover Preview Popover */}
      {hoverPopoverData &&
        createPortal(
          <div
            onMouseEnter={() => {
              if (closeTimerRef.current) {
                clearTimeout(closeTimerRef.current)
                closeTimerRef.current = null
              }
            }}
            onMouseLeave={() => {
              closeTimerRef.current = setTimeout(() => {
                setHoverPopoverData(null)
              }, 200)
            }}
            className="seven-note-hover-popover fixed z-[9999] bg-[var(--app-bg-overlay)] border border-[var(--app-border-strong)] text-[var(--app-text-primary)] rounded-xl p-3.5 space-y-2.5 animate-in fade-in zoom-in-95 duration-150 backdrop-blur-md select-none"
            style={{
              top: `${hoverPopoverData.top}px`,
              left: `${hoverPopoverData.left}px`,
              width: `${hoverPopoverData.width}px`,
              boxShadow: 'var(--app-shadow-popover)'
            }}
          >
            {/* Popover Header */}
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[var(--app-bg-secondary)] border border-[var(--app-border)] flex items-center justify-center text-lg shrink-0">
                  <AppleEmoji emoji={hoverPopoverData.note.icon || '📄'} size={18} />
                </div>
                <div className="min-w-0">
                  <h4 className="font-semibold text-xs text-[var(--app-text-primary)] truncate">
                    {renderWithAppleEmoji(hoverPopoverData.note.title || 'Untitled')}
                  </h4>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full bg-[var(--app-accent-soft)] text-[var(--app-accent)] font-medium">
                      <span>{hoverPopoverData.spaceIcon}</span>
                      <span>{hoverPopoverData.spaceName}</span>
                    </span>
                    <span className="text-[10px] text-[var(--app-text-muted)]">
                      {hoverPopoverData.note.updatedAt
                        ? new Date(hoverPopoverData.note.updatedAt).toLocaleDateString('es-ES', {
                            day: 'numeric',
                            month: 'short'
                          })
                        : 'Documento'}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHoverPopoverData(null)}
                className="text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] p-0.5 rounded transition cursor-pointer"
                title="Cerrar vista previa"
              >
                <CloseIcon className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Popover Content Preview Snippet */}
            <div className="p-2 rounded-lg bg-[var(--app-bg-secondary)] border border-[var(--app-border)] text-[11px] text-[var(--app-text-secondary)] leading-relaxed max-h-20 overflow-y-auto">
              {hoverPopoverData.snippet}
            </div>

            {/* Tags if any */}
            {hoverPopoverData.note.tags && hoverPopoverData.note.tags.length > 0 && (
              <div className="flex items-center gap-1 flex-wrap">
                {hoverPopoverData.note.tags.map((tag) => (
                  <span
                    key={tag}
                    className="text-[9px] px-1.5 py-0.5 rounded bg-[var(--app-bg-tertiary)] text-[var(--app-text-secondary)] border border-[var(--app-border)]"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            {/* Actionable buttons */}
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--app-divider)]">
              <button
                type="button"
                onClick={() => {
                  if (onSelectWorkspace) {
                    onSelectWorkspace(hoverPopoverData.note.id)
                  }
                  setHoverPopoverData(null)
                }}
                className="flex-1 py-1.5 px-2.5 rounded-lg bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-[11px] font-medium transition flex items-center justify-center gap-1.5 shadow-sm active:scale-95 cursor-pointer"
              >
                <OpenInNewIcon className="w-3.5 h-3.5" />
                <span>Abrir documento</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const url = `${window.location.origin}/#note=${encodeURIComponent(hoverPopoverData.note.id)}`
                  navigator.clipboard.writeText(url)
                  toast.success('Enlace de la nota copiado al portapapeles')
                }}
                className="py-1.5 px-2.5 rounded-lg bg-[var(--app-bg-secondary)] hover:bg-[var(--app-hover-filled)] border border-[var(--app-border-strong)] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] text-[11px] font-medium transition flex items-center gap-1 active:scale-95 cursor-pointer"
                title="Copiar enlace"
              >
                <CopyIcon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Copiar enlace</span>
              </button>
            </div>
          </div>,
          document.body
        )}

      {/* Floating Bottom Spreadsheet Table Dock when cursor is inside a table */}
      {!hideEditControls && editor.isActive('table') && (
        <TableSpreadsheetToolbar editor={editor} />
      )}
    </div>
  )
}
