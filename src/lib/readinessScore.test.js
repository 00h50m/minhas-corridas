// Painel da atleta, fase 9: prontidão 0 a 100 (100 menos os descontos de cada sinal, comparado com o seu normal).
import { describe, expect, it } from 'vitest'
import { readinessHistory, readinessScore } from './readinessScore.js'
import { addDaysISO } from './dates.js'

const TODAY = '2026-12-28'
const normal = () => {
  const days = {}
  for (let i = 1; i <= 28; i++) days[addDaysISO(TODAY, -i)] = { sleepSec: 7.5 * 3600, rhr: 52, hrv: 50, bbWake: 75 }
  return days
}
const part = (r, id) => r.parts.find((p) => p.id === id)

describe('prontidão 0 a 100', () => {
  it('dia no seu normal: 100, pronta, sem descontos', () => {
    const days = { ...normal(), [TODAY]: { sleepSec: 7.5 * 3600, rhr: 52, hrv: 50, bbWake: 75 } }
    const r = readinessScore({ days, date: TODAY })
    expect(r).toMatchObject({ score: 100, level: 'pronta', watchSignals: 4 })
    expect(r.parts.every((p) => p.pts === 0)).toBe(true)
    expect(part(r, 'sono').text).toBe('7h30, no seu normal')
  })
  it('cada sinal desconta pelo quanto foge do normal, com teto', () => {
    // dormiu 1h30 a menos (22,5 → 22), nota 55 (+5 → teto 25); HRV 10% abaixo de 95% da média; FC +4 (9); energia 50 (10)
    const days = { ...normal(), [TODAY]: { sleepSec: 6 * 3600, sleepScore: 55, rhr: 56, hrv: 42.75, bbWake: 50 } }
    const r = readinessScore({ days, date: TODAY })
    expect(part(r, 'sono')).toMatchObject({ pts: 25, max: 25 })
    expect(part(r, 'sono').text).toBe('6h00 (nota 55), 1h30 a menos que o seu normal (7h30)')
    expect(part(r, 'hrv').pts).toBe(10)
    expect(part(r, 'fcr').pts).toBe(9)
    expect(part(r, 'energia').pts).toBe(10)
    expect(r.score).toBe(46)
    expect(r.level).toBe('leve')
  })
  it('HRV: usa a faixa normal da Garmin quando vem; status baixo dá um desconto mínimo', () => {
    const days = { ...normal(), [TODAY]: { sleepSec: 7.5 * 3600, hrv: 44, hrvLow: 45, hrvHigh: 60, hrvStatus: 'low' } }
    const r = readinessScore({ days, date: TODAY })
    expect(part(r, 'hrv')).toMatchObject({ pts: 8, text: '44 ms (faixa normal 45–60 ms)' })
    expect(r.score).toBe(92)
    expect(r.level).toBe('pronta')
  })
  it('fadiga muscular e esforço dos 2 dias anteriores (app) também descontam', () => {
    const days = { ...normal(), [TODAY]: { sleepSec: 7.5 * 3600, rhr: 52 } }
    const workouts = [
      { id: 'a', name: 'Treino A', date: '2026-12-27', sport: 'academia', status: 'feito', exercises: [{ name: 'Agachamento', sets: 5 }, { name: 'Leg press', sets: 4 }, { name: 'Stiff', sets: 4 }], result: { effort: 8 } }
    ]
    const r = readinessScore({ days, workouts, date: TODAY })
    expect(r.app.hasData).toBe(true)
    expect(r.app.pts).toBeGreaterThanOrEqual(8 + 4)
    expect(r.app.text).toMatch(/maior esforço nos 2 dias anteriores 8\/10/)
    expect(r.score).toBe(100 - r.app.pts)
    // treino de hoje não conta para como você chega hoje
    expect(readinessScore({ days, workouts: [{ ...workouts[0], date: TODAY }], date: TODAY }).app.pts).toBe(0)
  })
  it('sem sinais suficientes do relógio no dia: sem número (não inventa)', () => {
    const r = readinessScore({ days: { ...normal(), [TODAY]: { rhr: 52 } }, date: TODAY })
    expect(r).toMatchObject({ score: null, level: null, watchSignals: 1 })
    expect(readinessScore({ days: {}, date: TODAY }).score).toBe(null)
    // sem normal (poucos dias): sono compara com 7 h; FC e HRV não descontam
    const fresh = readinessScore({ days: { [TODAY]: { sleepSec: 6 * 3600, rhr: 70, hrv: 20 } }, date: TODAY })
    expect(part(fresh, 'sono').pts).toBe(15)
    expect(part(fresh, 'fcr')).toMatchObject({ pts: 0, text: '70 bpm (sem normal para comparar ainda)' })
    expect(part(fresh, 'hrv').pts).toBe(0)
  })
  it('histórico de 28 dias e tendência de 7 dias', () => {
    const days = normal()
    days[TODAY] = { sleepSec: 7.5 * 3600, rhr: 52, hrv: 50, bbWake: 75 }
    for (let i = 0; i < 7; i++) days[addDaysISO(TODAY, -i)] = { sleepSec: 6 * 3600, rhr: 52, hrv: 50, bbWake: 75 }
    const h = readinessHistory({ days, today: TODAY })
    expect(h.history).toHaveLength(28)
    expect(h.today.score).toBeLessThan(100)
    expect(h.trend).toBe('caiu')
    expect(h.prev7).toBe(100)
  })
})
