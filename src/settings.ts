// Configurações salvas no aparelho. Leitura e escrita protegidas: em aba anônima
// ou com armazenamento bloqueado o app funciona com os padrões.
import { useEffect, useState } from 'preact/hooks'
import { A4_DEFAULT, clampA4, type Naming } from './music'
import { findInstrument } from './instruments'

export interface Settings {
  instrument: string
  a4: number
  naming: Naming
  volume: number
}

const KEY = 'afinador:v1'

const DEFAULTS: Settings = { instrument: 'cromatico', a4: A4_DEFAULT, naming: 'solfejo', volume: 0.5 }

function load(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>
    return {
      instrument: findInstrument(raw.instrument).id,
      a4: clampA4(Number(raw.a4) || A4_DEFAULT),
      naming: raw.naming === 'letras' ? 'letras' : 'solfejo',
      volume: typeof raw.volume === 'number' ? Math.min(1, Math.max(0, raw.volume)) : DEFAULTS.volume,
    }
  } catch {
    return DEFAULTS
  }
}

export function useSettings() {
  const [settings, setSettings] = useState<Settings>(load)
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(settings))
    } catch {
      // armazenamento indisponível
    }
  }, [settings])
  const update = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }))
  return [settings, update] as const
}
