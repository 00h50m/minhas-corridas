// Painel da atleta, fase 1: próxima prova e "no rumo" (ritmo pelas provas × meta; treinos feitos × planejados).
import { describe, expect, it } from 'vitest'
import { activeWeekStreak, activityDays, dayLevel, nextRacePanel, raceTarget, recentActivities, runVolume, weekPanel, yearMap } from './painel.js'
import { combineLevels, levelOf, ON_TRACK } from './estimates.js'
import { normalizeRace } from './model.js'
import { normalizeWorkout } from './workout.js'

const TODAY = '2026-12-28'
const R = (o) => normalizeRace({ state: 'SP', ...o, id: o.id ?? o.name })
const done5k = R({ id: 'd1', name: 'Prova Exemplo A', status: 'concluida', date: '2026-11-08', distanceKm: 5, result: { isOfficial: true, officialDistanceKm: 5, netTime: 1500 } })
const next = (o = {}) => R({ id: 'n1', name: 'Prova Exemplo B', status: 'inscrita', date: '2027-01-25', distanceKm: 5, ...o })
const W = (date, status, km = 6) => ({ ...normalizeWorkout({ name: 'Rodagem', date, sport: 'corrida', items: [{ type: 'corrida', duration: { kind: 'time', value: 1800 } }] }), id: `${date}-${status}`, status, ...(status === 'feito' ? { result: { distanceKm: km, elapsedSec: 1800 } } : {}) })

describe('limites das estimativas', () => {
  it('nível por razão e combinação dos sinais', () => {
    expect(levelOf(0.98, ON_TRACK.pace, false)).toBe('ok')
    expect(levelOf(1.02, ON_TRACK.pace, false)).toBe('perto')
    expect(levelOf(1.05, ON_TRACK.pace, false)).toBe('atencao')
    expect(levelOf(0.8, ON_TRACK.volume)).toBe('ok')
    expect(levelOf(0.6, ON_TRACK.volume)).toBe('perto')
    expect(levelOf(0.5, ON_TRACK.volume)).toBe('atencao')
    expect(levelOf(null, ON_TRACK.volume)).toBe(null)
    expect(combineLevels(['ok', 'ok'])).toBe('ok')
    expect(combineLevels(['ok', 'perto'])).toBe('perto')
    expect(combineLevels(['perto', 'atencao'])).toBe('atencao')
    expect(combineLevels([null, 'ok'])).toBe('ok')
    expect(combineLevels([null, undefined])).toBe(null)
  })
})

describe('próxima prova no Painel', () => {
  it('sem prova inscrita pela frente: nada (estado vazio)', () => {
    expect(nextRacePanel({ races: [done5k], today: TODAY })).toBe(null)
    expect(nextRacePanel({ races: [next({ status: 'interesse' })], today: TODAY })).toBe(null)
  })

  it('dias, distância e meta; ritmo previsto pelas provas × meta', () => {
    const p = nextRacePanel({ races: [done5k, next({ targetTime: 1530 })], today: TODAY })
    expect(p.days).toBe(28)
    expect(p.km).toBe(5)
    expect(p.target).toEqual({ sec: 1530, from: 'prova' })
    expect(p.pace).toMatchObject({ level: 'ok', estimate: 1500, target: 1530, diff: -30 })
    const longe = nextRacePanel({ races: [done5k, next({ targetTime: 1400 })], today: TODAY })
    expect(longe.pace.level).toBe('atencao')
  })

  it('sem meta: usa objetivo de tempo ativo na mesma distância; sem nenhum, não dá nível', () => {
    const g = { id: 'g', type: 'tempo', status: 'andamento', title: 'Sub 25', distanceKm: 5, targetValue: 1500 }
    expect(raceTarget(next(), [g])).toMatchObject({ sec: 1500, from: 'objetivo' })
    expect(raceTarget(next(), [{ ...g, distanceKm: 10 }])).toBe(null)
    expect(raceTarget(next(), [{ ...g, deadline: '2027-01-01' }])).toBe(null)
    const p = nextRacePanel({ races: [done5k, next()], today: TODAY })
    expect(p.pace.missing).toBe('sem-meta')
    expect(p.pace.prediction.estimate).toBe(1500)
    expect(p.level).toBe(null)
  })

  it('sem prova concluída para prever: sem nível de ritmo', () => {
    const p = nextRacePanel({ races: [next({ targetTime: 1500 })], today: TODAY })
    expect(p.pace.missing).toBe('sem-provas')
  })
})

describe('treinos feitos × planejados', () => {
  it('conta as últimas 4 semanas; hoje só entra se já foi feito; zero ≠ sem registro', () => {
    const ws = [W('2026-12-01', 'feito', 8), W('2026-12-10', 'feito'), W('2026-12-15', 'pulado'), W('2026-12-20', 'planejado'), W('2026-12-27', 'feito', 5.5), W(TODAY, 'planejado'), W('2026-11-20', 'feito')]
    const v = runVolume(ws, TODAY)
    expect(v).toMatchObject({ planned: 5, done: 3, skipped: 1, missed: 1, km: 19.5, kmCount: 3 })
    expect(v.ratio).toBeCloseTo(0.6)
    // nada planejado nem feito: sem registro (não é "0 de 0")
    const empty = runVolume([], TODAY)
    expect(empty.planned).toBe(0)
    expect(empty.ratio).toBe(null)
    const p = nextRacePanel({ races: [next()], workouts: [], today: TODAY })
    expect(p.volume.missing).toBe('sem-treinos')
    // planejou e não fez: é zero de verdade (atenção)
    const zero = nextRacePanel({ races: [next()], workouts: [W('2026-12-20', 'planejado')], today: TODAY })
    expect(zero.volume).toMatchObject({ planned: 1, done: 0, level: 'atencao' })
    expect(zero.level).toBe('atencao')
  })

  it('musculação não entra na conta de corridas', () => {
    const gym = { ...normalizeWorkout({ name: 'Academia', date: '2026-12-20', sport: 'academia', plannedMin: 50 }), id: 'gym', status: 'feito' }
    expect(runVolume([gym], TODAY).planned).toBe(0)
  })
})

describe('semana no Painel', () => {
  // semana de 28/12/2026 (segunda) a 03/01/2027
  const G = (id, date, status, o = {}) => ({ ...normalizeWorkout({ name: 'Academia', date, sport: 'academia', plannedMin: 50 }), id, status, ...o })
  it('planejado × feito, km de corrida e musculação (do app e do relógio)', () => {
    const ws = [
      W('2026-12-28', 'feito', 6.2), W('2026-12-30', 'planejado'), W('2026-12-31', 'pulado'),
      G('g1', '2026-12-28', 'feito'), G('g2', '2026-12-29', 'feito', { result: { garminId: 1, elapsedSec: 3000 } }), G('g3', '2027-01-02', 'planejado'),
      W('2026-12-22', 'feito', 8), W('2026-12-26', 'feito', 5)
    ]
    const w = weekPanel(ws, TODAY)
    expect(w).toMatchObject({ start: '2026-12-28', end: '2027-01-03', km: 6.2, kmMissing: 0, lastKm: 13 })
    expect(w.all).toMatchObject({ planned: 6, done: 3, skipped: 1 })
    expect(w.runs).toMatchObject({ planned: 3, done: 1 })
    expect(w.gym).toMatchObject({ planned: 3, done: 2 })
  })
  it('zero ≠ sem registro', () => {
    // nada na semana: sem registro (null), não zero
    expect(weekPanel([], TODAY)).toMatchObject({ km: null, lastKm: null, all: { planned: 0 }, gym: { planned: 0 } })
    // corrida planejada e ainda não feita: 0 km de verdade
    expect(weekPanel([W('2026-12-30', 'planejado')], TODAY).km).toBe(0)
    // corrida feita sem distância (sem relógio): sem número, contada à parte
    const semKm = { ...W('2026-12-28', 'feito'), result: { elapsedSec: 1800 } }
    expect(weekPanel([semKm], TODAY)).toMatchObject({ km: null, kmMissing: 1 })
  })
})

describe('constância', () => {
  const G = (id, date, o = {}) => ({ ...normalizeWorkout({ name: 'Academia', date, sport: 'academia', plannedMin: 50 }), id, status: 'feito', ...o })
  const race = R({ id: 'r1', name: 'Prova Exemplo D', status: 'concluida', date: '2026-12-13', distanceKm: 10, result: { isOfficial: true, officialDistanceKm: 10, netTime: 3300 } })
  it('dias com atividade: só feito, tempo registrado (sem inventar), prova sem contar duas vezes', () => {
    const linked = { ...W('2026-12-13', 'feito', 10), id: 'lk', raceId: 'r1', result: { distanceKm: 10, elapsedSec: 3310 } }
    const semTempo = G('g1', '2026-12-21') // academia sem cronômetro nem relógio: conta o dia, sem minutos
    const days = activityDays([W('2026-12-01', 'feito', 6), W('2026-12-02', 'planejado'), W('2026-12-03', 'pulado'), linked, semTempo], [race])
    expect([...days.keys()].sort()).toEqual(['2026-12-01', '2026-12-13', '2026-12-21'])
    expect(days.get('2026-12-13')).toMatchObject({ count: 1, sec: 3310 })
    expect(days.get('2026-12-21')).toMatchObject({ count: 1, sec: 0, untimed: 1 })
    expect(dayLevel(days.get('2026-12-21'))).toBe(1)
    expect(dayLevel(days.get('2026-12-01'))).toBe(2) // 30 min
    expect(dayLevel(days.get('2026-12-13'))).toBe(2)
    expect(dayLevel({ count: 1, sec: 3600 })).toBe(3)
    expect(dayLevel({ count: 2, sec: 5400 })).toBe(4)
    expect(dayLevel(undefined)).toBe(0)
    // prova sem treino ligado entra sozinha
    expect(activityDays([], [race]).get('2026-12-13')).toMatchObject({ count: 1, sec: 3300 })
  })
  it('mapa do ano: semanas de segunda a domingo, dias do ano e futuros marcados', () => {
    const days = activityDays([W('2026-01-01', 'feito', 5), W('2026-12-28', 'feito', 5), W('2025-12-31', 'feito', 5)], [])
    const m = yearMap(days, 2026, TODAY)
    expect(m.weeks[0][0].date).toBe('2025-12-29')
    expect(m.weeks[0][0].inYear).toBe(false)
    expect(m.weeks.at(-1).at(-1).date).toBe('2027-01-03')
    expect(m.weeks.every((w) => w.length === 7)).toBe(true)
    expect(m).toMatchObject({ activeDays: 2, activeWeeks: 2 })
    expect(m.weeks.flat().find((c) => c.date === '2026-12-30').future).toBe(true)
  })
  it('semanas seguidas com pelo menos um treino; a semana atual sem treino ainda não quebra', () => {
    const days = activityDays([W('2026-12-01', 'feito'), W('2026-12-09', 'feito'), W('2026-12-17', 'feito'), W('2026-12-25', 'feito'), W('2026-11-03', 'feito'), W('2026-11-10', 'feito')], [])
    expect(activeWeekStreak(days, TODAY)).toEqual({ current: 4, best: 4, thisWeek: false })
    days.set('2026-12-28', { count: 1, sec: 0, sports: new Set(), untimed: 1 })
    expect(activeWeekStreak(days, TODAY)).toMatchObject({ current: 5, thisWeek: true })
    // uma semana sem nada quebra
    const gap = activityDays([W('2026-12-01', 'feito'), W('2026-12-17', 'feito')], [])
    expect(activeWeekStreak(gap, TODAY)).toMatchObject({ current: 0, best: 1 })
    expect(activeWeekStreak(new Map(), TODAY)).toEqual({ current: 0, best: 0, thisWeek: false })
  })
  it('últimas atividades: feitas, mais recentes primeiro, com a origem', () => {
    const watch = { ...W('2026-12-26', 'feito', 7), id: 'wt', result: { distanceKm: 7, elapsedSec: 2400, garminId: 9 } }
    const list = recentActivities([W('2026-12-20', 'feito', 5), watch, W('2026-12-30', 'planejado')], [race], TODAY)
    expect(list.map((a) => a.date)).toEqual(['2026-12-26', '2026-12-20', '2026-12-13'])
    expect(list[0]).toMatchObject({ fromWatch: true, km: 7, sec: 2400 })
    expect(list[2]).toMatchObject({ kind: 'prova', km: 10, sec: 3300 })
  })
})
