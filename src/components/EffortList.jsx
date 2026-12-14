import { Link } from 'react-router-dom'
import { formatDuration, formatPace } from '../lib/format.js'
import { effortLabel } from '../lib/bestEfforts.js'
import { IconMedal } from './Icons.jsx'

/**
 * Melhores trechos dentro da atividade (1, 3, 5, 10 km…), com o aviso de recorde pessoal quando o trecho
 * é mais rápido que tudo que já está registrado — inclusive quando o tempo oficial da prova não é.
 */
export default function EffortList({ efforts, reimportTo = null }) {
  if (!efforts?.length) return null
  const approx = efforts.some((e) => e.approx)
  const manual = efforts.some((e) => e.manual)
  const onlyManual = efforts.every((e) => e.manual)
  const prs = efforts.filter((e) => e.pr)
  return (
    <div className="efforts" data-testid="efforts">
      <div className="list-group-title" style={{ marginTop: 12 }}>{onlyManual ? 'Melhor trecho nesta prova' : approx ? 'Melhores trechos (estimados pelas parciais)' : 'Melhores trechos nesta atividade'}</div>
      {prs.length > 0 && (
        <div className="alert alert-ok small" role="status" data-testid="effort-pr">
          <div>
            <IconMedal /> <b>Recorde pessoal {onlyManual ? 'dentro da prova' : approx ? 'pela estimativa' : 'pelo relógio'}: {prs.map((e) => effortLabel(e.km)).join(', ')}</b>
            {prs.map((e) => (
              <span key={e.km}> — {prs.length > 1 ? `${effortLabel(e.km)}: ` : ''}<b>{e.approx ? '≈ ' : ''}{formatDuration(e.sec)}</b>, {formatDuration(e.prev.sec - e.sec)} abaixo de {formatDuration(e.prev.sec)} ({e.prev.name}{e.prev.kind === 'oficial' ? ', oficial' : ', relógio'}).</span>
            ))}
          </div>
        </div>
      )}
      <table className="splits efforts-table">
        <caption className="sr-only">Melhor trecho de cada distância</caption>
        <thead><tr><th scope="col">Distância</th><th scope="col">Tempo</th><th scope="col">Pace</th></tr></thead>
        <tbody>
          {efforts.map((e) => (
            <tr key={e.km} className={e.pr ? 'fast' : ''}>
              <th scope="row">{effortLabel(e.km)}</th>
              <td>{e.approx ? '≈ ' : ''}{formatDuration(e.sec)}{e.pr && <span className="split-tag"> · recorde</span>}{e.manual && <span className="muted small"> · informado</span>}{!e.pr && e.first && <span className="muted small"> · primeiro registro</span>}</td>
              <td>{formatPace(e.sec / e.km)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="note" style={{ marginTop: 6 }}>
        Trecho mais rápido <b>dentro</b> da atividade (pode começar depois da largada). {onlyManual ? 'Informado por você' : 'Vem do GPS do relógio'}, então não é um resultado oficial.{manual && !onlyManual ? ' O “informado” é o que você digitou no resultado.' : ''}
      </p>
      {approx && (
        <div className="alert alert-warn small" data-testid="efforts-approx" style={{ marginTop: 8 }}>
          <div>
            <b>Valores estimados.</b> Esta prova foi importada antes do cálculo exato: o app só guardou as parciais de cada km, então soma km inteiros a partir do marco (≈). O Garmin acha o trecho mais rápido em qualquer ponto, por isso costuma dar alguns segundos a menos.
            {' '}Para o valor exato, importe de novo o arquivo — de preferência o <b>.FIT</b> (Garmin Connect → atividade → ⚙ → “Exportar arquivo” (antes “Exportar original”)): ele traz a distância medida pelo relógio; o .GPX só tem o GPS e a distância é recalculada.
            {reimportTo && <> <Link to={reimportTo} data-testid="efforts-reimport">Importar o arquivo de novo</Link></>}
          </div>
        </div>
      )}
    </div>
  )
}
