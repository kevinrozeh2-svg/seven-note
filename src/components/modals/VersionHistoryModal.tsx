import { useEffect, useMemo, useState, useCallback } from 'react'
import DOMPurify from 'dompurify'
import {
  ClockCounterClockwise,
  Robot,
  User,
  ArrowCounterClockwise,
  BookmarkSimple,
  GitDiff,
  Eye,
  Copy,
  X,
  WarningCircle,
  Check,
  ArrowsClockwise
} from '@phosphor-icons/react'
import { type DocumentVersionItem, type WorkspaceItem } from '../../db'
import {
  computeDocumentLineDiff,
  createDocumentVersionSnapshot,
  fetchDocumentVersions,
  formatVersionExactTime,
  formatVersionRelativeTime,
  getChangeSourceLabel,
  htmlToReadableLines,
  restoreDocumentToVersion,
  subscribeToDocumentVersions
} from '../../lib/documentVersions'
import { type TeamMember } from '../../lib/teamAuth'
import { toast } from '../../lib/toast'

interface VersionHistoryModalProps {
  isOpen: boolean
  onClose: () => void
  workspace: WorkspaceItem
  currentMember?: TeamMember | null
  canEdit: boolean
}

type FilterTab = 'all' | 'agent' | 'user'
type PreviewTab = 'preview' | 'diff_prev' | 'diff_current'

export function VersionHistoryModal({
  isOpen,
  onClose,
  workspace,
  currentMember,
  canEdit
}: VersionHistoryModalProps) {
  const [versions, setVersions] = useState<DocumentVersionItem[]>([])
  const [tableMissing, setTableMissing] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [filter, setFilter] = useState<FilterTab>('all')
  const [previewTab, setPreviewTab] = useState<PreviewTab>('preview')
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const [isCreatingCheckpoint, setIsCreatingCheckpoint] = useState(false)
  const [checkpointLabel, setCheckpointLabel] = useState('')
  const [isSavingCheckpoint, setIsSavingCheckpoint] = useState(false)

  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null)
  const [isRestoring, setIsRestoring] = useState(false)
  const [copied, setCopied] = useState(false)

  const loadVersions = useCallback(async () => {
    if (!workspace?.id) return
    setIsLoading(true)
    try {
      const result = await fetchDocumentVersions(workspace.id)
      setVersions(result.versions)
      setTableMissing(result.tableMissing)
      setSelectedId((prev) => {
        if (prev && result.versions.some((v) => v.id === prev)) return prev
        return result.versions[0]?.id ?? null
      })
    } finally {
      setIsLoading(false)
    }
  }, [workspace?.id])

  useEffect(() => {
    if (!isOpen || !workspace?.id) return
    void loadVersions()
    const unsubscribe = subscribeToDocumentVersions(workspace.id, () => {
      void loadVersions()
    })
    return unsubscribe
  }, [isOpen, workspace?.id, loadVersions])

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  const counts = useMemo(() => {
    let agent = 0
    let user = 0
    for (const v of versions) {
      if (v.authorType === 'agent') agent++
      else user++
    }
    return { all: versions.length, agent, user }
  }, [versions])

  const filteredVersions = useMemo(() => {
    if (filter === 'all') return versions
    if (filter === 'agent') return versions.filter((v) => v.authorType === 'agent')
    return versions.filter((v) => v.authorType !== 'agent')
  }, [versions, filter])

  const selectedVersion = useMemo(() => {
    if (!selectedId) return filteredVersions[0] || null
    return (
      filteredVersions.find((v) => v.id === selectedId) ||
      versions.find((v) => v.id === selectedId) ||
      filteredVersions[0] ||
      null
    )
  }, [selectedId, filteredVersions, versions])

  // Previous chronological version (for "Diff vs anterior" — shows exactly what THIS version changed)
  const previousVersion = useMemo(() => {
    if (!selectedVersion) return null
    const idx = versions.findIndex((v) => v.id === selectedVersion.id)
    if (idx === -1 || idx + 1 >= versions.length) return null
    return versions[idx + 1]
  }, [selectedVersion, versions])

  const diffVsCurrent = useMemo(() => {
    if (!selectedVersion) return null
    return computeDocumentLineDiff(selectedVersion.docContent || '', workspace.docContent || '')
  }, [selectedVersion, workspace.docContent])

  const diffVsPrevious = useMemo(() => {
    if (!selectedVersion || !previousVersion) return null
    return computeDocumentLineDiff(previousVersion.docContent || '', selectedVersion.docContent || '')
  }, [selectedVersion, previousVersion])

  const sanitizedPreviewHtml = useMemo(() => {
    if (!selectedVersion) return ''
    return DOMPurify.sanitize(selectedVersion.docContent || '<p></p>')
  }, [selectedVersion])

  const handleSaveCheckpoint = async () => {
    if (!canEdit || isSavingCheckpoint) return
    setIsSavingCheckpoint(true)
    try {
      const created = await createDocumentVersionSnapshot(workspace, {
        authorType: 'user',
        changeSource: 'manual',
        changeSummary: checkpointLabel.trim() || 'Punto de control manual',
        currentMember
      })
      if (created) {
        setSelectedId(created.id)
        setCheckpointLabel('')
        setIsCreatingCheckpoint(false)
        toast.success(`Punto de control v${created.versionNumber} guardado`)
        await loadVersions()
      }
    } catch {
      toast.error('No se pudo guardar el punto de control')
    } finally {
      setIsSavingCheckpoint(false)
    }
  }

  const handleConfirmRestore = async () => {
    if (!selectedVersion || !canEdit || isRestoring) return
    setIsRestoring(true)
    try {
      const restored = await restoreDocumentToVersion(workspace, selectedVersion, currentMember)
      setConfirmRestoreId(null)
      toast.success(
        `Documento restaurado a la versión v${selectedVersion.versionNumber}${
          restored ? ` (guardado como v${restored.versionNumber})` : ''
        }`
      )
      await loadVersions()
      onClose()
    } catch (err) {
      console.error('Error restoring version:', err)
      toast.error('No se pudo restaurar la versión')
    } finally {
      setIsRestoring(false)
    }
  }

  const handleCopyVersionText = async () => {
    if (!selectedVersion) return
    const text = htmlToReadableLines(selectedVersion.docContent || '').join('\n')
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      toast.success('Contenido de la versión copiado')
      setTimeout(() => setCopied(false), 1800)
    } catch {
      toast.error('No se pudo copiar al portapapeles')
    }
  }

  if (!isOpen) return null

  const activeDiff = previewTab === 'diff_prev' ? diffVsPrevious : diffVsCurrent

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-3 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Historial de versiones"
    >
      <div
        className="w-full max-w-5xl h-[85vh] max-h-[760px] bg-[var(--app-bg-overlay)] border border-[var(--app-border-strong)] rounded-xl shadow-2xl flex flex-col overflow-hidden text-[var(--app-text-primary)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[var(--app-border)] bg-[var(--app-bg-secondary)] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-md bg-[var(--app-accent-soft,rgba(124,58,237,0.14))] text-[var(--app-accent)] flex items-center justify-center shrink-0">
              <ClockCounterClockwise size={18} weight="duotone" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold truncate">
                Historial de versiones · {workspace.title || 'Sin título'}
              </h2>
              <p className="text-[11px] text-[var(--app-text-muted)] truncate">
                Respaldos automáticos de cambios de agentes IA y puntos de control del equipo
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadVersions()}
              aria-label="Actualizar historial"
              title="Actualizar historial"
              className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
            >
              <ArrowsClockwise size={15} className={isLoading ? 'animate-spin' : ''} />
            </button>

            {canEdit && (
              <button
                type="button"
                onClick={() => setIsCreatingCheckpoint((prev) => !prev)}
                className="h-8 px-2.5 rounded-md text-xs font-medium bg-[var(--app-bg-primary)] hover:bg-[var(--app-hover)] border border-[var(--app-border-strong)] text-[var(--app-text-primary)] flex items-center gap-1.5 transition cursor-pointer"
              >
                <BookmarkSimple size={14} weight="duotone" />
                <span className="hidden sm:inline">Guardar punto de control</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar historial de versiones"
              className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Optional Checkpoint Creator Bar */}
        {isCreatingCheckpoint && canEdit && (
          <div className="px-4 py-2.5 bg-[var(--app-bg-primary)] border-b border-[var(--app-border)] flex flex-wrap items-center gap-2 shrink-0">
            <input
              type="text"
              value={checkpointLabel}
              onChange={(e) => setCheckpointLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleSaveCheckpoint()
                if (e.key === 'Escape') setIsCreatingCheckpoint(false)
              }}
              placeholder="Descripción opcional (ej. Antes de revisión del agente)..."
              autoFocus
              className="flex-1 min-w-[200px] h-8 px-2.5 rounded-md text-xs bg-[var(--app-bg-secondary)] border border-[var(--app-border-strong)] text-[var(--app-text-primary)] placeholder:text-[var(--app-text-muted)] outline-none focus:border-[var(--app-accent)]"
            />
            <button
              type="button"
              onClick={() => void handleSaveCheckpoint()}
              disabled={isSavingCheckpoint}
              className="h-8 px-3 rounded-md text-xs font-medium bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white transition cursor-pointer disabled:opacity-50"
            >
              {isSavingCheckpoint ? 'Guardando…' : 'Guardar snapshot'}
            </button>
            <button
              type="button"
              onClick={() => setIsCreatingCheckpoint(false)}
              className="h-8 px-2.5 rounded-md text-xs text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        )}

        {/* Table missing notice */}
        {tableMissing && (
          <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/20 flex items-center gap-2 text-[11px] text-amber-300 shrink-0">
            <WarningCircle size={15} className="shrink-0" />
            <span>
              La tabla <code className="font-mono">seven_document_versions</code> aún no existe en
              Supabase. Estás viendo versiones locales; ejecuta la sección 17 de{' '}
              <code className="font-mono">src/supabase_schema.sql</code> para sincronizar cambios
              de agentes MCP.
            </span>
          </div>
        )}

        {/* Main Split Body */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          {/* Left Pane: Timeline */}
          <div className="w-full md:w-[320px] border-b md:border-b-0 md:border-r border-[var(--app-border)] bg-[var(--app-bg-secondary)] flex flex-col min-h-0 max-h-[34vh] md:max-h-none shrink-0">
            {/* Filter Tabs */}
            <div className="p-2 border-b border-[var(--app-border)] flex items-center gap-1 shrink-0">
              {(
                [
                  { id: 'all', label: 'Todas', count: counts.all },
                  { id: 'agent', label: 'Agentes', count: counts.agent },
                  { id: 'user', label: 'Usuarios', count: counts.user }
                ] as const
              ).map((tab) => {
                const active = filter === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`flex-1 h-7 px-2 rounded-md text-[11px] font-medium flex items-center justify-center gap-1.5 transition cursor-pointer ${
                      active
                        ? 'bg-[var(--app-active)] text-[var(--app-text-primary)]'
                        : 'text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] hover:text-[var(--app-text-primary)]'
                    }`}
                  >
                    {tab.id === 'agent' && <Robot size={13} weight="duotone" />}
                    <span>{tab.label}</span>
                    <span className="text-[10px] opacity-70 font-mono">{tab.count}</span>
                  </button>
                )
              })}
            </div>

            {/* Version List */}
            <div className="flex-1 overflow-y-auto custom-scrollbar p-2 space-y-1">
              {filteredVersions.length === 0 ? (
                <div className="py-10 px-4 text-center space-y-2">
                  <ClockCounterClockwise
                    size={28}
                    weight="duotone"
                    className="mx-auto text-[var(--app-text-muted)]"
                  />
                  <p className="text-xs font-medium text-[var(--app-text-secondary)]">
                    {versions.length === 0
                      ? 'Aún no hay versiones registradas'
                      : 'Sin versiones en este filtro'}
                  </p>
                  <p className="text-[11px] text-[var(--app-text-muted)] leading-relaxed">
                    Cada vez que un agente modifique este documento (o guardes un punto de control),
                    se creará un respaldo automático para volver atrás cuando quieras.
                  </p>
                </div>
              ) : (
                filteredVersions.map((ver, index) => {
                  const isSelected = selectedVersion?.id === ver.id
                  const isAgent = ver.authorType === 'agent'
                  const isLatest = index === 0 && filter === 'all'
                  return (
                    <button
                      key={ver.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(ver.id)
                        setConfirmRestoreId(null)
                      }}
                      className={`w-full text-left p-2.5 rounded-md border transition cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--app-active)] border-[var(--app-accent)]/50'
                          : 'bg-transparent border-transparent hover:bg-[var(--app-hover)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded bg-[var(--app-bg-primary)] text-[var(--app-text-primary)] border border-[var(--app-border)]">
                            v{ver.versionNumber}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${
                              isAgent
                                ? 'bg-indigo-500/15 text-indigo-400 border border-indigo-500/25'
                                : 'bg-[var(--app-bg-primary)] text-[var(--app-text-secondary)] border border-[var(--app-border)]'
                            }`}
                          >
                            {isAgent ? <Robot size={11} /> : <User size={11} />}
                            <span className="truncate max-w-[110px]">{ver.authorName}</span>
                          </span>
                        </div>
                        {isLatest && (
                          <span className="text-[10px] font-medium text-emerald-400 shrink-0">
                            Última
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-[var(--app-text-primary)] line-clamp-2 leading-snug mb-1">
                        {ver.changeSummary || getChangeSourceLabel(ver.changeSource)}
                      </p>

                      <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--app-text-muted)]">
                        <span className="truncate">{getChangeSourceLabel(ver.changeSource)}</span>
                        <span
                          className="shrink-0"
                          title={formatVersionExactTime(ver.createdAt)}
                        >
                          {formatVersionRelativeTime(ver.createdAt)}
                        </span>
                      </div>
                    </button>
                  )
                })
              )}
            </div>
          </div>

          {/* Right Pane: Preview & Diff */}
          <div className="flex-1 min-w-0 flex flex-col min-h-0 bg-[var(--app-bg-primary)]">
            {selectedVersion ? (
              <>
                {/* Selected Version Toolbar */}
                <div className="px-4 py-2.5 border-b border-[var(--app-border)] flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-[var(--app-accent)]">
                        v{selectedVersion.versionNumber}
                      </span>
                      <span className="text-xs font-medium truncate">
                        {selectedVersion.title || 'Sin título'}
                      </span>
                    </div>
                    <p className="text-[11px] text-[var(--app-text-muted)] mt-0.5">
                      {selectedVersion.authorName} · {formatVersionExactTime(selectedVersion.createdAt)}
                      {selectedVersion.folder ? ` · 📁 ${selectedVersion.folder}` : ''}
                    </p>
                  </div>

                  {/* Mode Switcher */}
                  <div className="flex items-center gap-1 bg-[var(--app-bg-secondary)] p-0.5 rounded-md border border-[var(--app-border)]">
                    <button
                      type="button"
                      onClick={() => setPreviewTab('preview')}
                      className={`h-7 px-2.5 rounded text-[11px] font-medium flex items-center gap-1.5 transition cursor-pointer ${
                        previewTab === 'preview'
                          ? 'bg-[var(--app-active)] text-[var(--app-text-primary)]'
                          : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
                      }`}
                    >
                      <Eye size={13} />
                      <span>Vista previa</span>
                    </button>
                    {previousVersion && (
                      <button
                        type="button"
                        onClick={() => setPreviewTab('diff_prev')}
                        className={`h-7 px-2.5 rounded text-[11px] font-medium flex items-center gap-1.5 transition cursor-pointer ${
                          previewTab === 'diff_prev'
                            ? 'bg-[var(--app-active)] text-[var(--app-text-primary)]'
                            : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
                        }`}
                        title={`Ver cambios introducidos respecto a v${previousVersion.versionNumber}`}
                      >
                        <GitDiff size={13} />
                        <span>Cambios vs v{previousVersion.versionNumber}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPreviewTab('diff_current')}
                      className={`h-7 px-2.5 rounded text-[11px] font-medium flex items-center gap-1.5 transition cursor-pointer ${
                        previewTab === 'diff_current'
                          ? 'bg-[var(--app-active)] text-[var(--app-text-primary)]'
                          : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
                      }`}
                      title="Comparar esta versión con el documento actual"
                    >
                      <GitDiff size={13} />
                      <span>Diff vs actual</span>
                    </button>
                  </div>
                </div>

                {/* Content Area */}
                <div className="flex-1 overflow-y-auto custom-scrollbar p-5">
                  {previewTab === 'preview' ? (
                    <div
                      className="prose prose-sm dark:prose-invert max-w-none text-[var(--app-text-primary)] leading-relaxed [&_h1]:text-xl [&_h1]:font-bold [&_h1]:mb-3 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:mt-4 [&_h2]:mb-2 [&_h3]:text-base [&_h3]:font-semibold [&_p]:mb-2.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_blockquote]:border-l-2 [&_blockquote]:border-[var(--app-border-strong)] [&_blockquote]:pl-3 [&_blockquote]:italic [&_pre]:bg-[var(--app-bg-secondary)] [&_pre]:p-3 [&_pre]:rounded-md [&_pre]:overflow-x-auto [&_code]:font-mono [&_code]:text-xs"
                      dangerouslySetInnerHTML={{ __html: sanitizedPreviewHtml }}
                    />
                  ) : activeDiff ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-[11px] text-[var(--app-text-secondary)] pb-2 border-b border-[var(--app-border)]">
                        <span>
                          {previewTab === 'diff_prev' && previousVersion
                            ? `Comparando v${previousVersion.versionNumber} → v${selectedVersion.versionNumber}`
                            : `Comparando v${selectedVersion.versionNumber} → Documento actual`}
                        </span>
                        <div className="flex items-center gap-2 font-mono">
                          <span className="text-emerald-400">+{activeDiff.addedCount}</span>
                          <span className="text-rose-400">-{activeDiff.removedCount}</span>
                        </div>
                      </div>

                      {!activeDiff.hasChanges ? (
                        <div className="py-8 text-center text-xs text-[var(--app-text-muted)]">
                          Sin diferencias de texto entre ambas versiones.
                        </div>
                      ) : (
                        <div className="font-mono text-xs rounded-lg border border-[var(--app-border)] overflow-hidden divide-y divide-[var(--app-border)]/40">
                          {activeDiff.lines.map((line, i) => (
                            <div
                              key={i}
                              className={`px-3 py-1.5 whitespace-pre-wrap break-words flex items-start gap-2 ${
                                line.type === 'added'
                                  ? 'bg-emerald-500/12 text-emerald-300'
                                  : line.type === 'removed'
                                  ? 'bg-rose-500/12 text-rose-300 line-through decoration-rose-400/50'
                                  : 'text-[var(--app-text-secondary)]'
                              }`}
                            >
                              <span className="select-none opacity-60 w-3 shrink-0">
                                {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}
                              </span>
                              <span className="flex-1">{line.text}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>

                {/* Footer Actions */}
                <div className="px-4 py-3 border-t border-[var(--app-border)] bg-[var(--app-bg-secondary)] flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyVersionText()}
                    className="h-8 px-3 rounded-md text-xs font-medium text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] border border-[var(--app-border)] flex items-center gap-1.5 transition cursor-pointer"
                  >
                    {copied ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                    <span>{copied ? 'Copiado' : 'Copiar texto'}</span>
                  </button>

                  {canEdit && (
                    <div className="flex items-center gap-2">
                      {confirmRestoreId === selectedVersion.id ? (
                        <>
                          <span className="text-[11px] text-[var(--app-text-secondary)]">
                            Se respaldará el estado actual antes de restaurar.
                          </span>
                          <button
                            type="button"
                            onClick={() => setConfirmRestoreId(null)}
                            disabled={isRestoring}
                            className="h-8 px-2.5 rounded-md text-xs text-[var(--app-text-secondary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleConfirmRestore()}
                            disabled={isRestoring}
                            className="h-8 px-3 rounded-md text-xs font-semibold bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                          >
                            <ArrowCounterClockwise size={14} />
                            <span>{isRestoring ? 'Restaurando…' : 'Confirmar restauración'}</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRestoreId(selectedVersion.id)}
                          className="h-8 px-3 rounded-md text-xs font-medium bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white flex items-center gap-1.5 transition cursor-pointer"
                        >
                          <ArrowCounterClockwise size={14} />
                          <span>Restaurar versión v{selectedVersion.versionNumber}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
                <ClockCounterClockwise
                  size={36}
                  weight="duotone"
                  className="text-[var(--app-text-muted)]"
                />
                <div className="space-y-1 max-w-sm">
                  <p className="text-sm font-medium text-[var(--app-text-primary)]">
                    Selecciona una versión o guarda un punto de control
                  </p>
                  <p className="text-xs text-[var(--app-text-muted)] leading-relaxed">
                    Cuando un agente MCP edite esta nota, Seven Note guardará automáticamente el
                    estado anterior y el nuevo cambio aquí para que puedas inspeccionar el diff o
                    volver atrás en un clic.
                  </p>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => void handleSaveCheckpoint()}
                    disabled={isSavingCheckpoint}
                    className="h-8 px-3 rounded-md text-xs font-medium bg-[var(--app-accent)] hover:bg-[var(--app-accent-hover)] text-white flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <BookmarkSimple size={14} weight="duotone" />
                    <span>Guardar primer punto de control</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
