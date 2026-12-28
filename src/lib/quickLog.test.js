// Painel da atleta, fase 6: registro rápido (3 toques), esforço 0–10, origem e sem duplicar com o relógio.
import { describe, expect, it } from 'vitest'
import { effortLabel, effortSummary, plannedMinutes, plannedOn, quickDone } from './quickLog.js'
import { isManualDone, normalizeWorkout, originOf } from './workout.js'
import { freeWorkout, matchActivity, resultFrom } from './activityMatch.js'
import { activityLoad } from './load.js'

const TODAY = '2026-12-28'
const plan = (id, date, o = {}) => ({ ...normalizeWorkout({ name: 'Rodagem', date, sport: 'corrida', items: [{ type: 'corrida', duration: { kind: 'time', value: 2400 } }] }), id, ...o })
const act = (o = {}) => ({ startTime: `${TODAY}T10:00:00-03:00`, distanceKm: 6.1, elapsedSec: 2350, fileName: 'a.fit', garminId: '123', sport: 'running', ...o })

describe('esforço de 0 a 10', () => {
  it('0 é guardado; vazio continua vazio (não vira 0); fora da escala é descartado', () => {
    expect(normalizeWorkout({ name: 'x', result: { effort: 0 } }).result.effort).toBe(0)
    expect(normalizeWorkout({ name: 'x', result: { effort: null } }).result.effort).toBe(null)
    expect(normalizeWorkout({ name: 'x', result: { effort: '' } }).result.effort).toBe(null)
    expect(normalizeWorkout({ name: 'x', result: { effort: 11 } }).result.effort).toBe(null)
    expect(normalizeWorkout({ name: 'x', result: { effort: 7 } }).result.effort).toBe(7)
    expect(effortLabel(0)).toBe('nada')
    expect(effortLabel(10)).toBe('máximo')
    // carga: esforço 0 dá 0 (antes contava como sem esforço)
    expect(activityLoad({ ...plan('a', TODAY), status: 'feito', result: { elapsedSec: 1800, effort: 0 } })).toBe(0)
  })
})

describe('registro rápido', () => {
  it('modalidade + minutos + esforço: treino feito, origem manual', () => {
    const w = normalizeWorkout(quickDone({ sport: 'academia', date: TODAY, min: 45, effort: 6 }))
    expect(w).toMatchObject({ status: 'feito', sport: 'academia', date: TODAY, origin: 'manual', plannedMin: 45 })
    expect(w.result).toMatchObject({ elapsedSec: 2700, effort: 6 })
    expect(originOf(w)).toBe('manual')
  })
  it('o planejado do dia: marca esse como feito (não cria outro)', () => {
    const p = plan('p1', TODAY, { status: 'planejado' })
    expect(plannedOn([p, plan('p2', '2026-12-27', { status: 'planejado' })], TODAY).map((w) => w.id)).toEqual(['p1'])
    expect(plannedMinutes(p)).toBe(40)
    const w = quickDone({ workout: p, date: TODAY, min: 40, effort: 4 })
    expect(w).toMatchObject({ id: 'p1', status: 'feito', origin: 'manual', result: { elapsedSec: 2400, effort: 4 } })
  })
})

describe('origem e sem duplicar', () => {
  it('atividade do relógio completa o registro manual do mesmo dia e modalidade, mantendo o esforço', () => {
    const manual = { ...normalizeWorkout(quickDone({ sport: 'corrida', date: TODAY, min: 40, effort: 5 })), id: 'm1' }
    expect(isManualDone(manual)).toBe(true)
    const m = matchActivity([manual], TODAY, 'corrida')
    expect(m.auto?.id).toBe('m1')
    const done = normalizeWorkout({ ...manual, status: 'feito', origin: 'relogio', result: resultFrom(act(), manual.result) })
    expect(done.result).toMatchObject({ distanceKm: 6.1, elapsedSec: 2350, effort: 5, garminId: '123' })
    expect(originOf(done)).toBe('relogio')
    // já com dados do relógio: não recebe outra atividade
    expect(matchActivity([done], TODAY, 'corrida').auto).toBe(null)
    // outra modalidade ou outro dia: não junta
    expect(matchActivity([manual], TODAY, 'bike').auto).toBe(null)
    expect(matchActivity([manual], '2026-12-27', 'corrida').auto).toBe(null)
  })
  it('origem de cada treino feito', () => {
    expect(originOf(plan('a', TODAY, { status: 'planejado' }))).toBe(null)
    expect(originOf({ ...plan('a', TODAY), status: 'feito', result: { fileName: 'x.gpx' } })).toBe('arquivo')
    expect(normalizeWorkout(freeWorkout(act())).origin).toBe('relogio')
    expect(normalizeWorkout(freeWorkout(act({ garminId: null }))).origin).toBe('arquivo')
    expect(normalizeWorkout({ name: 'x', origin: 'hackeado' }).origin).toBe(null)
  })
})

describe('esforço: último, média de 7 dias, tendência e 28 dias', () => {
  const D = (id, date, effort) => ({ ...plan(id, date), status: 'feito', result: { elapsedSec: 1800, effort } })
  it('tendência pela média dos 7 dias × 7 anteriores; sem registro ≠ 0', () => {
    const ws = [D('a', '2026-12-16', 4), D('b', '2026-12-18', 4), D('c', '2026-12-23', 6), D('d', '2026-12-26', 7), D('e', '2026-12-27', 0), D('f', '2026-12-27', 3), { ...plan('g', '2026-12-28'), status: 'feito', result: { elapsedSec: 1000 } }]
    const e = effortSummary(ws, TODAY)
    expect(e.avg7).toBe(4) // (6 + 7 + 0 + 3) / 4
    expect(e.prev7).toBe(4)
    expect(e.trend).toBe('estavel')
    expect(e.n7).toBe(4)
    expect(e.days).toHaveLength(28)
    expect(e.days.at(-1)).toEqual({ date: TODAY, effort: null })
    expect(e.days.find((d) => d.date === '2026-12-27').effort).toBe(3)
    expect(e.days.find((d) => d.date === '2026-12-20').effort).toBe(null)
    expect(effortSummary([D('a', '2026-12-26', 8), D('b', '2026-12-18', 5)], TODAY).trend).toBe('subiu')
    expect(effortSummary([D('a', '2026-12-26', 8)], TODAY)).toMatchObject({ trend: null, last: { effort: 8, date: '2026-12-26' } })
    expect(effortSummary([], TODAY)).toMatchObject({ last: null, avg7: null, trend: null })
  })
})
