import {
  TocIcon,
  JournalIcon,
  CloseIcon
} from '@blocksuite/icons/rc'
import type { WorkspaceItem } from '../../db'

interface RightSidebarProps {
  workspace: WorkspaceItem | undefined
  isOpen: boolean
  onClose: () => void
  activeTab: 'outline' | 'history'
  onTabChange: (tab: 'outline' | 'history') => void
  onScrollToHeading?: (headingText: string) => void
  readOnly?: boolean
}

export function RightSidebar({
  workspace,
  isOpen,
  onClose,
  activeTab,
  onTabChange,
  onScrollToHeading
}: RightSidebarProps) {
  if (!isOpen || !workspace) return null

  // Generate headings outline from docContent safely using inert DOMParser (prevents DOM XSS)
  const extractHeadings = () => {
    if (!workspace.docContent) return []
    const doc = new DOMParser().parseFromString(workspace.docContent, 'text/html')
    const headings = doc.body.querySelectorAll('h1, h2, h3')
    return Array.from(headings).map((h, i) => ({
      id: `heading-${i}`,
      level: parseInt(h.tagName.substring(1)),
      text: h.textContent || 'Sin título'
    }))
  }

  const headings = extractHeadings()

  return (
    <>
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-xs z-40 md:hidden animate-in fade-in duration-150"
        onClick={onClose}
      />
      <aside className="sn-right-sidebar fixed inset-y-0 right-0 md:relative z-50 md:z-20 w-80 max-w-[85vw] h-full bg-[var(--app-bg-secondary)] border-l border-[var(--app-border)] shadow-2xl md:shadow-none flex flex-col shrink-0 select-none text-[var(--app-text-primary)] text-sm">
        {/* Top Header Icon Tabs */}
        <div className="h-12 border-b border-[var(--app-border)] flex items-center justify-between px-3 shrink-0">
          <div role="tablist" aria-label="Inspector del documento" className="flex items-center gap-1">
            {/* Outline Tab */}
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'outline'}
              aria-label="Esquema del documento"
              onClick={() => onTabChange('outline')}
              className={`w-8 h-8 rounded-md flex items-center justify-center transition cursor-pointer ${
                activeTab === 'outline'
                  ? 'bg-[var(--app-active)] text-[var(--app-text-primary)] font-semibold'
                  : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
              }`}
              title="Esquema del documento"
            >
              <TocIcon className="w-[18px] h-[18px]" />
            </button>

            {/* Journal / Activity Tab */}
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'history'}
              aria-label="Actividad e historial"
              onClick={() => onTabChange('history')}
              className={`w-8 h-8 rounded-md flex items-center justify-center transition cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-[var(--app-active)] text-[var(--app-text-primary)] font-semibold'
                  : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
              }`}
              title="Actividad e historial"
            >
              <JournalIcon className="w-[18px] h-[18px]" />
            </button>
          </div>

          {/* Close Right Sidebar Button */}
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel lateral"
            className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
            title="Cerrar panel lateral"
          >
            <CloseIcon className="w-[18px] h-[18px]" />
          </button>
        </div>

        {/* Tab 1: Document Outline */}
        {activeTab === 'outline' && (
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[var(--affine-text-primary-color)] text-xs">Esquema del Documento</span>
              <span className="text-[10px] text-[var(--affine-text-secondary-color)]">{headings.length} secciones</span>
            </div>

            {headings.length === 0 ? (
              <div className="text-center py-8 text-[var(--affine-text-secondary-color)] text-xs">
                No hay encabezados en esta página.<br />
                Usa H1, H2 o H3 en el editor para estructurar tu documento.
              </div>
            ) : (
              <div className="space-y-1">
                {headings.map((h) => (
                  <button
                    key={h.id}
                    onClick={() => onScrollToHeading && onScrollToHeading(h.text)}
                    className={`w-full text-left py-1.5 px-2 rounded hover:bg-[var(--affine-hover-color)] transition truncate ${
                      h.level === 1
                        ? 'font-semibold text-[var(--affine-text-primary-color)]'
                        : h.level === 2
                        ? 'pl-4 text-[var(--affine-text-secondary-color)] hover:text-[var(--affine-text-primary-color)]'
                        : 'pl-6 text-[var(--affine-text-secondary-color)] hover:text-[var(--affine-text-primary-color)] text-[11px]'
                    }`}
                  >
                    {h.text}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: History / Activity */}
        {activeTab === 'history' && (
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            <span className="font-semibold text-[var(--affine-text-primary-color)] text-xs">Registro de Actividad</span>
            <div className="space-y-2 text-xs">
              <div className="p-2.5 rounded-xl bg-[var(--affine-background-primary-color)] border border-[var(--affine-border-color)]">
                <span className="text-[10px] text-[var(--affine-text-secondary-color)]">Última actualización:</span>
                <p className="text-[var(--affine-text-primary-color)] font-medium mt-0.5">
                  {new Date(workspace.updatedAt).toLocaleString('es-ES', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-[var(--affine-background-primary-color)] border border-[var(--affine-border-color)]">
                <span className="text-[10px] text-[var(--affine-text-secondary-color)]">Fecha de creación:</span>
                <p className="text-[var(--affine-text-primary-color)] font-medium mt-0.5">
                  {new Date(workspace.createdAt).toLocaleString('es-ES', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </p>
              </div>
              <div className="p-2.5 rounded-xl bg-[var(--affine-background-primary-color)] border border-[var(--affine-border-color)]">
                <span className="text-[10px] text-[var(--affine-text-secondary-color)]">Identificador único (UUID):</span>
                <p className="text-[var(--affine-text-secondary-color)] font-mono text-[11px] mt-0.5 truncate select-all">
                  {workspace.id}
                </p>
              </div>
            </div>
          </div>
        )}
      </aside>
    </>
  )
}
