// Desempenho por modalidade num período (4, 12, 24 ou 52 semanas): semana a semana e totais, só com o
// que foi registrado. Pace médio = tempo total ÷ distância total (só atividades com os dois).
import { addDaysISO } from './dates.js'
import { weekStart } from './trainingWeek.js'
import { gymDurationSec } from './gymSession.js'
import { strengthHistory, workoutStrength } from './strength.js'
import { sumHist } from './hrZones.js'

export const PERIODS = [4, 12, 24, 52]

/** Modalidades do filtro: corrida (com provas), musculação e as outras atividades. */
export const MODALITIES = [
  { id: 'corrida', label: 'Corrida', sports: ['corrida'] },
  { id: 'academia', label: 'Musculação', sports: ['academia'] },
  { id: 'bike', label: 'Bike', sports: ['bike'] },
  { id: 'natacao', label: 'Natação', sports: ['natacao'] },
  { id: 'caminhada', label: 'Caminhada', sports: ['caminhada'] },
  { id: 'alongamento', label: 'Alongamento', sports: ['alongamento'] }
]
const MOD_BY_ID = Object.fromEntries(MODALITIES.map((m) => [m.id, m]))

const timeOf = (w) => (w.result?.elapsedSec > 0 ? w.result.elapsedSec : gymDurationSec(w.gymLog))

/**
 * Atividades feitas como registros comuns: { id, date, sport, km, sec, workout?, race?, hrHist }.
 * Prova concluída entra como corrida, salvo se um treino feito já está ligado a ela.
 */
export function doneActivities(workouts = [], races = [], today) {
  const linked = new Set(workouts.filter((w) => w.status === 'feito' && w.raceId).map((w) => w.raceId))
  return [
    ...workouts.filter((w) => w.status === 'feito' && w.date && w.date <= today).map((w) => ({ id: w.id, date: w.date, sport: w.sport ?? 'corrida', km: w.result?.distanceKm > 0 ? w.result.distanceKm : null, sec: timeOf(w) ?? null, workout: w, hrHist: w.result?.hrHist ?? null })),
    ...races.filter((r) => r.status === 'concluida' && r.date && r.date <= today && !linked.has(r.id) && r.result).map((r) => ({ id: r.id, date: r.date, sport: 'corrida', km: r.result.officialDistanceKm > 0 ? r.result.officialDistanceKm : null, sec: r.result.netTime > 0 ? r.result.netTime : null, race: r, hrHist: null }))
  ]
}

/** Modalidades com pelo menos uma atividade feita (para o filtro não mostrar opção vazia). */
export function modalitiesWithData(acts) {
  const have = new Set(acts.map((a) => a.sport))
  return MODALITIES.filter((m) => m.sports.some((s) => have.has(s)))
}

const r1 = (n) => Math.round(n * 10) / 10

/**
 * Desempenho de uma modalidade nas últimas `weeks` semanas (a atual incluída).
 * { from, to, weeks: [{ start, sessions, km, sec, pace, volume }], totals: { sessions, km, sec, pace, paceKm, volume, untimed },
 *   hist, histCount, exercises }
 * km/sec/volume null quando nenhuma atividade da semana trouxe o dado (zero só quando houve e deu zero).
 */
export function performance(acts, today, weeks = 12, modality = 'corrida') {
  const mod = MOD_BY_ID[modality] ?? MOD_BY_ID.corrida
  const cur = weekStart(today)
  const from = addDaysISO(cur, -7 * (weeks - 1))
  const mine = acts.filter((a) => mod.sports.includes(a.sport) && a.date >= from && a.date <= today)
  const sum = (list, f) => list.reduce((s, a) => s + f(a), 0)
  const agg = (list) => {
    const withKm = list.filter((a) => a.km != null)
    const withSec = list.filter((a) => a.sec != null)
    const both = list.filter((a) => a.km > 0 && a.sec > 0)
    const vols = list.map((a) => (a.workout ? workoutStrength(a.workout)?.volume : null)).filter((v) => v != null)
    const bothKm = sum(both, (a) => a.km)
    return {
      sessions: list.length,
      km: withKm.length ? r1(sum(withKm, (a) => a.km)) : null,
      sec: withSec.length ? sum(withSec, (a) => a.sec) : null,
      pace: bothKm > 0 ? Math.round(sum(both, (a) => a.sec) / bothKm) : null,
      paceKm: r1(bothKm),
      volume: vols.length ? vols.reduce((a, b) => a + b, 0) : null,
      untimed: list.length - withSec.length
    }
  }
  const series = Array.from({ length: weeks }, (_, i) => {
    const start = addDaysISO(from, 7 * i)
    const end = addDaysISO(start, 6)
    return { start, ...agg(mine.filter((a) => a.date >= start && a.date <= end)) }
  })
  const hists = mine.map((a) => a.hrHist).filter(Boolean)
  // Carga por exercício no período: primeira × última sessão com carga (musculação)
  const exercises = modality === 'academia'
    ? strengthHistory(mine.map((a) => a.workout).filter(Boolean))
        .map((h) => ({ name: h.name, sessions: h.sessions.length, firstKg: h.firstKg, lastKg: h.lastKg, bestKg: h.bestKg }))
        .filter((h) => h.bestKg)
        .slice(0, 5)
    : []
  return { from, to: today, weeks: series, totals: agg(mine), hist: sumHist(hists), histCount: hists.length, exercises }
}
