// Painel da atleta, fase 8: relógio — HRV (endereço do cliente oficial da Garmin), energia agora e a leitura dos dados.
import { describe, expect, it, vi } from 'vitest'
import { handleGarmin, mergeWellness, wellnessDay } from '../../api/garmin.js'
import { watchMetrics, METRICS } from './watch.js'

const req = (body) => ({ method: 'POST', body, headers: { host: 'app.test', 'x-forwarded-for': `3.3.3.${Math.floor(Math.random() * 200)}` } })
const jwt = `h.${Buffer.from(JSON.stringify({ exp: 9e9 })).toString('base64url')}.s`

describe('HRV e energia na resposta da Garmin', () => {
  it('lê o resumo diário de HRV e o status; série de body battery dá a energia mais recente', () => {
    const h = { calendarDate: '2026-12-28', weeklyAvg: 52, lastNightAvg: 48, lastNight5MinHigh: 70, baseline: { lowUpper: 40, balancedLow: 45, balancedUpper: 60, markerValue: 0.4 }, status: 'BALANCED', feedbackPhrase: 'HRV_BALANCED_1' }
    expect(wellnessDay(h)).toMatchObject({ date: '2026-12-28', hrv: 48, hrvWeek: 52, hrvLow: 45, hrvHigh: 60, hrvStatus: 'balanced' })
    expect(wellnessDay({ ...h, status: '<script>' }).hrvStatus).toBeUndefined()
    expect(wellnessDay({ date: '2026-12-28', bodyBatteryValuesArray: [[1, 30], [2, 77], [3, 45], [4, null]] })).toMatchObject({ bbHigh: 77, bbLast: 45 })
    const merged = mergeWellness([{ calendarDate: '2026-12-28', restingHeartRate: 52 }], [h])
    expect(merged[0]).toMatchObject({ rhr: 52, hrv: 48, hrvStatus: 'balanced' })
  })
  it('pede a HRV em blocos de até 14 dias no endereço oficial; falha da HRV não derruba o resto', async () => {
    const urls = []
    const fetchImpl = vi.fn(async (url) => {
      urls.push(String(url))
      if (String(url).endsWith('/token')) return new Response(jwt)
      if (String(url).includes('/hrv-service/hrv/daily/2026-11-29/')) return new Response(JSON.stringify({ hrvSummaries: [{ calendarDate: '2026-11-30', lastNightAvg: 50, weeklyAvg: 51, status: 'LOW' }] }))
      if (String(url).includes('/hrv-service/')) return new Response('erro', { status: 500 })
      if (String(url).includes('/usersummary-service/')) return new Response(JSON.stringify([{ calendarDate: '2026-12-01', restingHeartRate: 55 }]))
      return new Response('null')
    })
    const r = await handleGarmin(req({ action: 'wellness', key: 'chave-relogio-1', start: '2026-11-29', end: '2026-12-28' }), { fetchImpl })
    expect(r.status).toBe(200)
    const hrvUrls = urls.filter((u) => u.includes('/hrv-service/')).map((u) => new URL(u).pathname)
    expect(hrvUrls).toEqual(['/hrv-service/hrv/daily/2026-11-29/2026-12-12', '/hrv-service/hrv/daily/2026-12-13/2026-12-26', '/hrv-service/hrv/daily/2026-12-27/2026-12-28'])
    expect(urls.every((u) => u.startsWith('https://personal.connectapi.garmin.com/'))).toBe(true)
    expect(r.body.days).toEqual([{ date: '2026-11-30', hrv: 50, hrvWeek: 51, hrvStatus: 'low' }, { date: '2026-12-01', rhr: 55 }])
  })
})

describe('métricas do relógio no Painel', () => {
  const TODAY = '2026-12-28'
  const days = {}
  for (let i = 0; i < 14; i++) {
    const d = new Date(Date.parse('2026-12-28T12:00:00Z') - i * 864e5).toISOString().slice(0, 10)
    days[d] = { sleepSec: i < 7 ? 6 * 3600 : 7.5 * 3600, rhr: i < 7 ? 56 : 52, hrv: i < 7 ? 44 : 50, bbWake: 60 }
  }
  days[TODAY].bbLast = 35
  days['2026-12-26'].sleepSec = null
  it('valor atual, média de 7 dias × 7 anteriores e histórico; sem registro fica null', () => {
    const m = watchMetrics(days, TODAY)
    expect(m.energia).toMatchObject({ value: 35, label: 'agora' })
    expect(m.sono).toMatchObject({ value: 6 * 3600, avg7: 6 * 3600, prev7: 7.5 * 3600, trend: 'caiu' })
    expect(m.sono.n7).toBe(6)
    expect(m.fcr).toMatchObject({ value: 56, trend: 'subiu' })
    expect(m.hrv).toMatchObject({ value: 44, trend: 'caiu' })
    expect(m.sono.history).toHaveLength(28)
    expect(m.sono.history.find((h) => h.date === '2026-12-26').v).toBe(null)
    expect(m.sono.history[0].v).toBe(null) // há 27 dias: sem registro
    expect(METRICS.map((x) => x.id)).toEqual(['energia', 'sono', 'hrv', 'fcr'])
  })
  it('energia de outro dia não vira “agora”; sem nada, tudo null', () => {
    const m = watchMetrics({ '2026-12-27': { bbWake: 70, bbLast: 20 } }, TODAY)
    expect(m.energia).toMatchObject({ value: null })
    expect(m.energia.avg7).toBe(70)
    const none = watchMetrics({}, TODAY)
    expect(Object.values(none).every((x) => x.value == null && x.avg7 == null && x.trend == null)).toBe(true)
  })
})
