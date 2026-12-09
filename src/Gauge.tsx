import { CLOSE_CENTS, IN_TUNE_CENTS, type Zone } from './music'

// Ponteiro analógico: -50 a +50 cents num arco de 150°.
const CX = 160
const CY = 160
const R = 136
const SPAN = 75 // graus para cada lado

const angle = (cents: number) => (Math.max(-50, Math.min(50, cents)) / 50) * SPAN

function polar(deg: number, r: number) {
  const rad = ((deg - 90) * Math.PI) / 180
  return [CX + r * Math.cos(rad), CY + r * Math.sin(rad)] as const
}

function arc(fromCents: number, toCents: number, r: number) {
  const [x1, y1] = polar(angle(fromCents), r)
  const [x2, y2] = polar(angle(toCents), r)
  return `M${x1.toFixed(2)} ${y1.toFixed(2)} A${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`
}

const TICKS = Array.from({ length: 21 }, (_, i) => -50 + i * 5)

export function Gauge({ cents, zone }: { cents: number | null; zone: Zone | null }) {
  const a = cents === null ? 0 : angle(cents)
  return (
    <svg class="gauge" viewBox="0 0 320 176" role="img" aria-label={cents === null ? 'Sem nota' : `${Math.round(cents)} cents`}>
      <path class="zone longe" d={arc(-50, -CLOSE_CENTS, R)} />
      <path class="zone perto" d={arc(-CLOSE_CENTS, -IN_TUNE_CENTS, R)} />
      <path class="zone afinado" d={arc(-IN_TUNE_CENTS, IN_TUNE_CENTS, R)} />
      <path class="zone perto" d={arc(IN_TUNE_CENTS, CLOSE_CENTS, R)} />
      <path class="zone longe" d={arc(CLOSE_CENTS, 50, R)} />

      {TICKS.map((t) => {
        const major = t % 25 === 0
        const [x1, y1] = polar(angle(t), R - 12)
        const [x2, y2] = polar(angle(t), R - (major ? 30 : t % 10 === 0 ? 22 : 18))
        return <line class={major ? 'tick major' : 'tick'} x1={x1} y1={y1} x2={x2} y2={y2} />
      })}

      {[-50, -25, 0, 25, 50].map((t) => {
        const [x, y] = polar(angle(t), R - 44)
        return (
          <text class="tick-label" x={x} y={y + 4}>
            {t > 0 ? `+${t}` : t}
          </text>
        )
      })}

      <g class={`needle ${zone ?? 'idle'}`} style={{ transform: `rotate(${a}deg)` }}>
        <line x1={CX} y1={CY} x2={CX} y2={CY - R + 4} />
      </g>
      <rect class="hub" x={CX - 7} y={CY - 7} width="14" height="14" />
    </svg>
  )
}
