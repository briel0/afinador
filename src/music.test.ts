import { describe, expect, it } from 'vitest'
import { freqToMidi, midiToFreq, noteLabel, octave, readFrequency, zone, clampA4 } from './music'
import { findInstrument, INSTRUMENTS, migrateInstrument, nearestString, withOctave, type Octave } from './instruments'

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
  const written = (id: string, freq: number, oct: Octave = 0) =>
    noteLabel(readFrequency(freq, 440, withOctave(findInstrument(id), oct).transpose).written, 'solfejo')

  it('em Si♭ (clarinete, trompete): Si♭3 real é Dó4 escrito', () => {
    expect(written('sib', midiToFreq(58))).toBe('Dó4')
  })
  it('em Mi♭ (sax alto): Mi♭3 real é Dó4 escrito', () => {
    expect(written('mib', midiToFreq(51))).toBe('Dó4')
  })
  it('sax tenor = Si♭ com som 8ª abaixo: Si♭2 real é Dó4 escrito', () => {
    expect(written('sib', midiToFreq(46), -1)).toBe('Dó4')
  })
  it('sax barítono = Mi♭ com som 8ª abaixo: Mi♭2 real é Dó4 escrito', () => {
    expect(written('mib', midiToFreq(39), -1)).toBe('Dó4')
  })
  it('em Fá (trompa): Fá3 real é Dó4 escrito', () => {
    expect(written('fa', midiToFreq(53))).toBe('Dó4')
  })
  it('trompete em Sol = Sol com som 8ª acima: soa uma quinta acima', () => {
    expect(written('sol', midiToFreq(67), 1)).toBe('Dó4')
  })
  it('flautim = Dó com som 8ª acima', () => {
    expect(written('do', midiToFreq(72), 1)).toBe('Dó4')
  })
  it('contrabaixo: corda Mi1 aparece como Mi2 escrito, e o ajuste de oitava não mexe nas cordas', () => {
    expect(written('contrabaixo', midiToFreq(28))).toBe('Mi2')
    expect(written('contrabaixo', midiToFreq(28), 1)).toBe('Mi2')
  })
  it('violino não transpõe', () => {
    expect(written('violino', 440)).toBe('Lá4')
  })
  it('as 12 transposições estão lá, uma por semitom', () => {
    const keys = INSTRUMENTS.filter((i) => i.group === 'Transposição').map((i) => i.transpose)
    expect([...keys].sort((x, y) => x - y)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  })
  it('ids únicos e id desconhecido cai em Dó', () => {
    expect(new Set(INSTRUMENTS.map((i) => i.id)).size).toBe(INSTRUMENTS.length)
    expect(findInstrument('nao-existe').id).toBe('do')
  })
  it('configurações da lista antiga migram para a transposição equivalente', () => {
    expect(migrateInstrument('sax-tenor', undefined)).toEqual({ instrument: 'sib', octave: -1 })
    expect(migrateInstrument('cromatico', undefined)).toEqual({ instrument: 'do', octave: 0 })
    expect(migrateInstrument('violino', undefined)).toEqual({ instrument: 'violino', octave: 0 })
    expect(migrateInstrument('sol', 1)).toEqual({ instrument: 'sol', octave: 1 })
    expect(migrateInstrument(42, 7)).toEqual({ instrument: 'do', octave: 0 })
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
    expect(nearestString(findInstrument('do'), 69)).toBe(-1)
  })
})
