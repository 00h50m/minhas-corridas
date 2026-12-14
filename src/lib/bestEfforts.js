// Melhores trechos DENTRO de uma atividade: o 5 km mais rápido de uma prova de 5,4 km no relógio, por exemplo.
// O tempo oficial da prova só vale para a distância oficial; já o relógio grava o percurso inteiro, então dá para
// achar o melhor 1, 3, 5, 10… km dentro dele e perceber um recorde que o resultado oficial não mostra.
// Sem DOM: roda no leitor do arquivo e nos testes.
import { distanceKey } from './stats.js'

/** Distâncias padrão (km) em que procuramos o melhor trecho. */
export const EFFORT_KMS = [1, 3, 5, 10, 15, 21.0975, 42.195]

const r1 = (n) => Math.round(n * 10) / 10

/**
 * Melhor trecho de cada distância padrão, a partir dos pontos do relógio ({ t em ms, d em metros acumulados }).
 * Janela deslizante: para cada ponto final, interpola o instante em que o corredor estava D metros atrás.
 * Retorna [{ km, sec, from }] (from = km em que o trecho começa), só das distâncias que cabem na atividade.
 */
export function bestEffortsFrom(pts) {
  const p = (pts || []).filter((x) => x && Number.isFinite(x.t) && Number.isFinite(x.d)).sort((a, b) => a.t - b.t)
  if (p.length < 2) return []
  // Distância nunca diminui (GPS ruidoso): garante a ordem para a busca.
  for (let i = 1; i < p.length; i++) if (p[i].d < p[i - 1].d) p[i] = { ...p[i], d: p[i - 1].d }
  const total = p[p.length - 1].d
  const out = []
  for (const km of EFFORT_KMS) {
    const D = km * 1000
    if (total < D) break
    let best = null
    let i = 0
    for (let j = 1; j < p.length; j++) {
      const s = p[j].d - D
      if (s < p[0].d) continue
      while (i < j - 1 && p[i + 1].d <= s) i++
      const a = p[i]
      const b = p[i + 1]
      const f = b.d > a.d ? (s - a.d) / (b.d - a.d) : 0
      const tStart = a.t + f * (b.t - a.t)
      const sec = (p[j].t - tStart) / 1000
      if (sec > 0 && (best == null || sec < best.sec)) best = { sec, from: s / 1000 }
    }
    if (best) out.push({ km, sec: Math.round(best.sec), from: Math.round(best.from * 100) / 100 })
  }
  return out
}

/**
 * Aproximação pelas parciais de 1 km (provas já importadas, em que o arquivo não foi guardado):
 * só distâncias inteiras e só janelas que começam num marco de km. Marcado com approx.
 */
export function bestEffortsFromSplits(splits) {
  const full = (splits || []).filter((s) => s && !s.partial && s.sec > 0)
  const out = []
  for (const km of EFFORT_KMS) {
    if (!Number.isInteger(km) || full.length < km) continue
    let sum = full.slice(0, km).reduce((a, s) => a + s.sec, 0)
    let best = { sum, start: 0 }
    for (let i = km; i < full.length; i++) {
      sum += full[i].sec - full[i - km].sec
      if (sum < best.sum) best = { sum, start: i - km + 1 }
    }
    out.push({ km, sec: Math.round(best.sum), from: best.start, approx: true })
  }
  return out
}

/** Melhores trechos de um resumo do relógio: os exatos guardados no arquivo ou, na falta, os estimados pelas parciais. */
export function effortsOf(watch) {
  if (!watch) return []
  if (Array.isArray(watch.best) && watch.best.length) return watch.best.filter((e) => e && e.km > 0 && e.sec > 0)
  return bestEffortsFromSplits(watch.splits)
}

const sameKm = (a, b) => distanceKey(a) === distanceKey(b)

/** Melhor trecho informado à mão no resultado ({ km, sec }), se válido. */
export function manualEffort(res) {
  const b = res?.bestSplit
  return b && EFFORT_KMS.includes(b.km) && b.sec > 0 ? { km: b.km, sec: Math.round(b.sec), from: null, manual: true } : null
}

/** Melhores trechos de um resultado: os do relógio e, onde o relógio não tem, o informado à mão. */
export function effortsOfResult(res) {
  if (!res) return []
  const list = effortsOf(res.watch)
  const m = manualEffort(res)
  if (m && !list.some((e) => sameKm(e.km, m.km) && !e.approx)) return [...list.filter((e) => !sameKm(e.km, m.km)), m].sort((a, b) => a.km - b.km)
  return list
}

/** Todos os tempos anteriores nesta distância (oficiais, relógio de outras provas e treinos), do mais rápido ao mais lento. */
function candidates(km, { races = [], workouts = [], selfRaceId = null, selfWorkoutId = null }) {
  const list = []
  for (const r of races) {
    if (r.id === selfRaceId || r.status !== 'concluida' || !r.result) continue
    const res = r.result
    if (res.isOfficial && res.netTime > 0 && res.officialDistanceKm > 0 && sameKm(res.officialDistanceKm, km)) {
      list.push({ sec: res.netTime, kind: 'oficial', name: r.name, date: r.date })
    }
    for (const e of effortsOfResult(res)) if (sameKm(e.km, km)) list.push({ sec: e.sec, kind: 'relogio', name: r.name, date: r.date })
  }
  for (const w of workouts) {
    if (w.id === selfWorkoutId || w.sport !== 'corrida' || w.status === 'planejado') continue // só corrida: parciais de caminhada ou bike não valem
    for (const e of bestEffortsFromSplits(w.result?.splits)) if (sameKm(e.km, km)) list.push({ sec: e.sec, kind: 'relogio', name: w.name || 'Treino', date: w.date })
  }
  return list.sort((a, b) => a.sec - b.sec)
}

/**
 * Compara os melhores trechos desta atividade com tudo que você já tem registrado.
 * Retorna uma linha por distância: { km, sec, from, approx, pr, prev } — pr é verdadeiro quando este trecho
 * é mais rápido que todos os anteriores (prev = o recorde que ele superou, ou null se for o primeiro registro).
 */
export function effortComparison(watch, ctx = {}) {
  return compareEfforts(effortsOf(watch), ctx)
}
/** O mesmo, a partir do resultado da prova (relógio + melhor trecho informado à mão). */
export function resultEffortComparison(res, ctx = {}) {
  return compareEfforts(effortsOfResult(res), ctx)
}
function compareEfforts(list, ctx) {
  return list.map((e) => {
    const prev = candidates(e.km, ctx)[0] || null
    return { ...e, pr: !!prev && e.sec < prev.sec, prev, first: !prev }
  })
}

/** Nome da distância para mostrar: "5 km", "Meia maratona", "Maratona". */
export function effortLabel(km) {
  if (Math.abs(km - 21.0975) < 0.01) return 'Meia maratona'
  if (Math.abs(km - 42.195) < 0.01) return 'Maratona'
  return `${String(km).replace('.', ',')} km`
}
