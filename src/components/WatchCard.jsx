// Relógio (Garmin): energia, sono, HRV e FC de repouso — valor atual, média de 7 dias × 7 anteriores e
// 28 dias de histórico. Só mostra o que o relógio mandou; dia sem dado = sem registro.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useWellness } from '../lib/wellnessStore.js'
import { HRV_STATUS, METRICS, watchMetrics } from '../lib/watch.js'
import { fmtSleep } from '../lib/readiness.js'
import { formatDateBR } from '../lib/dates.js'
import { IconAlert, IconCheck } from './Icons.jsx'

const fmt = (id, v) => (v == null ? '—' : id === 'sono' ? fmtSleep(v) : String(Math.round(v)))
const TREND = { subiu: 'acima', caiu: 'abaixo', estavel: 'parecida com' }

export default function WatchCard({ today }) {
  const w = useWellness()
  const [open, setOpen] = useState(null)
  const days = w?.days ?? {}
  if (!w || !Object.keys(days).length) {
    return (
      <div className="card muted small" data-testid="watch-empty">
        {w?.connected
          ? 'Garmin conectado, mas ainda sem sono, energia, HRV ou FC de repouso recebidos. Eles chegam na próxima busca (em Treinos).'
          : <>Sem dados do relógio. Conecte o Garmin em <Link to="/treinos">Treinos</Link> para ver energia (Body Battery), sono, HRV e FC de repouso aqui.</>}
      </div>
    )
  }
  const m = watchMetrics(days, today)
  const t = days[today] ?? {}
  const sel = open && m[open]
  const meta = open && METRICS.find((x) => x.id === open)
  const max = sel ? Math.max(...sel.history.map((h) => h.v ?? 0), 1) : 1
  const min = sel ? Math.min(...sel.history.filter((h) => h.v != null).map((h) => h.v)) : 0
  return (
    <div className="card watch-card" data-testid="watch-card">
      <div className="wt-grid">
        {METRICS.map((x) => {
          const v = m[x.id]
          return (
            <button key={x.id} type="button" className={`wt-tile${open === x.id ? ' on' : ''}`} aria-expanded={open === x.id} onClick={() => setOpen(open === x.id ? null : x.id)} data-testid={`wt-${x.id}`}>
              <span className="wt-l">{x.label}</span>
              <span className="wt-v">{fmt(x.id, v.value)}{v.value != null && x.unit ? <small> {x.unit}</small> : null}</span>
              <span className="wt-s">{v.value == null ? 'sem registro hoje' : v.label === 'último registro' ? `em ${formatDateBR(v.date).slice(0, 5)}` : v.label}{x.id === 'hrv' && t.hrvStatus && v.date === today ? ` · ${HRV_STATUS[t.hrvStatus]}` : ''}</span>
              <span className="wt-t">{v.avg7 == null ? 'sem dados nos 7 dias' : `7 dias: ${fmt(x.id, v.avg7)}${v.trend ? ` · ${TREND[v.trend]} da semana anterior` : ''}`}</span>
            </button>
          )
        })}
      </div>
      {sel && (
        <div className="wt-hist" data-testid="wt-hist">
          <div className="small"><b>{meta.label}</b> · {meta.hint} · últimos 28 dias</div>
          <div className="wt-bars" role="img" aria-label={`${meta.label}: ${sel.history.filter((h) => h.v != null).length} de 28 dias com registro`}>
            {sel.history.map((h) => {
              const lo = open === 'sono' || open === 'energia' ? 0 : Math.max(0, min * 0.85)
              const pct = h.v == null ? 0 : Math.max(6, ((h.v - lo) / (max - lo || 1)) * 100)
              return <span key={h.date} className={`wt-bar${h.v == null ? ' none' : ''}${h.date === today ? ' today' : ''}`} title={`${formatDateBR(h.date)}: ${h.v == null ? 'sem registro' : `${fmt(open, h.v)}${meta.unit ? ` ${meta.unit}` : ''}`}`} data-date={h.date}>{h.v != null && <i style={{ height: `${pct}%` }} />}</span>
            })}
          </div>
          <div className="ef-axis small muted"><span>28 dias</span><span>hoje</span></div>
          <div className="small muted">
            Média 7 dias {fmt(open, sel.avg7)} ({sel.n7} {sel.n7 === 1 ? 'dia' : 'dias'}){sel.prev7 != null ? ` · 7 anteriores ${fmt(open, sel.prev7)}` : ''}.
            {open === 'hrv' && t.hrvLow != null && t.hrvHigh != null ? ` Seu normal (Garmin): ${t.hrvLow}–${t.hrvHigh} ms.` : ''}
            {open === 'energia' && t.bbWake != null && t.bbLast != null ? ` Hoje: ${t.bbWake} ao acordar.` : ''}
          </div>
        </div>
      )}
      <p className="note">Dados do seu relógio Garmin (só leitura). Toque num item para ver os 28 dias. Valores do relógio, não diagnóstico.</p>
    </div>
  )
}

/** Integrações: Garmin neste aparelho, última busca de atividades e de sono/energia/HRV, e o painel completo. */
export function Integrations() {
  const w = useWellness()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const refresh = async () => {
    setBusy(true); setMsg(null)
    try {
      const g = await import('../services/garmin.js')
      await g.syncGarmin({ force: true })
      await g.refreshWellness({ force: true })
      setMsg('Atualizado.')
    } catch (e) { setMsg(e.message || 'Não deu para atualizar agora.') } finally { setBusy(false) }
  }
  return <IntegrationsView w={w} busy={busy} msg={msg} onRefresh={refresh} />
}

function IntegrationsView({ w, busy, msg, onRefresh }) {
  return (
    <div className="card ss-list" data-testid="integrations">
      <AgoRow id="garmin" title="Garmin · atividades" ok={!!w?.connected} at={w?.lastSync} off="Não conectado neste aparelho. A chave fica só no aparelho." />
      <AgoRow id="wellness" title="Garmin · sono, energia, HRV e FC" ok={!!w?.connected || !!w?.at} at={w?.at} off="Sem dados recebidos." />
      <div className="int-actions">
        {w?.connected ? <button type="button" className="btn btn-sm" onClick={onRefresh} disabled={busy} data-testid="int-refresh">{busy ? 'Atualizando…' : 'Atualizar agora'}</button> : <Link to="/treinos" className="btn btn-sm">Conectar o Garmin</Link>}
        <Link to="/ajustes/status" className="link-btn small" data-testid="int-status">Está tudo ligado?</Link>
      </div>
      {msg && <div className="small muted" role="status">{msg}</div>}
    </div>
  )
}

function AgoRow({ id, title, ok, at, off }) {
  const old = at && Date.now() - Date.parse(at) > 3 * 86400000
  const status = !ok ? 'off' : old || !at ? 'warn' : 'ok'
  return (
    <div className={`ss-row ss-${status}`} data-testid={`int-${id}`} data-status={status}>
      <span className="ss-dot" aria-hidden="true">{status === 'ok' ? <IconCheck /> : status === 'warn' ? <IconAlert /> : '–'}</span>
      <div className="ss-body"><b>{title}</b><span className="small">{!ok ? off : at ? `Última sincronização ${agoText(at)}${old ? ' (faz tempo: atualize)' : ''}.` : 'Conectado; ainda sem sincronização.'}</span></div>
    </div>
  )
}

function agoText(iso) {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000)
  return min < 2 ? 'agora há pouco' : min < 60 ? `há ${min} min` : min < 48 * 60 ? `há ${Math.round(min / 60)} h` : `há ${Math.round(min / 1440)} dias`
}
