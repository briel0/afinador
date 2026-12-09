// Partes que dependem do navegador: microfone, gerador de nota e Wake Lock.
import { Detector, WINDOW } from './pitch'

let ctx: AudioContext | null = null

/** Um único AudioContext para o app inteiro, criado no primeiro gesto do usuário. */
function audioContext(): AudioContext {
  ctx ??= new AudioContext({ latencyHint: 'interactive' })
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

/**
 * Alguns navegadores (Chrome) só deixam o áudio rodar depois de um toque do usuário.
 * Sem o toque, o contexto fica suspenso e o analisador não recebe nada.
 */
export function audioSuspended(): boolean {
  return ctx?.state === 'suspended'
}

export async function resumeAudio(): Promise<void> {
  await ctx?.resume()
}

export type MicError = 'negado' | 'sem-microfone' | 'sem-suporte' | 'outro'

export class MicListener {
  private stream: MediaStream | null = null
  private source: MediaStreamAudioSourceNode | null = null
  private analyser: AnalyserNode | null = null
  private raf = 0
  private buf = new Float32Array(WINDOW)
  private detector = new Detector()

  /** Chama `onPitch` a cada quadro com a frequência detectada (ou null). */
  async start(onPitch: (freq: number | null) => void): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) throw 'sem-suporte' satisfies MicError
    const ac = audioContext()
    try {
      // Sem processamento: cancelamento de eco e controle de ganho distorcem notas sustentadas.
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      })
    } catch (e) {
      const name = (e as DOMException)?.name
      if (name === 'NotAllowedError' || name === 'SecurityError') throw 'negado' satisfies MicError
      if (name === 'NotFoundError' || name === 'OverconstrainedError') throw 'sem-microfone' satisfies MicError
      throw 'outro' satisfies MicError
    }
    this.source = ac.createMediaStreamSource(this.stream)
    this.analyser = ac.createAnalyser()
    this.analyser.fftSize = WINDOW
    this.source.connect(this.analyser)

    const tick = () => {
      this.analyser!.getFloatTimeDomainData(this.buf)
      onPitch(this.detector.detect(this.buf, ac.sampleRate))
      this.raf = requestAnimationFrame(tick)
    }
    this.raf = requestAnimationFrame(tick)
  }

  stop() {
    cancelAnimationFrame(this.raf)
    this.source?.disconnect()
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
    this.source = null
    this.analyser = null
  }
}

const FADE = 0.03

export class ToneGenerator {
  private osc: OscillatorNode | null = null
  private gain: GainNode | null = null
  private volume = 0.5

  play(freq: number) {
    const ac = audioContext()
    if (this.osc) {
      this.osc.frequency.setTargetAtTime(freq, ac.currentTime, 0.01)
      return
    }
    // Senoide com um pouco de harmônico: audível no alto-falante do celular sem virar "apito".
    const wave = ac.createPeriodicWave(new Float32Array([0, 0, 0, 0, 0]), new Float32Array([0, 1, 0.3, 0.12, 0.05]))
    this.osc = ac.createOscillator()
    this.osc.setPeriodicWave(wave)
    this.osc.frequency.value = freq
    this.gain = ac.createGain()
    this.gain.gain.setValueAtTime(0, ac.currentTime)
    this.gain.gain.linearRampToValueAtTime(this.level(), ac.currentTime + FADE)
    this.osc.connect(this.gain).connect(ac.destination)
    this.osc.start()
  }

  stop() {
    if (!this.osc || !this.gain || !ctx) return
    const t = ctx.currentTime
    this.gain.gain.cancelScheduledValues(t)
    this.gain.gain.setValueAtTime(this.gain.gain.value, t)
    this.gain.gain.linearRampToValueAtTime(0, t + FADE)
    this.osc.stop(t + FADE + 0.01)
    this.osc = null
    this.gain = null
  }

  setVolume(v: number) {
    this.volume = v
    if (this.gain && ctx) this.gain.gain.setTargetAtTime(this.level(), ctx.currentTime, 0.02)
  }

  /** Curva quadrática: o controle de volume soa mais linear ao ouvido. */
  private level() {
    return 0.5 * this.volume * this.volume
  }
}

/** Mantém a tela ligada enquanto `active`; recupera o bloqueio ao voltar para a aba. */
export class ScreenAwake {
  private lock: WakeLockSentinel | null = null
  private wanted = false

  constructor() {
    document.addEventListener('visibilitychange', () => {
      if (this.wanted && document.visibilityState === 'visible') void this.acquire()
    })
  }

  async set(active: boolean) {
    this.wanted = active
    if (active) await this.acquire()
    else {
      await this.lock?.release().catch(() => {})
      this.lock = null
    }
  }

  private async acquire() {
    if (!('wakeLock' in navigator) || this.lock) return
    try {
      this.lock = await navigator.wakeLock.request('screen')
      this.lock.addEventListener('release', () => (this.lock = null))
    } catch {
      // Sem suporte ou bateria fraca: segue sem manter a tela ligada.
    }
  }
}
