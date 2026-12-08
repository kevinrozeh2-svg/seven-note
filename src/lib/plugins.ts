export type PluginId = 'focus-mode' | 'quick-inbox'

export type PluginCategory = 'productivity' | 'audio' | 'editor'

export interface PluginDefinition {
  id: PluginId
  name: string
  shortDescription: string
  category: PluginCategory
  version: string
  defaultEnabled: boolean
}

export const PLUGIN_REGISTRY: readonly PluginDefinition[] = [
  {
    id: 'focus-mode',
    name: 'Modo Focus',
    shortDescription: 'Sonidos ambientales, radio Lo-Fi, YouTube y Pomodoro',
    category: 'productivity',
    version: '1.1.0',
    defaultEnabled: false
  },
  {
    id: 'quick-inbox',
    name: 'Bandeja de Ideas',
    shortDescription: 'Post-its privados por usuario para ideas, enlaces o pendientes y convertirlos en notas o lienzos',
    category: 'productivity',
    version: '1.0.0',
    defaultEnabled: false
  }
] as const

export type FocusTrackKind = 'synth' | 'stream'

export type FocusTrackId =
  | 'rain'
  | 'brown'
  | 'wind'
  | 'fireplace'
  | 'binaural'
  | 'white'
  | 'ocean'
  | 'river'
  | 'city'
  | 'field'
  | 'dawn'
  | 'night'
  | 'lofi-radio'
  | 'ambient-radio'
  | 'custom'

export interface FocusTrackDefinition {
  id: FocusTrackId
  label: string
  subtitle: string
  kind: FocusTrackKind
  coverUrl?: string
  audioUrl?: string
  streamUrls?: string[]
}

export const FOCUS_TRACKS: readonly FocusTrackDefinition[] = [
  {
    id: 'rain',
    label: 'Lluvia',
    subtitle: 'Ambiente natural · Offline',
    kind: 'synth',
    coverUrl: '/focus-covers/rain.jpg'
  },
  {
    id: 'brown',
    label: 'Ruido marrón',
    subtitle: 'Grave y cálido · Offline',
    kind: 'synth',
    coverUrl: '/focus-covers/brown.jpg'
  },
  {
    id: 'wind',
    label: 'Bosque',
    subtitle: 'Brisa suave · Offline',
    kind: 'synth',
    coverUrl: '/focus-covers/wind.jpg'
  },
  {
    id: 'fireplace',
    label: 'Chimenea',
    subtitle: 'Fuego cálido · Offline',
    kind: 'synth',
    coverUrl: '/focus-covers/fireplace.jpg'
  },
  {
    id: 'binaural',
    label: 'Gamma 40Hz',
    subtitle: 'Concentración · Offline',
    kind: 'synth',
    coverUrl: '/focus-covers/binaural.jpg'
  },
  {
    id: 'white',
    label: 'Ruido blanco',
    subtitle: 'Suavizado · Offline',
    kind: 'synth',
    coverUrl: '/focus-covers/white.jpg'
  },
  {
    id: 'ocean',
    label: 'Océano',
    subtitle: 'Olas suaves · Offline',
    kind: 'synth',
    audioUrl: '/focus-sounds/ocean.mp3'
  },
  {
    id: 'river',
    label: 'Río',
    subtitle: 'Agua corriendo · Offline',
    kind: 'synth',
    audioUrl: '/focus-sounds/river.mp3'
  },
  {
    id: 'city',
    label: 'Ciudad',
    subtitle: 'Tráfico lejano · Offline',
    kind: 'synth',
    audioUrl: '/focus-sounds/city.mp3'
  },
  {
    id: 'field',
    label: 'Campo',
    subtitle: 'Viento entre árboles · Offline',
    kind: 'synth',
    audioUrl: '/focus-sounds/field.mp3'
  },
  {
    id: 'dawn',
    label: 'Amanecer',
    subtitle: 'Canto de aves · Offline',
    kind: 'synth',
    audioUrl: '/focus-sounds/dawn.mp3'
  },
  {
    id: 'night',
    label: 'Noche',
    subtitle: 'Pueblo nocturno · Offline',
    kind: 'synth',
    audioUrl: '/focus-sounds/night.mp3'
  },
  {
    id: 'lofi-radio',
    label: 'Lo-Fi Radio',
    subtitle: 'Beats instrumentales · Online',
    kind: 'stream',
    coverUrl: '/focus-covers/lofi-radio.jpg',
    streamUrls: [
      'https://ice2.somafm.com/groovesalad-128-mp3',
      'https://ice4.somafm.com/groovesalad-128-mp3',
      'https://streams.ilovemusic.de/iloveradio17.mp3'
    ]
  },
  {
    id: 'ambient-radio',
    label: 'Ambient Radio',
    subtitle: 'Drone & Space · Online',
    kind: 'stream',
    coverUrl: '/focus-covers/ambient-radio.jpg',
    streamUrls: [
      'https://ice2.somafm.com/dronezone-128-mp3',
      'https://ice4.somafm.com/dronezone-128-mp3',
      'https://ice2.somafm.com/deepspaceone-128-mp3'
    ]
  },
  {
    id: 'custom',
    label: 'YouTube / URL',
    subtitle: 'Enlace de YouTube o stream',
    kind: 'stream'
  }
] as const

export function getFocusTrackById(id: FocusTrackId): FocusTrackDefinition {
  return FOCUS_TRACKS.find((t) => t.id === id) ?? FOCUS_TRACKS[0]
}

export interface ParsedYouTubeSource {
  videoId: string | null
  playlistId: string | null
}

/**
 * Extracts YouTube videoId and/or playlistId from standard, mobile,
 * short (youtu.be), live, embed, shorts, and YouTube Music URLs.
 */
export function parseYouTubeUrl(rawUrl: string): ParsedYouTubeSource | null {
  const trimmed = rawUrl.trim()
  if (!trimmed) return null

  let url: URL
  try {
    url = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`)
  } catch {
    return null
  }

  const host = url.hostname.replace(/^www\./, '').replace(/^m\./, '').toLowerCase()
  const isYtHost =
    host === 'youtube.com' ||
    host === 'youtu.be' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com'

  if (!isYtHost) return null

  let videoId: string | null = null
  const playlistId = url.searchParams.get('list')

  if (host === 'youtu.be') {
    const seg = url.pathname.split('/').filter(Boolean)[0]
    if (seg && /^[a-zA-Z0-9_-]{11}$/.test(seg)) {
      videoId = seg
    }
  } else {
    const vParam = url.searchParams.get('v')
    if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) {
      videoId = vParam
    } else {
      const parts = url.pathname.split('/').filter(Boolean)
      if (
        parts.length >= 2 &&
        (parts[0] === 'embed' || parts[0] === 'live' || parts[0] === 'shorts' || parts[0] === 'v') &&
        /^[a-zA-Z0-9_-]{11}$/.test(parts[1])
      ) {
        videoId = parts[1]
      }
    }
  }

  if (!videoId && !playlistId) return null
  return { videoId, playlistId }
}

export function getYouTubeThumbnailUrl(videoId: string): string {
  return `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`
}

export interface SavedFocusTrack {
  id: string
  url: string
  title: string
  videoId?: string | null
  playlistId?: string | null
  createdAt: number
}

export interface FocusPlaylist {
  id: string
  name: string
  trackIds: string[]
  createdAt: number
}
