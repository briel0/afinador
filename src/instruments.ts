// Catálogo de instrumentos. Adicionar um instrumento = adicionar uma linha.
//
// `transpose`: quantos semitons a nota ESCRITA fica acima do SOM REAL.
//   Clarinete em Si♭: escreve Dó, soa Si♭ (2 semitons abaixo) -> 2.
//   Sax alto (Mi♭): escreve Dó, soa o Mi♭ uma sexta maior abaixo -> 9.
//   Sax tenor: Si♭ + uma oitava -> 14. Barítono: Mi♭ + oitava -> 21.
//   Contrabaixo: escreve uma oitava acima do som -> 12.
// `strings`: cordas em SOM REAL (MIDI), da mais grave para a mais aguda.

export interface Instrument {
  id: string
  name: string
  group: string
  /** Nome curto da tonalidade, mostrado ao lado do instrumento. */
  key: 'Dó' | 'Si♭' | 'Mi♭' | 'Fá'
  transpose: number
  strings?: readonly number[]
}

export const INSTRUMENTS: readonly Instrument[] = [
  { id: 'cromatico', name: 'Cromático', group: 'Geral', key: 'Dó', transpose: 0 },

  { id: 'violino', name: 'Violino', group: 'Cordas', key: 'Dó', transpose: 0, strings: [55, 62, 69, 76] },
  { id: 'viola', name: 'Viola', group: 'Cordas', key: 'Dó', transpose: 0, strings: [48, 55, 62, 69] },
  { id: 'violoncelo', name: 'Violoncelo', group: 'Cordas', key: 'Dó', transpose: 0, strings: [36, 43, 50, 57] },
  { id: 'contrabaixo', name: 'Contrabaixo', group: 'Cordas', key: 'Dó', transpose: 12, strings: [28, 33, 38, 43] },

  { id: 'flauta', name: 'Flauta', group: 'Madeiras', key: 'Dó', transpose: 0 },
  { id: 'oboe', name: 'Oboé', group: 'Madeiras', key: 'Dó', transpose: 0 },
  { id: 'fagote', name: 'Fagote', group: 'Madeiras', key: 'Dó', transpose: 0 },
  { id: 'clarinete', name: 'Clarinete em Si♭', group: 'Madeiras', key: 'Si♭', transpose: 2 },
  { id: 'sax-soprano', name: 'Sax soprano', group: 'Madeiras', key: 'Si♭', transpose: 2 },
  { id: 'sax-alto', name: 'Sax alto', group: 'Madeiras', key: 'Mi♭', transpose: 9 },
  { id: 'sax-tenor', name: 'Sax tenor', group: 'Madeiras', key: 'Si♭', transpose: 14 },
  { id: 'sax-baritono', name: 'Sax barítono', group: 'Madeiras', key: 'Mi♭', transpose: 21 },

  { id: 'trompete', name: 'Trompete em Si♭', group: 'Metais', key: 'Si♭', transpose: 2 },
  { id: 'trompa', name: 'Trompa em Fá', group: 'Metais', key: 'Fá', transpose: 7 },
  { id: 'trombone', name: 'Trombone', group: 'Metais', key: 'Dó', transpose: 0 },
  { id: 'tuba', name: 'Tuba', group: 'Metais', key: 'Dó', transpose: 0 },
]

export const DEFAULT_INSTRUMENT = INSTRUMENTS[0]

export function findInstrument(id: string | null | undefined): Instrument {
  return INSTRUMENTS.find((i) => i.id === id) ?? DEFAULT_INSTRUMENT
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
