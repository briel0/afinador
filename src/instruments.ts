// Catálogo do seletor: as 12 transposições possíveis e, à parte, as cordas (que mostram as
// cordas soltas).
//
// `transpose`: quantos semitons a nota ESCRITA fica acima do SOM REAL.
//   Em Si♭: escreve Dó, soa o Si♭ logo abaixo -> 2. Em Mi♭: soa o Mi♭ abaixo -> 9.
//   Contrabaixo: escreve uma oitava acima do som -> 12.
// Nas transposições o som fica sempre abaixo (ou igual) à escrita, a até 11 semitons; o resto vem
// do ajuste de oitava (`Octave`): sax tenor é Si♭ com o som uma oitava abaixo (2 + 12 = 14),
// trompete em Sol é Sol com o som uma oitava acima (5 - 12 = -7, soa uma quinta acima).
// O afinador só mostra o nome da nota, então a oitava só muda o som do Gerador.
// `strings`: cordas em SOM REAL (MIDI), da mais grave para a mais aguda.

export interface Instrument {
  id: string
  /** Nome na lista do seletor. */
  name: string
  /** Nome curto, mostrado no botão do topo. */
  short: string
  group: 'Transposição' | 'Cordas'
  /** Exemplos de instrumentos, mostrados embaixo do seletor. */
  hint: string
  transpose: number
  strings?: readonly number[]
}

/** Deslocamento do som em oitavas: -1 soa uma oitava abaixo, 1 uma oitava acima. */
export type Octave = -1 | 0 | 1

const key = (id: string, nome: string, transpose: number, hint: string): Instrument => ({
  id,
  name: transpose === 0 ? `Em ${nome} (som real)` : `Em ${nome}`,
  short: `Em ${nome}`,
  group: 'Transposição',
  hint,
  transpose,
})

const corda = (id: string, name: string, transpose: number, strings: readonly number[]): Instrument => ({
  id,
  name,
  short: name,
  group: 'Cordas',
  hint: transpose ? 'Mostra as cordas soltas. Escrita uma oitava acima do som.' : 'Mostra as cordas soltas.',
  transpose,
  strings,
})

export const INSTRUMENTS: readonly Instrument[] = [
  key('do', 'Dó', 0, 'Flauta, oboé, fagote, trombone, tuba, piano. Violão e contrabaixo: som 8ª abaixo. Flautim: 8ª acima.'),
  key('si', 'Si', 1, 'Trompa em Si.'),
  key('sib', 'Si♭', 2, 'Clarinete, trompete, sax soprano. Sax tenor e clarone: som 8ª abaixo.'),
  key('la', 'Lá', 3, 'Clarinete em Lá, trompete em Lá.'),
  key('lab', 'Lá♭', 4, 'Clarinete em Lá♭: som 8ª acima.'),
  key('sol', 'Sol', 5, 'Flauta contralto. Trompete em Sol: som 8ª acima.'),
  key('fas', 'Fá♯', 6, 'Transposição rara.'),
  key('fa', 'Fá', 7, 'Trompa, corne inglês, corneta de basset.'),
  key('mi', 'Mi', 8, 'Trompa em Mi. Trompete em Mi: som 8ª acima.'),
  key('mib', 'Mi♭', 9, 'Sax alto, trompa em Mi♭. Sax barítono: som 8ª abaixo. Requinta: 8ª acima.'),
  key('re', 'Ré', 10, 'Trompete em Ré, clarinete em Ré: som 8ª acima.'),
  key('reb', 'Ré♭', 11, 'Transposição rara.'),

  corda('violino', 'Violino', 0, [55, 62, 69, 76]),
  corda('viola', 'Viola', 0, [48, 55, 62, 69]),
  corda('violoncelo', 'Violoncelo', 0, [36, 43, 50, 57]),
  corda('contrabaixo', 'Contrabaixo', 12, [28, 33, 38, 43]),
]

export const DEFAULT_INSTRUMENT = INSTRUMENTS[0]

export function findInstrument(id: string | null | undefined): Instrument {
  return INSTRUMENTS.find((i) => i.id === id) ?? DEFAULT_INSTRUMENT
}

/** Transposição efetiva: nas transposições soma o ajuste de oitava; as cordas já são exatas. */
export function withOctave(inst: Instrument, octave: Octave): Instrument {
  return inst.strings || octave === 0 ? inst : { ...inst, transpose: inst.transpose - 12 * octave }
}

/** Instrumentos da versão anterior (lista por nome) -> transposição e oitava equivalentes. */
const LEGACY: Record<string, [string, Octave]> = {
  cromatico: ['do', 0],
  flauta: ['do', 0],
  oboe: ['do', 0],
  fagote: ['do', 0],
  trombone: ['do', 0],
  tuba: ['do', 0],
  clarinete: ['sib', 0],
  'sax-soprano': ['sib', 0],
  trompete: ['sib', 0],
  'sax-tenor': ['sib', -1],
  'sax-alto': ['mib', 0],
  'sax-baritono': ['mib', -1],
  trompa: ['fa', 0],
}

export function migrateInstrument(id: unknown, octave: unknown): { instrument: string; octave: Octave } {
  if (typeof id === 'string' && LEGACY[id]) {
    const [instrument, oct] = LEGACY[id]
    return { instrument, octave: oct }
  }
  return {
    instrument: findInstrument(typeof id === 'string' ? id : null).id,
    octave: octave === -1 || octave === 1 ? octave : 0,
  }
}

/** Índice da corda mais próxima (em som real) da nota tocada, ou -1. */
export function nearestString(inst: Instrument, soundingMidi: number): number {
  if (!inst.strings) return -1
  let best = -1
  let bestDist = Infinity
  inst.strings.forEach((s, i) => {
    const d = Math.abs(s - soundingMidi)
    if (d < bestDist) {
      bestDist = d
      best = i
    }
  })
  // Só destaca se estiver a no máximo 2 semitons de uma corda solta.
  return bestDist <= 2 ? best : -1
}

export function groupedInstruments(): [string, Instrument[]][] {
  const groups = new Map<string, Instrument[]>()
  for (const inst of INSTRUMENTS) {
    const list = groups.get(inst.group) ?? []
    list.push(inst)
    groups.set(inst.group, list)
  }
  return [...groups]
}
