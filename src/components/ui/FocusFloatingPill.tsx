import {
  Headphones,
  Play,
  Pause,
  SpeakerHigh,
  SpeakerLow,
  SpeakerSlash,
  Timer,
  X
} from '@phosphor-icons/react'
import {
  getFocusTrackById,
  getYouTubeThumbnailUrl,
  parseYouTubeUrl
} from '../../lib/plugins'
import { usePluginsStore } from '../../store/usePluginsStore'

export interface FocusFloatingPillProps {
  onOpenFocusMode?: () => void
}

const PRISM_GRADIENT =
  'linear-gradient(135deg, var(--prism-1) 0%, var(--prism-2) 60%, var(--prism-3) 100%)'

const PRISM_GLOW =
  '0 0 12px -2px color-mix(in srgb, var(--prism-1) 50%, transparent)'

function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/**
 * Obsidian Prism floating pill shown outside the Focus Mode view.
 * Audio and Pomodoro are controlled independently so pausing one never disrupts the other.
 */
export function FocusFloatingPill({ onOpenFocusMode }: FocusFloatingPillProps) {
  const focusEnabled = usePluginsStore((s) => s.enabledPlugins['focus-mode'])
  const isPlaying = usePluginsStore((s) => s.isPlaying)
  const hasActiveSession = usePluginsStore((s) => s.hasActiveSession)
  const activeTrackId = usePluginsStore((s) => s.activeTrackId)
  const customStreamUrl = usePluginsStore((s) => s.customStreamUrl)
  const customTrackTitle = usePluginsStore((s) => s.customTrackTitle)
  const volume = usePluginsStore((s) => s.volume)
  const isMuted = usePluginsStore((s) => s.isMuted)
  const pomodoroRunning = usePluginsStore((s) => s.pomodoroRunning)
  const pomodoroHasActiveSession = usePluginsStore((s) => s.pomodoroHasActiveSession)
  const pomodoroRemainingSec = usePluginsStore((s) => s.pomodoroRemainingSec)

  const toggleFocusAudio = usePluginsStore((s) => s.toggleFocusAudio)
  const stopFocusAudio = usePluginsStore((s) => s.stopFocusAudio)
  const setVolume = usePluginsStore((s) => s.setVolume)
  const toggleMute = usePluginsStore((s) => s.toggleMute)
  const togglePomodoro = usePluginsStore((s) => s.togglePomodoro)
  const stopPomodoro = usePluginsStore((s) => s.stopPomodoro)

  const showAudio = hasActiveSession || isPlaying
  const showPomodoro = pomodoroHasActiveSession || pomodoroRunning

  if (!focusEnabled || (!showAudio && !showPomodoro)) {
    return null
  }

  const track = getFocusTrackById(activeTrackId)
  const parsedYt = activeTrackId === 'custom' ? parseYouTubeUrl(customStreamUrl) : null
  const ytThumb = parsedYt?.videoId ? getYouTubeThumbnailUrl(parsedYt.videoId) : null
  const displayLabel =
    activeTrackId === 'custom' && customTrackTitle
      ? customTrackTitle
      : parsedYt
      ? 'YouTube Audio'
      : track.label

  const effectiveVol = isMuted ? 0 : volume
  const volPercent = Math.round(effectiveVol * 100)

  const miniEq = [
    { h: 60, dur: '0.9s', delay: '0s' },
    { h: 100, dur: '1.1s', delay: '0.15s' },
    { h: 75, dur: '0.85s', delay: '0.3s' },
    { h: 90, dur: '1.05s', delay: '0.1s' }
  ]

  return (
    <div
      role="region"
      aria-label="Controles rápidos de Modo Focus"
      className="fixed bottom-4 right-4 z-[60] max-w-[calc(100vw-2rem)]"
    >
      <div
        className="relative flex items-center gap-2 pl-1.5 pr-2 py-1.5 rounded-full bg-[var(--app-bg-overlay)]/92 backdrop-blur-xl border border-[var(--app-border-strong)] text-[var(--app-text-primary)] select-none transition-all duration-200"
        style={{
          backgroundImage: 'var(--prism-sheen)',
          boxShadow:
            'inset 0 1px 0 var(--prism-specular), 0 14px 36px -8px rgba(0, 0, 0, 0.48)'
        }}
      >
        {/* Top 1px Prism caustic highlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-6 top-0 h-px opacity-75"
          style={{
            background:
              'linear-gradient(90deg, transparent, var(--prism-1) 25%, var(--prism-2) 50%, var(--prism-3) 75%, transparent)'
          }}
        />

        {/* Audio Section (only when audio session is active) */}
        {showAudio && (
          <>
            <button
              type="button"
              onClick={onOpenFocusMode}
              title="Abrir Modo Focus"
              className="flex items-center gap-2.5 pr-1 rounded-full text-left group cursor-pointer min-w-0"
            >
              <span
                className="relative w-8 h-8 rounded-full overflow-hidden flex items-center justify-center shrink-0 text-white shadow-sm"
                style={{
                  background: PRISM_GRADIENT,
                  boxShadow: isPlaying ? PRISM_GLOW : undefined
                }}
              >
                {ytThumb ? (
                  <img src={ytThumb} alt="" className="w-full h-full object-cover" />
                ) : track.coverUrl ? (
                  <img src={track.coverUrl} alt="" className="w-full h-full object-cover" />
                ) : (
                  <Headphones size={15} weight="fill" />
                )}
              </span>

              <div className="flex flex-col min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-[12px] font-semibold tracking-tight text-[var(--app-text-primary)] group-hover:text-[var(--app-accent)] transition-colors max-w-[130px] truncate leading-tight">
                    {displayLabel}
                  </span>
                  {isPlaying && (
                    <span
                      aria-hidden="true"
                      className="inline-flex items-end gap-[2px] h-2.5 shrink-0"
                    >
                      {miniEq.map((bar, idx) => (
                        <span
                          key={idx}
                          className="sn-focus-eq-bar w-[2px] rounded-full"
                          style={{
                            height: `${bar.h}%`,
                            background: PRISM_GRADIENT,
                            '--eq-dur': bar.dur,
                            '--eq-delay': bar.delay
                          } as React.CSSProperties}
                        />
                      ))}
                    </span>
                  )}
                </div>
                <span className="text-[10px] text-[var(--app-text-muted)] leading-tight truncate">
                  {isPlaying ? 'Sonando' : 'Audio en pausa'}
                </span>
              </div>
            </button>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => void toggleFocusAudio()}
                aria-label={isPlaying ? 'Pausar sonido' : 'Reproducir sonido'}
                title={isPlaying ? 'Pausar sonido' : 'Reanudar sonido'}
                className={`w-7 h-7 rounded-full flex items-center justify-center transition cursor-pointer shrink-0 ${
                  isPlaying
                    ? 'text-white hover:opacity-95'
                    : 'bg-black/[0.06] dark:bg-white/[0.08] text-[var(--app-text-primary)] hover:bg-black/[0.1] dark:hover:bg-white/[0.14]'
                }`}
                style={
                  isPlaying
                    ? { background: PRISM_GRADIENT, boxShadow: PRISM_GLOW }
                    : undefined
                }
              >
                {isPlaying ? (
                  <Pause size={12} weight="fill" />
                ) : (
                  <Play size={12} weight="fill" className="translate-x-[0.5px]" />
                )}
              </button>

              {isPlaying && (
                <div className="group/vol flex items-center">
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={isMuted ? 'Activar sonido' : 'Silenciar'}
                    className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition cursor-pointer shrink-0"
                  >
                    {isMuted || volume === 0 ? (
                      <SpeakerSlash size={13} />
                    ) : volume < 0.5 ? (
                      <SpeakerLow size={13} />
                    ) : (
                      <SpeakerHigh size={13} />
                    )}
                  </button>

                  <div className="w-0 overflow-hidden group-hover/vol:w-16 group-focus-within/vol:w-16 transition-[width] duration-200 flex items-center">
                    <div className="relative w-14 mx-1 h-4 flex items-center">
                      <div className="w-full h-1 rounded-full bg-black/[0.15] dark:bg-white/[0.15] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${volPercent}%`, background: PRISM_GRADIENT }}
                        />
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={effectiveVol}
                        onChange={(e) => setVolume(parseFloat(e.target.value))}
                        aria-label="Volumen rápido"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {/* Independent Pomodoro Section */}
        {showPomodoro && (
          <div
            className={`flex items-center gap-1.5 shrink-0 ${
              showAudio ? 'pl-2 border-l border-[var(--app-border)]' : 'pl-1'
            }`}
          >
            {!showAudio && (
              <button
                type="button"
                onClick={onOpenFocusMode}
                title="Abrir Modo Focus"
                className="w-7 h-7 rounded-full flex items-center justify-center text-white shrink-0 cursor-pointer"
                style={{ background: PRISM_GRADIENT }}
              >
                <Timer size={14} weight="fill" />
              </button>
            )}

            <button
              type="button"
              onClick={togglePomodoro}
              aria-label={pomodoroRunning ? 'Pausar Pomodoro' : 'Reanudar Pomodoro'}
              title={pomodoroRunning ? 'Pausar Pomodoro' : 'Reanudar Pomodoro'}
              className="flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-black/[0.06] dark:bg-white/[0.07] hover:bg-black/[0.1] dark:hover:bg-white/[0.12] border border-[var(--app-border)] font-mono text-[11px] font-medium tabular-nums text-[var(--app-text-primary)] transition cursor-pointer shrink-0"
            >
              {showAudio && (
                <Timer
                  size={12}
                  weight="fill"
                  className={
                    pomodoroRunning
                      ? 'text-[var(--app-accent)] shrink-0'
                      : 'text-[var(--app-text-muted)] shrink-0'
                  }
                />
              )}
              <span>{formatTimer(pomodoroRemainingSec)}</span>
              {pomodoroRunning ? (
                <Pause size={10} weight="fill" className="text-[var(--app-text-secondary)]" />
              ) : (
                <Play size={10} weight="fill" className="text-[var(--app-accent)]" />
              )}
            </button>
          </div>
        )}

        {/* Dismiss / Stop All */}
        <button
          type="button"
          onClick={() => {
            if (showAudio) stopFocusAudio()
            if (showPomodoro) stopPomodoro()
          }}
          aria-label="Detener y cerrar"
          title="Detener y cerrar"
          className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition cursor-pointer shrink-0"
        >
          <X size={13} />
        </button>
      </div>
    </div>
  )
}
