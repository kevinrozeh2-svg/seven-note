import { lookup } from 'node:dns/promises'
import net from 'node:net'

const MAX_REDIRECTS = 3
const MAX_HTML_BYTES = 512 * 1024 // 512 KB
const FETCH_TIMEOUT_MS = 8000

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'metadata.google.internal',
  'metadata',
])

function isPrivateOrReservedIPv4(ip: string): boolean {
  const parts = ip.split('.').map(Number)
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true
  }
  const [a, b] = parts
  if (a === 0) return true
  if (a === 10) return true
  if (a === 127) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  if (a === 100 && b >= 64 && b <= 127) return true
  if (a === 192 && b === 0) return true
  if (a === 198 && (b === 18 || b === 19)) return true
  if (a >= 224) return true
  return false
}

function isPrivateOrReservedIp(ip: string): boolean {
  const cleaned = ip.trim().toLowerCase()
  const version = net.isIP(cleaned)
  if (version === 4) {
    return isPrivateOrReservedIPv4(cleaned)
  }
  if (version === 6) {
    if (cleaned === '::' || cleaned === '::1') return true
    if (cleaned.startsWith('fc') || cleaned.startsWith('fd')) return true
    if (/^fe[89ab]/.test(cleaned)) return true
    if (cleaned.startsWith('ff')) return true
    const v4Mapped = cleaned.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
    if (v4Mapped) {
      return isPrivateOrReservedIPv4(v4Mapped[1])
    }
    return false
  }
  return true
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    throw new Error('URL_INVALID')
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('PROTOCOL_NOT_ALLOWED')
  }

  const hostname = parsed.hostname.toLowerCase()
  if (!hostname || BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
    throw new Error('HOST_NOT_ALLOWED')
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new Error('HOST_NOT_ALLOWED')
    }
    return parsed
  }

  let resolved: Array<{ address: string; family: number }>
  try {
    resolved = await lookup(hostname, { all: true, verbatim: true })
  } catch {
    throw new Error('DNS_FAILED')
  }

  if (!resolved.length || resolved.some((entry) => isPrivateOrReservedIp(entry.address))) {
    throw new Error('HOST_NOT_ALLOWED')
  }

  return parsed
}

async function readLimitedText(response: Response, maxBytes: number): Promise<string> {
  const contentLength = Number(response.headers.get('content-length') || 0)
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    // Only read up to maxBytes if content-length is large, since <head> is at the top
  }

  const reader = response.body?.getReader()
  if (!reader) {
    const full = await response.text()
    return full.slice(0, maxBytes)
  }

  const chunks: Uint8Array[] = []
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (!value) continue
    const remaining = maxBytes - total
    if (remaining <= 0) {
      await reader.cancel().catch(() => {})
      break
    }
    if (value.byteLength > remaining) {
      chunks.push(value.subarray(0, remaining))
      total += remaining
      await reader.cancel().catch(() => {})
      break
    }
    chunks.push(value)
    total += value.byteLength
  }

  const combined = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    combined.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(combined)
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num)
      return Number.isFinite(code) ? String.fromCodePoint(code) : _
    })
    .replace(/\s+/g, ' ')
    .trim()
}

function parseAttributes(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {}
  const attrRegex = /([a-zA-Z_:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g
  let match: RegExpExecArray | null
  while ((match = attrRegex.exec(tag)) !== null) {
    const key = match[1].toLowerCase()
    const val = match[2] ?? match[3] ?? match[4] ?? ''
    attrs[key] = decodeHtmlEntities(val)
  }
  return attrs
}

function resolveMaybeRelativeUrl(candidate: string | undefined, baseUrl: string): string {
  if (!candidate) return ''
  const trimmed = candidate.trim()
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('javascript:')) return ''
  try {
    const resolved = new URL(trimmed, baseUrl)
    if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
      return resolved.toString()
    }
    return ''
  } catch {
    return ''
  }
}

function extractMetadata(html: string, finalUrl: string) {
  const headMatch = html.match(/<head[\s\S]*?<\/head>/i)
  const headHtml = headMatch ? headMatch[0] : html.slice(0, 65536)

  const metaByKey: Record<string, string> = {}
  const metaTagRegex = /<meta\b[^>]*>/gi
  let m: RegExpExecArray | null
  while ((m = metaTagRegex.exec(headHtml)) !== null) {
    const attrs = parseAttributes(m[0])
    const key = (attrs.property || attrs.name || attrs.itemprop || '').toLowerCase()
    const content = attrs.content || attrs.value || ''
    if (key && content && !metaByKey[key]) {
      metaByKey[key] = content
    }
  }

  let favicon = ''
  const linkTagRegex = /<link\b[^>]*>/gi
  while ((m = linkTagRegex.exec(headHtml)) !== null) {
    const attrs = parseAttributes(m[0])
    const rel = (attrs.rel || '').toLowerCase()
    if (
      rel === 'icon' ||
      rel === 'shortcut icon' ||
      rel === 'apple-touch-icon' ||
      rel.split(/\s+/).includes('icon')
    ) {
      const resolved = resolveMaybeRelativeUrl(attrs.href, finalUrl)
      if (resolved) {
        favicon = resolved
        if (rel === 'icon' || rel === 'shortcut icon') break
      }
    }
  }

  const titleTagMatch = headHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  const rawTitleTag = titleTagMatch ? decodeHtmlEntities(titleTagMatch[1]) : ''

  const parsedFinal = new URL(finalUrl)
  const hostname = parsedFinal.hostname.replace(/^www\./i, '')

  const title =
    metaByKey['og:title'] ||
    metaByKey['twitter:title'] ||
    rawTitleTag ||
    hostname

  const description =
    metaByKey['og:description'] ||
    metaByKey['twitter:description'] ||
    metaByKey['description'] ||
    ''

  const image = resolveMaybeRelativeUrl(
    metaByKey['og:image'] ||
      metaByKey['og:image:secure_url'] ||
      metaByKey['og:image:url'] ||
      metaByKey['twitter:image'] ||
      metaByKey['twitter:image:src'],
    finalUrl
  )

  const siteName = metaByKey['og:site_name'] || hostname
  if (!favicon) {
    favicon = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(parsedFinal.hostname)}&sz=64`
  }

  return {
    url: finalUrl,
    title: title.slice(0, 200),
    description: description.slice(0, 320),
    image,
    favicon,
    siteName: siteName.slice(0, 80),
  }
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    res.status(405).json({ error: 'Method Not Allowed' })
    return
  }

  const rawUrl = typeof req.query?.url === 'string' ? req.query.url.trim() : ''
  if (!rawUrl) {
    res.status(400).json({ error: 'Falta el parámetro url.' })
    return
  }

  let currentUrl: URL
  try {
    currentUrl = await assertSafePublicUrl(rawUrl)
  } catch (err: any) {
    const code = err?.message
    if (code === 'HOST_NOT_ALLOWED') {
      res.status(403).json({ error: 'Host no permitido.' })
      return
    }
    res.status(400).json({ error: 'URL no válida.' })
    return
  }

  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)

    let upstream: Response | null = null
    try {
      for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
        const response = await fetch(currentUrl.toString(), {
          signal: controller.signal,
          redirect: 'manual',
          headers: {
            'User-Agent':
              'Mozilla/5.0 (compatible; SevenNotePreview/1.0; +https://note.sevenestudio.com)',
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
          },
        })

        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get('location')
          if (!location || hop === MAX_REDIRECTS) break
          const nextUrl = new URL(location, currentUrl).toString()
          currentUrl = await assertSafePublicUrl(nextUrl)
          continue
        }

        upstream = response
        break
      }
    } finally {
      clearTimeout(timer)
    }

    const fallbackHost = currentUrl.hostname.replace(/^www\./i, '')
    if (!upstream || !upstream.ok) {
      res.setHeader('Cache-Control', 'public, max-age=300')
      res.status(200).json({
        url: currentUrl.toString(),
        title: fallbackHost,
        description: '',
        image: '',
        favicon: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(currentUrl.hostname)}&sz=64`,
        siteName: fallbackHost,
      })
      return
    }

    const contentType = (upstream.headers.get('content-type') || '').toLowerCase()
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
      res.setHeader('Cache-Control', 'public, max-age=1800')
      res.status(200).json({
        url: currentUrl.toString(),
        title: fallbackHost,
        description: '',
        image: contentType.startsWith('image/') ? currentUrl.toString() : '',
        favicon: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(currentUrl.hostname)}&sz=64`,
        siteName: fallbackHost,
      })
      return
    }

    const html = await readLimitedText(upstream, MAX_HTML_BYTES)
    const meta = extractMetadata(html, currentUrl.toString())

    res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400')
    res.status(200).json(meta)
  } catch {
    const fallbackHost = currentUrl.hostname.replace(/^www\./i, '')
    res.setHeader('Cache-Control', 'public, max-age=300')
    res.status(200).json({
      url: currentUrl.toString(),
      title: fallbackHost,
      description: '',
      image: '',
      favicon: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(currentUrl.hostname)}&sz=64`,
      siteName: fallbackHost,
    })
  }
}
