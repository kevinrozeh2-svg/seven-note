import {
  House,
  FileText,
  MagnifyingGlass,
  Graph,
  Plus,
  Gear,
  Trash,
  Books,
  SidebarSimple,
  Bell,
  BellSlash,
  PuzzlePiece,
  Headphones,
  Tray,
  Megaphone,
  CalendarBlank
} from '@phosphor-icons/react'

function BotEyesIcon({ size = 20, active = false }: { size?: number; active?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {active ? (
        <>
          <rect x="3" y="4" width="18" height="16" rx="6" fill="currentColor" />
          <rect x="7.5" y="9" width="2.8" height="6" rx="1.4" fill="var(--obsidian-ribbon-bg)" />
          <rect x="13.7" y="9" width="2.8" height="6" rx="1.4" fill="var(--obsidian-ribbon-bg)" />
        </>
      ) : (
        <>
          <rect
            x="3.75"
            y="4.75"
            width="16.5"
            height="14.5"
            rx="5.25"
            stroke="currentColor"
            strokeWidth="1.7"
          />
          <rect x="8.2" y="9.2" width="2.5" height="5.6" rx="1.25" fill="currentColor" />
          <rect x="13.3" y="9.2" width="2.5" height="5.6" rx="1.25" fill="currentColor" />
        </>
      )}
    </svg>
  )
}
import { type SyncEngineStatus } from '../../lib/syncEngine'
import { TeamMemberSwitcher } from './TeamMemberSwitcher'
import { type TeamMember } from '../../lib/teamAuth'
import { usePluginsStore } from '../../store/usePluginsStore'
import { AirbnbIcon } from '../ui/AirbnbIcon'

export interface ObsidianRibbonProps {
  sidebarOpen: boolean
  onToggleSidebar: () => void
  onOpenHome?: () => void
  onNewNote: () => void
  onOpenSearch: () => void
  onOpenKnowledgeGraph: () => void
  onOpenAllDocs: () => void
  onOpenTemplates: () => void
  onOpenMarketing?: () => void
  onOpenCalendar?: () => void
  onOpenAirbnbMarket?: () => void
  onOpenAgents?: () => void
  onOpenPlugins?: () => void
  onOpenFocusMode?: () => void
  onOpenQuickInbox?: () => void
  onOpenImport: () => void
  onOpenShortcuts: () => void
  onOpenTrash: () => void
  onOpenSettings: () => void
  onToggleNotifications?: () => void
  notificationsOpen?: boolean
  unreadNotificationsCount?: number
  notificationsDnd?: boolean
  activeView?: string

  // Status & User Profile in Ribbon footer
  syncStatus?: SyncEngineStatus
  onForceSync?: () => void
  darkMode?: boolean
  onToggleDarkMode?: () => void
  currentMember?: TeamMember
  onSelectMember?: (id: string) => void
  privateNotesCount?: number
  authUser?: any
  onOpenAuthModal?: () => void
  onOpenProfileModal?: () => void
  onOpenUserManagementModal?: () => void
  onSignOut?: () => void
}

export function ObsidianRibbon({
  sidebarOpen,
  onToggleSidebar,
  onOpenHome,
  onNewNote,
  onOpenSearch,
  onOpenKnowledgeGraph,
  onOpenAllDocs,
  onOpenTemplates,
  onOpenMarketing,
  onOpenCalendar,
  onOpenAirbnbMarket,
  onOpenAgents,
  onOpenPlugins,
  onOpenFocusMode,
  onOpenQuickInbox,
  onOpenImport: _onOpenImport,
  onOpenShortcuts: _onOpenShortcuts,
  onOpenTrash,
  onOpenSettings,
  onToggleNotifications,
  notificationsOpen = false,
  unreadNotificationsCount = 0,
  notificationsDnd = false,
  activeView,
  syncStatus,
  onForceSync,
  darkMode: _darkMode,
  onToggleDarkMode: _onToggleDarkMode,
  currentMember,
  onSelectMember,
  privateNotesCount = 0,
  authUser,
  onOpenAuthModal,
  onOpenProfileModal,
  onOpenUserManagementModal,
  onSignOut
}: ObsidianRibbonProps) {
  const isFocusEnabled = usePluginsStore((s) => Boolean(s.enabledPlugins['focus-mode']))
  const isQuickInboxEnabled = usePluginsStore((s) => Boolean(s.enabledPlugins['quick-inbox']))
  const isFocusLive = usePluginsStore(
    (s) => Boolean(s.enabledPlugins['focus-mode']) && (s.isPlaying || s.pomodoroRunning)
  )
  const hasAnyActivePluginShortcut =
    (isFocusEnabled && Boolean(onOpenFocusMode)) ||
    (isQuickInboxEnabled && Boolean(onOpenQuickInbox))

  return (
    <nav
      aria-label="Navegación principal"
      className="sn-ribbon relative w-12 h-full bg-[var(--obsidian-ribbon-bg)] border-r border-[var(--app-border)] flex flex-col items-center justify-between gap-2 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] overflow-y-auto overflow-x-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden shrink-0 select-none z-30 transition-colors duration-200"
    >
      {/* Top tools list */}
      <div className="flex flex-col items-center gap-1.5 w-full px-1">
        {/* Brand App Icon (Navigates to Home) */}
        <button
          type="button"
          onClick={onOpenHome || onOpenAllDocs}
          aria-label="Seven Note — Inicio"
          className="w-10 h-10 rounded-md flex items-center justify-center p-0.5 mb-1 transition cursor-pointer hover:bg-[var(--app-hover)]"
          title="Seven Note — Inicio"
        >
          <img
            src="/app-logo-light.png"
            alt=""
            className="w-full h-full object-contain dark:hidden"
          />
          <img
            src="/app-logo-dark.png"
            alt=""
            className="w-full h-full object-contain hidden dark:block"
          />
        </button>

        {/* Home View */}
        {onOpenHome && (
          <button
            type="button"
            onClick={onOpenHome}
            aria-label="Inicio"
            aria-current={activeView === 'home' ? 'page' : undefined}
            className={`w-9 h-9 rounded-md flex items-center justify-center transition cursor-pointer ${
              activeView === 'home'
                ? 'text-[var(--app-accent)]'
                : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
            }`}
            style={
              activeView === 'home'
                ? {
                    background:
                      'linear-gradient(135deg, color-mix(in srgb, var(--prism-1) 20%, transparent), color-mix(in srgb, var(--prism-3) 18%, transparent))',
                    boxShadow:
                      'inset 0 0 0 1px color-mix(in srgb, var(--prism-1) 38%, transparent), 0 0 12px -3px color-mix(in srgb, var(--prism-1) 45%, transparent)'
                  }
                : undefined
            }
            title="Inicio"
          >
            <House size={20} weight={activeView === 'home' ? 'fill' : 'regular'} />
          </button>
        )}

        {/* Toggle File Explorer / Sidebar */}
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label={sidebarOpen ? 'Ocultar explorador lateral' : 'Mostrar explorador lateral'}
          aria-pressed={sidebarOpen}
          className={`w-9 h-9 rounded-md flex items-center justify-center transition cursor-pointer ${
            sidebarOpen
              ? 'text-[var(--app-text-primary)] bg-[var(--app-active)]'
              : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
          }`}
          title={sidebarOpen ? 'Ocultar explorador (Ctrl+\\)' : 'Mostrar explorador (Ctrl+\\)'}
        >
          <SidebarSimple size={20} weight={sidebarOpen ? 'fill' : 'regular'} />
        </button>

        {/* Quick Search */}
        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Búsqueda rápida"
          className="w-9 h-9 rounded-md flex items-center justify-center text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
          title="Búsqueda rápida (Ctrl+K)"
        >
          <MagnifyingGlass size={20} />
        </button>

        {/* New Note Button */}
        <button
          type="button"
          onClick={onNewNote}
          aria-label="Crear nueva nota"
          className="w-9 h-9 rounded-md flex items-center justify-center text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
          title="Crear nueva nota (Ctrl+N)"
        >
          <Plus size={20} weight="bold" />
        </button>

        <div className="w-6 h-px bg-[var(--app-divider)] my-1" />

        {/* Knowledge Graph View */}
        <button
          type="button"
          onClick={onOpenKnowledgeGraph}
          aria-label="Grafo de conocimiento"
          aria-current={activeView === 'knowledge-graph' ? 'page' : undefined}
          className={`w-9 h-9 rounded-md flex items-center justify-center transition cursor-pointer ${
            activeView === 'knowledge-graph'
              ? 'text-[var(--app-text-primary)] bg-[var(--app-active)]'
              : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
          }`}
          title="Grafo de conocimiento"
        >
          <Graph size={20} />
        </button>

        {/* All Documents */}
        <button
          type="button"
          onClick={onOpenAllDocs}
          aria-label="Todas las notas"
          aria-current={activeView === 'all-docs' ? 'page' : undefined}
          className={`w-9 h-9 rounded-md flex items-center justify-center transition cursor-pointer ${
            activeView === 'all-docs'
              ? 'text-[var(--app-text-primary)] bg-[var(--app-active)]'
              : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
          }`}
          title="Todas las notas"
        >
          <FileText size={20} />
        </button>

        {/* Plantillas */}
        <button
          type="button"
          onClick={onOpenTemplates}
          aria-label="Plantillas"
          aria-current={activeView === 'templates' ? 'page' : undefined}
          className={`w-9 h-9 rounded-md flex items-center justify-center transition cursor-pointer ${
            activeView === 'templates'
              ? 'text-[var(--app-text-primary)] bg-[var(--app-active)]'
              : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
          }`}
          title="Plantillas"
        >
          <Books size={20} />
        </button>

        {/* Campañas de Marketing */}
        {onOpenMarketing && (
          <button
            type="button"
            onClick={onOpenMarketing}
            aria-label="Campañas de Marketing"
            aria-current={activeView === 'marketing' ? 'page' : undefined}
            className={`w-9 h-9 rounded-md flex items-center justify-center transition cursor-pointer ${
              activeView === 'marketing'
                ? 'text-[var(--app-accent)]'
                : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
            }`}
            style={
              activeView === 'marketing'
                ? {
                    background:
                      'linear-gradient(135deg, color-mix(in srgb, var(--prism-1) 20%, transparent), color-mix(in srgb, var(--prism-3) 18%, transparent))',
                    boxShadow:
                      'inset 0 0 0 1px color-mix(in srgb, var(--prism-1) 38%, transparent), 0 0 12px -3px color-mix(in srgb, var(--prism-1) 45%, transparent)'
                  }
                : undefined
            }
            title="Campañas de Marketing"
          >
            <Megaphone size={20} weight={activeView === 'marketing' ? 'fill' : 'regular'} />
          </button>
        )}

        {/* Calendario Operativo Unificado */}
        {onOpenCalendar && (
          <button
            type="button"
            onClick={onOpenCalendar}
            aria-label="Calendario Operativo"
            aria-current={activeView === 'calendar' ? 'page' : undefined}
            className={`w-9 h-9 rounded-md flex items-center justify-center transition cursor-pointer ${
              activeView === 'calendar'
                ? 'text-[var(--app-accent)] bg-[var(--app-accent-soft)]'
                : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
            }`}
            title="Calendario Operativo Unificado"
          >
            <CalendarBlank size={20} weight={activeView === 'calendar' ? 'fill' : 'regular'} />
          </button>
        )}

        {/* Estudio de Mercado Airbnb (AirDNA) */}
        {onOpenAirbnbMarket && (
          <button
            type="button"
            onClick={onOpenAirbnbMarket}
            aria-label="Estudio de Mercado Airbnb"
            aria-current={activeView === 'airbnb-market' ? 'page' : undefined}
            className={`w-9 h-9 rounded-md flex items-center justify-center transition cursor-pointer ${
              activeView === 'airbnb-market'
                ? 'text-[#FF5A5F]'
                : 'text-[var(--app-text-muted)] hover:text-[#FF5A5F] hover:bg-[var(--app-hover)]'
            }`}
            style={
              activeView === 'airbnb-market'
                ? {
                    background: 'rgba(255, 90, 95, 0.14)',
                    boxShadow: 'inset 0 0 0 1px rgba(255, 90, 95, 0.38)'
                  }
                : undefined
            }
            title="Estudio de Mercado Airbnb (Cuba · AirDNA)"
          >
            <AirbnbIcon size={20} />
          </button>
        )}

        {/* Agentes: Skills y Contextos Públicos */}
        {onOpenAgents && (
          <button
            type="button"
            onClick={onOpenAgents}
            aria-label="Agentes · Skills y Contextos"
            aria-current={activeView === 'agents' ? 'page' : undefined}
            className={`w-9 h-9 rounded-md flex items-center justify-center transition cursor-pointer ${
              activeView === 'agents'
                ? 'text-[var(--app-accent)]'
                : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
            }`}
            style={
              activeView === 'agents'
                ? {
                    background:
                      'linear-gradient(135deg, color-mix(in srgb, var(--prism-1) 20%, transparent), color-mix(in srgb, var(--prism-3) 18%, transparent))',
                    boxShadow:
                      'inset 0 0 0 1px color-mix(in srgb, var(--prism-1) 38%, transparent), 0 0 12px -3px color-mix(in srgb, var(--prism-1) 45%, transparent)'
                  }
                : undefined
            }
            title="Agentes · Skills y Contextos (Público)"
          >
            <BotEyesIcon size={20} active={activeView === 'agents'} />
          </button>
        )}

        {/* Plugins Manager */}
        {onOpenPlugins && (
          <button
            type="button"
            onClick={onOpenPlugins}
            aria-label="Plugins"
            aria-current={activeView === 'plugins' ? 'page' : undefined}
            className={`w-9 h-9 rounded-md flex items-center justify-center transition cursor-pointer ${
              activeView === 'plugins'
                ? 'text-[var(--app-text-primary)] bg-[var(--app-active)]'
                : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
            }`}
            title="Plugins"
          >
            <PuzzlePiece size={20} weight={activeView === 'plugins' ? 'fill' : 'regular'} />
          </button>
        )}

        {/* Active Plugin Shortcuts */}
        {hasAnyActivePluginShortcut && (
          <>
            <div className="w-6 h-px bg-[var(--app-divider)] my-1" />
            {isFocusEnabled && onOpenFocusMode && (
              <button
                type="button"
                onClick={onOpenFocusMode}
                aria-label="Modo Focus"
                aria-current={activeView === 'focus-mode' ? 'page' : undefined}
                className={`relative w-9 h-9 rounded-md flex items-center justify-center transition cursor-pointer ${
                  activeView === 'focus-mode'
                    ? 'text-[var(--app-accent)] bg-[var(--app-accent-soft)]'
                    : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
                }`}
                title={isFocusLive ? 'Modo Focus (En curso)' : 'Modo Focus'}
              >
                <Headphones size={20} weight={activeView === 'focus-mode' || isFocusLive ? 'fill' : 'regular'} />
                {isFocusLive && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--app-accent)] ring-2 ring-[var(--obsidian-ribbon-bg)] animate-pulse" />
                )}
              </button>
            )}

            {isQuickInboxEnabled && onOpenQuickInbox && (
              <button
                type="button"
                onClick={onOpenQuickInbox}
                aria-label="Bandeja de Ideas"
                aria-current={activeView === 'quick-inbox' ? 'page' : undefined}
                className={`w-9 h-9 rounded-md flex items-center justify-center transition cursor-pointer ${
                  activeView === 'quick-inbox'
                    ? 'text-[var(--app-accent)] bg-[var(--app-accent-soft)]'
                    : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
                }`}
                title="Bandeja de Ideas (Privado)"
              >
                <Tray size={20} weight={activeView === 'quick-inbox' ? 'fill' : 'regular'} />
              </button>
            )}
          </>
        )}
      </div>

      {/* Bottom tools: Notifications, Sync status, Theme, User Avatar, Trash, Settings */}
      <div className="flex flex-col items-center gap-1.5 w-full px-1">
        {/* Centro de Notificaciones */}
        {onToggleNotifications && (
          <button
            type="button"
            onClick={onToggleNotifications}
            aria-label={
              notificationsDnd
                ? 'Notificaciones (No Molestar activo)'
                : unreadNotificationsCount > 0
                ? `Notificaciones (${unreadNotificationsCount} sin leer)`
                : 'Notificaciones'
            }
            aria-expanded={notificationsOpen}
            aria-controls="seven-notification-center"
            className={`relative w-9 h-9 rounded-md flex items-center justify-center transition cursor-pointer ${
              notificationsOpen
                ? 'text-[var(--app-text-primary)] bg-[var(--app-active)]'
                : notificationsDnd
                ? 'text-amber-500 hover:bg-[var(--app-hover)]'
                : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)]'
            }`}
            title={
              notificationsDnd
                ? 'Notificaciones (No Molestar activo · Ctrl+Shift+N)'
                : unreadNotificationsCount > 0
                ? `Notificaciones (${unreadNotificationsCount} sin leer · Ctrl+Shift+N)`
                : 'Notificaciones (Ctrl+Shift+N)'
            }
          >
            {notificationsDnd ? (
              <BellSlash size={19} weight={notificationsOpen ? 'fill' : 'regular'} />
            ) : (
              <Bell size={19} weight={notificationsOpen ? 'fill' : 'regular'} />
            )}
            {notificationsDnd ? (
              <span
                className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-400 ring-2 ring-[var(--obsidian-ribbon-bg)]"
                aria-hidden="true"
              />
            ) : (
              unreadNotificationsCount > 0 && (
                <span className="absolute top-0.5 right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[var(--app-accent)] text-white text-[10px] font-bold tabular-nums flex items-center justify-center leading-none shadow-sm">
                  {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                </span>
              )
            )}
          </button>
        )}

        {/* Team Member / User Profile Switcher (with animated sync glow ring & corner status dot) */}
        {currentMember && (
          <div className="w-9 h-9 flex items-center justify-center">
            <TeamMemberSwitcher
              variant="circular"
              popoverDirection="up"
              currentMember={currentMember}
              onSelectMember={(id) => onSelectMember && onSelectMember(id)}
              privateNotesCount={privateNotesCount}
              authUser={authUser}
              syncStatus={syncStatus}
              onForceSync={onForceSync}
              onOpenAuthModal={onOpenAuthModal}
              onOpenProfileModal={onOpenProfileModal}
              onOpenUserManagementModal={onOpenUserManagementModal}
              onSignOut={onSignOut}
            />
          </div>
        )}

        {/* Papelera */}
        <button
          type="button"
          onClick={onOpenTrash}
          aria-label="Papelera"
          aria-current={activeView === 'trash' ? 'page' : undefined}
          className={`w-9 h-9 rounded-md flex items-center justify-center transition cursor-pointer ${
            activeView === 'trash'
              ? 'text-rose-500 bg-rose-500/15'
              : 'text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-rose-500/10'
          }`}
          title="Papelera"
        >
          <Trash size={19} />
        </button>

        {/* Ajustes */}
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Ajustes"
          className="w-9 h-9 rounded-md flex items-center justify-center text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-[var(--app-hover)] transition cursor-pointer"
          title="Ajustes"
        >
          <Gear size={19} />
        </button>
      </div>
    </nav>
  )
}
