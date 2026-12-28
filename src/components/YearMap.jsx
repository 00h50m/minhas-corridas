// Constância: mapa do ano (um quadradinho por dia, mais forte quanto mais tempo de treino) e sequência de
// semanas com treino. Célula vazia = sem atividade registrada; dias futuros ficam apagados.
import { useEffect, useRef, useState } from 'react'
import { IconChevronL, IconChevronR, IconFlame } from './Icons.jsx'
import { activeWeekStreak, yearMap } from '../lib/painel.js'
import { formatDateBR } from '../lib/dates.js'

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const hours = (s) => {
  const m = Math.round(s / 60)
  return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${String(m % 60).padStart(2, '0')}` : ''}` : `${m} min`
}

export default function YearMap({ days, today }) {
  const thisYear = Number(today.slice(0, 4))
  const first = days.size ? Math.min(...[...days.keys()].map((d) => Number(d.slice(0, 4)))) : thisYear
  const [year, setYear] = useState(thisYear)
  const m = yearMap(days, year, today)
  const st = activeWeekStreak(days, today)
  const scroller = useRef(null)
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    // ano atual: mostra até a semana de hoje (fim do ano é futuro); anos passados: dezembro
    el.scrollLeft = el.scrollWidth
  }, [year])
  const monthAt = m.weeks.map((w, i) => {
    const d = w.find((c) => c.inYear && c.date.slice(8) === '01')
    return d ? { i, label: MONTHS[Number(d.date.slice(5, 7)) - 1] } : null
  }).filter(Boolean)

  return (
    <div className="card ym" data-testid="year-map">
      <div className="ym-stats">
        <div data-testid="ym-streak"><div className="v"><IconFlame /> {st.current}</div><div className="l">{st.current === 1 ? 'semana seguida' : 'semanas seguidas'}</div></div>
        <div data-testid="ym-best"><div className="v">{st.best}</div><div className="l">maior sequência</div></div>
        <div data-testid="ym-days"><div className="v">{m.activeDays}</div><div className="l">{m.activeDays === 1 ? 'dia com treino' : 'dias com treino'}</div></div>
      </div>
      {st.current > 0 && !st.thisWeek && <div className="muted small ym-hint" data-testid="ym-keep">Esta semana ainda sem treino registrado: a sequência conta até a semana passada.</div>}

      <div className="tw-head ym-head">
        <button type="button" className="icon-btn" onClick={() => setYear(year - 1)} disabled={year <= first} aria-label="Ano anterior"><IconChevronL /></button>
        <div style={{ textAlign: 'center' }}><b>{year}</b><div className="muted small">{m.activeWeeks} {m.activeWeeks === 1 ? 'semana' : 'semanas'} com treino{m.sec > 0 ? ` · ${hours(m.sec)}` : ''}</div></div>
        <button type="button" className="icon-btn" onClick={() => setYear(year + 1)} disabled={year >= thisYear} aria-label="Próximo ano"><IconChevronR /></button>
      </div>

      <div className="ym-scroll" ref={scroller}>
        <div className="ym-months" style={{ gridTemplateColumns: `repeat(${m.weeks.length}, var(--ym-cell))` }} aria-hidden="true">
          {monthAt.map((x) => <span key={x.i} style={{ gridColumn: x.i + 1 }}>{x.label}</span>)}
        </div>
        <div className="ym-grid" role="img" aria-label={`Mapa de ${year}: ${m.activeDays} dias com treino`}>
          {m.weeks.map((w, i) => (
            <div key={i} className="ym-col">
              {w.map((c) => (
                <span key={c.date} className={`ym-cell l${c.level}${c.inYear ? '' : ' out'}${c.future ? ' fut' : ''}${c.date === today ? ' ym-today' : ''}`} title={`${formatDateBR(c.date)}${c.count ? ` · ${c.count} ${c.count === 1 ? 'atividade' : 'atividades'}` : ''}`} data-date={c.date} />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="ym-legend small muted">
        <span>vazio = sem treino registrado</span>
        <span className="ym-scale">menos <i className="ym-cell l1" /><i className="ym-cell l2" /><i className="ym-cell l3" /><i className="ym-cell l4" /> mais tempo</span>
      </div>
    </div>
  )
}
