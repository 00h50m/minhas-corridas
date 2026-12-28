// Registro rápido: treino feito em até 3 toques (o quê → quanto tempo → esforço 0 a 10) e o resumo do esforço.
// Fica marcado como registro manual; se o relógio trouxer a mesma atividade, ela completa este registro.
import { addDaysISO } from './dates.js'
import { normalizeWorkout, plannedSec, sportOf } from './workout.js'
import { EFFORT_TREND } from './estimates.js'

export const QUICK_SPORTS = ['corrida', 'academia', 'bike', 'caminhada', 'natacao', 'alongamento']
export const QUICK_MINUTES = [20, 30, 45, 60, 75, 90]
export const EFFORTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]

/** Rótulo do esforço percebido (escala de 0 a 10). */
export function effortLabel(n) {
  if (n == null) return null
  if (n === 0) return 'nada'
  if (n <= 2) return 'muito leve'
  if (n <= 4) return 'leve'
  if (n <= 6) return 'moderado'
  if (n <= 8) return 'forte'
  if (n === 9) return 'muito forte'
  return 'máximo'
}

/** Treinos planejados (ainda não feitos) de uma data: atalho “fiz o treino de hoje”. */
export const plannedOn = (workouts, date) => workouts.filter((w) => w.date === date && w.status === 'planejado')

/** Minutos sugeridos de um treino planejado (o planejado arredondado), ou null. */
export const plannedMinutes = (w) => {
  const s = plannedSec(w)
  return s > 0 ? Math.round(s / 60) : null
}

/**
 * Treino feito pronto para salvar. Com `workout` (planejado), marca esse como feito; sem, cria um avulso.
 * min: minutos informados; effort: 0 a 10.
 */
export function quickDone({ workout = null, sport = 'corrida', date, min, effort }) {
  const result = { ...(workout?.result ?? {}), elapsedSec: Math.round(min * 60), effort }
  if (workout) return { ...workout, status: 'feito', origin: 'manual', result }
  const label = sport === 'academia' ? 'Musculação' : sportOf({ sport }).label.split(' /')[0]
  return {
    ...normalizeWorkout({ name: label, date, sport, status: 'feito', plannedMin: min, items: sport === 'corrida' ? [{ type: 'corrida', duration: { kind: 'time', value: min * 60 } }] : [] }),
    status: 'feito',
    origin: 'manual',
    result
  }
}

const avg = (xs) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null)

/**
 * Esforço: o último informado, a média dos últimos 7 dias × os 7 anteriores e o histórico de 28 dias
 * (maior esforço de cada dia; null = sem esforço registrado, que não é 0).
 * { last, avg7, prev7, n7, trend: 'subiu' | 'caiu' | 'estavel' | null, days: [{ date, effort }] }
 */
export function effortSummary(workouts = [], today) {
  const withE = workouts.filter((w) => w.status === 'feito' && w.date && w.date <= today && w.result?.effort != null)
  const byDay = new Map()
  for (const w of withE) byDay.set(w.date, Math.max(byDay.get(w.date) ?? -1, w.result.effort))
  const range = (from, to) => withE.filter((w) => w.date >= from && w.date <= to).map((w) => w.result.effort)
  const { days: N, delta, history } = EFFORT_TREND
  const cur = range(addDaysISO(today, -(N - 1)), today)
  const prev = range(addDaysISO(today, -(2 * N - 1)), addDaysISO(today, -N))
  const avg7 = avg(cur)
  const prev7 = avg(prev)
  const trend = avg7 == null || prev7 == null ? null : avg7 - prev7 >= delta ? 'subiu' : prev7 - avg7 >= delta ? 'caiu' : 'estavel'
  // mais recente: maior data; no mesmo dia, o salvo por último
  const key = (w) => `${w.date}|${w.updatedAt ?? ''}`
  const lastW = withE.reduce((b, w) => (!b || key(w) > key(b) ? w : b), null)
  return {
    last: lastW ? { effort: lastW.result.effort, date: lastW.date, name: lastW.name, id: lastW.id } : null,
    avg7,
    prev7,
    n7: cur.length,
    trend,
    days: Array.from({ length: history }, (_, i) => { const date = addDaysISO(today, i - history + 1); return { date, effort: byDay.get(date) ?? null } })
  }
}
