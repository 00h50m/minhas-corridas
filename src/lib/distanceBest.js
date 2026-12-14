// O tempo “de verdade” de uma distância padrão (5 km, 10 km…) em cada prova: o oficial quando a prova tem
// essa distância; senão, o trecho dentro de uma prova maior (relógio exato, informado à mão ou estimado pelas
// parciais). Base para os recordes por distância, a meta de tempo, o Comparar e a imagem de evolução.
import { EFFORT_KMS, effortsOfResult } from './bestEfforts.js'
import { distanceKey, history } from './stats.js'

const sameKm = (a, b) => distanceKey(a) === distanceKey(b)

/** Distância da prova para mostrar: “5 km” ou, quando o percurso deu mais, “5 km · 5,46 no relógio”. */
export function courseText(x, fmt) {
  return x.longCourse && x.measuredKm ? `${fmt(x.raceKm)} · ${fmt(Math.round(x.measuredKm * 100) / 100, { unit: false })} no relógio` : fmt(x.raceKm)
}

/** Rótulo curto da origem do tempo. */
export const SOURCE_LABEL = { oficial: 'oficial', pessoal: 'registro pessoal', relogio: 'relógio', informado: 'informado', estimado: 'estimado' }

/**
 * Tempo da prova na distância km: { sec, source, approx, raceKm } ou null.
 * Prova da mesma distância → tempo líquido (oficial ou registro pessoal).
 * Prova maior → melhor trecho dentro dela (relógio, informado ou estimado pelas parciais).
 */
export function raceAt(race, km) {
  const res = race?.result
  if (!res) return null
  const raceKm = res.officialDistanceKm ?? race.distanceKm ?? null
  const e = effortsOfResult(res).find((x) => sameKm(x.km, km))
  const fromEffort = () => ({ sec: e.sec, source: e.manual ? 'informado' : e.approx ? 'estimado' : 'relogio', approx: !!e.approx, raceKm, measuredKm })
  // Distância que o relógio mediu: percurso maior que o anunciado (ex.: “5 km” que deu 5,46 km)
  const measuredKm = res.watch?.distanceKm ?? res.watchDistanceKm ?? null
  if (raceKm && sameKm(raceKm, km) && res.netTime > 0) {
    // Percurso pelo menos 150 m maior que o oficial: o oficial inclui os metros a mais; vale o trecho de km dentro dele
    const longCourse = measuredKm != null && measuredKm >= km + 0.15
    if (longCourse && e && e.sec < res.netTime) return { ...fromEffort(), longCourse: true }
    return { sec: res.netTime, source: res.isOfficial === false ? 'pessoal' : 'oficial', approx: false, raceKm }
  }
  if (raceKm && raceKm < km - 0.05) return null
  if (!e) return null
  return fromEffort()
}

/**
 * Linha do tempo de uma distância: uma entrada por prova concluída que tem esse tempo, da mais antiga à mais
 * recente. pr = melhor que todas as anteriores (a primeira também conta como marca inicial: first).
 */
export function timelineAt(races, km) {
  const list = history(races)
    .map((race) => ({ race, ...raceAt(race, km) }))
    .filter((x) => x.sec > 0)
    .sort((a, b) => (a.race.date || '').localeCompare(b.race.date || ''))
  let best = null
  return list.map((x, i) => {
    const pr = best == null || x.sec < best
    const prev = best
    if (pr) best = x.sec
    return { ...x, date: x.race.date, pr, first: i === 0, gain: prev != null && pr ? prev - x.sec : null }
  })
}

/** Melhor tempo de cada distância padrão, de qualquer origem, com o melhor oficial ao lado. */
export function standardBests(races) {
  const out = []
  for (const km of EFFORT_KMS) {
    const tl = timelineAt(races, km)
    if (!tl.length) continue
    const best = tl.reduce((b, x) => (!b || x.sec < b.sec ? x : b), null)
    const official = tl.filter((x) => x.source === 'oficial').reduce((b, x) => (!b || x.sec < b.sec ? x : b), null)
    // Só interessa quando há tempo de dentro de prova maior (senão os recordes oficiais já contam a história).
    if (!tl.some((x) => x.source !== 'oficial' && x.source !== 'pessoal')) continue
    out.push({ km, best, official, count: tl.length, timeline: tl })
  }
  return out
}

/**
 * Para o aviso ao salvar um resultado: em que distâncias padrão esta prova virou o melhor tempo
 * (comparando com as outras provas concluídas). [{ km, sec, source, prev }] (prev = melhor anterior ou null).
 */
export function newBests(race, races) {
  const others = races.filter((r) => r.id !== race.id)
  const out = []
  for (const km of EFFORT_KMS) {
    const mine = raceAt(race, km)
    if (!mine) continue
    const prev = timelineAt(others, km).reduce((b, x) => (!b || x.sec < b.sec ? x : b), null)
    if (prev && mine.sec < prev.sec) out.push({ km, ...mine, prev })
  }
  return out
}

/**
 * Evolução numa distância para uma seleção de provas (Comparar / imagem): linhas em ordem de data,
 * com a diferença para a anterior e para a primeira. { km, rows, first, last, best, gain, approx }
 */
export function evolutionAt(selected, km) {
  const rows = selected
    .map((race) => ({ race, at: raceAt(race, km) }))
    .sort((a, b) => (a.race.date || '').localeCompare(b.race.date || ''))
  let prevSec = null
  const out = rows.map(({ race, at }) => {
    const sec = at?.sec ?? null
    const diff = sec != null && prevSec != null ? sec - prevSec : null
    if (sec != null) prevSec = sec
    return { race, at, sec, source: at?.source ?? null, approx: !!at?.approx, diff }
  })
  const timed = out.filter((r) => r.sec != null)
  const first = timed[0] ?? null
  const last = timed.at(-1) ?? null
  const best = timed.reduce((b, r) => (!b || r.sec < b.sec ? r : b), null)
  return { km, rows: out, first, last, best, gain: first && last && first !== last ? first.sec - last.sec : null, approx: timed.some((r) => r.approx), missing: out.filter((r) => r.sec == null).map((r) => r.race) }
}
