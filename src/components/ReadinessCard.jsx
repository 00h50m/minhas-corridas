// Prontidão 0 a 100 (estimativa): número do dia com o que descontou, tendência de 7 dias e 28 dias em barras.
// Sem dados suficientes do relógio no dia, não mostra número. Não muda nem prescreve o treino.
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useWellness } from '../lib/wellnessStore.js'
import { LEVEL_TEXT, readinessHistory } from '../lib/readinessScore.js'
import { formatDateBR } from '../lib/dates.js'

const TREND = { subiu: 'acima', caiu: 'abaixo', estavel: 'parecida com' }

function Ring({ score, level }) {
  const r = 42
  const c = 2 * Math.PI * r
  return (
    <svg viewBox="0 0 100 100" className={`rs-ring rs-${level ?? 'none'}`} aria-hidden="true">
      <circle cx="50" cy="50" r={r} className="rs-track" />
      {score != null && <circle cx="50" cy="50" r={r} className="rs-val" strokeDasharray={`${(score / 100) * c} ${c}`} transform="rotate(-90 50 50)" />}
      <text x="50" y="50" className="rs-num">{score ?? '—'}</text>
      <text x="50" y="68" className="rs-of">{score != null ? 'de 100' : 'sem dados'}</text>
    </svg>
  )
}

export default function ReadinessCard({ workouts, races, today }) {
  const w = useWellness()
  const [hist, setHist] = useState(false)
  const days = w?.days ?? {}
  const h = useMemo(() => readinessHistory({ days, workouts, races, today }), [days, workouts, races, today])
  const r = h.today
  const shown = r.parts.filter((p) => p.id !== 'app' || p.hasData)
  return (
    <div className="card readiness-card" data-testid="readiness-card">
      <div className="rs-top">
        <Ring score={r.score} level={r.level} />
        <div className="rs-sum">
          {r.score != null
            ? <><b className={`rs-level rs-t-${r.level}`} data-testid="rs-level">{LEVEL_TEXT[r.level]}</b><span className="small muted">{h.avg7 != null ? `Média 7 dias ${h.avg7}${h.trend ? `, ${TREND[h.trend]} da semana anterior (${h.prev7})` : ''}.` : 'Ainda sem 7 dias para a média.'}</span></>
            : <><b data-testid="rs-level">Sem dados suficientes</b><span className="small muted">{w?.days && Object.keys(days).length ? 'O relógio ainda não mandou o sono, a HRV, a FC de repouso ou a energia de hoje (são precisos 2 deles).' : <>A prontidão usa os dados do relógio. Conecte o Garmin em <Link to="/treinos">Treinos</Link>.</>}</span></>}
        </div>
      </div>
      <ul className="rs-parts" data-testid="rs-parts">
        {shown.map((p) => (
          <li key={p.id} data-testid={`rs-${p.id}`}>
            <span><b>{p.label}</b><span className="small muted"> · {p.text}</span></span>
            <span className={`rs-pts${p.pts ? ' neg' : ''}`}>{r.score == null && p.id !== 'app' ? '' : p.pts ? `−${p.pts}` : '0'}</span>
          </li>
        ))}
      </ul>
      <button type="button" className="link-btn small" onClick={() => setHist(!hist)} aria-expanded={hist} data-testid="rs-hist-toggle">{hist ? 'Esconder os 28 dias' : 'Ver os 28 dias'}</button>
      {hist && (
        <div data-testid="rs-hist">
          <div className="wt-bars rs-bars" role="img" aria-label={`Prontidão: ${h.history.filter((x) => x.score != null).length} de 28 dias com número`}>
            {h.history.map((x) => <span key={x.date} className={`wt-bar${x.score == null ? ' none' : ''}${x.date === today ? ' today' : ''}`} title={`${formatDateBR(x.date)}: ${x.score ?? 'sem dados'}`} data-date={x.date}>{x.score != null && <i style={{ height: `${Math.max(4, x.score)}%` }} />}</span>)}
          </div>
          <div className="ef-axis small muted"><span>28 dias</span><span>hoje</span></div>
        </div>
      )}
      <p className="note">Estimativa: começa em 100 e desconta pelo sono, HRV, FC de repouso e energia de hoje comparados com o seu normal (28 dias) e pela fadiga e esforço recentes. Não é diagnóstico e não muda o treino. Em caso de dor ou sintoma, procure um profissional de saúde.</p>
    </div>
  )
}
