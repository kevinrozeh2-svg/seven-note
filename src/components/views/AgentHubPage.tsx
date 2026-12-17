import React, { useEffect, useMemo, useState } from 'react'
import {
  Plus,
  Copy,
  Check,
  DownloadSimple,
  Trash,
  PencilSimple,
  ArrowLeft,
} from '@phosphor-icons/react'
import {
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
} from '../../lib/agentHub'
import { type TeamMember } from '../../lib/teamAuth'
import { toast } from '../../lib/toast'

export interface AgentHubPageProps {
  currentMember?: TeamMember
  wallpaperHandledByShell?: boolean
}

type SliderTab = 'skill' | 'context'

/** Animated cute geometric bot cluster (transparent background) */
function AgentBotsCluster({ className = '' }: { className?: string }) {
  return (
    <div className={`relative ${className}`}>
      <style>{`
        @keyframes snBotFloatA {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          50% { transform: translateY(-7px) rotate(2deg); }
        }
        @keyframes snBotFloatB {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          50% { transform: translateY(-9px) rotate(-2.5deg); }
        }
        @keyframes snBotFloatC {
          0%, 100% { transform: translateY(0px) scale(1); }
          50% { transform: translateY(-6px) scale(1.03); }
        }
        @keyframes snBotBlink {
          0%, 44%, 48%, 100% { transform: scaleY(1); }
          46% { transform: scaleY(0.12); }
        }
        .sn-bot-a { animation: snBotFloatA 3.2s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
        .sn-bot-b { animation: snBotFloatB 3.6s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
        .sn-bot-c { animation: snBotFloatC 2.9s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
        .sn-bot-eyes { animation: snBotBlink 4.6s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
      `}</style>
      <svg
        viewBox="0 0 420 185"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-auto overflow-visible"
        aria-hidden="true"
      >
        {/* Black circle bot (top-left) */}
        <g transform="translate(88, 70)">
          <g className="sn-bot-b" style={{ animationDelay: '-0.4s' }}>
            <circle cx="0" cy="0" r="35" fill="#111113" stroke="rgba(255,255,255,0.14)" strokeWidth="1.5" />
            <g className="sn-bot-eyes" style={{ animationDelay: '-1.2s' }}>
              <ellipse cx="6" cy="-11" rx="4.2" ry="10.5" transform="rotate(-24 6 -11)" fill="#FFFFFF" />
              <ellipse cx="22" cy="-16" rx="3.4" ry="8.5" transform="rotate(-24 22 -16)" fill="#FFFFFF" />
            </g>
          </g>
        </g>

        {/* Purple tilted square bot (top-center) */}
        <g transform="translate(238, 46)">
          <g className="sn-bot-a" style={{ animationDelay: '-1.1s' }}>
            <g transform="rotate(-32)">
              <rect x="-28" y="-28" width="56" height="56" rx="14" fill="#8B5CF6" />
              <g className="sn-bot-eyes" style={{ animationDelay: '-2.5s' }}>
                <ellipse cx="-11" cy="8" rx="3.8" ry="8.2" fill="#FFFFFF" />
                <ellipse cx="3" cy="8" rx="3.8" ry="8.2" fill="#FFFFFF" />
              </g>
            </g>
          </g>
        </g>

        {/* Teal rounded square bot (mid-center) */}
        <g transform="translate(174, 78)">
          <g className="sn-bot-c" style={{ animationDelay: '-0.8s' }}>
            <g transform="rotate(8)">
              <rect x="-32" y="-32" width="64" height="64" rx="18" fill="#00B5A0" />
              <g className="sn-bot-eyes" style={{ animationDelay: '-0.3s' }}>
                <rect x="-12" y="-10" width="9" height="22" rx="4.5" fill="#FFFFFF" />
                <rect x="6" y="-8" width="9" height="22" rx="4.5" fill="#FFFFFF" />
              </g>
            </g>
          </g>
        </g>

        {/* Blue tilted square bot (mid-right) */}
        <g transform="translate(294, 92)">
          <g className="sn-bot-b" style={{ animationDelay: '-1.7s' }}>
            <g transform="rotate(18)">
              <rect x="-30" y="-30" width="60" height="60" rx="14" fill="#007BFF" />
              <g className="sn-bot-eyes" style={{ animationDelay: '-3.1s' }}>
                <ellipse cx="-14" cy="0" rx="7.5" ry="9" fill="#FFFFFF" />
                <ellipse cx="4" cy="-3" rx="9" ry="7.5" fill="#FFFFFF" />
              </g>
            </g>
          </g>
        </g>

        {/* Orange circle bot (bottom-left) */}
        <g transform="translate(50, 132)">
          <g className="sn-bot-a" style={{ animationDelay: '-0.2s' }}>
            <circle cx="0" cy="0" r="37" fill="#FF5A00" />
            <g className="sn-bot-eyes" style={{ animationDelay: '-1.9s' }}>
              <rect x="-18" y="-22" width="7.5" height="20" rx="3.75" transform="rotate(28 -14 -12)" fill="#FFFFFF" />
              <rect x="-1" y="-22" width="7.5" height="20" rx="3.75" transform="rotate(-22 3 -12)" fill="#FFFFFF" />
            </g>
          </g>
        </g>

        {/* Yellow/amber cloud bot (bottom-mid-left) */}
        <g transform="translate(132, 132)">
          <g className="sn-bot-c" style={{ animationDelay: '-1.5s' }}>
            <path
              d="M-24 22 C-38 22 -44 8 -36 -3 C-32 -9 -26 -11 -22 -11 C-21 -24 -10 -33 3 -31 C13 -30 20 -22 22 -14 C32 -14 39 -6 37 4 C43 11 40 24 28 28 C21 31 15 29 11 27 C4 33 -10 33 -17 25 C-19 24 -22 22 -24 22 Z"
              fill="#FF9F00"
            />
            <g className="sn-bot-eyes" style={{ animationDelay: '-0.7s' }}>
              <rect x="-12" y="-4" width="8.5" height="22" rx="4.25" transform="rotate(10 -8 7)" fill="#FFFFFF" />
              <rect x="5" y="-1" width="8.5" height="22" rx="4.25" transform="rotate(10 9 10)" fill="#FFFFFF" />
            </g>
          </g>
        </g>

        {/* Pink triangle bot (bottom-center) */}
        <g transform="translate(226, 128)">
          <g className="sn-bot-b" style={{ animationDelay: '-0.9s' }}>
            <path
              d="M-6 -40 C-1 -48 8 -48 13 -40 L43 16 C48 25 43 36 33 38 C12 42 -11 42 -32 38 C-42 36 -47 25 -42 16 Z"
              fill="#FF2E93"
            />
            <g className="sn-bot-eyes" style={{ animationDelay: '-2.2s' }}>
              <ellipse cx="-2" cy="-14" rx="4.2" ry="9" transform="rotate(-10 -2 -14)" fill="#FFFFFF" />
              <ellipse cx="14" cy="-13" rx="3.8" ry="8.5" transform="rotate(-10 14 -13)" fill="#FFFFFF" />
            </g>
          </g>
        </g>

        {/* Gray droplet bot (bottom-mid-right) */}
        <g transform="translate(294, 144)">
          <g className="sn-bot-c" style={{ animationDelay: '-2.1s' }}>
            <path
              d="M-12 -22 C-12 -22 10 -15 16 -2 C22 10 14 24 1 25 C-12 26 -21 15 -19 2 C-18 -8 -12 -22 -12 -22 Z"
              fill="#71717A"
            />
            <circle cx="-10" cy="8" r="5" fill="#FFFFFF" />
            <circle cx="-1" cy="2" r="2.8" fill="#FFFFFF" />
          </g>
        </g>

        {/* Brown circle bot (bottom-right) */}
        <g transform="translate(362, 128)">
          <g className="sn-bot-a" style={{ animationDelay: '-1.3s' }}>
            <circle cx="0" cy="0" r="37" fill="#8C6239" />
            <g className="sn-bot-eyes" style={{ animationDelay: '-3.5s' }}>
              <rect x="-8" y="-18" width="11" height="28" rx="5.5" transform="rotate(-24 -2 -4)" fill="#FFFFFF" />
              <rect x="12" y="-26" width="10" height="26" rx="5" transform="rotate(-24 17 -13)" fill="#FFFFFF" />
            </g>
          </g>
        </g>
      </svg>
    </div>
  )
}

export function AgentHubPage({ currentMember, wallpaperHandledByShell }: AgentHubPageProps) {
  const [artifacts, setArtifacts] = useState<AgentArtifact[]>(() => loadAgentArtifacts())
  const [activeTab, setActiveTab] = useState<SliderTab>('skill')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [isEditing, setIsEditing] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [draft, setDraft] = useState<AgentArtifact | null>(null)

  useEffect(() => {
    let active = true
    const pull = async () => {
      const remote = await syncPullAgentArtifacts()
      if (active && remote) setArtifacts(remote)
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

  const visibleArtifacts = useMemo(() => {
    return artifacts
      .filter((a) => (activeTab === 'skill' ? a.kind === 'skill' : a.kind === 'context' || a.kind === 'prompt'))
      .sort((a, b) => {
        if (Boolean(b.pinned) !== Boolean(a.pinned)) return b.pinned ? 1 : -1
        return b.updatedAt - a.updatedAt
      })
  }, [artifacts, activeTab])

  const persistList = (next: AgentArtifact[]) => {
    setArtifacts(next)
    saveAgentArtifacts(next)
  }

  const handleStartCreate = (kind: SliderTab) => {
    const item = createAgentArtifact({
      kind,
      title: kind === 'skill' ? 'Nueva Skill' : 'Nuevo Contexto',
      content: getStarterTemplate(kind),
      agentName: currentMember?.name || 'Agente IA',
      createdBy: currentMember?.name || 'Equipo',
    })
    setDraft(item)
    setSelectedId(item.id)
    setIsEditing(true)
  }

  const handleStartEdit = (item: AgentArtifact) => {
    setDraft({ ...item })
    setSelectedId(item.id)
    setIsEditing(true)
  }

  const handleSaveDraft = async () => {
    if (!draft) return
    const title = draft.title.trim() || 'Sin título'
    const now = Date.now()
    const saved: AgentArtifact = {
      ...draft,
      title,
      slug: slugifyArtifact(draft.slug.trim() || title),
      updatedAt: now,
    }
    const exists = artifacts.some((a) => a.id === saved.id)
    const next = exists ? artifacts.map((a) => (a.id === saved.id ? saved : a)) : [saved, ...artifacts]
    persistList(next)
    setSelectedId(saved.id)
    setIsEditing(false)
    setDraft(null)
    toast.success(exists ? 'Guardado' : 'Publicado')
    await syncPushAgentArtifact(saved)
  }

  const handleDelete = async (item: AgentArtifact) => {
    if (!window.confirm(`¿Eliminar "${item.title}"?`)) return
    const next = artifacts.filter((a) => a.id !== item.id)
    persistList(next)
    if (selectedId === item.id) {
      setSelectedId(null)
      setIsEditing(false)
      setDraft(null)
    }
    toast.success('Eliminado')
    await syncDeleteAgentArtifact(item.id)
  }

  const handleCopy = async (item: AgentArtifact, e?: React.MouseEvent) => {
    e?.stopPropagation()
    try {
      await navigator.clipboard.writeText(item.content)
      setCopiedId(item.id)
      toast.success('Copiado')
      window.setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1600)
    } catch {
      toast.error('No se pudo copiar')
    }
  }

  const handleDownload = (item: AgentArtifact) => {
    const filename = `${item.slug || item.kind}.md`
    const blob = new Blob([item.content], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }

  const bgClass = wallpaperHandledByShell
    ? 'bg-black/45 backdrop-blur-[2px]'
    : 'bg-[var(--app-bg)]'

  // Editor View
  if (isEditing && draft) {
    return (
      <div className={`h-full w-full overflow-y-auto ${bgClass} text-[var(--app-text-primary)]`}>
        <div className="max-w-3xl mx-auto px-5 py-6 space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                setIsEditing(false)
                setDraft(null)
                if (!artifacts.some((a) => a.id === selectedId)) setSelectedId(null)
              }}
              className="inline-flex items-center gap-1.5 text-xs text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] cursor-pointer"
            >
              <ArrowLeft size={14} />
              Volver
            </button>
            <button
              type="button"
              onClick={handleSaveDraft}
              className="h-8 px-3.5 rounded-full text-xs font-medium bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Check size={14} weight="bold" />
              Guardar
            </button>
          </div>

          <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-bg-secondary)]/90 backdrop-blur-md p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                placeholder="Título..."
                className="h-9 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs font-medium text-[var(--app-text-primary)] focus:outline-none focus:border-[var(--app-accent)]"
              />
              <input
                type="text"
                value={draft.agentName}
                onChange={(e) => setDraft({ ...draft, agentName: e.target.value })}
                placeholder="Agente / Autor..."
                className="h-9 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs text-[var(--app-text-primary)] focus:outline-none focus:border-[var(--app-accent)]"
              />
            </div>
            <input
              type="text"
              value={draft.summary}
              onChange={(e) => setDraft({ ...draft, summary: e.target.value })}
              placeholder="Resumen corto..."
              className="w-full h-9 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] px-3 text-xs text-[var(--app-text-primary)] focus:outline-none focus:border-[var(--app-accent)]"
            />
            <textarea
              value={draft.content}
              onChange={(e) => setDraft({ ...draft, content: e.target.value })}
              rows={16}
              placeholder="Contenido en Markdown..."
              className="w-full rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] p-3.5 text-xs font-mono leading-relaxed text-[var(--app-text-primary)] focus:outline-none focus:border-[var(--app-accent)] resize-y"
            />
          </div>
        </div>
      </div>
    )
  }

  // Reader View
  if (selectedArtifact) {
    return (
      <div className={`h-full w-full overflow-y-auto ${bgClass} text-[var(--app-text-primary)]`}>
        <div className="max-w-3xl mx-auto px-5 py-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              className="inline-flex items-center gap-1.5 text-xs text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] cursor-pointer"
            >
              <ArrowLeft size={14} />
              Volver
            </button>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={(e) => handleCopy(selectedArtifact, e)}
                className="h-7 px-2.5 rounded-full text-xs border border-[var(--app-border)] bg-[var(--app-bg-secondary)]/90 hover:bg-[var(--app-hover)] inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedId === selectedArtifact.id ? <Check size={13} /> : <Copy size={13} />}
                {copiedId === selectedArtifact.id ? 'Copiado' : 'Copiar'}
              </button>
              <button
                type="button"
                onClick={() => handleDownload(selectedArtifact)}
                className="h-7 px-2.5 rounded-full text-xs border border-[var(--app-border)] bg-[var(--app-bg-secondary)]/90 hover:bg-[var(--app-hover)] inline-flex items-center gap-1 cursor-pointer"
              >
                <DownloadSimple size={13} />
                .md
              </button>
              <button
                type="button"
                onClick={() => handleStartEdit(selectedArtifact)}
                className="h-7 px-3 rounded-full text-xs bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <PencilSimple size={13} />
                Editar
              </button>
              <button
                type="button"
                onClick={() => handleDelete(selectedArtifact)}
                aria-label="Eliminar"
                className="h-7 w-7 rounded-full border border-[var(--app-border)] text-[var(--app-text-muted)] hover:text-rose-500 inline-flex items-center justify-center cursor-pointer"
              >
                <Trash size={13} />
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--app-border)] bg-[var(--app-bg-secondary)]/90 backdrop-blur-md p-5">
            <h1 className="text-lg font-semibold mb-0.5">{selectedArtifact.title}</h1>
            <p className="text-[11px] font-mono text-[var(--app-text-muted)] mb-3">
              @{selectedArtifact.slug} · {selectedArtifact.agentName}
            </p>
            <div className="rounded-lg border border-[var(--app-border)] bg-[var(--app-bg)] p-4 overflow-x-auto">
              <pre className="text-xs font-mono whitespace-pre-wrap break-words leading-relaxed">
                {selectedArtifact.content || '(Sin contenido)'}
              </pre>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Minimal View: Animated Bots + Skills/Contextos Slider + Clean Cards
  return (
    <div className={`h-full w-full overflow-y-auto ${bgClass} text-[var(--app-text-primary)]`}>
      <div className="max-w-4xl mx-auto px-5 py-10 flex flex-col items-center gap-6">
        {/* Animated Bots Cluster */}
        <AgentBotsCluster className="w-60 sm:w-72 drop-shadow-[0_14px_30px_rgba(0,0,0,0.45)] select-none" />

        {/* Simple Sliding Switch: Skills | Contextos */}
        <div className="relative inline-grid grid-cols-2 p-1 rounded-full border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)]/85 backdrop-blur-xl shadow-lg w-60 select-none">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full bg-[var(--app-accent)] shadow-sm transition-transform duration-300 ease-out"
            style={{
              transform: activeTab === 'skill' ? 'translateX(0%)' : 'translateX(100%)',
            }}
          />
          <button
            type="button"
            onClick={() => setActiveTab('skill')}
            className={`relative z-10 h-8 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'skill'
                ? 'text-white'
                : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
            }`}
          >
            Skills
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('context')}
            className={`relative z-10 h-8 rounded-full text-xs font-medium transition-colors cursor-pointer ${
              activeTab === 'context'
                ? 'text-white'
                : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
            }`}
          >
            Contextos
          </button>
        </div>

        {/* Items Grid */}
        {visibleArtifacts.length > 0 ? (
          <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
            {visibleArtifacts.map((item) => (
              <div
                key={item.id}
                onClick={() => setSelectedId(item.id)}
                className="group rounded-xl border border-[var(--app-border)] bg-[var(--app-bg-secondary)]/85 backdrop-blur-md p-3.5 flex flex-col justify-between gap-2 hover:border-[var(--app-accent)]/60 transition cursor-pointer"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold leading-snug group-hover:text-[var(--app-accent)] transition">
                      {item.title}
                    </h3>
                    <button
                      type="button"
                      onClick={(e) => handleCopy(item, e)}
                      title="Copiar"
                      className="p-1 rounded-md text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition cursor-pointer shrink-0"
                    >
                      {copiedId === item.id ? <Check size={13} /> : <Copy size={13} />}
                    </button>
                  </div>
                  <p className="text-xs text-[var(--app-text-secondary)] line-clamp-2 mt-1">
                    {item.summary || item.content.slice(0, 100) || 'Sin descripción'}
                  </p>
                </div>
                <div className="pt-2 border-t border-[var(--app-border)]/60 flex items-center justify-between text-[11px] text-[var(--app-text-muted)]">
                  <span className="truncate">{item.agentName}</span>
                  <span className="font-mono">@{item.slug}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => handleStartCreate(activeTab)}
            className="mt-2 h-8 px-3.5 rounded-full border border-[var(--app-border)] bg-[var(--app-bg-secondary)]/70 hover:bg-[var(--app-hover)] text-xs text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Plus size={13} weight="bold" />
            <span>{activeTab === 'skill' ? 'Añadir skill' : 'Añadir contexto'}</span>
          </button>
        )}
      </div>
    </div>
  )
}
