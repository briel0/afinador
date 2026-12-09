// Lógica musical pura: frequência <-> nota, cents, transposição e nomes.
// Notas são números MIDI (Lá4 = 69, Dó4 = 60). Oitava em notação científica.

export type Naming = 'solfejo' | 'letras'

// Conjunto fixo de acidentes: sustenido por padrão, bemol onde o músico de sopro fala bemol.
const NAMES: Record<Naming, readonly string[]> = {
  solfejo: ['Dó', 'Dó♯', 'Ré', 'Mi♭', 'Mi', 'Fá', 'Fá♯', 'Sol', 'Lá♭', 'Lá', 'Si♭', 'Si'],
  letras: ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'],
}

export const A4_MIN = 430
export const A4_MAX = 450
export const A4_DEFAULT = 440

/** Margem (em cents) para considerar afinado. */
export const IN_TUNE_CENTS = 5
/** Até aqui é "quase" (amarelo); acima, longe (vermelho). */
export const CLOSE_CENTS = 15

/** Número MIDI fracionário de uma frequência. */
export function freqToMidi(freq: number, a4 = A4_DEFAULT): number {
  return 69 + 12 * Math.log2(freq / a4)
}

export function midiToFreq(midi: number, a4 = A4_DEFAULT): number {
  return a4 * 2 ** ((midi - 69) / 12)
}

export interface Reading {
  /** Nota MIDI mais próxima, já na escrita do instrumento (transposta). */
  written: number
  /** Nota MIDI mais próxima em som real. */
  sounding: number
  /** Desvio em cents em relação à nota mais próxima, de -50 a +50. */
  cents: number
}

/**
 * Converte uma frequência medida na leitura do afinador.
 * `transpose` é quantos semitons a nota escrita fica acima do som real
 * (clarinete em Si♭ = 2, sax alto = 9, sax tenor = 14...).
 */
export function readFrequency(freq: number, a4: number, transpose: number): Reading {
  const exact = freqToMidi(freq, a4)
  const sounding = Math.round(exact)
  const cents = (exact - sounding) * 100
  return { sounding, written: sounding + transpose, cents }
}

export function pitchClass(midi: number): number {
  return ((midi % 12) + 12) % 12
}

/** Oitava científica (Dó4 = Dó central). */
export function octave(midi: number): number {
  return Math.floor(midi / 12) - 1
}

export function noteName(midi: number, naming: Naming): string {
  return NAMES[naming][pitchClass(midi)]
}

export function noteLabel(midi: number, naming: Naming): string {
  return `${noteName(midi, naming)}${octave(midi)}`
}

export function noteNames(naming: Naming): readonly string[] {
  return NAMES[naming]
}

export type Zone = 'afinado' | 'perto' | 'longe'

export function zone(cents: number): Zone {
  const c = Math.abs(cents)
  if (c <= IN_TUNE_CENTS) return 'afinado'
  if (c <= CLOSE_CENTS) return 'perto'
  return 'longe'
}

export function clampA4(hz: number): number {
  return Math.min(A4_MAX, Math.max(A4_MIN, Math.round(hz)))
}
