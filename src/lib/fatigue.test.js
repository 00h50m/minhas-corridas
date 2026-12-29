// Painel da atleta, fase 7: fadiga muscular estimada (exercício → músculo, corrida nas pernas, recuperação).
import { describe, expect, it } from 'vitest'
import { MUSCLES, muscleFatigue, muscleLoad, musclesOf, stateCounts, stimuli, strengthSetsOf } from './fatigue.js'

const TODAY = '2026-12-28'
const NOW = new Date('2026-12-28T18:00:00').getTime() // 6 h depois do meio-dia
const gym = (id, date, exercises, o = {}) => ({ id, name: 'Treino A', date, sport: 'academia', status: 'feito', exercises, ...o })
const run = (id, date, sec, effort = null) => ({ id, name: 'Rodagem', date, sport: 'corrida', status: 'feito', result: { elapsedSec: sec, effort } })

describe('exercício → músculo', () => {
  it('pelo nome (mais específico primeiro) e pela categoria do relógio; desconhecido fica de fora', () => {
    expect(musclesOf({ name: 'Cadeira extensora' }).primary).toEqual(['quads'])
    expect(musclesOf({ name: 'Mesa flexora' }).primary).toEqual(['hamstrings'])
    expect(musclesOf({ name: 'Stiff com halteres' }).primary).toEqual(['hamstrings', 'glutes'])
    expect(musclesOf({ name: 'Crucifixo invertido' }).primary).toEqual(['rear-delts'])
    expect(musclesOf({ name: 'Crucifixo reto' }).primary).toEqual(['chest'])
    expect(musclesOf({ name: 'Rosca direta' }).primary).toEqual(['biceps'])
    expect(musclesOf({ name: 'Tríceps testa' }).primary).toEqual(['triceps'])
    expect(musclesOf({ name: 'Agachamento livre' })).toEqual({ primary: ['quads', 'glutes'], secondary: ['adductors', 'hamstrings'] })
    expect(musclesOf({ cat: 23 }).primary).toEqual(['back'])
    expect(musclesOf({ name: 'Exercício misterioso' })).toBe(null)
    expect(musclesOf({ name: 'Exercício misterioso', cat: 1 }).primary).toEqual(['calves'])
  })
  it('todos os músculos existem no modelo', () => {
    expect(MUSCLES).toHaveLength(17)
  })
})

describe('séries do treino', () => {
  it('anotadas no app > séries do relógio > ficha planejada', () => {
    const ex = [{ name: 'Supino reto', cat: 0, sets: 4 }, { name: 'Remada baixa', cat: 23, sets: 3 }]
    expect(strengthSetsOf(gym('a', TODAY, ex))).toEqual({ from: 'ficha', list: [{ name: 'Supino reto', cat: 0, sets: 4 }, { name: 'Remada baixa', cat: 23, sets: 3 }] })
    const logged = gym('b', TODAY, ex, { gymLog: { entries: [{ i: 0, n: 1, kg: 30, reps: 10 }, { i: 0, n: 2, kg: 30, reps: 10 }] } })
    expect(strengthSetsOf(logged)).toEqual({ from: 'anotado', list: [{ name: 'Supino reto', cat: 0, sets: 2 }] })
    const watch = gym('c', TODAY, [], { result: { sets: [{ cat: 28 }, { cat: 28 }, { cat: 31 }, { cat: 1 }] } })
    expect(strengthSetsOf(watch)).toEqual({ from: 'relogio', list: [{ name: null, cat: 28, sets: 2 }, { name: null, cat: 1, sets: 1 }] })
  })
})

describe('fadiga', () => {
  it('perna de hoje fatigada, recuperando amanhã, descansada em ~2 dias', () => {
    const leg = gym('a', TODAY, [{ name: 'Agachamento', sets: 4 }, { name: 'Leg press', sets: 3 }, { name: 'Cadeira extensora', sets: 3 }])
    const f = muscleFatigue([leg], [], TODAY, NOW)
    expect(f.hasData).toBe(true)
    expect(f.muscles.quads.state).toBe('fatigado') // 10 pontos − 6 h
    expect(f.muscles.chest).toMatchObject({ state: 'descansado', points: 0, last: [] })
    expect(f.muscles.quads.last[0]).toMatchObject({ date: TODAY, detail: '10 séries (pela ficha)' })
    const day2 = muscleFatigue([leg], [], '2026-12-29', new Date('2026-12-29T12:00:00').getTime())
    expect(day2.muscles.quads.state).toBe('recuperando')
    const day3 = muscleFatigue([leg], [], '2026-12-30', new Date('2026-12-30T13:00:00').getTime())
    expect(day3.muscles.quads.state).toBe('descansado')
    expect(f.muscles.quads.hoursToRest).toBeGreaterThan(24)
  })
  it('corrida pesa nas pernas pelo tempo e pelo esforço; prova sem treino ligado também', () => {
    const easy = muscleFatigue([run('r', TODAY, 2700, 3)], [], TODAY, NOW).muscles.quads.points
    const hard = muscleFatigue([run('r', TODAY, 2700, 9)], [], TODAY, NOW).muscles.quads.points
    expect(hard).toBeGreaterThan(easy)
    const long = muscleFatigue([run('r', '2026-12-27', 7200, 7)], [], TODAY, NOW)
    expect(long.muscles.quads.state).toBe('recuperando')
    expect(long.muscles.biceps.state).toBe('descansado')
    const race = { id: 'p', name: 'Prova Exemplo A', status: 'concluida', date: TODAY, result: { netTime: 5400 } }
    expect(muscleFatigue([], [race], TODAY, NOW).muscles.calves.state).toBe('fatigado')
    // prova ligada a um treino: conta uma vez só
    expect(stimuli([{ ...run('r', TODAY, 5400), raceId: 'p' }], [race], TODAY).list).toHaveLength(1)
  })
  it('sem registro ≠ descansado; treino sem como estimar é avisado; fora de 7 dias não conta', () => {
    const none = muscleFatigue([], [], TODAY, NOW)
    expect(none.hasData).toBe(false)
    const f = muscleFatigue([gym('g', TODAY, []), run('x', TODAY, null), run('old', '2026-12-20', 3600)], [], TODAY, NOW)
    expect(f.hasData).toBe(false)
    expect(f.skipped.map((s) => s.id)).toEqual(['g', 'x'])
    const u = muscleFatigue([gym('a', TODAY, [{ name: 'Movimento novo', sets: 3 }, { name: 'Rosca martelo', sets: 3 }])], [], TODAY, NOW)
    expect(u.unknown).toEqual(['Movimento novo'])
    expect(stateCounts(u)).toEqual({ fatigado: 0, recuperando: 1, descansado: 16 })
  })
})

describe('sem tempo registrado e carga do período', () => {
  it('treino feito sem tempo usa o planejado e diz isso', () => {
    const w = [{ id: 'p', name: 'Bike leve', date: TODAY, sport: 'bike', status: 'feito', plannedMin: 60 }]
    const st = stimuli(w, [], TODAY)
    expect(st.skipped).toEqual([])
    expect(st.list[0].detail).toBe('60 min (pelo planejado)')
    expect(st.list[0].muscles.quads).toBe(5)
    const real = stimuli([{ ...w[0], result: { elapsedSec: 1800 } }], [], TODAY)
    expect(real.list[0].detail).toBe('30 min')
  })

  it('carga de 7 e 28 dias soma sem recuperação e compara com o grupo mais trabalhado', () => {
    const ws = [
      gym('a', '2026-12-10', [{ name: 'Agachamento', sets: 6 }]),
      gym('b', '2026-12-22', [{ name: 'Agachamento', sets: 3 }, { name: 'Rosca direta', sets: 1 }]),
      run('r', '2026-12-26', 1800)
    ]
    const l7 = muscleLoad(ws, [], TODAY, 7)
    expect(l7.hasData).toBe(true)
    expect(l7.muscles.quads).toMatchObject({ points: 6, sessions: 2, level: 'alta' })
    expect(l7.muscles.biceps).toMatchObject({ points: 1, sessions: 1, level: 'baixa' })
    expect(l7.muscles.chest).toMatchObject({ points: 0, sessions: 0, level: 'nenhuma' })
    const l28 = muscleLoad(ws, [], TODAY, 28)
    expect(l28.muscles.quads.points).toBe(12)
    expect(l28.muscles.quads.sessions).toBe(3)
    // fadiga de agora já voltou a descansado, mas a carga mostra o que foi feito
    expect(muscleFatigue(ws, [], TODAY, NOW).muscles.quads.state).toBe('descansado')
    expect(muscleLoad([], [], TODAY, 28).hasData).toBe(false)
  })
})
