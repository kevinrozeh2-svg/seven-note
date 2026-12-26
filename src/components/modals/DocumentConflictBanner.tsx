import React, { useMemo, useState } from 'react'
import {
  Warning,
  ArrowsMerge,
  Check,
  X,
  Robot,
  User,
  GitDiff
} from '@phosphor-icons/react'
import type { DocumentConflictItem } from '../../db'
import {
  computeReadableConflictDiff,
  resolveDocumentConflict
} from '../../lib/conflictResolver'
import { syncEngine } from '../../lib/syncEngine'
import { toast } from '../../lib/toast'

interface DocumentConflictBannerProps {
  conflict: DocumentConflictItem
  onResolved: (resolution: 'keep_local' | 'accept_remote' | 'merge', updatedContent?: string, updatedTitle?: string) => void
}

function formatTime(ts: number): string {
  if (!ts) return 'Reciente'
  return new Date(ts).toLocaleString('es-ES', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export const DocumentConflictBanner: React.FC<DocumentConflictBannerProps> = ({
  conflict,
  onResolved
}) => {
  const [modalOpen, setModalOpen] = useState(false)
  const [resolving, setResolving] = useState(false)

  const diffLines = useMemo(
    () => computeReadableConflictDiff(conflict.localContent, conflict.remoteContent),
    [conflict.localContent, conflict.remoteContent]
  )

  const handleResolve = async (resolution: 'keep_local' | 'accept_remote' | 'merge') => {
    if (resolving) return
    setResolving(true)
    try {
      const updated = await resolveDocumentConflict(conflict.id, resolution)
      setModalOpen(false)
      if (resolution !== 'accept_remote') {
        syncEngine.scheduleSync(300)
      }
      onResolved(resolution, updated?.docContent, updated?.title)
      toast.success(
        resolution === 'keep_local'
          ? 'Se conservó tu versión local'
          : resolution === 'accept_remote'
          ? `Se aplicó la versión de ${conflict.remoteAuthor}`
          : 'Ambas versiones fueron fusionadas sin pérdida de contenido'
      )
    } catch {
      toast.error('No se pudo resolver el conflicto')
    } finally {
      setResolving(false)
    }
  }

  return (
    <>
      <div
        role="alert"
        className="mb-4 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Warning size={16} weight="fill" className="text-amber-500 shrink-0" />
          <div className="min-w-0">
            <p className="font-semibold text-[var(--app-text-primary)]">
              Conflicto de edición detectado ({conflict.remoteIsBot ? 'Bot' : 'Equipo'}: {conflict.remoteAuthor})
            </p>
            <p className="text-[11px] text-[var(--app-text-secondary)]">
              Hubo cambios simultáneos en esta nota. Tus cambios locales están a salvo hasta que elijas cómo combinarlos.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="px-2.5 py-1.5 rounded-md bg-amber-500 hover:bg-amber-600 text-white font-medium inline-flex items-center gap-1 cursor-pointer transition"
          >
            <GitDiff size={13} />
            <span>Comparar y resolver</span>
          </button>
          <button
            type="button"
            disabled={resolving}
            onClick={() => handleResolve('merge')}
            className="px-2.5 py-1.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] hover:bg-[var(--app-hover)] text-[var(--app-text-primary)] font-medium inline-flex items-center gap-1 cursor-pointer transition disabled:opacity-50"
          >
            <ArrowsMerge size={13} />
            <span>Fusionar</span>
          </button>
        </div>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-[100] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[85vh] rounded-xl border border-[var(--app-border-strong)] bg-[var(--app-bg-overlay)] shadow-2xl flex flex-col overflow-hidden text-xs"
          >
            <div className="px-4 py-3 border-b border-[var(--app-border)] flex items-center justify-between gap-2 bg-[var(--app-bg-secondary)]">
              <div className="flex items-center gap-2">
                <GitDiff size={16} className="text-amber-500" />
                <h2 className="text-sm font-semibold text-[var(--app-text-primary)]">
                  Resolver conflicto · {conflict.localTitle || conflict.remoteTitle}
                </h2>
              </div>
              <button
                type="button"
                aria-label="Cerrar comparación"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-md text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] cursor-pointer"
              >
                <X size={15} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 px-4 py-3 border-b border-[var(--app-border)] bg-[var(--app-bg-primary)]/50">
              <div className="rounded-lg border border-sky-500/25 bg-sky-500/5 p-2.5">
                <div className="flex items-center gap-1.5 font-semibold text-sky-600 dark:text-sky-400">
                  <User size={13} />
                  <span>Tu versión local</span>
                </div>
                <p className="text-[11px] text-[var(--app-text-muted)] mt-0.5">
                  Editado: {formatTime(conflict.localUpdatedAt)} · Título: {conflict.localTitle}
                </p>
              </div>
              <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-2.5">
                <div className="flex items-center gap-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
                  {conflict.remoteIsBot ? <Robot size={13} /> : <User size={13} />}
                  <span>Versión remota ({conflict.remoteAuthor})</span>
                </div>
                <p className="text-[11px] text-[var(--app-text-muted)] mt-0.5">
                  Editado: {formatTime(conflict.remoteUpdatedAt)} · Título: {conflict.remoteTitle}
                </p>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-1 font-mono text-[11px] bg-[var(--app-bg-primary)]">
              {diffLines.length === 0 ? (
                <p className="text-[var(--app-text-muted)] font-sans">
                  Solo cambiaron metadatos o el título del documento.
                </p>
              ) : (
                diffLines.map((line, i) => (
                  <div
                    key={i}
                    className={`px-2 py-1 rounded whitespace-pre-wrap break-words ${
                      line.kind === 'local'
                        ? 'bg-sky-500/12 text-sky-700 dark:text-sky-300 border-l-2 border-sky-500'
                        : line.kind === 'remote'
                        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-l-2 border-emerald-500'
                        : 'text-[var(--app-text-secondary)]'
                    }`}
                  >
                    <span className="select-none opacity-60 mr-2">
                      {line.kind === 'local' ? 'LOCAL ' : line.kind === 'remote' ? 'REMOTO' : '      '}
                    </span>
                    {line.text}
                  </div>
                ))
              )}
            </div>

            <div className="px-4 py-3 border-t border-[var(--app-border)] bg-[var(--app-bg-secondary)] flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                disabled={resolving}
                onClick={() => handleResolve('keep_local')}
                className="px-3 py-1.5 rounded-md border border-[var(--app-border-strong)] bg-[var(--app-bg-primary)] hover:bg-[var(--app-hover)] text-[var(--app-text-primary)] font-medium cursor-pointer disabled:opacity-50"
              >
                Conservar mi versión
              </button>
              <button
                type="button"
                disabled={resolving}
                onClick={() => handleResolve('accept_remote')}
                className="px-3 py-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/12 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Check size={13} />
                <span>Aceptar remota</span>
              </button>
              <button
                type="button"
                disabled={resolving}
                onClick={() => handleResolve('merge')}
                className="px-3.5 py-1.5 rounded-md bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <ArrowsMerge size={13} />
                <span>Fusionar ambas</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
