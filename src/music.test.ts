import { describe, expect, it } from 'vitest'
import { freqToMidi, midiToFreq, noteLabel, octave, readFrequency, zone, clampA4 } from './music'
import { findInstrument, INSTRUMENTS, nearestString } from './instruments'

const cents = (ratio: number) => 1200 * Math.log2(ratio)

describe('frequência e nota', () => {
  it('Lá4 = 440 Hz = MIDI 69', () => {
    expect(freqToMidi(440)).toBeCloseTo(69)
    expect(midiToFreq(69)).toBeCloseTo(440)
    expect(midiToFreq(60)).toBeCloseTo(261.626, 2)
  })

  it('respeita o Lá de referência', () => {
    expect(freqToMidi(442, 442)).toBeCloseTo(69)
    const r = readFrequency(440, 442, 0)
    expect(r.sounding).toBe(69)
    expect(r.cents).toBeCloseTo(cents(440 / 442), 5) // ~ -7,85
  })

  it('cents ficam entre -50 e +50', () => {
    for (let f = 50; f < 2000; f *= 1.013) {
      const { cents: c } = readFrequency(f, 440, 0)
      expect(Math.abs(c)).toBeLessThanOrEqual(50 + 1e-9)
    }
  })

  it('oitava científica', () => {
    expect(octave(60)).toBe(4)
    expect(octave(59)).toBe(3)
    expect(octave(28)).toBe(1)
    expect(noteLabel(60, 'solfejo')).toBe('Dó4')
    expect(noteLabel(70, 'letras')).toBe('B♭4')
    expect(noteLabel(63, 'solfejo')).toBe('Mi♭4')
    expect(noteLabel(66, 'solfejo')).toBe('Fá♯4')
  })

  it('zonas de afinação', () => {
    expect(zone(0)).toBe('afinado')
    expect(zone(-5)).toBe('afinado')
    expect(zone(5.1)).toBe('perto')
    expect(zone(-15)).toBe('perto')
    expect(zone(16)).toBe('longe')
  })

  it('limita o Lá de referência', () => {
    expect(clampA4(420)).toBe(430)
    expect(clampA4(460)).toBe(450)
    expect(clampA4(441.6)).toBe(442)
  })
})

describe('transposição', () => {
  const written = (id: string, freq: number) =>
    noteLabel(readFrequency(freq, 440, findInstrument(id).transpose).written, 'solfejo')

  it('clarinete: Si♭3 real é Dó4 escrito', () => {
    expect(written('clarinete', midiToFreq(58))).toBe('Dó4')
  })
  it('sax alto: Mi♭3 real é Dó4 escrito', () => {
    expect(written('sax-alto', midiToFreq(51))).toBe('Dó4')
  })
  it('sax tenor: Si♭2 real é Dó4 escrito (Si♭ + oitava)', () => {
    expect(written('sax-tenor', midiToFreq(46))).toBe('Dó4')
  })
  it('sax barítono: Mi♭2 real é Dó4 escrito', () => {
    expect(written('sax-baritono', midiToFreq(39))).toBe('Dó4')
  })
  it('trompa em Fá: Fá3 real é Dó4 escrito', () => {
    expect(written('trompa', midiToFreq(53))).toBe('Dó4')
  })
  it('contrabaixo: corda Mi1 aparece como Mi2 escrito', () => {
    expect(written('contrabaixo', midiToFreq(28))).toBe('Mi2')
  })
  it('violino não transpõe', () => {
    expect(written('violino', 440)).toBe('Lá4')
  })
  it('ids únicos e id desconhecido cai no cromático', () => {
    expect(new Set(INSTRUMENTS.map((i) => i.id)).size).toBe(INSTRUMENTS.length)
    expect(findInstrument('nao-existe').id).toBe('cromatico')
  })
})

describe('cordas', () => {
  const violino = findInstrument('violino')
  it('destaca a corda mais próxima', () => {
    expect(nearestString(violino, 69)).toBe(2) // Lá
    expect(nearestString(violino, 54)).toBe(0) // um pouco abaixo do Sol
    expect(nearestString(violino, 77)).toBe(3)
  })
  it('não destaca nada longe das cordas soltas', () => {
    expect(nearestString(violino, 40)).toBe(-1)
    expect(nearestString(findInstrument('flauta'), 69)).toBe(-1)
  })
})
