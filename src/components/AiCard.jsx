// Sugestões da IA no Painel. Ela sugere; a atleta aprova. Nada muda no app sem tocar em "Aceitar".
// Antes de pedir, mostra o que vai ser enviado (resumo anônimo). As sugestões do dia ficam só neste aparelho.
import { useState } from 'react'
import { saveWorkout } from '../services/store.js'
import { requestSuggestions } from '../services/ai.js'
import { useWellness } from '../lib/wellnessStore.js'
import { KIND_LABEL, PROFESSIONAL_TEXT, applySuggestion, buildSummary, mentionsSymptom } from '../lib/aiCoach.js'
import { dayLabel } from '../lib/reschedule.js'
import { IconAlert, IconCheck, IconInfo, IconX } from './Icons.jsx'

const KEY = 'minhas-corridas:ia-sugestoes'

function loadSaved(today) {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null')
    return s?.date === today ? s : null
  } catch {
    return null
  }
}

function store(v) {
  try {
    if (v) localStorage.setItem(KEY, JSON.stringify(v))
    else localStorage.removeItem(KEY)
  } catch {
    /* sem espaço: segue só na memória */
  }
}

function Suggestion({ s, onAccept, onIgnore }) {
  return (
    <li className={`ai-sug ai-${s.state ?? 'nova'}`} data-testid="ai-sug" data-kind={s.kind}>
      <div className="ai-sug-head">
        <span className="chip">{KIND_LABEL[s.kind]}</span>
        <b>{s.title}</b>
      </div>
      {s.what && <div className="small">{s.what}{s.kind === 'remarcar' ? `: ${dayLabel(s.from)} para ${dayLabel(s.to)}` : ` (${dayLabel(s.from)})`}</div>}
      <p className="small muted">{s.reason}</p>
      {s.state === 'aceita' && <div className="small ai-done" data-testid="ai-state"><IconCheck /> {s.kind === 'observacao' ? 'Anotada.' : 'Aceita e aplicada.'}</div>}
      {s.state === 'ignorada' && <div className="small muted" data-testid="ai-state">Ignorada.</div>}
      {s.state === 'indisponivel' && <div className="small muted" data-testid="ai-state">Esse treino mudou desde a sugestão; nada foi alterado.</div>}
      {!s.state && (
        <div className="ai-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={onAccept} data-testid="ai-accept"><IconCheck /> Aceitar</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onIgnore} data-testid="ai-ignore"><IconX /> Ignorar</button>
        </div>
      )}
    </li>
  )
}

export default function AiCard({ races, goals, workouts, today }) {
  const w = useWellness()
  const [saved, setSaved] = useState(() => loadSaved(today))
  const [note, setNote] = useState('')
  const [preview, setPreview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const symptom = mentionsSymptom(note)

  const make = () => buildSummary({ races, goals, workouts, days: w?.days ?? {}, today, note })

  const ask = async () => {
    setBusy(true)
    setError('')
    const { summary, refs } = make()
    try {
      const out = await requestSuggestions(summary)
      const next = { date: today, refs, alerta: out.alerta ?? (symptom ? PROFESSIONAL_TEXT : null), suggestions: out.suggestions ?? [] }
      store(next)
      setSaved(next)
      setPreview(false)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const mark = (i, state) => {
    const next = { ...saved, suggestions: saved.suggestions.map((s, j) => (j === i ? { ...s, state } : s)) }
    store(next)
    setSaved(next)
  }

  const accept = (i) => {
    const s = saved.suggestions[i]
    if (s.kind === 'observacao') return mark(i, 'aceita')
    const upd = applySuggestion(s, workouts, saved.refs, today)
    if (!upd) return mark(i, 'indisponivel')
    saveWorkout(upd)
    mark(i, 'aceita')
  }

  return (
    <div className="card ai-card" data-testid="ai-card">
      <p className="small muted ai-intro"><IconInfo /> A IA lê um resumo do Painel e sugere ajustes. Você decide: nada muda sem tocar em Aceitar. Prontidão e fadiga são estimativas, e ela não faz diagnóstico.</p>

      {saved && (
        <>
          {saved.alerta && <div className="ai-alert small" role="alert" data-testid="ai-alert"><IconAlert /> {saved.alerta}</div>}
          {saved.suggestions.length
            ? <ul className="ai-list">{saved.suggestions.map((s, i) => <Suggestion key={i} s={s} onAccept={() => accept(i)} onIgnore={() => mark(i, 'ignorada')} />)}</ul>
            : <div className="small muted" data-testid="ai-none">Nenhum ajuste sugerido hoje.</div>}
        </>
      )}

      <label className="field ai-note">
        <span className="lbl">Algo a contar? <span className="opt">opcional</span></span>
        <textarea className="input" rows={2} maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex.: semana corrida no trabalho, dormi pouco" data-testid="ai-note" />
      </label>
      {symptom && <div className="ai-alert small" role="alert" data-testid="ai-symptom"><IconAlert /> {PROFESSIONAL_TEXT}</div>}

      {error && <div className="small ai-error" role="alert" data-testid="ai-error">{error}</div>}
      <div className="ai-actions">
        <button type="button" className="btn btn-primary" onClick={ask} disabled={busy} data-testid="ai-ask">{busy ? 'Pedindo...' : saved ? 'Pedir de novo' : 'Pedir sugestões'}</button>
        <button type="button" className="btn btn-ghost" onClick={() => setPreview((v) => !v)} data-testid="ai-preview-toggle">{preview ? 'Esconder' : 'Ver o que é enviado'}</button>
      </div>
      {preview && (
        <div className="ai-preview" data-testid="ai-preview">
          <p className="small muted">Vai só isto, sem seu nome, e-mail, nomes de provas ou treinos, nem chaves. Os treinos aparecem como t1, t2...</p>
          <pre>{JSON.stringify(make().summary, null, 2)}</pre>
        </div>
      )}
    </div>
  )
}
