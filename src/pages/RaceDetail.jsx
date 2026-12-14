import { Suspense, lazy, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { deleteRace, getRace, saveRace, useStore } from '../services/store.js'
import { StatusBadge, TopBar, useUI } from '../components/ui.jsx'
import { IconAlert, IconCalendar, IconEdit, IconExternal, IconInfo, IconRepeat, IconStopwatch, IconStory, IconTrash } from '../components/Icons.jsx'
import { STATUSES } from '../lib/model.js'
import { countdownLabel, daysBetween, formatDateBR, todayISO } from '../lib/dates.js'
import { formatDuration, formatKm, formatMoney, formatPace, paceSeconds } from '../lib/format.js'
import { distanceKey, nearbyRaces } from '../lib/stats.js'
import { raceCosts } from '../lib/costs.js'
import Checklist from '../components/Checklist.jsx'
import FinalStretch from '../components/FinalStretch.jsx'
import { showStretch } from '../lib/finalStretch.js'
import Attachments from '../components/Attachments.jsx'
import WatchSummary from '../components/WatchSummary.jsx'
import { resultEffortComparison } from '../lib/bestEfforts.js'
import EffortList from '../components/EffortList.jsx'
import { RaceAnalysis, RacePlan } from '../components/Analysis.jsx'
import { IconBell, IconCompare, IconFlag, IconShare } from '../components/Icons.jsx'
import { comparableRaces } from '../lib/compare.js'
import { TargetCompareCard, TargetQuickSet } from '../components/Target.jsx'
import LogisticsSummary from '../components/LogisticsSummary.jsx'
// Previsão e resumo da logística carregam só quando aparecem (não pesam a abertura do app).
const WeatherCard = lazy(() => import('../components/WeatherCard.jsx'))
const LogisticsReview = lazy(() => import('../components/LogisticsReview.jsx'))
import { forecastAvailable } from '../lib/weather.js'
import { companionNames } from '../lib/people.js'
import { useProfile } from '../services/profile.js'
import { DecisionActions, DecisionDetails, WishPicker, setWish } from '../components/Decision.jsx'
import { buildICS } from '../lib/ics.js'
import { downloadText } from '../services/backup.js'

function Row({ k, v }) {
  if (v == null || v === '' || v === false) return null
  return (<><dt>{k}</dt><dd>{v}</dd></>)
}

function slug(s) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'corrida'
}

export default function RaceDetail() {
  const { id } = useParams()
  const { races, goals, workouts } = useStore()
  const nav = useNavigate()
  const { confirm, notify } = useUI()
  const prof = useProfile()
  const [editTarget, setEditTarget] = useState(false)
  const r = getRace(id)
  if (!r) return <Navigate to="/corridas" replace />

  const today = todayISO()
  const place = [r.city, r.state].filter(Boolean).join('/')
  const costs = raceCosts(r)
  const checklistOpenByDefault = ['interesse', 'aberta', 'inscrita'].includes(r.status)
  const doneItems = (r.checklist ?? []).filter((i) => i.done).length
  const near = nearbyRaces(races, r.date, r.id)
  const res = r.result
  const pace = res ? paceSeconds(res.netTime, res.officialDistanceKm) : null
  const watchPace = res?.watchDistanceKm ? paceSeconds(res.netTime, res.watchDistanceKm) : null
  // Sugestão para comparar: a prova anterior mais parecida (mesma distância, com parciais).
  const cmpList = res ? comparableRaces(races, r) : []
  const sameKm = (x) => distanceKey(x.result.officialDistanceKm) === distanceKey(res.officialDistanceKm)
  const compareWith = cmpList.find((x) => sameKm(x) && x.date < r.date) ?? cmpList[0] ?? null
  const canResult = r.date && r.date <= today && r.status !== 'cancelada' && r.status !== 'desisti'

  const onDelete = async () => {
    const ok = await confirm({ title: 'Excluir esta corrida?', message: `“${r.name}”${res ? ' e o resultado registrado' : ''} serão apagados deste aparelho. Não dá para desfazer.`, confirmLabel: 'Excluir', danger: true })
    if (!ok) return
    deleteRace(r.id)
    notify('Corrida excluída')
    nav('/corridas', { replace: true })
  }

  const onDeleteResult = async () => {
    const ok = await confirm({ title: 'Apagar o resultado?', message: 'A prova volta para o status “Inscrita”. Os demais dados continuam salvos.', confirmLabel: 'Apagar resultado', danger: true })
    if (!ok) return
    saveRace({ ...r, result: null, status: 'inscrita' })
    notify('Resultado apagado')
  }

  const changeStatus = (status) => {
    if (status === 'concluida') {
      nav(`/corridas/${r.id}/resultado`)
      return
    }
    if (r.result) {
      notify('Apague o resultado antes de mudar o status')
      return
    }
    saveRace({ ...r, status })
    notify('Status atualizado')
  }

  const exportIcs = () => {
    const { text } = buildICS([r])
    downloadText(text, `${slug(r.name)}.ics`, 'text/calendar')
  }

  return (
    <>
      <TopBar
        title="Corrida"
        back="/corridas"
        right={<Link to={`/corridas/${r.id}/editar`} className="icon-btn" aria-label="Editar"><IconEdit /></Link>}
      />
      <div className="page">
        <div className="card detail-head">
          <StatusBadge status={r.status} />
          <div className="name" style={{ marginTop: 10 }}>{r.name}</div>
          <div className="muted" style={{ marginTop: 6, fontWeight: 700 }}>
            {r.date ? formatDateBR(r.date) : 'Data a confirmar'}
            {r.startTime && ` · largada ${r.startTime}`}
            {place && ` · ${place}`}
          </div>
          <div className="row" style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
            {r.distanceKm != null && <span className="chip">Vou correr {formatKm(r.distanceKm)}</span>}
            {r.date && r.date >= today && <span className="chip">{countdownLabel(r.date, today)}</span>}
            {r.availableDistances.length > 1 && <span className="chip">Opções: {r.availableDistances.map((d) => formatKm(d, { unit: false })).join(' / ')} km</span>}
          </div>
        </div>

        {(near.sameDay.length > 0 || near.adjacent.length > 0) && (
          <div className={`alert ${near.sameDay.length ? 'alert-warn' : 'alert-info'}`} style={{ marginTop: 12 }}>
            {near.sameDay.length ? <IconAlert /> : <IconInfo />}
            <div>
              {near.sameDay.length > 0 && <div><b>Mesma data:</b> {near.sameDay.map((x) => x.name).join(', ')}</div>}
              {near.adjacent.length > 0 && <div><b>Dia seguido:</b> {near.adjacent.map((x) => `${x.name} (${formatDateBR(x.date)})`).join(', ')}</div>}
            </div>
          </div>
        )}

        {showStretch(r, today) && (
          <>
            <div className="section-title"><h2>Reta final</h2></div>
            <FinalStretch race={r} />
          </>
        )}

        {res ? (
          <>
            <div className="section-title"><h2>Resultado</h2><Link to={`/corridas/${r.id}/resultado`}>Editar</Link></div>
            <div className="card">
              <div className="big-numbers">
                <div><div className="v">{formatDuration(res.netTime)}</div><div className="l">tempo líquido</div></div>
                <div><div className="v">{formatPace(pace).replace(' /km', '')}</div><div className="l">pace min/km</div></div>
                <div><div className="v">{formatKm(res.officialDistanceKm, { unit: false })}</div><div className="l">km oficiais</div></div>
              </div>
              {!res.isOfficial && <div className="alert alert-info small" style={{ marginTop: 12 }}><IconInfo /><div>Registro pessoal — sem resultado oficial da organização.</div></div>}
              <dl className="kv" style={{ marginTop: 14 }}>
                <Row k="Tempo bruto" v={res.grossTime && formatDuration(res.grossTime)} />
                <Row k="Distância no relógio" v={!res.watch && res.watchDistanceKm && `${formatKm(res.watchDistanceKm)} (pace ${formatPace(watchPace)})`} />
                <Row k="Classificação geral" v={res.overallPlace && `${res.overallPlace}º`} />
                <Row k="Categoria" v={res.category} />
                <Row k="Classif. na categoria" v={res.categoryPlace && `${res.categoryPlace}º`} />
                <Row k="Esforço percebido" v={res.effort && `${res.effort}/10`} />
              </dl>
              {res.watch && (
                <>
                  <div className="list-group-title" style={{ marginTop: 16 }}>Do relógio</div>
                  <WatchSummary watch={res.watch} officialKm={res.officialDistanceKm} efforts={resultEffortComparison(res, { races, workouts, selfRaceId: r.id })} reimportTo={`/corridas/${r.id}/resultado`} />
                </>
              )}
              {!res.watch && res.bestSplit && <EffortList efforts={resultEffortComparison(res, { races, workouts, selfRaceId: r.id })} />}
              {res.report && <p style={{ marginTop: 14, whiteSpace: 'pre-wrap' }}>{res.report}</p>}
              <div className="btn-row" style={{ marginTop: 14 }}>
                <Link to={`/corridas/${r.id}/compartilhar`} className="btn btn-primary"><IconShare /> Compartilhar</Link>
                {compareWith ? (
                  <Link to={`/comparar?a=${compareWith.id}&b=${r.id}`} className="btn"><IconCompare /> Comparar</Link>
                ) : (
                  <button className="btn" disabled title="Registre outra prova para comparar"><IconCompare /> Comparar</button>
                )}
              </div>
              {r.status === 'concluida' && <Link to={`/stories?modelo=resultado&prova=${r.id}`} className="btn btn-block" style={{ marginTop: 8 }} data-testid="race-result-story"><IconStory /> Story da prova (medalha)</Link>}
              <div className="list-group-title" style={{ marginTop: 16 }}>Fotos</div>
              <Attachments raceId={r.id} mode="photos" />
              {res.officialUrl && <a className="btn btn-ghost btn-block" href={res.officialUrl} target="_blank" rel="noreferrer"><IconExternal /> Resultado oficial</a>}
              <button className="btn btn-ghost btn-block" onClick={onDeleteResult} style={{ color: 'var(--danger)' }}>Apagar resultado</button>
            </div>
          </>
        ) : (
          canResult && (
            <Link to={`/corridas/${r.id}/resultado`} className="btn btn-primary btn-block" style={{ marginTop: 12 }}>
              <IconStopwatch /> Registrar resultado
            </Link>
          )
        )}

        {r.status === 'inscrita' && r.date && daysBetween(today, r.date) >= 0 && daysBetween(today, r.date) <= 7 && (
          <Link to={`/corridas/${r.id}/dia`} className="btn btn-dark btn-block" style={{ marginTop: 12 }}><IconFlag /> Modo dia da prova</Link>
        )}

        {res && r.targetTime && (
          <>
            <div className="section-title"><h2>Meta x realizado</h2></div>
            <TargetCompareCard race={r} />
          </>
        )}
        {res && !r.targetTime && <p className="note">Sem meta de tempo definida para esta prova. Defina a meta antes da próxima para comparar passagem por passagem.</p>}

        {res ? (
          <>
            <div className="section-title"><h2>Como foi a prova</h2></div>
            <RaceAnalysis race={r} races={races} goals={goals} workouts={workouts} />
          </>
        ) : (
          r.targetTime && r.distanceKm && !['cancelada', 'desisti'].includes(r.status) && (
            <>
              <div className="section-title"><h2>Plano de prova</h2><button type="button" className="link-btn" onClick={() => setEditTarget((v) => !v)}>{editTarget ? 'Fechar' : 'Mudar meta'}</button></div>
              {editTarget && <div className="card" style={{ marginBottom: 12 }}><TargetQuickSet race={r} races={races} onDone={() => setEditTarget(false)} /></div>}
              <RacePlan race={r} />
            </>
          )
        )}
        {!res && !r.targetTime && r.distanceKm && ['interesse', 'aberta', 'inscrita'].includes(r.status) && (
          <>
            <div className="section-title"><h2>Meta de tempo</h2></div>
            <div className="card"><TargetQuickSet race={r} races={races} /></div>
            <p className="note">Com a meta definida antes da prova, depois do resultado o app compara o plano com o que você fez: na chegada, na metade e em cada passagem.</p>
          </>
        )}

        {['interesse', 'aberta'].includes(r.status) && (!r.date || r.date >= today) && (
          <>
            <div className="section-title"><h2>Vale a pena?</h2><Link to="/decidir">Comparar</Link></div>
            <div className="card" data-testid="decision-card">
              <div className="list-group-title" style={{ marginTop: 0 }}>Quanto quero</div>
              <WishPicker value={r.wish} onChange={(v) => setWish(r.id, v)} />
              <DecisionDetails race={r} races={races} goals={goals} today={today} hidePrediction={!r.targetTime && !!r.distanceKm} />
              <DecisionActions race={r} />
            </div>
          </>
        )}

        <div className="section-title"><h2>Status</h2></div>
        <div className="seg" role="group" aria-label="Alterar status">
          {STATUSES.map((s) => (
            <button key={s.id} type="button" aria-pressed={r.status === s.id} onClick={() => r.status !== s.id && changeStatus(s.id)}>
              <span aria-hidden="true">{s.icon} </span>{s.label}
            </button>
          ))}
        </div>

        {r.date && !res && !['cancelada', 'desisti', 'concluida'].includes(r.status) && forecastAvailable(daysBetween(today, r.date)) && (
          <>
            <div className="section-title"><h2>Clima na largada</h2></div>
            <Suspense fallback={<div className="card muted small">Buscando a previsão…</div>}><WeatherCard race={r} /></Suspense>
          </>
        )}

        {r.status === 'inscrita' && r.date && r.date >= today && (
          <Link to={`/stories?modelo=contagem&prova=${r.id}`} className="btn btn-block" style={{ marginTop: 12 }} data-testid="race-story"><IconStory /> Story da contagem</Link>
        )}

        {r.date && r.date <= today && r.dayLog?.date === r.date && (
          <>
            <div className="section-title"><h2>Como foi a logística</h2></div>
            <Suspense fallback={null}><LogisticsReview race={r} /></Suspense>
          </>
        )}

        {r.date && !['cancelada', 'desisti'].includes(r.status) && (!res || r.logistics) && (
          <>
            <div className="section-title"><h2>Logística</h2>{r.logistics && <Link to={`/corridas/${r.id}/logistica`}>Editar</Link>}</div>
            <LogisticsSummary race={r} />
          </>
        )}

        <div className="section-title"><h2>Detalhes</h2></div>
        <div className="card">
          <dl className="kv">
            <Row k="Local" v={r.venueName} />
            <Row k="Endereço" v={r.venueAddress} />
            <Row k="Sair de casa" v={r.leaveHomeTime} />
            <Row k="Companhia" v={companionNames(r, prof.data.people).join(', ')} />
            <Row k="Organizador" v={r.organizer} />
            <Row k="Prazo inscrição" v={r.signupDeadline && formatDateBR(r.signupDeadline)} />
            <Row k="Muda de lote" v={r.lotChangeDate && formatDateBR(r.lotChangeDate)} />
            <Row k="Nº de peito" v={r.bibNumber} />
            <Row k="Meta de tempo" v={r.targetTime && formatDuration(r.targetTime)} />
            <Row k="Camiseta" v={r.shirtIncluded && (r.shirtSize ? `Sim · ${r.shirtSize}` : 'Sim')} />
            <Row k="Retirada do kit" v={r.kitPickupDate && `${formatDateBR(r.kitPickupDate)}${r.kitPickupTime ? ` · ${r.kitPickupTime}` : ''}`} />
            <Row k="Local da retirada" v={r.kitPickupAddress} />
            <Row k="Quem retira" v={r.kitPickupBy} />
            <Row k="Itens do kit" v={r.kitItems} />
          </dl>
          {r.notes && <p style={{ marginTop: 12, whiteSpace: 'pre-wrap' }}>{r.notes}</p>}
          {!r.venueName && !r.kitPickupDate && !r.notes && !r.bibNumber && !r.organizer && !r.signupDeadline && (
            <div className="muted small">Ainda sem detalhes. <Link to={`/corridas/${r.id}/editar`}>Completar cadastro</Link></div>
          )}
          {r.signupUrl && <a className="btn btn-ghost btn-block" href={r.signupUrl} target="_blank" rel="noreferrer"><IconExternal /> Página de inscrição</a>}
        </div>

        <div className="section-title"><h2>Custos</h2><Link to={`/corridas/${r.id}/editar#custos`}>Editar</Link></div>
        <CostsCard r={r} costs={costs} />

        {checklistOpenByDefault ? (
          <>
            <div className="section-title"><h2>Checklist</h2></div>
            <Checklist race={r} />
          </>
        ) : (
          <details className="section">
            <summary>Checklist<span className="sum">{doneItems}/{r.checklist?.length ?? 0}</span></summary>
            <div className="body" style={{ paddingBottom: 16 }}><Checklist race={r} /></div>
          </details>
        )}

        <div className="section-title"><h2>Anexos</h2></div>
        <Attachments raceId={r.id} mode="docs" />

        {r.date && (
          <Link to={`/corridas/nova?repetir=${r.id}`} className="btn btn-block" style={{ marginTop: 16 }}>
            <IconRepeat /> Repetir em {Number(r.date.slice(0, 4)) + 1}
          </Link>
        )}

        <div className="btn-row" style={{ marginTop: 12 }}>
          <button className="btn" onClick={exportIcs} disabled={!r.date} title={r.date ? '' : 'Defina a data para exportar'}><IconCalendar /> Agenda (.ics)</button>
          <button className="btn btn-danger" onClick={onDelete}><IconTrash /> Excluir</button>
        </div>
        {!r.date ? (
          <p className="note">Para adicionar à agenda, defina a data da prova.</p>
        ) : (
          <p className="note"><Link to="/lembretes"><IconBell /> Agenda que se atualiza sozinha e notificações de prazos</Link></p>
        )}
      </div>
    </>
  )
}

function CostsCard({ r, costs }) {
  if (!costs.hasAny) {
    return (
      <div className="card muted small">
        Nenhum custo informado. <Link to={`/corridas/${r.id}/editar#custos`}>Adicionar inscrição, transporte ou hospedagem</Link>
      </div>
    )
  }
  const visible = costs.lines.filter((l) => l.estimated != null || l.paid != null)
  return (
    <div className="card">
      <table className="cost-table">
        <thead>
          <tr><th scope="col">Categoria</th><th scope="col">Estimado</th><th scope="col">Pago</th></tr>
        </thead>
        <tbody>
          {visible.map((l) => (
            <tr key={l.id}>
              <th scope="row">{l.label}{l.id === 'outros' && r.otherDesc ? <span className="muted small"> · {r.otherDesc}</span> : ''}</th>
              <td>{l.estimated != null ? formatMoney(l.estimated) : '—'}</td>
              <td>{l.paid != null ? formatMoney(l.paid) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {costs.committed || costs.paidOnly ? (
        <div className="cost-total">
          <span>Total da corrida</span>
          <b>{formatMoney(costs.total)}</b>
        </div>
      ) : (
        <div className="cost-total">
          <span>Previsto, se você se inscrever</span>
          <b>{formatMoney(costs.planned)}</b>
        </div>
      )}
      <p className="note">
        {costs.committed && (costs.estimatedPart > 0 ? `${formatMoney(costs.paid)} pagos + ${formatMoney(costs.estimatedPart)} estimados (sem valor pago informado). ` : 'Tudo com valor pago informado. ')}
        {costs.paidOnly && 'Prova cancelada ou desistência: só os valores pagos entram no total. '}
        {!costs.committed && !costs.paidOnly && 'Ainda não entra nos seus gastos — só quando a inscrição for confirmada. '}
        Em cada categoria vale o pago; se não houver, a estimativa. A inscrição nunca é somada duas vezes.
      </p>
    </div>
  )
}
