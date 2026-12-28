// Painel da atleta: dados de cada bloco, calculados só a partir dos registros (nada inventado).
// Os limites das estimativas ficam em estimates.js.
import { addDaysISO, daysBetween } from './dates.js'
import { distanceKey, nextConfirmed } from './stats.js'
import { activeGoals } from './goals.js'
import { predictTime } from './predict.js'
import { isRun } from './workout.js'
import { weekStart } from './trainingWeek.js'
import { ON_TRACK, combineLevels, levelOf } from './estimates.js'

/** Meta da prova: a da própria prova; sem ela, um objetivo de tempo ativo na mesma distância. */
export function raceTarget(race, goals = []) {
  if (race.targetTime > 0) return { sec: race.targetTime, from: 'prova' }
  if (!(race.distanceKm > 0)) return null
  const g = activeGoals(goals).find((x) => x.type === 'tempo' && x.targetValue > 0 && x.distanceKm > 0 && distanceKey(x.distanceKm) === distanceKey(race.distanceKm) && (!x.deadline || x.deadline >= race.date))
  return g ? { sec: g.targetValue, from: 'objetivo', goal: g } : null
}

/**
 * Corridas planejadas × feitas nas últimas `weeks` semanas (até hoje; o treino de hoje só entra se já foi feito).
 * { from, to, planned, done, skipped, missed, km, kmCount, ratio } ou { from, to, planned: 0 } sem registro.
 */
export function runVolume(workouts, today, weeks = ON_TRACK.volume.weeks) {
  const from = addDaysISO(today, -7 * weeks)
  const runs = workouts.filter((w) => isRun(w) && w.date && w.date >= from && (w.date < today || (w.date === today && w.status === 'feito')))
  const done = runs.filter((w) => w.status === 'feito')
  const withKm = done.filter((w) => w.result?.distanceKm > 0)
  const km = Math.round(withKm.reduce((s, w) => s + w.result.distanceKm, 0) * 10) / 10
  return {
    from,
    to: today,
    weeks,
    planned: runs.length,
    done: done.length,
    skipped: runs.filter((w) => w.status === 'pulado').length,
    missed: runs.filter((w) => w.status === 'planejado').length,
    km,
    kmCount: withKm.length,
    ratio: runs.length ? done.length / runs.length : null
  }
}

/**
 * Bloco "Próxima prova". null sem prova inscrita a partir de hoje.
 * { race, days, km, target, pace: { level, estimate, target, ratio, diff, prediction } | { missing },
 *   volume: { level, ...runVolume } | { missing }, level }
 * level geral: null quando nenhum sinal tem dado (o app não chuta).
 */
export function nextRacePanel({ races = [], goals = [], workouts = [], today }) {
  const race = nextConfirmed(races, today)
  if (!race) return null
  const km = race.distanceKm > 0 ? race.distanceKm : null
  const target = raceTarget(race, goals)

  let pace
  const prediction = km ? predictTime(races, km, today, { excludeId: race.id }) : null
  if (!km) pace = { missing: 'sem-distancia' }
  else if (!target) pace = { missing: 'sem-meta', prediction }
  else if (!prediction) pace = { missing: 'sem-provas' }
  else {
    const ratio = prediction.estimate / target.sec
    pace = { level: levelOf(ratio, ON_TRACK.pace, false), estimate: prediction.estimate, target: target.sec, ratio, diff: prediction.estimate - target.sec, prediction }
  }

  const v = runVolume(workouts, today)
  const volume = v.planned ? { ...v, level: levelOf(v.ratio, ON_TRACK.volume) } : { ...v, missing: 'sem-treinos' }

  return { race, days: daysBetween(today, race.date), km, target, pace, volume, level: combineLevels([pace.level, volume.level]) }
}

const round1 = (n) => Math.round(n * 10) / 10

/** Planejado × feito de um grupo de treinos da semana. "Feito" conta também o avulso (vindo do relógio). */
function tally(list) {
  const done = list.filter((w) => w.status === 'feito')
  return { planned: list.length, done: done.length, skipped: list.filter((w) => w.status === 'pulado').length, list: done }
}

/**
 * Bloco "Semana" (segunda a domingo). Musculação = treinos de academia, registrados no app ou vindos do relógio.
 * { start, end, all, runs, gym, km, kmMissing, lastKm }
 * km: null quando não houve corrida feita (sem registro); kmMissing = corridas feitas sem distância registrada.
 */
export function weekPanel(workouts, today, start = weekStart(today)) {
  const end = addDaysISO(start, 6)
  const inWeek = (a, b) => workouts.filter((w) => w.date && w.date >= a && w.date <= b)
  const week = inWeek(start, end)
  const runs = tally(week.filter(isRun))
  const gym = tally(week.filter((w) => w.sport === 'academia'))
  const kmOf = (list) => {
    const withKm = list.filter((w) => w.result?.distanceKm > 0)
    return withKm.length ? round1(withKm.reduce((s, w) => s + w.result.distanceKm, 0)) : null
  }
  const lastRuns = inWeek(addDaysISO(start, -7), addDaysISO(start, -1)).filter((w) => isRun(w) && w.status === 'feito')
  return {
    start,
    end,
    all: tally(week),
    runs,
    gym,
    // com distância: a soma; feitas sem distância: sem número; planejou e nada feito ainda: 0 de verdade; nada: sem registro
    km: kmOf(runs.list) ?? (runs.done ? null : runs.planned ? 0 : null),
    kmMissing: runs.list.filter((w) => !(w.result?.distanceKm > 0)).length,
    lastKm: kmOf(lastRuns)
  }
}
