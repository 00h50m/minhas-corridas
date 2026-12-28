// Registro rápido: treino feito em até 3 toques — 1) o quê (o planejado do dia ou a modalidade),
// 2) quanto tempo, 3) esforço de 0 a 10 (salva no toque). Hoje por padrão; “Ontem” muda a data.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Sheet, useUI } from './ui.jsx'
import { SportIcon, IconBack } from './Icons.jsx'
import { saveWorkout } from '../services/store.js'
import { EFFORTS, QUICK_MINUTES, QUICK_SPORTS, effortLabel, plannedMinutes, plannedOn, quickDone } from '../lib/quickLog.js'
import { sportOf } from '../lib/workout.js'
import { addDaysISO } from '../lib/dates.js'

// Mesmos nomes do Painel (academia = musculação)
const sportLabel = (s) => (s === 'academia' ? 'Musculação' : sportOf({ sport: s }).label.split(' /')[0])

export default function QuickLog({ workouts, today, onClose }) {
  const { notify } = useUI()
  const [date, setDate] = useState(today)
  const [pick, setPick] = useState(null) // { workout } | { sport }
  const [min, setMin] = useState(null)
  const [other, setOther] = useState('')
  const planned = plannedOn(workouts, date)
  const step = !pick ? 1 : min == null ? 2 : 3
  const what = pick?.workout ? pick.workout.name : pick ? sportLabel(pick.sport) : null
  const suggested = pick?.workout ? plannedMinutes(pick.workout) : null

  const save = (effort) => {
    const w = quickDone({ workout: pick.workout ?? null, sport: pick.sport, date, min, effort })
    saveWorkout(w)
    notify(`${what} registrado: ${min} min, esforço ${effort}`)
    onClose(w)
  }
  const back = () => (step === 3 ? setMin(null) : setPick(null))

  return (
    <Sheet title="Registrar treino feito" onClose={() => onClose(null)}>
      <div className="ql" data-testid="quick-log">
        <div className="ql-top">
          {step > 1 ? <button type="button" className="link-btn ql-back" onClick={back} data-testid="ql-back"><IconBack /> {what}{step === 3 ? ` · ${min} min` : ''}</button> : <span className="muted small">Passo 1 de 3 · o que você fez?</span>}
          <div className="ql-date" role="radiogroup" aria-label="Dia">
            {[[today, 'Hoje'], [addDaysISO(today, -1), 'Ontem']].map(([d, l]) => <button key={d} type="button" role="radio" aria-checked={date === d} className={`chip${date === d ? ' chip-on' : ''}`} onClick={() => { setDate(d); setPick(null); setMin(null) }} data-testid={`ql-date-${l.toLowerCase()}`}>{l}</button>)}
          </div>
        </div>

        {step === 1 && (
          <>
            {planned.length > 0 && (
              <div className="ql-group">
                <div className="ql-label small">Planejado para {date === today ? 'hoje' : 'ontem'}</div>
                {planned.map((w) => (
                  <button key={w.id} type="button" className="ql-opt ql-planned" onClick={() => setPick({ workout: w, sport: w.sport })} data-testid="ql-planned">
                    <span className="wm-card-ic ws-futuro"><SportIcon sport={w.sport} /></span><span><b>{w.name}</b>{plannedMinutes(w) ? <span className="muted small"> · {plannedMinutes(w)} min</span> : null}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="ql-grid" data-testid="ql-sports">
              {QUICK_SPORTS.map((s) => (
                <button key={s} type="button" className="ql-opt" onClick={() => setPick({ sport: s })} data-testid={`ql-sport-${s}`}>
                  <span className="wm-card-ic ws-feito"><SportIcon sport={s} /></span><span>{sportLabel(s)}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <div className="muted small">Passo 2 de 3 · quanto tempo?</div>
            <div className="ql-chips" data-testid="ql-minutes">
              {suggested && <button type="button" className="ql-chip ql-sug" onClick={() => setMin(suggested)} data-testid="ql-min-planned">{suggested} min<small>planejado</small></button>}
              {QUICK_MINUTES.filter((m) => m !== suggested).map((m) => <button key={m} type="button" className="ql-chip" onClick={() => setMin(m)} data-testid={`ql-min-${m}`}>{m} min</button>)}
            </div>
            <form className="ql-other" onSubmit={(e) => { e.preventDefault(); const n = Math.round(Number(other)); if (n >= 1 && n <= 600) setMin(n) }}>
              <input type="number" inputMode="numeric" min="1" max="600" placeholder="Outro" value={other} onChange={(e) => setOther(e.target.value)} aria-label="Outro tempo em minutos" data-testid="ql-min-other" />
              <span className="muted small">min</span>
              <button type="submit" className="btn btn-sm" disabled={!(Number(other) >= 1 && Number(other) <= 600)}>OK</button>
            </form>
          </>
        )}

        {step === 3 && (
          <>
            <div className="muted small">Passo 3 de 3 · esforço (0 = nada, 10 = máximo). Toque para salvar.</div>
            <div className="ql-effort" role="group" aria-label="Esforço de 0 a 10" data-testid="ql-effort">
              {EFFORTS.map((n) => <button key={n} type="button" className={`ql-e e${n}`} onClick={() => save(n)} aria-label={`${n} (${effortLabel(n)})`} data-testid={`ql-e${n}`}>{n}</button>)}
            </div>
            <div className="ql-scale small muted"><span>0 nada</span><span>3 leve</span><span>5 moderado</span><span>7 forte</span><span>10 máximo</span></div>
            {pick?.workout && <p className="note">Marca “{pick.workout.name}” como feito. Se o relógio trouxer esta atividade, os dados dele completam este registro (sem duplicar).</p>}
            {!pick?.workout && <p className="note">Se o relógio trouxer esta atividade, os dados dele completam este registro (sem duplicar). Distância e observações: abra o treino depois em <Link to="/treinos" onClick={() => onClose(null)}>Treinos</Link>.</p>}
          </>
        )}
      </div>
    </Sheet>
  )
}
