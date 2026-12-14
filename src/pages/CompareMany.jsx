// Comparar várias provas numa distância (5 km por padrão): o tempo “de verdade” em cada uma (oficial ou o
// trecho dentro de uma prova maior, pelo relógio), a evolução e uma imagem para o feed do Instagram.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useStore } from '../services/store.js'
import { useProfile } from '../services/profile.js'
import { TopBar, useUI } from '../components/ui.jsx'
import { IconDownload, IconShare } from '../components/Icons.jsx'
import { EFFORT_KMS, effortLabel } from '../lib/bestEfforts.js'
import { SOURCE_LABEL, courseText, evolutionAt, raceAt } from '../lib/distanceBest.js'
import { drawEvolution, evolutionCard } from '../lib/drawEvolution.js'
import { canvasToBlob, loadCardFonts } from '../lib/drawCard.js'
import { formatDuration, formatKm, formatPace } from '../lib/format.js'
import { formatDateBR, todayISO } from '../lib/dates.js'
import { history } from '../lib/stats.js'

const MAX = 8
const diffText = (d) => (d == null ? '' : d === 0 ? 'igual' : `${d < 0 ? '−' : '+'}${formatDuration(Math.abs(d))}`)

export default function CompareMany() {
  const { races } = useStore()
  const profile = useProfile()
  const { notify } = useUI()
  const [params, setParams] = useSearchParams()
  const done = history(races)
  const km = Number(params.get('km')) || 5
  const ids = (params.get('ids') || '').split(',').filter(Boolean)
  const chosen = done.filter((r) => ids.includes(r.id))
  const set = (patch) => {
    const p = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) v ? p.set(k, v) : p.delete(k)
    setParams(p, { replace: true })
  }
  const toggle = (id) => {
    const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
    if (next.length > MAX) return notify(`Até ${MAX} provas por comparação`)
    set({ ids: next.join(',') })
  }
  // Distâncias possíveis: as que alguma prova tem (oficial ou trecho)
  const kms = EFFORT_KMS.filter((k) => done.some((r) => raceAt(r, k)))
  const options = done.filter((r) => raceAt(r, km))
  const ev = useMemo(() => evolutionAt(chosen, km), [chosen.map((r) => r.id).join(), km, races])
  const card = useMemo(() => evolutionCard(ev, { name: profile?.data?.name || '' }), [ev, profile])

  return (
    <>
      <TopBar title="Evolução" sub={`Várias provas nos ${effortLabel(km)}`} back="/historico" />
      <div className="page" data-testid="compare-many">
        <div className="card">
          <div className="list-group-title" style={{ marginTop: 0 }}>Distância</div>
          <div className="seg" role="radiogroup" aria-label="Distância">
            {(kms.length ? kms : [5]).map((k) => <button key={k} type="button" role="radio" aria-checked={k === km} aria-pressed={k === km} onClick={() => set({ km: String(k) })}>{effortLabel(k)}</button>)}
          </div>
          <div className="list-group-title">Provas ({chosen.length} de até {MAX})</div>
          {options.length === 0 && <p className="muted small">Nenhuma prova com tempo nos {effortLabel(km)}.</p>}
          <div className="cm-pick">
            {options.map((r) => {
              const at = raceAt(r, km)
              return (
                <label key={r.id} className="check cm-opt">
                  <input type="checkbox" checked={ids.includes(r.id)} onChange={() => toggle(r.id)} data-testid={`cm-${r.id}`} />
                  <span>
                    <b>{r.name}</b>
                    <span className="muted small"> · {formatDateBR(r.date)} · {at.longCourse ? courseText(at, formatKm) : formatKm(r.result.officialDistanceKm ?? r.distanceKm)} · {effortLabel(km)} {at.approx ? '≈ ' : ''}{formatDuration(at.sec)} ({SOURCE_LABEL[at.source]})</span>
                  </span>
                </label>
              )
            })}
          </div>
          {chosen.length === 0 && options.length > 1 && (
            <button type="button" className="link-btn" onClick={() => set({ ids: options.slice(0, Math.min(MAX, options.length)).slice(-6).map((r) => r.id).join(',') })}>Escolher as mais recentes</button>
          )}
        </div>

        {ev.rows.length > 0 && <EvolutionTable ev={ev} />}
        {card.ok ? <ImageExport card={card} km={km} notify={notify} /> : chosen.length > 0 && <p className="note">{card.reason}</p>}
        <p className="note">
          Para comparar duas provas km a km, use o <Link to="/comparar">Comparar km a km</Link>.
        </p>
      </div>
    </>
  )
}

function EvolutionTable({ ev }) {
  const label = effortLabel(ev.km)
  return (
    <div className="card" style={{ marginTop: 12 }} data-testid="cm-table">
      <div className="cm-scroll">
        <table className="cmp-table cm-table">
          <thead><tr><th scope="col">Prova</th><th scope="col">Oficial</th><th scope="col">{label}</th><th scope="col">Pace</th><th scope="col">vs anterior</th></tr></thead>
          <tbody>
            {ev.rows.map((r) => {
              const res = r.race.result
              const rk = res.officialDistanceKm ?? r.race.distanceKm
              return (
                <tr key={r.race.id} className={r === ev.best ? 'cm-best' : ''}>
                  <th scope="row"><Link to={`/corridas/${r.race.id}`}>{r.race.name}</Link><div className="muted small">{formatDateBR(r.race.date)} · {r.at?.longCourse ? courseText(r.at, formatKm) : formatKm(rk)}</div></th>
                  <td>{res.netTime ? formatDuration(res.netTime) : '—'}</td>
                  <td><b>{r.sec != null ? `${r.approx ? '≈ ' : ''}${formatDuration(r.sec)}` : '—'}</b>{r.source && r.source !== 'oficial' && <div className="muted small">{SOURCE_LABEL[r.source]}</div>}</td>
                  <td>{r.sec != null ? formatPace(r.sec / ev.km).replace(' /km', '') : '—'}</td>
                  <td className={r.diff == null ? 'muted' : r.diff < 0 ? 'delta-good' : r.diff > 0 ? 'delta-bad' : 'muted'}>{diffText(r.diff) || '—'}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {ev.gain != null && (
        <p className="small" style={{ margin: '10px 0 0' }} data-testid="cm-gain">
          {ev.gain > 0 ? <>Da primeira para a última: <b className="delta-good">{formatDuration(ev.gain)} mais rápida</b></> : ev.gain < 0 ? <>Da primeira para a última: <b className="delta-bad">{formatDuration(-ev.gain)} mais lenta</b></> : 'Mesmo tempo na primeira e na última.'}
          {ev.best && <> · melhor: <b>{ev.best.approx ? '≈ ' : ''}{formatDuration(ev.best.sec)}</b> ({ev.best.race.name})</>}
        </p>
      )}
      <p className="note" style={{ marginBottom: 0 }}>Em provas maiores que {label}, o tempo é o trecho mais rápido dentro da prova (relógio, informado ou estimado ≈ pelas parciais); o oficial fica ao lado.</p>
      {ev.approx && <p className="note" style={{ marginBottom: 0 }}>Os valores com ≈ são estimados pelas parciais de 1 km. Para o valor exato, importe de novo o arquivo do relógio (.FIT) no resultado da prova.</p>}
    </div>
  )
}

function ImageExport({ card, km, notify }) {
  const ref = useRef()
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => { loadCardFonts().then(() => setReady(true)) }, [])
  useEffect(() => { if (ready && ref.current) drawEvolution(ref.current, card) }, [ready, card])
  const name = `paceon-evolucao-${String(km).replace('.', '-')}km-${todayISO()}.png`
  const getFile = async () => new File([await canvasToBlob(ref.current)], name, { type: 'image/png' })
  const download = (file) => {
    const url = URL.createObjectURL(file)
    const a = document.createElement('a')
    a.href = url
    a.download = name
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  }
  const run = async (share) => {
    setBusy(true)
    try {
      const file = await getFile()
      if (share && navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file], title: card.title }) } catch (e) { if (e?.name !== 'AbortError') throw e }
      } else {
        download(file)
        if (share) notify('Este navegador não compartilha imagens: a imagem foi baixada')
      }
    } catch (e) {
      notify(e.message || 'Não foi possível gerar a imagem')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="section-title"><h2>Imagem para o Instagram</h2></div>
      <div className="card" data-testid="cm-image">
        <div className="card-preview fmt-feed"><canvas ref={ref} role="img" aria-label={card.title} data-testid="cm-canvas" /></div>
        <div className="btn-row" style={{ marginTop: 12 }}>
          <button type="button" className="btn btn-primary" disabled={busy || !ready} onClick={() => run(true)} data-testid="cm-share"><IconShare /> Compartilhar</button>
          <button type="button" className="btn" disabled={busy || !ready} onClick={() => run(false)} data-testid="cm-download"><IconDownload /> Baixar imagem</button>
        </div>
        <p className="note" style={{ marginBottom: 0 }}>Formato do feed (1080×1350). Mostra {card.sub ? 'seu nome do perfil, ' : ''}as provas, os tempos e a evolução; nada de FC ou classificação.</p>
      </div>
    </>
  )
}
