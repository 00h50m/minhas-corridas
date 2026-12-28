// Semana em lista (segunda a domingo): provas e treinos de cada dia, com a situação de cada um.
// Mesmos dados e cores do calendário do mês (WorkoutMonth); um toque abre o treino ou a prova.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { IconChevronL, IconChevronR, IconFlag, SportIcon } from './Icons.jsx'
import { byDay, cellLabel } from '../lib/monthCal.js'
import { DOW_SHORT, weekStart, workoutState } from '../lib/trainingWeek.js'
import { addDaysISO, formatDateBR } from '../lib/dates.js'

const STATE_LABEL = { feito: 'feito', pulado: 'não fiz', passou: 'passou sem marcar', hoje: 'hoje', futuro: 'planejado' }

export default function WeekAgenda({ workouts, races, today }) {
  const [start, setStart] = useState(() => weekStart(today))
  const map = byDay(workouts, races)
  const cur = weekStart(today)
  const title = start === cur ? 'Esta semana' : start === addDaysISO(cur, 7) ? 'Próxima semana' : start === addDaysISO(cur, -7) ? 'Semana passada' : 'Semana'
  const days = Array.from({ length: 7 }, (_, i) => addDaysISO(start, i))
  return (
    <div className="card wa" data-testid="week-agenda">
      <div className="tw-head">
        <button type="button" className="icon-btn" onClick={() => setStart(addDaysISO(start, -7))} aria-label="Semana anterior"><IconChevronL /></button>
        <div style={{ textAlign: 'center' }}>
          <b>{title}</b>
          <div className="muted small">{formatDateBR(start).slice(0, 5)} – {formatDateBR(days[6]).slice(0, 5)}</div>
        </div>
        <button type="button" className="icon-btn" onClick={() => setStart(addDaysISO(start, 7))} aria-label="Próxima semana"><IconChevronR /></button>
      </div>
      <ul className="wa-days">
        {days.map((d, i) => {
          const it = map.get(d) ?? { workouts: [], races: [] }
          return (
            <li key={d} className={`wa-day${d === today ? ' today' : ''}`} data-testid={`wa-day-${d}`}>
              <div className="wa-date"><span>{DOW_SHORT[i]}</span><b>{Number(d.slice(8))}</b></div>
              <div className="wa-items">
                {it.races.map((r) => (
                  <Link key={r.id} to={`/corridas/${r.id}`} className="wa-item">
                    <span className="wm-ic wm-race"><IconFlag /></span>
                    <span className="wa-name"><b>{r.name}</b></span>
                    <span className="wm-tag ws-futuro">{r.status === 'concluida' ? 'prova feita' : 'prova'}</span>
                  </Link>
                ))}
                {it.workouts.map((w) => {
                  const st = workoutState(w, today)
                  const lab = cellLabel(w)
                  return (
                    <Link key={w.id} to={`/treinos/${w.id}`} className="wa-item" data-testid="wa-item">
                      <span className={`wm-ic ws-${st}`}><SportIcon sport={w.sport} /></span>
                      <span className="wa-name">{w.name}{lab && <span className="muted"> · {lab}</span>}</span>
                      <span className={`wm-tag ws-${st}`}>{STATE_LABEL[st]}</span>
                    </Link>
                  )
                })}
                {!it.races.length && !it.workouts.length && <span className="muted small">—</span>}
              </div>
            </li>
          )
        })}
      </ul>
      {start !== cur && <button type="button" className="link-btn" onClick={() => setStart(cur)}>Voltar para esta semana</button>}
    </div>
  )
}
