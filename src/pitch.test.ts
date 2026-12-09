import { describe, expect, it } from 'vitest'
import { Detector, Smoother, WINDOW, median } from './pitch'
import { freqToMidi } from './music'

const SR = 48000

/** Sinal sintético: fundamental + harmônicos + ruído, determinístico. */
function signal(freq: number, opts: { harmonics?: number[]; noise?: number; amp?: number; sr?: number } = {}) {
  const { harmonics = [1], noise = 0, amp = 0.3, sr = SR } = opts
  let seed = 12345
  const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1
  const buf = new Float32Array(WINDOW)
  for (let i = 0; i < WINDOW; i++) {
    let s = 0
    harmonics.forEach((h, k) => (s += h * Math.sin((2 * Math.PI * freq * (k + 1) * i) / sr)))
    buf[i] = amp * s + noise * rand()
  }
  return buf
}

const centsOff = (measured: number, truth: number) => 1200 * Math.log2(measured / truth)

describe('Detector', () => {
  const det = new Detector()

  it.each([41.2, 55, 98, 196, 261.63, 440, 659.25, 1046.5, 2093])('senoide pura de %s Hz com erro < 1 cent', (f) => {
    const got = det.detect(signal(f), SR)
    expect(got).not.toBeNull()
    expect(Math.abs(centsOff(got!, f))).toBeLessThan(1)
  })

  it('timbre rico (clarinete: harmônicos ímpares) com ruído', () => {
    const f = 233.08 // Si♭3
    const got = det.detect(signal(f, { harmonics: [1, 0.05, 0.6, 0.05, 0.4, 0.02, 0.2], noise: 0.02 }), SR)
    expect(Math.abs(centsOff(got!, f))).toBeLessThan(2)
  })

  it('timbre de corda (dente de serra) não erra a oitava', () => {
    const f = 196 // Sol3 do violino
    const saw = Array.from({ length: 10 }, (_, k) => 1 / (k + 1))
    const got = det.detect(signal(f, { harmonics: saw, noise: 0.01 }), SR)
    expect(Math.abs(centsOff(got!, f))).toBeLessThan(2)
  })

  it('fundamental fraca (sax grave) ainda acha a nota certa', () => {
    const f = 103.83 // Sol♯2, região do barítono
    const got = det.detect(signal(f, { harmonics: [0.4, 1, 0.8, 0.5, 0.3], noise: 0.01 }), SR)
    expect(Math.abs(centsOff(got!, f))).toBeLessThan(3)
  })

  it('funciona a 44,1 kHz', () => {
    const got = det.detect(signal(440, { sr: 44100 }), 44100)
    expect(Math.abs(centsOff(got!, 440))).toBeLessThan(1)
  })

  it('silêncio e ruído de fundo não viram nota', () => {
    expect(det.detect(new Float32Array(WINDOW), SR)).toBeNull()
    expect(det.detect(signal(440, { amp: 0.002 }), SR)).toBeNull()
    expect(det.detect(signal(440, { amp: 0, noise: 0.2 }), SR)).toBeNull()
  })
})

describe('Smoother', () => {
  it('mediana', () => {
    expect(median([3, 1, 2])).toBe(2)
    expect(median([4, 1, 2, 3])).toBe(2.5)
  })

  it('ignora um pulo isolado de oitava', () => {
    const s = new Smoother()
    const a = freqToMidi(440)
    ;[a, a, a, a].forEach((m) => s.push(m))
    expect(s.push(a + 12)).toBeCloseTo(a)
  })

  it('amortece vibrato', () => {
    const s = new Smoother()
    let maxDev = 0
    for (let i = 0; i < 200; i++) {
      const v = s.push(69 + 0.2 * Math.sin(i / 2)) // vibrato de ±20 cents
      if (i > 20) maxDev = Math.max(maxDev, Math.abs(v - 69))
    }
    expect(maxDev).toBeLessThan(0.2)
  })

  it('muda de nota de uma vez', () => {
    const s = new Smoother()
    ;[69, 69, 69].forEach((m) => s.push(m))
    ;[71, 71, 71].forEach((m) => s.push(m))
    expect(s.push(71)).toBeCloseTo(71)
  })
})
