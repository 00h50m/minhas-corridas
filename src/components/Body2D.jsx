// Corpo em 2D (desenho próprio, leve): frente e costas lado a lado; cada grupo muscular é tocável.
import { MUSCLE_BY_ID } from '../lib/fatigue.js'

// Meia figura (lado esquerdo da tela); o outro lado é espelhado. [músculo | null (neutro), tipo, atributos]
const SHARED_TOP = [
  [null, 'ellipse', { cx: 50, cy: 15, rx: 9, ry: 11 }],
  [null, 'path', { d: 'M45 25 H50 V33 H44 Z' }]
]
const FRONT = [
  ...SHARED_TOP,
  ['front-delts', 'path', { d: 'M38 35 Q29 35 26 44 Q27 50 31 51 Q35 44 40 41 Z' }],
  ['side-delts', 'path', { d: 'M26 44 Q23 50 24 57 L28 55 Q28 50 31 51 Z' }],
  ['chest', 'path', { d: 'M50 35 H40 Q34 40 33 50 Q36 58 44 58 Q49 57 50 55 Z' }],
  ['biceps', 'path', { d: 'M24 57 Q21 66 22 75 L28 76 Q31 66 30 54 Z' }],
  ['forearms', 'path', { d: 'M22 77 Q18 88 18 100 L23 101 Q27 89 28 78 Z' }],
  [null, 'ellipse', { cx: 20, cy: 106, rx: 3.6, ry: 5 }],
  ['obliques', 'path', { d: 'M34 56 Q33 72 35 92 L42 95 L42 60 Q37 59 34 56 Z' }],
  ['rectus', 'path', { d: 'M50 58 H43 V95 Q46 99 50 100 Z' }],
  [null, 'path', { d: 'M35 93 L50 101 V110 H34 Q33 100 35 93 Z' }],
  ['quads', 'path', { d: 'M34 110 Q30 130 34 156 L44 157 Q46 134 46 112 Z' }],
  ['adductors', 'path', { d: 'M46 112 Q47 128 45 146 L49 140 L50 111 Z' }],
  [null, 'ellipse', { cx: 40, cy: 161, rx: 5, ry: 4.5 }],
  [null, 'path', { d: 'M35 166 Q34 184 37 202 L43 202 Q46 184 45 166 Z' }],
  [null, 'path', { d: 'M36 203 H44 L45 210 H33 Z' }]
]
const BACK = [
  ...SHARED_TOP,
  ['trapezius', 'path', { d: 'M50 26 L44 32 L36 37 Q44 41 47 50 L50 66 Z' }],
  ['rear-delts', 'path', { d: 'M36 37 Q28 37 26 44 Q27 50 31 51 Q36 45 40 42 Z' }],
  ['side-delts', 'path', { d: 'M26 44 Q23 50 24 57 L28 55 Q28 50 31 51 Z' }],
  ['triceps', 'path', { d: 'M24 57 Q21 66 22 75 L28 76 Q31 66 30 54 Z' }],
  ['forearms', 'path', { d: 'M22 77 Q18 88 18 100 L23 101 Q27 89 28 78 Z' }],
  [null, 'ellipse', { cx: 20, cy: 106, rx: 3.6, ry: 5 }],
  ['back', 'path', { d: 'M40 43 Q33 52 34 66 Q35 80 39 88 L49 86 L49 68 L46 50 Z' }],
  ['lower-back', 'path', { d: 'M39 89 L50 87 V102 H37 Q36 95 39 89 Z' }],
  ['glutes', 'path', { d: 'M37 103 H50 V124 Q42 128 35 122 Q33 112 37 103 Z' }],
  ['hamstrings', 'path', { d: 'M35 125 Q31 140 34 156 L44 157 Q47 140 49 126 Q42 129 35 125 Z' }],
  [null, 'ellipse', { cx: 40, cy: 161, rx: 5, ry: 4.5 }],
  ['calves', 'path', { d: 'M35 166 Q32 178 35 190 L44 190 Q47 178 45 166 Z' }],
  [null, 'path', { d: 'M36 190 Q36 197 37 202 L43 202 L44 190 Z' }],
  [null, 'path', { d: 'M36 203 H44 L45 210 H33 Z' }]
]

function Half({ parts, colors, neutral, selected, onSelect }) {
  return parts.map(([m, T, a], i) => {
    if (!m) return <T key={i} {...a} fill={neutral} className="b2-neutral" />
    const label = MUSCLE_BY_ID[m].label
    return (
      <T
        key={i} {...a} fill={colors[m] ?? neutral} className={`b2-m${selected === m ? ' on' : ''}`} data-m={m}
        role="button" tabIndex={0} aria-label={label} aria-pressed={selected === m}
        onClick={() => onSelect(selected === m ? null : m)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(selected === m ? null : m) } }}
      ><title>{label}</title></T>
    )
  })
}

function Figure({ parts, title, ...p }) {
  return (
    <figure className="b2-fig">
      <svg viewBox="12 0 76 214" role="group" aria-label={title}>
        <g><Half parts={parts} {...p} /></g>
        <g transform="translate(100 0) scale(-1 1)"><Half parts={parts} {...p} /></g>
      </svg>
      <figcaption className="small muted">{title}</figcaption>
    </figure>
  )
}

export default function Body2D(props) {
  return (
    <div className="body2d" data-testid="body-2d">
      <Figure parts={FRONT} title="Frente" {...props} />
      <Figure parts={BACK} title="Costas" {...props} />
    </div>
  )
}

