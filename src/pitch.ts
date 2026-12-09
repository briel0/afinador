// Detecção de pitch (McLeod/MPM via pitchy) e suavização. Sem dependência do navegador,
// para poder testar com sinais sintéticos.
import { PitchDetector } from 'pitchy'

/** Janela de análise. 4096 a 48 kHz = 85 ms, cobre ~3,5 períodos do Mi1 do contrabaixo (41 Hz). */
export const WINDOW = 4096

export const MIN_FREQ = 30
export const MAX_FREQ = 4500
/** Abaixo deste RMS é silêncio / ruído de fundo. */
export const MIN_RMS = 0.006
/** Clareza mínima do MPM (0..1) para aceitar a leitura. */
export const MIN_CLARITY = 0.88

export function rms(buf: ArrayLike<number>): number {
  let sum = 0
  for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i]
  return Math.sqrt(sum / buf.length)
}

export class Detector {
  private mpm = PitchDetector.forFloat32Array(WINDOW)

  constructor() {
    this.mpm.clarityThreshold = 0.8
  }

  /** Frequência detectada em Hz, ou null se não houver nota confiável. */
  detect(buf: Float32Array, sampleRate: number): number | null {
    if (buf.length !== WINDOW) throw new Error(`janela deve ter ${WINDOW} amostras`)
    if (rms(buf) < MIN_RMS) return null
    const [freq, clarity] = this.mpm.findPitch(buf, sampleRate)
    if (clarity < MIN_CLARITY || !Number.isFinite(freq)) return null
    if (freq < MIN_FREQ || freq > MAX_FREQ) return null
    return freq
  }
}

/**
 * Suaviza a leitura para o ponteiro não tremer com vibrato:
 * mediana das últimas leituras (mata pulos isolados de oitava) + média exponencial.
 * Trabalha em semitons (MIDI fracionário) para ser uniforme em toda a extensão.
 */
export class Smoother {
  private recent: number[] = []
  private value: number | null = null

  constructor(
    private size = 5,
    private alpha = 0.35,
  ) {}

  push(midi: number): number {
    this.recent.push(midi)
    if (this.recent.length > this.size) this.recent.shift()
    const med = median(this.recent)
    // Mudou de nota de verdade: pula direto em vez de arrastar o ponteiro.
    if (this.value === null || Math.abs(med - this.value) > 0.6) this.value = med
    else this.value += this.alpha * (med - this.value)
    return this.value
  }

  reset() {
    this.recent = []
    this.value = null
  }
}

export function median(xs: readonly number[]): number {
  const s = [...xs].sort((a, b) => a - b)
  const m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
