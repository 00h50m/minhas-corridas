// Prontidão 0 a 100: começa em 100 e desconta pelos sinais do dia (sono, HRV, FC de repouso, energia ao acordar,
// fadiga muscular e esforço recente), cada um comparado com o seu normal. Pesos em estimates.js (READINESS).
// Estimativa: não muda nem prescreve o treino.
import { addDaysISO } from './dates.js'
import { READINESS as R } from './estimates.js'
import { muscleFatigue, stateCounts } from './fatigue.js'
import { fmtSleep } from './readiness.js'

export const LEVEL_TEXT = { pronta: 'Pronta', moderada: 'Moderada', leve: 'Pegar leve' }
const clamp = (v, max) => Math.max(0, Math.min(max, v))
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

/** Normal dos 28 dias anteriores ao dia (sem contar o próprio dia), ou null com poucos dias. */
function baseline(days, date, get) {
  const xs = Array.from({ length: R.baselineDays }, (_, i) => days[addDaysISO(date, -(i + 1))]).filter(Boolean).map(get).filter((v) => v > 0)
  return xs.length >= R.minBaseline ? avg(xs) : null
}

/** Parte do relógio: [{ id, label, pts, max, text }] e quantos sinais havia. */
function watchParts(days, date) {
  const d = days[date] ?? {}
  const parts = []
  let n = 0
  if (d.sleepSec > 0) {
    n++
    const ref = baseline(days, date, (x) => x.sleepSec) ?? R.sleep.refSec
    const short = Math.max(0, ref - d.sleepSec) / 3600
    let pts = short * R.sleep.perHour
    if (d.sleepScore != null && d.sleepScore < R.sleep.lowScore) pts += R.sleep.lowScorePts
    pts = Math.round(clamp(pts, R.sleep.max))
    parts.push({ id: 'sono', label: 'Sono', pts, max: R.sleep.max, text: `${fmtSleep(d.sleepSec)}${d.sleepScore != null ? ` (nota ${d.sleepScore})` : ''}${short >= 0.25 ? `, ${fmtSleep(short * 3600)} a menos que o seu normal (${fmtSleep(ref)})` : ', no seu normal'}` })
  }
  if (d.hrv > 0) {
    n++
    const mean = baseline(days, date, (x) => x.hrv)
    const ref = d.hrvLow ?? (mean ? mean * 0.95 : null)
    const pct = ref ? Math.max(0, (ref - d.hrv) / ref) * 100 : 0
    let pts = pct * R.hrv.perPct
    if (R.hrv.status[d.hrvStatus]) pts = Math.max(pts, R.hrv.status[d.hrvStatus])
    pts = Math.round(clamp(pts, R.hrv.max))
    const why = d.hrvLow != null && d.hrvHigh != null ? `faixa normal ${d.hrvLow}–${d.hrvHigh} ms` : mean ? `normal ${Math.round(mean)} ms` : 'sem normal para comparar ainda'
    parts.push({ id: 'hrv', label: 'HRV', pts, max: R.hrv.max, text: `${Math.round(d.hrv)} ms (${why})` })
  }
  if (d.rhr > 0) {
    n++
    const mean = baseline(days, date, (x) => x.rhr)
    const diff = mean ? d.rhr - mean : 0
    const pts = Math.round(clamp((diff - R.rhr.tolerance) * R.rhr.perBpm, R.rhr.max))
    parts.push({ id: 'fcr', label: 'FC de repouso', pts, max: R.rhr.max, text: `${d.rhr} bpm${mean ? ` (normal ${Math.round(mean)})` : ' (sem normal para comparar ainda)'}` })
  }
  if (d.bbWake != null) {
    n++
    const pts = Math.round(clamp((R.energy.ref - d.bbWake) * R.energy.perPt, R.energy.max))
    parts.push({ id: 'energia', label: 'Energia ao acordar', pts, max: R.energy.max, text: `Body Battery ${d.bbWake}` })
  }
  return { parts, n }
}

/** Parte do app: fadiga muscular na manhã do dia e o maior esforço dos 2 dias anteriores. */
function appPart(workouts, races, date) {
  const morning = new Date(`${date}T${String(R.morningHour).padStart(2, '0')}:00:00`).getTime()
  const f = muscleFatigue(workouts, races, addDaysISO(date, -1), morning)
  const c = stateCounts(f)
  const fat = f.hasData ? Math.min(R.app.fatigueMax, c.fatigado * R.app.fatigued + c.recuperando * R.app.recovering) : 0
  const efforts = workouts.filter((w) => w.status === 'feito' && (w.date === addDaysISO(date, -1) || w.date === addDaysISO(date, -2)) && w.result?.effort != null).map((w) => w.result.effort)
  const top = efforts.length ? Math.max(...efforts) : null
  const eff = top == null ? 0 : (R.app.effort.find(([min]) => top >= min)?.[1] ?? 0)
  const pts = Math.round(clamp(fat + eff, R.app.max))
  const bits = []
  if (f.hasData) {
    const g = [c.fatigado && `${c.fatigado} ${c.fatigado === 1 ? 'grupo fatigado' : 'grupos fatigados'}`, c.recuperando && `${c.recuperando} ${c.recuperando === 1 ? 'grupo recuperando' : 'grupos recuperando'}`].filter(Boolean)
    bits.push(g.length ? g.join(' e ') : 'músculos descansados')
  }
  if (top != null) bits.push(`maior esforço nos 2 dias anteriores ${top}/10`)
  return { id: 'app', label: 'Fadiga e esforço (app)', pts, max: R.app.max, text: bits.length ? bits.join(' · ') : 'sem treinos registrados nos últimos dias', hasData: f.hasData || top != null }
}

/**
 * Prontidão de um dia: { date, score | null, level | null, parts, app, watchSignals }.
 * score null = sem dados suficientes do relógio no dia (a parte do app aparece mesmo assim).
 */
export function readinessScore({ days = {}, workouts = [], races = [], date }) {
  const w = watchParts(days, date)
  const app = appPart(workouts, races, date)
  const parts = [...w.parts, app]
  if (w.n < R.minWatch) return { date, score: null, level: null, parts, app, watchSignals: w.n }
  const score = Math.max(0, Math.min(100, 100 - parts.reduce((a, p) => a + p.pts, 0)))
  const level = R.levels.find(([min]) => score >= min)[1]
  return { date, score, level, parts, app, watchSignals: w.n }
}

/** Valor de hoje, média de 7 dias × 7 anteriores e os 28 dias: { today, avg7, prev7, trend, history: [{ date, score }] }. */
export function readinessHistory({ days = {}, workouts = [], races = [], today }) {
  const history = Array.from({ length: 28 }, (_, i) => { const date = addDaysISO(today, i - 27); return { date, score: readinessScore({ days, workouts, races, date }).score } })
  const pick = (from, to) => history.slice(from, to).map((h) => h.score).filter((v) => v != null)
  const cur = pick(21, 28)
  const prev = pick(14, 21)
  const a7 = cur.length >= 3 ? Math.round(avg(cur)) : null
  const p7 = prev.length >= 3 ? Math.round(avg(prev)) : null
  const trend = a7 == null || p7 == null ? null : a7 - p7 >= 5 ? 'subiu' : p7 - a7 >= 5 ? 'caiu' : 'estavel'
  return { today: readinessScore({ days, workouts, races, date: today }), avg7: a7, prev7: p7, trend, history }
}
