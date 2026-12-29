// Sugestões da IA (Fase 10). A IA só sugere: nada muda sem a atleta tocar em "Aceitar".
// Aqui ficam as partes puras, usadas pelo app e pela função do servidor:
// - o resumo anônimo do Painel (sem nome, sem ids reais, sem chaves): os treinos vão como t1, t2...;
// - a checagem de dor ou sintoma (orienta procurar um profissional, sem diagnóstico);
// - a validação das sugestões que voltam e como aplicar uma sugestão aceita.
import { addDaysISO, daysBetween, weekdayShort } from './dates.js'
import { sportOf, workoutLine } from './workout.js'
import { moveWorkout } from './reschedule.js'
import { MUSCLE_BY_ID, muscleFatigue } from './fatigue.js'
import { effortSummary } from './quickLog.js'
import { nextRacePanel, weekPanel } from './painel.js'
import { readinessScore } from './readinessScore.js'

export const AI = {
  aheadDays: 7, // treinos planejados que vão no resumo
  maxMoveDays: 14, // até quantos dias à frente uma sugestão pode remarcar
  maxSuggestions: 4,
  noteMax: 280 // texto opcional da atleta
}

export const SUGGESTION_KINDS = ['remarcar', 'nao_fiz', 'observacao']
export const KIND_LABEL = { remarcar: 'Remarcar', nao_fiz: 'Marcar como "não fiz"', observacao: 'Observação' }

export const PROFESSIONAL_TEXT = 'Dor, lesão ou qualquer sintoma pedem avaliação de um profissional de saúde (médico ou fisioterapeuta). O app e a IA não fazem diagnóstico.'

// Palavras que indicam dor ou sintoma no texto da atleta (sem acento, minúsculas).
const SYMPTOM_RE = /\b(dor|dores|doi|doendo|doeu|dolorid[oa]s?|lesao|lesoes|lesionad[oa]|machuc\w*|tor(ci|ceu|cao)|inchad[oa]|inchaco|tontura|tont[oa]|desmai\w*|falta de ar|sem ar|peito apertado|aperto no peito|palpitac\w*|arritmia|febre|enjoo|nausea|vomit\w*|formigamento|dormencia|caimbra\w*|fisgad\w*|pontada\w*|estiramento|tendinite|fascite|canelite|fratura|sangr\w*)\b/

const plain = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** O texto fala de dor ou sintoma? */
export function mentionsSymptom(text) {
  return SYMPTOM_RE.test(plain(text))
}

/** Texto opcional da atleta: uma linha, sem e-mails ou números longos (telefone, documento), até 280 caracteres. */
export function cleanNote(text) {
  return String(text ?? '')
    .replace(/\s+/g, ' ')
    .replace(/[^\s@]+@[^\s@]+/g, '[e-mail]')
    .replace(/\d[\d\s.-]{7,}\d/g, '[número]')
    .trim()
    .slice(0, AI.noteMax)
}

/**
 * Resumo anônimo do Painel para a IA, mais o mapa ref → id real (que fica só no aparelho).
 * Não leva nome de prova, nome de treino, local, conta, nem chave. Valores sem registro vão como null.
 */
export function buildSummary({ races = [], goals = [], workouts = [], days = {}, today, note = '', now = Date.now() }) {
  const refs = {}
  const upcoming = workouts
    .filter((w) => w.status === 'planejado' && w.date && w.date >= today && w.date <= addDaysISO(today, AI.aheadDays - 1))
    .sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')))
    .slice(0, 12)
    .map((w, i) => {
      const ref = `t${i + 1}`
      refs[ref] = w.id
      return { ref, data: w.date, dia: weekdayShort(w.date), tipo: sportOf(w).label, resumo: workoutLine(w), minutos: w.plannedMin ?? null }
    })

  const next = nextRacePanel({ races, goals, workouts, today })
  const prova = next
    ? {
        dias: next.days,
        distanciaKm: next.km,
        temMeta: !!next.target,
        rumo: next.level ?? null,
        corridas4Semanas: next.volume.planned ? { planejadas: next.volume.planned, feitas: next.volume.done, naoFeitas: next.volume.skipped, km: next.volume.kmCount ? next.volume.km : null } : null
      }
    : null

  const wk = weekPanel(workouts, today)
  const semana = { treinosPlanejados: wk.all.planned, feitos: wk.all.done, naoFeitos: wk.all.skipped, kmCorrida: wk.km }

  const r = readinessScore({ days, workouts, races, date: today })
  const prontidao = r.score != null ? { nota: r.score, nivel: r.level, partes: r.parts.map((p) => ({ item: p.label, desconto: p.pts, detalhe: p.text })) } : null

  const f = muscleFatigue(workouts, races, today, now)
  const fadiga = f.hasData
    ? {
        fatigados: Object.entries(f.muscles).filter(([, m]) => m.state === 'fatigado').map(([id]) => MUSCLE_BY_ID[id].label),
        recuperando: Object.entries(f.muscles).filter(([, m]) => m.state === 'recuperando').map(([id]) => MUSCLE_BY_ID[id].label)
      }
    : null

  const e = effortSummary(workouts, today)
  const esforco = e.avg7 != null ? { media7Dias: Math.round(e.avg7 * 10) / 10, mediaAnterior: e.prev7 != null ? Math.round(e.prev7 * 10) / 10 : null, ultimo: e.last?.effort ?? null } : null

  const n = cleanNote(note)
  const summary = { hoje: today, diaDaSemana: weekdayShort(today), prova, semana, prontidao, fadiga, esforco, proximosTreinos: upcoming, ...(n ? { recado: n } : {}) }
  return { summary, refs }
}

const ISO = /^\d{4}-\d{2}-\d{2}$/
const str = (s, max) => (typeof s === 'string' ? s.trim().slice(0, max) : '')

/**
 * Confere as sugestões que voltaram: só os tipos conhecidos, só treinos que estavam no resumo,
 * remarcar só para uma data válida dentro de 14 dias a partir de hoje e diferente da atual.
 * Devolve { suggestions, alerta } prontos para mostrar.
 */
export function validateSuggestions(raw, summary) {
  const list = Array.isArray(raw?.sugestoes) ? raw.sugestoes : []
  const byRef = Object.fromEntries((summary?.proximosTreinos ?? []).map((t) => [t.ref, t]))
  const today = summary?.hoje
  const out = []
  const seen = new Set()
  for (const s of list) {
    if (out.length >= AI.maxSuggestions) break
    const kind = s?.tipo
    if (!SUGGESTION_KINDS.includes(kind)) continue
    const titulo = str(s.titulo, 90)
    const motivo = str(s.motivo, 300)
    if (!titulo || !motivo) continue
    const item = { kind, title: titulo, reason: motivo }
    if (kind !== 'observacao') {
      const t = byRef[s.treino]
      if (!t || seen.has(t.ref)) continue
      item.ref = t.ref
      item.from = t.data
      item.what = `${t.tipo} · ${t.resumo}`
      if (kind === 'remarcar') {
        const to = s.novaData
        if (typeof to !== 'string' || !ISO.test(to) || to === t.data || !today) continue
        const d = daysBetween(today, to)
        if (!(d >= 0 && d <= AI.maxMoveDays)) continue
        item.to = to
      }
      seen.add(t.ref)
    }
    out.push(item)
  }
  const alerta = mentionsSymptom(summary?.recado) || raw?.mencionouSintoma === true ? PROFESSIONAL_TEXT : null
  return { suggestions: out, alerta }
}

/**
 * O treino a salvar ao aceitar uma sugestão (ou null se não dá mais: o treino sumiu, já foi feito ou mudou de dia).
 * Observação não muda nada no app.
 */
export function applySuggestion(s, workouts, refs, today) {
  if (s.kind === 'observacao') return null
  const w = workouts.find((x) => x.id === refs?.[s.ref])
  if (!w || w.status !== 'planejado' || w.date !== s.from) return null
  if (s.kind === 'remarcar') return moveWorkout(w, s.to, today)
  if (s.kind === 'nao_fiz') return { ...w, status: 'pulado' }
  return null
}

/** Esquema (JSON Schema) da resposta pedida à IA. Usado pela função do servidor. */
export const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    sugestoes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          tipo: { type: 'string', enum: SUGGESTION_KINDS },
          treino: { type: ['string', 'null'] },
          novaData: { type: ['string', 'null'] },
          titulo: { type: 'string' },
          motivo: { type: 'string' }
        },
        required: ['tipo', 'treino', 'novaData', 'titulo', 'motivo'],
        additionalProperties: false
      }
    },
    mencionouSintoma: { type: 'boolean' }
  },
  required: ['sugestoes', 'mencionouSintoma'],
  additionalProperties: false
}
