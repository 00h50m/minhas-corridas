// Dados do relógio (Garmin) no Painel: energia (Body Battery), sono, HRV e FC de repouso — o valor atual,
// a média de 7 dias comparada com os 7 anteriores e o histórico de 28 dias. Dia sem dado = sem registro (null).
import { addDaysISO } from './dates.js'
import { WATCH_TREND } from './estimates.js'

export const METRICS = [
  { id: 'energia', label: 'Energia', hint: 'Body Battery (0 a 100), ao acordar', day: (d) => d.bbWake ?? d.bbHigh ?? null },
  { id: 'sono', label: 'Sono', hint: 'tempo dormido na noite', day: (d) => (d.sleepSec > 0 ? d.sleepSec : null) },
  { id: 'hrv', label: 'HRV', unit: 'ms', hint: 'média da última noite', day: (d) => (d.hrv > 0 ? d.hrv : null) },
  { id: 'fcr', label: 'FC de repouso', unit: 'bpm', hint: 'batimentos por minuto em repouso', day: (d) => (d.rhr > 0 ? d.rhr : null) }
]

const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

/** { energia, sono, hrv, fcr }: { value, date, label, avg7, prev7, n7, trend, history: [{ date, v }] } */
export function watchMetrics(days = {}, today) {
  const { days: N, minDays, history, delta } = WATCH_TREND
  const out = {}
  for (const m of METRICS) {
    const at = (date) => (days[date] ? m.day(days[date]) : null)
    const range = (from, n) => Array.from({ length: n }, (_, i) => at(addDaysISO(from, i))).filter((v) => v != null)
    const cur = range(addDaysISO(today, -(N - 1)), N)
    const prev = range(addDaysISO(today, -(2 * N - 1)), N)
    const avg7 = cur.length ? avg(cur) : null
    const prev7 = prev.length ? avg(prev) : null
    const trend = cur.length >= minDays && prev.length >= minDays ? (avg7 - prev7 >= delta[m.id] ? 'subiu' : prev7 - avg7 >= delta[m.id] ? 'caiu' : 'estavel') : null
    let value = null; let date = null; let label = null
    if (m.id === 'energia') {
      const t = days[today]
      if (t?.bbLast != null) { value = t.bbLast; label = 'agora'; date = today } else if (t?.bbWake != null) { value = t.bbWake; label = 'ao acordar'; date = today }
    } else {
      // a noite que terminou hoje; sem ela (ainda não sincronizou), a mais recente dos últimos 3 dias
      for (let i = 0; i < 3 && value == null; i++) { const d = addDaysISO(today, -i); const v = at(d); if (v != null) { value = v; date = d } }
      label = date === today ? 'hoje' : date ? 'último registro' : null
    }
    out[m.id] = {
      value, date, label, avg7, prev7, n7: cur.length, trend,
      history: Array.from({ length: history }, (_, i) => { const d = addDaysISO(today, i - history + 1); return { date: d, v: at(d) } })
    }
  }
  return out
}

/** Status de HRV que a Garmin manda, em português. */
export const HRV_STATUS = { balanced: 'equilibrada', unbalanced: 'desequilibrada', low: 'baixa', poor: 'muito baixa' }
