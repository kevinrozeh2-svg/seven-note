import React, { useState, useEffect, useRef, useMemo, useId } from 'react'
import { createPortal } from 'react-dom'
import { Node, mergeAttributes } from '@tiptap/core'
import {
  ReactNodeViewRenderer,
  NodeViewWrapper,
  type NodeViewProps
} from '@tiptap/react'
import {
  Code,
  Eye,
  ArrowsOut,
  ArrowsIn,
  ArrowClockwise,
  Copy,
  Check,
  Trash,
  Sparkle,
  X
} from '@phosphor-icons/react'

const DEFAULT_STARTER_HTML = `<div style="padding:18px 20px; display:flex; flex-direction:column; gap:16px;">
  <div style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px;">
    <div>
      <h2 style="margin:0; font-size:15px; font-weight:600; letter-spacing:-0.01em;">Resumen Ejecutivo</h2>
      <p style="margin:2px 0 0; font-size:12px; color:var(--sn-muted);">Edita el código HTML/JS o pídele a tu IA que genere un dashboard o tabla interactiva.</p>
    </div>
    <button id="demo-btn" style="height:30px; padding:0 12px; border-radius:6px; border:1px solid var(--sn-border-strong); background:var(--sn-surface); color:var(--sn-text); font-size:12px; font-weight:500; cursor:pointer;">
      Actualizar datos
    </button>
  </div>
  <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:1px; background:var(--sn-border); border:1px solid var(--sn-border); border-radius:10px; overflow:hidden;">
    <div style="padding:14px 16px; background:var(--sn-surface);">
      <div style="font-size:11px; font-weight:500; color:var(--sn-muted);">Ingresos MRR</div>
      <div id="kpi-rev" style="font-size:22px; font-weight:600; letter-spacing:-0.02em; margin-top:4px; font-variant-numeric:tabular-nums;">$24,800</div>
      <div style="font-size:11px; color:var(--sn-success); margin-top:2px; font-variant-numeric:tabular-nums;">+11.4% vs mes ant.</div>
    </div>
    <div style="padding:14px 16px; background:var(--sn-surface);">
      <div style="font-size:11px; font-weight:500; color:var(--sn-muted);">Conversión</div>
      <div id="kpi-conv" style="font-size:22px; font-weight:600; letter-spacing:-0.02em; margin-top:4px; font-variant-numeric:tabular-nums;">4.80%</div>
      <div style="font-size:11px; color:var(--sn-success); margin-top:2px; font-variant-numeric:tabular-nums;">+0.3pp</div>
    </div>
    <div style="padding:14px 16px; background:var(--sn-surface);">
      <div style="font-size:11px; font-weight:500; color:var(--sn-muted);">Usuarios activos</div>
      <div id="kpi-users" style="font-size:22px; font-weight:600; letter-spacing:-0.02em; margin-top:4px; font-variant-numeric:tabular-nums;">1,420</div>
      <div style="font-size:11px; color:var(--sn-muted); margin-top:2px; font-variant-numeric:tabular-nums;">Últimos 30 días</div>
    </div>
  </div>
</div>
<script>
  document.getElementById('demo-btn').addEventListener('click', () => {
    const rev = 22000 + Math.floor(Math.random() * 12000);
    const conv = (3.4 + Math.random() * 3.2).toFixed(2);
    const users = 1100 + Math.floor(Math.random() * 800);
    document.getElementById('kpi-rev').textContent = '$' + rev.toLocaleString();
    document.getElementById('kpi-conv').textContent = conv + '%';
    document.getElementById('kpi-users').textContent = users.toLocaleString();
  });
</script>`

function detectIsDarkMode(): boolean {
  if (typeof document === 'undefined') return false
  const root = document.documentElement
  if (root.classList.contains('dark')) return true
  const theme = root.getAttribute('data-theme') || ''
  if (theme.toLowerCase().includes('dark') || theme.toLowerCase().includes('night')) return true
  return false
}

function buildSandboxedSrcDoc(rawHtml: string, embedId: string, isDark: boolean): string {
  const trimmed = (rawHtml || '').trim()
  const resizeScript = `<script>
(function() {
  var id = ${JSON.stringify(embedId)};
  function postHeight() {
    var body = document.body;
    var docEl = document.documentElement;
    if (!body || !docEl) return;
    var h = Math.max(body.scrollHeight, body.offsetHeight, docEl.scrollHeight);
    if (h > 0) {
      window.parent.postMessage({ type: 'sn-html-embed-resize', id: id, height: h }, '*');
    }
  }
  window.addEventListener('load', function() {
    postHeight();
    setTimeout(postHeight, 120);
    setTimeout(postHeight, 500);
  });
  if (typeof ResizeObserver !== 'undefined') {
    var ro = new ResizeObserver(function() { postHeight(); });
    if (document.body) ro.observe(document.body);
    else window.addEventListener('DOMContentLoaded', function() {
      if (document.body) ro.observe(document.body);
    });
  }
  window.addEventListener('DOMContentLoaded', postHeight);
})();
</script>`

  const themeVars = isDark
    ? `:root {
  color-scheme: dark;
  --sn-bg: #1e1e1e;
  --sn-surface: #181818;
  --sn-surface-2: #252525;
  --sn-text: #dcddde;
  --sn-muted: #8e8e8e;
  --sn-subtle: #6b6b6b;
  --sn-border: rgba(255, 255, 255, 0.07);
  --sn-border-strong: rgba(255, 255, 255, 0.14);
  --sn-accent: #7c3aed;
  --sn-accent-soft: rgba(124, 58, 237, 0.16);
  --sn-success: #10b981;
  --sn-warning: #f59e0b;
  --sn-danger: #ef4444;
}`
    : `:root {
  color-scheme: light;
  --sn-bg: #ffffff;
  --sn-surface: #f8f8f8;
  --sn-surface-2: #f1f1f2;
  --sn-text: #2e3338;
  --sn-muted: #5c6370;
  --sn-subtle: #7b8290;
  --sn-border: rgba(0, 0, 0, 0.08);
  --sn-border-strong: rgba(0, 0, 0, 0.15);
  --sn-accent: #7c3aed;
  --sn-accent-soft: rgba(124, 58, 237, 0.12);
  --sn-success: #059669;
  --sn-warning: #d97706;
  --sn-danger: #dc2626;
}`

  const isFullDoc = /<!doctype\s+html/i.test(trimmed) || /<html[\s>]/i.test(trimmed)
  if (isFullDoc) {
    if (/<\/body>/i.test(trimmed)) {
      return trimmed.replace(/<\/body>/i, `${resizeScript}</body>`)
    }
    return `${trimmed}\n${resizeScript}`
  }

  return `<!DOCTYPE html>
<html lang="es" data-theme="${isDark ? 'dark' : 'light'}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    ${themeVars}
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: var(--sn-bg);
      color: var(--sn-text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
    }
    table { border-collapse: collapse; width: 100%; }
    th, td { border-bottom: 1px solid var(--sn-border); padding: 8px 10px; text-align: left; }
    button, input, select { font-family: inherit; }
  </style>
</head>
<body>
${trimmed}
${resizeScript}
</body>
</html>`
}

function HtmlEmbedNodeView({ node, updateAttributes, deleteNode, editor, selected }: NodeViewProps) {
  const embedId = useId()
  const html = String(node.attrs.html || '')
  const title = String(node.attrs.title || 'Widget HTML Interactivo')
  const heightAttr = String(node.attrs.height || 'auto')

  const [mode, setMode] = useState<'preview' | 'code'>(html.trim() ? 'preview' : 'code')
  const [draftHtml, setDraftHtml] = useState(html)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [copied, setCopied] = useState(false)
  const [autoHeight, setAutoHeight] = useState<number>(360)
  const [isDark, setIsDark] = useState<boolean>(() => detectIsDarkMode())
  const [isResizing, setIsResizing] = useState(false)

  const resizeStartY = useRef<number>(0)
  const resizeStartH = useRef<number>(360)

  const isEditable = editor?.isEditable ?? false

  // Sync draft when external update arrives (e.g. MCP update_document)
  useEffect(() => {
    setDraftHtml(html)
  }, [html])

  // Watch theme changes on documentElement
  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return
    const observer = new MutationObserver(() => {
      setIsDark(detectIsDarkMode())
    })
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme']
    })
    return () => observer.disconnect()
  }, [])

  // Listen for auto-height messages from the sandboxed iframe
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data
      if (
        data &&
        typeof data === 'object' &&
        data.type === 'sn-html-embed-resize' &&
        data.id === embedId &&
        typeof data.height === 'number' &&
        Number.isFinite(data.height)
      ) {
        const clamped = Math.max(140, Math.min(1400, Math.ceil(data.height) + 4))
        setAutoHeight(clamped)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [embedId])

  const parsedFixedHeight = useMemo(() => {
    if (!heightAttr || heightAttr === 'auto') return null
    const num = parseInt(heightAttr, 10)
    return Number.isFinite(num) && num >= 120 ? Math.min(2000, num) : null
  }, [heightAttr])

  const iframeHeight = parsedFixedHeight ?? autoHeight

  const srcDoc = useMemo(
    () => buildSandboxedSrcDoc(html, embedId, isDark),
    [html, embedId, isDark]
  )

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(html)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      // ignore clipboard errors
    }
  }

  const handleApplyCode = () => {
    updateAttributes({ html: draftHtml })
    setMode('preview')
    setReloadKey((k) => k + 1)
  }

  const handleResizeMouseDown = (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsResizing(true)
    resizeStartY.current = e.clientY
    resizeStartH.current = iframeHeight

    const onMouseMove = (moveEvent: MouseEvent) => {
      const delta = moveEvent.clientY - resizeStartY.current
      const nextH = Math.max(140, Math.min(1800, Math.round(resizeStartH.current + delta)))
      updateAttributes({ height: String(nextH) })
    }

    const onMouseUp = () => {
      setIsResizing(false)
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
    }

    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)
  }

  return (
    <NodeViewWrapper
      className={`sn-html-embed-node my-4 rounded-xl border transition-all overflow-hidden ${
        selected
          ? 'border-indigo-500/70 ring-2 ring-indigo-500/20'
          : 'border-[var(--app-border)] hover:border-[var(--app-border-strong,var(--app-border))]'
      } bg-[var(--app-surface)]`}
      contentEditable={false}
    >
      {/* Header bar */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-[var(--app-border)] bg-[var(--app-surface-subtle,var(--app-surface))] select-none">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-indigo-500/12 text-indigo-500 shrink-0">
            <Sparkle size={14} weight="duotone" />
          </span>
          {isEditable ? (
            <input
              type="text"
              value={title}
              onChange={(e) => updateAttributes({ title: e.target.value })}
              placeholder="Título del dashboard o widget..."
              className="bg-transparent text-xs font-semibold text-[var(--app-text-primary)] focus:outline-none truncate w-full"
            />
          ) : (
            <span className="text-xs font-semibold text-[var(--app-text-primary)] truncate">
              {title}
            </span>
          )}
          <span className="text-[10px] font-medium uppercase tracking-wider px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-500 shrink-0">
            HTML
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              if (mode === 'code' && draftHtml !== html && isEditable) {
                updateAttributes({ html: draftHtml })
              }
              setMode(mode === 'preview' ? 'code' : 'preview')
            }}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
              mode === 'code'
                ? 'bg-indigo-500/15 text-indigo-500'
                : 'text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)]'
            }`}
            title={mode === 'preview' ? 'Ver / editar código HTML' : 'Ver vista previa interactiva'}
          >
            {mode === 'preview' ? <Code size={13} /> : <Eye size={13} />}
            <span>{mode === 'preview' ? 'Código' : 'Vista'}</span>
          </button>

          {mode === 'preview' && (
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="p-1.5 rounded-md text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] transition-colors"
              title="Recargar widget"
            >
              <ArrowClockwise size={13} />
            </button>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="p-1.5 rounded-md text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] transition-colors"
            title="Copiar código HTML"
          >
            {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen(true)}
            className="p-1.5 rounded-md text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] transition-colors"
            title="Pantalla completa"
          >
            <ArrowsOut size={13} />
          </button>

          {isEditable && (
            <button
              type="button"
              onClick={() => deleteNode()}
              className="p-1.5 rounded-md text-[var(--app-text-secondary)] hover:text-rose-500 hover:bg-rose-500/10 transition-colors"
              title="Eliminar widget"
            >
              <Trash size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Body: Preview iframe OR Code editor */}
      {mode === 'preview' ? (
        <div className="relative w-full bg-[var(--app-bg)]">
          <iframe
            key={reloadKey}
            title={title}
            srcDoc={srcDoc}
            sandbox="allow-scripts allow-forms allow-popups allow-modals"
            className="w-full border-0 block"
            style={{
              height: `${iframeHeight}px`,
              pointerEvents: isResizing ? 'none' : 'auto'
            }}
          />
          {isEditable && (
            <div
              onMouseDown={handleResizeMouseDown}
              onDoubleClick={() => updateAttributes({ height: 'auto' })}
              title="Arrastra para ajustar altura (doble clic para auto)"
              className="h-2.5 w-full cursor-ns-resize flex items-center justify-center bg-[var(--app-surface-subtle,var(--app-surface))] border-t border-[var(--app-border)] hover:bg-indigo-500/10 transition-colors"
            >
              <div className="w-8 h-1 rounded-full bg-[var(--app-border)]" />
            </div>
          )}
        </div>
      ) : (
        <div className="p-3 bg-[var(--app-bg)] space-y-2">
          <textarea
            value={draftHtml}
            onChange={(e) => setDraftHtml(e.target.value)}
            readOnly={!isEditable}
            spellCheck={false}
            placeholder="Pega aquí tu HTML, CSS y JavaScript..."
            className="w-full h-64 p-3 rounded-lg font-mono text-xs bg-[var(--app-surface)] text-[var(--app-text-primary)] border border-[var(--app-border)] focus:outline-none focus:border-indigo-500 resize-y"
          />
          {isEditable && (
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-[var(--app-text-secondary)]">
                Se ejecuta de forma segura en un iframe aislado (soporta HTML, CSS, JS, gráficos y tablas).
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDraftHtml(html)
                    setMode('preview')
                  }}
                  className="px-2.5 py-1 rounded-md text-xs text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleApplyCode}
                  className="px-3 py-1 rounded-md text-xs font-medium bg-indigo-500 text-white hover:bg-indigo-600 transition-colors"
                >
                  Guardar y previsualizar
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Fullscreen Portal */}
      {isFullscreen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[9999] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setIsFullscreen(false)}
          >
            <div
              className="w-[94vw] h-[90vh] rounded-2xl border border-[var(--app-border)] bg-[var(--app-bg)] shadow-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--app-border)] bg-[var(--app-surface)]">
                <div className="flex items-center gap-2">
                  <Sparkle size={16} weight="duotone" className="text-indigo-500" />
                  <span className="text-sm font-semibold text-[var(--app-text-primary)]">
                    {title}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setReloadKey((k) => k + 1)}
                    className="p-1.5 rounded-md text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)]"
                    title="Recargar"
                  >
                    <ArrowClockwise size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsFullscreen(false)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)]"
                    title="Salir de pantalla completa"
                  >
                    <ArrowsIn size={14} />
                    <span>Cerrar</span>
                    <X size={13} className="ml-0.5" />
                  </button>
                </div>
              </div>
              <iframe
                key={`fs-${reloadKey}`}
                title={`${title} (pantalla completa)`}
                srcDoc={srcDoc}
                sandbox="allow-scripts allow-forms allow-popups allow-modals"
                className="w-full flex-1 border-0"
              />
            </div>
          </div>,
          document.body
        )}
    </NodeViewWrapper>
  )
}

export const HtmlEmbedBlock = Node.create({
  name: 'htmlEmbed',
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,

  addAttributes() {
    return {
      html: {
        default: DEFAULT_STARTER_HTML,
        parseHTML: (element) => element.getAttribute('data-html') || '',
        renderHTML: (attributes) => ({
          'data-html': attributes.html || ''
        })
      },
      title: {
        default: 'Widget HTML Interactivo',
        parseHTML: (element) => element.getAttribute('data-title') || 'Widget HTML Interactivo',
        renderHTML: (attributes) => ({
          'data-title': attributes.title || 'Widget HTML Interactivo'
        })
      },
      height: {
        default: 'auto',
        parseHTML: (element) => element.getAttribute('data-height') || 'auto',
        renderHTML: (attributes) => ({
          'data-height': attributes.height || 'auto'
        })
      }
    }
  },

  parseHTML() {
    return [
      {
        tag: 'div[data-type="html-embed"]'
      }
    ]
  },

  renderHTML({ HTMLAttributes }) {
    return ['div', mergeAttributes(HTMLAttributes, { 'data-type': 'html-embed' })]
  },

  addNodeView() {
    return ReactNodeViewRenderer(HtmlEmbedNodeView)
  }
})
