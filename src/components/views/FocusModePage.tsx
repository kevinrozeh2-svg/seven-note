import { useState, useEffect, useMemo } from 'react'
import {
  Headphones,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  SpeakerHigh,
  SpeakerLow,
  SpeakerSlash,
  Timer,
  ArrowCounterClockwise,
  CloudRain,
  WaveSine,
  Wind,
  Fire,
  Waves,
  Drop,
  Buildings,
  Plant,
  SunHorizon,
  MoonStars,
  Brain,
  Radio,
  Planet,
  Waveform,
  LinkSimple,
  YoutubeLogo,
  CircleNotch,
  Check,
  Sparkle,
  Minus,
  Plus,
  BookmarkSimple,
  Playlist,
  ListPlus,
  Trash,
  X
} from '@phosphor-icons/react'
import {
  FOCUS_TRACKS,
  getFocusTrackById,
  getYouTubeThumbnailUrl,
  parseYouTubeUrl,
  type FocusTrackId
} from '../../lib/plugins'
import { usePluginsStore, type PomodoroAudioMode } from '../../store/usePluginsStore'
import {
  loadHomeWallpaperPrefs,
  subscribeHomeWallpaperPrefs,
  type HomeWallpaperPrefs
} from '../../lib/homeWallpapers'
import { AmbientGlowBackdrop } from '../ui/AmbientGlowBackdrop'

type SourceTab = 'offline' | 'online'

const PRISM_GRADIENT =
  'linear-gradient(135deg, var(--prism-1) 0%, var(--prism-2) 60%, var(--prism-3) 100%)'

const PRISM_GLOW_SHADOW =
  '0 0 14px -2px color-mix(in srgb, var(--prism-1) 48%, transparent)'

const PRISM_CARD_STYLE: React.CSSProperties = {
  backgroundImage: 'var(--prism-sheen)',
  boxShadow: 'inset 0 1px 0 var(--prism-specular), 0 14px 40px -10px rgba(0, 0, 0, 0.28)'
}

const PRISM_RIM_STYLE: React.CSSProperties = {
  background:
    'linear-gradient(90deg, transparent, var(--prism-1) 24%, var(--prism-2) 50%, var(--prism-3) 76%, var(--prism-4) 90%, transparent)'
}

function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds))
  const m = Math.floor(safe / 60)
  const s = safe % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function TrackIcon({ id, active, size = 16 }: { id: FocusTrackId; active: boolean; size?: number }) {
  const weight = active ? 'fill' : 'regular'
  switch (id) {
    case 'rain':
      return <CloudRain size={size} weight={weight} className="shrink-0" />
    case 'brown':
      return <Waveform size={size} weight={weight} className="shrink-0" />
    case 'wind':
      return <Wind size={size} weight={weight} className="shrink-0" />
    case 'fireplace':
      return <Fire size={size} weight={weight} className="shrink-0" />
    case 'ocean':
      return <Waves size={size} weight={weight} className="shrink-0" />
    case 'river':
      return <Drop size={size} weight={weight} className="shrink-0" />
    case 'city':
      return <Buildings size={size} weight={weight} className="shrink-0" />
    case 'field':
      return <Plant size={size} weight={weight} className="shrink-0" />
    case 'dawn':
      return <SunHorizon size={size} weight={weight} className="shrink-0" />
    case 'night':
      return <MoonStars size={size} weight={weight} className="shrink-0" />
    case 'binaural':
      return <Brain size={size} weight={weight} className="shrink-0" />
    case 'white':
      return <WaveSine size={size} weight={weight} className="shrink-0" />
    case 'lofi-radio':
      return <Radio size={size} weight={weight} className="shrink-0" />
    case 'ambient-radio':
      return <Planet size={size} weight={weight} className="shrink-0" />
    case 'custom':
      return <YoutubeLogo size={size} weight={weight} className="shrink-0" />
  }
}

export interface FocusModePageProps {
  wallpaperHandledByShell?: boolean
}

export function FocusModePage({
  wallpaperHandledByShell = false
}: FocusModePageProps) {
  const isPlaying = usePluginsStore((s) => s.isPlaying)
  const isLoadingStream = usePluginsStore((s) => s.isLoadingStream)
  const streamError = usePluginsStore((s) => s.streamError)
  const customTrackTitle = usePluginsStore((s) => s.customTrackTitle)
  const activeTrackId = usePluginsStore((s) => s.activeTrackId)
  const volume = usePluginsStore((s) => s.volume)
  const isMuted = usePluginsStore((s) => s.isMuted)
  const customStreamUrl = usePluginsStore((s) => s.customStreamUrl)

  const pomodoroFocusMinutes = usePluginsStore((s) => s.pomodoroFocusMinutes)
  const pomodoroBreakMinutes = usePluginsStore((s) => s.pomodoroBreakMinutes)
  const pomodoroPhase = usePluginsStore((s) => s.pomodoroPhase)
  const pomodoroRemainingSec = usePluginsStore((s) => s.pomodoroRemainingSec)
  const pomodoroRunning = usePluginsStore((s) => s.pomodoroRunning)
  const pomodoroAudioMode = usePluginsStore((s) => s.pomodoroAudioMode)

  const savedTracks = usePluginsStore((s) => s.savedTracks)
  const playlists = usePluginsStore((s) => s.playlists)
  const activeSavedTrackId = usePluginsStore((s) => s.activeSavedTrackId)
  const activePlaylistId = usePluginsStore((s) => s.activePlaylistId)

  const playFocusAudio = usePluginsStore((s) => s.playFocusAudio)
  const toggleFocusAudio = usePluginsStore((s) => s.toggleFocusAudio)
  const selectTrack = usePluginsStore((s) => s.selectTrack)
  const setVolume = usePluginsStore((s) => s.setVolume)
  const toggleMute = usePluginsStore((s) => s.toggleMute)
  const setCustomStreamUrl = usePluginsStore((s) => s.setCustomStreamUrl)
  const saveTrackFromUrl = usePluginsStore((s) => s.saveTrackFromUrl)
  const removeSavedTrack = usePluginsStore((s) => s.removeSavedTrack)
  const playSavedTrack = usePluginsStore((s) => s.playSavedTrack)
  const cycleSavedTrack = usePluginsStore((s) => s.cycleSavedTrack)
  const createPlaylist = usePluginsStore((s) => s.createPlaylist)
  const deletePlaylist = usePluginsStore((s) => s.deletePlaylist)
  const toggleTrackInPlaylist = usePluginsStore((s) => s.toggleTrackInPlaylist)
  const setActivePlaylistId = usePluginsStore((s) => s.setActivePlaylistId)
  const setPomodoroFocusMinutes = usePluginsStore((s) => s.setPomodoroFocusMinutes)
  const setPomodoroBreakMinutes = usePluginsStore((s) => s.setPomodoroBreakMinutes)
  const applyPomodoroPreset = usePluginsStore((s) => s.applyPomodoroPreset)
  const setPomodoroPhase = usePluginsStore((s) => s.setPomodoroPhase)
  const togglePomodoro = usePluginsStore((s) => s.togglePomodoro)
  const resetPomodoro = usePluginsStore((s) => s.resetPomodoro)
  const setPomodoroAudioMode = usePluginsStore((s) => s.setPomodoroAudioMode)

  // Match HomePage ambient glow preference
  const [wallpaperPrefs, setWallpaperPrefs] = useState<HomeWallpaperPrefs>(() =>
    loadHomeWallpaperPrefs()
  )

  useEffect(() => {
    return subscribeHomeWallpaperPrefs(setWallpaperPrefs)
  }, [])

  const currentTrack = getFocusTrackById(activeTrackId)
  const [sourceTab, setSourceTab] = useState<SourceTab>(() =>
    currentTrack.kind === 'stream' ? 'online' : 'offline'
  )
  const [isCreatingPlaylist, setIsCreatingPlaylist] = useState(false)
  const [newPlaylistName, setNewPlaylistName] = useState('')
  const [playlistMenuTrackId, setPlaylistMenuTrackId] = useState<string | null>(null)

  const presets = [
    { focus: 25, brk: 5 },
    { focus: 45, brk: 10 },
    { focus: 60, brk: 15 }
  ] as const
  const offlineTracks = FOCUS_TRACKS.filter((t) => t.kind === 'synth')
  const onlineTracks = FOCUS_TRACKS.filter((t) => t.kind === 'stream')

  const parsedYouTube = parseYouTubeUrl(customStreamUrl)
  const isCustomYouTube = activeTrackId === 'custom' && Boolean(parsedYouTube)
  const ytThumb = parsedYouTube?.videoId ? getYouTubeThumbnailUrl(parsedYouTube.videoId) : null

  const effectiveVol = isMuted ? 0 : volume
  const volPercent = Math.round(effectiveVol * 100)

  // Pomodoro progress ring math
  const totalPhaseSec =
    pomodoroPhase === 'focus' ? pomodoroFocusMinutes * 60 : pomodoroBreakMinutes * 60
  const progress = Math.max(0, Math.min(1, 1 - pomodoroRemainingSec / Math.max(1, totalPhaseSec)))
  const ringRadius = 74
  const ringCircumference = 2 * Math.PI * ringRadius
  const ringOffset = ringCircumference * (1 - progress)

  const heroTitle =
    activeTrackId === 'custom' && customTrackTitle
      ? customTrackTitle
      : isCustomYouTube
      ? 'YouTube Audio'
      : currentTrack.label

  const heroSubtitle = isLoadingStream
    ? isCustomYouTube
      ? 'Cargando audio de YouTube...'
      : 'Conectando con la emisora...'
    : isPlaying
    ? isCustomYouTube
      ? 'Reproduciendo desde YouTube'
      : `Reproduciendo · ${currentTrack.subtitle}`
    : currentTrack.subtitle

  const handlePlayCustomUrl = () => {
    if (!customStreamUrl.trim()) return
    void playFocusAudio('custom')
  }

  const handleSaveCurrentUrl = () => {
    if (!customStreamUrl.trim()) return
    saveTrackFromUrl(customStreamUrl, undefined, activePlaylistId)
  }

  const handleCreatePlaylistSubmit = () => {
    if (!newPlaylistName.trim()) return
    createPlaylist(newPlaylistName)
    setNewPlaylistName('')
    setIsCreatingPlaylist(false)
  }

  const activePlaylist = activePlaylistId
    ? playlists.find((p) => p.id === activePlaylistId) ?? null
    : null

  const visibleSavedTracks = useMemo(() => {
    if (!activePlaylist) return savedTracks
    return activePlaylist.trackIds
      .map((id) => savedTracks.find((t) => t.id === id))
      .filter((t): t is NonNullable<typeof t> => Boolean(t))
  }, [activePlaylist, savedTracks])

  const isCurrentUrlSaved = useMemo(() => {
    const trimmed = customStreamUrl.trim()
    if (!trimmed) return false
    const yt = parseYouTubeUrl(trimmed)
    return savedTracks.some(
      (t) => t.url === trimmed || (yt?.videoId && t.videoId && t.videoId === yt.videoId)
    )
  }, [customStreamUrl, savedTracks])

  const cycleTrack = (direction: -1 | 1) => {
    // If playing from saved YouTube/custom library with multiple items, cycle within the playlist/library
    if (activeTrackId === 'custom' && visibleSavedTracks.length > 1) {
      void cycleSavedTrack(direction)
      return
    }
    const pool = sourceTab === 'offline' ? offlineTracks : onlineTracks
    const currentIdx = pool.findIndex((t) => t.id === activeTrackId)
    const nextIdx =
      currentIdx === -1
        ? 0
        : (currentIdx + direction + pool.length) % pool.length
    const nextTrack = pool[nextIdx]
    if (nextTrack) {
      void selectTrack(nextTrack.id)
    }
  }

  const eqBars = [
    { h: 55, dur: '0.95s', delay: '0s' },
    { h: 85, dur: '1.15s', delay: '0.12s' },
    { h: 45, dur: '0.85s', delay: '0.24s' },
    { h: 100, dur: '1.05s', delay: '0.08s' },
    { h: 70, dur: '1.25s', delay: '0.32s' },
    { h: 90, dur: '0.9s', delay: '0.18s' },
    { h: 50, dur: '1.1s', delay: '0.4s' },
    { h: 95, dur: '0.98s', delay: '0.06s' },
    { h: 65, dur: '1.2s', delay: '0.28s' },
    { h: 80, dur: '0.88s', delay: '0.16s' },
    { h: 48, dur: '1.12s', delay: '0.36s' },
    { h: 75, dur: '1.02s', delay: '0.1s' },
    { h: 60, dur: '0.92s', delay: '0.22s' },
    { h: 88, dur: '1.18s', delay: '0.3s' }
  ]

  const sourceBadgeLabel = isCustomYouTube
    ? 'YouTube'
    : currentTrack.kind === 'synth'
    ? 'Offline'
    : 'Radio Online'

  return (
    <div
      className={`relative flex-1 flex flex-col h-full w-full overflow-hidden ${
        wallpaperHandledByShell ? 'bg-transparent' : 'bg-[var(--app-bg-primary)]'
      } text-[var(--app-text-primary)] select-none sn-view-enter`}
    >
      {wallpaperPrefs.showAmbientGlow && <AmbientGlowBackdrop variant="hero" />}

      {/* Scrollable Viewport */}
      <div className="relative z-10 flex-1 w-full overflow-y-auto overflow-x-hidden custom-scrollbar">
        <div className="min-h-full w-full max-w-[960px] mx-auto px-4 sm:px-8 pt-7 sm:pt-10 pb-10 flex flex-col gap-6">
          {/* Header — HomePage rhythm: Brand/Focus mark + title + Segmented Prism Pill */}
          <header className="flex flex-col items-start gap-3">
            <div className="flex items-center gap-3 flex-wrap">
              <div
                className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-white shadow-sm"
                style={{
                  background: PRISM_GRADIENT,
                  boxShadow: PRISM_GLOW_SHADOW
                }}
              >
                <Headphones size={15} weight="fill" />
              </div>
              <h1 className="text-lg sm:text-[21px] font-medium tracking-tight text-[var(--app-text-primary)]">
                Modo Focus
              </h1>
              {(isPlaying || pomodoroRunning) && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[var(--app-bg-overlay)]/85 backdrop-blur-md border border-[var(--app-border-strong)] text-[var(--app-text-primary)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--app-accent)] animate-pulse" />
                  <span>En curso</span>
                </span>
              )}
            </div>

            {/* HomePage-style Segmented Prism Pill (Sonidos Offline | Radios & YouTube) */}
            <div
              role="tablist"
              aria-label="Fuente de audio"
              className="inline-flex items-center p-1 rounded-full bg-[var(--app-bg-overlay)]/85 backdrop-blur-md border border-[var(--app-border-strong)]"
              style={{
                boxShadow: 'inset 0 1px 0 var(--prism-specular), 0 6px 20px -8px rgba(0,0,0,0.28)'
              }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={sourceTab === 'offline'}
                onClick={() => setSourceTab('offline')}
                className={`h-7 px-3.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                  sourceTab === 'offline'
                    ? 'text-white shadow-sm'
                    : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
                }`}
                style={
                  sourceTab === 'offline'
                    ? { background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }
                    : undefined
                }
              >
                <Sparkle size={13} weight={sourceTab === 'offline' ? 'fill' : 'regular'} />
                <span>Ambiente offline</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={sourceTab === 'online'}
                onClick={() => setSourceTab('online')}
                className={`h-7 px-3.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                  sourceTab === 'online'
                    ? 'text-white shadow-sm'
                    : 'text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
                }`}
                style={
                  sourceTab === 'online'
                    ? { background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }
                    : undefined
                }
              >
                <YoutubeLogo size={13} weight={sourceTab === 'online' ? 'fill' : 'regular'} />
                <span>Radios y YouTube</span>
              </button>
            </div>
          </header>

          {/* Main 2-Column Prism Glass Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT: Audio Prism Card */}
            <section
              aria-label="Reproductor de ambiente"
              className="sn-card relative lg:col-span-7 rounded-2xl bg-[var(--app-bg-overlay)]/90 backdrop-blur-xl border border-[var(--app-border-strong)] p-4 sm:p-5 space-y-4"
              style={PRISM_CARD_STYLE}
            >
              {/* Top 1px Theme-Adaptive Prism optical caustic rim */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-80"
                style={PRISM_RIM_STYLE}
              />

              {/* Studio Now Playing Deck */}
              <div
                className="relative overflow-hidden rounded-2xl border border-[var(--app-border-strong)]/70 bg-black/[0.04] dark:bg-white/[0.035] p-4 space-y-4"
                style={{
                  boxShadow: isPlaying
                    ? 'inset 0 1px 0 var(--prism-specular), 0 10px 28px -12px color-mix(in srgb, var(--prism-1) 35%, transparent)'
                    : 'inset 0 1px 0 var(--prism-specular)'
                }}
              >
                {/* Soft ambient wash behind active player */}
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute -top-12 -left-10 w-44 h-44 rounded-full blur-3xl transition-opacity duration-500 ${
                    isPlaying ? 'opacity-25' : 'opacity-10'
                  }`}
                  style={{ background: PRISM_GRADIENT }}
                />

                {/* Top Row: Cover Artwork + Metadata + Live Equalizer */}
                <div className="relative z-10 flex items-center gap-4">
                  {/* Cover Artwork Tile */}
                  <div
                    className="relative w-16 h-16 rounded-xl overflow-hidden shrink-0 flex items-center justify-center border border-white/15 shadow-md"
                    style={{
                      background: PRISM_GRADIENT,
                      boxShadow: isPlaying ? PRISM_GLOW_SHADOW : undefined
                    }}
                  >
                    {isCustomYouTube && ytThumb ? (
                      <img
                        src={ytThumb}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    ) : currentTrack.coverUrl ? (
                      <img
                        src={currentTrack.coverUrl}
                        alt={currentTrack.label}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <>
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 opacity-35"
                          style={{
                            background:
                              'radial-gradient(circle at 25% 20%, rgba(255,255,255,0.65), transparent 60%)'
                          }}
                        />
                        <span className="relative z-10 text-white drop-shadow-xs">
                          <TrackIcon id={activeTrackId} active={true} size={28} />
                        </span>
                      </>
                    )}
                  </div>

                  {/* Title, Badge, Subtitle + Live Equalizer */}
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--app-accent-soft)] text-[var(--app-accent)] shrink-0">
                        {sourceBadgeLabel}
                      </span>
                      {isLoadingStream && (
                        <span className="text-[10.5px] text-[var(--app-text-muted)] truncate">
                          Conectando...
                        </span>
                      )}
                    </div>

                    <div className="text-[15px] font-semibold tracking-tight text-[var(--app-text-primary)] truncate">
                      {heroTitle}
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[11.5px] text-[var(--app-text-muted)] truncate">
                        {heroSubtitle}
                      </span>

                      {/* Smooth Live Equalizer Visualizer */}
                      <div
                        aria-hidden="true"
                        className="hidden sm:flex items-end gap-[2.5px] h-4 shrink-0 px-1"
                      >
                        {eqBars.map((bar, idx) => (
                          <span
                            key={idx}
                            className={`w-[2.5px] rounded-full transition-opacity duration-300 ${
                              isPlaying ? 'sn-focus-eq-bar opacity-90' : 'opacity-25'
                            }`}
                            style={{
                              height: isPlaying ? `${bar.h}%` : '22%',
                              background: PRISM_GRADIENT,
                              '--eq-dur': bar.dur,
                              '--eq-delay': bar.delay
                            } as React.CSSProperties}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom Row: Transport Controls + Custom Volume Slider */}
                <div className="relative z-10 flex flex-wrap sm:flex-nowrap items-center gap-3 pt-3 border-t border-[var(--app-border)]">
                  {/* Transport Cluster */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => cycleTrack(-1)}
                      aria-label="Sonido anterior"
                      title="Anterior"
                      className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition cursor-pointer"
                    >
                      <SkipBack size={15} weight="fill" />
                    </button>

                    <button
                      type="button"
                      onClick={() => void toggleFocusAudio()}
                      aria-label={isPlaying ? 'Pausar audio' : 'Reproducir audio'}
                      className="w-10 h-10 rounded-full flex items-center justify-center text-white transition hover:scale-[1.04] active:scale-[0.98] cursor-pointer shrink-0"
                      style={{
                        background: PRISM_GRADIENT,
                        boxShadow: PRISM_GLOW_SHADOW
                      }}
                    >
                      {isLoadingStream ? (
                        <CircleNotch size={18} className="animate-spin" />
                      ) : isPlaying ? (
                        <Pause size={17} weight="fill" />
                      ) : (
                        <Play size={17} weight="fill" className="translate-x-[1px]" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => cycleTrack(1)}
                      aria-label="Siguiente sonido"
                      title="Siguiente"
                      className="w-8 h-8 rounded-full flex items-center justify-center text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08] transition cursor-pointer"
                    >
                      <SkipForward size={15} weight="fill" />
                    </button>
                  </div>

                  {/* Subtle Vertical Divider */}
                  <div className="hidden sm:block w-px h-5 bg-[var(--app-border)] shrink-0" />

                  {/* Custom Sleek Volume Slider */}
                  <div className="flex-1 min-w-[140px] flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={toggleMute}
                      aria-label={isMuted ? 'Activar sonido' : 'Silenciar'}
                      className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition cursor-pointer shrink-0"
                    >
                      {isMuted || volume === 0 ? (
                        <SpeakerSlash size={15} />
                      ) : volume < 0.5 ? (
                        <SpeakerLow size={15} />
                      ) : (
                        <SpeakerHigh size={15} />
                      )}
                    </button>

                    <div className="relative flex-1 h-5 flex items-center group">
                      <div className="w-full h-1 group-hover:h-1.5 rounded-full bg-black/[0.12] dark:bg-white/[0.12] overflow-hidden transition-[height] duration-150">
                        <div
                          className="h-full rounded-full transition-[width] duration-75"
                          style={{
                            width: `${volPercent}%`,
                            background: PRISM_GRADIENT
                          }}
                        />
                      </div>
                      <div
                        className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-[var(--app-accent)] shadow-sm transition-transform group-hover:scale-115"
                        style={{ left: `${volPercent}%` }}
                      />
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={effectiveVol}
                        onChange={(e) => setVolume(parseFloat(e.target.value))}
                        aria-label="Volumen del Modo Focus"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                    </div>

                    <span className="text-[11px] font-mono tabular-nums text-[var(--app-text-muted)] w-8 text-right shrink-0">
                      {volPercent}%
                    </span>
                  </div>
                </div>
              </div>

              {streamError && (
                <div className="text-xs text-amber-500 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3.5 py-2.5">
                  {streamError}
                </div>
              )}

              {/* Source Tab Content */}
              {sourceTab === 'offline' ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {offlineTracks.map((track) => {
                    const active = activeTrackId === track.id
                    return (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => void selectTrack(track.id)}
                        className={`group flex items-center gap-2.5 p-2 rounded-xl text-left transition cursor-pointer border ${
                          active
                            ? 'bg-[var(--app-accent-soft)] border-[var(--app-accent)]/50 text-[var(--app-text-primary)]'
                            : 'bg-black/[0.03] dark:bg-white/[0.03] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:bg-black/[0.06] dark:hover:bg-white/[0.06] hover:border-[var(--app-border-strong)] hover:text-[var(--app-text-primary)]'
                        }`}
                      >
                        <span
                          className={`relative w-9 h-9 rounded-lg overflow-hidden flex items-center justify-center shrink-0 border transition-all ${
                            active
                              ? 'border-[var(--app-accent)]/60 shadow-sm'
                              : 'border-white/10'
                          }`}
                          style={!track.coverUrl && active ? { background: PRISM_GRADIENT } : undefined}
                        >
                          {track.coverUrl ? (
                            <>
                              <img
                                src={track.coverUrl}
                                alt=""
                                loading="lazy"
                                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                              {active && isPlaying && (
                                <span className="absolute inset-0 bg-black/35 flex items-center justify-center">
                                  <Pause size={13} weight="fill" className="text-white" />
                                </span>
                              )}
                            </>
                          ) : (
                            <TrackIcon id={track.id} active={active} size={15} />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-medium truncate leading-tight">
                            {track.label}
                          </div>
                          <div className="text-[10px] text-[var(--app-text-muted)] truncate mt-0.5">
                            {track.subtitle.replace(' · Offline', '')}
                          </div>
                        </div>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {onlineTracks.map((track) => {
                      const active = activeTrackId === track.id
                      return (
                        <button
                          key={track.id}
                          type="button"
                          onClick={() => void selectTrack(track.id)}
                          className={`group flex items-center gap-2.5 p-2 rounded-xl text-left transition cursor-pointer border ${
                            active
                              ? 'bg-[var(--app-accent-soft)] border-[var(--app-accent)]/50 text-[var(--app-text-primary)]'
                              : 'bg-black/[0.03] dark:bg-white/[0.03] border-[var(--app-border)] text-[var(--app-text-secondary)] hover:bg-black/[0.06] dark:hover:bg-white/[0.06] hover:border-[var(--app-border-strong)] hover:text-[var(--app-text-primary)]'
                          }`}
                        >
                          <span
                            className={`relative w-9 h-9 rounded-lg overflow-hidden flex items-center justify-center shrink-0 border transition-all ${
                              active
                                ? 'border-[var(--app-accent)]/60 shadow-sm text-white'
                                : 'border-white/10 bg-black/[0.05] dark:bg-white/[0.06] text-[var(--app-text-secondary)] group-hover:text-[var(--app-text-primary)]'
                            }`}
                            style={!track.coverUrl && active ? { background: PRISM_GRADIENT } : undefined}
                          >
                            {track.coverUrl ? (
                              <>
                                <img
                                  src={track.coverUrl}
                                  alt=""
                                  loading="lazy"
                                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                                />
                                {active && isPlaying && (
                                  <span className="absolute inset-0 bg-black/35 flex items-center justify-center">
                                    <Pause size={13} weight="fill" className="text-white" />
                                  </span>
                                )}
                              </>
                            ) : (
                              <TrackIcon id={track.id} active={active} size={16} />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-medium truncate leading-tight">
                              {track.label}
                            </div>
                            <div className="text-[10px] text-[var(--app-text-muted)] truncate mt-0.5">
                              {track.id === 'custom'
                                ? 'YouTube o MP3'
                                : track.subtitle.replace(' · Online', '')}
                            </div>
                          </div>
                        </button>
                      )
                    })}
                  </div>

                  {/* YouTube / Custom Stream Input Bar */}
                  <div className="rounded-xl border border-[var(--app-border)] bg-black/[0.03] dark:bg-white/[0.03] p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="focus-custom-stream-url"
                        className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--app-text-secondary)]"
                      >
                        {parsedYouTube ? (
                          <YoutubeLogo size={14} weight="fill" className="text-red-500 shrink-0" />
                        ) : (
                          <LinkSimple size={13} className="text-[var(--app-text-muted)] shrink-0" />
                        )}
                        <span>Enlace de YouTube o stream de audio</span>
                      </label>

                      {customStreamUrl.trim() && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                          <Check size={10} weight="bold" />
                          {parsedYouTube
                            ? parsedYouTube.playlistId && !parsedYouTube.videoId
                              ? 'Playlist YouTube'
                              : 'YouTube listo'
                            : 'Stream directo'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        id="focus-custom-stream-url"
                        type="url"
                        value={customStreamUrl}
                        onChange={(e) => setCustomStreamUrl(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            handlePlayCustomUrl()
                          }
                        }}
                        placeholder="https://youtube.com/watch?v=... o https://stream.com/lofi.mp3"
                        className="flex-1 h-8 px-3 rounded-lg text-xs bg-[var(--app-bg-primary)]/85 border border-[var(--app-border-strong)] text-[var(--app-text-primary)] placeholder:text-[var(--app-text-muted)] outline-none focus:border-[var(--app-accent)] transition"
                      />
                      <button
                        type="button"
                        disabled={!customStreamUrl.trim()}
                        onClick={handleSaveCurrentUrl}
                        title={
                          activePlaylist
                            ? `Guardar en "${activePlaylist.name}"`
                            : 'Guardar enlace en tu biblioteca'
                        }
                        aria-label="Guardar enlace"
                        className={`h-8 px-2.5 rounded-lg text-xs font-medium border transition cursor-pointer shrink-0 inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed ${
                          isCurrentUrlSaved
                            ? 'bg-[var(--app-accent-soft)] border-[var(--app-accent)]/40 text-[var(--app-accent)]'
                            : 'bg-black/[0.04] dark:bg-white/[0.05] border-[var(--app-border-strong)] text-[var(--app-text-primary)] hover:bg-black/[0.08] dark:hover:bg-white/[0.1]'
                        }`}
                      >
                        <BookmarkSimple size={13} weight={isCurrentUrlSaved ? 'fill' : 'regular'} />
                        <span className="hidden sm:inline">
                          {isCurrentUrlSaved ? 'Guardado' : 'Guardar'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={!customStreamUrl.trim() || isLoadingStream}
                        onClick={handlePlayCustomUrl}
                        className="h-8 px-3.5 rounded-lg text-xs font-medium text-white hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer shrink-0 inline-flex items-center gap-1.5"
                        style={{ background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }}
                      >
                        <Play size={12} weight="fill" />
                        <span>Escuchar</span>
                      </button>
                    </div>
                  </div>

                  {/* Saved YouTube Links & Playlists Library */}
                  <div className="rounded-xl border border-[var(--app-border)] bg-black/[0.025] dark:bg-white/[0.025] p-3 space-y-3">
                    {/* Playlists Pills Bar */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setActivePlaylistId(null)}
                          className={`h-7 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                            activePlaylistId === null
                              ? 'text-white'
                              : 'bg-black/[0.05] dark:bg-white/[0.06] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
                          }`}
                          style={
                            activePlaylistId === null ? { background: PRISM_GRADIENT } : undefined
                          }
                        >
                          <BookmarkSimple size={12} weight={activePlaylistId === null ? 'fill' : 'regular'} />
                          <span>Guardados</span>
                          <span className="font-mono text-[10px] opacity-80">
                            {savedTracks.length}
                          </span>
                        </button>

                        {playlists.map((pl) => {
                          const isSelected = activePlaylistId === pl.id
                          return (
                            <div
                              key={pl.id}
                              className={`h-7 rounded-full text-[11px] font-medium inline-flex items-center transition ${
                                isSelected
                                  ? 'text-white pl-2.5 pr-1.5'
                                  : 'bg-black/[0.05] dark:bg-white/[0.06] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] px-2.5'
                              }`}
                              style={isSelected ? { background: PRISM_GRADIENT } : undefined}
                            >
                              <button
                                type="button"
                                onClick={() => setActivePlaylistId(pl.id)}
                                className="inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Playlist size={12} weight={isSelected ? 'fill' : 'regular'} />
                                <span className="max-w-[110px] truncate">{pl.name}</span>
                                <span className="font-mono text-[10px] opacity-80">
                                  {pl.trackIds.length}
                                </span>
                              </button>
                              {isSelected && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    deletePlaylist(pl.id)
                                  }}
                                  aria-label={`Eliminar playlist ${pl.name}`}
                                  title="Eliminar playlist"
                                  className="ml-1 w-4 h-4 rounded-full hover:bg-black/20 flex items-center justify-center cursor-pointer"
                                >
                                  <X size={10} weight="bold" />
                                </button>
                              )}
                            </div>
                          )
                        })}

                        {!isCreatingPlaylist ? (
                          <button
                            type="button"
                            onClick={() => setIsCreatingPlaylist(true)}
                            className="h-7 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 border border-dashed border-[var(--app-border-strong)] text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:border-[var(--app-accent)]/50 transition cursor-pointer"
                          >
                            <Plus size={11} weight="bold" />
                            <span>Playlist</span>
                          </button>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <input
                              type="text"
                              value={newPlaylistName}
                              onChange={(e) => setNewPlaylistName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault()
                                  handleCreatePlaylistSubmit()
                                } else if (e.key === 'Escape') {
                                  setIsCreatingPlaylist(false)
                                  setNewPlaylistName('')
                                }
                              }}
                              placeholder="Nombre..."
                              autoFocus
                              className="h-7 w-28 px-2.5 rounded-full text-[11px] bg-[var(--app-bg-primary)] border border-[var(--app-accent)] text-[var(--app-text-primary)] placeholder:text-[var(--app-text-muted)] outline-none"
                            />
                            <button
                              type="button"
                              onClick={handleCreatePlaylistSubmit}
                              aria-label="Crear playlist"
                              className="w-6 h-6 rounded-full flex items-center justify-center text-white cursor-pointer"
                              style={{ background: PRISM_GRADIENT }}
                            >
                              <Check size={11} weight="bold" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setIsCreatingPlaylist(false)
                                setNewPlaylistName('')
                              }}
                              aria-label="Cancelar"
                              className="w-6 h-6 rounded-full flex items-center justify-center text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] cursor-pointer"
                            >
                              <X size={11} />
                            </button>
                          </div>
                        )}
                      </div>

                      {activePlaylist && visibleSavedTracks.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            void playSavedTrack(visibleSavedTracks[0].id, activePlaylist.id)
                          }
                          className="h-6 px-2.5 rounded-full text-[10.5px] font-medium inline-flex items-center gap-1 bg-[var(--app-accent-soft)] text-[var(--app-accent)] hover:opacity-90 transition cursor-pointer shrink-0"
                        >
                          <Play size={10} weight="fill" />
                          <span>Reproducir</span>
                        </button>
                      )}
                    </div>

                    {/* Saved Tracks List */}
                    {visibleSavedTracks.length === 0 ? (
                      <div className="py-4 text-center text-[11.5px] text-[var(--app-text-muted)]">
                        {activePlaylist
                          ? `La playlist "${activePlaylist.name}" está vacía. Guarda un enlace arriba o añádelo desde Guardados.`
                          : 'Aún no tienes enlaces guardados. Pega un enlace de YouTube arriba y pulsa Guardar.'}
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-52 overflow-y-auto pr-0.5 custom-scrollbar">
                        {visibleSavedTracks.map((item) => {
                          const isCurrent =
                            activeTrackId === 'custom' &&
                            (activeSavedTrackId === item.id ||
                              customStreamUrl.trim() === item.url)
                          const thumb = item.videoId ? getYouTubeThumbnailUrl(item.videoId) : null
                          const menuOpen = playlistMenuTrackId === item.id

                          return (
                            <div key={item.id} className="space-y-1">
                              <div
                                className={`group flex items-center gap-2.5 px-2 py-1.5 rounded-lg border transition ${
                                  isCurrent
                                    ? 'bg-[var(--app-accent-soft)] border-[var(--app-accent)]/40'
                                    : 'bg-black/[0.02] dark:bg-white/[0.025] border-transparent hover:bg-black/[0.05] dark:hover:bg-white/[0.05] hover:border-[var(--app-border)]'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => void playSavedTrack(item.id, activePlaylistId)}
                                  className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
                                >
                                  <span className="relative w-10 h-7 rounded-md overflow-hidden bg-black/20 flex items-center justify-center shrink-0">
                                    {thumb ? (
                                      <img
                                        src={thumb}
                                        alt=""
                                        className="w-full h-full object-cover"
                                      />
                                    ) : (
                                      <YoutubeLogo size={14} className="text-[var(--app-text-muted)]" />
                                    )}
                                    <span
                                      className={`absolute inset-0 flex items-center justify-center bg-black/40 transition-opacity ${
                                        isCurrent && isPlaying
                                          ? 'opacity-100'
                                          : 'opacity-0 group-hover:opacity-100'
                                      }`}
                                    >
                                      {isCurrent && isPlaying ? (
                                        <Pause size={11} weight="fill" className="text-white" />
                                      ) : (
                                        <Play size={11} weight="fill" className="text-white" />
                                      )}
                                    </span>
                                  </span>

                                  <div className="min-w-0 flex-1">
                                    <div className="text-xs font-medium text-[var(--app-text-primary)] truncate">
                                      {item.title}
                                    </div>
                                    <div className="text-[10px] text-[var(--app-text-muted)] truncate">
                                      {item.videoId ? 'YouTube' : 'Stream'}
                                    </div>
                                  </div>
                                </button>

                                <div className="flex items-center gap-1 shrink-0">
                                  {playlists.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPlaylistMenuTrackId(menuOpen ? null : item.id)
                                      }
                                      aria-label="Añadir a playlist"
                                      title="Añadir o quitar de playlists"
                                      className={`w-6 h-6 rounded-md flex items-center justify-center transition cursor-pointer ${
                                        menuOpen
                                          ? 'bg-[var(--app-accent)] text-white'
                                          : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)] hover:bg-black/[0.06] dark:hover:bg-white/[0.08]'
                                      }`}
                                    >
                                      <ListPlus size={13} />
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (activePlaylist) {
                                        toggleTrackInPlaylist(activePlaylist.id, item.id)
                                      } else {
                                        removeSavedTrack(item.id)
                                      }
                                    }}
                                    aria-label={
                                      activePlaylist
                                        ? `Quitar de ${activePlaylist.name}`
                                        : 'Eliminar enlace guardado'
                                    }
                                    title={
                                      activePlaylist
                                        ? `Quitar de "${activePlaylist.name}"`
                                        : 'Eliminar de guardados'
                                    }
                                    className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                                  >
                                    <Trash size={13} />
                                  </button>
                                </div>
                              </div>

                              {/* Inline Playlist Assignment Chips */}
                              {menuOpen && playlists.length > 0 && (
                                <div className="flex items-center gap-1.5 flex-wrap px-2 py-1.5 rounded-lg bg-[var(--app-bg-primary)]/80 border border-[var(--app-border)]">
                                  <span className="text-[10px] text-[var(--app-text-muted)] mr-1">
                                    Playlists:
                                  </span>
                                  {playlists.map((pl) => {
                                    const inPl = pl.trackIds.includes(item.id)
                                    return (
                                      <button
                                        key={pl.id}
                                        type="button"
                                        onClick={() => toggleTrackInPlaylist(pl.id, item.id)}
                                        className={`h-5 px-2 rounded-full text-[10.5px] inline-flex items-center gap-1 transition cursor-pointer ${
                                          inPl
                                            ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)] font-medium'
                                            : 'bg-black/[0.05] dark:bg-white/[0.06] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
                                        }`}
                                      >
                                        {inPl && <Check size={9} weight="bold" />}
                                        <span>{pl.name}</span>
                                      </button>
                                    )
                                  })}
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* RIGHT: Pomodoro Prism Card */}
            <section
              aria-label="Temporizador Pomodoro"
              className="sn-card relative lg:col-span-5 rounded-2xl bg-[var(--app-bg-overlay)]/90 backdrop-blur-xl border border-[var(--app-border-strong)] p-4 sm:p-5 space-y-4"
              style={PRISM_CARD_STYLE}
            >
              {/* Top 1px Theme-Adaptive Prism optical caustic rim */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-4 top-0 h-px opacity-80"
                style={PRISM_RIM_STYLE}
              />

              {/* Pomodoro Header */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Timer
                    size={16}
                    className={
                      pomodoroRunning
                        ? 'text-[var(--app-accent)]'
                        : 'text-[var(--app-text-secondary)]'
                    }
                  />
                  <span className="text-xs font-semibold text-[var(--app-text-primary)]">
                    Pomodoro
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPomodoroPhase('focus')}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                      pomodoroPhase === 'focus'
                        ? 'bg-black/[0.08] dark:bg-white/[0.11] text-[var(--app-text-primary)]'
                        : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                    }`}
                  >
                    Focus
                  </button>
                  <button
                    type="button"
                    onClick={() => setPomodoroPhase('break')}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium transition cursor-pointer ${
                      pomodoroPhase === 'break'
                        ? 'bg-black/[0.08] dark:bg-white/[0.11] text-[var(--app-text-primary)]'
                        : 'text-[var(--app-text-muted)] hover:text-[var(--app-text-primary)]'
                    }`}
                  >
                    Descanso
                  </button>
                </div>
              </div>

              {/* Circular SVG Progress Ring + Clock */}
              <div className="relative flex items-center justify-center py-1">
                <svg
                  className="w-44 h-44 -rotate-90"
                  viewBox="0 0 168 168"
                  aria-hidden="true"
                >
                  <circle
                    cx="84"
                    cy="84"
                    r={ringRadius}
                    fill="none"
                    stroke="var(--app-border-strong)"
                    strokeWidth="4"
                  />
                  <circle
                    cx="84"
                    cy="84"
                    r={ringRadius}
                    fill="none"
                    stroke="var(--app-accent)"
                    strokeWidth="4.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    className="transition-[stroke-dashoffset] duration-500 ease-out"
                  />
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-mono text-4xl font-semibold tracking-tight tabular-nums text-[var(--app-text-primary)]">
                    {formatTimer(pomodoroRemainingSec)}
                  </span>
                  <span className="text-[11px] text-[var(--app-text-muted)] mt-1">
                    {pomodoroPhase === 'focus'
                      ? `Enfoque · ${pomodoroFocusMinutes} min`
                      : `Descanso · ${pomodoroBreakMinutes} min`}
                  </span>
                </div>
              </div>

              {/* Action Controls */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={togglePomodoro}
                  className={`flex-1 h-9 px-4 rounded-xl text-xs font-medium transition cursor-pointer ${
                    pomodoroRunning
                      ? 'bg-black/[0.08] dark:bg-white/[0.1] text-[var(--app-text-primary)] hover:bg-black/[0.12] dark:hover:bg-white/[0.14] border border-[var(--app-border-strong)]'
                      : 'text-white hover:opacity-95'
                  }`}
                  style={
                    !pomodoroRunning
                      ? { background: PRISM_GRADIENT, boxShadow: PRISM_GLOW_SHADOW }
                      : undefined
                  }
                >
                  {pomodoroRunning ? 'Pausar sesión' : 'Iniciar sesión'}
                </button>
                <button
                  type="button"
                  onClick={resetPomodoro}
                  aria-label="Reiniciar temporizador"
                  className="h-9 w-9 rounded-xl border border-[var(--app-border-strong)] bg-black/[0.04] dark:bg-white/[0.04] flex items-center justify-center text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] hover:bg-black/[0.08] dark:hover:bg-white/[0.08] transition cursor-pointer shrink-0"
                  title="Reiniciar"
                >
                  <ArrowCounterClockwise size={15} />
                </button>
              </div>

              {/* Preferences Footer */}
              <div className="pt-3.5 border-t border-[var(--app-border)] space-y-3 text-xs">
                {/* Quick Presets */}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--app-text-secondary)]">Presets rápidos</span>
                  <div className="flex items-center gap-1">
                    {presets.map((p) => {
                      const isActive =
                        pomodoroFocusMinutes === p.focus && pomodoroBreakMinutes === p.brk
                      return (
                        <button
                          key={p.focus}
                          type="button"
                          onClick={() => applyPomodoroPreset(p.focus, p.brk)}
                          className={`h-6 px-2.5 rounded-full text-[11px] font-mono transition cursor-pointer ${
                            isActive
                              ? 'text-white'
                              : 'bg-black/[0.05] dark:bg-white/[0.06] text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)]'
                          }`}
                          style={isActive ? { background: PRISM_GRADIENT } : undefined}
                        >
                          {p.focus}/{p.brk}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Custom Focus & Break Time Steppers */}
                <div className="grid grid-cols-2 gap-2">
                  {/* Focus Minutes */}
                  <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.03] border border-[var(--app-border)] px-2.5 py-2 space-y-1.5">
                    <span className="block text-[10.5px] text-[var(--app-text-muted)]">
                      Enfoque (min)
                    </span>
                    <div className="flex items-center justify-between gap-1">
                      <button
                        type="button"
                        aria-label="Restar minutos de enfoque"
                        onClick={() => setPomodoroFocusMinutes(pomodoroFocusMinutes - 5)}
                        className="w-6 h-6 rounded-md bg-black/[0.05] dark:bg-white/[0.06] hover:bg-black/[0.1] dark:hover:bg-white/[0.12] flex items-center justify-center text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] transition cursor-pointer shrink-0"
                      >
                        <Minus size={12} />
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={180}
                        aria-label="Minutos de enfoque"
                        value={pomodoroFocusMinutes}
                        onChange={(e) => {
                          const v = parseInt(e.target.value, 10)
                          if (!Number.isNaN(v)) setPomodoroFocusMinutes(v)
                        }}
                        className="w-12 text-center font-mono text-xs font-semibold text-[var(--app-text-primary)] bg-transparent outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <button
                        type="button"
                        aria-label="Sumar minutos de enfoque"
                        onClick={() => setPomodoroFocusMinutes(pomodoroFocusMinutes + 5)}
                        className="w-6 h-6 rounded-md bg-black/[0.05] dark:bg-white/[0.06] hover:bg-black/[0.1] dark:hover:bg-white/[0.12] flex items-center justify-center text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] transition cursor-pointer shrink-0"
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                  </div>

                  {/* Break Minutes */}
                  <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.03] border border-[var(--app-border)] px-2.5 py-2 space-y-1.5">
                    <span className="block text-[10.5px] text-[var(--app-text-muted)]">
                      Descanso (min)
                    </span>
                    <div className="flex items-center justify-between gap-1">
                      <button
                        type="button"
                        aria-label="Restar minutos de descanso"
                        onClick={() => setPomodoroBreakMinutes(pomodoroBreakMinutes - 1)}
                        className="w-6 h-6 rounded-md bg-black/[0.05] dark:bg-white/[0.06] hover:bg-black/[0.1] dark:hover:bg-white/[0.12] flex items-center justify-center text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] transition cursor-pointer shrink-0"
                      >
                        <Minus size={12} />
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        aria-label="Minutos de descanso"
                        value={pomodoroBreakMinutes}
                        onChange={(e) => {
                          const v = parseInt(e.target.value, 10)
                          if (!Number.isNaN(v)) setPomodoroBreakMinutes(v)
                        }}
                        className="w-12 text-center font-mono text-xs font-semibold text-[var(--app-text-primary)] bg-transparent outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                      />
                      <button
                        type="button"
                        aria-label="Sumar minutos de descanso"
                        onClick={() => setPomodoroBreakMinutes(pomodoroBreakMinutes + 1)}
                        className="w-6 h-6 rounded-md bg-black/[0.05] dark:bg-white/[0.06] hover:bg-black/[0.1] dark:hover:bg-white/[0.12] flex items-center justify-center text-[var(--app-text-secondary)] hover:text-[var(--app-text-primary)] transition cursor-pointer shrink-0"
                      >
                        <Plus size={12} />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Independent Audio-on-Pomodoro-Start Selector */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="pomodoro-audio-mode"
                    className="block text-[11px] text-[var(--app-text-secondary)]"
                  >
                    Al iniciar Pomodoro
                  </label>
                  <select
                    id="pomodoro-audio-mode"
                    value={pomodoroAudioMode}
                    onChange={(e) => setPomodoroAudioMode(e.target.value as PomodoroAudioMode)}
                    className="w-full h-8 px-2.5 rounded-lg text-xs bg-[var(--app-bg-primary)]/90 border border-[var(--app-border-strong)] text-[var(--app-text-primary)] outline-none focus:border-[var(--app-accent)] cursor-pointer"
                  >
                    <option value="none">Sin música (independiente)</option>
                    <option value="current">Reproducir pista actual</option>
                    {FOCUS_TRACKS.map((track) => (
                      <option key={track.id} value={track.id}>
                        Iniciar con: {track.label}
                      </option>
                    ))}
                  </select>
                  <p className="text-[10.5px] text-[var(--app-text-muted)] leading-snug">
                    La música y el Pomodoro son independientes: pausar uno no detiene al otro.
                  </p>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  )
}
