import { formatDuration, formatPace } from '../lib/format.js'
import { effortLabel } from '../lib/bestEfforts.js'
import { IconMedal } from './Icons.jsx'

/**
 * Melhores trechos dentro da atividade (1, 3, 5, 10 km…), com o aviso de recorde pessoal quando o trecho
 * é mais rápido que tudo que já está registrado — inclusive quando o tempo oficial da prova não é.
 */
export default function EffortList({ efforts }) {
  if (!efforts?.length) return null
  const approx = efforts.some((e) => e.approx)
  const manual = efforts.some((e) => e.manual)
  const onlyManual = efforts.every((e) => e.manual)
  const prs = efforts.filter((e) => e.pr)
  return (
    <div className="efforts" data-testid="efforts">
      <div className="list-group-title" style={{ marginTop: 12 }}>{onlyManual ? 'Melhor trecho nesta prova' : 'Melhores trechos nesta atividade'}</div>
      {prs.length > 0 && (
        <div className="alert alert-ok small" role="status" data-testid="effort-pr">
          <div>
            <IconMedal /> <b>Recorde pessoal {onlyManual ? 'dentro da prova' : 'pelo relógio'}: {prs.map((e) => effortLabel(e.km)).join(', ')}</b>
            {prs.map((e) => (
              <span key={e.km}> — {prs.length > 1 ? `${effortLabel(e.km)}: ` : ''}<b>{formatDuration(e.sec)}</b>, {formatDuration(e.prev.sec - e.sec)} abaixo de {formatDuration(e.prev.sec)} ({e.prev.name}{e.prev.kind === 'oficial' ? ', oficial' : ', relógio'}).</span>
            ))}
          </div>
        </div>
      )}
      <table className="splits">
        <caption className="sr-only">Melhor trecho de cada distância</caption>
        <thead><tr><th scope="col">Distância</th><th scope="col">Tempo</th><th scope="col">Pace</th></tr></thead>
        <tbody>
          {efforts.map((e) => (
            <tr key={e.km} className={e.pr ? 'fast' : ''}>
              <th scope="row">{effortLabel(e.km)}</th>
              <td>{formatDuration(e.sec)}{e.pr && <span className="split-tag"> · recorde</span>}{e.manual && <span className="muted small"> · informado</span>}{!e.pr && e.first && <span className="muted small"> · primeiro registro</span>}</td>
              <td>{formatPace(e.sec / e.km)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="note" style={{ marginTop: 6 }}>
        Trecho mais rápido <b>dentro</b> da atividade (pode começar depois da largada). {onlyManual ? 'Informado por você' : 'Vem do GPS do relógio'}, então não é um resultado oficial.{manual && !onlyManual ? ' O “informado” é o que você digitou no resultado.' : ''}
        {approx && ' Em provas já importadas é estimado pelas parciais de 1 km; importe o arquivo de novo para o valor exato.'}
      </p>
    </div>
  )
}
