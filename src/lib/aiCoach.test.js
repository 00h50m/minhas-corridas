// Fase 10: sugestões da IA (resumo anônimo, validação, aceitar, função do servidor com a API simulada).
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AI, PROFESSIONAL_TEXT, applySuggestion, buildSummary, cleanNote, mentionsSymptom, validateSuggestions } from './aiCoach.js'
import { normalizeWorkout } from './workout.js'
import { DEFAULT_MODEL, SYSTEM, askClaude, handleAi, resetUsage, validSummary } from '../../api/ai.js'

const today = '2026-03-10'
const races = [{ id: 'r1', name: 'Prova Exemplo A', city: 'Cidade Exemplo', date: '2026-04-12', distanceKm: 21.1, status: 'inscrita' }]
const workouts = [
  { id: 'w-secret-1', name: 'Longão da Corredora Exemplo', date: '2026-03-11', status: 'planejado', sport: 'corrida', items: [] },
  { id: 'w-secret-2', name: 'Treino A', date: '2026-03-12', status: 'planejado', sport: 'academia', plannedMin: 45 },
  { id: 'w-old', date: '2026-03-08', status: 'feito', sport: 'corrida', result: { distanceKm: 8, elapsedSec: 2700, effort: 8 } },
  { id: 'w-far', date: '2026-03-30', status: 'planejado', sport: 'corrida', items: [] }
].map((w) => ({ ...normalizeWorkout(w), id: w.id }))

describe('resumo anônimo', () => {
  it('não leva nomes, ids reais nem local; treinos viram t1, t2', () => {
    const { summary, refs } = buildSummary({ races, workouts, today, now: Date.parse('2026-03-10T09:00:00') })
    const text = JSON.stringify(summary)
    for (const bad of ['Prova Exemplo A', 'Cidade Exemplo', 'Corredora Exemplo', 'Longão', 'w-secret', 'Treino A']) expect(text).not.toContain(bad)
    expect(summary.proximosTreinos.map((t) => t.ref)).toEqual(['t1', 't2'])
    expect(refs).toEqual({ t1: 'w-secret-1', t2: 'w-secret-2' })
    expect(summary.prova.dias).toBe(33)
    expect(summary.prova.distanciaKm).toBe(21.1)
    expect(summary.esforco.ultimo).toBe(8)
  })

  it('sem dados vira null (sem registro), não zero', () => {
    const { summary } = buildSummary({ today, workouts: [], races: [] })
    expect(summary.prova).toBeNull()
    expect(summary.prontidao).toBeNull()
    expect(summary.fadiga).toBeNull()
    expect(summary.esforco).toBeNull()
    expect(summary.semana.kmCorrida).toBeNull()
    expect(summary.proximosTreinos).toEqual([])
    expect(validSummary(summary)).toBe(true)
  })

  it('o recado tira e-mail e números longos', () => {
    expect(cleanNote('me chama em ex@exemplo.com ou 11 99999-0000')).toBe('me chama em [e-mail] ou [número]')
    expect(cleanNote('x'.repeat(400))).toHaveLength(AI.noteMax)
  })
})

describe('dor ou sintoma', () => {
  it('reconhece com e sem acento', () => {
    for (const t of ['Estou com dor no joelho', 'tive uma LESÃO', 'senti tontura', 'falta de ar no treino', 'canelite de novo', 'tá doendo']) expect(mentionsSymptom(t)).toBe(true)
    for (const t of ['dormi pouco', 'semana corrida', 'adorei o treino', '']) expect(mentionsSymptom(t)).toBe(false)
  })
})

describe('validação das sugestões', () => {
  const { summary } = buildSummary({ races, workouts, today })
  it('aceita só o que faz sentido', () => {
    const raw = {
      mencionouSintoma: false,
      sugestoes: [
        { tipo: 'remarcar', treino: 't1', novaData: '2026-03-13', titulo: 'Passar o longão', motivo: 'Esforço alto no último treino (8/10).' },
        { tipo: 'remarcar', treino: 't9', novaData: '2026-03-13', titulo: 'Inexistente', motivo: 'x' },
        { tipo: 'remarcar', treino: 't2', novaData: '2026-05-01', titulo: 'Longe demais', motivo: 'x' },
        { tipo: 'nao_fiz', treino: 't1', novaData: null, titulo: 'Repetido', motivo: 'x' },
        { tipo: 'apagar', treino: 't2', titulo: 'Tipo inventado', motivo: 'x' },
        { tipo: 'observacao', treino: null, novaData: null, titulo: 'Semana boa', motivo: 'Feitos 1 de 1.' }
      ]
    }
    const out = validateSuggestions(raw, summary)
    expect(out.suggestions.map((s) => s.title)).toEqual(['Passar o longão', 'Semana boa'])
    expect(out.suggestions[0]).toMatchObject({ kind: 'remarcar', ref: 't1', from: '2026-03-11', to: '2026-03-13' })
    expect(out.alerta).toBeNull()
  })

  it('alerta de profissional quando o recado fala de sintoma (mesmo se a IA não marcar)', () => {
    const s2 = buildSummary({ races, workouts, today, note: 'dor na canela' }).summary
    expect(validateSuggestions({ sugestoes: [], mencionouSintoma: false }, s2).alerta).toBe(PROFESSIONAL_TEXT)
    expect(validateSuggestions({ sugestoes: [], mencionouSintoma: true }, summary).alerta).toBe(PROFESSIONAL_TEXT)
    expect(validateSuggestions(null, summary).suggestions).toEqual([])
  })
})

describe('aceitar', () => {
  const refs = { t1: 'w-secret-1', t2: 'w-secret-2' }
  it('remarca com histórico, marca "não fiz" e observação não muda nada', () => {
    const moved = applySuggestion({ kind: 'remarcar', ref: 't1', from: '2026-03-11', to: '2026-03-13' }, workouts, refs, today)
    expect(moved).toMatchObject({ id: 'w-secret-1', date: '2026-03-13', status: 'planejado' })
    expect(moved.moves.at(-1)).toMatchObject({ from: '2026-03-11', to: '2026-03-13', at: today })
    expect(applySuggestion({ kind: 'nao_fiz', ref: 't2', from: '2026-03-12' }, workouts, refs, today)).toMatchObject({ id: 'w-secret-2', status: 'pulado' })
    expect(applySuggestion({ kind: 'observacao' }, workouts, refs, today)).toBeNull()
  })
  it('não aplica se o treino mudou desde a sugestão', () => {
    const changed = workouts.map((w) => (w.id === 'w-secret-1' ? { ...w, date: '2026-03-14' } : w))
    expect(applySuggestion({ kind: 'remarcar', ref: 't1', from: '2026-03-11', to: '2026-03-13' }, changed, refs, today)).toBeNull()
    const done = workouts.map((w) => (w.id === 'w-secret-2' ? { ...w, status: 'feito' } : w))
    expect(applySuggestion({ kind: 'nao_fiz', ref: 't2', from: '2026-03-12' }, done, refs, today)).toBeNull()
  })
})

describe('função /api/ai', () => {
  const { summary } = buildSummary({ races, workouts, today })
  const okUser = vi.fn(async () => ({ ok: true, json: async () => ({ id: 'u1' }) }))
  const req = (body, headers = {}) => ({ method: 'POST', headers: { authorization: 'Bearer tok', host: 'app.exemplo', ...headers }, body })
  const reply = (obj, stop = 'end_turn') => ({ beta: { messages: { create: vi.fn(async () => ({ stop_reason: stop, content: [{ type: 'text', text: JSON.stringify(obj) }] })) } } })
  const env = { ANTHROPIC_API_KEY: 'k' }
  beforeEach(() => resetUsage())

  it('sem chave no servidor: 503, sem chamar nada', async () => {
    const out = await handleAi(req({ summary }), { env: {}, fetchImpl: okUser })
    expect(out.status).toBe(503)
    expect(okUser).not.toHaveBeenCalled()
  })

  it('pede login, mesma origem e resumo válido', async () => {
    const client = reply({ sugestoes: [], mencionouSintoma: false })
    expect((await handleAi(req({ summary }), { env, client, fetchImpl: async () => ({ ok: false }) })).status).toBe(401)
    expect((await handleAi(req({ summary }, { origin: 'https://outro.site' }), { env, client, fetchImpl: okUser })).status).toBe(403)
    expect((await handleAi(req({ summary: { hoje: 'ontem' } }), { env, client, fetchImpl: okUser })).status).toBe(400)
    expect((await handleAi({ method: 'GET', headers: {} }, { env, client })).status).toBe(405)
    expect(client.beta.messages.create).not.toHaveBeenCalled()
  })

  it('manda o resumo com o esquema, valida a volta e limita por dia', async () => {
    const client = reply({ mencionouSintoma: false, sugestoes: [{ tipo: 'nao_fiz', treino: 't2', novaData: null, titulo: 'Descansar', motivo: 'Fadiga estimada alta.' }, { tipo: 'nao_fiz', treino: 'w-secret-2', novaData: null, titulo: 'id real', motivo: 'x' }] })
    const out = await handleAi(req({ summary }), { env: { ...env, AI_DAILY_LIMIT: '2' }, client, fetchImpl: okUser })
    expect(out.status).toBe(200)
    expect(out.body.suggestions).toHaveLength(1)
    const params = client.beta.messages.create.mock.calls[0][0]
    expect(params.model).toBe(DEFAULT_MODEL)
    expect(params.system).toBe(SYSTEM)
    expect(params.output_config.format.type).toBe('json_schema')
    expect(params.fallbacks).toBeUndefined() // Haiku não tem troca automática de modelo
    expect(params.messages[0].content).toContain('"ref":"t1"')
    expect(params.messages[0].content).not.toContain('Prova Exemplo')
    expect((await handleAi(req({ summary }), { env: { ...env, AI_DAILY_LIMIT: '2' }, client, fetchImpl: okUser })).status).toBe(200)
    expect((await handleAi(req({ summary }), { env: { ...env, AI_DAILY_LIMIT: '2' }, client, fetchImpl: okUser })).status).toBe(429)
  })

  it('resposta incompleta ou recusada vira erro amigável', async () => {
    await expect(askClaude(summary, { client: reply({}, 'refusal') })).rejects.toMatchObject({ status: 502 })
    const bad = { beta: { messages: { create: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{oops' }] }) } } }
    await expect(askClaude(summary, { client: bad })).rejects.toMatchObject({ status: 502 })
    const opus = reply({ sugestoes: [], mencionouSintoma: false })
    await askClaude(summary, { client: opus, model: 'claude-opus-5-6' })
    expect(opus.beta.messages.create.mock.calls[0][0].fallbacks).toBe('default')
  })
})
