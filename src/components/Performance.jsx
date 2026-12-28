// Desempenho por modalidade: período (4, 12, 24, 52 semanas), totais, gráfico semana a semana,
// carga por exercício (musculação) e tempo em cada zona de FC — tudo filtrado pela modalidade.
import { Suspense, lazy, useState } from 'react'
import HrZones from './HrZones.jsx'
import { PERIODS, doneActivities, modalitiesWithData, performance } from '../lib/performance.js'
import { kgLabel } from '../lib/strength.js'
import { formatKm } from '../lib/format.js'

const PerfChart = lazy(() => import('./PerfChart.jsx'))
const memo = { weeks: 12, mod: null }
const pace = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`
const hours = (s) => {
  const m = Math.round(s / 60)
  return m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : `${m} min`
}

function Tile({ v, l, testid }) {
  return <div className="stat" data-testid={testid}><div className="v">{v}</div><div className="l">{l}</div></div>
}

export default function Performance({ workouts, races, today }) {
  const acts = doneActivities(workouts, races, today)
  const mods = modalitiesWithData(acts)
  const [weeks, setWeeksState] = useState(memo.weeks)
  const [modSel, setModState] = useState(memo.mod)
  const setWeeks = (w) => { memo.weeks = w; setWeeksState(w) }
  const setMod = (m) => { memo.mod = m; setModState(m) }
  if (!mods.length) {
    return (
      <>
        <div className="section-title"><h2>Desempenho</h2></div>
        <div className="card muted small" data-testid="perf-empty">Sem treinos feitos ou provas concluídas registrados para medir o desempenho.</div>
      </>
    )
  }
  const mod = mods.some((m) => m.id === modSel) ? modSel : mods[0].id
  const p = performance(acts, today, weeks, mod)
  const t = p.totals
  let tiles
  if (mod === 'corrida') {
    tiles = [
      [t.km != null ? formatKm(t.km) : '—', t.km != null ? 'distância' : 'sem distância', 'perf-km'],
      [t.sec != null ? hours(t.sec) : '—', t.sec != null ? 'tempo' : 'sem tempo', 'perf-time'],
      [t.pace ? <>{pace(t.pace)}<small className="perf-unit">/km</small></> : '—', t.pace ? 'pace médio' : 'sem pace', 'perf-pace']
    ]
  } else if (mod === 'academia') {
    tiles = [
      [t.sessions || '—', t.sessions ? (t.sessions === 1 ? 'sessão' : 'sessões') : 'sem sessão', 'perf-sessions'],
      [t.sec != null ? hours(t.sec) : '—', t.sec != null ? 'tempo' : 'sem tempo', 'perf-time'],
      [t.volume != null ? `${Math.round(t.volume / 100) / 10}`.replace('.', ',') + ' t' : '—', t.volume != null ? 'volume (kg × rep.)' : 'sem carga anotada', 'perf-volume']
    ]
  } else {
    tiles = [
      [t.sessions || '—', t.sessions ? (t.sessions === 1 ? 'sessão' : 'sessões') : 'sem sessão', 'perf-sessions'],
      [t.sec != null ? hours(t.sec) : '—', t.sec != null ? 'tempo' : 'sem tempo', 'perf-time'],
      [t.km != null ? formatKm(t.km) : '—', t.km != null ? 'distância' : 'sem distância', 'perf-km']
    ]
  }
  return (
    <>
      <div className="section-title"><h2>Desempenho</h2></div>
      <div className="card perf" data-testid="performance">
        <div className="tabs perf-periods" role="tablist" aria-label="Período">
          {PERIODS.map((w) => <button key={w} type="button" role="tab" aria-selected={weeks === w} onClick={() => setWeeks(w)} data-testid={`perf-w${w}`}>{w} sem</button>)}
        </div>
        {mods.length > 1 && (
          <div className="perf-mods" role="radiogroup" aria-label="Modalidade">
            {mods.map((m) => <button key={m.id} type="button" role="radio" aria-checked={mod === m.id} className={`chip${mod === m.id ? ' chip-on' : ''}`} onClick={() => setMod(m.id)} data-testid={`perf-mod-${m.id}`}>{m.label}</button>)}
          </div>
        )}
        {t.sessions === 0 ? (
          <div className="muted small perf-none" data-testid="perf-none">Nenhuma atividade de {mods.find((m) => m.id === mod).label.toLowerCase()} registrada nas últimas {weeks} semanas.</div>
        ) : (
          <>
            <div className="stats perf-stats">{tiles.map(([v, l, id]) => <Tile key={id} v={v} l={l} testid={id} />)}</div>
            <Suspense fallback={<div className="perf-chart" />}><PerfChart weeks={p.weeks} modality={mod} /></Suspense>
            {mod === 'corrida' && t.pace != null && <p className="note">Pace médio = tempo total ÷ distância total ({formatKm(t.paceKm)} com tempo e distância).{t.untimed ? ` ${t.untimed} sem tempo registrado ${t.untimed === 1 ? 'ficou' : 'ficaram'} de fora.` : ''}</p>}
            {mod === 'academia' && p.exercises.length > 0 && (
              <ul className="plain-list perf-ex" data-testid="perf-ex">
                {p.exercises.map((x) => (
                  <li key={x.name}><span>{x.name}<span className="muted small"> · {x.sessions} {x.sessions === 1 ? 'sessão' : 'sessões'}</span></span><span className="right small">{x.firstKg && x.lastKg && x.firstKg !== x.lastKg ? <>{kgLabel(x.firstKg)} → <b>{kgLabel(x.lastKg)}</b></> : <b>{kgLabel(x.lastKg ?? x.bestKg)}</b>}</span></li>
                ))}
              </ul>
            )}
            <div className="perf-zones" data-testid="perf-zones">
              {p.hist ? <HrZones hist={p.hist} noRead title={`Zonas de FC · ${p.histCount} ${p.histCount === 1 ? 'atividade' : 'atividades'} com FC`} /> : <div className="muted small">Zonas de FC: nenhuma atividade com FC registrada neste período (vem do arquivo do relógio).</div>}
            </div>
          </>
        )}
      </div>
    </>
  )
}
