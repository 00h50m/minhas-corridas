// Fadiga muscular (estimativa): corpo em 3D ou 2D pintado por estado, o grupo tocado com os últimos estímulos
// e quando volta a descansado. Em celular lento, economia de dados ou sem WebGL, começa no 2D.
import { Suspense, lazy, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import Body2D from './Body2D.jsx'
import { MUSCLES, MUSCLE_BY_ID, STATE_LABEL, muscleFatigue, stateCounts } from '../lib/fatigue.js'
import { formatDateBR } from '../lib/dates.js'

const Body3D = lazy(() => import('./Body3D.jsx'))
const VIEW_KEY = 'minhas-corridas:corpo-vista'
const STATES = ['fatigado', 'recuperando', 'descansado']

/** 2D por padrão em aparelho fraco, economia de dados, conexão lenta ou sem WebGL. */
export function prefers2D() {
  if (typeof window === 'undefined') return true
  const c = navigator.connection
  if (c?.saveData || /(^|-)2g|3g/.test(c?.effectiveType ?? '')) return true
  if (navigator.deviceMemory && navigator.deviceMemory <= 2) return true
  if (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2) return true
  try { const cv = document.createElement('canvas'); return !(cv.getContext('webgl2') || cv.getContext('webgl')) } catch { return true }
}

const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim()
const hours = (h) => (h <= 1 ? 'menos de 1 h' : h < 36 ? `${h} h` : `${Math.round(h / 24)} dias`)

export default function FatigueCard({ workouts, races, today }) {
  const f = useMemo(() => muscleFatigue(workouts, races, today), [workouts, races, today])
  const [view, setViewState] = useState(() => localStorage.getItem(VIEW_KEY) ?? (prefers2D() ? '2d' : '3d'))
  const [failed, setFailed] = useState(false)
  const [sel, setSel] = useState(null)
  const setView = (v) => { localStorage.setItem(VIEW_KEY, v); setViewState(v) }
  const palette = useMemo(() => ({ fatigado: cssVar('--fat-hot'), recuperando: cssVar('--fat-rec'), descansado: cssVar('--fat-rest'), none: cssVar('--fat-none') }), [])
  const colors = useMemo(() => (f.hasData ? Object.fromEntries(MUSCLES.map((m) => [m.id, palette[f.muscles[m.id].state]])) : {}), [f, palette])
  const counts = stateCounts(f)
  const busy = MUSCLES.filter((m) => f.muscles[m.id].state !== 'descansado').sort((a, b) => f.muscles[b.id].points - f.muscles[a.id].points)
  const pick = (id) => setSel(id && MUSCLE_BY_ID[id] ? id : null)
  const show3D = view === '3d' && !failed
  const s = sel && f.muscles[sel]

  return (
    <div className="card fatigue-card" data-testid="fatigue-card">
      <div className="tabs" role="tablist" aria-label="Vista do corpo">
        <button type="button" role="tab" aria-selected={show3D} onClick={() => { setFailed(false); setView('3d') }} data-testid="fat-3d">3D</button>
        <button type="button" role="tab" aria-selected={!show3D} onClick={() => setView('2d')} data-testid="fat-2d">2D</button>
      </div>
      {f.hasData ? (
        <div className="fat-counts" data-testid="fat-counts">
          {STATES.map((k) => <span key={k} className={`fat-pill fat-${k}`}><i />{counts[k]} {k === 'fatigado' ? (counts[k] === 1 ? 'fatigado' : 'fatigados') : k === 'descansado' ? (counts[k] === 1 ? 'descansado' : 'descansados') : 'recuperando'}</span>)}
        </div>
      ) : (
        <p className="muted small fat-empty" data-testid="fat-empty">Sem treinos nos últimos 7 dias com séries ou tempo registrados: não dá para estimar a fadiga. O corpo fica cinza (sem registro, não “descansado”).</p>
      )}

      <div className="fat-body">
        {show3D
          ? <Suspense fallback={<div className="body3d"><div className="body3d-wait muted small">Carregando o corpo em 3D…</div></div>}><Body3D colors={colors} neutral={palette.none} selected={sel} onSelect={pick} onError={() => setFailed(true)} /></Suspense>
          : <Body2D colors={colors} neutral={palette.none} selected={sel} onSelect={pick} />}
      </div>
      {failed && view === '3d' && <p className="muted small" data-testid="fat-3d-failed">Não deu para abrir o 3D neste aparelho; mostrando em 2D.</p>}
      <div className="fat-legend small">{STATES.map((k) => <span key={k} className={`fat-pill fat-${k}`}><i />{STATE_LABEL[k]}</span>)}<span className="fat-pill fat-none"><i />Sem registro</span></div>
      <p className="muted small" style={{ margin: '6px 0 0' }}>{show3D ? 'Arraste para girar. ' : ''}Toque num músculo para ver os detalhes.</p>

      {s && (
        <div className="fat-detail" data-testid="fat-detail">
          <div className="painel-row-head"><b>{MUSCLE_BY_ID[sel].label}</b>{f.hasData ? <span className={`fat-pill fat-${s.state}`}><i />{STATE_LABEL[s.state]}</span> : <span className="muted small">sem registro</span>}</div>
          {f.hasData && s.state !== 'descansado' && <div className="small">Volta a descansado em cerca de {hours(s.hoursToRest)}.</div>}
          {s.last.length ? <ul className="fat-last small">{s.last.map((l, i) => <li key={i}>{formatDateBR(l.date).slice(0, 5)} · {l.name}{l.detail ? ` · ${l.detail}` : ''}</li>)}</ul> : <div className="small muted">Nenhum estímulo registrado nos últimos 7 dias.</div>}
          <button type="button" className="link-btn small" onClick={() => setSel(null)}>Fechar</button>
        </div>
      )}

      {f.hasData && (
        <div className="fat-list" data-testid="fat-list">
          {busy.length ? busy.map((m) => (
            <button key={m.id} type="button" className={`fat-row${sel === m.id ? ' on' : ''}`} onClick={() => pick(sel === m.id ? null : m.id)} data-testid={`fat-row-${m.id}`}>
              <span>{m.label}</span><span className={`fat-pill fat-${f.muscles[m.id].state}`}><i />{STATE_LABEL[f.muscles[m.id].state]}</span>
            </button>
          )) : <p className="small muted" style={{ margin: 0 }}>Todos os grupos descansados pela estimativa.</p>}
        </div>
      )}

      {f.unknown.length > 0 && <p className="note" data-testid="fat-unknown">Sem músculo conhecido (fora da conta): {f.unknown.join(', ')}.</p>}
      {f.skipped.length > 0 && <p className="note" data-testid="fat-skipped">{f.skipped.length === 1 ? '1 treino feito sem' : `${f.skipped.length} treinos feitos sem`} tempo ou exercícios registrados não {f.skipped.length === 1 ? 'entra' : 'entram'} na conta.</p>}
      <p className="note">Estimativa pelos treinos dos últimos 7 dias (séries, tempo e esforço), não é diagnóstico. Em caso de dor ou desconforto, procure um profissional de saúde. <Link to="/creditos" data-testid="fat-credits">Créditos do modelo 3D</Link></p>
    </div>
  )
}
