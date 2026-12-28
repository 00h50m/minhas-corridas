// Painel da atleta: dados de cada bloco, calculados só a partir dos registros (nada inventado).
// Os limites das estimativas ficam em estimates.js.
import { addDaysISO, daysBetween } from './dates.js'
import { distanceKey, nextConfirmed } from './stats.js'
import { activeGoals } from './goals.js'
import { predictTime } from './predict.js'
import { isRun } from './workout.js'
import { gymDurationSec } from './gymSession.js'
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

// ---------- Constância: mapa do ano, sequência de semanas e últimas atividades ----------

/** Tempo registrado (s) de uma atividade feita: relógio, academia cronometrada ou tempo da prova. null sem registro. */
const realSec = (w) => (w.result?.elapsedSec > 0 ? w.result.elapsedSec : gymDurationSec(w.gymLog))

/**
 * Dias com atividade feita: Map data → { sec, count, sports: Set, untimed }.
 * Treinos feitos e provas concluídas; a prova não soma de novo se um treino do dia já está ligado a ela.
 */
export function activityDays(workouts = [], races = []) {
  const map = new Map()
  const at = (d) => map.get(d) ?? (map.set(d, { sec: 0, count: 0, sports: new Set(), untimed: 0 }), map.get(d))
  const linked = new Set()
  for (const w of workouts) {
    if (w.status !== 'feito' || !w.date) continue
    const d = at(w.date)
    const sec = realSec(w)
    d.count++
    d.sports.add(w.sport ?? 'corrida')
    if (sec > 0) d.sec += sec
    else d.untimed++
    if (w.raceId) linked.add(w.raceId)
  }
  for (const r of races) {
    if (r.status !== 'concluida' || !r.date || linked.has(r.id)) continue
    const d = at(r.date)
    d.count++
    d.sports.add('prova')
    if (r.result?.netTime > 0) d.sec += r.result.netTime
    else d.untimed++
  }
  return map
}

/** Intensidade da célula pelo tempo do dia: 1 (até 29 min ou sem tempo), 2 (30–59), 3 (60–89), 4 (90+). */
export const dayLevel = (d) => (!d || !d.count ? 0 : d.sec >= 5400 ? 4 : d.sec >= 3600 ? 3 : d.sec >= 1800 ? 2 : 1)

/**
 * Mapa do ano: colunas de semanas (segunda a domingo) com { date, level, inYear, future }.
 * { year, weeks, activeDays, activeWeeks, sec }
 */
export function yearMap(days, year, today) {
  const first = `${year}-01-01`
  const last = `${year}-12-31`
  const weeks = []
  for (let st = weekStart(first); st <= last; st = addDaysISO(st, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => {
      const date = addDaysISO(st, i)
      const d = days.get(date)
      return { date, level: dayLevel(d), count: d?.count ?? 0, inYear: date >= first && date <= last, future: date > today }
    }))
  }
  const inYear = [...days.entries()].filter(([d]) => d >= first && d <= last && d <= today)
  return {
    year,
    weeks,
    activeDays: inYear.length,
    activeWeeks: new Set(inYear.map(([d]) => weekStart(d))).size,
    sec: inYear.reduce((a, [, d]) => a + d.sec, 0)
  }
}

/**
 * Semanas seguidas com pelo menos uma atividade feita. A semana atual conta se já teve atividade;
 * se ainda não teve, a sequência vem até a semana passada (a semana não acabou).
 * { current, best, thisWeek }
 */
export function activeWeekStreak(days, today) {
  const weeks = new Set([...days.keys()].filter((d) => d <= today).map(weekStart))
  const cur = weekStart(today)
  const thisWeek = weeks.has(cur)
  let current = 0
  for (let st = thisWeek ? cur : addDaysISO(cur, -7); weeks.has(st); st = addDaysISO(st, -7)) current++
  let best = 0
  for (const st of weeks) {
    if (weeks.has(addDaysISO(st, -7))) continue // começo de uma sequência
    let n = 0
    for (let x = st; weeks.has(x); x = addDaysISO(x, 7)) n++
    best = Math.max(best, n)
  }
  return { current, best, thisWeek }
}

/** Últimas atividades feitas (treinos e provas concluídas), mais recentes primeiro. */
export function recentActivities(workouts = [], races = [], today, n = 5) {
  const linked = new Set(workouts.filter((w) => w.status === 'feito' && w.raceId).map((w) => w.raceId))
  const items = [
    ...workouts.filter((w) => w.status === 'feito' && w.date && w.date <= today).map((w) => ({ kind: 'treino', id: w.id, date: w.date, name: w.name, sport: w.sport ?? 'corrida', km: w.result?.distanceKm > 0 ? w.result.distanceKm : null, sec: realSec(w), fromWatch: !!(w.result?.garminId || w.result?.fileName), link: `/treinos/${w.id}` })),
    ...races.filter((r) => r.status === 'concluida' && r.date && r.date <= today && !linked.has(r.id)).map((r) => ({ kind: 'prova', id: r.id, date: r.date, name: r.name, sport: 'prova', km: r.result?.officialDistanceKm ?? r.distanceKm ?? null, sec: r.result?.netTime ?? null, fromWatch: !!r.result?.watch, link: `/corridas/${r.id}` }))
  ]
  return items.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, n)
}
