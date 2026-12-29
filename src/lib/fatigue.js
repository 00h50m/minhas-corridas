// Fadiga muscular estimada pelos treinos registrados: séries de musculação (ficha anotada, séries do relógio ou,
// sem nada anotado, a ficha planejada do treino feito) e o tempo de corrida, bike, caminhada e natação.
// É uma estimativa (fórmulas em estimates.js), não diagnóstico.
import { FATIGUE, LOAD } from './estimates.js'
import { addDaysISO } from './dates.js'
import { gymDurationSec, gymSets } from './gymSession.js'
import { plannedSec } from './workout.js'

/** Grupos musculares do modelo 3D (nomes dos materiais) com o nome em português e a vista em que aparecem. */
export const MUSCLES = [
  { id: 'chest', label: 'Peito', size: 'big', view: 'front' },
  { id: 'front-delts', label: 'Ombro (frente)', size: 'small', view: 'front' },
  { id: 'side-delts', label: 'Ombro (lateral)', size: 'small', view: 'both' },
  { id: 'rear-delts', label: 'Ombro (trás)', size: 'small', view: 'back' },
  { id: 'biceps', label: 'Bíceps', size: 'small', view: 'front' },
  { id: 'triceps', label: 'Tríceps', size: 'small', view: 'back' },
  { id: 'forearms', label: 'Antebraço', size: 'small', view: 'both' },
  { id: 'rectus', label: 'Abdômen', size: 'small', view: 'front' },
  { id: 'obliques', label: 'Oblíquos', size: 'small', view: 'front' },
  { id: 'trapezius', label: 'Trapézio', size: 'small', view: 'back' },
  { id: 'back', label: 'Costas', size: 'big', view: 'back' },
  { id: 'lower-back', label: 'Lombar', size: 'small', view: 'back' },
  { id: 'glutes', label: 'Glúteos', size: 'big', view: 'back' },
  { id: 'quads', label: 'Quadríceps', size: 'big', view: 'front' },
  { id: 'adductors', label: 'Adutores', size: 'small', view: 'front' },
  { id: 'hamstrings', label: 'Posteriores da coxa', size: 'big', view: 'back' },
  { id: 'calves', label: 'Panturrilhas', size: 'small', view: 'back' }
]
export const MUSCLE_BY_ID = Object.fromEntries(MUSCLES.map((m) => [m.id, m]))
export const STATE_LABEL = { descansado: 'Descansado', recuperando: 'Recuperando', fatigado: 'Fatigado' }

// Exercício pelo nome (mais específico primeiro): [regex, principais, auxiliares]
const BY_NAME = [
  [/crucifixo\s+invertido|crucifixo\s+inverso|voador\s+invertido|face\s*pull/, ['rear-delts'], ['trapezius']],
  [/supino|chest\s*press|flex[aã]o\s+de\s+bra[cç]o/, ['chest'], ['triceps', 'front-delts']],
  [/crucifixo|voador|peck\s*deck|crossover/, ['chest'], ['front-delts']],
  [/cadeira\s+extensora|extensora/, ['quads'], []],
  [/mesa\s+flexora|cadeira\s+flexora|flexora/, ['hamstrings'], []],
  [/stiff|terra\s+romeno|good\s*morning/, ['hamstrings', 'glutes'], ['lower-back']],
  [/levantamento\s+terra|\bterra\b|deadlift/, ['hamstrings', 'glutes', 'lower-back'], ['back', 'trapezius', 'forearms']],
  [/leg\s*press/, ['quads', 'glutes'], ['adductors']],
  [/hack|agachamento|squat|sissy/, ['quads', 'glutes'], ['adductors', 'hamstrings']],
  [/afundo|avan[cç]o|b[uú]lgaro|passada|lunge|step\s*-?up/, ['quads', 'glutes'], ['hamstrings', 'adductors']],
  [/eleva[cç][aã]o\s+p[eé]lvica|hip\s*thrust|ponte|gl[uú]teo|coice|kickback/, ['glutes'], ['hamstrings']],
  [/abdu[cç][aã]o\s+de\s+quadril|cadeira\s+abdutora|abdutora/, ['glutes'], []],
  [/adu[cç][aã]o|adutora/, ['adductors'], []],
  [/panturrilha|g[eê]meos|s[oó]leo|calf/, ['calves'], []],
  [/hiperextens|lombar|extens[aã]o\s+de\s+tronco|superman/, ['lower-back'], ['glutes']],
  [/puxada|pulldown|barra\s+fixa|pull\s*-?up|chin/, ['back'], ['biceps', 'rear-delts']],
  [/remada|row|serrote|pullover/, ['back'], ['biceps', 'rear-delts', 'trapezius']],
  [/encolhimento|shrug/, ['trapezius'], []],
  [/desenvolvimento|shoulder\s*press|arnold|militar/, ['front-delts', 'side-delts'], ['triceps']],
  [/eleva[cç][aã]o\s+lateral|abdu[cç][aã]o\s+de\s+ombro/, ['side-delts'], ['trapezius']],
  [/eleva[cç][aã]o\s+frontal|flex[aã]o\s+de\s+ombro/, ['front-delts'], []],
  [/tr[ií]ceps|testa|franc[eê]s|mergulho|paralela|\bdips?\b/, ['triceps'], ['chest']],
  [/rosca\s+(punho|inversa)|antebra[cç]o|punho/, ['forearms'], []],
  [/rosca|b[ií]ceps|curl/, ['biceps'], ['forearms']],
  [/obl[ií]quo|russian|rota[cç][aã]o|lenhador|chop/, ['obliques'], ['rectus']],
  [/prancha|plank|abdominal|infra|crunch|sit\s*-?up|eleva[cç][aã]o\s+de\s+pernas|canivete|dead\s*bug/, ['rectus'], ['obliques']]
]
// Categoria do relógio (FIT exercise_category) → [principais, auxiliares]
const BY_CAT = {
  0: [['chest'], ['triceps', 'front-delts']], 1: [['calves'], []], 6: [['rectus'], ['obliques']], 7: [['biceps'], ['forearms']],
  8: [['hamstrings', 'glutes', 'lower-back'], ['back', 'trapezius', 'forearms']], 9: [['chest'], ['front-delts']],
  10: [['glutes'], ['hamstrings']], 13: [['lower-back'], ['glutes']], 14: [['side-delts'], ['trapezius']], 15: [['hamstrings'], []],
  16: [['rectus'], ['obliques']], 17: [['quads', 'glutes'], ['hamstrings', 'adductors']], 19: [['rectus'], ['obliques']],
  21: [['back'], ['biceps', 'rear-delts']], 22: [['chest'], ['triceps', 'front-delts']], 23: [['back'], ['biceps', 'rear-delts', 'trapezius']],
  24: [['front-delts', 'side-delts'], ['triceps']], 26: [['trapezius'], []], 27: [['rectus'], ['obliques']],
  28: [['quads', 'glutes'], ['adductors', 'hamstrings']], 30: [['triceps'], ['chest']], 4: [['obliques'], ['rectus']], 5: [['rectus'], ['obliques']]
}

/** Músculos de um exercício pelo nome (primeiro) ou pela categoria do relógio; null se não souber (fica de fora). */
export function musclesOf({ name, cat } = {}) {
  const n = String(name ?? '').toLowerCase()
  if (n) {
    const hit = BY_NAME.find(([re]) => re.test(n))
    if (hit) return { primary: hit[1], secondary: hit[2] }
  }
  const c = BY_CAT[cat]
  return c ? { primary: c[0], secondary: c[1] } : null
}

/** Séries de um treino de musculação feito: [{ name, cat, sets }] e de onde vieram (anotado | relógio | ficha). */
export function strengthSetsOf(w) {
  const logged = gymSets(w)
  if (logged.length) {
    const by = new Map()
    for (const x of logged) by.set(x.name, (by.get(x.name) ?? 0) + 1)
    const catOf = (name) => w.exercises?.find((e) => e.name === name)?.cat ?? null
    return { from: 'anotado', list: [...by].map(([name, sets]) => ({ name, cat: catOf(name), sets })) }
  }
  if (w.result?.sets?.length) {
    const by = new Map()
    for (const s of w.result.sets) if (s.cat != null && s.cat !== 31) by.set(s.cat, (by.get(s.cat) ?? 0) + 1)
    return { from: 'relogio', list: [...by].map(([cat, sets]) => ({ name: null, cat, sets })) }
  }
  if (w.exercises?.length) return { from: 'ficha', list: w.exercises.map((x) => ({ name: x.name, cat: x.cat, sets: x.sets ?? 1 })) }
  return { from: null, list: [] }
}

const hoursOf = (sec) => (sec > 0 ? sec / 3600 : 0)
const realSec = (w) => w.result?.elapsedSec ?? (w.gymLog?.entries?.length ? gymDurationSec(w.gymLog) : null)

/**
 * Estímulos dos últimos dias: [{ date, name, kind, muscles: { id: pontos }, detail }]; sem estímulo, fora.
 * skipped: treinos feitos que não dá para estimar (sem tempo ou sem exercícios reconhecidos).
 */
export function stimuli(workouts = [], races = [], today, windowDays = FATIGUE.windowDays) {
  const from = addDaysISO(today, -(windowDays - 1))
  const out = []
  const skipped = []
  const unknown = new Set()
  const linked = new Set(workouts.filter((w) => w.raceId).map((w) => w.raceId))
  for (const w of workouts) {
    if (w.status !== 'feito' || !w.date || w.date < from || w.date > today) continue
    const sport = w.sport ?? 'corrida'
    const k = FATIGUE.effort(w.result?.effort ?? null)
    const muscles = {}
    const add = (id, v) => { muscles[id] = (muscles[id] ?? 0) + v }
    let detail = null
    if (sport === 'academia') {
      const s = strengthSetsOf(w)
      let n = 0
      for (const x of s.list) {
        const m = musclesOf(x)
        if (!m) { if (x.name) unknown.add(x.name); continue }
        n += x.sets
        for (const id of m.primary) add(id, x.sets * FATIGUE.primary * k)
        for (const id of m.secondary) add(id, x.sets * FATIGUE.secondary * k)
      }
      detail = n ? `${n} séries${s.from === 'ficha' ? ' (pela ficha)' : ''}` : null
    } else if (FATIGUE.perHour[sport]) {
      // sem tempo registrado: usa o tempo planejado do treino, e diz que é pelo planejado
      const real = realSec(w)
      const sec = real > 0 ? real : plannedSec(w)
      if (sec > 0) {
        for (const [id, v] of Object.entries(FATIGUE.perHour[sport])) add(id, v * hoursOf(sec) * k)
        detail = `${Math.round(sec / 60)} min${real > 0 ? '' : ' (pelo planejado)'}`
      }
    }
    if (Object.keys(muscles).length) out.push({ date: w.date, name: w.name, sport, muscles, detail, id: w.id })
    else if (sport !== 'alongamento') skipped.push({ date: w.date, name: w.name, id: w.id })
  }
  for (const r of races) {
    if (r.status !== 'concluida' || !r.date || r.date < from || r.date > today || linked.has(r.id) || !(r.result?.netTime > 0)) continue
    const k = FATIGUE.effort(r.result?.effort ?? FATIGUE.raceEffort)
    const muscles = {}
    for (const [id, v] of Object.entries(FATIGUE.perHour.corrida)) muscles[id] = v * hoursOf(r.result.netTime) * k
    out.push({ date: r.date, name: r.name, sport: 'prova', muscles, detail: `${Math.round(r.result.netTime / 60)} min`, raceId: r.id })
  }
  return { list: out.sort((a, b) => (a.date < b.date ? 1 : -1)), skipped, unknown: [...unknown] }
}

const stateOf = (pts) => (pts >= FATIGUE.fatigued ? 'fatigado' : pts >= FATIGUE.recovering ? 'recuperando' : 'descansado')
const at = (date) => new Date(`${date}T12:00:00`).getTime()

/**
 * Fadiga de cada grupo agora: { hasData, muscles: { id: { points, state, hoursToRest, last: [{ date, name, detail }] } }, skipped, unknown }.
 * hasData=false: nenhum treino nos últimos 7 dias com o que estimar (não é “tudo descansado”).
 * now: Date.now() (ms).
 */
export function muscleFatigue(workouts, races, today, now = Date.now()) {
  const st = stimuli(workouts, races, today)
  const muscles = {}
  for (const m of MUSCLES) {
    const half = FATIGUE.halfLifeH[m.size]
    let points = 0
    const last = []
    for (const s of st.list) {
      const v = s.muscles[m.id]
      if (!v) continue
      const h = Math.max(0, (now - at(s.date)) / 3600000)
      points += v * Math.pow(0.5, h / half)
      last.push({ date: s.date, name: s.name, detail: s.detail, sport: s.sport })
    }
    points = Math.round(points * 10) / 10
    const state = stateOf(points)
    const hoursToRest = state === 'descansado' ? 0 : Math.ceil(half * Math.log2(points / FATIGUE.recovering))
    muscles[m.id] = { points, state, hoursToRest, last: last.slice(0, 3) }
  }
  return { hasData: st.list.length > 0, muscles, skipped: st.skipped, unknown: st.unknown }
}

/** Contagem por estado, para o resumo: { fatigado, recuperando, descansado }. */
export function stateCounts(f) {
  const c = { fatigado: 0, recuperando: 0, descansado: 0 }
  for (const m of Object.values(f.muscles)) c[m.state]++
  return c
}

const round1 = (n) => Math.round(n * 10) / 10

/**
 * Carga do período (7 ou 28 dias), sem descontar a recuperação: quanto cada grupo foi trabalhado.
 * { hasData, days, max, muscles: { id: { points, sessions, level, last } }, skipped, unknown }
 * level: alta | media | baixa (em relação ao grupo mais trabalhado no período) ou nenhuma (0 pontos).
 */
export function muscleLoad(workouts, races, today, days = LOAD.windows[0]) {
  const st = stimuli(workouts, races, today, days)
  const muscles = {}
  for (const m of MUSCLES) {
    const hits = st.list.filter((s) => s.muscles[m.id])
    muscles[m.id] = { points: round1(hits.reduce((a, s) => a + s.muscles[m.id], 0)), sessions: hits.length, last: hits.slice(0, 3).map((s) => ({ date: s.date, name: s.name, detail: s.detail, sport: s.sport })) }
  }
  const max = Math.max(0, ...Object.values(muscles).map((x) => x.points))
  for (const x of Object.values(muscles)) {
    const r = max ? x.points / max : 0
    x.level = x.points <= 0 ? 'nenhuma' : r >= LOAD.high ? 'alta' : r >= LOAD.mid ? 'media' : 'baixa'
  }
  return { hasData: st.list.length > 0, days, max, muscles, skipped: st.skipped, unknown: st.unknown }
}
