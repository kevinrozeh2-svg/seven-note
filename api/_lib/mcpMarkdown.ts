import crypto from 'node:crypto'

export function decodeHtmlEntities(text: string): string {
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

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function buildHtmlEmbedTag(
  html: string,
  title = 'Dashboard / HTML Interactivo',
  height = 'auto'
): string {
  return `<div data-type="html-embed" data-title="${escapeHtml(title)}" data-height="${escapeHtml(height)}" data-html="${escapeHtml(html)}"></div>`
}

export function tiptapJsonToMarkdown(node: any): string {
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

export function htmlToMarkdown(raw: string): string {
  if (!raw) return ''
  let text = raw.trim()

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

  text = text.replace(
    /<pre[^>]*>\s*<code[^>]*>([\s\S]*?)<\/code>\s*<\/pre>/gi,
    (_, code) => `\n\`\`\`\n${decodeHtmlEntities(code).trim()}\n\`\`\`\n`
  )

  text = text.replace(
    /<li[^>]*data-type=["']taskItem["'][^>]*data-checked=["'](true|false)["'][^>]*>([\s\S]*?)<\/li>/gi,
    (_, checked, inner) => {
      const box = checked === 'true' ? '[x]' : '[ ]'
      return `\n- ${box} ${inner.replace(/<\/?p[^>]*>/gi, '').trim()}`
    }
  )

  for (let level = 1; level <= 6; level++) {
    const hashes = '#'.repeat(level)
    const re = new RegExp(`<h${level}[^>]*>([\\s\\S]*?)<\\/h${level}>`, 'gi')
    text = text.replace(re, (_, inner) => `\n\n${hashes} ${inner.trim()}\n\n`)
  }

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

  text = text.replace(
    /<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
    (_, href, label) => `[${label.trim()}](${href})`
  )
  text = text.replace(
    /<img[^>]*src=["']([^"']+)["'][^>]*alt=["']([^"']*)["'][^>]*\/?>/gi,
    (_, src, alt) => `![${alt}](${src})`
  )
  text = text.replace(/<img[^>]*src=["']([^"']+)["'][^>]*\/?>/gi, (_, src) => `![](${src})`)

  text = text.replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**')
  text = text.replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, '*$2*')
  text = text.replace(/<(s|del|strike)[^>]*>([\s\S]*?)<\/\1>/gi, '~~$2~~')
  text = text.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')

  text = text.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, inner) => {
    return `\n- ${inner.replace(/<\/?p[^>]*>/gi, '').trim()}`
  })
  text = text.replace(/<\/?(ul|ol)[^>]*>/gi, '\n')

  text = text.replace(/<tr[^>]*>([\s\S]*?)<\/tr>/gi, (_, row) => {
    const cells: string[] = []
    row.replace(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi, (_m: string, cell: string) => {
      cells.push(cell.replace(/<[^>]+>/g, '').trim())
      return ''
    })
    return cells.length ? `\n| ${cells.join(' | ')} |` : ''
  })
  text = text.replace(/<\/?(table|thead|tbody|tfoot)[^>]*>/gi, '\n')

  text = text.replace(/<hr[^>]*\/?>/gi, '\n\n---\n\n')
  text = text.replace(/<br\s*\/?>/gi, '\n')
  text = text.replace(/<\/p>/gi, '\n\n')
  text = text.replace(/<p[^>]*>/gi, '')
  text = text.replace(/<[^>]+>/g, '')

  return decodeHtmlEntities(text)
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function htmlToPlainText(html: string): string {
  return htmlToMarkdown(html)
    .replace(/[#*_`~>[\]()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function renderInlineMarkdown(line: string): string {
  let out = escapeHtml(line)
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>')
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2">$1</a>')
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  out = out.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>')
  out = out.replace(/~~([^~]+)~~/g, '<s>$1</s>')
  return out
}

export function markdownToHtml(input: string): string {
  const trimmed = (input || '').trim()
  if (!trimmed) return '<p></p>'
  if (/^<!doctype\s+html\b/i.test(trimmed) || /^<html[\s>]/i.test(trimmed)) {
    return buildHtmlEmbedTag(trimmed, 'Dashboard Interactivo', 'auto')
  }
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

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(line)) {
      closeList()
      htmlParts.push('<hr />')
      continue
    }

    const headingMatch = line.match(/^(#{1,6})\s+(.+)$/)
    if (headingMatch) {
      closeList()
      const level = headingMatch[1].length
      htmlParts.push(`<h${level}>${renderInlineMarkdown(headingMatch[2])}</h${level}>`)
      continue
    }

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

export function normalizeTags(metadata: any): string[] {
  if (!metadata || typeof metadata !== 'object') return []
  return Array.isArray(metadata.tags)
    ? metadata.tags.filter((t: unknown): t is string => typeof t === 'string')
    : []
}

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export function computeVersionHash(input: {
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
    tags: Array.isArray(input.tags) ? [...input.tags].sort() : []
  })
  return crypto.createHash('sha256').update(canonical).digest('hex').slice(0, 24)
}

export function computeSimpleLineDiff(oldText: string, newText: string): {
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
    preview_diff: diffLines.join('\n')
  }
}
