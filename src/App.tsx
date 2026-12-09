import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Gauge } from './Gauge'
import { MicListener, ScreenAwake, ToneGenerator, type MicError } from './audio'
import { findInstrument, groupedInstruments, nearestString, type Instrument } from './instruments'
import { A4_MAX, A4_MIN, clampA4, freqToMidi, midiToFreq, noteName, noteNames, octave, zone, type Naming } from './music'
import { Smoother } from './pitch'
import { useSettings, type Settings } from './settings'

type Mode = 'afinador' | 'gerador'

const awake = new ScreenAwake()

export function App() {
  const [settings, update] = useSettings()
  const [mode, setMode] = useState<Mode>('afinador')
  const inst = findInstrument(settings.instrument)

  return (
    <main class="app">
      <header class="top">
        <h1 class="brand">Afinador</h1>
        <span class="caps">Lá = {settings.a4} Hz</span>
      </header>

      <InstrumentPicker inst={inst} onChange={(id) => update({ instrument: id })} />

      <nav class="tabs" role="tablist">
        {(['afinador', 'gerador'] as const).map((m) => (
          <button role="tab" aria-selected={mode === m} class={mode === m ? 'tab on' : 'tab'} onClick={() => setMode(m)}>
            {m === 'afinador' ? 'Afinador' : 'Gerador'}
          </button>
        ))}
      </nav>

      {mode === 'afinador' ? <Tuner inst={inst} settings={settings} /> : <Generator inst={inst} settings={settings} update={update} />}

      <SettingsPanel settings={settings} update={update} />
    </main>
  )
}

function InstrumentPicker({ inst, onChange }: { inst: Instrument; onChange: (id: string) => void }) {
  return (
    <label class="picker">
      <span class="caps">Instrumento</span>
      <select value={inst.id} onChange={(e) => onChange(e.currentTarget.value)}>
        {groupedInstruments().map(([group, list]) => (
          <optgroup label={group}>
            {list.map((i) => (
              <option value={i.id}>{i.name}</option>
            ))}
          </optgroup>
        ))}
      </select>
      <span class="hint">
        {inst.transpose === 0
          ? 'Notas em som real.'
          : `Notas na escrita do instrumento (em ${inst.key}${inst.transpose >= 12 ? ', uma oitava acima do som' : ''}).`}
      </span>
    </label>
  )
}

/* ---------------- afinador ---------------- */

const MIC_ERRORS: Record<MicError, string> = {
  negado: 'Permissão do microfone negada. Libere o microfone nas configurações do navegador para este site.',
  'sem-microfone': 'Nenhum microfone encontrado neste aparelho.',
  'sem-suporte': 'Este navegador não dá acesso ao microfone. Use Chrome, Safari ou Firefox atualizados.',
  outro: 'Não foi possível abrir o microfone. Tente de novo.',
}

/** Depois de quanto tempo sem som a leitura some. */
const HOLD_MS = 1200

function Tuner({ inst, settings }: { inst: Instrument; settings: Settings }) {
  const [listening, setListening] = useState(false)
  const [error, setError] = useState<MicError | null>(null)
  const [midi, setMidi] = useState<number | null>(null)
  const [live, setLive] = useState(false)

  const mic = useRef<MicListener | null>(null)
  const smoother = useRef(new Smoother())
  const lastHeard = useRef(0)
  const a4 = useRef(settings.a4)

  // Trocar o Lá de referência muda a escala inteira: recomeça a suavização.
  useEffect(() => {
    a4.current = settings.a4
    smoother.current.reset()
  }, [settings.a4])

  const stop = () => {
    mic.current?.stop()
    mic.current = null
    setListening(false)
    setLive(false)
    void awake.set(false)
  }

  const start = async () => {
    setError(null)
    const m = new MicListener()
    try {
      await m.start((freq) => {
        const now = performance.now()
        if (freq !== null) {
          lastHeard.current = now
          setMidi(smoother.current.push(freqToMidi(freq, a4.current)))
          setLive(true)
        } else if (now - lastHeard.current > 150) {
          smoother.current.reset()
          setLive(false)
          if (now - lastHeard.current > HOLD_MS) setMidi(null)
        }
      })
      mic.current = m
      setListening(true)
      void awake.set(true)
    } catch (e) {
      setError(e as MicError)
    }
  }

  // Sair da aba Afinador desliga o microfone (exclusivo com o gerador).
  useEffect(() => stop, [])

  const reading = useMemo(() => {
    if (midi === null) return null
    const sounding = Math.round(midi)
    // Arredonda uma vez só: o número mostrado e a zona (cor/rótulo) sempre concordam.
    const cents = Math.round((midi - sounding) * 100)
    return { sounding, written: sounding + inst.transpose, cents, freq: midiToFreq(midi, settings.a4), zone: zone(cents) }
  }, [midi, inst, settings.a4])

  const status = !reading ? null : reading.zone === 'afinado' ? 'Afinado' : reading.cents < 0 ? 'Baixo' : 'Alto'
  const string = reading ? nearestString(inst, reading.sounding) : -1

  return (
    <section class={`tuner ${live ? 'live' : 'stale'}`}>
      <Gauge cents={reading?.cents ?? null} zone={reading?.zone ?? null} />

      <div class="readout" aria-live="polite">
        <div class={`note ${reading?.zone ?? ''}`}>
          {reading ? noteName(reading.written, settings.naming) : <span class="empty">--</span>}
          {reading && <span class="oct">{octave(reading.written)}</span>}
        </div>
        <div class="meta">
          <span class={`status ${reading?.zone ?? 'idle'}`}>{status ?? (listening ? 'Toque uma nota' : 'Parado')}</span>
          <span class="nums">
            {reading ? `${reading.cents >= 0 ? '+' : '−'}${Math.abs(reading.cents)} ct · ${reading.freq.toFixed(1)} Hz` : ' '}
          </span>
        </div>
      </div>

      {inst.strings && (
        <ul class="strings" aria-label="Cordas">
          {inst.strings.map((s, i) => (
            <li class={i === string ? `on ${reading!.zone}` : ''}>{noteName(s + inst.transpose, settings.naming)}</li>
          ))}
        </ul>
      )}

      {error && <p class="error">{MIC_ERRORS[error]}</p>}

      <button class={listening ? 'btn ghost big' : 'btn big'} onClick={listening ? stop : start}>
        {listening ? 'Parar' : 'Iniciar'}
      </button>
    </section>
  )
}

/* ---------------- gerador ---------------- */

const tone = new ToneGenerator()

function Generator({ inst, settings, update }: { inst: Instrument; settings: Settings; update: (p: Partial<Settings>) => void }) {
  const [pc, setPc] = useState(9) // Lá
  const [oct, setOct] = useState(4)
  const [playing, setPlaying] = useState(false)

  const written = (oct + 1) * 12 + pc
  const freq = midiToFreq(written - inst.transpose, settings.a4)

  useEffect(() => {
    if (playing) tone.play(freq)
  }, [playing, freq])

  useEffect(() => tone.setVolume(settings.volume), [settings.volume])

  useEffect(() => {
    void awake.set(playing)
  }, [playing])

  // Sair da aba para o som.
  useEffect(
    () => () => {
      tone.stop()
      void awake.set(false)
    },
    [],
  )

  const toggle = () => {
    if (playing) tone.stop()
    setPlaying(!playing)
  }

  const pick = (p: number) => {
    if (playing && p === pc) return toggle()
    setPc(p)
    if (!playing) setPlaying(true)
  }

  return (
    <section class="generator">
      <div class="readout">
        <div class={`note ${playing ? 'playing' : ''}`}>
          {noteName(written, settings.naming)}
          <span class="oct">{oct}</span>
        </div>
        <div class="meta">
          <span class={`status ${playing ? 'playing' : 'idle'}`}>{playing ? 'Tocando' : 'Parado'}</span>
          <span class="nums">
            {freq.toFixed(1)} Hz{inst.transpose ? ` · som real ${noteName(written - inst.transpose, settings.naming)}${octave(written - inst.transpose)}` : ''}
          </span>
        </div>
      </div>

      <div class="keys" role="group" aria-label="Nota">
        {noteNames(settings.naming).map((name, p) => (
          <button class={p === pc ? (playing ? 'key on playing' : 'key on') : 'key'} aria-pressed={p === pc} onClick={() => pick(p)}>
            {name}
          </button>
        ))}
      </div>

      <div class="row">
        <span class="caps">Oitava</span>
        <Stepper value={oct} min={1} max={7} onChange={setOct} label={(v) => String(v)} />
      </div>

      <label class="row">
        <span class="caps">Volume</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={settings.volume}
          onInput={(e) => update({ volume: Number(e.currentTarget.value) })}
        />
      </label>

      <button class={playing ? 'btn ghost big' : 'btn big'} onClick={toggle}>
        {playing ? 'Parar' : 'Tocar'}
      </button>
    </section>
  )
}

/* ---------------- ajustes ---------------- */

function SettingsPanel({ settings, update }: { settings: Settings; update: (p: Partial<Settings>) => void }) {
  return (
    <section class="panel">
      <h2 class="panel-title">Ajustes</h2>
      <div class="panel-body">
        <div class="row">
          <span class="caps">Lá de referência</span>
          <Stepper value={settings.a4} min={A4_MIN} max={A4_MAX} onChange={(v) => update({ a4: clampA4(v) })} label={(v) => `${v} Hz`} />
        </div>
        <div class="row">
          <span class="caps">Notas</span>
          <div class="seg" role="radiogroup">
            {(
              [
                ['solfejo', 'Dó Ré Mi'],
                ['letras', 'C D E'],
              ] as [Naming, string][]
            ).map(([n, label]) => (
              <button role="radio" aria-checked={settings.naming === n} class={settings.naming === n ? 'on' : ''} onClick={() => update({ naming: n })}>
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

function Stepper(props: { value: number; min: number; max: number; onChange: (v: number) => void; label: (v: number) => string }) {
  const { value, min, max, onChange, label } = props
  return (
    <div class="stepper">
      <button aria-label="Diminuir" disabled={value <= min} onClick={() => onChange(value - 1)}>
        −
      </button>
      <output>{label(value)}</output>
      <button aria-label="Aumentar" disabled={value >= max} onClick={() => onChange(value + 1)}>
        +
      </button>
    </div>
  )
}
