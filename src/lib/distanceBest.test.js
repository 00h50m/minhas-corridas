// Melhor tempo por distância (oficial ou trecho dentro de prova maior), meta de tempo e evolução.
import { describe, expect, it } from 'vitest'
import { evolutionAt, newBests, raceAt, standardBests, timelineAt } from './distanceBest.js'
import { goalProgress } from './goals.js'
import { normalizeRace } from './model.js'

const splits = (arr) => arr.map((sec, i) => ({ km: i + 1, sec }))
const R = (o) => normalizeRace({ status: 'concluida', state: 'SP', ...o, id: o.id ?? o.name })
const eco = R({ id: 'eco', name: 'Circuito Eco XII', date: '2026-11-08', distanceKm: 5, result: { isOfficial: true, officialDistanceKm: 5, netTime: 2267 } })
const blue = R({ id: 'blue', name: 'Blue Run', date: '2026-11-22', distanceKm: 5, result: { isOfficial: true, officialDistanceKm: 5, netTime: 2397, watch: { source: 'gpx', distanceKm: 5.267, elapsedSec: 2397, splits: splits([482, 446, 446, 475]), best: [{ km: 3, sec: 1336, from: 1 }, { km: 5, sec: 2296, from: 0 }] } } })
const night = R({ id: 'night', name: "Women's Night Run", date: '2026-12-12', distanceKm: 5.46, result: { isOfficial: true, officialDistanceKm: 5.46, netTime: 2392, watch: { source: 'fit', distanceKm: 5.462, elapsedSec: 2404, splits: splits([454, 453, 438, 445, 441]), best: [{ km: 1, sec: 438, from: 2 }, { km: 3, sec: 1310, from: 2 }, { km: 5, sec: 2209, from: 0.3 }] } } })
const antiga = R({ id: 'ant', name: 'Prova antiga', date: '2026-10-04', distanceKm: 6, result: { isOfficial: true, officialDistanceKm: 6, netTime: 2900, watch: { source: 'gpx', distanceKm: 6.08, elapsedSec: 2920, splits: splits([470, 468, 466, 470, 472, 474]) } } })
const races = [eco, blue, night, antiga]

describe('tempo na distância', () => {
  it('prova da mesma distância usa o oficial; prova maior usa o trecho (relógio, estimado ou informado)', () => {
    expect(raceAt(eco, 5)).toMatchObject({ sec: 2267, source: 'oficial' })
    // “5 km” que deu 5,27 no relógio: o oficial inclui os metros a mais; vale o trecho de 5 km
    expect(raceAt(blue, 5)).toMatchObject({ sec: 2296, source: 'relogio', longCourse: true, measuredKm: 5.267 })
    // percurso certo (menos de 150 m a mais): vale o oficial
    const certo = R({ id: 'c', name: 'C', date: '2026-12-01', distanceKm: 5, result: { isOfficial: true, officialDistanceKm: 5, netTime: 2300, watch: { source: 'fit', distanceKm: 5.08, elapsedSec: 2300, splits: [], best: [{ km: 5, sec: 2270, from: 0 }] } } })
    expect(raceAt(certo, 5)).toMatchObject({ sec: 2300, source: 'oficial' })
    // a Women's cadastrada como 5 km oficiais, 5,46 no relógio, só com as parciais (importada antes): ≈ 37:11
    const women = R({ id: 'w', name: "Women's", date: '2026-12-12', distanceKm: 5, result: { isOfficial: true, officialDistanceKm: 5, netTime: 2392, watchDistanceKm: 5.46, watch: { source: 'gpx', distanceKm: 5.462, elapsedSec: 2404, splits: splits([454, 453, 438, 445, 441]) } } })
    expect(raceAt(women, 5)).toMatchObject({ sec: 2231, source: 'estimado', longCourse: true })
    expect(raceAt({ ...women, result: { ...women.result, bestSplit: { km: 5, sec: 2209 } } }, 5)).toMatchObject({ sec: 2209, source: 'informado' })
    expect(raceAt(night, 5)).toMatchObject({ sec: 2209, source: 'relogio', raceKm: 5.46 })
    expect(raceAt(antiga, 5)).toMatchObject({ sec: 2346, source: 'estimado', approx: true })
    const manual = R({ id: 'm', name: 'M', date: '2026-12-20', distanceKm: 7, result: { isOfficial: true, officialDistanceKm: 7, netTime: 3300, bestSplit: { km: 5, sec: 2250 } } })
    expect(raceAt(manual, 5)).toMatchObject({ sec: 2250, source: 'informado' })
    expect(raceAt(eco, 10)).toBeNull()
  })
  it('linha do tempo marca cada novo melhor', () => {
    const tl = timelineAt(races, 5)
    expect(tl.map((x) => [x.race.id, x.sec, x.pr])).toEqual([['ant', 2346, true], ['eco', 2267, true], ['blue', 2296, false], ['night', 2209, true]])
    expect(tl.at(-1).gain).toBe(58)
  })
  it('recordes: melhor 5 km de qualquer origem, com o oficial ao lado', () => {
    const b = standardBests(races).find((x) => x.km === 5)
    expect(b.best).toMatchObject({ sec: 2209, source: 'relogio' })
    expect(b.best.race.id).toBe('night')
    expect(b.official).toMatchObject({ sec: 2267 })
    expect(b.official.race.id).toBe('eco')
    // Só provas oficiais da distância (sem trechos): os recordes oficiais já bastam
    expect(standardBests([eco])).toEqual([])
  })
  it('aviso ao salvar: novo melhor em cada distância', () => {
    const nb = newBests(night, races)
    expect(nb.map((x) => [x.km, x.sec, x.prev.sec])).toEqual([[1, 438, 466], [3, 1310, 1336], [5, 2209, 2267]])
    expect(newBests(blue, races).find((x) => x.km === 5)).toBeUndefined()
  })
  it('evolução das provas escolhidas: em ordem de data, diferença para a anterior e da primeira para a última', () => {
    const ev = evolutionAt([night, eco, blue], 5)
    expect(ev.rows.map((r) => [r.race.id, r.sec, r.diff])).toEqual([['eco', 2267, null], ['blue', 2296, 29], ['night', 2209, -87]])
    expect(ev.gain).toBe(58)
    expect(ev.best.race.id).toBe('night')
    expect(evolutionAt([eco, antiga], 5).approx).toBe(true)
  })
})

describe('meta de tempo contando o trecho', () => {
  const g = { id: 'g', type: 'tempo', distanceKm: 5, targetValue: 2220, status: 'andamento', startDate: null, deadline: null }
  it('o trecho dentro da prova maior bate a meta (por padrão)', () => {
    const p = goalProgress(g, races, '2026-12-14')
    expect(p.achieved).toBe(true)
    expect(p.label).toBe('Melhor: 36:49 (pelo relógio)')
    expect(p.detail).toContain("dentro de Women's Night Run (5,46 km, 12/12/2026)")
    expect(p.note).toContain('37:47')
  })
  it('desligado no objetivo: só o oficial conta', () => {
    const p = goalProgress({ ...g, countSplits: false }, races, '2026-12-14')
    expect(p.achieved).toBe(false)
    expect(p.label).toBe('Melhor: 37:47')
  })
  it('estimado pelas parciais aparece com ≈', () => {
    const p = goalProgress({ ...g, targetValue: 2300 }, [antiga], '2026-12-14')
    expect(p.label).toBe('Melhor: ≈ 39:06 (estimado pelas parciais)')
  })
})
