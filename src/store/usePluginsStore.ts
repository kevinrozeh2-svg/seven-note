import { create } from 'zustand'
import {
  PLUGIN_REGISTRY,
  parseYouTubeUrl,
  type FocusPlaylist,
  type FocusTrackId,
  type PluginId,
  type SavedFocusTrack
} from '../lib/plugins'
import { focusAudioEngine } from '../lib/focusAudioEngine'
import { toast } from '../lib/toast'

const STORAGE_KEY = 'seven_note_plugins_v1'

export type PomodoroPhase = 'focus' | 'break'
export type PomodoroAudioMode = 'none' | 'current' | FocusTrackId

interface PersistedPluginsConfig {
  enabledPlugins: Record<PluginId, boolean>
  activeTrackId: FocusTrackId
  volume: number
  isMuted: boolean
  customStreamUrl: string
  pomodoroFocusMinutes: number
  pomodoroBreakMinutes: number
  pomodoroAudioMode: PomodoroAudioMode
  dimUiOnFocus: boolean
  savedTracks: SavedFocusTrack[]
  playlists: FocusPlaylist[]
}

function getDefaultEnabledMap(): Record<PluginId, boolean> {
  const map = {} as Record<PluginId, boolean>
  for (const plugin of PLUGIN_REGISTRY) {
    map[plugin.id] = plugin.defaultEnabled
  }
  return map
}

function clampMinutes(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || Number.isNaN(value)) return fallback
  return Math.max(min, Math.min(max, Math.round(value)))
}

function loadPersistedConfig(): PersistedPluginsConfig {
  const defaults: PersistedPluginsConfig = {
    enabledPlugins: getDefaultEnabledMap(),
    activeTrackId: 'rain',
    volume: 0.45,
    isMuted: false,
    customStreamUrl: '',
    pomodoroFocusMinutes: 25,
    pomodoroBreakMinutes: 5,
    pomodoroAudioMode: 'none',
    dimUiOnFocus: false,
    savedTracks: [],
    playlists: []
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaults
    const parsed = JSON.parse(raw) as Partial<PersistedPluginsConfig> & {
      pomodoroPreset?: number
    }
    const focusMin = clampMinutes(
      parsed.pomodoroFocusMinutes ?? parsed.pomodoroPreset ?? defaults.pomodoroFocusMinutes,
      1,
      180,
      defaults.pomodoroFocusMinutes
    )
    const breakMin = clampMinutes(
      parsed.pomodoroBreakMinutes ?? defaults.pomodoroBreakMinutes,
      1,
      60,
      defaults.pomodoroBreakMinutes
    )
    return {
      ...defaults,
      ...parsed,
      enabledPlugins: {
        ...defaults.enabledPlugins,
        ...(parsed.enabledPlugins || {})
      },
      volume:
        typeof parsed.volume === 'number' && !Number.isNaN(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : defaults.volume,
      pomodoroFocusMinutes: focusMin,
      pomodoroBreakMinutes: breakMin,
      pomodoroAudioMode: parsed.pomodoroAudioMode ?? defaults.pomodoroAudioMode,
      savedTracks: Array.isArray(parsed.savedTracks) ? parsed.savedTracks : [],
      playlists: Array.isArray(parsed.playlists) ? parsed.playlists : []
    }
  } catch {
    return defaults
  }
}

function savePersistedConfig(config: PersistedPluginsConfig): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(config))
  } catch {
    // ignore storage quota errors
  }
}

let pomodoroIntervalId: ReturnType<typeof setInterval> | null = null

function clearPomodoroInterval(): void {
  if (pomodoroIntervalId !== null) {
    clearInterval(pomodoroIntervalId)
    pomodoroIntervalId = null
  }
}

export interface PluginsStoreState extends PersistedPluginsConfig {
  // Runtime-only audio state
  isPlaying: boolean
  hasActiveSession: boolean
  isLoadingStream: boolean
  streamError: string | null
  customTrackTitle: string | null
  activeSavedTrackId: string | null
  activePlaylistId: string | null

  // Runtime Pomodoro state
  pomodoroPhase: PomodoroPhase
  pomodoroRemainingSec: number
  pomodoroRunning: boolean
  pomodoroHasActiveSession: boolean

  // Plugin registry actions
  togglePlugin: (id: PluginId) => void
  setPluginEnabled: (id: PluginId, enabled: boolean) => void

  // Audio actions
  playFocusAudio: (trackId?: FocusTrackId) => Promise<void>
  pauseFocusAudio: () => void
  stopFocusAudio: () => void
  toggleFocusAudio: () => Promise<void>
  selectTrack: (trackId: FocusTrackId) => Promise<void>
  setVolume: (volume: number) => void
  toggleMute: () => void
  setCustomStreamUrl: (url: string) => void

  // Saved YouTube / Stream Library & Playlists
  saveTrackFromUrl: (url: string, title?: string, targetPlaylistId?: string | null) => SavedFocusTrack | null
  removeSavedTrack: (trackId: string) => void
  playSavedTrack: (trackId: string, playlistId?: string | null) => Promise<void>
  cycleSavedTrack: (direction: -1 | 1) => Promise<void>
  createPlaylist: (name: string) => FocusPlaylist | null
  deletePlaylist: (playlistId: string) => void
  toggleTrackInPlaylist: (playlistId: string, trackId: string) => void
  setActivePlaylistId: (playlistId: string | null) => void

  // Pomodoro actions
  setPomodoroFocusMinutes: (minutes: number) => void
  setPomodoroBreakMinutes: (minutes: number) => void
  applyPomodoroPreset: (focusMinutes: number, breakMinutes: number) => void
  setPomodoroPhase: (phase: PomodoroPhase) => void
  togglePomodoro: () => void
  resetPomodoro: () => void
  stopPomodoro: () => void
  setPomodoroAudioMode: (mode: PomodoroAudioMode) => void
  setDimUiOnFocus: (enabled: boolean) => void
}

const initial = loadPersistedConfig()

function persistSnapshot(state: PluginsStoreState): void {
  savePersistedConfig({
    enabledPlugins: state.enabledPlugins,
    activeTrackId: state.activeTrackId,
    volume: state.volume,
    isMuted: state.isMuted,
    customStreamUrl: state.customStreamUrl,
    pomodoroFocusMinutes: state.pomodoroFocusMinutes,
    pomodoroBreakMinutes: state.pomodoroBreakMinutes,
    pomodoroAudioMode: state.pomodoroAudioMode,
    dimUiOnFocus: state.dimUiOnFocus,
    savedTracks: state.savedTracks,
    playlists: state.playlists
  })
}

export const usePluginsStore = create<PluginsStoreState>((set, get) => {
  const ensurePomodoroTicker = () => {
    clearPomodoroInterval()
    pomodoroIntervalId = setInterval(() => {
      const state = get()
      if (!state.pomodoroRunning) {
        clearPomodoroInterval()
        return
      }
      if (state.pomodoroRemainingSec <= 1) {
        clearPomodoroInterval()
        focusAudioEngine.playChime()
        const finishedFocus = state.pomodoroPhase === 'focus'
        const nextPhase: PomodoroPhase = finishedFocus ? 'break' : 'focus'
        const nextSec = finishedFocus
          ? state.pomodoroBreakMinutes * 60
          : state.pomodoroFocusMinutes * 60

        set({
          pomodoroRunning: false,
          pomodoroHasActiveSession: false,
          pomodoroPhase: nextPhase,
          pomodoroRemainingSec: nextSec
        })

        toast.success(
          finishedFocus
            ? 'Sesión de enfoque completada. Toca un descanso.'
            : 'Descanso terminado. Listo para volver a enfocar.'
        )
        return
      }
      set({ pomodoroRemainingSec: state.pomodoroRemainingSec - 1 })
    }, 1000)
  }

  return {
    ...initial,
    isPlaying: false,
    hasActiveSession: false,
    isLoadingStream: false,
    streamError: null,
    customTrackTitle: null,
    activeSavedTrackId: null,
    activePlaylistId: null,
    pomodoroPhase: 'focus',
    pomodoroRemainingSec: initial.pomodoroFocusMinutes * 60,
    pomodoroRunning: false,
    pomodoroHasActiveSession: false,

    togglePlugin: (id) => {
      const next = !get().enabledPlugins[id]
      get().setPluginEnabled(id, next)
    },

    setPluginEnabled: (id, enabled) => {
      if (id === 'focus-mode' && !enabled) {
        focusAudioEngine.stop()
        clearPomodoroInterval()
        set((state) => {
          const updated: PluginsStoreState = {
            ...state,
            enabledPlugins: { ...state.enabledPlugins, [id]: false },
            isPlaying: false,
            hasActiveSession: false,
            isLoadingStream: false,
            streamError: null,
            customTrackTitle: null,
            pomodoroRunning: false,
            pomodoroHasActiveSession: false
          }
          persistSnapshot(updated)
          return updated
        })
        return
      }

      set((state) => {
        const updated: PluginsStoreState = {
          ...state,
          enabledPlugins: { ...state.enabledPlugins, [id]: enabled }
        }
        persistSnapshot(updated)
        return updated
      })
    },

    playFocusAudio: async (trackId) => {
      const state = get()
      const targetTrack = trackId ?? state.activeTrackId
      if (trackId && trackId !== state.activeTrackId) {
        set((s) => {
          const updated = { ...s, activeTrackId: trackId, streamError: null }
          persistSnapshot(updated)
          return updated
        })
      } else {
        set({ streamError: null })
      }

      const currentQueue = (() => {
        const s = get()
        if (targetTrack !== 'custom') return []
        if (s.activePlaylistId) {
          const pl = s.playlists.find((p) => p.id === s.activePlaylistId)
          return pl ? pl.trackIds : []
        }
        return s.savedTracks.map((t) => t.id)
      })()

      const shouldAutoAdvance =
        targetTrack === 'custom' && currentQueue.length > 1 && Boolean(get().activeSavedTrackId)

      const ok = await focusAudioEngine.play(targetTrack, {
        volume: get().volume,
        muted: get().isMuted,
        customStreamUrl: get().customStreamUrl,
        loopSingleVideo: !shouldAutoAdvance,
        onEnded: shouldAutoAdvance
          ? () => {
              void get().cycleSavedTrack(1)
            }
          : undefined,
        onStatus: ({ isLoading, error, title }) => {
          set((s) => {
            let nextSavedTracks = s.savedTracks
            // Auto-update saved track's title once YouTube reports the real title
            if (title && targetTrack === 'custom') {
              const currentUrl = s.customStreamUrl.trim()
              const idx = s.savedTracks.findIndex(
                (t) => t.id === s.activeSavedTrackId || t.url === currentUrl
              )
              if (idx !== -1 && s.savedTracks[idx].title !== title) {
                nextSavedTracks = s.savedTracks.map((t, i) =>
                  i === idx ? { ...t, title } : t
                )
              }
            }
            const updated: PluginsStoreState = {
              ...s,
              isLoadingStream: isLoading,
              streamError: error,
              customTrackTitle: title !== undefined ? title : s.customTrackTitle,
              savedTracks: nextSavedTracks
            }
            if (nextSavedTracks !== s.savedTracks) {
              persistSnapshot(updated)
            }
            return updated
          })
        }
      })

      set((s) => ({
        isPlaying: ok,
        hasActiveSession: ok ? true : s.hasActiveSession
      }))
    },

    pauseFocusAudio: () => {
      focusAudioEngine.pause()
      set({ isPlaying: false, isLoadingStream: false })
    },

    stopFocusAudio: () => {
      focusAudioEngine.stop()
      set({
        isPlaying: false,
        hasActiveSession: false,
        isLoadingStream: false,
        streamError: null
      })
    },

    toggleFocusAudio: async () => {
      const { isPlaying, isLoadingStream } = get()
      if (isPlaying || isLoadingStream) {
        get().pauseFocusAudio()
      } else {
        await get().playFocusAudio()
      }
    },

    selectTrack: async (trackId) => {
      const wasPlaying = get().isPlaying || get().isLoadingStream
      set((state) => {
        const updated = {
          ...state,
          activeTrackId: trackId,
          streamError: null,
          customTrackTitle: trackId === 'custom' ? state.customTrackTitle : null
        }
        persistSnapshot(updated)
        return updated
      })
      if (wasPlaying) {
        await get().playFocusAudio(trackId)
      }
    },

    setVolume: (volume) => {
      const clamped = Math.max(0, Math.min(1, volume))
      const nextMuted = clamped === 0 ? true : false
      focusAudioEngine.setVolume(clamped, nextMuted)
      set((state) => {
        const updated = { ...state, volume: clamped, isMuted: nextMuted }
        persistSnapshot(updated)
        return updated
      })
    },

    toggleMute: () => {
      const nextMuted = !get().isMuted
      focusAudioEngine.setVolume(get().volume, nextMuted)
      set((state) => {
        const updated = { ...state, isMuted: nextMuted }
        persistSnapshot(updated)
        return updated
      })
    },

    setCustomStreamUrl: (url) => {
      set((state) => {
        const trimmed = url.trim()
        const matchingSaved = state.savedTracks.find((t) => t.url === trimmed)
        const updated: PluginsStoreState = {
          ...state,
          customStreamUrl: url,
          activeSavedTrackId: matchingSaved ? matchingSaved.id : null
        }
        persistSnapshot(updated)
        return updated
      })
    },

    saveTrackFromUrl: (rawUrl, customTitle, targetPlaylistId) => {
      const trimmed = rawUrl.trim()
      if (!trimmed) return null

      const yt = parseYouTubeUrl(trimmed)
      const state = get()

      // Deduplicate by videoId (if YouTube) or exact URL
      const existing = state.savedTracks.find(
        (t) =>
          t.url === trimmed ||
          (yt?.videoId && t.videoId && t.videoId === yt.videoId)
      )

      const fallbackTitle =
        customTitle?.trim() ||
        (state.customStreamUrl.trim() === trimmed && state.customTrackTitle) ||
        (yt
          ? yt.playlistId && !yt.videoId
            ? 'Playlist de YouTube'
            : 'Vídeo de YouTube'
          : trimmed.replace(/^https?:\/\//, '').slice(0, 42))

      let track: SavedFocusTrack
      let nextSavedTracks = state.savedTracks

      if (existing) {
        track =
          customTitle?.trim() && existing.title !== customTitle.trim()
            ? { ...existing, title: customTitle.trim() }
            : existing
        if (track !== existing) {
          nextSavedTracks = state.savedTracks.map((t) => (t.id === existing.id ? track : t))
        }
      } else {
        track = {
          id: `ft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          url: trimmed,
          title: fallbackTitle,
          videoId: yt?.videoId ?? null,
          playlistId: yt?.playlistId ?? null,
          createdAt: Date.now()
        }
        nextSavedTracks = [track, ...state.savedTracks]
      }

      let nextPlaylists = state.playlists
      if (targetPlaylistId) {
        nextPlaylists = state.playlists.map((pl) =>
          pl.id === targetPlaylistId && !pl.trackIds.includes(track.id)
            ? { ...pl, trackIds: [...pl.trackIds, track.id] }
            : pl
        )
      }

      set((s) => {
        const updated: PluginsStoreState = {
          ...s,
          savedTracks: nextSavedTracks,
          playlists: nextPlaylists,
          activeSavedTrackId:
            s.customStreamUrl.trim() === trimmed ? track.id : s.activeSavedTrackId
        }
        persistSnapshot(updated)
        return updated
      })

      toast.success(existing ? 'Actualizado en tus guardados' : 'Enlace guardado en Modo Focus')
      return track
    },

    removeSavedTrack: (trackId) => {
      set((s) => {
        const nextSavedTracks = s.savedTracks.filter((t) => t.id !== trackId)
        const nextPlaylists = s.playlists.map((pl) => ({
          ...pl,
          trackIds: pl.trackIds.filter((id) => id !== trackId)
        }))
        const updated: PluginsStoreState = {
          ...s,
          savedTracks: nextSavedTracks,
          playlists: nextPlaylists,
          activeSavedTrackId: s.activeSavedTrackId === trackId ? null : s.activeSavedTrackId
        }
        persistSnapshot(updated)
        return updated
      })
    },

    playSavedTrack: async (trackId, playlistId) => {
      const state = get()
      const track = state.savedTracks.find((t) => t.id === trackId)
      if (!track) return

      set((s) => {
        const updated: PluginsStoreState = {
          ...s,
          activeTrackId: 'custom',
          customStreamUrl: track.url,
          customTrackTitle: track.title,
          activeSavedTrackId: track.id,
          activePlaylistId: playlistId !== undefined ? playlistId : s.activePlaylistId,
          streamError: null
        }
        persistSnapshot(updated)
        return updated
      })

      await get().playFocusAudio('custom')
    },

    cycleSavedTrack: async (direction) => {
      const state = get()
      const poolIds = state.activePlaylistId
        ? state.playlists.find((p) => p.id === state.activePlaylistId)?.trackIds ?? []
        : state.savedTracks.map((t) => t.id)

      const validIds = poolIds.filter((id) => state.savedTracks.some((t) => t.id === id))
      if (validIds.length === 0) return

      const currentIdx = state.activeSavedTrackId
        ? validIds.indexOf(state.activeSavedTrackId)
        : -1
      const nextIdx =
        currentIdx === -1
          ? 0
          : (currentIdx + direction + validIds.length) % validIds.length
      await get().playSavedTrack(validIds[nextIdx], state.activePlaylistId)
    },

    createPlaylist: (rawName) => {
      const name = rawName.trim()
      if (!name) return null
      const playlist: FocusPlaylist = {
        id: `fpl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        trackIds: [],
        createdAt: Date.now()
      }
      set((s) => {
        const updated: PluginsStoreState = {
          ...s,
          playlists: [...s.playlists, playlist],
          activePlaylistId: playlist.id
        }
        persistSnapshot(updated)
        return updated
      })
      toast.success(`Playlist "${name}" creada`)
      return playlist
    },

    deletePlaylist: (playlistId) => {
      set((s) => {
        const updated: PluginsStoreState = {
          ...s,
          playlists: s.playlists.filter((p) => p.id !== playlistId),
          activePlaylistId: s.activePlaylistId === playlistId ? null : s.activePlaylistId
        }
        persistSnapshot(updated)
        return updated
      })
    },

    toggleTrackInPlaylist: (playlistId, trackId) => {
      set((s) => {
        const nextPlaylists = s.playlists.map((pl) => {
          if (pl.id !== playlistId) return pl
          const exists = pl.trackIds.includes(trackId)
          return {
            ...pl,
            trackIds: exists
              ? pl.trackIds.filter((id) => id !== trackId)
              : [...pl.trackIds, trackId]
          }
        })
        const updated: PluginsStoreState = {
          ...s,
          playlists: nextPlaylists
        }
        persistSnapshot(updated)
        return updated
      })
    },

    setActivePlaylistId: (playlistId) => {
      set({ activePlaylistId: playlistId })
    },

    setPomodoroFocusMinutes: (minutes) => {
      const clamped = clampMinutes(minutes, 1, 180, get().pomodoroFocusMinutes)
      clearPomodoroInterval()
      set((state) => {
        const updated: PluginsStoreState = {
          ...state,
          pomodoroFocusMinutes: clamped,
          pomodoroRunning: false,
          pomodoroRemainingSec:
            state.pomodoroPhase === 'focus' ? clamped * 60 : state.pomodoroRemainingSec
        }
        persistSnapshot(updated)
        return updated
      })
    },

    setPomodoroBreakMinutes: (minutes) => {
      const clamped = clampMinutes(minutes, 1, 60, get().pomodoroBreakMinutes)
      clearPomodoroInterval()
      set((state) => {
        const updated: PluginsStoreState = {
          ...state,
          pomodoroBreakMinutes: clamped,
          pomodoroRunning: false,
          pomodoroRemainingSec:
            state.pomodoroPhase === 'break' ? clamped * 60 : state.pomodoroRemainingSec
        }
        persistSnapshot(updated)
        return updated
      })
    },

    applyPomodoroPreset: (focusMinutes, breakMinutes) => {
      const focusClamped = clampMinutes(focusMinutes, 1, 180, 25)
      const breakClamped = clampMinutes(breakMinutes, 1, 60, 5)
      clearPomodoroInterval()
      set((state) => {
        const updated: PluginsStoreState = {
          ...state,
          pomodoroFocusMinutes: focusClamped,
          pomodoroBreakMinutes: breakClamped,
          pomodoroRunning: false,
          pomodoroRemainingSec:
            state.pomodoroPhase === 'focus' ? focusClamped * 60 : breakClamped * 60
        }
        persistSnapshot(updated)
        return updated
      })
    },

    setPomodoroPhase: (phase) => {
      clearPomodoroInterval()
      const { pomodoroFocusMinutes, pomodoroBreakMinutes } = get()
      set({
        pomodoroPhase: phase,
        pomodoroRunning: false,
        pomodoroHasActiveSession: false,
        pomodoroRemainingSec:
          phase === 'focus' ? pomodoroFocusMinutes * 60 : pomodoroBreakMinutes * 60
      })
    },

    togglePomodoro: () => {
      const state = get()
      if (state.pomodoroRunning) {
        clearPomodoroInterval()
        // Only pause Pomodoro — never touch audio playback
        set({ pomodoroRunning: false })
        return
      }

      const isFreshFocusStart =
        state.pomodoroPhase === 'focus' &&
        !state.pomodoroHasActiveSession &&
        state.pomodoroRemainingSec === state.pomodoroFocusMinutes * 60

      set({ pomodoroRunning: true, pomodoroHasActiveSession: true })
      ensurePomodoroTicker()

      // Only trigger audio on a fresh Focus start if the user explicitly configured it
      if (isFreshFocusStart && state.pomodoroAudioMode !== 'none' && !state.isPlaying) {
        const targetTrack =
          state.pomodoroAudioMode === 'current'
            ? state.activeTrackId
            : state.pomodoroAudioMode
        void get().playFocusAudio(targetTrack)
      }
    },

    resetPomodoro: () => {
      clearPomodoroInterval()
      const { pomodoroPhase, pomodoroFocusMinutes, pomodoroBreakMinutes } = get()
      set({
        pomodoroRunning: false,
        pomodoroHasActiveSession: false,
        pomodoroRemainingSec:
          pomodoroPhase === 'focus' ? pomodoroFocusMinutes * 60 : pomodoroBreakMinutes * 60
      })
    },

    stopPomodoro: () => {
      clearPomodoroInterval()
      const { pomodoroPhase, pomodoroFocusMinutes, pomodoroBreakMinutes } = get()
      set({
        pomodoroRunning: false,
        pomodoroHasActiveSession: false,
        pomodoroRemainingSec:
          pomodoroPhase === 'focus' ? pomodoroFocusMinutes * 60 : pomodoroBreakMinutes * 60
      })
    },

    setPomodoroAudioMode: (mode) => {
      set((state) => {
        const updated = { ...state, pomodoroAudioMode: mode }
        persistSnapshot(updated)
        return updated
      })
    },

    setDimUiOnFocus: (enabled) => {
      set((state) => {
        const updated = { ...state, dimUiOnFocus: enabled }
        persistSnapshot(updated)
        return updated
      })
    }
  }
})
