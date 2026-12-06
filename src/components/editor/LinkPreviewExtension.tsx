import React, { useEffect, useState } from 'react'
import { Node, mergeAttributes } from '@tiptap/core'
import { ReactNodeViewRenderer, NodeViewWrapper, type NodeViewProps } from '@tiptap/react'
import { ArrowUpRight, Globe, Link2, Trash2 } from 'lucide-react'
import { detectLinkBrand, LinkBrandLogo } from '../../lib/linkBrands'

export interface LinkPreviewMetadata {
  url: string
  title: string
  description: string
  image: string
  favicon: string
  siteName: string
}

const previewCache = new Map<string, LinkPreviewMetadata>()
const inflightRequests = new Map<string, Promise<LinkPreviewMetadata>>()

function getHostnameFallback(rawUrl: string): { host: string; favicon: string } {
  try {
    const parsed = new URL(rawUrl)
    const host = parsed.hostname.replace(/^www\./i, '')
    return {
      host,
      favicon: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(parsed.hostname)}&sz=64`
    }
  } catch {
    return { host: rawUrl, favicon: '' }
  }
}

export function sanitizeExternalHttpUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim()
  if (!trimmed) return '#'
  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString()
    }
    return '#'
  } catch {
    return '#'
  }
}

export function isStandaloneHttpUrl(rawText: string, rawHtml?: string): string | null {
  const trimmed = (rawText || '').trim()
  if (!trimmed || /\s/.test(trimmed)) return null
  if (!/^https?:\/\/[^\s]+$/i.test(trimmed)) return null

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return null
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null

  // Skip internal Seven Note hash links
  if (parsed.hash.startsWith('#note=')) return null

  // If clipboard has rich HTML, only intercept if it's essentially just this single URL/anchor
  if (rawHtml && rawHtml.trim()) {
    try {
      const doc = new DOMParser().parseFromString(rawHtml, 'text/html')
      const bodyText = (doc.body.textContent || '').trim()
      if (bodyText && bodyText !== trimmed) {
        return null
      }
    } catch {
      // ignore DOMParser errors and rely on plain text
    }
  }

  return parsed.toString()
}

export async function fetchLinkPreview(rawUrl: string): Promise<LinkPreviewMetadata> {
  const cleanUrl = sanitizeExternalHttpUrl(rawUrl)
  const { host, favicon: defaultFavicon } = getHostnameFallback(cleanUrl)
  const fallback: LinkPreviewMetadata = {
    url: cleanUrl,
    title: host,
    description: '',
    image: '',
    favicon: defaultFavicon,
    siteName: host
  }

  if (cleanUrl === '#') return fallback

  const cached = previewCache.get(cleanUrl)
  if (cached) return cached

  const existing = inflightRequests.get(cleanUrl)
  if (existing) return existing

  const promise = (async (): Promise<LinkPreviewMetadata> => {
    // 1. Try local/Vercel serverless endpoint
    try {
      const res = await fetch(`/api/link-preview?url=${encodeURIComponent(cleanUrl)}`)
      const contentType = res.headers.get('content-type') || ''
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json()
        const meta: LinkPreviewMetadata = {
          url: data.url || cleanUrl,
          title: (data.title || host).trim(),
          description: (data.description || '').trim(),
          image: (data.image || '').trim(),
          favicon: (data.favicon || defaultFavicon).trim(),
          siteName: (data.siteName || host).trim()
        }
        previewCache.set(cleanUrl, meta)
        return meta
      }
    } catch {
      // Fall through to Microlink fallback (useful in local vite dev)
    }

    // 2. Fallback to Microlink public API when /api/link-preview is unavailable
    try {
      const res = await fetch(`https://api.microlink.io/?url=${encodeURIComponent(cleanUrl)}`)
      if (res.ok) {
        const json = await res.json()
        const d = json?.data
        if (d) {
          const meta: LinkPreviewMetadata = {
            url: d.url || cleanUrl,
            title: (d.title || host).trim(),
            description: (d.description || '').trim(),
            image: (d.image?.url || '').trim(),
            favicon: (d.logo?.url || defaultFavicon).trim(),
            siteName: (d.publisher || host).trim()
          }
          previewCache.set(cleanUrl, meta)
          return meta
        }
      }
    } catch {
      // Offline or blocked -> return clean fallback
    }

    previewCache.set(cleanUrl, fallback)
    return fallback
  })().finally(() => {
    inflightRequests.delete(cleanUrl)
  })

  inflightRequests.set(cleanUrl, promise)
  return promise
}

const LinkPreviewCardView: React.FC<NodeViewProps> = ({
  node,
  selected,
  editor,
  getPos,
  updateAttributes,
  deleteNode
}) => {
  const url = String(node.attrs.url || '')
  const title = String(node.attrs.title || '')
  const description = String(node.attrs.description || '')
  const image = String(node.attrs.image || '')
  const favicon = String(node.attrs.favicon || '')
  const siteName = String(node.attrs.siteName || '')
  const isLoading = Boolean(node.attrs.loading)

  const [imgFailed, setImgFailed] = useState(false)
  const [faviconFailed, setFaviconFailed] = useState(false)

  const safeUrl = sanitizeExternalHttpUrl(url)
  const { host, favicon: fallbackFavicon } = getHostnameFallback(safeUrl)
  const brand = detectLinkBrand(safeUrl)
  const displayTitle = title || (brand ? brand.name : host)
  const displaySite = siteName && siteName !== host ? siteName : brand ? brand.name : host
  const displayFavicon = favicon || fallbackFavicon
  const readOnly = !editor.isEditable

  useEffect(() => {
    setImgFailed(false)
  }, [image])

  useEffect(() => {
    setFaviconFailed(false)
  }, [displayFavicon])

  useEffect(() => {
    if (!url || (!isLoading && title)) return
    let cancelled = false
    void fetchLinkPreview(url).then((meta) => {
      if (cancelled) return
      updateAttributes({
        url: meta.url || url,
        title: meta.title || host,
        description: meta.description || '',
        image: meta.image || '',
        favicon: meta.favicon || fallbackFavicon,
        siteName: meta.siteName || host,
        loading: false
      })
    })
    return () => {
      cancelled = true
    }
  }, [url, isLoading, title, host, fallbackFavicon, updateAttributes])

  const handleOpen = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (safeUrl !== '#') {
      window.open(safeUrl, '_blank', 'noopener,noreferrer')
    }
  }

  const handleConvertToPlainLink = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (readOnly) return
    const pos = typeof getPos === 'function' ? getPos() : null
    if (typeof pos !== 'number') return

    editor
      .chain()
      .focus()
      .deleteRange({ from: pos, to: pos + node.nodeSize })
      .insertContentAt(pos, {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: url,
            marks: [{ type: 'link', attrs: { href: safeUrl, target: '_blank' } }]
          }
        ]
      })
      .run()
  }

  const handleDelete = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    deleteNode()
  }

  const hasThumb = Boolean(image && !imgFailed)

  return (
    <NodeViewWrapper
      as="div"
      className="my-3 not-prose select-none"
      data-type="link-preview"
      data-url={safeUrl}
      contentEditable={false}
    >
      <div
        role="link"
        tabIndex={0}
        onClick={handleOpen}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            if (safeUrl !== '#') window.open(safeUrl, '_blank', 'noopener,noreferrer')
          }
        }}
        className={`group relative flex items-stretch justify-between overflow-hidden rounded-xl border transition-all max-w-2xl cursor-pointer ${
          selected
            ? 'border-[var(--app-accent)] ring-2 ring-[var(--app-accent)]/25 bg-[var(--app-bg-secondary)]'
            : 'border-[var(--app-border-strong)] bg-[var(--app-bg-secondary)] hover:border-[var(--app-accent)]/60 hover:bg-[var(--app-hover-filled)]'
        }`}
        style={{ boxShadow: 'var(--app-shadow-card)' }}
      >
        {/* Left: Metadata */}
        <div className="flex flex-col justify-between gap-2 p-3.5 min-w-0 flex-1">
          <div className="min-w-0 space-y-1">
            {isLoading && !title ? (
              <div className="space-y-2 animate-pulse">
                <div className="h-4 w-3/4 rounded bg-[var(--app-border-strong)]/60" />
                <div className="h-3 w-full rounded bg-[var(--app-border)]/70" />
                <div className="h-3 w-2/3 rounded bg-[var(--app-border)]/70" />
              </div>
            ) : (
              <>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-[13.5px] font-semibold text-[var(--app-text-primary)] group-hover:text-[var(--app-accent)] transition-colors line-clamp-1">
                    {displayTitle}
                  </span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[var(--app-text-muted)] group-hover:text-[var(--app-accent)] shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </div>
                {description ? (
                  <p className="text-xs text-[var(--app-text-muted)] line-clamp-2 leading-relaxed m-0">
                    {description}
                  </p>
                ) : (
                  <p className="text-xs text-[var(--app-text-muted)]/80 truncate m-0 font-mono">
                    {safeUrl}
                  </p>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-2 min-w-0 pt-0.5">
            {brand ? (
              <LinkBrandLogo brand={brand.id} size={16} />
            ) : displayFavicon && !faviconFailed ? (
              <img
                src={displayFavicon}
                alt=""
                className="w-4 h-4 rounded-sm shrink-0 object-contain bg-white/80"
                onError={() => setFaviconFailed(true)}
              />
            ) : (
              <Globe className="w-3.5 h-3.5 text-[var(--app-text-muted)] shrink-0" />
            )}
            <span className="text-[11px] font-medium text-[var(--app-text-secondary)] truncate">
              {displaySite}
            </span>
            <span className="text-[10px] text-[var(--app-text-muted)] truncate font-mono opacity-75">
              • {host}
            </span>
          </div>
        </div>

        {/* Right: Page Thumbnail */}
        {hasThumb && (
          <div className="w-28 sm:w-44 shrink-0 border-l border-[var(--app-border)] bg-[var(--app-bg-primary)] overflow-hidden relative">
            <img
              src={image}
              alt={displayTitle}
              loading="lazy"
              className="w-full h-full min-h-[96px] max-h-[132px] object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              onError={() => setImgFailed(true)}
            />
          </div>
        )}

        {/* Hover Actions */}
        {!readOnly && (
          <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity z-10">
            <button
              type="button"
              onClick={handleConvertToPlainLink}
              title="Convertir en enlace simple"
              className="h-6 px-2 rounded-md text-[10px] font-medium bg-[var(--app-bg-primary)]/90 backdrop-blur-md border border-[var(--app-border-strong)] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-bg-primary)] shadow-sm flex items-center gap-1 cursor-pointer"
            >
              <Link2 className="w-3 h-3" />
              <span className="hidden sm:inline">Enlace</span>
            </button>
            <button
              type="button"
              onClick={handleDelete}
              title="Eliminar vista previa"
              aria-label="Eliminar vista previa"
              className="w-6 h-6 rounded-md bg-[var(--app-bg-primary)]/90 backdrop-blur-md border border-[var(--app-border-strong)] text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-[var(--app-bg-primary)] shadow-sm flex items-center justify-center cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>
    </NodeViewWrapper>
  )
}

export const LinkPreviewCard = Node.create({
  name: 'linkPreview',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      url: {
        default: '',
        parseHTML: (el) =>
          el.getAttribute('data-url') || el.querySelector('a')?.getAttribute('href') || '',
        renderHTML: (attrs) => ({ 'data-url': attrs.url })
      },
      title: {
        default: '',
        parseHTML: (el) =>
          el.getAttribute('data-title') || el.querySelector('a')?.textContent?.trim() || '',
        renderHTML: (attrs) => (attrs.title ? { 'data-title': attrs.title } : {})
      },
      description: {
        default: '',
        parseHTML: (el) =>
          el.getAttribute('data-description') || el.querySelector('p')?.textContent?.trim() || '',
        renderHTML: (attrs) => (attrs.description ? { 'data-description': attrs.description } : {})
      },
      image: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-image') || '',
        renderHTML: (attrs) => (attrs.image ? { 'data-image': attrs.image } : {})
      },
      favicon: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-favicon') || '',
        renderHTML: (attrs) => (attrs.favicon ? { 'data-favicon': attrs.favicon } : {})
      },
      siteName: {
        default: '',
        parseHTML: (el) => el.getAttribute('data-site-name') || '',
        renderHTML: (attrs) => (attrs.siteName ? { 'data-site-name': attrs.siteName } : {})
      },
      loading: {
        default: false,
        parseHTML: () => false,
        renderHTML: () => ({})
      }
    }
  },

  parseHTML() {
    return [
      { tag: 'div[data-type="link-preview"]' },
      { tag: 'div.affine-bookmark-card' }
    ]
  },

  renderHTML({ HTMLAttributes }) {
    const safeUrl = sanitizeExternalHttpUrl(String(HTMLAttributes['data-url'] || ''))
    const title = String(HTMLAttributes['data-title'] || safeUrl)
    return [
      'div',
      mergeAttributes(HTMLAttributes, { 'data-type': 'link-preview' }),
      ['a', { href: safeUrl, target: '_blank', rel: 'noopener noreferrer' }, title]
    ]
  },

  addNodeView() {
    return ReactNodeViewRenderer(LinkPreviewCardView)
  }
})
