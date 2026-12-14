import { describe, it, expect } from 'vitest'
import { bestEffortsFrom, bestEffortsFromSplits, effortsOf, effortComparison } from './bestEfforts.js'

// Pontos a cada 10 m. paceFn(km) devolve s/km do km em curso (km inteiro = 0..n).
function pts(totalM, paceFn) {
  const out = []
  let t = Date.parse('2026-12-12T22:00:00Z')
  for (let d = 0; d <= totalM; d += 10) {
    out.push({ d, t })
    t += (paceFn(Math.floor(d / 1000)) * 10) // 10 m
  }
  return out
}

describe('bestEffortsFrom', () => {
  it('prova de 5,46 km: o 5 km mais rápido é o começo (37:11) e o tempo do resto não entra', () => {
    const paces = [454, 453, 438, 445, 441, 400] // s/km dos km 0..5 (o último trecho de 462 m é bem mais lento, como no relógio)
    const p = pts(5460, (k) => paces[k] ?? 400)
    const e = bestEffortsFrom(p)
    const cinco = e.find((x) => x.km === 5)
    expect(cinco).toBeTruthy()
    // 454+453+438+445+441 = 2231 s = 37:11 — ou menos, se a janela deslizar para um trecho mais rápido
    expect(cinco.sec).toBeLessThanOrEqual(2231)
    expect(cinco.sec).toBeGreaterThan(2150)
    expect(e.find((x) => x.km === 1).sec).toBeGreaterThan(380)
    expect(e.find((x) => x.km === 10)).toBeUndefined() // não cabe na atividade
  })

  it('acha o trecho rápido no meio da atividade e informa onde ele começa', () => {
    const p = pts(10000, (k) => (k >= 3 && k < 6 ? 300 : 360))
    const tres = bestEffortsFrom(p).find((x) => x.km === 3)
    expect(tres.sec).toBe(900) // 3 km a 5:00/km
    expect(tres.from).toBeCloseTo(3, 1)
  })

  it('ignora pontos sem tempo ou distância e devolve vazio com poucos dados', () => {
    expect(bestEffortsFrom([])).toEqual([])
    expect(bestEffortsFrom([{ d: 0, t: 0 }])).toEqual([])
    expect(bestEffortsFrom([{ d: 0, t: NaN }, { d: 1000, t: 1 }])).toEqual([])
  })

  it('tolera distância que diminui (GPS ruidoso)', () => {
    const p = pts(3200, () => 360)
    p[40] = { ...p[40], d: p[40].d - 25 }
    expect(() => bestEffortsFrom(p)).not.toThrow()
    expect(bestEffortsFrom(p).find((x) => x.km === 3).sec).toBeGreaterThan(1000)
  })
})

describe('bestEffortsFromSplits (estimativa para provas já importadas)', () => {
  const splits = [454, 453, 438, 445, 441].map((sec, i) => ({ km: i + 1, sec })).concat([{ km: 5.462, sec: 173, partial: 462 }])
  it('soma as parciais inteiras: 5 km = 37:11 e marca como estimado', () => {
    const e = bestEffortsFromSplits(splits)
    expect(e.find((x) => x.km === 5)).toMatchObject({ sec: 2231, approx: true })
    expect(e.find((x) => x.km === 3).sec).toBe(438 + 445 + 441 > 454 + 453 + 438 ? 454 + 453 + 438 : 438 + 445 + 441)
    expect(e.find((x) => x.km === 10)).toBeUndefined()
  })
  it('effortsOf prefere os trechos exatos guardados e cai nas parciais', () => {
    expect(effortsOf({ best: [{ km: 5, sec: 2200, from: 0.1 }], splits })[0].sec).toBe(2200)
    expect(effortsOf({ splits }).find((x) => x.km === 5).approx).toBe(true)
    expect(effortsOf(null)).toEqual([])
  })
})

describe('effortComparison', () => {
  const prova = (id, nome, data, km, net, watch, oficial = true) => ({ id, name: nome, date: data, status: 'concluida', result: { isOfficial: oficial, officialDistanceKm: km, netTime: net, watch } })
  const watchProva = { distanceKm: 5.462, elapsedSec: 2404, splits: [454, 453, 438, 445, 441].map((sec, i) => ({ km: i + 1, sec })) }
  const races = [
    prova('a', 'Circuito Mais Mulher', '2026-10-01', 5, 2267), // 37:47 oficial
    prova('b', 'Night Run', '2026-12-12', 5, 2392, watchProva) // 39:52 oficial, mas 37:11 no relógio
  ]

  it('o 5 km de dentro da prova supera o recorde oficial (37:47) mesmo com tempo oficial pior', () => {
    const c = effortComparison(watchProva, { races, selfRaceId: 'b' }).find((x) => x.km === 5)
    expect(c.pr).toBe(true)
    expect(c.prev).toMatchObject({ sec: 2267, kind: 'oficial', name: 'Circuito Mais Mulher' })
    expect(c.prev.sec - c.sec).toBe(36)
  })

  it('não é recorde quando já existe tempo melhor e não compara a atividade consigo mesma', () => {
    const melhor = [...races, prova('c', 'Outra', '2026-11-01', 5, 2100)]
    expect(effortComparison(watchProva, { races: melhor, selfRaceId: 'b' }).find((x) => x.km === 5).pr).toBe(false)
    const c = effortComparison(watchProva, { races: [races[1]], selfRaceId: 'b' }).find((x) => x.km === 5)
    expect(c.first).toBe(true)
    expect(c.pr).toBe(false) // primeiro registro: referência, não recorde
  })

  it('registro pessoal (não oficial) não vale como recorde anterior oficial, mas o relógio vale', () => {
    const pessoal = [prova('p', 'Treino em prova', '2026-09-01', 5, 2000, null, false)]
    expect(effortComparison(watchProva, { races: pessoal }).find((x) => x.km === 5).first).toBe(true)
  })

  it('usa treinos de corrida (parciais) e ignora caminhada e treino planejado', () => {
    const treino = (sport, status, sec) => ({ id: sport + status, name: 'Rodagem', date: '2026-11-10', sport, status, result: { splits: [sec, sec, sec, sec, sec].map((s, i) => ({ km: i + 1, sec: s })) } })
    const ok = effortComparison(watchProva, { workouts: [treino('corrida', 'feito', 420)] }).find((x) => x.km === 5)
    expect(ok.prev).toMatchObject({ sec: 2100, kind: 'relogio', name: 'Rodagem' })
    expect(ok.pr).toBe(false)
    const nada = effortComparison(watchProva, { workouts: [treino('caminhada', 'feito', 300), treino('corrida', 'planejado', 300)] }).find((x) => x.km === 5)
    expect(nada.first).toBe(true)
  })
})

import { analyzeRace } from './analysis.js'
describe('análise da prova com recorde dentro do percurso', () => {
  const watch = { distanceKm: 5.462, elapsedSec: 2404, splits: [454, 453, 438, 445, 441].map((sec, i) => ({ km: i + 1, sec })), best: [{ km: 5, sec: 2231, from: 0 }, { km: 3, sec: 1330, from: 0 }] }
  const mk = (id, name, date, net, w) => ({ id, name, date, status: 'concluida', result: { isOfficial: true, officialDistanceKm: 5, netTime: net, watchDistanceKm: w ? 5.462 : null, watch: w } })
  const races = [mk('a', 'Circuito Mais Mulher', '2026-10-01', 2267, null), mk('b', 'Night Run', '2026-12-12', 2392, watch)]
  it('avisa o recorde do 5 km pelo relógio e explica por que o oficial não mudou', () => {
    const a = analyzeRace(races[1], races, [])
    const item = a.items.find((i) => /dentro da prova/.test(i.title))
    expect(item).toBeTruthy()
    expect(item.tone).toBe('ok')
    expect(item.title).toMatch(/5 km/)
    expect(item.text).toMatch(/37:11/)
    expect(item.text).toMatch(/37:47/)
    expect(item.text).toMatch(/oficial/)
  })
  it('sem recorde dentro do percurso, não acrescenta o aviso', () => {
    const lenta = { ...watch, best: [{ km: 5, sec: 2500, from: 0 }, { km: 3, sec: 1500, from: 0 }], splits: [500, 500, 500, 500, 500].map((sec, i) => ({ km: i + 1, sec })) }
    const a = analyzeRace({ ...races[1], result: { ...races[1].result, watch: lenta } }, races, [])
    expect(a.items.some((i) => /dentro da prova/.test(i.title))).toBe(false)
  })
})

describe('melhor trecho informado à mão (sem arquivo do relógio)', async () => {
  const { effortsOfResult, resultEffortComparison } = await import('./bestEfforts.js')
  const { analyzeRace } = await import('./analysis.js')
  const prova = (id, name, date, net, extra = {}) => ({ id, name, date, status: 'concluida', distanceKm: 5, result: { isOfficial: true, officialDistanceKm: 5, netTime: net, watch: null, ...extra } })
  const antiga = prova('a', 'Eco XII', '2026-11-08', 2267)
  const night = { ...prova('b', 'Night Run', '2026-12-12', 2392, { officialDistanceKm: 5.46, bestSplit: { km: 5, sec: 2231 } }), distanceKm: 5.46 }
  it('vira um trecho “informado” e bate o recorde oficial', () => {
    expect(effortsOfResult(night.result)).toEqual([{ km: 5, sec: 2231, from: null, manual: true }])
    const [e] = resultEffortComparison(night.result, { races: [antiga, night], selfRaceId: 'b' })
    expect(e).toMatchObject({ km: 5, sec: 2231, pr: true, manual: true })
    expect(e.prev).toMatchObject({ sec: 2267, kind: 'oficial' })
  })
  it('entra na análise da prova e passa a contar como recorde para as próximas', () => {
    const a = analyzeRace(night, [antiga, night], [], [])
    expect(a.items.some((i) => /Recorde nos 5 km dentro da prova/.test(i.title))).toBe(true)
    const nova = prova('c', 'Outra', '2026-12-20', 2250)
    const [e] = resultEffortComparison({ ...nova.result, bestSplit: { km: 5, sec: 2245 } }, { races: [antiga, night, nova], selfRaceId: 'c' })
    expect(e.prev).toMatchObject({ sec: 2231, name: 'Night Run' })
    expect(e.pr).toBe(false)
  })
  it('o valor exato do arquivo do relógio prevalece; a estimativa pelas parciais não', () => {
    const exato = { bestSplit: { km: 5, sec: 2300 }, watch: { best: [{ km: 5, sec: 2231, from: 0 }] } }
    expect(effortsOfResult(exato)).toEqual([{ km: 5, sec: 2231, from: 0 }])
    const parciais = { bestSplit: { km: 5, sec: 2220 }, watch: { splits: [454, 453, 438, 445, 441].map((sec, i) => ({ km: i + 1, sec })) } }
    expect(effortsOfResult(parciais).find((e) => e.km === 5)).toMatchObject({ sec: 2220, manual: true })
    expect(effortsOfResult({ bestSplit: { km: 4, sec: 100 } })).toEqual([])
  })
})
