import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Gauge } from './Gauge'
import { MicListener, ScreenAwake, ToneGenerator, audioSuspended, resumeAudio, type MicError } from './audio'
import { findInstrument, groupedInstruments, nearestString, withOctave, type Instrument, type Octave } from './instruments'
import { A4_MAX, A4_MIN, clampA4, freqToMidi, midiToFreq, noteName, noteNames, octave, zone, type Naming } from './music'
import { Smoother } from './pitch'
import { useSettings, type Settings } from './settings'

type Mode = 'afinador' | 'gerador'

const awake = new ScreenAwake()

export function App() {
  const [settings, update] = useSettings()
  const [mode, setMode] = useState<Mode>('afinador')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const inst = useMemo(() => withOctave(findInstrument(settings.instrument), settings.octave), [settings.instrument, settings.octave])

  return (
    <main class="app">
      {/* O nome do app já está no ícone e no título da janela: o topo fica só com abas e ajustes. */}
      <h1 class="sr-only">Afinador</h1>
      <header class="top">
        <nav class="tabs" role="tablist">
          {(['afinador', 'gerador'] as const).map((m) => (
            <button role="tab" aria-selected={mode === m} class={mode === m ? 'tab on' : 'tab'} onClick={() => setMode(m)}>
              {m === 'afinador' ? 'Afinador' : 'Gerador'}
            </button>
          ))}
        </nav>
        <button class="settings-btn" aria-haspopup="dialog" onClick={() => setSettingsOpen(true)}>
          <span class="settings-text">
            <span class="settings-inst">{inst.short}</span>
            <span class="settings-a4"><span class="sr-only">Lá </span>{settings.a4}<span class="sr-only"> Hz</span></span>
          </span>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M4 7h10M18 7h2M4 17h2M10 17h10" stroke="currentColor" stroke-width="2" fill="none" />
            <rect x="14" y="4.5" width="4" height="5" fill="currentColor" />
            <rect x="6" y="14.5" width="4" height="5" fill="currentColor" />
          </svg>
          <span class="sr-only">Ajustes</span>
        </button>
      </header>

      {mode === 'afinador' ? <Tuner inst={inst} settings={settings} /> : <Generator inst={inst} settings={settings} update={update} />}

      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} settings={settings} update={update} />
    </main>
  )
}

function InstrumentPicker({ inst, onChange }: { inst: Instrument; onChange: (id: string) => void }) {
  return (
    <label class="picker">
      <span class="caps">Transposição</span>
      <select value={inst.id} onChange={(e) => onChange(e.currentTarget.value)}>
        {groupedInstruments().map(([group, list]) => (
          <optgroup label={group}>
            {list.map((i) => (
              <option value={i.id}>{i.name}</option>
            ))}
          </optgroup>
        ))}
      </select>
      <span class="hint">{inst.hint}</span>
    </label>
  )
}

/**
 * Nome grande da nota. As fontes do app não têm ♯ e ♭, então o navegador usa outra fonte
 * para eles, mais alta e mais funda, que invadia o rótulo de baixo. O acidente vira um
 * expoente: menor, elevado e sem altura de linha própria.
 */
function BigNote({ name }: { name: string }) {
  const last = name.at(-1)
  if (last !== '♯' && last !== '♭') return <>{name}</>
  return (
    <>
      {name.slice(0, -1)}
      <span class="acc">{last}</span>
    </>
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
  const [needsTap, setNeedsTap] = useState(false)
  const [error, setError] = useState<MicError | null>(null)
  const [midi, setMidi] = useState<number | null>(null)
  const [live, setLive] = useState(false)

  const mic = useRef<MicListener | null>(null)
  const smoother = useRef(new Smoother())
  const lastHeard = useRef(0)
  const a4 = useRef(settings.a4)
  /** Incrementa a cada start/stop: um start que termina depois de um stop se descarta. */
  const gen = useRef(0)

  // Trocar o Lá de referência muda a escala inteira: recomeça a suavização.
  useEffect(() => {
    a4.current = settings.a4
    smoother.current.reset()
  }, [settings.a4])

  const stop = () => {
    gen.current++
    mic.current?.stop()
    mic.current = null
    setListening(false)
    setLive(false)
    void awake.set(false)
  }

  const start = async () => {
    if (mic.current) return
    const my = ++gen.current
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
    } catch (e) {
      if (my === gen.current) setError(e as MicError)
      return
    }
    if (my !== gen.current) return m.stop()
    mic.current = m
    setListening(true)
    void awake.set(true)
    // Sem toque prévio o Chrome deixa o áudio suspenso: qualquer toque na tela libera.
    if (audioSuspended()) {
      setNeedsTap(true)
      const unlock = () => {
        void resumeAudio().then(() => setNeedsTap(audioSuspended()))
        void awake.set(true)
      }
      document.addEventListener('pointerdown', unlock, { once: true })
    }
  }

  // Liga sozinho ao abrir; desliga ao sair do app ou da aba Afinador (exclusivo com o gerador).
  useEffect(() => {
    void start()
    const onVisibility = () => (document.hidden ? stop() : void start())
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      stop()
    }
  }, [])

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
          {reading ? <BigNote name={noteName(reading.written, settings.naming)} /> : <span class="empty">--</span>}
          {reading && <span class="oct">{octave(reading.written)}</span>}
        </div>
        <div class="meta">
          <span class={`status ${reading?.zone ?? 'idle'}`}>
            {status ?? (needsTap ? 'Toque na tela para começar' : listening ? 'Toque uma nota' : error ? 'Sem microfone' : 'Abrindo microfone')}
          </span>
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

      {error && (
        <div class="error">
          <p>{MIC_ERRORS[error]}</p>
          <button class="btn" onClick={() => void start()}>
            Tentar de novo
          </button>
        </div>
      )}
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
          <BigNote name={noteName(written, settings.naming)} />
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

function SettingsDialog(props: { open: boolean; onClose: () => void; settings: Settings; update: (p: Partial<Settings>) => void }) {
  const { open, onClose, settings, update } = props
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      class="panel sheet"
      aria-label="Ajustes"
      onClose={onClose}
      // Toque fora do painel (no fundo escurecido) fecha.
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div class="sheet-head">
        <h2 class="panel-title">Ajustes</h2>
        <button class="close" aria-label="Fechar" onClick={onClose}>
          ×
        </button>
      </div>
      <div class="panel-body">
        <InstrumentPicker inst={findInstrument(settings.instrument)} onChange={(id) => update({ instrument: id })} />
        {/* As cordas já têm a oitava certa; nas transposições o ajuste cobre sax tenor, trompete em Sol etc. */}
        {!findInstrument(settings.instrument).strings && (
          <div class="row">
            <span class="caps">Oitava do som</span>
            <Seg<Octave>
              value={settings.octave}
              options={[
                [-1, '8ª abaixo'],
                [0, 'Normal'],
                [1, '8ª acima'],
              ]}
              onChange={(octave) => update({ octave })}
            />
          </div>
        )}
        <div class="row">
          <span class="caps">Lá de referência</span>
          <Stepper value={settings.a4} min={A4_MIN} max={A4_MAX} onChange={(v) => update({ a4: clampA4(v) })} label={(v) => `${v} Hz`} />
        </div>
        <div class="row">
          <span class="caps">Notas</span>
          <Seg<Naming>
            value={settings.naming}
            options={[
              ['solfejo', 'Dó Ré Mi'],
              ['letras', 'C D E'],
            ]}
            onChange={(naming) => update({ naming })}
          />
        </div>
      </div>
    </dialog>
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

function Seg<T>(props: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  const { value, options, onChange } = props
  return (
    <div class="seg" role="radiogroup">
      {options.map(([v, label]) => (
        <button role="radio" aria-checked={value === v} class={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  )
}
