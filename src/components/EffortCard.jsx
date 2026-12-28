// Esforço e sequência: o último esforço informado, a média dos 7 dias com a tendência e os 28 dias em barras.
// Dia sem esforço registrado fica vazio (não é 0); esforço 0 aparece como traço na base.
import { Link } from 'react-router-dom'
import { IconFlame } from './Icons.jsx'
import { effortLabel, effortSummary } from '../lib/quickLog.js'
import { activeWeekStreak } from '../lib/painel.js'
import { formatDateBR } from '../lib/dates.js'

const TREND = { subiu: 'acima dos 7 dias anteriores', caiu: 'abaixo dos 7 dias anteriores', estavel: 'parecido com os 7 dias anteriores' }
const dec = (n) => String(n).replace('.', ',')

export default function EffortCard({ workouts, days, today, onLog }) {
  const e = effortSummary(workouts, today)
  const st = activeWeekStreak(days, today)
  return (
    <div className="card effort-card" data-testid="effort-card">
      <div className="ef-tiles">
        <div data-testid="ef-last">
          <div className="v">{e.last ? e.last.effort : '—'}</div>
          <div className="l">{e.last ? <>último · {effortLabel(e.last.effort)}<br /><Link to={`/treinos/${e.last.id}`}>{formatDateBR(e.last.date).slice(0, 5)}</Link></> : 'sem esforço registrado'}</div>
        </div>
        <div data-testid="ef-avg">
          <div className="v">{e.avg7 != null ? dec(e.avg7) : '—'}</div>
          <div className="l">{e.avg7 != null ? <>média 7 dias ({e.n7})<br />{e.trend ? TREND[e.trend] : 'sem semana anterior para comparar'}</> : 'nenhum nos últimos 7 dias'}</div>
        </div>
        <div data-testid="ef-streak">
          <div className="v"><IconFlame /> {st.current}</div>
          <div className="l">{st.current === 1 ? 'semana seguida' : 'semanas seguidas'} com treino</div>
        </div>
      </div>
      <div className="ef-bars" role="img" aria-label={`Esforço nos últimos 28 dias: ${e.days.filter((d) => d.effort != null).length} dias com registro`} data-testid="ef-bars">
        {e.days.map((d) => (
          <span key={d.date} className={`ef-bar${d.effort == null ? ' none' : d.effort === 0 ? ' zero' : ''}${d.date === today ? ' today' : ''}`} title={`${formatDateBR(d.date)}: ${d.effort == null ? 'sem registro' : `esforço ${d.effort}`}`} data-date={d.date}>
            {d.effort > 0 && <i style={{ height: `${d.effort * 10}%` }} />}
          </span>
        ))}
      </div>
      <div className="ef-axis small muted"><span>28 dias</span><span>hoje</span></div>
      {!e.last && <p className="muted small" style={{ margin: '8px 0 0' }}>O esforço (0 a 10) entra pelo registro rápido ou no treino feito.</p>}
      <button type="button" className="btn btn-primary btn-block" style={{ marginTop: 12 }} onClick={onLog} data-testid="quick-log-open">Registrar treino feito</button>
    </div>
  )
}
