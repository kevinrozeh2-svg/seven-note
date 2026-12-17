import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  Robot,
  Plus,
  MagnifyingGlass,
  Copy,
  Check,
  DownloadSimple,
  UploadSimple,
  PushPin,
  Trash,
  PencilSimple,
  ArrowLeft,
  Globe,
  Sparkle,
  BookOpen,
  TerminalWindow,
  Tag,
  X,
} from '@phosphor-icons/react'
import {
  AGENT_ARTIFACT_KINDS,
  AGENT_CATEGORIES,
  createAgentArtifact,
  getStarterTemplate,
  loadAgentArtifacts,
  saveAgentArtifacts,
  slugifyArtifact,
  subscribeAgentArtifacts,
  syncDeleteAgentArtifact,
  syncPullAgentArtifacts,
  syncPushAgentArtifact,
  type AgentArtifact,
  type AgentArtifactKind,
} from '../../lib/agentHub'
import { type TeamMember } from '../../lib/teamAuth'
import { toast } from '../../lib/toast'

export interface AgentHubPageProps {
  currentMember?: TeamMember
  wallpaperHandledByShell?: boolean
}

type KindFilter = 'all' | AgentArtifactKind

function getKindMeta(kind: AgentArtifactKind) {
  return AGENT_ARTIFACT_KINDS.find((k) => k.id === kind) || AGENT_ARTIFACT_KINDS[0]
}

function KindIcon({ kind, size = 16 }: { kind: AgentArtifactKind; size?: number }) {
  if (kind === 'skill') return <Sparkle size={size} weight="duotone" />
  if (kind === 'context') return <BookOpen size={size} weight="duotone" />
  return <TerminalWindow size={size} weight="duotone" />
}

function formatRelativeDate(ts: number): string {
  try {
    return new Intl.DateTimeFormat('es', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(ts))
  } catch {
    return ''
  }
}

export function AgentHubPage({ currentMember, wallpaperHandledByShell }: AgentHubPageProps) {
  const [artifacts, setArtifacts] = useState<AgentArtifact[]>(() => loadAgentArtifacts())
  const [kindFilter, setKindFilter] = useState<KindFilter>('all')
  const [categoryFilter, setCategoryFilter] = useState<string>('Todas')
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [isEditing, setIsEditing] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  // Draft state for editing/creating
  const [draft, setDraft] = useState<AgentArtifact | null>(null)
  const [tagsInput, setTagsInput] = useState('')
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    let active = true
    const pull = async () => {
      const remote = await syncPullAgentArtifacts()
      if (active && remote) {
        setArtifacts(remote)
      }
    }
    pull()
    const unsubscribe = subscribeAgentArtifacts(() => {
      pull()
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  const selectedArtifact = useMemo(
    () => artifacts.find((a) => a.id === selectedId) || null,
    [artifacts, selectedId]
  )

  const filteredArtifacts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return artifacts
      .filter((a) => {
        if (kindFilter !== 'all' && a.kind !== kindFilter) return false
        if (categoryFilter !== 'Todas' && a.category !== categoryFilter) return false
        if (!q) return true
        return (
          a.title.toLowerCase().includes(q) ||
          a.slug.toLowerCase().includes(q) ||
          a.summary.toLowerCase().includes(q) ||
          a.content.toLowerCase().includes(q) ||
          a.agentName.toLowerCase().includes(q) ||
          a.tags.some((t) => t.toLowerCase().includes(q))
        )
      })
      .sort((a, b) => {
        if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1
        return b.updatedAt - a.updatedAt
      })
  }, [artifacts, kindFilter, categoryFilter, search])

  const counts = useMemo(() => {
    return {
      all: artifacts.length,
      skill: artifacts.filter((a) => a.kind === 'skill').length,
      context: artifacts.filter((a) => a.kind === 'context').length,
      prompt: artifacts.filter((a) => a.kind === 'prompt').length,
    }
  }, [artifacts])

  const persistList = (next: AgentArtifact[]) => {
    setArtifacts(next)
    saveAgentArtifacts(next)
  }

  const handleStartCreate = (kind: AgentArtifactKind = 'skill') => {
    const item = createAgentArtifact({
      kind,
      title: kind === 'skill' ? 'Nueva Skill' : kind === 'context' ? 'Nuevo Contexto Público' : 'Nuevo Prompt',
      content: getStarterTemplate(kind),
      agentName: currentMember?.name || 'Agente IA',
      createdBy: currentMember?.name || 'Equipo',
    })
    setDraft(item)
    setTagsInput(item.tags.join(', '))
    setSelectedId(item.id)
    setIsEditing(true)
  }

  const handleStartEdit = (item: AgentArtifact) => {
    setDraft({ ...item })
    setTagsInput(item.tags.join(', '))
    setSelectedId(item.id)
    setIsEditing(true)
  }

  const handleSaveDraft = async () => {
    if (!draft) return
    const title = draft.title.trim() || 'Sin título'
    const now = Date.now()
    const tags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)

    const saved: AgentArtifact = {
      ...draft,
      title,
      slug: slugifyArtifact(draft.slug.trim() || title),
      tags,
      updatedAt: now,
    }

    const exists = artifacts.some((a) => a.id === saved.id)
    const next = exists
      ? artifacts.map((a) => (a.id === saved.id ? saved : a))
      : [saved, ...artifacts]

    persistList(next)
    setSelectedId(saved.id)
    setIsEditing(false)
    setDraft(null)
    toast.success(exists ? 'Cambios guardados y publicados' : 'Publicado para todo el público')
    await syncPushAgentArtifact(saved)
  }

  const handleTogglePin = async (item: AgentArtifact, e?: React.MouseEvent) => {
    e?.stopPropagation()
    const updated: AgentArtifact = { ...item, pinned: !item.pinned, updatedAt: Date.now() }
    const next = artifacts.map((a) => (a.id === item.id ? updated : a))
    persistList(next)
    await syncPushAgentArtifact(updated)
  }

  const handleDelete = async (item: AgentArtifact) => {
    if (!window.confirm(`¿Eliminar "${item.title}" del Hub de Agentes?`)) return
    const next = artifacts.filter((a) => a.id !== item.id)
    persistList(next)
    if (selectedId === item.id) {
      setSelectedId(null)
      setIsEditing(false)
      setDraft(null)
    }
    toast.success('Elemento eliminado')
    await syncDeleteAgentArtifact(item.id)
  }

  const handleCopy = async (item: AgentArtifact, e?: React.MouseEvent) => {
    e?.stopPropagation()
    try {
      await navigator.clipboard.writeText(item.content)
      setCopiedId(item.id)
      toast.success('Contenido copiado al portapapeles')
      window.setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1800)
    } catch {
      toast.error('No se pudo copiar al portapapeles')
    }
  }

  const handleDownload = (item: AgentArtifact) => {
    const filename = item.kind === 'skill' ? `${item.slug || 'SKILL'}.md` : `${item.slug || 'context'}.md`
    const blob = new Blob([item.content], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleImportMarkdown = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const content = String(reader.result || '')
      const baseName = file.name.replace(/\.(md|markdown|txt)$/i, '')
      const isSkill = /skill/i.test(file.name) || /^---\s*\nname:/m.test(content)
      const item = createAgentArtifact({
        kind: isSkill ? 'skill' : 'context',
        title: baseName,
        slug: slugifyArtifact(baseName),
        content,
        agentName: currentMember?.name || 'Agente IA',
        createdBy: currentMember?.name || 'Equipo',
      })
      setDraft(item)
      setTagsInput('')
      setSelectedId(item.id)
      setIsEditing(true)
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  // Detail / Editor View
  if (isEditing && draft) {
    return (
      <div
        className={`h-full w-full overflow-y-auto ${
          wallpaperHandledByShell ? 'bg-transparent' : 'bg-[var(--app-bg)]'
        } text-[var(--app-text-primary)]`}
      >
        <div className="max-w-4xl mx-auto px-6 py-8">
          <div className="flex items-center justify-between gap-4 mb-6">
            <button
              type="button"
              onClick={() => {
                setIsEditing(false)
                setDraft(null)
                if (!artifacts.some((a) => a.id === selectedId)) setSelectedId(null)
              }}
              className="inline-flex items-center gap-2 text-sm text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] transition cursor-pointer"
            >
              <ArrowLeft size={16} />
              Volver
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveDraft}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white transition cursor-pointer"
              >
                <Check size={16} weight="bold" />
                Guardar y publicar
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-bg-secondary)]/90 backdrop-blur-md p-6 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[var(--app-text-muted)] mb-1.5">Tipo</label>
                <div className="flex gap-1.5">
                  {AGENT_ARTIFACT_KINDS.map((k) => (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() => setDraft({ ...draft, kind: k.id })}
                      className={`flex-1 py-2 px-2.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                        draft.kind === k.id
                          ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                          : 'border-[var(--app-border)] text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                      }`}
                    >
                      {k.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--app-text-muted)] mb-1.5">Categoría</label>
                <select
                  value={draft.category}
                  onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                  className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-sm text-[var(--app-text-primary)] focus:outline-none focus:border-[var(--app-accent)]"
                >
                  {AGENT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--app-text-muted)] mb-1.5">
                  Agente / Autor
                </label>
                <input
                  type="text"
                  value={draft.agentName}
                  onChange={(e) => setDraft({ ...draft, agentName: e.target.value })}
                  placeholder="Ej. Antigravity, Claude, Equipo"
                  className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-sm text-[var(--app-text-primary)] focus:outline-none focus:border-[var(--app-accent)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[var(--app-text-muted)] mb-1.5">Título</label>
                <input
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  placeholder="Ej. Guía de estilo Seven Note / Skill de despliegue"
                  className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-sm font-medium text-[var(--app-text-primary)] focus:outline-none focus:border-[var(--app-accent)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--app-text-muted)] mb-1.5">
                  Slug / Versión
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={draft.slug}
                    onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
                    placeholder="slug-corto"
                    className="w-2/3 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-xs font-mono text-[var(--app-text-primary)] focus:outline-none focus:border-[var(--app-accent)]"
                  />
                  <input
                    type="text"
                    value={draft.version}
                    onChange={(e) => setDraft({ ...draft, version: e.target.value })}
                    placeholder="1.0.0"
                    className="w-1/3 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-2.5 py-2 text-xs font-mono text-[var(--app-text-primary)] focus:outline-none focus:border-[var(--app-accent)]"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[var(--app-text-muted)] mb-1.5">
                  Resumen corto (cuándo usarlo)
                </label>
                <input
                  type="text"
                  value={draft.summary}
                  onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
                  placeholder="Breve descripción para que agentes y personas sepan cuándo cargarlo"
                  className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-sm text-[var(--app-text-primary)] focus:outline-none focus:border-[var(--app-accent)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--app-text-muted)] mb-1.5">
                  Etiquetas (separadas por coma)
                </label>
                <input
                  type="text"
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder="react, marca, mcp, onboarding"
                  className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 py-2 text-sm text-[var(--app-text-primary)] focus:outline-none focus:border-[var(--app-accent)]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-[var(--app-text-muted)]">
                  Contenido (Markdown / SKILL.md / Contexto)
                </label>
                <span className="text-[11px] text-[var(--app-text-muted)]">
                  Visible para todo el público y agentes vía MCP
                </span>
              </div>
              <textarea
                value={draft.content}
                onChange={(e) => setDraft({ ...draft, content: e.target.value })}
                rows={18}
                placeholder="Pega aquí el contenido de la skill o el contexto específico..."
                className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] p-4 text-sm font-mono leading-relaxed text-[var(--app-text-primary)] focus:outline-none focus:border-[var(--app-accent)] resize-y"
              />
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Reader View
  if (selectedArtifact) {
    const kindMeta = getKindMeta(selectedArtifact.kind)
    return (
      <div
        className={`h-full w-full overflow-y-auto ${
          wallpaperHandledByShell ? 'bg-transparent' : 'bg-[var(--app-bg)]'
        } text-[var(--app-text-primary)]`}
      >
        <div className="max-w-4xl mx-auto px-6 py-8">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="inline-flex items-center gap-2 text-sm text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] transition cursor-pointer"
            >
              <ArrowLeft size={16} />
              Todos los recursos
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={(e) => handleCopy(selectedArtifact, e)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--app-border)] bg-[var(--app-bg-secondary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
              >
                {copiedId === selectedArtifact.id ? <Check size={14} /> : <Copy size={14} />}
                {copiedId === selectedArtifact.id ? 'Copiado' : 'Copiar'}
              </button>
              <button
                type="button"
                onClick={() => handleDownload(selectedArtifact)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--app-border)] bg-[var(--app-bg-secondary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
              >
                <DownloadSimple size={14} />
                Descargar .md
              </button>
              <button
                type="button"
                onClick={() => handleTogglePin(selectedArtifact)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                  selectedArtifact.pinned
                    ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                    : 'border-[var(--app-border)] bg-[var(--app-bg-secondary)] hover:bg-[var(--app-hover)]'
                }`}
              >
                <PushPin size={14} weight={selectedArtifact.pinned ? 'fill' : 'regular'} />
                {selectedArtifact.pinned ? 'Fijado' : 'Fijar'}
              </button>
              <button
                type="button"
                onClick={() => handleStartEdit(selectedArtifact)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white transition cursor-pointer"
              >
                <PencilSimple size={14} />
                Editar
              </button>
              <button
                type="button"
                onClick={() => handleDelete(selectedArtifact)}
                aria-label="Eliminar"
                className="p-1.5 rounded-lg border border-[var(--app-border)] text-[var(--app-text-muted)] hover:text-rose-500 hover:border-rose-500/40 transition cursor-pointer"
              >
                <Trash size={15} />
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-bg-secondary)]/90 backdrop-blur-md p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium"
                style={{
                  backgroundColor: `${kindMeta.badgeColor}20`,
                  color: kindMeta.badgeColor,
                }}
              >
                <KindIcon kind={selectedArtifact.kind} size={13} />
                {kindMeta.label}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs bg-[var(--app-hover)] text-[var(--app-text-secondary)]">
                <Globe size={12} />
                Público
              </span>
              <span className="px-2.5 py-1 rounded-full text-xs bg-[var(--app-hover)] text-[var(--app-text-muted)]">
                {selectedArtifact.category}
              </span>
              <span className="text-xs font-mono text-[var(--app-text-muted)]">
                v{selectedArtifact.version}
              </span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight mb-1">{selectedArtifact.title}</h1>
            <p className="text-xs font-mono text-[var(--app-text-muted)] mb-3">
              @{selectedArtifact.slug} · Por {selectedArtifact.agentName} · Actualizado {formatRelativeDate(selectedArtifact.updatedAt)}
            </p>
            {selectedArtifact.summary && (
              <p className="text-sm text-[var(--app-text-secondary)] mb-4">{selectedArtifact.summary}</p>
            )}

            {selectedArtifact.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-6">
                {selectedArtifact.tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs bg-[var(--app-bg)] border border-[var(--app-border)] text-[var(--app-text-muted)]"
                  >
                    <Tag size={11} />
                    {tag}
                  </span>
                ))}
              </div>
            )}

            <div className="rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] p-5 overflow-x-auto">
              <pre className="text-sm font-mono whitespace-pre-wrap break-words leading-relaxed text-[var(--app-text-primary)]">
                {selectedArtifact.content || '(Sin contenido)'}
              </pre>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Main Hub Grid View
  return (
    <div
      className={`h-full w-full overflow-y-auto ${
        wallpaperHandledByShell ? 'bg-transparent' : 'bg-[var(--app-bg)]'
      } text-[var(--app-text-primary)]`}
    >
      <div className="max-w-6xl mx-auto px-6 py-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <div className="flex items-center gap-2.5 mb-1">
              <div className="w-9 h-9 rounded-lg flex items-center justify-center bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                <Robot size={22} weight="duotone" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight">Agentes · Skills y Contextos</h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-500">
                <Globe size={12} />
                Público
              </span>
            </div>
            <p className="text-sm text-[var(--app-text-muted)]">
              Espacio abierto para que agentes de IA y el equipo dejen skills (SKILL.md), contextos específicos y prompts listos para todo el público.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".md,.markdown,.txt"
              onChange={handleImportMarkdown}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border border-[var(--app-border)] bg-[var(--app-bg-secondary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
            >
              <UploadSimple size={16} />
              Importar .md
            </button>
            <button
              type="button"
              onClick={() => handleStartCreate(kindFilter === 'context' ? 'context' : kindFilter === 'prompt' ? 'prompt' : 'skill')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white transition cursor-pointer"
            >
              <Plus size={16} weight="bold" />
              Nuevo
            </button>
          </div>
        </div>

        {/* Filters & Search */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-4">
          <div className="inline-flex items-center p-1 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg-secondary)]/90 self-start">
            {(
              [
                { id: 'all', label: 'Todos', count: counts.all },
                { id: 'skill', label: 'Skills', count: counts.skill },
                { id: 'context', label: 'Contextos', count: counts.context },
                { id: 'prompt', label: 'Prompts', count: counts.prompt },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setKindFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition cursor-pointer flex items-center gap-1.5 ${
                  kindFilter === tab.id
                    ? 'bg-[var(--app-active)] text-[var(--app-text-primary)] shadow-sm'
                    : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                }`}
              >
                {tab.label}
                <span className="text-[11px] opacity-70 tabular-nums">{tab.count}</span>
              </button>
            ))}
          </div>

          <div className="relative flex-1 max-w-sm">
            <MagnifyingGlass
              size={15}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--app-text-muted)]"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar skills, contextos, tags o agentes..."
              className="w-full pl-9 pr-8 py-2 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg-secondary)]/90 text-sm text-[var(--app-text-primary)] placeholder:text-[var(--app-text-muted)] focus:outline-none focus:border-[var(--app-accent)]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] cursor-pointer"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-1.5 mb-6">
          {['Todas', ...AGENT_CATEGORIES].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-2.5 py-1 rounded-full text-xs transition cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-[var(--app-accent)] text-white font-medium'
                  : 'bg-[var(--app-bg-secondary)]/80 border border-[var(--app-border)] text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Content Grid or Empty State */}
        {filteredArtifacts.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--app-border)] bg-[var(--app-bg-secondary)]/60 p-12 text-center">
            <div className="w-12 h-12 rounded-xl bg-[var(--app-accent-soft)] text-[var(--app-accent)] flex items-center justify-center mx-auto mb-3">
              <Robot size={26} weight="duotone" />
            </div>
            <h2 className="text-base font-semibold mb-1">
              {artifacts.length === 0
                ? 'Aún no hay skills ni contextos publicados'
                : 'No hay resultados con esos filtros'}
            </h2>
            <p className="text-sm text-[var(--app-text-muted)] max-w-md mx-auto mb-5">
              {artifacts.length === 0
                ? 'Crea la primera skill o contexto específico para que cualquier persona o agente conectado vía MCP pueda consultarlo.'
                : 'Prueba limpiando la búsqueda o cambiando la categoría.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => handleStartCreate('skill')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white transition cursor-pointer"
              >
                <Sparkle size={16} />
                Crear Skill
              </button>
              <button
                type="button"
                onClick={() => handleStartCreate('context')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium border border-[var(--app-border)] bg-[var(--app-bg-secondary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
              >
                <BookOpen size={16} />
                Crear Contexto Público
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredArtifacts.map((item) => {
              const kindMeta = getKindMeta(item.kind)
              return (
                <div
                  key={item.id}
                  onClick={() => setSelectedId(item.id)}
                  className="group rounded-xl border border-[var(--app-border)] bg-[var(--app-bg-secondary)]/90 backdrop-blur-md p-4 flex flex-col justify-between gap-3 hover:border-[var(--app-accent)]/60 transition cursor-pointer"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <span
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium"
                        style={{
                          backgroundColor: `${kindMeta.badgeColor}20`,
                          color: kindMeta.badgeColor,
                        }}
                      >
                        <KindIcon kind={item.kind} size={12} />
                        {kindMeta.label}
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => handleTogglePin(item, e)}
                          title={item.pinned ? 'Quitar fijado' : 'Fijar arriba'}
                          className={`p-1 rounded-md transition cursor-pointer ${
                            item.pinned
                              ? 'text-[var(--app-accent)]'
                              : 'text-[var(--app-text-muted)] opacity-0 group-hover:opacity-100 hover:bg-[var(--app-hover)]'
                          }`}
                        >
                          <PushPin size={14} weight={item.pinned ? 'fill' : 'regular'} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleCopy(item, e)}
                          title="Copiar contenido"
                          className="p-1 rounded-md text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
                        >
                          {copiedId === item.id ? <Check size={14} /> : <Copy size={14} />}
                        </button>
                      </div>
                    </div>

                    <h3 className="text-sm font-semibold leading-snug mb-1 group-hover:text-[var(--app-accent)] transition">
                      {item.title}
                    </h3>
                    <p className="text-[11px] font-mono text-[var(--app-text-muted)] mb-2">
                      @{item.slug}
                    </p>
                    <p className="text-xs text-[var(--app-text-secondary)] line-clamp-2">
                      {item.summary || item.content.slice(0, 120) || 'Sin descripción'}
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-[var(--app-border)]/70 flex items-center justify-between gap-2 text-[11px] text-[var(--app-text-muted)]">
                    <span className="truncate">{item.agentName}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <span>{item.category}</span>
                      <span className="font-mono">v{item.version}</span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
