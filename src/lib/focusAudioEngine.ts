import {
  getFocusTrackById,
  parseYouTubeUrl,
  type FocusTrackId,
  type ParsedYouTubeSource
} from './plugins'

export interface FocusAudioStatus {
  isLoading: boolean
  error: string | null
  title?: string | null
}

type StatusCallback = (status: FocusAudioStatus) => void

interface YTPlayerInstance {
  playVideo: () => void
  pauseVideo: () => void
  stopVideo: () => void
  destroy: () => void
  setVolume: (vol: number) => void
  mute: () => void
  unMute: () => void
  getPlayerState?: () => number
  getVideoData?: () => { title?: string; video_id?: string }
}

interface YTGlobal {
  Player: new (
    el: HTMLElement | string,
    config: {
      height?: string | number
      width?: string | number
      videoId?: string
      playerVars?: Record<string, string | number>
      events?: {
        onReady?: (e: { target: YTPlayerInstance }) => void
        onStateChange?: (e: { data: number; target: YTPlayerInstance }) => void
        onError?: (e: { data: number }) => void
      }
    }
  ) => YTPlayerInstance
  PlayerState?: {
    PLAYING: number
    PAUSED: number
    BUFFERING: number
    ENDED: number
  }
}

declare global {
  interface Window {
    YT?: YTGlobal
    onYouTubeIframeAPIReady?: () => void
  }
}

let ytApiPromise: Promise<YTGlobal> | null = null

function loadYouTubeIframeApi(): Promise<YTGlobal> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('No window'))
  }
  if (window.YT && typeof window.YT.Player === 'function') {
    return Promise.resolve(window.YT)
  }
  if (ytApiPromise) return ytApiPromise

  ytApiPromise = new Promise<YTGlobal>((resolve, reject) => {
    const timeout = setTimeout(() => {
      ytApiPromise = null
      reject(new Error('YouTube API timeout'))
    }, 10000)

    const prevReady = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timeout)
      prevReady?.()
      if (window.YT) {
        resolve(window.YT)
      } else {
        ytApiPromise = null
        reject(new Error('YouTube API unavailable'))
      }
    }

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src*="youtube.com/iframe_api"]'
    )
    if (!existingScript) {
      const script = document.createElement('script')
      script.src = 'https://www.youtube.com/iframe_api'
      script.async = true
      script.onerror = () => {
        clearTimeout(timeout)
        ytApiPromise = null
        reject(new Error('Failed to load YouTube IFrame API'))
      }
      document.head.appendChild(script)
    }
  })

  return ytApiPromise
}

function buildSourceKey(trackId: FocusTrackId, customStreamUrl?: string): string {
  if (trackId !== 'custom') return `track:${trackId}`
  const trimmed = (customStreamUrl || '').trim()
  const yt = parseYouTubeUrl(trimmed)
  if (yt) return `yt:${yt.videoId || ''}:${yt.playlistId || ''}`
  return `url:${trimmed}`
}

/**
 * Singleton audio engine for the Modo Focus plugin.
 * Supports true pause/resume without resetting YouTube or stream playback position.
 */
const SCAPES: FocusTrackId[] = ['ocean', 'river', 'city', 'field', 'dawn', 'night']

class FocusAudioEngine {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private activeNodes: AudioNode[] = []
  private synthTimers: ReturnType<typeof setTimeout>[] = []
  private audioEl: HTMLAudioElement | null = null
  private ytPlayer: YTPlayerInstance | null = null
  private ytHostEl: HTMLDivElement | null = null
  private ytReady = false

  private loadedKey: string | null = null
  private loadedKind: 'synth' | 'audio' | 'youtube' | null = null
  private isLoading = false
  private isPaused = false

  private currentVolume = 0.45
  private isMuted = false
  private activePlayToken = 0

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.ctx = new AudioCtx()
      this.masterGain = this.ctx.createGain()
      this.masterGain.gain.value = 0
      this.masterGain.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
    return this.ctx
  }

  private getEffectiveVolume(): number {
    return this.isMuted ? 0 : Math.max(0, Math.min(1, this.currentVolume))
  }

  public setVolume(volume: number, muted: boolean): void {
    this.currentVolume = Math.max(0, Math.min(1, volume))
    this.isMuted = muted
    const target = this.getEffectiveVolume()

    if (this.ctx && this.masterGain && this.loadedKind === 'synth' && this.ctx.state === 'running') {
      const now = this.ctx.currentTime
      this.masterGain.gain.cancelScheduledValues(now)
      this.masterGain.gain.setTargetAtTime(target * 0.42, now, 0.06)
    }

    if (this.audioEl) {
      this.audioEl.volume = target
    }

    if (this.ytPlayer && this.ytReady) {
      try {
        if (muted || target === 0) {
          this.ytPlayer.mute()
        } else {
          this.ytPlayer.unMute()
          this.ytPlayer.setVolume(Math.round(target * 100))
        }
      } catch {
        // ignore if player not ready
      }
    }
  }

  /**
   * True pause: keeps YouTube player / audio element / synth nodes alive
   * so resuming continues from the exact position without reloading.
   */
  public pause(): void {
    // If we were still in the middle of initial loading, cancel cleanly
    if (this.isLoading) {
      this.stop()
      return
    }

    this.isPaused = true

    if (this.loadedKind === 'youtube' && this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.pauseVideo()
      } catch {
        // ignore
      }
      return
    }

    if (this.loadedKind === 'audio' && this.audioEl) {
      try {
        this.audioEl.pause()
      } catch {
        // ignore
      }
      return
    }

    if (this.loadedKind === 'synth' && this.ctx && this.masterGain) {
      const now = this.ctx.currentTime
      this.masterGain.gain.cancelScheduledValues(now)
      this.masterGain.gain.setTargetAtTime(0, now, 0.04)
      const ctxRef = this.ctx
      setTimeout(() => {
        if (this.isPaused && ctxRef === this.ctx && this.loadedKind === 'synth') {
          void ctxRef.suspend().catch(() => {})
        }
      }, 90)
    }
  }

  /**
   * Full teardown: destroys active player/nodes and clears loaded state.
   */
  public stop(): void {
    this.activePlayToken += 1
    this.isLoading = false
    this.isPaused = false
    this.loadedKey = null
    this.loadedKind = null
    this.stopSynthNodes()
    this.stopAudioElement()
    this.stopYouTubePlayer()
  }

  private stopSynthNodes(): void {
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime
      this.masterGain.gain.cancelScheduledValues(now)
      this.masterGain.gain.setTargetAtTime(0, now, 0.04)
    }

    for (const t of this.synthTimers) clearTimeout(t)
    this.synthTimers = []

    const nodesToClean = this.activeNodes
    this.activeNodes = []

    setTimeout(() => {
      for (const node of nodesToClean) {
        try {
          if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
            ;(node as AudioScheduledSourceNode).stop()
          }
        } catch {
          // already stopped
        }
        try {
          node.disconnect()
        } catch {
          // ignore
        }
      }
    }, 120)
  }

  private stopAudioElement(): void {
    if (this.audioEl) {
      try {
        this.audioEl.pause()
        this.audioEl.removeAttribute('src')
        this.audioEl.load()
      } catch {
        // ignore
      }
      this.audioEl = null
    }
  }

  private stopYouTubePlayer(): void {
    this.ytReady = false
    if (this.ytPlayer) {
      try {
        this.ytPlayer.stopVideo()
        this.ytPlayer.destroy()
      } catch {
        // ignore
      }
      this.ytPlayer = null
    }
    if (this.ytHostEl) {
      try {
        this.ytHostEl.remove()
      } catch {
        // ignore
      }
      this.ytHostEl = null
    }
  }

  private async tryResumeExisting(): Promise<boolean> {
    this.isPaused = false
    if (this.loadedKind === 'youtube' && this.ytPlayer && this.ytReady) {
      try {
        const vol = Math.round(this.getEffectiveVolume() * 100)
        if (this.isMuted || vol === 0) {
          this.ytPlayer.mute()
        } else {
          this.ytPlayer.unMute()
          this.ytPlayer.setVolume(vol)
        }
        this.ytPlayer.playVideo()
        return true
      } catch {
        return false
      }
    }

    if (this.loadedKind === 'audio' && this.audioEl) {
      try {
        this.audioEl.volume = this.getEffectiveVolume()
        await this.audioEl.play()
        return true
      } catch {
        return false
      }
    }

    if (this.loadedKind === 'synth' && this.ctx && this.masterGain && this.activeNodes.length > 0) {
      try {
        if (this.ctx.state === 'suspended') {
          await this.ctx.resume()
        }
        const now = this.ctx.currentTime
        this.masterGain.gain.cancelScheduledValues(now)
        this.masterGain.gain.setTargetAtTime(this.getEffectiveVolume() * 0.42, now, 0.15)
        return true
      } catch {
        return false
      }
    }

    return false
  }

  public async play(
    trackId: FocusTrackId,
    options: {
      volume: number
      muted: boolean
      customStreamUrl?: string
      loopSingleVideo?: boolean
      onEnded?: () => void
      onStatus?: StatusCallback
    }
  ): Promise<boolean> {
    this.currentVolume = options.volume
    this.isMuted = options.muted

    const nextKey = buildSourceKey(trackId, options.customStreamUrl)

    // Fast path: resume the already-loaded source without restarting from 0:00
    if (!this.isLoading && this.loadedKey === nextKey && this.loadedKind) {
      const resumed = await this.tryResumeExisting()
      if (resumed) {
        options.onStatus?.({ isLoading: false, error: null })
        return true
      }
    }

    // Fresh load for a new track or after stop
    this.stop()
    const token = this.activePlayToken
    const track = getFocusTrackById(trackId)

    if (track.kind === 'synth') {
      options.onStatus?.({ isLoading: false, error: null, title: null })
      try {
        this.startSynth(trackId)
        this.loadedKey = nextKey
        this.loadedKind = 'synth'
        return true
      } catch {
        options.onStatus?.({
          isLoading: false,
          error: 'No se pudo iniciar el motor de audio del navegador.',
          title: null
        })
        return false
      }
    }

    // Check if custom URL is a YouTube link
    if (trackId === 'custom') {
      const rawUrl = options.customStreamUrl?.trim() || ''
      if (!rawUrl) {
        options.onStatus?.({
          isLoading: false,
          error: 'Pega un enlace de YouTube o una URL de stream directa.',
          title: null
        })
        return false
      }

      const ytParsed = parseYouTubeUrl(rawUrl)
      if (ytParsed) {
        const ok = await this.playYouTube(
          ytParsed,
          token,
          options.onStatus,
          options.loopSingleVideo ?? true,
          options.onEnded
        )
        if (ok && this.activePlayToken === token) {
          this.loadedKey = nextKey
          this.loadedKind = 'youtube'
        }
        return ok
      }
    }

    // Direct HTML5 <audio> stream playback
    const urls =
      trackId === 'custom'
        ? options.customStreamUrl?.trim()
          ? [options.customStreamUrl.trim()]
          : []
        : track.streamUrls ?? []

    if (urls.length === 0) {
      options.onStatus?.({
        isLoading: false,
        error: 'Configura una URL de YouTube o stream válida.',
        title: null
      })
      return false
    }

    this.isLoading = true
    options.onStatus?.({ isLoading: true, error: null, title: null })

    for (const url of urls) {
      if (this.activePlayToken !== token) return false
      const ok = await this.tryPlayStreamUrl(url, token)
      if (ok) {
        if (this.activePlayToken !== token) {
          this.stopAudioElement()
          return false
        }
        this.isLoading = false
        this.loadedKey = nextKey
        this.loadedKind = 'audio'
        options.onStatus?.({ isLoading: false, error: null, title: null })
        return true
      }
    }

    if (this.activePlayToken === token) {
      this.isLoading = false
      options.onStatus?.({
        isLoading: false,
        error: 'No se pudo conectar con la emisora. Prueba otro enlace o un sonido offline.',
        title: null
      })
    }
    return false
  }

  private async playYouTube(
    source: ParsedYouTubeSource,
    token: number,
    onStatus?: StatusCallback,
    loopSingleVideo = true,
    onEnded?: () => void
  ): Promise<boolean> {
    this.isLoading = true
    onStatus?.({ isLoading: true, error: null, title: null })

    let YT: YTGlobal
    try {
      YT = await loadYouTubeIframeApi()
    } catch {
      if (this.activePlayToken === token) {
        this.isLoading = false
        onStatus?.({
          isLoading: false,
          error: 'No se pudo cargar el reproductor de YouTube. Revisa tu conexión.',
          title: null
        })
      }
      return false
    }

    if (this.activePlayToken !== token) return false

    return new Promise<boolean>((resolve) => {
      this.stopYouTubePlayer()

      const host = document.createElement('div')
      host.style.position = 'fixed'
      host.style.bottom = '0'
      host.style.right = '0'
      host.style.width = '2px'
      host.style.height = '2px'
      host.style.opacity = '0.01'
      host.style.pointerEvents = 'none'
      host.style.overflow = 'hidden'
      host.style.zIndex = '-1'

      const mountTarget = document.createElement('div')
      host.appendChild(mountTarget)
      document.body.appendChild(host)
      this.ytHostEl = host

      let settled = false
      const finish = (ok: boolean, errorMsg: string | null = null, title: string | null = null) => {
        if (settled) return
        settled = true
        clearTimeout(timeoutId)
        if (this.activePlayToken === token) {
          this.isLoading = false
        }
        if (!ok && this.activePlayToken === token) {
          this.stopYouTubePlayer()
        }
        if (this.activePlayToken === token) {
          onStatus?.({ isLoading: false, error: errorMsg, title })
        }
        resolve(ok)
      }

      const timeoutId = setTimeout(() => {
        finish(
          false,
          'YouTube tardó demasiado en responder. Prueba otro vídeo o verifica que permita inserción.'
        )
      }, 12000)

      const playerVars: Record<string, string | number> = {
        autoplay: 1,
        controls: 0,
        disablekb: 1,
        fs: 0,
        iv_load_policy: 3,
        modestbranding: 1,
        playsinline: 1,
        rel: 0,
        loop: loopSingleVideo ? 1 : 0
      }

      if (source.playlistId) {
        playerVars.listType = 'playlist'
        playerVars.list = source.playlistId
      } else if (source.videoId && loopSingleVideo) {
        playerVars.playlist = source.videoId
      }

      try {
        this.ytPlayer = new YT.Player(mountTarget, {
          height: 2,
          width: 2,
          videoId: source.videoId ?? undefined,
          playerVars,
          events: {
            onReady: (event) => {
              if (this.activePlayToken !== token) {
                finish(false)
                return
              }
              this.ytReady = true
              const vol = Math.round(this.getEffectiveVolume() * 100)
              if (this.isMuted || vol === 0) {
                event.target.mute()
              } else {
                event.target.unMute()
                event.target.setVolume(vol)
              }
              event.target.playVideo()
            },
            onStateChange: (event) => {
              if (this.activePlayToken !== token) return
              const PLAYING = YT.PlayerState?.PLAYING ?? 1
              const ENDED = YT.PlayerState?.ENDED ?? 0
              if (event.data === PLAYING) {
                const videoTitle = event.target.getVideoData?.()?.title?.trim() || null
                if (!settled) {
                  finish(true, null, videoTitle)
                } else if (videoTitle) {
                  onStatus?.({ isLoading: false, error: null, title: videoTitle })
                }
              } else if (event.data === ENDED && onEnded) {
                onEnded()
              }
            },
            onError: (event) => {
              const code = event.data
              const msg =
                code === 101 || code === 150
                  ? 'Este vídeo de YouTube tiene bloqueada la reproducción embebida. Prueba otro enlace.'
                  : 'No se pudo reproducir este enlace de YouTube.'
              finish(false, msg)
            }
          }
        })
      } catch {
        finish(false, 'No se pudo inicializar el reproductor de YouTube.')
      }
    })
  }

  private tryPlayStreamUrl(url: string, token: number): Promise<boolean> {
    return new Promise((resolve) => {
      this.stopAudioElement()
      const audio = new Audio()
      audio.crossOrigin = 'anonymous'
      audio.preload = 'none'
      audio.volume = this.getEffectiveVolume()
      audio.src = url
      this.audioEl = audio

      let settled = false
      const finish = (ok: boolean) => {
        if (settled) return
        settled = true
        clearTimeout(timeoutId)
        audio.onplaying = null
        audio.onerror = null
        if (!ok && this.audioEl === audio) {
          this.stopAudioElement()
        }
        resolve(ok)
      }

      const timeoutId = setTimeout(() => finish(false), 8000)

      audio.onplaying = () => {
        if (this.activePlayToken !== token) {
          finish(false)
          return
        }
        finish(true)
      }

      audio.onerror = () => finish(false)

      audio.play().catch(() => finish(false))
    })
  }

  private createNoiseBuffer(
    ctx: AudioContext,
    type: 'white' | 'pink' | 'brown' | 'fireplace'
  ): AudioBuffer {
    const durationSec = 4
    const length = ctx.sampleRate * durationSec
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate)

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch)
      if (type === 'white') {
        for (let i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1
        }
      } else if (type === 'pink') {
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1
          b0 = 0.99886 * b0 + white * 0.0555179
          b1 = 0.99332 * b1 + white * 0.0750759
          b2 = 0.96900 * b2 + white * 0.1538520
          b3 = 0.86650 * b3 + white * 0.3104856
          b4 = 0.55000 * b4 + white * 0.5329522
          b5 = -0.7616 * b5 - white * 0.0168980
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11
          b6 = white * 0.115926
        }
      } else if (type === 'brown') {
        let lastOut = 0
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1
          data[i] = (lastOut + 0.02 * white) / 1.02
          lastOut = data[i]
          data[i] *= 3.2
        }
      } else {
        let lastOut = 0
        let crackleEnv = 0
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1
          lastOut = (lastOut + 0.018 * white) / 1.018
          if (Math.random() < 0.00035) {
            crackleEnv = 0.35 + Math.random() * 0.45
          }
          const crackle = crackleEnv > 0.001 ? (Math.random() * 2 - 1) * crackleEnv : 0
          crackleEnv *= 0.988
          data[i] = lastOut * 2.6 + crackle * 0.55
        }
      }
    }

    return buffer
  }

  private startSynth(trackId: FocusTrackId): void {
    const ctx = this.ensureContext()
    if (!this.masterGain) return

    const nodes: AudioNode[] = []

    if (trackId === 'rain') {
      const source = ctx.createBufferSource()
      source.buffer = this.createNoiseBuffer(ctx, 'pink')
      source.loop = true

      const highpass = ctx.createBiquadFilter()
      highpass.type = 'highpass'
      highpass.frequency.value = 260

      const lowpass = ctx.createBiquadFilter()
      lowpass.type = 'lowpass'
      lowpass.frequency.value = 2400

      const lfo = ctx.createOscillator()
      lfo.frequency.value = 0.14
      const lfoGain = ctx.createGain()
      lfoGain.gain.value = 420
      lfo.connect(lfoGain)
      lfoGain.connect(lowpass.frequency)

      source.connect(highpass)
      highpass.connect(lowpass)
      lowpass.connect(this.masterGain)

      source.start()
      lfo.start()
      nodes.push(source, highpass, lowpass, lfo, lfoGain)
    } else if (trackId === 'brown') {
      const source = ctx.createBufferSource()
      source.buffer = this.createNoiseBuffer(ctx, 'brown')
      source.loop = true

      const lowpass = ctx.createBiquadFilter()
      lowpass.type = 'lowpass'
      lowpass.frequency.value = 420

      source.connect(lowpass)
      lowpass.connect(this.masterGain)
      source.start()
      nodes.push(source, lowpass)
    } else if (trackId === 'fireplace') {
      const source = ctx.createBufferSource()
      source.buffer = this.createNoiseBuffer(ctx, 'fireplace')
      source.loop = true

      const lowpass = ctx.createBiquadFilter()
      lowpass.type = 'lowpass'
      lowpass.frequency.value = 1800

      source.connect(lowpass)
      lowpass.connect(this.masterGain)
      source.start()
      nodes.push(source, lowpass)
    } else if (trackId === 'white') {
      const source = ctx.createBufferSource()
      source.buffer = this.createNoiseBuffer(ctx, 'white')
      source.loop = true

      const lowpass = ctx.createBiquadFilter()
      lowpass.type = 'lowpass'
      lowpass.frequency.value = 3400

      const gain = ctx.createGain()
      gain.gain.value = 0.32

      source.connect(lowpass)
      lowpass.connect(gain)
      gain.connect(this.masterGain)
      source.start()
      nodes.push(source, lowpass, gain)
    } else if (trackId === 'wind') {
      const source = ctx.createBufferSource()
      source.buffer = this.createNoiseBuffer(ctx, 'pink')
      source.loop = true

      const bandpass = ctx.createBiquadFilter()
      bandpass.type = 'bandpass'
      bandpass.frequency.value = 520
      bandpass.Q.value = 1.6

      const lfo = ctx.createOscillator()
      lfo.frequency.value = 0.09
      const lfoGain = ctx.createGain()
      lfoGain.gain.value = 220
      lfo.connect(lfoGain)
      lfoGain.connect(bandpass.frequency)

      source.connect(bandpass)
      bandpass.connect(this.masterGain)
      source.start()
      lfo.start()
      nodes.push(source, bandpass, lfo, lfoGain)
    } else if (trackId === 'binaural') {
      const leftOsc = ctx.createOscillator()
      const rightOsc = ctx.createOscillator()
      leftOsc.type = 'sine'
      rightOsc.type = 'sine'
      leftOsc.frequency.value = 200
      rightOsc.frequency.value = 240

      const leftPan = ctx.createStereoPanner()
      const rightPan = ctx.createStereoPanner()
      leftPan.pan.value = -0.8
      rightPan.pan.value = 0.8

      const toneGain = ctx.createGain()
      toneGain.gain.value = 0.24

      leftOsc.connect(leftPan)
      rightOsc.connect(rightPan)
      leftPan.connect(toneGain)
      rightPan.connect(toneGain)
      toneGain.connect(this.masterGain)

      leftOsc.start()
      rightOsc.start()
      nodes.push(leftOsc, rightOsc, leftPan, rightPan, toneGain)
    }

    else if (SCAPES.includes(trackId)) {
      this.buildScape(ctx, trackId, nodes)
    }

    this.activeNodes = nodes
    const now = ctx.currentTime
    this.masterGain.gain.cancelScheduledValues(now)
    this.masterGain.gain.setValueAtTime(0.0001, now)
    this.masterGain.gain.setTargetAtTime(this.getEffectiveVolume() * 0.42, now, 0.25)
  }

  /** Filtered looping noise routed into masterGain (or a given destination). */
  private addNoiseLayer(
    ctx: AudioContext,
    nodes: AudioNode[],
    opts: {
      type: 'white' | 'pink' | 'brown'
      filter: BiquadFilterType
      freq: number
      q?: number
      gain: number
      lfoRate?: number
      lfoDepth?: number
      lfoTarget?: 'freq' | 'gain'
    }
  ): void {
    const source = ctx.createBufferSource()
    source.buffer = this.createNoiseBuffer(ctx, opts.type)
    source.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = opts.filter
    filter.frequency.value = opts.freq
    if (opts.q) filter.Q.value = opts.q
    const gain = ctx.createGain()
    gain.gain.value = opts.gain
    source.connect(filter)
    filter.connect(gain)
    gain.connect(this.masterGain as GainNode)
    source.start()
    nodes.push(source, filter, gain)

    if (opts.lfoRate && opts.lfoDepth) {
      const lfo = ctx.createOscillator()
      lfo.frequency.value = opts.lfoRate
      const lfoGain = ctx.createGain()
      lfoGain.gain.value = opts.lfoDepth
      lfo.connect(lfoGain)
      lfoGain.connect(opts.lfoTarget === 'gain' ? gain.gain : filter.frequency)
      lfo.start()
      nodes.push(lfo, lfoGain)
    }
  }

  /** Randomly scheduled short bird chirps. */
  private startBirds(ctx: AudioContext, minGap: number, maxGap: number, baseFreq: number): void {
    const schedule = () => {
      const t = setTimeout(() => {
        if (this.ctx === ctx && this.masterGain && !this.isPaused && ctx.state === 'running') {
          const notes = 2 + Math.floor(Math.random() * 4)
          const f0 = baseFreq * (0.85 + Math.random() * 0.5)
          const start = ctx.currentTime
          for (let i = 0; i < notes; i++) {
            const s = start + i * 0.12
            const osc = ctx.createOscillator()
            const g = ctx.createGain()
            osc.type = 'sine'
            const f = f0 * (1 + (Math.random() - 0.3) * 0.25)
            osc.frequency.setValueAtTime(f, s)
            osc.frequency.exponentialRampToValueAtTime(f * (1.15 + Math.random() * 0.3), s + 0.08)
            g.gain.setValueAtTime(0.0001, s)
            g.gain.exponentialRampToValueAtTime(0.09, s + 0.02)
            g.gain.exponentialRampToValueAtTime(0.0001, s + 0.1)
            osc.connect(g)
            g.connect(this.masterGain)
            osc.start(s)
            osc.stop(s + 0.12)
          }
        }
        schedule()
      }, (minGap + Math.random() * (maxGap - minGap)) * 1000)
      this.synthTimers.push(t)
    }
    schedule()
  }

  /** Randomly scheduled low horn / distant sound for city ambience. */
  private startDistantHorns(ctx: AudioContext): void {
    const schedule = () => {
      const t = setTimeout(() => {
        if (this.ctx === ctx && this.masterGain && !this.isPaused && ctx.state === 'running') {
          const s = ctx.currentTime
          const f = 280 + Math.random() * 120
          const osc = ctx.createOscillator()
          const lp = ctx.createBiquadFilter()
          const g = ctx.createGain()
          osc.type = 'sawtooth'
          osc.frequency.value = f
          lp.type = 'lowpass'
          lp.frequency.value = 700
          g.gain.setValueAtTime(0.0001, s)
          g.gain.exponentialRampToValueAtTime(0.025, s + 0.15)
          g.gain.exponentialRampToValueAtTime(0.0001, s + 0.7)
          osc.connect(lp)
          lp.connect(g)
          g.connect(this.masterGain)
          osc.start(s)
          osc.stop(s + 0.8)
        }
        schedule()
      }, (6 + Math.random() * 14) * 1000)
      this.synthTimers.push(t)
    }
    schedule()
  }

  private addCrickets(ctx: AudioContext, nodes: AudioNode[], freq: number, level: number): void {
    const osc = ctx.createOscillator()
    osc.type = 'sine'
    osc.frequency.value = freq
    const am = ctx.createGain()
    am.gain.value = 0
    // fast pulse (chirp trill)
    const pulse = ctx.createOscillator()
    pulse.type = 'square'
    pulse.frequency.value = 16
    const pulseGain = ctx.createGain()
    pulseGain.gain.value = level
    pulse.connect(pulseGain)
    pulseGain.connect(am.gain)
    // slow gating so the trill comes and goes
    const gate = ctx.createOscillator()
    gate.frequency.value = 0.35 + Math.random() * 0.2
    const gateGain = ctx.createGain()
    gateGain.gain.value = level * 0.8
    gate.connect(gateGain)
    gateGain.connect(am.gain)
    osc.connect(am)
    am.connect(this.masterGain as GainNode)
    osc.start()
    pulse.start()
    gate.start()
    nodes.push(osc, am, pulse, pulseGain, gate, gateGain)
  }

  private buildScape(ctx: AudioContext, id: FocusTrackId, nodes: AudioNode[]): void {
    switch (id) {
      case 'ocean':
        // Slow swelling waves
        this.addNoiseLayer(ctx, nodes, {
          type: 'pink', filter: 'lowpass', freq: 900, gain: 0.55,
          lfoRate: 0.1, lfoDepth: 0.45, lfoTarget: 'gain'
        })
        this.addNoiseLayer(ctx, nodes, {
          type: 'white', filter: 'highpass', freq: 2500, gain: 0.05,
          lfoRate: 0.1, lfoDepth: 0.04, lfoTarget: 'gain'
        })
        break
      case 'river':
        this.addNoiseLayer(ctx, nodes, {
          type: 'pink', filter: 'bandpass', freq: 1400, q: 0.7, gain: 0.7,
          lfoRate: 0.23, lfoDepth: 500
        })
        this.addNoiseLayer(ctx, nodes, { type: 'brown', filter: 'lowpass', freq: 300, gain: 0.25 })
        break
      case 'city':
        // Distant traffic hum + soft air + occasional far horns
        this.addNoiseLayer(ctx, nodes, {
          type: 'brown', filter: 'lowpass', freq: 350, gain: 0.9,
          lfoRate: 0.07, lfoDepth: 0.2, lfoTarget: 'gain'
        })
        this.addNoiseLayer(ctx, nodes, {
          type: 'pink', filter: 'bandpass', freq: 1100, q: 0.5, gain: 0.12,
          lfoRate: 0.13, lfoDepth: 0.06, lfoTarget: 'gain'
        })
        this.startDistantHorns(ctx)
        break
      case 'field':
        // Soft breeze + birds + faint crickets
        this.addNoiseLayer(ctx, nodes, {
          type: 'pink', filter: 'bandpass', freq: 450, q: 0.9, gain: 0.35,
          lfoRate: 0.08, lfoDepth: 160
        })
        this.addCrickets(ctx, nodes, 4300, 0.012)
        this.startBirds(ctx, 2, 6, 3000)
        break
      case 'dawn':
        // Very gentle breeze with frequent birdsong
        this.addNoiseLayer(ctx, nodes, {
          type: 'pink', filter: 'lowpass', freq: 700, gain: 0.2,
          lfoRate: 0.06, lfoDepth: 0.08, lfoTarget: 'gain'
        })
        this.startBirds(ctx, 0.8, 3, 3600)
        break
      case 'night':
        this.addNoiseLayer(ctx, nodes, {
          type: 'pink', filter: 'lowpass', freq: 500, gain: 0.18,
          lfoRate: 0.05, lfoDepth: 0.06, lfoTarget: 'gain'
        })
        this.addCrickets(ctx, nodes, 4600, 0.03)
        this.addCrickets(ctx, nodes, 5100, 0.02)
        break
      default:
        break
    }
  }

  public playChime(): void {
    try {
      const ctx = this.ensureContext()
      const now = ctx.currentTime
      const freqs = [523.25, 659.25, 783.99]

      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.value = freq

        const start = now + idx * 0.11
        gain.gain.setValueAtTime(0.0001, start)
        gain.gain.exponentialRampToValueAtTime(0.14, start + 0.04)
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.1)

        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start(start)
        osc.stop(start + 1.15)
      })
    } catch {
      // ignore
    }
  }
}

export const focusAudioEngine = new FocusAudioEngine()
