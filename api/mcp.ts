import crypto from 'node:crypto'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { z } from 'zod'
import {
  fetchAndExtractOneiTamiTur,
  ONEI_STUDY_ID,
} from './_lib/oneiTamiTurExtractor.js'

const SERVER_NAME = 'seven-note-brain'
const SERVER_VERSION = '1.0.0'
const DEFAULT_SPACE_ID = 'default-workspace'

// ============================================================================
// Auth & Supabase helpers
// ============================================================================

function getEnv(name: string): string {
  return (process.env[name] || '').trim()
}

function includePrivateRecords(): boolean {
  return getEnv('MCP_INCLUDE_PRIVATE').toLowerCase() === 'true'
}

function constantTimeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

function extractApiKey(req: any): string {
  const authHeader = req.headers?.authorization || req.headers?.Authorization
  if (typeof authHeader === 'string') {
    const match = authHeader.match(/^Bearer\s+(.+)$/i)
    if (match?.[1]) return match[1].trim()
  }
  const xApiKey = req.headers?.['x-api-key'] || req.headers?.['X-Api-Key']
  if (typeof xApiKey === 'string' && xApiKey.trim()) {
    return xApiKey.trim()
  }
  return ''
}

function isAuthorized(req: any): { ok: boolean; error?: string; status?: number } {
  const expectedKey = getEnv('SEVEN_NOTE_MCP_API_KEY')
  if (!expectedKey) {
    return {
      ok: false,
      status: 500,
      error: 'SEVEN_NOTE_MCP_API_KEY is not configured on the server.',
    }
  }
  const providedKey = extractApiKey(req)
  if (!providedKey || !constantTimeEquals(providedKey, expectedKey)) {
    return {
      ok: false,
      status: 401,
      error: 'Unauthorized. Provide a valid Authorization: Bearer <token> or x-api-key header.',
    }
  }
  return { ok: true }
}

function getSupabaseAdmin(): SupabaseClient {
  const url = getEnv('SUPABASE_URL') || getEnv('VITE_SUPABASE_URL')
  const key = getEnv('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) {
    throw new Error(
      'Missing SUPABASE_URL (or VITE_SUPABASE_URL) or SUPABASE_SERVICE_ROLE_KEY environment variables.'
    )
  }
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  })
}

// ============================================================================
// HTML <-> Markdown conversion (TipTap-friendly, zero external deps)
// ============================================================================

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function buildHtmlEmbedTag(html: string, title = 'Dashboard / HTML Interactivo', height = 'auto'): string {
  return `<div data-type="html-embed" data-title="${escapeHtml(title)}" data-height="${escapeHtml(height)}" data-html="${escapeHtml(html)}"></div>`
}

function htmlToMarkdown(raw: string): string {
  if (!raw) return ''
  let text = raw.trim()

  // Handle TipTap JSON if ever stored as JSON
  if (text.startsWith('{') && text.endsWith('}')) {
    try {
      const parsed = JSON.parse(text)
      if (parsed && typeof parsed === 'object' && parsed.type === 'doc') {
        return tiptapJsonToMarkdown(parsed).trim()
      }
    } catch {
      // Not valid JSON, continue as HTML
    }
  }

  // Interactive HTML embed blocks first (before stripping tags)
  text = text.replace(
    /<div\b([^>]*data-type=["']html-embed["'][^>]*)><\/div>/gi,
    (_m, attrsStr: string) => {
      const getAttr = (name: string) => {
        const match = attrsStr.match(new RegExp(`${name}=["']([\\s\\S]*?)["']`, 'i'))
        return match ? decodeHtmlEntities(match[1]) : ''
      }
      const title = getAttr('data-title') || 'Widget HTML Interactivo'
      const height = getAttr('data-height') || 'auto'
      const htmlCode = getAttr('data-html')
      return `\n\n\`\`\`html-embed title="${title.replace(/"/g, "'")}" height="${height}"\n${htmlCode}\n\`\`\`\n\n`
    }
  )

  // Code blocks first
  text = text.replace(
    /<pre[^>]*>\s*<code[^>]*>([\s\S]*?)<\/code>\s*<\/pre>/gi,
    (_, code) => `\n\`\`\`\n${decodeHtmlEntities(code).trim()}\n\`\`\`\n`
  )

  // Task items (TipTap TaskList)
  text = text.replace(
    /<li[^>]*data-type=["']taskItem["'][^>]*data-checked=["'](true|false)["'][^>]*>([\s\S]*?)<\/li>/gi,
    (_, checked, inner) => {
      const box = checked === 'true' ? '[x]' : '[ ]'
      return `\n- ${box} ${inner.replace(/<\/?p[^>]*>/gi, '').trim()}`
    }
  )

  // Headings
  for (let level = 1; level <= 6; level++) {
    const hashes = '#'.repeat(level)
    const re = new RegExp(`<h${level}[^>]*>([\\s\\S]*?)<\\/h${level}>`, 'gi')
    text = text.replace(re, (_, inner) => `\n\n${hashes} ${inner.trim()}\n\n`)
  }

  // Blockquotes
  text = text.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, inner) => {
    const cleaned = inner.replace(/<\/?p[^>]*>/gi, '\n').trim()
    return (
      '\n\n' +
      cleaned
        .split('\n')
        .map((line: string) => `> ${line.trim()}`)
        .join('\n') +
      '\n\n'
    )
  })

  // Links & images
  text = text.replace(
    /<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
    (_, href, label) => `[${label.trim()}](${href})`
  )
  text = text.replace(
    /<img[^>]*src=["']([^"']+)["'][^>]*alt=["']([^"']*)["'][^>]*\/?>/gi,
    (_, src, alt) => `![${alt}](${src})`
  )
  text = text.replace(/<img[^>]*src=["']([^"']+)["'][^>]*\/?>/gi, (_, src) => `![](${src})`)

  // Inline formatting
  text = text.replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**')
  text = text.replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*')
  text = text.replace(/<(s|del|strike)[^>]*>([\s\S]*?)<\/\1>/gi, '~~$2~~')
  text = text.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')

  // Lists
  text = text.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, inner) => {
    return `\n- ${inner.replace(/<\/?p[^>]*>/gi, '').trim()}`
  })
  text = text.replace(/<\/?(ul|ol)[^>]*>/gi, '\n')

  // Tables (basic readable rows)
  text = text.replace(/<tr[^>]*>([\s\S]*?)<\/tr>/gi, (_, row) => {
    const cells: string[] = []
    row.replace(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi, (_m: string, cell: string) => {
      cells.push(cell.replace(/<[^>]+>/g, '').trim())
      return ''
    })
    return cells.length ? `\n| ${cells.join(' | ')} |` : ''
  })
  text = text.replace(/<\/?(table|thead|tbody|tfoot)[^>]*>/gi, '\n')

  // Breaks, horizontal rules, paragraphs
  text = text.replace(/<hr[^>]*\/?>/gi, '\n\n---\n\n')
  text = text.replace(/<br\s*\/?>/gi, '\n')
  text = text.replace(/<\/p>/gi, '\n\n')
  text = text.replace(/<p[^>]*>/gi, '')

  // Strip any remaining HTML tags
  text = text.replace(/<[^>]+>/g, '')

  return decodeHtmlEntities(text)
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function tiptapJsonToMarkdown(node: any): string {
  if (!node) return ''
  if (node.type === 'text') return node.text || ''
  const children = Array.isArray(node.content) ? node.content.map(tiptapJsonToMarkdown) : []
  switch (node.type) {
    case 'doc':
      return children.join('\n\n')
    case 'heading':
      return `${'#'.repeat(node.attrs?.level || 1)} ${children.join('')}`
    case 'paragraph':
      return children.join('')
    case 'bulletList':
    case 'orderedList':
    case 'taskList':
      return children.join('\n')
    case 'listItem':
      return `- ${children.join(' ').trim()}`
    case 'taskItem':
      return `- [${node.attrs?.checked ? 'x' : ' '}] ${children.join(' ').trim()}`
    case 'blockquote':
      return children
        .join('\n')
        .split('\n')
        .map((l: string) => `> ${l}`)
        .join('\n')
    case 'codeBlock':
      return `\`\`\`\n${children.join('')}\n\`\`\``
    case 'htmlEmbed': {
      const title = String(node.attrs?.title || 'Widget HTML Interactivo').replace(/"/g, "'")
      const height = String(node.attrs?.height || 'auto')
      const htmlCode = String(node.attrs?.html || '')
      return `\`\`\`html-embed title="${title}" height="${height}"\n${htmlCode}\n\`\`\``
    }
    case 'hardBreak':
      return '\n'
    case 'horizontalRule':
      return '---'
    default:
      return children.join('')
  }
}

function htmlToPlainText(html: string): string {
  return htmlToMarkdown(html)
    .replace(/[#*_`~>\[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function renderInlineMarkdown(line: string): string {
  let out = escapeHtml(line)
  // Inline code
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>')
  // Links
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>')
  // Bold
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  // Italic
  out = out.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>')
  // Strikethrough
  out = out.replace(/~~([^~]+)~~/g, '<s>$1</s>')
  return out
}

function markdownToHtml(input: string): string {
  const trimmed = (input || '').trim()
  if (!trimmed) return '<p></p>'
  // If a full HTML document (<!DOCTYPE html> or <html>) is passed directly, wrap as interactive HTML widget
  if (/^<!doctype\s+html\b/i.test(trimmed) || /^<html[\s>]/i.test(trimmed)) {
    return buildHtmlEmbedTag(trimmed, 'Dashboard Interactivo', 'auto')
  }
  // If already looks like TipTap HTML, return as-is
  if (/^<(p|h[1-6]|div|ul|ol|blockquote|pre|table|hr)\b/i.test(trimmed)) {
    return trimmed
  }

  const lines = trimmed.replace(/\r\n/g, '\n').split('\n')
  const htmlParts: string[] = []
  let inCodeBlock = false
  let codeBlockMode: 'code' | 'html-embed' = 'code'
  let embedTitle = 'Dashboard / HTML Interactivo'
  let embedHeight = 'auto'
  let codeBuffer: string[] = []
  let listType: 'ul' | 'ol' | 'task' | null = null

  const closeList = () => {
    if (!listType) return
    htmlParts.push(listType === 'ol' ? '</ol>' : '</ul>')
    listType = null
  }

  for (const rawLine of lines) {
    const trimmedLine = rawLine.trim()
    if (trimmedLine.startsWith('```')) {
      closeList()
      if (!inCodeBlock) {
        inCodeBlock = true
        codeBuffer = []
        const fenceInfo = trimmedLine.slice(3).trim()
        const embedMatch = fenceInfo.match(
          /^(html-embed|html-widget|interactive-html|dashboard|html:live)\b(.*)$/i
        )
        if (embedMatch) {
          codeBlockMode = 'html-embed'
          const meta = embedMatch[2] || ''
          const titleMatch = meta.match(/title=["']([^"']+)["']/i)
          const heightMatch = meta.match(/height=["']([^"']+)["']/i)
          embedTitle = titleMatch?.[1]?.trim() || 'Dashboard / HTML Interactivo'
          embedHeight = heightMatch?.[1]?.trim() || 'auto'
        } else {
          codeBlockMode = 'code'
        }
      } else {
        inCodeBlock = false
        if (codeBlockMode === 'html-embed') {
          htmlParts.push(buildHtmlEmbedTag(codeBuffer.join('\n'), embedTitle, embedHeight))
        } else {
          htmlParts.push(`<pre><code>${escapeHtml(codeBuffer.join('\n'))}</code></pre>`)
        }
        codeBlockMode = 'code'
      }
      continue
    }

    if (inCodeBlock) {
      codeBuffer.push(rawLine)
      continue
    }

    const line = rawLine.trim()
    if (!line) {
      closeList()
      continue
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      closeList()
      htmlParts.push('<hr />')
      continue
    }

    // Headings
    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/)
    if (headingMatch) {
      closeList()
      const level = headingMatch[1].length
      htmlParts.push(`<h${level}>${renderInlineMarkdown(headingMatch[2])}</h${level}>`)
      continue
    }

    // Task item
    const taskMatch = line.match(/^[-*]\s+\[( |x|X)\]\s+(.+)$/)
    if (taskMatch) {
      if (listType !== 'task') {
        closeList()
        htmlParts.push('<ul data-type="taskList">')
        listType = 'task'
      }
      const checked = taskMatch[1].toLowerCase() === 'x' ? 'true' : 'false'
      htmlParts.push(
        `<li data-type="taskItem" data-checked="${checked}"><p>${renderInlineMarkdown(taskMatch[2])}</p></li>`
      )
      continue
    }

    // Unordered list
    const ulMatch = line.match(/^[-*+]\s+(.+)$/)
    if (ulMatch) {
      if (listType !== 'ul') {
        closeList()
        htmlParts.push('<ul>')
        listType = 'ul'
      }
      htmlParts.push(`<li><p>${renderInlineMarkdown(ulMatch[1])}</p></li>`)
      continue
    }

    // Ordered list
    const olMatch = line.match(/^\d+\.\s+(.+)$/)
    if (olMatch) {
      if (listType !== 'ol') {
        closeList()
        htmlParts.push('<ol>')
        listType = 'ol'
      }
      htmlParts.push(`<li><p>${renderInlineMarkdown(olMatch[1])}</p></li>`)
      continue
    }

    // Blockquote
    const quoteMatch = line.match(/^>\s?(.*)$/)
    if (quoteMatch) {
      closeList()
      htmlParts.push(`<blockquote><p>${renderInlineMarkdown(quoteMatch[1])}</p></blockquote>`)
      continue
    }

    closeList()
    htmlParts.push(`<p>${renderInlineMarkdown(line)}</p>`)
  }

  closeList()
  if (inCodeBlock) {
    htmlParts.push(`<pre><code>${escapeHtml(codeBuffer.join('\n'))}</code></pre>`)
  }

  return htmlParts.join('') || '<p></p>'
}

function buildSnippet(text: string, terms: string[], maxLen = 280): string {
  if (!text) return ''
  const lower = text.toLowerCase()
  let bestIdx = -1
  for (const term of terms) {
    const idx = lower.indexOf(term)
    if (idx !== -1 && (bestIdx === -1 || idx < bestIdx)) {
      bestIdx = idx
    }
  }
  if (bestIdx === -1) {
    return text.length > maxLen ? `${text.slice(0, maxLen)}…` : text
  }
  const start = Math.max(0, bestIdx - 80)
  const end = Math.min(text.length, start + maxLen)
  const prefix = start > 0 ? '…' : ''
  const suffix = end < text.length ? '…' : ''
  return `${prefix}${text.slice(start, end)}${suffix}`
}

function normalizeTags(metadata: any): string[] {
  if (!metadata || typeof metadata !== 'object') return []
  return Array.isArray(metadata.tags)
    ? metadata.tags.filter((t: unknown): t is string => typeof t === 'string')
    : []
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

const LEGACY_AUTHOR_EMAIL_ALIASES: Record<string, string[]> = {
  kevin: ['kevin.rozeh@gmail.com', 'kevin.rozeh2@gmail.com'],
  maikol: ['badmaik60@gmail.com'],
  marcos: ['lolmark432@gmail.com', 'marcos@sevennote.local', 'marcos.sevennote@gmail.com'],
  mel: ['melgilez@gmail.com'],
  melissa: ['melgilez@gmail.com'],
}

interface ResolvedAuthorProfile {
  id: string
  fullName: string
  email: string
}

async function resolveAuthorProfile(
  supabase: SupabaseClient,
  rawAuthor?: string | null
): Promise<ResolvedAuthorProfile | null> {
  const cleaned = rawAuthor?.trim()
  if (!cleaned) return null

  const target = normalizeText(cleaned)
  if (!target || target === 'ai bot' || target === 'bot') return null

  const { data: profiles, error } = await supabase
    .from('user_profiles')
    .select('id, email, full_name, status')

  if (error || !profiles || profiles.length === 0) return null

  const mapRow = (row: any): ResolvedAuthorProfile => ({
    id: row.id,
    fullName: (row.full_name || '').trim() || row.email,
    email: (row.email || '').trim(),
  })

  // 1. Exact match on UUID, email, or normalized full_name
  const exact = profiles.find((p: any) => {
    const pId = normalizeText(String(p.id || ''))
    const pEmail = normalizeText(String(p.email || ''))
    const pName = normalizeText(String(p.full_name || ''))
    return pId === target || pEmail === target || (pName && pName === target)
  })
  if (exact) return mapRow(exact)

  // 2. Legacy alias match (e.g. "mel" -> melgilez@gmail.com)
  const aliasEmails = LEGACY_AUTHOR_EMAIL_ALIASES[target]
  if (aliasEmails) {
    const byAlias = profiles.find((p: any) =>
      aliasEmails.includes(normalizeText(String(p.email || '')))
    )
    if (byAlias) return mapRow(byAlias)
  }

  // 3. Exact match on email local part (before @)
  const byEmailPrefix = profiles.find((p: any) => {
    const email = normalizeText(String(p.email || ''))
    const localPart = email.split('@')[0]
    return localPart && localPart === target
  })
  if (byEmailPrefix) return mapRow(byEmailPrefix)

  // 4. Unique first-name match (min 3 chars to avoid ambiguous matches)
  const targetFirst = target.split(/\s+/)[0]
  if (targetFirst.length >= 3) {
    const firstNameMatches = profiles.filter((p: any) => {
      const pFirst = normalizeText(String(p.full_name || '')).split(/\s+/)[0]
      return pFirst === targetFirst
    })
    if (firstNameMatches.length === 1) {
      return mapRow(firstNameMatches[0])
    }
  }

  return null
}

function jsonText(data: unknown): { content: [{ type: 'text'; text: string }] } {
  return {
    content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
  }
}

// ============================================================================
// Version History Helpers (Snapshots, Hashing & Simple Line Diff)
// ============================================================================

type VersionAuthorType = 'user' | 'agent' | 'system'
type VersionChangeSource =
  | 'mcp_create'
  | 'mcp_update'
  | 'mcp_pre_update'
  | 'mcp_restore'
  | 'manual'
  | 'autosave'
  | 'restore'

interface DocumentVersionRow {
  id: string
  workspace_id: string
  version_number: number
  title: string
  icon: string | null
  folder: string | null
  doc_content: string
  metadata: Record<string, any>
  author_type: VersionAuthorType
  author_name: string
  change_source: VersionChangeSource
  change_summary: string | null
  content_hash: string | null
  created_at: number
}

function computeVersionHash(input: {
  title?: string | null
  doc_content?: string | null
  folder?: string | null
  icon?: string | null
  tags?: string[]
}): string {
  const canonical = JSON.stringify({
    title: (input.title || '').trim(),
    doc_content: (input.doc_content || '').trim(),
    folder: input.folder || null,
    icon: input.icon || null,
    tags: Array.isArray(input.tags) ? [...input.tags].sort() : [],
  })
  return crypto.createHash('sha256').update(canonical).digest('hex').slice(0, 24)
}

function isMissingVersionsTableError(error: any): boolean {
  if (!error) return false
  const code = String(error.code || '')
  const msg = String(error.message || '').toLowerCase()
  return (
    code === '42P01' ||
    code === '42883' ||
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    msg.includes('seven_document_versions') ||
    msg.includes('create_document_version')
  )
}

function computeSimpleLineDiff(oldText: string, newText: string): {
  added_lines: number
  removed_lines: number
  preview_diff: string
} {
  const oldLines = (oldText || '').split('\n')
  const newLines = (newText || '').split('\n')
  const oldSet = new Set(oldLines)
  const newSet = new Set(newLines)
  const diffLines: string[] = []
  let added = 0
  let removed = 0

  const maxLen = Math.max(oldLines.length, newLines.length)
  for (let i = 0; i < maxLen; i++) {
    const o = oldLines[i]
    const n = newLines[i]
    if (o === n) continue
    if (o !== undefined && !newSet.has(o)) {
      removed++
      if (diffLines.length < 80) diffLines.push(`- ${o}`)
    }
    if (n !== undefined && !oldSet.has(n)) {
      added++
      if (diffLines.length < 80) diffLines.push(`+ ${n}`)
    }
  }

  return {
    added_lines: added,
    removed_lines: removed,
    preview_diff: diffLines.join('\n'),
  }
}

async function recordDocumentVersion(
  supabase: SupabaseClient,
  params: {
    workspace_id: string
    title: string
    icon?: string | null
    folder?: string | null
    doc_content: string
    metadata?: Record<string, any>
    author_type: VersionAuthorType
    author_name: string
    change_source: VersionChangeSource
    change_summary?: string | null
    created_at?: number
  }
): Promise<{ version: DocumentVersionRow | null; warning?: string }> {
  const id = crypto.randomUUID()
  const metadata = params.metadata || {}
  const hash = computeVersionHash({
    title: params.title,
    doc_content: params.doc_content,
    folder: params.folder,
    icon: params.icon,
    tags: normalizeTags(metadata),
  })
  const createdAt = params.created_at ?? Date.now()

  try {
    const { data, error } = await supabase.rpc('create_document_version', {
      p_id: id,
      p_workspace_id: params.workspace_id,
      p_title: params.title || 'Sin título',
      p_icon: params.icon || '📄',
      p_folder: params.folder ?? null,
      p_doc_content: params.doc_content || '',
      p_metadata: metadata,
      p_author_type: params.author_type,
      p_author_name: params.author_name || 'AI Bot',
      p_change_source: params.change_source,
      p_change_summary: params.change_summary || null,
      p_content_hash: hash,
      p_created_at: createdAt,
    })

    if (!error && data) {
      return { version: data as DocumentVersionRow }
    }

    if (error && !isMissingVersionsTableError(error)) {
      // Fallback to direct insert in case RPC signature differs
      const { data: latest } = await supabase
        .from('seven_document_versions')
        .select('version_number')
        .eq('workspace_id', params.workspace_id)
        .order('version_number', { ascending: false })
        .limit(1)
        .maybeSingle()

      const nextNum = (latest?.version_number || 0) + 1
      const { data: inserted, error: insErr } = await supabase
        .from('seven_document_versions')
        .insert({
          id,
          workspace_id: params.workspace_id,
          version_number: nextNum,
          title: params.title || 'Sin título',
          icon: params.icon || '📄',
          folder: params.folder ?? null,
          doc_content: params.doc_content || '',
          metadata,
          author_type: params.author_type,
          author_name: params.author_name || 'AI Bot',
          change_source: params.change_source,
          change_summary: params.change_summary || null,
          content_hash: hash,
          created_at: createdAt,
        })
        .select('*')
        .single()

      if (!insErr && inserted) {
        return { version: inserted as DocumentVersionRow }
      }
      return {
        version: null,
        warning: `Version snapshot skipped: ${insErr?.message || error.message}`,
      }
    }

    return {
      version: null,
      warning:
        'Version history table (seven_document_versions) is not yet created in Supabase. Run src/supabase_schema.sql.',
    }
  } catch (err: any) {
    return {
      version: null,
      warning: `Version snapshot failed: ${err?.message || String(err)}`,
    }
  }
}

async function ensurePreChangeSnapshot(
  supabase: SupabaseClient,
  existing: any,
  reason: string
): Promise<{ version: DocumentVersionRow | null; warning?: string }> {
  const existingMetadata = existing.metadata || {}
  const existingHash = computeVersionHash({
    title: existing.title,
    doc_content: existing.doc_content,
    folder: existing.folder,
    icon: existing.icon,
    tags: normalizeTags(existingMetadata),
  })

  try {
    const { data: latest, error } = await supabase
      .from('seven_document_versions')
      .select('id, version_number, content_hash')
      .eq('workspace_id', existing.id)
      .order('version_number', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (error) {
      if (isMissingVersionsTableError(error)) {
        return {
          version: null,
          warning:
            'Version history table (seven_document_versions) is not yet created in Supabase.',
        }
      }
    } else if (latest && latest.content_hash === existingHash) {
      // Latest snapshot already matches current state — no duplicate needed
      return { version: latest as DocumentVersionRow }
    }
  } catch {
    // continue and attempt snapshot
  }

  const prevEditor =
    existingMetadata.lastEditedBy ||
    existingMetadata.createdBy ||
    'Usuario'
  const prevWasBot =
    Boolean(existingMetadata.lastBotEditedBy) &&
    existingMetadata.lastBotEditedBy === prevEditor &&
    existingMetadata.lastBotEditedAt &&
    Math.abs((existing.updated_at || 0) - existingMetadata.lastBotEditedAt) < 5000

  return recordDocumentVersion(supabase, {
    workspace_id: existing.id,
    title: existing.title || 'Sin título',
    icon: existing.icon || '📄',
    folder: existing.folder ?? null,
    doc_content: existing.doc_content || '',
    metadata: existingMetadata,
    author_type: prevWasBot ? 'agent' : 'user',
    author_name: prevEditor,
    change_source: 'mcp_pre_update',
    change_summary: reason,
    created_at: existing.updated_at || Date.now(),
  })
}

// ============================================================================
// MCP Server Factory (stateless per request for Vercel serverless)
// ============================================================================

function createSevenNoteMcpServer(supabase: SupabaseClient): McpServer {
  const allowPrivate = includePrivateRecords()

  const server = new McpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
  })

  // Helper: fetch IDs of private spaces so bots NEVER read docs/canvas/tags inside private spaces
  async function getPrivateSpaceIds(): Promise<Set<string>> {
    if (allowPrivate) return new Set()
    const { data, error } = await supabase
      .from('seven_spaces')
      .select('id')
      .eq('is_private', true)
    if (error) throw new Error(`Supabase error checking private spaces: ${error.message}`)
    return new Set((data || []).map((s: any) => s.id))
  }

  // --------------------------------------------------------------------------
  // Tool 1: list_spaces
  // --------------------------------------------------------------------------
  server.registerTool(
    'list_spaces',
    {
      title: 'List Spaces',
      description:
        'List all active non-private spaces (including shared and admin-only team spaces) in Seven Note. Start here to understand how the team organizes its knowledge.',
      inputSchema: {},
    },
    async () => {
      let query = supabase
        .from('seven_spaces')
        .select('id, name, icon, color, sort_order, folder_order, updated_at, is_private, admin_only')
        .eq('is_deleted', false)
        .order('sort_order', { ascending: true, nullsFirst: false })
        .order('updated_at', { ascending: false })

      if (!allowPrivate) {
        query = query.eq('is_private', false)
      }

      const { data, error } = await query
      if (error) throw new Error(`Supabase error listing spaces: ${error.message}`)

      const spaces = (data || []).map((s: any) => ({
        id: s.id,
        name: s.name,
        icon: s.icon,
        color: s.color,
        admin_only: Boolean(s.admin_only),
        folders: Array.isArray(s.folder_order) ? s.folder_order : [],
        updated_at: s.updated_at,
      }))

      return jsonText({ count: spaces.length, spaces })
    }
  )

  // --------------------------------------------------------------------------
  // Tool 2: list_documents
  // --------------------------------------------------------------------------
  server.registerTool(
    'list_documents',
    {
      title: 'List Documents',
      description:
        'List active non-private documents/pages in Seven Note (includes shared and admin-only spaces; excludes private spaces and private documents). Filter by space_id, folder, tag, or favorites_only.',
      inputSchema: {
        space_id: z.string().optional().describe('Filter by space ID (from list_spaces).'),
        folder: z.string().optional().describe('Filter by exact folder name.'),
        tag: z.string().optional().describe('Filter by tag name (case-insensitive).'),
        favorites_only: z.boolean().optional().describe('Only return favorite documents.'),
        limit: z.number().int().min(1).max(200).optional().describe('Max documents to return (default 50).'),
      },
    },
    async ({ space_id, folder, tag, favorites_only, limit }) => {
      const privateSpaceIds = await getPrivateSpaceIds()
      if (space_id && privateSpaceIds.has(space_id)) {
        return jsonText({ count: 0, documents: [], error: 'Access denied: space is private.' })
      }

      const maxRows = limit ?? 50
      let query = supabase
        .from('seven_workspaces')
        .select(
          'id, space_id, parent_id, folder, title, icon, view_mode, is_favorite, metadata, created_at, updated_at, is_private'
        )
        .eq('is_deleted', false)
        .order('updated_at', { ascending: false })
        .limit(tag || privateSpaceIds.size > 0 ? 300 : maxRows)

      if (!allowPrivate) query = query.eq('is_private', false)
      if (space_id) query = query.eq('space_id', space_id)
      if (folder) query = query.eq('folder', folder)
      if (favorites_only) query = query.eq('is_favorite', true)

      const { data, error } = await query
      if (error) throw new Error(`Supabase error listing documents: ${error.message}`)

      const tagLower = tag?.trim().toLowerCase()
      let docs = (data || [])
        .filter((d: any) => !privateSpaceIds.has(d.space_id || DEFAULT_SPACE_ID))
        .map((d: any) => ({
          id: d.id,
          title: d.title,
          space_id: d.space_id || DEFAULT_SPACE_ID,
          parent_id: d.parent_id || null,
          folder: d.folder || null,
          icon: d.icon,
          view_mode: d.view_mode,
          is_favorite: Boolean(d.is_favorite),
          tags: normalizeTags(d.metadata),
          created_at: d.created_at,
          updated_at: d.updated_at,
        }))

      if (tagLower) {
        docs = docs.filter((d) => d.tags.some((t) => t.toLowerCase() === tagLower))
      }

      docs = docs.slice(0, maxRows)

      return jsonText({ count: docs.length, documents: docs })
    }
  )

  // --------------------------------------------------------------------------
  // Tool 3: search_knowledge
  // --------------------------------------------------------------------------
  server.registerTool(
    'search_knowledge',
    {
      title: 'Search Team Knowledge',
      description:
        'Search across Seven Note documents (titles, content, folders, tags) and canvas notes in shared and admin-only spaces (excludes all private spaces and private documents). Returns ranked matches with text snippets so you can decide which document to read in full with get_document.',
      inputSchema: {
        query: z.string().min(1).describe('Search query or keywords.'),
        space_id: z.string().optional().describe('Optional space ID to narrow the search.'),
        include_canvas: z.boolean().optional().describe('Also search canvas notes (default true).'),
        limit: z.number().int().min(1).max(30).optional().describe('Max results to return (default 10).'),
      },
    },
    async ({ query: rawQuery, space_id, include_canvas, limit }) => {
      const privateSpaceIds = await getPrivateSpaceIds()
      if (space_id && privateSpaceIds.has(space_id)) {
        return jsonText({ query: rawQuery, total_matches: 0, results: [], error: 'Access denied: space is private.' })
      }

      const maxResults = limit ?? 10
      const terms = rawQuery
        .toLowerCase()
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2)
      const effectiveTerms = terms.length > 0 ? terms : [rawQuery.trim().toLowerCase()]

      let docQuery = supabase
        .from('seven_workspaces')
        .select('id, space_id, folder, title, icon, view_mode, doc_content, metadata, updated_at, is_private')
        .eq('is_deleted', false)
        .order('updated_at', { ascending: false })
        .limit(400)

      if (!allowPrivate) docQuery = docQuery.eq('is_private', false)
      if (space_id) docQuery = docQuery.eq('space_id', space_id)

      const { data: docs, error: docError } = await docQuery
      if (docError) throw new Error(`Supabase error searching documents: ${docError.message}`)

      const results: Array<{
        type: 'document' | 'canvas_node'
        id: string
        workspace_id?: string
        space_id?: string
        folder?: string | null
        title: string
        tags?: string[]
        score: number
        snippet: string
        updated_at: number
      }> = []

      const allowedWorkspaceIds = new Set<string>()
      const workspaceTitleMap = new Map<string, string>()

      for (const doc of docs || []) {
        if (privateSpaceIds.has(doc.space_id || DEFAULT_SPACE_ID)) continue
        allowedWorkspaceIds.add(doc.id)
        workspaceTitleMap.set(doc.id, doc.title || 'Sin título')

        const titleLower = (doc.title || '').toLowerCase()
        const folderLower = (doc.folder || '').toLowerCase()
        const tags = normalizeTags(doc.metadata)
        const tagsLower = tags.join(' ').toLowerCase()
        const plainBody = htmlToPlainText(doc.doc_content || '')
        const bodyLower = plainBody.toLowerCase()

        let score = 0
        const fullPhrase = rawQuery.trim().toLowerCase()
        if (titleLower.includes(fullPhrase)) score += 15
        if (bodyLower.includes(fullPhrase)) score += 8

        for (const term of effectiveTerms) {
          if (titleLower.includes(term)) score += 6
          if (tagsLower.includes(term)) score += 4
          if (folderLower.includes(term)) score += 3
          if (bodyLower.includes(term)) score += 2
        }

        if (score > 0) {
          results.push({
            type: 'document',
            id: doc.id,
            space_id: doc.space_id || DEFAULT_SPACE_ID,
            folder: doc.folder || null,
            title: doc.title || 'Sin título',
            tags,
            score,
            snippet: buildSnippet(plainBody || doc.title || '', effectiveTerms),
            updated_at: doc.updated_at,
          })
        }
      }

      if (include_canvas !== false && allowedWorkspaceIds.size > 0) {
        const { data: nodes, error: nodeError } = await supabase
          .from('seven_canvas_nodes')
          .select('id, workspace_id, type, data, updated_at')
          .eq('is_deleted', false)
          .order('updated_at', { ascending: false })
          .limit(300)

        if (!nodeError && nodes) {
          for (const node of nodes) {
            if (!allowedWorkspaceIds.has(node.workspace_id)) continue
            const nodeData = node.data || {}
            const nodeText = [
              nodeData.title,
              nodeData.label,
              nodeData.content,
              nodeData.text,
              nodeData.url,
              Array.isArray(nodeData.todos)
                ? nodeData.todos.map((t: any) => t?.text || '').join(' ')
                : '',
            ]
              .filter(Boolean)
              .join(' ')
            const plainNode = htmlToPlainText(nodeText)
            const lowerNode = plainNode.toLowerCase()

            let score = 0
            for (const term of effectiveTerms) {
              if (lowerNode.includes(term)) score += 3
            }

            if (score > 0) {
              results.push({
                type: 'canvas_node',
                id: node.id,
                workspace_id: node.workspace_id,
                title: `${workspaceTitleMap.get(node.workspace_id) || 'Tablero'} (${node.type})`,
                score,
                snippet: buildSnippet(plainNode, effectiveTerms),
                updated_at: node.updated_at,
              })
            }
          }
        }
      }

      results.sort((a, b) => b.score - a.score || b.updated_at - a.updated_at)

      return jsonText({
        query: rawQuery,
        total_matches: results.length,
        results: results.slice(0, maxResults),
      })
    }
  )

  // --------------------------------------------------------------------------
  // Tool 4: get_document
  // --------------------------------------------------------------------------
  server.registerTool(
    'get_document',
    {
      title: 'Get Document',
      description:
        'Read the full content of a Seven Note document by its ID, converted to clean Markdown, along with metadata, tags, custom properties, and optional canvas nodes.',
      inputSchema: {
        id: z.string().min(1).describe('Document ID (from list_documents or search_knowledge).'),
        include_canvas: z.boolean().optional().describe('Also include canvas nodes/edges for this document.'),
      },
    },
    async ({ id, include_canvas }) => {
      const [privateSpaceIds, { data: doc, error }] = await Promise.all([
        getPrivateSpaceIds(),
        supabase
          .from('seven_workspaces')
          .select('*')
          .eq('id', id)
          .eq('is_deleted', false)
          .maybeSingle(),
      ])

      if (error) throw new Error(`Supabase error fetching document: ${error.message}`)
      if (!doc) {
        return jsonText({ found: false, error: `Document '${id}' not found.` })
      }
      if (!allowPrivate && (doc.is_private || privateSpaceIds.has(doc.space_id || DEFAULT_SPACE_ID))) {
        return jsonText({ found: false, error: 'Access denied: document or its space is private.' })
      }

      const metadata = doc.metadata || {}
      const payload: Record<string, unknown> = {
        found: true,
        id: doc.id,
        title: doc.title,
        space_id: doc.space_id || DEFAULT_SPACE_ID,
        parent_id: doc.parent_id || null,
        folder: doc.folder || null,
        icon: doc.icon,
        view_mode: doc.view_mode,
        is_favorite: Boolean(doc.is_favorite),
        tags: normalizeTags(metadata),
        custom_properties: Array.isArray(metadata.customProperties) ? metadata.customProperties : [],
        database_data: metadata.databaseData || null,
        created_by: metadata.createdBy || null,
        last_edited_by: metadata.lastEditedBy || null,
        created_at: doc.created_at,
        updated_at: doc.updated_at,
        markdown: htmlToMarkdown(doc.doc_content || ''),
      }

      if (include_canvas) {
        const [{ data: nodes }, { data: edges }] = await Promise.all([
          supabase
            .from('seven_canvas_nodes')
            .select('id, type, position_x, position_y, width, height, data, updated_at')
            .eq('workspace_id', id)
            .eq('is_deleted', false),
          supabase
            .from('seven_canvas_edges')
            .select('id, source, target, label, color, edge_type')
            .eq('workspace_id', id)
            .eq('is_deleted', false),
        ])
        payload.canvas = {
          nodes: nodes || [],
          edges: edges || [],
        }
      }

      return jsonText(payload)
    }
  )

  // --------------------------------------------------------------------------
  // Tool 5: create_document
  // --------------------------------------------------------------------------
  server.registerTool(
    'create_document',
    {
      title: 'Create Document',
      description:
        'Create a new shared document/note in Seven Note. Content can be Markdown (recommended) or HTML. To embed interactive HTML dashboards, charts, or interactive tables (with full CSS/JS), use a fenced ```html-embed title="My Dashboard" height="auto" ... ``` block inside Markdown, or pass a full <!DOCTYPE html> document, or use the dedicated embed_html_widget tool. Changes sync automatically to the web and desktop app.',
      inputSchema: {
        title: z.string().min(1).describe('Title of the new document.'),
        content: z.string().optional().describe('Document body in Markdown (or HTML).'),
        space_id: z.string().optional().describe('Target space ID (defaults to default-workspace).'),
        folder: z.string().optional().describe('Optional folder name inside the space.'),
        parent_id: z.string().optional().describe('Optional parent document ID for nested pages.'),
        icon: z.string().optional().describe('Emoji icon (default 📄).'),
        tags: z.array(z.string()).optional().describe('Optional list of tag names.'),
        created_by: z
          .string()
          .optional()
          .describe(
            'Full name, first name, email, or user ID of the team member who requested creating this note (e.g. "Maikol", "Marcos", "Melissa"). Always pass the requesting team member so the note is attributed to them (with their avatar and edit permissions). Only omit or pass the bot name for autonomous bot notes.'
          ),
      },
    },
    async ({ title, content, space_id, folder, parent_id, icon, tags, created_by }) => {
      const targetSpaceId = space_id?.trim() || DEFAULT_SPACE_ID
      const privateSpaceIds = await getPrivateSpaceIds()
      if (privateSpaceIds.has(targetSpaceId)) {
        return jsonText({ created: false, error: 'Access denied: cannot create documents inside a private space.' })
      }

      const now = Date.now()
      const id = crypto.randomUUID()
      const rawAuthor = created_by?.trim() || 'AI Bot'
      const matchedProfile = await resolveAuthorProfile(supabase, created_by)
      const authorName = matchedProfile?.fullName || rawAuthor
      const htmlContent = markdownToHtml(content || '')

      const row = {
        id,
        space_id: targetSpaceId,
        parent_id: parent_id?.trim() || null,
        folder: folder?.trim() || null,
        title: title.trim(),
        icon: icon?.trim() || '📄',
        color: '#6366f1',
        view_mode: 'doc',
        doc_content: htmlContent,
        created_at: now,
        updated_at: now,
        is_favorite: false,
        is_deleted: false,
        is_private: false,
        // Explicitly set user_id and owner_member (null if unmatched) so Postgres never applies a hardcoded default owner
        user_id: matchedProfile?.id || null,
        owner_member: matchedProfile?.id || null,
        metadata: {
          tags: tags || [],
          ownerName: authorName,
          createdBy: authorName,
          lastEditedBy: authorName,
        },
      }

      const { error } = await supabase.from('seven_workspaces').insert(row)
      if (error) throw new Error(`Supabase error creating document: ${error.message}`)

      const { version: initialVersion, warning: versionWarning } = await recordDocumentVersion(
        supabase,
        {
          workspace_id: id,
          title: row.title,
          icon: row.icon,
          folder: row.folder,
          doc_content: htmlContent,
          metadata: row.metadata,
          author_type: 'agent',
          author_name: authorName,
          change_source: 'mcp_create',
          change_summary: 'Documento creado por agente',
          created_at: now,
        }
      )

      return jsonText({
        created: true,
        id,
        title: row.title,
        space_id: row.space_id,
        folder: row.folder,
        created_by: authorName,
        author_user_id: matchedProfile?.id || null,
        author_matched: Boolean(matchedProfile),
        updated_at: now,
        version_id: initialVersion?.id || null,
        version_number: initialVersion?.version_number || null,
        ...(versionWarning ? { versioning_warning: versionWarning } : {}),
      })
    }
  )

  // --------------------------------------------------------------------------
  // Tool 6: update_document
  // --------------------------------------------------------------------------
  server.registerTool(
    'update_document',
    {
      title: 'Update Document',
      description:
        'Update an existing shared document in Seven Note. Automatically saves a pre-change rollback snapshot and records a new version in the document version history. Supports replacing the full content or appending new Markdown/HTML, including interactive HTML widgets via ```html-embed title="..." height="auto" ... ``` fenced blocks.',
      inputSchema: {
        id: z.string().min(1).describe('ID of the document to update.'),
        title: z.string().optional().describe('New title (omit to keep existing).'),
        content: z.string().optional().describe('New content in Markdown or HTML.'),
        mode: z
          .enum(['replace', 'append'])
          .optional()
          .describe('Whether to replace or append content (default "replace").'),
        folder: z.string().nullable().optional().describe('New folder name, or null to remove from folder.'),
        icon: z.string().optional().describe('New emoji icon.'),
        tags: z.array(z.string()).optional().describe('Replace document tags.'),
        edited_by: z
          .string()
          .optional()
          .describe(
            'Name or email of the team member who requested this edit, or the bot name (default "AI Bot").'
          ),
        change_summary: z
          .string()
          .optional()
          .describe('Short description of what changed and why (saved in version history).'),
      },
    },
    async ({ id, title, content, mode, folder, icon, tags, edited_by, change_summary }) => {
      const [privateSpaceIds, { data: existing, error: fetchError }] = await Promise.all([
        getPrivateSpaceIds(),
        supabase
          .from('seven_workspaces')
          .select('*')
          .eq('id', id)
          .eq('is_deleted', false)
          .maybeSingle(),
      ])

      if (fetchError) throw new Error(`Supabase error reading document: ${fetchError.message}`)
      if (!existing) {
        return jsonText({ updated: false, error: `Document '${id}' not found.` })
      }
      if (!allowPrivate && (existing.is_private || privateSpaceIds.has(existing.space_id || DEFAULT_SPACE_ID))) {
        return jsonText({ updated: false, error: 'Access denied: document or its space is private.' })
      }

      const rawEditor = edited_by?.trim() || 'AI Bot'
      const matchedEditor = await resolveAuthorProfile(supabase, edited_by)
      const editor = matchedEditor?.fullName || rawEditor

      // 1. Save a rollback point of the pre-change state before applying agent edits
      const { version: prevVersion, warning: preWarning } = await ensurePreChangeSnapshot(
        supabase,
        existing,
        `Respaldo automático antes de edición de ${editor}`
      )

      const now = Math.max(Date.now(), (existing.updated_at || 0) + 1)
      const updates: Record<string, unknown> = {
        updated_at: now,
      }

      const nextTitle = title !== undefined ? title.trim() : existing.title
      const nextFolder = folder !== undefined ? folder : existing.folder
      const nextIcon = icon !== undefined ? icon.trim() : existing.icon
      let nextDocContent = existing.doc_content || ''

      if (title !== undefined) updates.title = nextTitle
      if (folder !== undefined) updates.folder = nextFolder
      if (icon !== undefined) updates.icon = nextIcon

      if (content !== undefined) {
        const rendered = markdownToHtml(content)
        if (mode === 'append' && existing.doc_content) {
          nextDocContent = `${existing.doc_content}${rendered}`
        } else {
          nextDocContent = rendered
        }
        updates.doc_content = nextDocContent
      }

      const nextMetadata = {
        ...(existing.metadata || {}),
        lastEditedBy: editor,
        lastBotEditedBy: rawEditor,
        lastBotEditedAt: now,
      }
      if (tags !== undefined) {
        nextMetadata.tags = tags
      }
      updates.metadata = nextMetadata

      const { error: updateError } = await supabase
        .from('seven_workspaces')
        .update(updates)
        .eq('id', id)

      if (updateError) throw new Error(`Supabase error updating document: ${updateError.message}`)

      // 2. Record the new version after the edit
      const autoSummary =
        change_summary?.trim() ||
        (content !== undefined
          ? mode === 'append'
            ? `Contenido añadido por ${editor}`
            : `Contenido actualizado por ${editor}`
          : `Metadatos actualizados por ${editor}`)

      const { version: newVersion, warning: postWarning } = await recordDocumentVersion(supabase, {
        workspace_id: id,
        title: nextTitle,
        icon: nextIcon,
        folder: nextFolder,
        doc_content: nextDocContent,
        metadata: nextMetadata,
        author_type: 'agent',
        author_name: editor,
        change_source: 'mcp_update',
        change_summary: autoSummary,
        created_at: now,
      })

      const warning = postWarning || preWarning

      return jsonText({
        updated: true,
        id,
        title: nextTitle,
        mode: content !== undefined ? mode || 'replace' : 'metadata_only',
        updated_at: now,
        version_id: newVersion?.id || null,
        version_number: newVersion?.version_number || null,
        previous_version_id: prevVersion?.id || null,
        previous_version_number: prevVersion?.version_number || null,
        change_summary: autoSummary,
        ...(warning ? { versioning_warning: warning } : {}),
      })
    }
  )

  // --------------------------------------------------------------------------
  // Tool 6a-0: get_html_dashboard_skill
  // --------------------------------------------------------------------------
  server.registerTool(
    'get_html_dashboard_skill',
    {
      title: 'Get HTML Dashboard Design Skill (Anti-AI-Slop)',
      description:
        'Returns the official Seven Note design skill, CSS tokens, anti-AI-slop rules, and reference blueprint for building clean, Linear/Stripe-grade interactive HTML dashboards, tables, and charts with embed_html_widget. Call this BEFORE generating complex dashboards or interactive tables.',
      inputSchema: {},
    },
    async () => {
      const skillText = `# Seven Note — Interactive HTML Dashboard & Table Craft Rules (Anti-AI-Slop)

## Strictly Forbidden
- NO gradients (linear-gradient / radial-gradient) on backgrounds, cards, headers, or buttons.
- NO glowing or heavy drop shadows. Use crisp 1px solid var(--sn-border) hairlines.
- NO inflated border-radius (16px/24px/rounded-3xl). Use 6px for controls/badges, 10px for cards/tables.
- NO rainbow KPI cards. Keep all cards neutral (var(--sn-surface)); reserve color for semantic deltas (--sn-success / --sn-danger) and single accent (--sn-accent).
- NO Unicode emojis as UI icons (no 🚀, 📊, 🔥, ✅). Use clean 14-16px inline SVGs (stroke="currentColor" stroke-width="1.6" fill="none") or typography.
- NO hardcoded dark/light hex backgrounds (#0f172a, #111827, #ffffff). ALWAYS use injected Seven Note CSS variables so both Light & Dark mode work natively.
- NO marketing hero banners or centered fluff headers. Start directly with compact header + controls + data.

## Injected Semantic CSS Variables (Auto-synced to Light/Dark Theme)
--sn-bg, --sn-surface, --sn-surface-2, --sn-text, --sn-muted, --sn-subtle,
--sn-border, --sn-border-strong, --sn-accent (#7c3aed), --sn-accent-soft,
--sn-success, --sn-warning, --sn-danger

## Craft Rules
1. Compact single-row header: left = 15px semibold title + 12px muted subtitle; right = 30px height search/segmented filters.
2. Apply font-variant-numeric: tabular-nums to ALL numbers, KPIs, dates, percentages, and right-aligned numeric table columns.
3. KPI strip: single 1px-bordered grid (gap: 1px; background: var(--sn-border); border-radius: 10px; overflow: hidden) with var(--sn-surface) cells, 11px muted label, 22px semibold value, 11px delta.
4. Interactive tables: real working search + filter pills + clickable column sort; 11px uppercase muted headers; 13px crisp rows; quiet 6px status dots instead of neon pills.
5. Charts: clean inline SVG bars/lines/sparklines with var(--sn-accent) + var(--sn-border-strong) and subtle hover tooltips.`

      return {
        content: [{ type: 'text', text: skillText }],
      }
    }
  )

  // --------------------------------------------------------------------------
  // Tool 6a: embed_html_widget
  // --------------------------------------------------------------------------
  server.registerTool(
    'embed_html_widget',
    {
      title: 'Embed Interactive HTML Widget / Dashboard',
      description:
        'Embed an interactive HTML/CSS/JS dashboard, interactive sortable/filterable table, chart, or custom widget inside a Seven Note document. Renders safely in a sandboxed iframe with full JS execution, auto-resizing, and fullscreen mode. DESIGN RULES (ANTI-AI-SLOP — call get_html_dashboard_skill for full blueprint): Match Seven Note minimalist Linear/Stripe aesthetic — ALWAYS use injected CSS vars (--sn-bg, --sn-surface, --sn-surface-2, --sn-text, --sn-muted, --sn-border, --sn-border-strong, --sn-accent, --sn-success, --sn-warning, --sn-danger) instead of hardcoded colors; NO gradients, NO glowing shadows, NO rounded-3xl (use 6px controls / 10px cards), NO rainbow KPI cards, NO emoji icons (use clean inline SVGs), and ALWAYS use font-variant-numeric: tabular-nums on numbers. Provide document_id to append to an existing document, or omit document_id to create a new document.',
      inputSchema: {
        html: z
          .string()
          .min(1)
          .describe(
            'Self-contained HTML/CSS/JS code for the dashboard, interactive table, chart, or widget (snippet or full <!DOCTYPE html> document).'
          ),
        widget_title: z
          .string()
          .optional()
          .describe('Header title shown on the widget card (default "Dashboard Interactivo").'),
        height: z
          .string()
          .optional()
          .describe('Iframe height in pixels (e.g. "520") or "auto" (default "auto").'),
        document_id: z
          .string()
          .optional()
          .describe('Existing document ID to append the widget to. Omit to create a new document.'),
        title: z
          .string()
          .optional()
          .describe('Title for the new document (used when document_id is omitted).'),
        intro_markdown: z
          .string()
          .optional()
          .describe('Optional Markdown text placed above the widget.'),
        space_id: z.string().optional().describe('Target space ID when creating a new document.'),
        folder: z.string().optional().describe('Optional folder name when creating a new document.'),
        icon: z.string().optional().describe('Emoji icon when creating a new document (default 📊).'),
        tags: z.array(z.string()).optional().describe('Optional tags when creating a new document.'),
        created_by: z
          .string()
          .optional()
          .describe('Name, email, or ID of the requesting team member or bot.'),
      },
    },
    async ({
      html,
      widget_title,
      height,
      document_id,
      title,
      intro_markdown,
      space_id,
      folder,
      icon,
      tags,
      created_by,
    }) => {
      const wTitle = widget_title?.trim() || 'Dashboard Interactivo'
      const wHeight = height?.trim() || 'auto'
      const embedHtml = buildHtmlEmbedTag(html, wTitle, wHeight)
      const introHtml = intro_markdown?.trim() ? markdownToHtml(intro_markdown) : ''
      const combinedHtml = `${introHtml}${embedHtml}`

      const now = Date.now()
      const rawAuthor = created_by?.trim() || 'AI Bot'
      const matchedProfile = await resolveAuthorProfile(supabase, created_by)
      const authorName = matchedProfile?.fullName || rawAuthor

      // Case 1: Append to existing document
      if (document_id?.trim()) {
        const docId = document_id.trim()
        const { data: existing, error: fetchError } = await supabase
          .from('seven_workspaces')
          .select('*')
          .eq('id', docId)
          .single()

        if (fetchError || !existing) {
          return jsonText({ embedded: false, error: `Document not found: ${docId}` })
        }
        if (!includePrivateRecords() && existing.is_private) {
          return jsonText({ embedded: false, error: 'Access denied: private document.' })
        }

        const nextDocContent = `${existing.doc_content || ''}${combinedHtml}`
        const nextMetadata = {
          ...(existing.metadata || {}),
          lastEditedBy: authorName,
        }

        await recordDocumentVersion(supabase, {
          workspace_id: docId,
          title: existing.title,
          icon: existing.icon,
          folder: existing.folder,
          doc_content: existing.doc_content || '',
          metadata: existing.metadata || {},
          author_type: 'agent',
          author_name: authorName,
          change_source: 'mcp_pre_update',
          change_summary: `Snapshot previo a insertar widget HTML: ${wTitle}`,
          created_at: now - 1,
        })

        const { error: updateError } = await supabase
          .from('seven_workspaces')
          .update({
            doc_content: nextDocContent,
            updated_at: now,
            metadata: nextMetadata,
          })
          .eq('id', docId)

        if (updateError) {
          throw new Error(`Supabase error embedding HTML widget: ${updateError.message}`)
        }

        const { version: newVersion } = await recordDocumentVersion(supabase, {
          workspace_id: docId,
          title: existing.title,
          icon: existing.icon,
          folder: existing.folder,
          doc_content: nextDocContent,
          metadata: nextMetadata,
          author_type: 'agent',
          author_name: authorName,
          change_source: 'mcp_update',
          change_summary: `Widget HTML interactivo añadido: ${wTitle}`,
          created_at: now,
        })

        return jsonText({
          embedded: true,
          mode: 'appended',
          document_id: docId,
          document_title: existing.title,
          widget_title: wTitle,
          height: wHeight,
          updated_at: now,
          version_number: newVersion?.version_number || null,
        })
      }

      // Case 2: Create a new document with the interactive HTML widget
      const targetSpaceId = space_id?.trim() || DEFAULT_SPACE_ID
      const privateSpaceIds = await getPrivateSpaceIds()
      if (privateSpaceIds.has(targetSpaceId)) {
        return jsonText({
          embedded: false,
          error: 'Access denied: cannot create documents inside a private space.',
        })
      }

      const newId = crypto.randomUUID()
      const docTitle = title?.trim() || wTitle
      const row = {
        id: newId,
        space_id: targetSpaceId,
        parent_id: null,
        folder: folder?.trim() || null,
        title: docTitle,
        icon: icon?.trim() || '📊',
        color: '#6366f1',
        view_mode: 'doc',
        doc_content: combinedHtml,
        created_at: now,
        updated_at: now,
        is_favorite: false,
        is_deleted: false,
        is_private: false,
        user_id: matchedProfile?.id || null,
        owner_member: matchedProfile?.id || null,
        metadata: {
          tags: tags || ['dashboard', 'html'],
          ownerName: authorName,
          createdBy: authorName,
          lastEditedBy: authorName,
        },
      }

      const { error: insertError } = await supabase.from('seven_workspaces').insert(row)
      if (insertError) {
        throw new Error(`Supabase error creating HTML widget document: ${insertError.message}`)
      }

      const { version: initialVersion } = await recordDocumentVersion(supabase, {
        workspace_id: newId,
        title: row.title,
        icon: row.icon,
        folder: row.folder,
        doc_content: combinedHtml,
        metadata: row.metadata,
        author_type: 'agent',
        author_name: authorName,
        change_source: 'mcp_create',
        change_summary: `Dashboard/Widget HTML creado por agente: ${wTitle}`,
        created_at: now,
      })

      return jsonText({
        embedded: true,
        mode: 'created',
        document_id: newId,
        document_title: row.title,
        widget_title: wTitle,
        height: wHeight,
        space_id: row.space_id,
        created_by: authorName,
        updated_at: now,
        version_number: initialVersion?.version_number || null,
      })
    }
  )

  // --------------------------------------------------------------------------
  // Tool 6b: list_document_versions
  // --------------------------------------------------------------------------
  server.registerTool(
    'list_document_versions',
    {
      title: 'List Document Versions',
      description:
        'List the version history of a Seven Note document (newest first), including snapshots created by AI agents and users. Use this before rolling back or auditing changes.',
      inputSchema: {
        workspace_id: z.string().min(1).describe('Document ID.'),
        author_type: z
          .enum(['all', 'agent', 'user'])
          .optional()
          .describe('Filter versions by author type (default "all").'),
        limit: z
          .number()
          .int()
          .min(1)
          .max(100)
          .optional()
          .describe('Max number of versions to return (default 25).'),
      },
    },
    async ({ workspace_id, author_type, limit }) => {
      const [privateSpaceIds, { data: doc, error: docErr }] = await Promise.all([
        getPrivateSpaceIds(),
        supabase
          .from('seven_workspaces')
          .select('id, title, space_id, is_private, is_deleted, updated_at')
          .eq('id', workspace_id)
          .maybeSingle(),
      ])

      if (docErr) throw new Error(`Supabase error fetching document: ${docErr.message}`)
      if (!doc || doc.is_deleted) {
        return jsonText({ found: false, error: `Document '${workspace_id}' not found.` })
      }
      if (!allowPrivate && (doc.is_private || privateSpaceIds.has(doc.space_id || DEFAULT_SPACE_ID))) {
        return jsonText({ found: false, error: 'Access denied: document or its space is private.' })
      }

      let query = supabase
        .from('seven_document_versions')
        .select(
          'id, workspace_id, version_number, title, icon, folder, doc_content, author_type, author_name, change_source, change_summary, content_hash, created_at'
        )
        .eq('workspace_id', workspace_id)
        .order('version_number', { ascending: false })
        .limit(limit ?? 25)

      if (author_type && author_type !== 'all') {
        query = query.eq('author_type', author_type)
      }

      const { data: rows, error } = await query
      if (error) {
        if (isMissingVersionsTableError(error)) {
          return jsonText({
            found: true,
            workspace_id,
            title: doc.title,
            count: 0,
            versions: [],
            error:
              'Version history table (seven_document_versions) is not yet created in Supabase. Run src/supabase_schema.sql.',
          })
        }
        throw new Error(`Supabase error listing document versions: ${error.message}`)
      }

      const versions = (rows || []).map((v: any) => {
        const plain = htmlToPlainText(v.doc_content || '')
        return {
          id: v.id,
          version_number: v.version_number,
          title: v.title,
          folder: v.folder || null,
          author_type: v.author_type,
          author_name: v.author_name,
          change_source: v.change_source,
          change_summary: v.change_summary || null,
          created_at: v.created_at,
          char_count: plain.length,
          preview: plain.length > 180 ? `${plain.slice(0, 180)}…` : plain,
        }
      })

      return jsonText({
        found: true,
        workspace_id,
        current_title: doc.title,
        count: versions.length,
        versions,
      })
    }
  )

  // --------------------------------------------------------------------------
  // Tool 6c: get_document_version
  // --------------------------------------------------------------------------
  server.registerTool(
    'get_document_version',
    {
      title: 'Get Document Version',
      description:
        'Read the full Markdown content and metadata of a specific historical version of a document, optionally comparing it against the current document.',
      inputSchema: {
        workspace_id: z.string().min(1).describe('Document ID.'),
        version_id: z.string().optional().describe('Specific version UUID (provide either version_id or version_number).'),
        version_number: z.number().int().min(1).optional().describe('Version number (e.g. 1, 2, 3).'),
        compare_with_current: z
          .boolean()
          .optional()
          .describe('If true, include a line diff comparing this version to the current live document.'),
      },
    },
    async ({ workspace_id, version_id, version_number, compare_with_current }) => {
      if (!version_id && !version_number) {
        return jsonText({
          found: false,
          error: 'Provide either version_id or version_number.',
        })
      }

      const [privateSpaceIds, { data: doc, error: docErr }] = await Promise.all([
        getPrivateSpaceIds(),
        supabase
          .from('seven_workspaces')
          .select('id, title, space_id, is_private, is_deleted, doc_content, updated_at')
          .eq('id', workspace_id)
          .maybeSingle(),
      ])

      if (docErr) throw new Error(`Supabase error fetching document: ${docErr.message}`)
      if (!doc || doc.is_deleted) {
        return jsonText({ found: false, error: `Document '${workspace_id}' not found.` })
      }
      if (!allowPrivate && (doc.is_private || privateSpaceIds.has(doc.space_id || DEFAULT_SPACE_ID))) {
        return jsonText({ found: false, error: 'Access denied: document or its space is private.' })
      }

      let verQuery = supabase
        .from('seven_document_versions')
        .select('*')
        .eq('workspace_id', workspace_id)

      if (version_id) {
        verQuery = verQuery.eq('id', version_id)
      } else if (version_number !== undefined) {
        verQuery = verQuery.eq('version_number', version_number)
      }

      const { data: ver, error: verErr } = await verQuery.maybeSingle()
      if (verErr) throw new Error(`Supabase error reading version: ${verErr.message}`)
      if (!ver) {
        return jsonText({ found: false, error: 'Requested version not found.' })
      }

      const versionMarkdown = htmlToMarkdown(ver.doc_content || '')
      const payload: Record<string, unknown> = {
        found: true,
        id: ver.id,
        workspace_id: ver.workspace_id,
        version_number: ver.version_number,
        title: ver.title,
        icon: ver.icon,
        folder: ver.folder || null,
        tags: normalizeTags(ver.metadata),
        author_type: ver.author_type,
        author_name: ver.author_name,
        change_source: ver.change_source,
        change_summary: ver.change_summary || null,
        created_at: ver.created_at,
        markdown: versionMarkdown,
      }

      if (compare_with_current) {
        const currentMarkdown = htmlToMarkdown(doc.doc_content || '')
        payload.diff_to_current = computeSimpleLineDiff(versionMarkdown, currentMarkdown)
      }

      return jsonText(payload)
    }
  )

  // --------------------------------------------------------------------------
  // Tool 6d: restore_document_version
  // --------------------------------------------------------------------------
  server.registerTool(
    'restore_document_version',
    {
      title: 'Restore Document Version',
      description:
        'Roll back a Seven Note document to a previous version from its version history. Automatically saves a safety snapshot of the current document before restoring so the rollback itself can be undone.',
      inputSchema: {
        workspace_id: z.string().min(1).describe('Document ID to restore.'),
        version_id: z.string().optional().describe('Version UUID to restore (provide version_id or version_number).'),
        version_number: z.number().int().min(1).optional().describe('Version number to restore (e.g. 2).'),
        restored_by: z.string().optional().describe('Agent or author name performing the rollback (default "AI Bot").'),
        reason: z.string().optional().describe('Optional reason for rolling back.'),
      },
    },
    async ({ workspace_id, version_id, version_number, restored_by, reason }) => {
      if (!version_id && !version_number) {
        return jsonText({
          restored: false,
          error: 'Provide either version_id or version_number to restore.',
        })
      }

      const [privateSpaceIds, { data: existing, error: docErr }] = await Promise.all([
        getPrivateSpaceIds(),
        supabase
          .from('seven_workspaces')
          .select('*')
          .eq('id', workspace_id)
          .eq('is_deleted', false)
          .maybeSingle(),
      ])

      if (docErr) throw new Error(`Supabase error fetching document: ${docErr.message}`)
      if (!existing) {
        return jsonText({ restored: false, error: `Document '${workspace_id}' not found.` })
      }
      if (!allowPrivate && (existing.is_private || privateSpaceIds.has(existing.space_id || DEFAULT_SPACE_ID))) {
        return jsonText({ restored: false, error: 'Access denied: document or its space is private.' })
      }

      let verQuery = supabase
        .from('seven_document_versions')
        .select('*')
        .eq('workspace_id', workspace_id)

      if (version_id) {
        verQuery = verQuery.eq('id', version_id)
      } else if (version_number !== undefined) {
        verQuery = verQuery.eq('version_number', version_number)
      }

      const { data: targetVer, error: verErr } = await verQuery.maybeSingle()
      if (verErr) throw new Error(`Supabase error reading target version: ${verErr.message}`)
      if (!targetVer) {
        return jsonText({ restored: false, error: 'Target version not found.' })
      }

      const rawActor = restored_by?.trim() || 'AI Bot'
      const matchedActor = await resolveAuthorProfile(supabase, restored_by)
      const actor = matchedActor?.fullName || rawActor

      // 1. Save current live state as safety backup before overwriting
      const { version: backupVer } = await ensurePreChangeSnapshot(
        supabase,
        existing,
        `Respaldo automático antes de restaurar a v${targetVer.version_number}`
      )

      const now = Math.max(Date.now(), (existing.updated_at || 0) + 1)
      const targetMeta = targetVer.metadata || {}
      const nextMetadata = {
        ...(existing.metadata || {}),
        ...(Array.isArray(targetMeta.tags) ? { tags: targetMeta.tags } : {}),
        lastEditedBy: actor,
        lastBotEditedBy: rawActor,
        lastBotEditedAt: now,
      }

      const { error: updateErr } = await supabase
        .from('seven_workspaces')
        .update({
          title: targetVer.title || existing.title,
          icon: targetVer.icon || existing.icon,
          folder: targetVer.folder ?? null,
          doc_content: targetVer.doc_content || '<p></p>',
          metadata: nextMetadata,
          updated_at: now,
        })
        .eq('id', workspace_id)

      if (updateErr) throw new Error(`Supabase error restoring document: ${updateErr.message}`)

      const summary = reason?.trim()
        ? `Restaurado a v${targetVer.version_number} (${reason.trim()})`
        : `Restaurado a v${targetVer.version_number} por ${actor}`

      const { version: restoredVer } = await recordDocumentVersion(supabase, {
        workspace_id,
        title: targetVer.title || existing.title,
        icon: targetVer.icon || existing.icon,
        folder: targetVer.folder ?? null,
        doc_content: targetVer.doc_content || '<p></p>',
        metadata: nextMetadata,
        author_type: 'agent',
        author_name: actor,
        change_source: 'mcp_restore',
        change_summary: summary,
        created_at: now,
      })

      return jsonText({
        restored: true,
        workspace_id,
        restored_from_version_id: targetVer.id,
        restored_from_version_number: targetVer.version_number,
        new_version_id: restoredVer?.id || null,
        new_version_number: restoredVer?.version_number || null,
        safety_backup_version_id: backupVer?.id || null,
        safety_backup_version_number: backupVer?.version_number || null,
        title: targetVer.title || existing.title,
        updated_at: now,
      })
    }
  )

  // --------------------------------------------------------------------------
  // Tool 7: get_canvas
  // --------------------------------------------------------------------------
  server.registerTool(
    'get_canvas',
    {
      title: 'Get Canvas Board',
      description: 'Read all active nodes and edges from a Seven Note workspace canvas board.',
      inputSchema: {
        workspace_id: z.string().min(1).describe('Workspace/document ID.'),
      },
    },
    async ({ workspace_id }) => {
      const [privateSpaceIds, { data: doc }] = await Promise.all([
        getPrivateSpaceIds(),
        supabase
          .from('seven_workspaces')
          .select('id, title, space_id, is_private, is_deleted')
          .eq('id', workspace_id)
          .maybeSingle(),
      ])

      if (!doc || doc.is_deleted) {
        return jsonText({ found: false, error: `Workspace '${workspace_id}' not found.` })
      }
      if (!allowPrivate && (doc.is_private || privateSpaceIds.has(doc.space_id || DEFAULT_SPACE_ID))) {
        return jsonText({ found: false, error: 'Access denied: workspace or its space is private.' })
      }

      const [{ data: nodes, error: nodesErr }, { data: edges, error: edgesErr }] = await Promise.all([
        supabase
          .from('seven_canvas_nodes')
          .select('id, type, position_x, position_y, width, height, data, updated_at')
          .eq('workspace_id', workspace_id)
          .eq('is_deleted', false),
        supabase
          .from('seven_canvas_edges')
          .select('id, source, target, label, color, edge_type')
          .eq('workspace_id', workspace_id)
          .eq('is_deleted', false),
      ])

      if (nodesErr) throw new Error(`Supabase error reading canvas nodes: ${nodesErr.message}`)
      if (edgesErr) throw new Error(`Supabase error reading canvas edges: ${edgesErr.message}`)

      return jsonText({
        found: true,
        workspace_id,
        title: doc.title,
        node_count: (nodes || []).length,
        edge_count: (edges || []).length,
        nodes: nodes || [],
        edges: edges || [],
      })
    }
  )

  // --------------------------------------------------------------------------
  // Tool 8: add_canvas_note
  // --------------------------------------------------------------------------
  server.registerTool(
    'add_canvas_note',
    {
      title: 'Add Canvas Note',
      description: 'Add a note or todo checklist card to a Seven Note workspace canvas board.',
      inputSchema: {
        workspace_id: z.string().min(1).describe('Target workspace/document ID.'),
        type: z.enum(['note', 'todo']).optional().describe('Card type: "note" or "todo" (default "note").'),
        title: z.string().optional().describe('Optional card title.'),
        content: z.string().optional().describe('Card text content (for type "note").'),
        todos: z.array(z.string()).optional().describe('Checklist items (for type "todo").'),
        x: z.number().optional().describe('X coordinate on canvas (default 100).'),
        y: z.number().optional().describe('Y coordinate on canvas (default 100).'),
        color: z.string().optional().describe('Card color hex (default #fef3c7).'),
      },
    },
    async ({ workspace_id, type, title, content, todos, x, y, color }) => {
      const [privateSpaceIds, { data: doc }] = await Promise.all([
        getPrivateSpaceIds(),
        supabase
          .from('seven_workspaces')
          .select('id, space_id, is_private, is_deleted')
          .eq('id', workspace_id)
          .maybeSingle(),
      ])

      if (!doc || doc.is_deleted) {
        return jsonText({ created: false, error: `Workspace '${workspace_id}' not found.` })
      }
      if (!allowPrivate && (doc.is_private || privateSpaceIds.has(doc.space_id || DEFAULT_SPACE_ID))) {
        return jsonText({ created: false, error: 'Access denied: workspace or its space is private.' })
      }

      const now = Date.now()
      const id = crypto.randomUUID()
      const cardType = type || 'note'

      const dataPayload: Record<string, unknown> = {
        title: title || '',
        color: color || '#fef3c7',
      }

      if (cardType === 'todo') {
        dataPayload.todos = (todos || []).map((text) => ({
          id: crypto.randomUUID(),
          text,
          done: false,
        }))
      } else {
        dataPayload.content = content || ''
      }

      const { error } = await supabase.from('seven_canvas_nodes').insert({
        id,
        workspace_id,
        type: cardType,
        position_x: x ?? 100,
        position_y: y ?? 100,
        width: 280,
        data: dataPayload,
        created_at: now,
        updated_at: now,
        is_deleted: false,
      })

      if (error) throw new Error(`Supabase error creating canvas node: ${error.message}`)

      return jsonText({
        created: true,
        id,
        workspace_id,
        type: cardType,
        updated_at: now,
      })
    }
  )

  // --------------------------------------------------------------------------
  // Tool 9: list_tags_and_collections
  // --------------------------------------------------------------------------
  server.registerTool(
    'list_tags_and_collections',
    {
      title: 'List Tags & Collections',
      description: 'List active tags and document collections in Seven Note, optionally filtered by space_id.',
      inputSchema: {
        space_id: z.string().optional().describe('Optional space ID.'),
      },
    },
    async ({ space_id }) => {
      const privateSpaceIds = await getPrivateSpaceIds()
      if (space_id && privateSpaceIds.has(space_id)) {
        return jsonText({ tags: [], collections: [], error: 'Access denied: space is private.' })
      }

      let tagsQuery = supabase
        .from('seven_tags')
        .select('id, space_id, name, color')
        .eq('is_deleted', false)
      let colsQuery = supabase
        .from('seven_collections')
        .select('id, space_id, name, icon, color, doc_ids, updated_at')
        .eq('is_deleted', false)

      if (space_id) {
        tagsQuery = tagsQuery.eq('space_id', space_id)
        colsQuery = colsQuery.eq('space_id', space_id)
      }

      const [{ data: tags, error: tErr }, { data: collections, error: cErr }] = await Promise.all([
        tagsQuery,
        colsQuery,
      ])

      if (tErr) throw new Error(`Supabase error listing tags: ${tErr.message}`)
      if (cErr) throw new Error(`Supabase error listing collections: ${cErr.message}`)

      return jsonText({
        tags: (tags || []).filter((t: any) => !privateSpaceIds.has(t.space_id)),
        collections: (collections || []).filter((c: any) => !privateSpaceIds.has(c.space_id)),
      })
    }
  )

  // --------------------------------------------------------------------------
  // Tool 10: list_team_members
  // --------------------------------------------------------------------------
  server.registerTool(
    'list_team_members',
    {
      title: 'List Team Members',
      description:
        'List active Seven Note team members (id, name, email, role) so bots can accurately pass created_by / edited_by when creating or updating notes on behalf of a team member.',
      inputSchema: {},
    },
    async () => {
      const { data, error } = await supabase
        .from('user_profiles')
        .select('id, full_name, email, role, status')
        .eq('status', 'active')
        .order('full_name', { ascending: true })

      if (error) throw new Error(`Supabase error listing team members: ${error.message}`)

      const members = (data || []).map((m: any) => ({
        id: m.id,
        name: (m.full_name || '').trim() || m.email,
        email: m.email,
        role: m.role,
      }))

      return jsonText({ count: members.length, members })
    }
  )

  // --------------------------------------------------------------------------
  // MCP Resources (quick context endpoints for MCP clients)
  // --------------------------------------------------------------------------
  server.registerResource(
    'spaces',
    'seven-note://spaces',
    {
      title: 'Seven Note Spaces',
      description: 'List of active non-private spaces (including admin-only) in Seven Note.',
      mimeType: 'application/json',
    },
    async () => {
      let query = supabase
        .from('seven_spaces')
        .select('id, name, icon, color, admin_only, folder_order, updated_at')
        .eq('is_deleted', false)
      if (!allowPrivate) {
        query = query.eq('is_private', false)
      }
      const { data } = await query
      return {
        contents: [
          {
            uri: 'seven-note://spaces',
            mimeType: 'application/json',
            text: JSON.stringify(data || [], null, 2),
          },
        ],
      }
    }
  )

  server.registerResource(
    'recent-documents',
    'seven-note://recent-documents',
    {
      title: 'Recent Seven Note Documents',
      description: '20 most recently updated non-private documents in Seven Note.',
      mimeType: 'application/json',
    },
    async () => {
      const privateSpaceIds = await getPrivateSpaceIds()
      let query = supabase
        .from('seven_workspaces')
        .select('id, space_id, folder, title, icon, metadata, updated_at')
        .eq('is_deleted', false)
        .order('updated_at', { ascending: false })
        .limit(60)
      if (!allowPrivate) {
        query = query.eq('is_private', false)
      }
      const { data } = await query
      const filtered = (data || [])
        .filter((d: any) => !privateSpaceIds.has(d.space_id || DEFAULT_SPACE_ID))
        .slice(0, 20)
      return {
        contents: [
          {
            uri: 'seven-note://recent-documents',
            mimeType: 'application/json',
            text: JSON.stringify(
              filtered.map((d: any) => ({
                id: d.id,
                title: d.title,
                space_id: d.space_id,
                folder: d.folder,
                tags: normalizeTags(d.metadata),
                updated_at: d.updated_at,
              })),
              null,
              2
            ),
          },
        ],
      }
    }
  )

  // ==========================================================================
  // MARKETING CAMPAIGNS TOOLS & AI GUIDE
  // ==========================================================================

  const CAMPAIGN_STATUSES = ['idea', 'planning', 'active', 'paused', 'completed'] as const
  const CAMPAIGN_SCOPES = ['internal', 'client'] as const

  const defaultCampaignMeasurement = () => [
    { id: crypto.randomUUID(), stage: 'reach', title: 'Alcance', description: 'Gente nueva (no seguidores) que descubre los videos.', target: '', actual: '' },
    { id: crypto.randomUUID(), stage: 'interest', title: 'Interés y viralidad', description: 'Envíos por DM, guardados y visitas al perfil.', target: '', actual: '' },
    { id: crypto.randomUUID(), stage: 'action', title: 'Acción', description: 'Comentarios con palabra clave, DMs y registros web.', target: '', actual: '' },
    { id: crypto.randomUUID(), stage: 'business', title: 'Negocio', description: 'Reuniones agendadas y clientes nuevos cerrados.', target: '', actual: '' }
  ]

  const normalizeMcpCampaign = (raw: any) => {
    const now = Date.now()
    return {
      id: typeof raw?.id === 'string' && raw.id.trim() ? raw.id.trim() : crypto.randomUUID(),
      title: typeof raw?.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Nueva campaña',
      subtitle: typeof raw?.subtitle === 'string' ? raw.subtitle : '',
      status: CAMPAIGN_STATUSES.includes(raw?.status) ? raw.status : 'planning',
      ownerScope: raw?.ownerScope === 'client' ? 'client' : 'internal',
      clientName:
        typeof raw?.clientName === 'string' && raw.clientName.trim()
          ? raw.clientName.trim()
          : raw?.ownerScope === 'client'
          ? 'Cliente'
          : 'Estudio Seven',
      accountHandle: typeof raw?.accountHandle === 'string' ? raw.accountHandle : '',
      websiteUrl: typeof raw?.websiteUrl === 'string' ? raw.websiteUrl : '',
      durationLabel: typeof raw?.durationLabel === 'string' ? raw.durationLabel : '',
      channels: Array.isArray(raw?.channels) && raw.channels.length > 0 ? raw.channels : ['instagram'],
      ownerName: typeof raw?.ownerName === 'string' && raw.ownerName.trim() ? raw.ownerName.trim() : 'Equipo',
      startDate: typeof raw?.startDate === 'string' ? raw.startDate : '',
      endDate: typeof raw?.endDate === 'string' ? raw.endDate : '',
      objective: typeof raw?.objective === 'string' ? raw.objective : '',
      audience: typeof raw?.audience === 'string' ? raw.audience : '',
      enemySummary: typeof raw?.enemySummary === 'string' ? raw.enemySummary : '',
      enemyPoints: Array.isArray(raw?.enemyPoints) ? raw.enemyPoints : [],
      conceptQuote: typeof raw?.conceptQuote === 'string' ? raw.conceptQuote : '',
      conceptDescription: typeof raw?.conceptDescription === 'string' ? raw.conceptDescription : '',
      keyMessages: Array.isArray(raw?.keyMessages) ? raw.keyMessages : [],
      feeds: Array.isArray(raw?.feeds) ? raw.feeds : [],
      visualIdentity: typeof raw?.visualIdentity === 'string' ? raw.visualIdentity : '',
      verbalIdentity: typeof raw?.verbalIdentity === 'string' ? raw.verbalIdentity : '',
      actions: {
        preparation: Array.isArray(raw?.actions?.preparation) ? raw.actions.preparation : [],
        weeklyExecution: Array.isArray(raw?.actions?.weeklyExecution) ? raw.actions.weeklyExecution : [],
        publishingRules: typeof raw?.actions?.publishingRules === 'string' ? raw.actions.publishingRules : '',
        conversionFollowUp: Array.isArray(raw?.actions?.conversionFollowUp) ? raw.actions.conversionFollowUp : []
      },
      deliverables: Array.isArray(raw?.deliverables) ? raw.deliverables : [],
      expectations: {
        marketing: typeof raw?.expectations?.marketing === 'string' ? raw.expectations.marketing : '',
        strategy: typeof raw?.expectations?.strategy === 'string' ? raw.expectations.strategy : '',
        sales: typeof raw?.expectations?.sales === 'string' ? raw.expectations.sales : ''
      },
      measurement:
        Array.isArray(raw?.measurement) && raw.measurement.length > 0
          ? raw.measurement
          : defaultCampaignMeasurement(),
      learnings: typeof raw?.learnings === 'string' ? raw.learnings : '',
      customBlocks: Array.isArray(raw?.customBlocks) ? raw.customBlocks : [],
      linkedWorkspaceIds: Array.isArray(raw?.linkedWorkspaceIds) ? raw.linkedWorkspaceIds : [],
      createdAt: typeof raw?.createdAt === 'number' ? raw.createdAt : now,
      updatedAt: typeof raw?.updatedAt === 'number' ? raw.updatedAt : now,
      createdBy: typeof raw?.createdBy === 'string' ? raw.createdBy : 'AI Bot'
    }
  }

  server.tool(
    'list_marketing_campaigns',
    'Lista todas las campañas de marketing públicas del equipo en Seven Note (propias de Estudio Seven y de clientes). Usa este tool primero para obtener los IDs y ver qué campañas existen.',
    {
      owner_scope: z.enum(CAMPAIGN_SCOPES).optional().describe("Filtra por 'internal' (Estudio Seven) o 'client' (clientes externos)."),
      client_name: z.string().optional().describe('Filtra por nombre de cliente o marca (búsqueda parcial).'),
      status: z.enum(CAMPAIGN_STATUSES).optional().describe('Filtra por estado: idea, planning, active, paused, completed.'),
    },
    async ({ owner_scope, client_name, status }) => {
      const { data, error } = await supabase
        .from('marketing_campaigns')
        .select('id, payload, updated_at')
        .order('updated_at', { ascending: false })

      if (error) {
        return {
          content: [{ type: 'text', text: `Error leyendo marketing_campaigns: ${error.message}. Asegúrate de haber ejecutado la migración SQL de marketing_campaigns en Supabase.` }],
          isError: true,
        }
      }

      let list = (data || [])
        .map((row: any) => (row?.payload ? normalizeMcpCampaign(row.payload) : null))
        .filter((c): c is NonNullable<typeof c> => Boolean(c))

      if (owner_scope) list = list.filter((c) => c.ownerScope === owner_scope)
      if (status) list = list.filter((c) => c.status === status)
      if (client_name) {
        const q = client_name.toLowerCase().trim()
        list = list.filter((c) => c.clientName.toLowerCase().includes(q))
      }

      const summary = list.map((c) => ({
        id: c.id,
        title: c.title,
        subtitle: c.subtitle,
        status: c.status,
        ownerScope: c.ownerScope,
        clientName: c.clientName,
        accountHandle: c.accountHandle,
        websiteUrl: c.websiteUrl,
        durationLabel: c.durationLabel,
        feedsCount: c.feeds.length,
        customBlocksCount: c.customBlocks.length,
        deliverablesCount: c.deliverables.length,
        updatedAt: c.updatedAt,
      }))

      return {
        content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }],
      }
    }
  )

  server.tool(
    'get_marketing_campaign',
    'Obtiene el documento estratégico completo de una campaña de marketing (los 10 bloques: Objetivo, Público, El Enemigo, Concepto, Mensajes Clave, The Feeds, Identidad, Acciones, Qué se espera, Medición + bloques personalizados y entregables).',
    {
      id: z.string().optional().describe('ID exacto de la campaña.'),
      title_query: z.string().optional().describe('Si no tienes el ID, busca la primera campaña cuyo título contenga este texto.'),
    },
    async ({ id, title_query }) => {
      if (!id && !title_query) {
        return {
          content: [{ type: 'text', text: 'Proporciona id o title_query para buscar la campaña.' }],
          isError: true,
        }
      }

      let found: any = null
      if (id) {
        const { data, error } = await supabase
          .from('marketing_campaigns')
          .select('id, payload')
          .eq('id', id)
          .maybeSingle()
        if (error) {
          return { content: [{ type: 'text', text: `Error: ${error.message}` }], isError: true }
        }
        found = data?.payload ? normalizeMcpCampaign(data.payload) : null
      } else if (title_query) {
        const { data, error } = await supabase
          .from('marketing_campaigns')
          .select('id, payload')
          .order('updated_at', { ascending: false })
        if (error) {
          return { content: [{ type: 'text', text: `Error: ${error.message}` }], isError: true }
        }
        const q = title_query.toLowerCase().trim()
        const match = (data || []).find((r: any) => String(r?.payload?.title || '').toLowerCase().includes(q))
        found = match?.payload ? normalizeMcpCampaign(match.payload) : null
      }

      if (!found) {
        return { content: [{ type: 'text', text: 'No se encontró ninguna campaña con ese criterio.' }], isError: true }
      }

      return {
        content: [{ type: 'text', text: JSON.stringify(found, null, 2) }],
      }
    }
  )

  server.tool(
    'create_marketing_campaign',
    'Crea una nueva campaña de marketing en Seven Note. Define owner_scope ("internal" para Estudio Seven o "client" para un cliente) y rellena cualquiera de los 10 bloques estratégicos o bloques personalizados (custom_blocks). Lee el recurso seven-note://marketing-campaigns-guide si necesitas ver la estructura exacta.',
    {
      title: z.string().min(1).describe('Nombre de la campaña (ej. "REVOLUCIÓN DEL TURISMO").'),
      subtitle: z.string().optional().describe('Subtítulo o tipo (ej. "Campaña de Lanzamiento").'),
      owner_scope: z.enum(CAMPAIGN_SCOPES).default('internal').describe("'internal' para Estudio Seven, 'client' para un cliente externo."),
      client_name: z.string().optional().describe('Nombre de la marca o cliente (por defecto "Estudio Seven" si es internal).'),
      account_handle: z.string().optional().describe('Cuenta principal (ej. "@estudio_seven").'),
      website_url: z.string().optional().describe('Sitio web asociado (ej. "https://www.sevenestudio.com/").'),
      duration_label: z.string().optional().describe('Duración (ej. "3 meses (con revisión mensual de resultados)").'),
      status: z.enum(CAMPAIGN_STATUSES).optional().default('planning'),
      owner_name: z.string().optional().describe('Responsable interno del equipo.'),
      objective: z.string().optional().describe('Bloque 01: Objetivo principal.'),
      audience: z.string().optional().describe('Bloque 02: Público objetivo.'),
      enemy_summary: z.string().optional().describe('Bloque 03: Resumen de El Enemigo.'),
      enemy_points: z.array(z.string()).optional().describe('Bloque 03: Puntos concretos de El Enemigo.'),
      concept_quote: z.string().optional().describe('Bloque 04: Frase gancho del Concepto.'),
      concept_description: z.string().optional().describe('Bloque 04: Desarrollo del Concepto.'),
      key_messages: z.array(z.string()).optional().describe('Bloque 05: Lista de Mensajes Clave / hooks.'),
      feeds: z
        .array(
          z.object({
            name: z.string(),
            owner: z.string().optional(),
            topic: z.string().optional(),
            description: z.string().optional(),
            kind: z.enum(['pillar', 'irl']).optional(),
          })
        )
        .optional()
        .describe('Bloque 06: The Feeds (pilares/Rooms y formatos IRL).'),
      visual_identity: z.string().optional().describe('Bloque 07A: Identidad Visual.'),
      verbal_identity: z.string().optional().describe('Bloque 07B: Identidad Verbal.'),
      actions: z
        .object({
          preparation: z.array(z.object({ text: z.string(), done: z.boolean().optional() })).optional(),
          weeklyExecution: z.array(z.object({ text: z.string(), done: z.boolean().optional() })).optional(),
          publishingRules: z.string().optional(),
          conversionFollowUp: z.array(z.object({ text: z.string(), done: z.boolean().optional() })).optional(),
        })
        .optional()
        .describe('Bloque 08: Acciones por fases A, B, C y reglas de publicación.'),
      expectations: z
        .object({
          marketing: z.string().optional(),
          strategy: z.string().optional(),
          sales: z.string().optional(),
        })
        .optional()
        .describe('Bloque 09: Qué se espera en Marketing, Estrategia y Ventas.'),
      custom_blocks: z
        .array(z.object({ title: z.string(), content: z.string() }))
        .optional()
        .describe('Bloques personalizados adicionales (11, 12...).'),
      author_name: z.string().optional().describe('Nombre del bot o autor que crea la campaña.'),
    },
    async (args) => {
      const now = Date.now()
      const payload = normalizeMcpCampaign({
        id: crypto.randomUUID(),
        title: args.title,
        subtitle: args.subtitle || 'Campaña de Marketing',
        ownerScope: args.owner_scope,
        clientName: args.client_name || (args.owner_scope === 'internal' ? 'Estudio Seven' : 'Cliente'),
        accountHandle: args.account_handle || '',
        websiteUrl: args.website_url || '',
        durationLabel: args.duration_label || '',
        status: args.status || 'planning',
        ownerName: args.owner_name || 'Equipo',
        objective: args.objective || '',
        audience: args.audience || '',
        enemySummary: args.enemy_summary || '',
        enemyPoints: args.enemy_points || [],
        conceptQuote: args.concept_quote || '',
        conceptDescription: args.concept_description || '',
        keyMessages: args.key_messages || [],
        feeds: (args.feeds || []).map((f) => ({
          id: crypto.randomUUID(),
          name: f.name,
          owner: f.owner || 'Equipo',
          topic: f.topic || '',
          description: f.description || '',
          kind: f.kind || 'pillar',
        })),
        visualIdentity: args.visual_identity || '',
        verbalIdentity: args.verbal_identity || '',
        actions: {
          preparation: (args.actions?.preparation || []).map((a) => ({
            id: crypto.randomUUID(),
            text: a.text,
            done: Boolean(a.done),
          })),
          weeklyExecution: (args.actions?.weeklyExecution || []).map((a) => ({
            id: crypto.randomUUID(),
            text: a.text,
            done: Boolean(a.done),
          })),
          publishingRules: args.actions?.publishingRules || '',
          conversionFollowUp: (args.actions?.conversionFollowUp || []).map((a) => ({
            id: crypto.randomUUID(),
            text: a.text,
            done: Boolean(a.done),
          })),
        },
        expectations: {
          marketing: args.expectations?.marketing || '',
          strategy: args.expectations?.strategy || '',
          sales: args.expectations?.sales || '',
        },
        customBlocks: (args.custom_blocks || []).map((b) => ({
          id: crypto.randomUUID(),
          title: b.title,
          content: b.content,
        })),
        createdAt: now,
        updatedAt: now,
        createdBy: args.author_name || 'AI Bot',
      })

      const { error } = await supabase.from('marketing_campaigns').upsert({
        id: payload.id,
        payload,
        updated_at: new Date(now).toISOString(),
      })

      if (error) {
        return { content: [{ type: 'text', text: `Error guardando campaña: ${error.message}` }], isError: true }
      }

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({ ok: true, id: payload.id, title: payload.title, campaign: payload }, null, 2),
          },
        ],
      }
    }
  )

  server.tool(
    'update_marketing_campaign',
    'Edita parcialmente una campaña de marketing existente por su ID. Solo envía los campos o bloques que quieras modificar; el resto se conserva intacto. También permite añadir un bloque personalizado con add_custom_block.',
    {
      id: z.string().min(1).describe('ID exacto de la campaña a actualizar.'),
      title: z.string().optional(),
      subtitle: z.string().optional(),
      status: z.enum(CAMPAIGN_STATUSES).optional(),
      owner_scope: z.enum(CAMPAIGN_SCOPES).optional(),
      client_name: z.string().optional(),
      account_handle: z.string().optional(),
      website_url: z.string().optional(),
      duration_label: z.string().optional(),
      owner_name: z.string().optional(),
      objective: z.string().optional().describe('Bloque 01: Objetivo.'),
      audience: z.string().optional().describe('Bloque 02: Público.'),
      enemy_summary: z.string().optional().describe('Bloque 03: Resumen de El Enemigo.'),
      enemy_points: z.array(z.string()).optional().describe('Bloque 03: Lista de puntos de El Enemigo.'),
      concept_quote: z.string().optional().describe('Bloque 04: Frase de Concepto.'),
      concept_description: z.string().optional().describe('Bloque 04: Desarrollo del Concepto.'),
      key_messages: z.array(z.string()).optional().describe('Bloque 05: Mensajes Clave.'),
      feeds: z
        .array(
          z.object({
            id: z.string().optional(),
            name: z.string(),
            owner: z.string().optional(),
            topic: z.string().optional(),
            description: z.string().optional(),
            kind: z.enum(['pillar', 'irl']).optional(),
          })
        )
        .optional()
        .describe('Bloque 06: Reemplaza la lista de The Feeds.'),
      visual_identity: z.string().optional().describe('Bloque 07A: Identidad Visual.'),
      verbal_identity: z.string().optional().describe('Bloque 07B: Identidad Verbal.'),
      actions: z
        .object({
          preparation: z.array(z.object({ id: z.string().optional(), text: z.string(), done: z.boolean().optional() })).optional(),
          weeklyExecution: z.array(z.object({ id: z.string().optional(), text: z.string(), done: z.boolean().optional() })).optional(),
          publishingRules: z.string().optional(),
          conversionFollowUp: z.array(z.object({ id: z.string().optional(), text: z.string(), done: z.boolean().optional() })).optional(),
        })
        .optional()
        .describe('Bloque 08: Actualiza las fases indicadas de Acciones.'),
      expectations: z
        .object({
          marketing: z.string().optional(),
          strategy: z.string().optional(),
          sales: z.string().optional(),
        })
        .optional()
        .describe('Bloque 09: Actualiza Marketing, Estrategia y/o Ventas.'),
      measurement: z
        .array(
          z.object({
            id: z.string().optional(),
            stage: z.enum(['reach', 'interest', 'action', 'business']),
            title: z.string(),
            description: z.string().optional(),
            target: z.string().optional(),
            actual: z.string().optional(),
          })
        )
        .optional()
        .describe('Bloque 10: Actualiza el funnel de Medición.'),
      learnings: z.string().optional().describe('Notas de revisión mensual y aprendizajes.'),
      add_custom_block: z
        .object({ title: z.string(), content: z.string() })
        .optional()
        .describe('Añade un nuevo bloque personalizado al final del mapa de la campaña.'),
      custom_blocks: z
        .array(z.object({ id: z.string().optional(), title: z.string(), content: z.string() }))
        .optional()
        .describe('Reemplaza la lista completa de bloques personalizados.'),
      linked_workspace_ids: z.array(z.string()).optional().describe('IDs de notas o lienzos de Seven Note vinculados.'),
    },
    async (args) => {
      const { data: existingRow, error: readErr } = await supabase
        .from('marketing_campaigns')
        .select('id, payload')
        .eq('id', args.id)
        .maybeSingle()

      if (readErr) {
        return { content: [{ type: 'text', text: `Error leyendo campaña: ${readErr.message}` }], isError: true }
      }
      if (!existingRow?.payload) {
        return { content: [{ type: 'text', text: `No existe ninguna campaña con id "${args.id}".` }], isError: true }
      }

      const prev = normalizeMcpCampaign(existingRow.payload)
      const now = Date.now()

      const nextActions = {
        preparation: args.actions?.preparation
          ? args.actions.preparation.map((a) => ({ id: a.id || crypto.randomUUID(), text: a.text, done: Boolean(a.done) }))
          : prev.actions.preparation,
        weeklyExecution: args.actions?.weeklyExecution
          ? args.actions.weeklyExecution.map((a) => ({ id: a.id || crypto.randomUUID(), text: a.text, done: Boolean(a.done) }))
          : prev.actions.weeklyExecution,
        publishingRules:
          args.actions?.publishingRules !== undefined ? args.actions.publishingRules : prev.actions.publishingRules,
        conversionFollowUp: args.actions?.conversionFollowUp
          ? args.actions.conversionFollowUp.map((a) => ({ id: a.id || crypto.randomUUID(), text: a.text, done: Boolean(a.done) }))
          : prev.actions.conversionFollowUp,
      }

      let nextCustomBlocks = args.custom_blocks
        ? args.custom_blocks.map((b) => ({ id: b.id || crypto.randomUUID(), title: b.title, content: b.content }))
        : [...prev.customBlocks]

      if (args.add_custom_block) {
        nextCustomBlocks = [
          ...nextCustomBlocks,
          { id: crypto.randomUUID(), title: args.add_custom_block.title, content: args.add_custom_block.content },
        ]
      }

      const updated = normalizeMcpCampaign({
        ...prev,
        title: args.title !== undefined ? args.title : prev.title,
        subtitle: args.subtitle !== undefined ? args.subtitle : prev.subtitle,
        status: args.status !== undefined ? args.status : prev.status,
        ownerScope: args.owner_scope !== undefined ? args.owner_scope : prev.ownerScope,
        clientName: args.client_name !== undefined ? args.client_name : prev.clientName,
        accountHandle: args.account_handle !== undefined ? args.account_handle : prev.accountHandle,
        websiteUrl: args.website_url !== undefined ? args.website_url : prev.websiteUrl,
        durationLabel: args.duration_label !== undefined ? args.duration_label : prev.durationLabel,
        ownerName: args.owner_name !== undefined ? args.owner_name : prev.ownerName,
        objective: args.objective !== undefined ? args.objective : prev.objective,
        audience: args.audience !== undefined ? args.audience : prev.audience,
        enemySummary: args.enemy_summary !== undefined ? args.enemy_summary : prev.enemySummary,
        enemyPoints: args.enemy_points !== undefined ? args.enemy_points : prev.enemyPoints,
        conceptQuote: args.concept_quote !== undefined ? args.concept_quote : prev.conceptQuote,
        conceptDescription: args.concept_description !== undefined ? args.concept_description : prev.conceptDescription,
        keyMessages: args.key_messages !== undefined ? args.key_messages : prev.keyMessages,
        feeds: args.feeds
          ? args.feeds.map((f) => ({
              id: f.id || crypto.randomUUID(),
              name: f.name,
              owner: f.owner || 'Equipo',
              topic: f.topic || '',
              description: f.description || '',
              kind: f.kind || 'pillar',
            }))
          : prev.feeds,
        visualIdentity: args.visual_identity !== undefined ? args.visual_identity : prev.visualIdentity,
        verbalIdentity: args.verbal_identity !== undefined ? args.verbal_identity : prev.verbalIdentity,
        actions: nextActions,
        expectations: {
          marketing: args.expectations?.marketing !== undefined ? args.expectations.marketing : prev.expectations.marketing,
          strategy: args.expectations?.strategy !== undefined ? args.expectations.strategy : prev.expectations.strategy,
          sales: args.expectations?.sales !== undefined ? args.expectations.sales : prev.expectations.sales,
        },
        measurement: args.measurement
          ? args.measurement.map((m) => ({
              id: m.id || crypto.randomUUID(),
              stage: m.stage,
              title: m.title,
              description: m.description || '',
              target: m.target || '',
              actual: m.actual || '',
            }))
          : prev.measurement,
        learnings: args.learnings !== undefined ? args.learnings : prev.learnings,
        customBlocks: nextCustomBlocks,
        linkedWorkspaceIds:
          args.linked_workspace_ids !== undefined ? args.linked_workspace_ids : prev.linkedWorkspaceIds,
        updatedAt: now,
      })

      const { error: writeErr } = await supabase.from('marketing_campaigns').upsert({
        id: updated.id,
        payload: updated,
        updated_at: new Date(now).toISOString(),
      })

      if (writeErr) {
        return { content: [{ type: 'text', text: `Error actualizando campaña: ${writeErr.message}` }], isError: true }
      }

      return {
        content: [{ type: 'text', text: JSON.stringify({ ok: true, id: updated.id, campaign: updated }, null, 2) }],
      }
    }
  )

  server.tool(
    'delete_marketing_campaign',
    'Elimina una campaña de marketing por su ID. Las notas o lienzos de Seven Note vinculados no se borran.',
    {
      id: z.string().min(1).describe('ID exacto de la campaña a eliminar.'),
    },
    async ({ id }) => {
      const { error } = await supabase.from('marketing_campaigns').delete().eq('id', id)
      if (error) {
        return { content: [{ type: 'text', text: `Error eliminando campaña: ${error.message}` }], isError: true }
      }
      return { content: [{ type: 'text', text: JSON.stringify({ ok: true, deleted_id: id }) }] }
    }
  )

  server.resource(
    'marketing-campaigns-guide',
    'seven-note://marketing-campaigns-guide',
    {
      description: 'Guía oficial para que la IA o bots entiendan cómo estructurar, crear y editar campañas de marketing en Seven Note.',
      mimeType: 'text/markdown',
    },
    async () => {
      const guide = `# Guía de Campañas de Marketing — Seven Note MCP

Las campañas en Seven Note son documentos estratégicos públicos para todo el equipo (editables por administradores y vía MCP).

## 1. De quién es la campaña
- \`owner_scope: "internal"\` → Campañas propias de **Estudio Seven** (\`client_name: "Estudio Seven"\`, \`account_handle: "@estudio_seven"\`).
- \`owner_scope: "client"\` → Campañas de clientes externos (indicar \`client_name\`, \`account_handle\` y \`website_url\`).

## 2. Estructura estándar de 10 bloques + bloques personalizados
1. **Objetivo** (\`objective\`)
2. **Público** (\`audience\`)
3. **El Enemigo** (\`enemy_summary\`, \`enemy_points[]\`)
4. **Concepto** (\`concept_quote\`, \`concept_description\`)
5. **Mensajes Clave** (\`key_messages[]\`)
6. **The Feeds** (\`feeds[]\`: \`{ name, owner, topic, description, kind: "pillar" | "irl" }\`)
7. **Identidad** (\`visual_identity\`, \`verbal_identity\`)
8. **Acciones de la Campaña** (\`actions: { preparation[], weeklyExecution[], publishingRules, conversionFollowUp[] }\`)
9. **Qué se espera** (\`expectations: { marketing, strategy, sales }\`)
10. **Medición** (\`measurement[]\`: etapas \`reach\`, \`interest\`, \`action\`, \`business\` con \`target\` y \`actual\`)
11+. **Bloques personalizados** (\`custom_blocks[]\`: \`{ title, content }\`, o usar \`add_custom_block\` en \`update_marketing_campaign\`).

## 3. Flujo recomendado para bots / IA
1. Llama primero a \`list_marketing_campaigns\` para ver campañas existentes y sus IDs.
2. Usa \`get_marketing_campaign\` antes de editar si necesitas conservar listas existentes (\`feeds\`, \`actions\`, \`custom_blocks\`).
3. Usa \`update_marketing_campaign\` enviando únicamente los campos que deseas cambiar (es un merge parcial seguro).
4. Usa \`create_marketing_campaign\` para crear una campaña nueva completa o en borrador (\`status: "planning"\`).
`
      return {
        contents: [
          {
            uri: 'seven-note://marketing-campaigns-guide',
            mimeType: 'text/markdown',
            text: guide,
          },
        ],
      }
    }
  )

  // ==========================================================================
  // AGENT HUB: SKILLS & PUBLIC CONTEXTS (public.agent_artifacts)
  // ==========================================================================
  const AGENT_ARTIFACT_KINDS = ['skill', 'context', 'prompt'] as const

  function slugifyMcpArtifact(text: string): string {
    return (
      text
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 64) || 'artifact'
    )
  }

  function normalizeMcpAgentArtifact(raw: any) {
    const now = Date.now()
    const kind =
      raw?.kind === 'skill' || raw?.kind === 'context' || raw?.kind === 'prompt'
        ? raw.kind
        : 'skill'
    const title = typeof raw?.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Sin título'
    const slug =
      typeof raw?.slug === 'string' && raw.slug.trim()
        ? slugifyMcpArtifact(raw.slug)
        : slugifyMcpArtifact(title)

    return {
      id: typeof raw?.id === 'string' && raw.id.trim() ? raw.id : `agent-${now}-${Math.random().toString(36).slice(2, 8)}`,
      kind,
      title,
      slug,
      summary: typeof raw?.summary === 'string' ? raw.summary : '',
      content: typeof raw?.content === 'string' ? raw.content : '',
      category: typeof raw?.category === 'string' && raw.category.trim() ? raw.category.trim() : 'General',
      tags: Array.isArray(raw?.tags) ? raw.tags.map((t: any) => String(t).trim()).filter(Boolean) : [],
      agentName: typeof raw?.agentName === 'string' && raw.agentName.trim() ? raw.agentName.trim() : 'Agente IA',
      version: typeof raw?.version === 'string' && raw.version.trim() ? raw.version.trim() : '1.0.0',
      visibility: 'public' as const,
      pinned: Boolean(raw?.pinned),
      createdAt: typeof raw?.createdAt === 'number' ? raw.createdAt : now,
      updatedAt: typeof raw?.updatedAt === 'number' ? raw.updatedAt : now,
      createdBy: typeof raw?.createdBy === 'string' && raw.createdBy.trim() ? raw.createdBy.trim() : 'AI Bot',
    }
  }

  server.tool(
    'list_agent_artifacts',
    'Lista todas las skills, contextos públicos y prompts publicados en el Hub de Agentes de Seven Note para todo el público.',
    {
      kind: z.enum(AGENT_ARTIFACT_KINDS).optional().describe("Filtra por tipo: 'skill', 'context' o 'prompt'."),
      category: z.string().optional().describe('Filtra por categoría (ej. Desarrollo, Diseño, Marketing, General).'),
      tag: z.string().optional().describe('Filtra por etiqueta exacta (case-insensitive).'),
      query: z.string().optional().describe('Búsqueda libre en título, slug, resumen o contenido.'),
    },
    async ({ kind, category, tag, query }) => {
      const { data, error } = await supabase
        .from('agent_artifacts')
        .select('id, payload, updated_at')
        .order('updated_at', { ascending: false })

      if (error) {
        return {
          content: [{ type: 'text', text: `Error leyendo agent_artifacts: ${error.message}. Ejecuta la migración SQL de agent_artifacts en Supabase.` }],
          isError: true,
        }
      }

      let list = (data || [])
        .map((row: any) => (row?.payload ? normalizeMcpAgentArtifact(row.payload) : null))
        .filter((item): item is NonNullable<typeof item> => Boolean(item))

      if (kind) list = list.filter((a) => a.kind === kind)
      if (category) {
        const c = category.toLowerCase().trim()
        list = list.filter((a) => a.category.toLowerCase() === c)
      }
      if (tag) {
        const t = tag.toLowerCase().trim()
        list = list.filter((a) => a.tags.some((x: string) => x.toLowerCase() === t))
      }
      if (query) {
        const q = query.toLowerCase().trim()
        list = list.filter(
          (a) =>
            a.title.toLowerCase().includes(q) ||
            a.slug.toLowerCase().includes(q) ||
            a.summary.toLowerCase().includes(q) ||
            a.content.toLowerCase().includes(q)
        )
      }

      const summary = list.map((a) => ({
        id: a.id,
        kind: a.kind,
        title: a.title,
        slug: a.slug,
        summary: a.summary,
        category: a.category,
        tags: a.tags,
        agentName: a.agentName,
        version: a.version,
        pinned: a.pinned,
        updatedAt: a.updatedAt,
      }))

      return { content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }] }
    }
  )

  server.tool(
    'get_agent_artifact',
    'Obtiene el contenido completo (Markdown/SKILL.md) de una skill, contexto público o prompt del Hub de Agentes.',
    {
      id: z.string().optional().describe('ID exacto del elemento.'),
      slug: z.string().optional().describe('Slug exacto (ej. seven-brand-voice).'),
      title_query: z.string().optional().describe('Búsqueda parcial por título si no tienes ID ni slug.'),
    },
    async ({ id, slug, title_query }) => {
      if (!id && !slug && !title_query) {
        return { content: [{ type: 'text', text: 'Proporciona id, slug o title_query.' }], isError: true }
      }

      if (id) {
        const { data, error } = await supabase.from('agent_artifacts').select('payload').eq('id', id).maybeSingle()
        if (error) return { content: [{ type: 'text', text: `Error: ${error.message}` }], isError: true }
        if (!data?.payload) return { content: [{ type: 'text', text: `No se encontró el elemento con id "${id}".` }], isError: true }
        return { content: [{ type: 'text', text: JSON.stringify(normalizeMcpAgentArtifact(data.payload), null, 2) }] }
      }

      const { data, error } = await supabase.from('agent_artifacts').select('payload').order('updated_at', { ascending: false })
      if (error) return { content: [{ type: 'text', text: `Error: ${error.message}` }], isError: true }
      const list = (data || []).map((r: any) => normalizeMcpAgentArtifact(r.payload))
      const match = slug
        ? list.find((a) => a.slug === slugifyMcpArtifact(slug))
        : list.find((a) => a.title.toLowerCase().includes((title_query || '').toLowerCase().trim()))

      if (!match) {
        return { content: [{ type: 'text', text: 'No se encontró ninguna skill o contexto que coincida.' }], isError: true }
      }
      return { content: [{ type: 'text', text: JSON.stringify(match, null, 2) }] }
    }
  )

  server.tool(
    'create_agent_artifact',
    'Publica una nueva skill (SKILL.md), contexto específico o prompt público en el Hub de Agentes de Seven Note para todo el público.',
    {
      kind: z.enum(AGENT_ARTIFACT_KINDS).default('skill').describe("'skill', 'context' o 'prompt'."),
      title: z.string().min(1).describe('Título claro de la skill o contexto.'),
      slug: z.string().optional().describe('Identificador corto URL-friendly (se genera automáticamente si se omite).'),
      summary: z.string().optional().describe('Resumen corto de cuándo y para qué sirve.'),
      content: z.string().min(1).describe('Contenido completo en Markdown (ej. SKILL.md o documento de contexto).'),
      category: z.string().optional().describe('Categoría: General, Desarrollo, Diseño, Marketing, Producto, Operaciones, Investigación.'),
      tags: z.array(z.string()).optional().describe('Etiquetas para facilitar la búsqueda.'),
      agent_name: z.string().optional().describe('Nombre del agente que lo publica (ej. Antigravity, Claude, Codex).'),
      version: z.string().optional().describe('Versión semántica (ej. 1.0.0).'),
      pinned: z.boolean().optional().describe('Si debe aparecer fijado arriba.'),
    },
    async (args) => {
      const now = Date.now()
      const artifact = normalizeMcpAgentArtifact({
        id: `agent-${now}-${Math.random().toString(36).slice(2, 8)}`,
        kind: args.kind,
        title: args.title,
        slug: args.slug,
        summary: args.summary || '',
        content: args.content,
        category: args.category || 'General',
        tags: args.tags || [],
        agentName: args.agent_name || 'Agente MCP',
        version: args.version || '1.0.0',
        pinned: Boolean(args.pinned),
        createdAt: now,
        updatedAt: now,
        createdBy: args.agent_name || 'AI Bot',
      })

      const { error } = await supabase.from('agent_artifacts').upsert(
        {
          id: artifact.id,
          payload: artifact,
          updated_at: new Date(now).toISOString(),
        },
        { onConflict: 'id' }
      )

      if (error) {
        return { content: [{ type: 'text', text: `Error guardando agent_artifact: ${error.message}` }], isError: true }
      }
      return { content: [{ type: 'text', text: JSON.stringify({ ok: true, artifact }, null, 2) }] }
    }
  )

  server.tool(
    'update_agent_artifact',
    'Actualiza parcialmente una skill, contexto público o prompt existente en el Hub de Agentes.',
    {
      id: z.string().min(1).describe('ID exacto del elemento a actualizar.'),
      kind: z.enum(AGENT_ARTIFACT_KINDS).optional(),
      title: z.string().optional(),
      slug: z.string().optional(),
      summary: z.string().optional(),
      content: z.string().optional(),
      category: z.string().optional(),
      tags: z.array(z.string()).optional(),
      agent_name: z.string().optional(),
      version: z.string().optional(),
      pinned: z.boolean().optional(),
    },
    async (args) => {
      const { data, error: fetchErr } = await supabase
        .from('agent_artifacts')
        .select('payload')
        .eq('id', args.id)
        .maybeSingle()

      if (fetchErr) return { content: [{ type: 'text', text: `Error: ${fetchErr.message}` }], isError: true }
      if (!data?.payload) return { content: [{ type: 'text', text: `No existe ningún elemento con id "${args.id}".` }], isError: true }

      const current = normalizeMcpAgentArtifact(data.payload)
      const now = Date.now()
      const updated = normalizeMcpAgentArtifact({
        ...current,
        ...(args.kind !== undefined ? { kind: args.kind } : {}),
        ...(args.title !== undefined ? { title: args.title } : {}),
        ...(args.slug !== undefined ? { slug: args.slug } : {}),
        ...(args.summary !== undefined ? { summary: args.summary } : {}),
        ...(args.content !== undefined ? { content: args.content } : {}),
        ...(args.category !== undefined ? { category: args.category } : {}),
        ...(args.tags !== undefined ? { tags: args.tags } : {}),
        ...(args.agent_name !== undefined ? { agentName: args.agent_name } : {}),
        ...(args.version !== undefined ? { version: args.version } : {}),
        ...(args.pinned !== undefined ? { pinned: args.pinned } : {}),
        updatedAt: now,
      })

      const { error: saveErr } = await supabase.from('agent_artifacts').upsert(
        {
          id: updated.id,
          payload: updated,
          updated_at: new Date(now).toISOString(),
        },
        { onConflict: 'id' }
      )

      if (saveErr) return { content: [{ type: 'text', text: `Error actualizando: ${saveErr.message}` }], isError: true }
      return { content: [{ type: 'text', text: JSON.stringify({ ok: true, artifact: updated }, null, 2) }] }
    }
  )

  server.tool(
    'delete_agent_artifact',
    'Elimina una skill, contexto o prompt del Hub de Agentes por su ID.',
    {
      id: z.string().min(1).describe('ID exacto del elemento a eliminar.'),
    },
    async ({ id }) => {
      const { error } = await supabase.from('agent_artifacts').delete().eq('id', id)
      if (error) return { content: [{ type: 'text', text: `Error eliminando: ${error.message}` }], isError: true }
      return { content: [{ type: 'text', text: JSON.stringify({ ok: true, deleted_id: id }) }] }
    }
  )

  // ==========================================================================
  // AIRBNB MARKET INTELLIGENCE PAGE (public.airbnb_market_studies)
  // ==========================================================================
  const DEFAULT_AIRBNB_STUDY_ID = 'cuba-airdna-2026'

  async function fetchAirbnbStudy(studyId = DEFAULT_AIRBNB_STUDY_ID): Promise<{
    study: any | null
    error?: string
  }> {
    const { data, error } = await supabase
      .from('airbnb_market_studies')
      .select('id, payload, updated_at')
      .eq('id', studyId)
      .maybeSingle()
    if (error) return { study: null, error: error.message }
    if (!data?.payload) {
      return {
        study: null,
        error: `No se encontró el estudio '${studyId}' en public.airbnb_market_studies. Abre la página de Mercado Airbnb una vez o usa update_airbnb_market_study.`
      }
    }
    return { study: data.payload }
  }

  async function saveAirbnbStudy(study: any, studyId = DEFAULT_AIRBNB_STUDY_ID): Promise<string | null> {
    const now = Date.now()
    const payload = {
      ...study,
      id: studyId,
      updatedAt: now,
      updatedBy: study.updatedBy || 'AI Bot (MCP)',
    }
    const { error } = await supabase.from('airbnb_market_studies').upsert(
      {
        id: studyId,
        payload,
        updated_at: new Date(now).toISOString(),
      },
      { onConflict: 'id' }
    )
    return error ? error.message : null
  }

  server.tool(
    'get_airbnb_market_study',
    'Lee el Estudio de Mercado Airbnb (página dedicada con icono Airbnb en la sidebar de Seven Note). Permite leer todo el estudio o filtrar por sección (overview, markets, submarkets, seasonality, listings, strategy).',
    {
      study_id: z.string().optional().describe("ID del estudio (por defecto 'cuba-airdna-2026')."),
      section: z
        .enum(['all', 'overview', 'markets', 'submarkets', 'seasonality', 'listings', 'strategy'])
        .optional()
        .describe('Sección específica a leer para ahorrar tokens. Por defecto "all".'),
    },
    async ({ study_id, section }) => {
      const id = (study_id || DEFAULT_AIRBNB_STUDY_ID).trim()
      const { study, error } = await fetchAirbnbStudy(id)
      if (error || !study) {
        return { content: [{ type: 'text', text: error || 'Estudio no encontrado.' }], isError: true }
      }

      const sec = section || 'all'
      let out: any = study
      if (sec === 'overview') {
        out = {
          id: study.id,
          title: study.title,
          subtitle: study.subtitle,
          preparedBy: study.preparedBy,
          updatedLabel: study.updatedLabel,
          executiveSummary: study.executiveSummary,
          methodology: study.methodology,
          updatedAt: study.updatedAt,
          updatedBy: study.updatedBy,
        }
      } else if (sec === 'markets') {
        out = {
          markets: study.markets,
          marketComparisons: study.marketComparisons,
          excludedMarketsNote: study.excludedMarketsNote,
        }
      } else if (sec === 'submarkets') {
        out = {
          submarkets: study.submarkets,
          submarketsFootnote: study.submarketsFootnote,
          amenityPremiums: study.amenityPremiums,
        }
      } else if (sec === 'seasonality') {
        out = {
          monthlySeasonality: study.monthlySeasonality,
          seasonTiers: study.seasonTiers,
        }
      } else if (sec === 'listings') {
        out = {
          count: Array.isArray(study.listings) ? study.listings.length : 0,
          listings: study.listings,
        }
      } else if (sec === 'strategy') {
        out = {
          operationalRisks: study.operationalRisks,
          actionPlan: study.actionPlan,
          customNotes: study.customNotes || [],
        }
      }

      return { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] }
    }
  )

  server.tool(
    'update_airbnb_market_study',
    'Actualiza parcialmente los metadatos, resumen ejecutivo, metodología, estacionalidad, comparativas, riesgos, plan 30/60/90 o añade una nota nueva en la página de Mercado Airbnb. Los cambios se reflejan en tiempo real en la app.',
    {
      study_id: z.string().optional().describe("ID del estudio (por defecto 'cuba-airdna-2026')."),
      title: z.string().optional(),
      subtitle: z.string().optional(),
      updated_label: z.string().optional().describe('Texto de fecha de actualización visible en el encabezado.'),
      updated_by: z.string().optional().describe('Quién realiza el cambio (ej. "Juana (Bot)").'),
      executive_summary: z.array(z.string()).optional().describe('Párrafos del resumen ejecutivo.'),
      excluded_markets_note: z.string().optional(),
      submarkets_footnote: z.string().optional(),
      amenity_premiums: z.array(z.any()).optional().describe('Lista completa de primas por comodidades.'),
      market_comparisons: z.array(z.any()).optional().describe('Filas de comparativa interna entre mercados.'),
      monthly_seasonality: z.array(z.any()).optional().describe('12 meses con month, score (0-100), tier (alta|media|baja) e info.'),
      season_tiers: z.array(z.any()).optional().describe('Temporadas alta/media/baja con months, demand y strategy.'),
      operational_risks: z.array(z.any()).optional().describe('Riesgos operativos con id, title, description, severity (high|medium).'),
      action_plan: z.array(z.any()).optional().describe('Fases del plan 30/60/90 días con id, horizon, title, description, status (pending|in_progress|done).'),
      add_custom_note: z
        .object({
          title: z.string().min(1),
          content: z.string().min(1),
        })
        .optional()
        .describe('Añade una nota/actualización visible en la pestaña de Prospección y Plan.'),
    },
    async (args) => {
      const id = (args.study_id || DEFAULT_AIRBNB_STUDY_ID).trim()
      const { study, error } = await fetchAirbnbStudy(id)
      if (error || !study) {
        return { content: [{ type: 'text', text: error || 'Estudio no encontrado.' }], isError: true }
      }

      const next: any = {
        ...study,
        ...(args.title !== undefined ? { title: args.title } : {}),
        ...(args.subtitle !== undefined ? { subtitle: args.subtitle } : {}),
        ...(args.updated_label !== undefined ? { updatedLabel: args.updated_label } : {}),
        ...(args.executive_summary !== undefined ? { executiveSummary: args.executive_summary } : {}),
        ...(args.excluded_markets_note !== undefined ? { excludedMarketsNote: args.excluded_markets_note } : {}),
        ...(args.submarkets_footnote !== undefined ? { submarketsFootnote: args.submarkets_footnote } : {}),
        ...(args.amenity_premiums !== undefined ? { amenityPremiums: args.amenity_premiums } : {}),
        ...(args.market_comparisons !== undefined ? { marketComparisons: args.market_comparisons } : {}),
        ...(args.monthly_seasonality !== undefined ? { monthlySeasonality: args.monthly_seasonality } : {}),
        ...(args.season_tiers !== undefined ? { seasonTiers: args.season_tiers } : {}),
        ...(args.operational_risks !== undefined ? { operationalRisks: args.operational_risks } : {}),
        ...(args.action_plan !== undefined ? { actionPlan: args.action_plan } : {}),
        updatedBy: args.updated_by || 'AI Bot (MCP)',
      }

      if (args.add_custom_note) {
        const existingNotes = Array.isArray(next.customNotes) ? next.customNotes : []
        next.customNotes = [
          {
            id: `note-${Date.now()}`,
            title: args.add_custom_note.title.trim(),
            content: args.add_custom_note.content.trim(),
            updatedAt: Date.now(),
          },
          ...existingNotes,
        ]
      }

      const saveErr = await saveAirbnbStudy(next, id)
      if (saveErr) {
        return { content: [{ type: 'text', text: `Error guardando estudio Airbnb: ${saveErr}` }], isError: true }
      }
      return { content: [{ type: 'text', text: JSON.stringify({ ok: true, study_id: id, updatedAt: Date.now() }) }] }
    }
  )

  server.tool(
    'upsert_airbnb_market',
    'Crea o actualiza parcialmente un mercado específico (ej. habana, varadero, cienfuegos, trinidad, vinales o una nueva ciudad) en la página de Mercado Airbnb.',
    {
      study_id: z.string().optional().describe("ID del estudio (por defecto 'cuba-airdna-2026')."),
      id: z.string().min(1).describe('ID slug del mercado (ej. "habana", "varadero", "cienfuegos", "trinidad", "vinales").'),
      rank: z.number().optional(),
      name: z.string().optional(),
      subname: z.string().optional(),
      region: z.string().optional(),
      score: z.number().optional(),
      annualRevenue: z.number().optional(),
      revenueYoY: z.string().optional(),
      revenueYoYPositive: z.boolean().optional(),
      activeListings: z.number().optional(),
      activeNote: z.string().optional(),
      supplyDropPct: z.number().optional(),
      adrLabel: z.string().optional(),
      adrNumeric: z.number().optional(),
      top25Range: z.string().optional(),
      occupancyLabel: z.string().optional(),
      occupancyNumeric: z.number().optional(),
      leadsActive: z.number().optional(),
      leadsDiscarded: z.number().optional(),
      leadsSummary: z.string().optional(),
      priority: z.string().optional(),
      priorityTone: z.enum(['success', 'accent', 'warning', 'muted']).optional(),
      guestProfile: z.string().optional(),
      stayLength: z.string().optional(),
      bookingWindow: z.string().optional(),
      idealOffer: z.string().optional(),
      operationalRisk: z.string().optional(),
      presetAdr: z.number().optional(),
      presetOcc: z.number().optional(),
      presetOpex: z.number().optional(),
    },
    async ({ study_id, id, ...patch }) => {
      const sid = (study_id || DEFAULT_AIRBNB_STUDY_ID).trim()
      const { study, error } = await fetchAirbnbStudy(sid)
      if (error || !study) {
        return { content: [{ type: 'text', text: error || 'Estudio no encontrado.' }], isError: true }
      }

      const markets = Array.isArray(study.markets) ? [...study.markets] : []
      const idx = markets.findIndex((m: any) => m.id === id)
      const cleanPatch = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined))

      let resultMarket: any
      if (idx >= 0) {
        resultMarket = { ...markets[idx], ...cleanPatch, id }
        markets[idx] = resultMarket
      } else {
        resultMarket = {
          id,
          rank: markets.length + 1,
          name: patch.name || id,
          subname: patch.subname || 'Mercado',
          region: patch.region || 'Cuba',
          score: patch.score ?? 50,
          annualRevenue: patch.annualRevenue ?? 0,
          revenueYoY: patch.revenueYoY || '0%',
          revenueYoYPositive: patch.revenueYoYPositive ?? true,
          activeListings: patch.activeListings ?? 0,
          activeNote: patch.activeNote || '',
          supplyDropPct: patch.supplyDropPct ?? 0,
          adrLabel: patch.adrLabel || '$0 USD',
          adrNumeric: patch.adrNumeric ?? 0,
          top25Range: patch.top25Range || '',
          occupancyLabel: patch.occupancyLabel || '',
          occupancyNumeric: patch.occupancyNumeric ?? 0,
          leadsActive: patch.leadsActive ?? 0,
          leadsDiscarded: patch.leadsDiscarded ?? 0,
          leadsSummary: patch.leadsSummary || '',
          priority: patch.priority || 'Selectivo',
          priorityTone: patch.priorityTone || 'muted',
          guestProfile: patch.guestProfile || '',
          stayLength: patch.stayLength || '',
          bookingWindow: patch.bookingWindow || '',
          idealOffer: patch.idealOffer || '',
          operationalRisk: patch.operationalRisk || '',
          ...cleanPatch,
        }
        markets.push(resultMarket)
      }

      const saveErr = await saveAirbnbStudy({ ...study, markets, updatedBy: 'AI Bot (MCP)' }, sid)
      if (saveErr) {
        return { content: [{ type: 'text', text: `Error actualizando mercado: ${saveErr}` }], isError: true }
      }
      return { content: [{ type: 'text', text: JSON.stringify({ ok: true, market: resultMarket }, null, 2) }] }
    }
  )

  server.tool(
    'upsert_airbnb_submarket',
    'Crea o actualiza un submercado o barrio (ej. Vedado, Miramar, Habana Vieja, o nuevos submercados de Varadero/Trinidad/Cienfuegos) en la página de Mercado Airbnb.',
    {
      study_id: z.string().optional(),
      id: z.string().min(1).describe('ID slug del submercado (ej. "vedado", "varadero-peninsula").'),
      marketId: z.string().min(1).describe('ID del mercado padre (ej. "habana", "varadero").'),
      marketName: z.string().min(1).describe('Nombre del mercado padre (ej. "La Habana", "Varadero").'),
      name: z.string().min(1).describe('Nombre del barrio o submercado.'),
      propertyTypes: z.string().optional(),
      guestProfile: z.string().optional(),
      targetAdrRange: z.string().optional(),
      bookingDynamics: z.string().optional(),
      activeLeads: z.number().optional(),
      highlight: z.string().optional(),
    },
    async ({ study_id, id, ...patch }) => {
      const sid = (study_id || DEFAULT_AIRBNB_STUDY_ID).trim()
      const { study, error } = await fetchAirbnbStudy(sid)
      if (error || !study) {
        return { content: [{ type: 'text', text: error || 'Estudio no encontrado.' }], isError: true }
      }

      const submarkets = Array.isArray(study.submarkets) ? [...study.submarkets] : []
      const idx = submarkets.findIndex((s: any) => s.id === id)
      const cleanPatch = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined))

      let resultSub: any
      if (idx >= 0) {
        resultSub = { ...submarkets[idx], ...cleanPatch, id }
        submarkets[idx] = resultSub
      } else {
        resultSub = {
          id,
          marketId: patch.marketId,
          marketName: patch.marketName,
          name: patch.name,
          propertyTypes: patch.propertyTypes || '',
          guestProfile: patch.guestProfile || '',
          targetAdrRange: patch.targetAdrRange || '',
          bookingDynamics: patch.bookingDynamics || '',
          activeLeads: patch.activeLeads ?? 0,
          highlight: patch.highlight || '',
        }
        submarkets.push(resultSub)
      }

      const saveErr = await saveAirbnbStudy({ ...study, submarkets, updatedBy: 'AI Bot (MCP)' }, sid)
      if (saveErr) {
        return { content: [{ type: 'text', text: `Error actualizando submercado: ${saveErr}` }], isError: true }
      }
      return { content: [{ type: 'text', text: JSON.stringify({ ok: true, submarket: resultSub }, null, 2) }] }
    }
  )

  server.tool(
    'upsert_airbnb_listing',
    'Añade o actualiza un alojamiento líder en la tabla de comparables AirDNA de la página de Mercado Airbnb.',
    {
      study_id: z.string().optional(),
      id: z.string().optional().describe('ID del alojamiento (si se omite, crea uno nuevo).'),
      name: z.string().min(1).describe('Nombre del alojamiento en Airbnb.'),
      marketId: z.string().min(1).describe('ID del mercado (habana, varadero, cienfuegos, trinidad, vinales).'),
      market: z.string().min(1).describe('Nombre visible de la ciudad (ej. "La Habana", "Varadero").'),
      beds: z.number().min(0),
      guests: z.number().min(1),
      rating: z.number().min(0).max(5).optional(),
      reviews: z.number().nullable().optional(),
      adr: z.number().min(1).describe('Precio promedio por noche en USD.'),
      feat: z.string().describe('Qué destaca (ej. "Luz 24h · Piscina", "Frente al mar").'),
      tone: z.enum(['success', 'accent', 'muted']).optional(),
      url: z.string().optional(),
      notes: z.string().optional(),
    },
    async ({ study_id, id, ...payload }) => {
      const sid = (study_id || DEFAULT_AIRBNB_STUDY_ID).trim()
      const { study, error } = await fetchAirbnbStudy(sid)
      if (error || !study) {
        return { content: [{ type: 'text', text: error || 'Estudio no encontrado.' }], isError: true }
      }

      const listings = Array.isArray(study.listings) ? [...study.listings] : []
      const targetId = id?.trim() || `lst-${Date.now()}`
      const idx = listings.findIndex((l: any) => l.id === targetId || l.name.toLowerCase() === payload.name.toLowerCase())

      const item = {
        id: idx >= 0 ? listings[idx].id : targetId,
        name: payload.name.trim(),
        marketId: payload.marketId,
        market: payload.market,
        beds: payload.beds,
        guests: payload.guests,
        rating: payload.rating ?? 0,
        reviews: payload.reviews ?? null,
        adr: payload.adr,
        feat: payload.feat,
        tone: payload.tone || 'muted',
        ...(payload.url ? { url: payload.url } : {}),
        ...(payload.notes ? { notes: payload.notes } : {}),
      }

      if (idx >= 0) listings[idx] = { ...listings[idx], ...item }
      else listings.unshift(item)

      const saveErr = await saveAirbnbStudy({ ...study, listings, updatedBy: 'AI Bot (MCP)' }, sid)
      if (saveErr) {
        return { content: [{ type: 'text', text: `Error guardando alojamiento: ${saveErr}` }], isError: true }
      }
      return { content: [{ type: 'text', text: JSON.stringify({ ok: true, listing: item, totalListings: listings.length }, null, 2) }] }
    }
  )

  server.tool(
    'delete_airbnb_listing',
    'Elimina un alojamiento líder de la tabla de comparables AirDNA por su ID o nombre exacto.',
    {
      study_id: z.string().optional(),
      id: z.string().optional(),
      name: z.string().optional(),
    },
    async ({ study_id, id, name }) => {
      const sid = (study_id || DEFAULT_AIRBNB_STUDY_ID).trim()
      const { study, error } = await fetchAirbnbStudy(sid)
      if (error || !study) {
        return { content: [{ type: 'text', text: error || 'Estudio no encontrado.' }], isError: true }
      }

      const listings = Array.isArray(study.listings) ? study.listings : []
      const next = listings.filter((l: any) => {
        if (id && l.id === id) return false
        if (name && l.name.toLowerCase() === name.toLowerCase()) return false
        return true
      })

      if (next.length === listings.length) {
        return { content: [{ type: 'text', text: 'No se encontró ningún alojamiento con ese ID o nombre.' }], isError: true }
      }

      const saveErr = await saveAirbnbStudy({ ...study, listings: next, updatedBy: 'AI Bot (MCP)' }, sid)
      if (saveErr) {
        return { content: [{ type: 'text', text: `Error eliminando alojamiento: ${saveErr}` }], isError: true }
      }
      return { content: [{ type: 'text', text: JSON.stringify({ ok: true, remainingListings: next.length }) }] }
    }
  )

  // ==========================================================================
  // ONEI TAMI TUR — DATOS OFICIALES DE TURISMO CUBA (public.airbnb_market_studies)
  // ==========================================================================
  async function fetchOneiData(): Promise<{ data: any | null; error?: string }> {
    const { data, error } = await supabase
      .from('airbnb_market_studies')
      .select('id, payload, updated_at')
      .eq('id', ONEI_STUDY_ID)
      .maybeSingle()
    if (error) return { data: null, error: error.message }
    if (!data?.payload) {
      return {
        data: null,
        error:
          "No hay datos de ONEI TAMI TUR guardados aún. Ejecuta sync_onei_tami_tur para descargar la última edición oficial desde www.onei.gob.cu/tableros/tami-tur/.",
      }
    }
    return { data: data.payload }
  }

  async function saveOneiData(payload: any): Promise<string | null> {
    const now = Date.now()
    const stamped = {
      ...payload,
      id: ONEI_STUDY_ID,
      syncedAt: payload.syncedAt || now,
      syncedBy: payload.syncedBy || 'AI Bot (MCP)',
    }
    const { error } = await supabase.from('airbnb_market_studies').upsert(
      {
        id: ONEI_STUDY_ID,
        payload: stamped,
        updated_at: new Date(now).toISOString(),
      },
      { onConflict: 'id' }
    )
    return error ? error.message : null
  }

  server.tool(
    'sync_onei_tami_tur',
    'Descarga y extrae automáticamente la última edición oficial del tablero ONEI TAMI TUR (https://www.onei.gob.cu/tableros/tami-tur/), actualiza todos los indicadores, países, series mensuales, demografía e ingresos en Supabase y refleja los cambios en tiempo real en el apartado ONEI · TAMI TUR dentro de Mercado Airbnb.',
    {
      synced_by: z
        .string()
        .optional()
        .describe('Nombre del bot o agente que realiza la actualización (ej. "Juana (Bot)").'),
      bot_insights: z
        .array(z.string())
        .optional()
        .describe(
          'Opcional: reemplaza las notas de análisis estratégico del bot vinculando los datos ONEI con el mercado Airbnb Cuba. Si se omite, se conservan las notas actuales.'
        ),
    },
    async ({ synced_by, bot_insights }) => {
      try {
        const existing = await fetchOneiData()
        const existingInsights =
          bot_insights && bot_insights.length > 0
            ? bot_insights
            : Array.isArray(existing.data?.botInsights)
              ? existing.data.botInsights
              : undefined

        const extracted = await fetchAndExtractOneiTamiTur({
          syncedBy: synced_by?.trim() || 'AI Bot (MCP)',
          existingBotInsights: existingInsights,
        })

        const saveErr = await saveOneiData(extracted)
        if (saveErr) {
          return {
            content: [{ type: 'text', text: `Error guardando datos ONEI TAMI TUR: ${saveErr}` }],
            isError: true,
          }
        }

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  ok: true,
                  edition: extracted.edition,
                  periodLabel: extracted.periodLabel,
                  generatedDate: extracted.generatedDate,
                  embedUrl: extracted.embedUrl,
                  previousEdition: existing.data?.edition || null,
                  kpis: extracted.kpis,
                  topMarkets: extracted.selectedMarkets.slice(0, 8),
                  totalCountries: extracted.allCountries.length,
                  syncedAt: extracted.syncedAt,
                  syncedBy: extracted.syncedBy,
                },
                null,
                2
              ),
            },
          ],
        }
      } catch (err: any) {
        return {
          content: [
            {
              type: 'text',
              text: `Error sincronizando ONEI TAMI TUR: ${err?.message || String(err)}`,
            },
          ],
          isError: true,
        }
      }
    }
  )

  server.tool(
    'get_onei_tami_tur',
    'Lee los datos oficiales de ONEI TAMI TUR almacenados en el apartado ONEI de Mercado Airbnb. Permite filtrar por sección para ahorrar tokens.',
    {
      section: z
        .enum([
          'overview',
          'monthly',
          'countries',
          'regions',
          'demographics',
          'revenues',
          'all',
        ])
        .optional()
        .describe('Sección a leer (por defecto "overview").'),
    },
    async ({ section }) => {
      const { data, error } = await fetchOneiData()
      if (error || !data) {
        return {
          content: [{ type: 'text', text: error || 'Datos ONEI no encontrados.' }],
          isError: true,
        }
      }

      const sec = section || 'overview'
      let out: any = data
      if (sec === 'overview') {
        out = {
          edition: data.edition,
          periodLabel: data.periodLabel,
          generatedDate: data.generatedDate,
          sourceUrl: data.sourceUrl,
          embedUrl: data.embedUrl,
          prevYearLabel: data.prevYearLabel,
          currYearLabel: data.currYearLabel,
          form1394Notice: data.form1394Notice,
          kpis: data.kpis,
          annualSeries: data.annualSeries,
          selectedMarkets: data.selectedMarkets,
          botInsights: data.botInsights,
          syncedAt: data.syncedAt,
          syncedBy: data.syncedBy,
        }
      } else if (sec === 'monthly') {
        out = {
          edition: data.edition,
          monthlyYears: data.monthlyYears,
          monthlyVisitors: data.monthlyVisitors,
          monthlyTotals: data.monthlyTotals,
          annualSeries: data.annualSeries,
        }
      } else if (sec === 'countries') {
        out = {
          edition: data.edition,
          selectedMarkets: data.selectedMarkets,
          cubanCommunityByEmbarkation: data.cubanCommunityByEmbarkation,
          totalCountries: Array.isArray(data.allCountries) ? data.allCountries.length : 0,
          allCountries: data.allCountries,
        }
      } else if (sec === 'regions') {
        out = {
          edition: data.edition,
          regions: data.regions,
        }
      } else if (sec === 'demographics') {
        out = {
          edition: data.edition,
          demographics: data.demographics,
          travelPurposes: data.travelPurposes,
          residentDepartures: data.residentDepartures,
        }
      } else if (sec === 'revenues') {
        out = {
          edition: data.edition,
          form1394Notice: data.form1394Notice,
          internationalIndicators: data.internationalIndicators,
          nationalIndicators: data.nationalIndicators,
          totalRevenueBreakdown: data.totalRevenueBreakdown,
          nationalRevenueBreakdown: data.nationalRevenueBreakdown,
        }
      }

      return { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] }
    }
  )

  server.tool(
    'update_onei_tami_tur',
    'Actualiza las notas de análisis del bot (bot_insights) o parcha manualmente campos del apartado ONEI · TAMI TUR en Mercado Airbnb.',
    {
      bot_insights: z
        .array(z.string())
        .optional()
        .describe('Lista de párrafos de análisis estratégico del bot sobre los datos ONEI.'),
      add_insight: z
        .string()
        .optional()
        .describe('Añade una nueva nota/insight del bot al principio de la lista.'),
      synced_by: z.string().optional().describe('Quién actualiza (ej. "Juana (Bot)").'),
    },
    async ({ bot_insights, add_insight, synced_by }) => {
      const { data, error } = await fetchOneiData()
      if (error || !data) {
        return {
          content: [{ type: 'text', text: error || 'Datos ONEI no encontrados.' }],
          isError: true,
        }
      }

      let nextInsights = Array.isArray(data.botInsights) ? [...data.botInsights] : []
      if (bot_insights !== undefined) {
        nextInsights = bot_insights
      }
      if (add_insight?.trim()) {
        nextInsights = [add_insight.trim(), ...nextInsights]
      }

      const saveErr = await saveOneiData({
        ...data,
        botInsights: nextInsights,
        syncedAt: Date.now(),
        syncedBy: synced_by?.trim() || 'AI Bot (MCP)',
      })

      if (saveErr) {
        return {
          content: [{ type: 'text', text: `Error actualizando ONEI TAMI TUR: ${saveErr}` }],
          isError: true,
        }
      }

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify({
              ok: true,
              edition: data.edition,
              botInsightsCount: nextInsights.length,
            }),
          },
        ],
      }
    }
  )

  server.resource(
    'airbnb-market-guide',
    'seven-note://airbnb-market-guide',
    {
      description: 'Guía oficial para que bots e IA lean y actualicen la página de Estudio de Mercado Airbnb (Cuba · AirDNA + ONEI TAMI TUR) en Seven Note.',
      mimeType: 'text/markdown',
    },
    async () => {
      const guide = `# Guía de Estudio de Mercado Airbnb & ONEI TAMI TUR — Seven Note MCP

La página de **Mercado Airbnb** (icono de Airbnb en la barra lateral de Seven Note) está respaldada por la tabla \`public.airbnb_market_studies\` con sincronización en tiempo real (Supabase Realtime).

## Registros principales en \`public.airbnb_market_studies\`
- \`cuba-airdna-2026\` — Estudio de Mercado en Cuba (AirDNA): Varadero, La Habana, Cienfuegos, Trinidad y Viñales.
- \`onei-tami-tur\` — Apartado **ONEI · TAMI TUR** con las estadísticas oficiales de turismo internacional y nacional extraídas de \`https://www.onei.gob.cu/tableros/tami-tur/\`.

## Herramientas AirDNA disponibles para el Bot
1. \`get_airbnb_market_study({ section })\`: Lee todo el estudio o una sección específica (\`overview\`, \`markets\`, \`submarkets\`, \`seasonality\`, \`listings\`, \`strategy\`).
2. \`upsert_airbnb_market({ id, ... })\`: Actualiza métricas, leads, prioridades, tarifas o añade una nueva ciudad/mercado.
3. \`upsert_airbnb_submarket({ id, marketId, marketName, name, ... })\`: Crea o actualiza barrios y submercados (ej. Vedado, Miramar, Habana Vieja, o nuevos submercados en Varadero/Trinidad).
4. \`upsert_airbnb_listing({ ... })\` / \`delete_airbnb_listing({ id | name })\`: Gestiona la tabla de alojamientos líderes (precios/noche, cuartos, nota, extras).
5. \`update_airbnb_market_study({ ... })\`: Edita resumen ejecutivo, estacionalidad mensual, comparativas, riesgos operativos, plan 30/60/90 o agrega una nota con \`add_custom_note\`.

## Herramientas ONEI · TAMI TUR (actualización automática por el Bot)
6. \`sync_onei_tami_tur({ synced_by, bot_insights? })\`: **Herramienta principal de actualización.** Descarga la última edición publicada en \`https://www.onei.gob.cu/tableros/tami-tur/\`, extrae el tablero HTML y \`window.__TAMI_GZ\`, actualiza todas las tablas (visitantes, países, serie mensual, comunidad cubana, regiones, demografía, motivos, ocupación hotelera e ingresos) y lo publica en tiempo real en Seven Note.
7. \`get_onei_tami_tur({ section })\`: Lee los datos oficiales guardados (\`overview\`, \`monthly\`, \`countries\`, \`regions\`, \`demographics\`, \`revenues\`, \`all\`).
8. \`update_onei_tami_tur({ bot_insights?, add_insight?, synced_by? })\`: Añade o edita el análisis estratégico del bot sobre cómo impactan los datos ONEI en la estrategia Airbnb Cuba.
`
      return {
        contents: [
          {
            uri: 'seven-note://airbnb-market-guide',
            mimeType: 'text/markdown',
            text: guide,
          },
        ],
      }
    }
  )

  return server
}

// ============================================================================
// Vercel Serverless Handler (Streamable HTTP MCP)
// ============================================================================

function setCorsHeaders(res: any): void {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, DELETE, OPTIONS')
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, x-api-key, mcp-session-id, mcp-protocol-version, Last-Event-ID'
  )
  res.setHeader('Access-Control-Expose-Headers', 'mcp-session-id')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Cache-Control', 'no-store')
}

export default async function handler(req: any, res: any) {
  setCorsHeaders(res)

  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return
  }

  if (req.method === 'HEAD') {
    res.status(200).end()
    return
  }

  // Health/discovery info for GET requests, and lightweight SSE stream for MCP clients
  if (req.method === 'GET') {
    const accept = String(req.headers?.accept || '').toLowerCase()
    if (accept.includes('text/event-stream')) {
      const auth = isAuthorized(req)
      if (!auth.ok) {
        res.status(auth.status || 401).json({
          jsonrpc: '2.0',
          error: {
            code: -32001,
            message: auth.error,
          },
          id: null,
        })
        return
      }

      res.statusCode = 200
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
      res.setHeader('Cache-Control', 'no-cache, no-transform')
      res.setHeader('Connection', 'keep-alive')
      if (typeof res.flushHeaders === 'function') {
        res.flushHeaders()
      }
      res.write(': connected\n\n')

      await new Promise<void>((resolve) => {
        const heartbeat = setInterval(() => {
          if (!res.writableEnded) {
            res.write(': ping\n\n')
          }
        }, 15_000)

        const maxDuration = setTimeout(() => {
          cleanup()
        }, 50_000)

        const cleanup = () => {
          clearInterval(heartbeat)
          clearTimeout(maxDuration)
          if (!res.writableEnded) {
            res.end()
          }
          resolve()
        }

        req.on('close', cleanup)
        res.on('close', cleanup)
      })
      return
    }
    res.status(200).json({
      ok: true,
      name: SERVER_NAME,
      version: SERVER_VERSION,
      transport: 'streamable-http',
      stateless: true,
      auth: 'Authorization: Bearer <SEVEN_NOTE_MCP_API_KEY> (or x-api-key header)',
    })
    return
  }

  if (req.method === 'DELETE') {
    res.status(405).json({
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Method not allowed in stateless mode.',
      },
      id: null,
    })
    return
  }

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method Not Allowed' })
    return
  }

  const auth = isAuthorized(req)
  if (!auth.ok) {
    res.status(auth.status || 401).json({
      jsonrpc: '2.0',
      error: {
        code: -32001,
        message: auth.error,
      },
      id: null,
    })
    return
  }

  let supabase: SupabaseClient
  try {
    supabase = getSupabaseAdmin()
  } catch (err: any) {
    res.status(500).json({
      jsonrpc: '2.0',
      error: {
        code: -32603,
        message: err?.message || 'Supabase server configuration error.',
      },
      id: null,
    })
    return
  }

  const server = createSevenNoteMcpServer(supabase)
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  })

  res.on('close', () => {
    transport.close().catch(() => {})
    server.close().catch(() => {})
  })

  try {
    await server.connect(transport)
    await transport.handleRequest(req, res, req.body)
  } catch (err: any) {
    if (!res.headersSent) {
      res.status(500).json({
        jsonrpc: '2.0',
        error: {
          code: -32603,
          message: err?.message || 'Internal MCP server error.',
        },
        id: null,
      })
    }
  }
}
