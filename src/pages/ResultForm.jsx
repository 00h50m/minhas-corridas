import { useRef, useState } from 'react'
import { addFile, checkFile } from '../services/files.js'
import { readActivityFile } from '../lib/activityFile.js'
import { toISODate } from '../lib/dates.js'
import WatchSummary from '../components/WatchSummary.jsx'
import TimeInput from '../components/TimeInput.jsx'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { getRace, saveRace, useStore } from '../services/store.js'
import { EFFORT_KMS, effortComparison, effortLabel, effortsOf } from '../lib/bestEfforts.js'
import { newBests } from '../lib/distanceBest.js'
import { dropRaceHint, garminActivityFor, useGarmin } from '../services/garmin.js'
import { getProfile } from '../services/profile.js'
import { ageCategory } from '../lib/profile.js'
import { Field, TopBar, useUI } from '../components/ui.jsx'
import { IconCamera, IconInfo, IconWatch, IconX } from '../components/Icons.jsx'
import { emptyResult, validateResult } from '../lib/model.js'
import { formatDateBR, todayISO } from '../lib/dates.js'
import { durationToInput, formatDuration, formatKm, formatPace, kmToInput, paceSeconds, parseDuration, parseKm } from '../lib/format.js'

function toInt(s) {
  if (s === '' || s == null) return null
  return /^\d+$/.test(String(s).trim()) ? Number(s) : NaN
}

export default function ResultForm() {
  const { id } = useParams()
  const nav = useNavigate()
  const { notify } = useUI()
  const race = getRace(id)
  const { races, workouts } = useStore()
  const suggestedCat = ageCategory(getProfile().data, race?.date)
  const base = race?.result ?? { ...emptyResult(), officialDistanceKm: race?.distanceKm ?? null }
  const [f, setF] = useState(() => ({
    officialDistanceKm: kmToInput(base.officialDistanceKm),
    watchDistanceKm: kmToInput(base.watchDistanceKm),
    netTime: durationToInput(base.netTime),
    grossTime: durationToInput(base.grossTime),
    overallPlace: base.overallPlace ?? '',
    categoryPlace: base.categoryPlace ?? '',
    category: base.category ?? '',
    officialUrl: base.officialUrl ?? '',
    isOfficial: base.isOfficial !== false,
    effort: base.effort,
    report: base.report ?? '',
    bestKm: base.bestSplit?.km ?? 5,
    bestTime: durationToInput(base.bestSplit?.sec)
  }))
  const [errors, setErrors] = useState({})
  const [photos, setPhotos] = useState([])
  const [watch, setWatch] = useState(base.watch ?? null)
  const [watchMsg, setWatchMsg] = useState(null)
  const garmin = useGarmin()
  const [garminBusy, setGarminBusy] = useState(false)
  const garminHint = !!garmin?.races?.some((h) => h.raceId === race.id)
  const watchRef = useRef()
  const [saving, setSaving] = useState(false)
  const photoRef = useRef()

  if (!race) return <Navigate to="/corridas" replace />

  const today = todayISO()
  const dateProblem = !race.date ? 'Defina a data da prova antes de registrar o resultado.' : race.date > today ? `A prova está marcada para ${formatDateBR(race.date)}, que ainda não chegou.` : null

  const set = (k) => (e) => {
    const v = e?.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e
    setF((p) => ({ ...p, [k]: v }))
    if (errors[k]) setErrors((p) => ({ ...p, [k]: undefined }))
  }

  const off = parseKm(f.officialDistanceKm)
  const net = parseDuration(f.netTime)
  const livePace = paceSeconds(net, off)

  const onSubmit = async (e) => {
    e.preventDefault()
    const errs = {}
    const res = {
      officialDistanceKm: off,
      watchDistanceKm: null,
      netTime: net,
      grossTime: null,
      overallPlace: null,
      categoryPlace: null,
      category: f.category.trim(),
      officialUrl: f.officialUrl.trim(),
      isOfficial: f.isOfficial,
      effort: f.effort ?? null,
      report: f.report.trim(),
      watch,
      bestSplit: null
    }
    if (f.officialDistanceKm && off == null) errs.officialDistanceKm = 'Use km, ex.: 5 ou 21,1.'
    if (f.netTime && net == null) errs.netTime = 'Tempo inválido. Digite só números: 2845 = 28:45 · 10530 = 1:05:30.'
    if (f.bestTime) {
      const sec = parseDuration(f.bestTime)
      if (sec == null) errs.bestTime = 'Tempo inválido. Digite só números: 3711 = 37:11.'
      else if (off && !(Number(f.bestKm) < off - 0.05) && !((watch?.distanceKm ?? parseKm(f.watchDistanceKm)) >= Number(f.bestKm) + 0.15)) errs.bestTime = 'Use uma distância menor que a da prova (ou informe a distância que o relógio marcou).'
      else if (net && sec >= net) errs.bestTime = 'O trecho precisa ser mais rápido que o tempo da prova inteira.'
      else res.bestSplit = { km: Number(f.bestKm), sec }
    }
    if (f.watchDistanceKm) {
      res.watchDistanceKm = parseKm(f.watchDistanceKm)
      if (res.watchDistanceKm == null) errs.watchDistanceKm = 'Use km, ex.: 5,08.'
    }
    if (f.grossTime) {
      res.grossTime = parseDuration(f.grossTime)
      if (res.grossTime == null) errs.grossTime = 'Tempo inválido. Digite só números: 2845 = 28:45.'
    }
    for (const k of ['overallPlace', 'categoryPlace']) {
      const n = toInt(f[k])
      if (Number.isNaN(n)) errs[k] = 'Use só números.'
      else res[k] = n
    }
    const all = { ...validateResult(res), ...errs }
    const clean = Object.fromEntries(Object.entries(all).filter(([, v]) => v))
    setErrors(clean)
    if (Object.keys(clean).length || dateProblem) {
      setTimeout(() => document.querySelector('[aria-invalid="true"]')?.focus(), 0)
      return
    }
    try {
      saveRace({ ...race, status: 'concluida', result: res })
    } catch (err) {
      setErrors({ form: err.message })
      return
    }
    let failed = 0
    if (photos.length) {
      setSaving(true)
      for (const file of photos) {
        try {
          await addFile(race.id, 'foto', file)
        } catch {
          failed++
        }
      }
    }
    // Novo melhor tempo numa distância padrão (oficial ou trecho dentro desta prova): avisa o maior
    const nb = newBests({ ...race, status: 'concluida', result: res }, races).at(-1)
    const best = nb ? ` Novo melhor ${effortLabel(nb.km)}: ${nb.approx ? '≈ ' : ''}${formatDuration(nb.sec)}, ${formatDuration(nb.prev.sec - nb.sec)} abaixo do anterior.` : ''
    notify(failed ? `Resultado salvo, mas ${failed} ${failed === 1 ? 'foto não pôde' : 'fotos não puderam'} ser guardada(s).` : `${race.result ? 'Resultado atualizado.' : 'Resultado registrado. Parabéns!'}${best}`)
    nav(`/corridas/${race.id}`, { replace: true })
  }

  const onWatchFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setWatchMsg(null)
    try {
      if (file.size > 30 * 1024 * 1024) throw new Error('Arquivo grande demais (máx. 30 MB).')
      applyWatch(await readActivityFile(file), 'Arquivo lido.')
    } catch (err) {
      setWatchMsg({ ok: false, text: err.message })
    }
  }

  const onGarmin = async () => {
    setWatchMsg(null)
    setGarminBusy(true)
    try {
      const w = await garminActivityFor(race.date)
      if (!w) throw new Error(`Nenhuma corrida no Garmin em ${formatDateBR(race.date)}.`)
      applyWatch(w, `Corrida do Garmin${w.title ? ` “${w.title}”` : ''} lida.`)
      dropRaceHint(race.id)
    } catch (err) {
      setWatchMsg({ ok: false, text: err.message })
    } finally {
      setGarminBusy(false)
    }
  }

  const applyWatch = (w, okText) => {
    {
      setWatch(w)
      const notes = []
      setF((p) => {
        const n = { ...p }
        if (!p.watchDistanceKm) n.watchDistanceKm = kmToInput(w.distanceKm)
        if (!p.netTime) {
          n.netTime = durationToInput(w.elapsedSec)
          n.isOfficial = false
          notes.push('Tempo líquido preenchido com o tempo do relógio e marcado como registro pessoal — troque pelo oficial quando sair.')
        }
        return n
      })
      const fileDate = toISODate(new Date(w.startTime))
      if (race.date && fileDate !== race.date) notes.push(`Atenção: a atividade é de ${formatDateBR(fileDate)}, mas a prova está em ${formatDateBR(race.date)}.`)
      setWatchMsg({ ok: true, text: [okText, ...notes].join(' ') })
    }
  }

  const onPhotos = (e) => {
    const picked = [...(e.target.files ?? [])]
    e.target.value = ''
    const bad = picked.map(checkFile).filter(Boolean)
    setErrors((p) => ({ ...p, photos: bad.length ? bad.join(' ') : undefined }))
    setPhotos((p) => [...p, ...picked.filter((f) => !checkFile(f) && f.type.startsWith('image/'))])
  }

  const inv = (k) => (errors[k] ? 'true' : 'false')

  return (
    <>
      <TopBar title="Resultado" sub={race.name} back={`/corridas/${race.id}`} />
      <form className="page form" onSubmit={onSubmit} noValidate>
        {dateProblem && (
          <div className="alert alert-warn" role="alert" style={{ marginBottom: 12 }}>
            <div>{dateProblem} <Link to={`/corridas/${race.id}/editar`}>Editar data</Link></div>
          </div>
        )}

        <div className="card">
          <div className="grid-2">
            <Field label="Tempo líquido" htmlFor="netTime" error={errors.netTime} hint="Chip, da largada à chegada. Só números: 2845 = 28:45.">
              <TimeInput id="netTime" value={f.netTime} onChange={set('netTime')} invalid={!!errors.netTime} autoFocus />
            </Field>
            <Field label="Tempo bruto" optional htmlFor="grossTime" error={errors.grossTime} hint="Desde o tiro de largada.">
              <TimeInput id="grossTime" value={f.grossTime} onChange={set('grossTime')} invalid={!!errors.grossTime} />
            </Field>
          </div>
          <div className="grid-2">
            <Field label="Distância oficial" htmlFor="officialDistanceKm" error={errors.officialDistanceKm} hint="A da prova (km).">
              <input id="officialDistanceKm" className="input" inputMode="decimal" value={f.officialDistanceKm} onChange={set('officialDistanceKm')} aria-invalid={inv('officialDistanceKm')} placeholder="km" />
            </Field>
            <Field label="No relógio" optional htmlFor="watchDistanceKm" error={errors.watchDistanceKm} hint="O que o GPS marcou.">
              <input id="watchDistanceKm" className="input" inputMode="decimal" value={f.watchDistanceKm} onChange={set('watchDistanceKm')} aria-invalid={inv('watchDistanceKm')} placeholder="km" />
            </Field>
          </div>
          {(() => {
            const measured = watch?.distanceKm ?? parseKm(f.watchDistanceKm)
            const kms = EFFORT_KMS.filter((k) => !off || k < off - 0.05 || (Math.abs(k - off) <= 0.05 && measured >= k + 0.15))
            if (!kms.length || (watch && effortsOf(watch).some((e) => !e.approx))) return null
            return (
              <Field label="Melhor trecho dentro da prova" optional htmlFor="bestTime" error={errors.bestTime} hint="Ex.: o 5 km que o relógio marcou numa prova que deu 5,4 km. Com o arquivo do relógio, o app calcula sozinho.">
                <div className="grid-2">
                  <select id="bestKm" className="input" aria-label="Distância do trecho" value={f.bestKm} onChange={(e) => setF((p) => ({ ...p, bestKm: Number(e.target.value) }))}>
                    {kms.map((k) => <option key={k} value={k}>{effortLabel(k)}</option>)}
                  </select>
                  <TimeInput id="bestTime" value={f.bestTime} onChange={set('bestTime')} invalid={!!errors.bestTime} />
                </div>
              </Field>
            )
          })()}
          <div className="alert alert-ok" aria-live="polite">
            <div><b>Pace médio:</b> {livePace ? formatPace(livePace) : 'preencha tempo e distância oficial'}{livePace && net ? ` · ${formatDuration(net)}` : ''}</div>
          </div>
          {race.targetTime && net && (
            <p className="note">Meta para esta prova: {formatDuration(race.targetTime)} — {net <= race.targetTime ? 'batida!' : `${formatDuration(net - race.targetTime)} acima`}</p>
          )}
          <label className="check" style={{ marginTop: 8 }}>
            <input type="checkbox" checked={f.isOfficial} onChange={set('isOfficial')} />
            Tempo do resultado oficial da organização
          </label>
          {!f.isOfficial && <p className="hint">Será marcado como registro pessoal (ex.: tempo do relógio) e aparece separado nos recordes.</p>}
        </div>

        <details className="section" open={!!(base.overallPlace || base.category || base.officialUrl)}>
          <summary>Classificação<span className="sum">{f.overallPlace && `${f.overallPlace}º geral`}</span></summary>
          <div className="body">
            <div className="grid-2">
              <Field label="Geral" htmlFor="overallPlace" error={errors.overallPlace}>
                <input id="overallPlace" className="input" inputMode="numeric" value={f.overallPlace} onChange={set('overallPlace')} aria-invalid={inv('overallPlace')} placeholder="º" />
              </Field>
              <Field label="Na categoria" htmlFor="categoryPlace" error={errors.categoryPlace}>
                <input id="categoryPlace" className="input" inputMode="numeric" value={f.categoryPlace} onChange={set('categoryPlace')} aria-invalid={inv('categoryPlace')} placeholder="º" />
              </Field>
            </div>
            <Field label="Categoria" htmlFor="category">
              <input id="category" className="input" value={f.category} onChange={set('category')} placeholder="Ex.: F 30-34" />
              {suggestedCat && f.category !== suggestedCat.label && (
                <div className="predict-hint" data-testid="cat-hint">
                  <span>Pelo seu perfil: <b>{suggestedCat.label}</b> <span className="muted">(idade em 31/12)</span></span>
                  <button type="button" className="link-btn" onClick={() => set('category')(suggestedCat.label)}>Usar</button>
                </div>
              )}
            </Field>
            <Field label="Link do resultado oficial" htmlFor="officialUrl" error={errors.officialUrl}>
              <input id="officialUrl" type="url" inputMode="url" className="input" value={f.officialUrl} onChange={set('officialUrl')} aria-invalid={inv('officialUrl')} placeholder="https://" />
            </Field>
          </div>
        </details>

        <details className="section" open>
          <summary>Como foi?</summary>
          <div className="body">
            <Field label="Esforço percebido (1 a 10)" error={errors.effort}>
              <div className="effort" role="group" aria-label="Esforço percebido">
                {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                  <button type="button" key={n} aria-pressed={f.effort === n} onClick={() => set('effort')(f.effort === n ? null : n)}>{n}</button>
                ))}
              </div>
              <div className="hint">1 = muito leve · 10 = esforço máximo</div>
            </Field>
            <Field label="Relato" htmlFor="report"><textarea id="report" className="input" value={f.report} onChange={set('report')} placeholder="Clima, percurso, como se sentiu…" /></Field>
          </div>
        </details>

        <details className="section" open={!!watch || !!watchMsg || garminHint}>
          <summary>Arquivo do relógio<span className="sum">{watch ? `${watch.source.toUpperCase()} · ${formatKm(watch.distanceKm)}` : 'FIT, TCX ou GPX'}</span></summary>
          <div className="body" style={{ paddingBottom: 16 }}>
            {watch ? <WatchSummary watch={watch} officialKm={off} efforts={effortComparison(watch, { races, workouts, selfRaceId: race?.id })} /> : <p className="hint" style={{ marginTop: 0 }}>No Garmin Connect: abra a atividade → ⚙ → “Exportar arquivo” (antes “Exportar original”) (.ZIP com o .FIT) ou “Exportar para TCX”. Também aceita .FIT e .GPX. O app guarda só o resumo: distância, tempo, frequência cardíaca, subida e parciais por km.</p>}
            {watchMsg && <div className={`alert small ${watchMsg.ok ? 'alert-ok' : 'alert-error'}`} role={watchMsg.ok ? 'status' : 'alert'} style={{ margin: '10px 0' }}><div>{watchMsg.text}</div></div>}
            <div className="btn-row" style={{ marginTop: 10, gridTemplateColumns: watch ? '1fr 1fr' : '1fr' }}>
              <button type="button" className="btn" onClick={() => watchRef.current?.click()}>{watch ? 'Trocar arquivo' : 'Escolher arquivo'}</button>
              {garmin && race.date && !watch && <button type="button" className="btn btn-primary" disabled={garminBusy} onClick={onGarmin} data-testid="watch-garmin"><IconWatch /> {garminBusy ? 'Buscando no Garmin…' : 'Buscar no Garmin'}</button>}
              {watch && <button type="button" className="btn btn-danger" onClick={() => { setWatch(null); setWatchMsg(null) }}>Remover</button>}
            </div>
            <input ref={watchRef} type="file" accept=".gpx,.tcx,.fit,.zip,application/gpx+xml,application/vnd.garmin.tcx+xml,application/xml,text/xml" hidden onChange={onWatchFile} data-testid="watch-input" />
          </div>
        </details>

        <details className="section" open={photos.length > 0}>
          <summary>Fotos<span className="sum">{photos.length ? `${photos.length} para salvar` : 'opcional'}</span></summary>
          <div className="body" style={{ paddingBottom: 16 }}>
            {photos.length > 0 && (
              <ul className="file-list">
                {photos.map((p, i) => (
                  <li key={i}>
                    <span className="file-meta"><b>{p.name}</b></span>
                    <button type="button" className="mini-btn" aria-label={`Tirar ${p.name}`} onClick={() => setPhotos((l) => l.filter((_, j) => j !== i))}><IconX /></button>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" className="btn btn-block" onClick={() => photoRef.current?.click()}><IconCamera /> Escolher fotos</button>
            <input ref={photoRef} type="file" accept="image/*" multiple hidden onChange={onPhotos} data-testid="result-photo-input" />
            {errors.photos && <div className="err" role="alert">{errors.photos}</div>}
            <p className="note">Depois você pode ver, adicionar ou excluir as fotos no detalhe da prova.</p>
          </div>
        </details>

        {errors.form && <div className="alert alert-error" role="alert" style={{ marginTop: 12 }}>{errors.form}</div>}
        {Object.keys(errors).filter((k) => errors[k] && k !== 'photos').length > 0 && !errors.form && (
          <div className="alert alert-error" role="alert" style={{ marginTop: 12 }}><IconInfo /><div>Confira os campos destacados.</div></div>
        )}

        <div className="sticky-actions">
          <button type="submit" className="btn btn-primary" disabled={!!dateProblem || saving}>{saving ? 'Salvando fotos…' : race.result ? 'Salvar resultado' : 'Concluir prova'}</button>
        </div>
      </form>
    </>
  )
}
