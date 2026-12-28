// Painel da atleta, fase 5: desempenho por modalidade (período, pace = tempo total ÷ distância total, carga, zonas).
import { describe, expect, it } from 'vitest'
import { doneActivities, modalitiesWithData, performance } from './performance.js'
import { chartSpec } from '../components/PerfChart.jsx'
import { normalizeRace } from './model.js'
import { normalizeWorkout } from './workout.js'

const TODAY = '2026-12-28' // segunda
const hist = (z) => { const h = new Array(32).fill(0); h[z] = 600; return h }
const run = (id, date, km, sec, o = {}) => ({ ...normalizeWorkout({ name: 'Rodagem', date, sport: 'corrida', items: [] }), id, status: 'feito', result: { distanceKm: km, elapsedSec: sec, ...(o.hist ? { hrHist: o.hist } : {}) }, ...(o.raceId ? { raceId: o.raceId } : {}) })
const gym = (id, date, sets) => ({ ...normalizeWorkout({ name: 'Academia', date, sport: 'academia', plannedMin: 50 }), id, status: 'feito', result: { elapsedSec: 3000, sets } })
const race = normalizeRace({ id: 'r', name: 'Prova Exemplo', status: 'concluida', state: 'SP', date: '2026-12-13', distanceKm: 10, result: { isOfficial: true, officialDistanceKm: 10, netTime: 3000 } })

describe('desempenho por modalidade', () => {
  it('pace médio = tempo total ÷ distância total (não a média dos paces), só com tempo e distância', () => {
    const acts = doneActivities([run('a', '2026-12-22', 10, 3000), run('b', '2026-12-24', 2, 900), { ...run('c', '2026-12-26', 5, null), result: { distanceKm: 5 } }], [], TODAY)
    const p = performance(acts, TODAY, 4, 'corrida')
    // (3000 + 900) / 12 = 325 s/km; a média dos paces daria (300 + 450) / 2 = 375
    expect(p.totals).toMatchObject({ sessions: 3, km: 17, sec: 3900, pace: 325, paceKm: 12, untimed: 1 })
    expect(p.weeks).toHaveLength(4)
    expect(p.weeks.at(-2)).toMatchObject({ start: '2026-12-21', sessions: 3, km: 17, pace: 325 })
  })
  it('período: só as últimas N semanas (a atual incluída); prova conta como corrida, sem duplicar a ligada', () => {
    const acts = doneActivities([run('a', '2026-10-01', 8, 2400), run('l', '2026-12-13', 10, 3010, { raceId: 'r' })], [race], TODAY)
    expect(performance(acts, TODAY, 4).totals.sessions).toBe(1)
    expect(performance(acts, TODAY, 12)).toMatchObject({ from: '2026-10-12', totals: { sessions: 1, km: 10 } })
    expect(performance(acts, TODAY, 24).totals).toMatchObject({ sessions: 2, km: 18 })
    const solo = doneActivities([], [race], TODAY)
    expect(performance(solo, TODAY, 4).totals).toMatchObject({ sessions: 1, km: 10, sec: 3000, pace: 300 })
  })
  it('semana sem registro fica null (não 0); sem nada no período, sessões 0', () => {
    const acts = doneActivities([run('a', '2026-12-22', 6, 1800)], [], TODAY)
    const p = performance(acts, TODAY, 4)
    expect(p.weeks[0]).toMatchObject({ sessions: 0, km: null, sec: null, pace: null })
    expect(chartSpec(p.weeks, 'corrida').bar.data).toEqual([null, null, 6, null])
    expect(performance(acts, TODAY, 4, 'academia').totals.sessions).toBe(0)
  })
  it('musculação: sessões, volume (kg × rep.) e carga por exercício no período', () => {
    const s1 = [{ cat: 28, reps: 10, kg: 40, sec: 40 }, { cat: 28, reps: 10, kg: 40, sec: 40 }]
    const s2 = [{ cat: 28, reps: 8, kg: 50, sec: 40 }]
    const acts = doneActivities([gym('g1', '2026-12-08', s1), gym('g2', '2026-12-22', s2), { ...gym('g3', '2026-12-24', []), result: { elapsedSec: 2000 } }], [], TODAY)
    const p = performance(acts, TODAY, 4, 'academia')
    expect(p.totals).toMatchObject({ sessions: 3, volume: 1200, sec: 8000 })
    expect(p.exercises[0]).toMatchObject({ sessions: 2, firstKg: 40, lastKg: 50 })
    expect(modalitiesWithData(acts).map((m) => m.id)).toEqual(['academia'])
  })
  it('zonas de FC somadas só da modalidade filtrada', () => {
    const acts = doneActivities([run('a', '2026-12-22', 6, 1800, { hist: hist(20) }), run('b', '2026-12-23', 6, 1800, { hist: hist(20) }), { ...gym('g', '2026-12-23', []), result: { elapsedSec: 3000, hrHist: hist(5) } }], [], TODAY)
    const p = performance(acts, TODAY, 4, 'corrida')
    expect(p.histCount).toBe(2)
    expect(p.hist[20]).toBe(1200)
    expect(p.hist[5]).toBe(0)
    expect(performance(acts, TODAY, 4, 'academia').histCount).toBe(1)
  })
})
