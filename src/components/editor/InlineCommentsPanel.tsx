import React, { useMemo, useState } from 'react'
import {
  ChatText,
  CheckCircle,
  ArrowCounterClockwise,
  Trash,
  PaperPlaneRight,
  X,
  At
} from '@phosphor-icons/react'
import type { InlineCommentThread } from '../../db'
import { TEAM_MEMBERS, getCurrentMember } from '../../lib/teamAuth'

interface InlineCommentsPanelProps {
  threads: InlineCommentThread[]
  activeThreadId: string | null
  pendingQuote: string | null
  readOnly?: boolean
  onSelectThread: (threadId: string) => void
  onCreateThread: (quote: string, body: string, mentions: string[]) => void
  onCancelPending: () => void
  onReplyThread: (threadId: string, body: string, mentions: string[]) => void
  onToggleResolve: (threadId: string) => void
  onDeleteThread: (threadId: string) => void
  onClose: () => void
}

function extractMentionedMembers(text: string): string[] {
  const found = new Set<string>()
  const matches = text.matchAll(/@([a-zA-ZÀ-ÿ0-9._-]+)/g)
  for (const m of matches) {
    const token = (m[1] || '').toLowerCase()
    const member = TEAM_MEMBERS.find(
      (tm) =>
        tm.id.toLowerCase() === token ||
        tm.name.toLowerCase() === token ||
        tm.fullName.toLowerCase().startsWith(token)
    )
    if (member) found.add(member.id)
  }
  return Array.from(found)
}

function formatShortDate(ts: number): string {
  return new Date(ts).toLocaleString('es-ES', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export const InlineCommentsPanel: React.FC<InlineCommentsPanelProps> = ({
  threads,
  activeThreadId,
  pendingQuote,
  readOnly = false,
  onSelectThread,
  onCreateThread,
  onCancelPending,
  onReplyThread,
  onToggleResolve,
  onDeleteThread,
  onClose
}) => {
  const [filter, setFilter] = useState<'open' | 'resolved' | 'all'>('open')
  const [newBody, setNewBody] = useState('')
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({})
  const currentMember = getCurrentMember()

  const openCount = useMemo(() => threads.filter((t) => !t.resolved).length, [threads])
  const resolvedCount = useMemo(() => threads.filter((t) => t.resolved).length, [threads])

  const visibleThreads = useMemo(() => {
    const filtered = threads.filter((t) => {
      if (filter === 'open') return !t.resolved
      if (filter === 'resolved') return t.resolved
      return true
    })
    return [...filtered].sort((a, b) => b.updatedAt - a.updatedAt)
  }, [threads, filter])

  const handleSubmitNew = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = newBody.trim()
    if (!clean || pendingQuote === null) return
    onCreateThread(pendingQuote, clean, extractMentionedMembers(clean))
    setNewBody('')
  }

  const handleSubmitReply = (e: React.FormEvent, threadId: string) => {
    e.preventDefault()
    const clean = (replyDrafts[threadId] || '').trim()
    if (!clean) return
    onReplyThread(threadId, clean, extractMentionedMembers(clean))
    setReplyDrafts((prev) => ({ ...prev, [threadId]: '' }))
  }

  const insertMentionIntoNew = (name: string) => {
    setNewBody((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}@${name} `)
  }

  return (
    <aside
      aria-label="Comentarios inline del documento"
      className="w-full sm:w-80 shrink-0 rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-bg-secondary)]/95 flex flex-col max-h-[75vh] overflow-hidden text-xs"
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-[var(--app-border)] flex items-center justify-between gap-2 bg-[var(--app-bg-tertiary)]/60">
        <div className="flex items-center gap-2">
          <ChatText size={15} weight="duotone" className="text-[var(--app-accent)]" />
          <span className="font-semibold text-[var(--app-text-primary)]">Comentarios</span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[var(--app-bg-primary)] text-[var(--app-text-muted)]">
            {openCount}
          </span>
        </div>
        <button
          type="button"
          aria-label="Cerrar panel de comentarios"
          onClick={onClose}
          className="p-1 rounded-md text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="px-3 py-1.5 border-b border-[var(--app-border)] flex items-center gap-1">
        {(
          [
            { id: 'open', label: `Abiertos (${openCount})` },
            { id: 'resolved', label: `Resueltos (${resolvedCount})` },
            { id: 'all', label: 'Todos' }
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`px-2 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
              filter === tab.id
                ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Pending New Comment Composer */}
      {pendingQuote !== null && !readOnly && (
        <form
          onSubmit={handleSubmitNew}
          className="p-3 border-b border-[var(--app-border)] bg-[var(--app-bg-primary)] space-y-2"
        >
          <div className="border-l-2 border-amber-500 pl-2 py-0.5 text-[11px] text-[var(--app-text-secondary)] line-clamp-2 italic">
            &ldquo;{pendingQuote || 'Pasaje seleccionado'}&rdquo;
          </div>
          <textarea
            autoFocus
            rows={3}
            value={newBody}
            onChange={(e) => setNewBody(e.target.value)}
            placeholder={`Comenta como ${currentMember.name}... usa @Kevin, @Maikol, @Marcos o @Mel`}
            className="w-full p-2 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-secondary)] text-[var(--app-text-primary)] text-xs outline-none focus:border-[var(--app-accent)] resize-none"
          />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 flex-wrap">
              <At size={12} className="text-[var(--app-text-muted)]" />
              {TEAM_MEMBERS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => insertMentionIntoNew(m.name)}
                  className="px-1.5 py-0.5 rounded bg-[var(--app-bg-tertiary)] hover:bg-[var(--app-hover)] text-[10px] text-[var(--app-text-secondary)] cursor-pointer"
                >
                  {m.name}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => {
                setNewBody('')
                onCancelPending()
              }}
              className="px-2.5 py-1 rounded-md text-[11px] text-[var(--app-text-muted)] hover:bg-[var(--app-hover)] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!newBody.trim()}
              className="px-2.5 py-1 rounded-md bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
            >
              <PaperPlaneRight size={11} weight="fill" />
              <span>Comentar</span>
            </button>
          </div>
        </form>
      )}

      {/* Threads List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5 custom-scrollbar">
        {visibleThreads.length === 0 ? (
          <div className="py-10 text-center space-y-1.5 text-[var(--app-text-muted)]">
            <ChatText size={24} className="mx-auto opacity-45" />
            <p className="text-xs font-medium text-[var(--app-text-secondary)]">
              {filter === 'resolved' ? 'Sin hilos resueltos' : 'Sin comentarios abiertos'}
            </p>
            <p className="text-[11px]">
              Selecciona cualquier texto en el documento y pulsa Comentar para abrir un hilo con @menciones.
            </p>
          </div>
        ) : (
          visibleThreads.map((thread) => {
            const isSelected = thread.id === activeThreadId
            return (
              <div
                key={thread.id}
                onClick={() => onSelectThread(thread.id)}
                className={`rounded-lg border p-2.5 space-y-2 transition cursor-pointer ${
                  isSelected
                    ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)]/40'
                    : 'border-[var(--app-border)] bg-[var(--app-bg-primary)] hover:border-[var(--app-border-strong)]'
                }`}
              >
                {/* Anchored Quote */}
                {thread.quote && (
                  <div className="border-l-2 border-amber-500/80 pl-2 text-[11px] text-[var(--app-text-muted)] line-clamp-2 italic">
                    &ldquo;{thread.quote}&rdquo;
                  </div>
                )}

                {/* Root Message */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: thread.authorColor || 'var(--app-accent)' }}
                      />
                      <span className="font-semibold text-[var(--app-text-primary)] truncate">
                        {thread.authorName}
                      </span>
                      <span className="text-[10px] text-[var(--app-text-muted)]">
                        {formatShortDate(thread.createdAt)}
                      </span>
                    </div>
                    {!readOnly && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onToggleResolve(thread.id)
                          }}
                          aria-label={thread.resolved ? 'Reabrir hilo' : 'Resolver hilo'}
                          title={thread.resolved ? 'Reabrir hilo' : 'Marcar como resuelto'}
                          className="p-1 rounded text-[var(--app-text-muted)] hover:text-emerald-500 hover:bg-emerald-500/10 cursor-pointer"
                        >
                          {thread.resolved ? (
                            <ArrowCounterClockwise size={12} />
                          ) : (
                            <CheckCircle size={12} />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onDeleteThread(thread.id)
                          }}
                          aria-label="Eliminar hilo"
                          title="Eliminar hilo"
                          className="p-1 rounded text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                        >
                          <Trash size={12} />
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-[var(--app-text-primary)] whitespace-pre-wrap break-words leading-relaxed">
                    {thread.body}
                  </p>
                </div>

                {/* Replies */}
                {thread.replies.length > 0 && (
                  <div className="pl-2.5 border-l border-[var(--app-border)] space-y-2 pt-1">
                    {thread.replies.map((reply) => (
                      <div key={reply.id} className="space-y-0.5">
                        <div className="flex items-center gap-1.5 text-[10px]">
                          <span className="font-semibold text-[var(--app-text-primary)]">
                            {reply.authorName}
                          </span>
                          <span className="text-[var(--app-text-muted)]">
                            {formatShortDate(reply.createdAt)}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--app-text-secondary)] whitespace-pre-wrap break-words">
                          {reply.body}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {/* Quick Reply Box */}
                {!readOnly && !thread.resolved && (
                  <form
                    onSubmit={(e) => handleSubmitReply(e, thread.id)}
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center gap-1.5 pt-1"
                  >
                    <input
                      type="text"
                      value={replyDrafts[thread.id] || ''}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [thread.id]: e.target.value }))
                      }
                      placeholder="Responder... (@nombre)"
                      className="flex-1 h-7 px-2 rounded-md border border-[var(--app-border)] bg-[var(--app-bg-secondary)] text-[11px] text-[var(--app-text-primary)] outline-none focus:border-[var(--app-accent)]"
                    />
                    <button
                      type="submit"
                      aria-label="Enviar respuesta"
                      disabled={!(replyDrafts[thread.id] || '').trim()}
                      className="h-7 px-2 rounded-md bg-[var(--app-accent)] text-white hover:bg-[var(--app-accent-hover)] cursor-pointer disabled:opacity-40"
                    >
                      <PaperPlaneRight size={11} weight="fill" />
                    </button>
                  </form>
                )}
              </div>
            )
          })
        )}
      </div>
    </aside>
  )
}
