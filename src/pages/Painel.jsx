// Painel da atleta: como estou chegando na próxima prova. Junta o que o app já sabe, sem inventar números.
import { Suspense, lazy, useState } from 'react'
import { Link } from 'react-router-dom'
import { useStore } from '../services/store.js'
import WeekAgenda from '../components/WeekAgenda.jsx'
// Mês: o mesmo calendário da aba Treinos (com remanejar), carregado só quando aberto.
const WorkoutMonth = lazy(() => import('../components/WorkoutMonth.jsx'))
import { EmptyState, TopBar } from '../components/ui.jsx'
import { activityDays, nextRacePanel, recentActivities, weekPanel } from '../lib/painel.js'
import YearMap from '../components/YearMap.jsx'
import Performance from '../components/Performance.jsx'
import EffortCard from '../components/EffortCard.jsx'
import FatigueCard from '../components/FatigueCard.jsx'
import WatchCard, { Integrations } from '../components/WatchCard.jsx'
import ReadinessCard from '../components/ReadinessCard.jsx'
import AiCard from '../components/AiCard.jsx'
// Registro rápido: abre por cima (folha), carrega quando tocado.
const QuickLog = lazy(() => import('../components/QuickLog.jsx'))
import { IconFlag, IconWatch, SportIcon } from '../components/Icons.jsx'
import { LEVEL_LABEL } from '../lib/estimates.js'
import { countdownLabel, formatDateBR, todayISO } from '../lib/dates.js'
import { formatDuration, formatKm, formatPace } from '../lib/format.js'

const FLAG = { ok: 'flag-ok', perto: 'flag-info', atencao: 'flag-warn' }

function Level({ level, testid }) {
  if (!level) return <span className="flag" data-testid={testid}>Sem dados</span>
  return <span className={`flag ${FLAG[level]}`} data-testid={testid}>{LEVEL_LABEL[level]}</span>
}

function PaceRow({ p, race }) {
  let body
  if (p.missing === 'sem-distancia') body = <>Sem distância cadastrada. <Link to={`/corridas/${race.id}/editar`}>Editar prova</Link></>
  else if (p.missing === 'sem-meta') body = <>Sem meta nesta prova{p.prediction ? <> · pelas suas provas, ~{formatDuration(p.prediction.estimate)}</> : ''}. <Link to={`/corridas/${race.id}/editar`}>Definir meta</Link></>
  else if (p.missing === 'sem-provas') body = <>Ainda sem prova concluída (3 km ou mais, últimos 2 anos) para prever o tempo.</>
  else body = <>Previsto <b>{formatDuration(p.estimate)}</b> · meta {formatDuration(p.target)} <span className="muted">({p.diff <= 0 ? `${formatDuration(-p.diff)} abaixo` : `${formatDuration(p.diff)} acima`})</span></>
  return (
    <li className="painel-row" data-testid="painel-pace">
      <div className="painel-row-head"><b>Ritmo</b><Level level={p.level} testid="painel-pace-level" /></div>
      <div className="small">{body}</div>
    </li>
  )
}

function VolumeRow({ v }) {
  let body
  if (v.missing) body = <>Nenhuma corrida planejada ou feita nas últimas {v.weeks} semanas. <Link to="/treinos/planejar">Planejar a semana</Link></>
  else {
    body = (
      <>
        <b>{v.done} de {v.planned}</b> corridas feitas nas últimas {v.weeks} semanas
        {v.kmCount > 0 && <> · <span style={{ whiteSpace: 'nowrap' }}>{formatKm(v.km)}</span></>}
        {(v.skipped > 0 || v.missed > 0) && <span className="muted"> ({[v.skipped && `${v.skipped} não ${v.skipped === 1 ? 'feita' : 'feitas'}`, v.missed && `${v.missed} sem marcar`].filter(Boolean).join(', ')})</span>}
      </>
    )
  }
  return (
    <li className="painel-row" data-testid="painel-volume">
      <div className="painel-row-head"><b>Treinos</b><Level level={v.level} testid="painel-volume-level" /></div>
      <div className="small">{body}</div>
    </li>
  )
}

function NextRace({ data }) {
  const { race: r, days, target, pace, volume, level } = data
  return (
    <>
      <Link to={`/corridas/${r.id}`} className="hero" data-testid="painel-race">
        <div className="eyebrow">Próxima prova</div>
        <div className="count">{countdownLabel(r.date, todayISO()) || `${days} dias`}</div>
        <div className="name">{r.name}</div>
        <div className="meta">{[formatDateBR(r.date), r.startTime && `largada ${r.startTime}`, [r.city, r.state].filter(Boolean).join('/')].filter(Boolean).join(' · ')}</div>
        <div className="chips">
          {r.distanceKm != null && <span className="chip">{formatKm(r.distanceKm)}</span>}
          {target ? <span className="chip">Meta {formatDuration(target.sec)}{r.distanceKm ? ` · ${formatPace(target.sec / r.distanceKm).replace(' /km', '/km')}` : ''}{target.from === 'objetivo' ? ' (objetivo)' : ''}</span> : <span className="chip chip-dim">Sem meta</span>}
        </div>
      </Link>
      <div className="card" data-testid="painel-track">
        <div className="painel-row-head">
          <h2 style={{ margin: 0 }}>Preparação</h2>
          {level ? <Level level={level} testid="painel-level" /> : <span className="muted small" data-testid="painel-level">Ainda sem dados para dizer</span>}
        </div>
        <ul className="painel-rows">
          <PaceRow p={pace} race={r} />
          <VolumeRow v={volume} />
        </ul>
        <p className="note">Estimativa pelos seus registros: ritmo pelas provas concluídas, treinos pelo planejado. Não é plano de treino.</p>
      </div>
    </>
  )
}

const of = (t) => `${t.done} de ${t.planned}`

function Tile({ v, l, testid }) {
  return <div className="stat" data-testid={testid}><div className="v">{v}</div><div className="l">{l}</div></div>
}

/** Semana: planejado × feito, km de corrida e musculação (academia registrada no app ou vinda do relógio). */
function WeekCard({ w, today }) {
  const current = w.start <= today && today <= w.end
  const kmTile = w.km != null ? formatKm(w.km) : '—'
  const kmLabel = w.km != null ? 'de corrida' : w.kmMissing ? 'corrida sem distância' : 'sem corrida'
  const notes = [
    w.all.skipped > 0 && `${w.all.skipped} não ${w.all.skipped === 1 ? 'feito' : 'feitos'}`,
    w.km != null && w.kmMissing > 0 && `${w.kmMissing} ${w.kmMissing === 1 ? 'corrida' : 'corridas'} sem distância`,
    w.lastKm != null && `semana passada: ${formatKm(w.lastKm)}`
  ].filter(Boolean)
  return (
    <>
      <div className="section-title"><h2>{current ? 'Esta semana' : 'Semana'}</h2><Link to="/treinos">Ver treinos</Link></div>
      <div className="card" data-testid="painel-week">
        <div className="muted small" style={{ marginBottom: 8 }}>{formatDateBR(w.start).slice(0, 5)} a {formatDateBR(w.end).slice(0, 5)} · planejado × feito</div>
        <div className="stats">
          <Tile v={w.all.planned ? of(w.all) : '—'} l={w.all.planned ? 'treinos' : 'sem treino'} testid="painel-week-all" />
          <Tile v={kmTile} l={kmLabel} testid="painel-week-km" />
          <Tile v={w.gym.planned ? of(w.gym) : '—'} l={w.gym.planned ? 'musculação' : 'sem musculação'} testid="painel-week-gym" />
        </div>
        {notes.length > 0 && <div className="muted small" style={{ marginTop: 10 }}>{notes.join(' · ')}</div>}
        {!w.all.planned && <Link to="/treinos/planejar" className="btn btn-dark btn-block" style={{ marginTop: 12 }}>Planejar a semana</Link>}
      </div>
    </>
  )
}

const calMemo = { view: 'semana' }

/** Calendário com corrida, musculação e provas: semana em lista ou o mês da aba Treinos. */
function CalendarCard({ workouts, races, today }) {
  const [view, setViewState] = useState(calMemo.view)
  const setView = (v) => { calMemo.view = v; setViewState(v) }
  return (
    <div className="painel-cal" data-testid="painel-cal">
      <div className="section-title"><h2>Calendário</h2><Link to="/treinos/planejar">Planejar</Link></div>
      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={view === 'semana'} onClick={() => setView('semana')} data-testid="cal-week">Semana</button>
        <button type="button" role="tab" aria-selected={view === 'mes'} onClick={() => setView('mes')} data-testid="cal-month">Mês</button>
      </div>
      {view === 'semana' ? <WeekAgenda workouts={workouts} races={races} today={today} /> : <Suspense fallback={<div className="card muted small">Abrindo o mês…</div>}><WorkoutMonth workouts={workouts} races={races} today={today} /></Suspense>}
    </div>
  )
}

/** Constância (mapa do ano e semanas seguidas) e as últimas atividades feitas. */
function ConstancyCard({ workouts, races, today }) {
  const days = activityDays(workouts, races)
  const recent = recentActivities(workouts, races, today)
  return (
    <>
      <div className="section-title"><h2>Constância</h2></div>
      {days.size ? <YearMap days={days} today={today} /> : <div className="card muted small" data-testid="year-map-empty">Nenhum treino feito ou prova concluída registrados ainda. Ao marcar treinos como feitos (ou importar do relógio), o mapa do ano e a sequência de semanas aparecem aqui.</div>}
      {recent.length > 0 && (
        <>
          <div className="section-title"><h2>Últimas atividades</h2><Link to="/treinos">Ver todas</Link></div>
          <div className="card" data-testid="recent">
            <ul className="ra-list">
              {recent.map((a) => (
                <li key={`${a.kind}-${a.id}`}>
                  <Link to={a.link} className="ra-item" data-testid="recent-item">
                    <span className={`wm-card-ic ${a.kind === 'prova' ? 'wm-race' : 'ws-feito'}`}>{a.kind === 'prova' ? <IconFlag /> : <SportIcon sport={a.sport} />}</span>
                    <span className="ra-body"><b>{a.name}</b><span className="muted small">{formatDateBR(a.date)}{a.kind === 'prova' ? ' · prova' : ''}{a.fromWatch ? <> · <IconWatch /> relógio</> : ''}</span></span>
                    <span className="ra-right">{a.km != null && <div><b>{formatKm(a.km)}</b></div>}{a.sec > 0 && <div className="muted">{formatDuration(a.sec)}</div>}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </>
  )
}

export default function Painel() {
  const { races, goals, workouts } = useStore()
  const today = todayISO()
  const data = nextRacePanel({ races, goals, workouts, today })
  const week = weekPanel(workouts, today)
  const [logging, setLogging] = useState(false)
  return (
    <>
      <TopBar title="Painel" sub="Como estou chegando na próxima prova" />
      <div className="page painel">
        {data ? (
          <NextRace data={data} />
        ) : (
          <EmptyState
            title="Nenhuma prova inscrita pela frente"
            text="Quando você marcar uma prova como inscrita, o Painel mostra quantos dias faltam e se o treino está no rumo."
            action={<Link to="/corridas" className="btn btn-primary">Ver corridas</Link>}
          />
        )}
        <div className="section-title"><h2>Prontidão hoje</h2></div>
        <ReadinessCard workouts={workouts} races={races} today={today} />
        <div className="section-title"><h2>Relógio</h2></div>
        <WatchCard today={today} />
        <div className="section-title"><h2>Esforço e sequência</h2></div>
        <EffortCard workouts={workouts} days={activityDays(workouts, races)} today={today} onLog={() => setLogging(true)} />
        {logging && <Suspense fallback={null}><QuickLog workouts={workouts} today={today} onClose={() => setLogging(false)} /></Suspense>}
        <div className="section-title"><h2>Fadiga muscular</h2></div>
        <FatigueCard workouts={workouts} races={races} today={today} />
        <div className="section-title"><h2>Sugestões da IA</h2></div>
        <AiCard races={races} goals={goals} workouts={workouts} today={today} />
        <WeekCard w={week} today={today} />
        <CalendarCard workouts={workouts} races={races} today={today} />
        <ConstancyCard workouts={workouts} races={races} today={today} />
        <Performance workouts={workouts} races={races} today={today} />
        <div className="section-title"><h2>Integrações</h2></div>
        <Integrations />
      </div>
    </>
  )
}
