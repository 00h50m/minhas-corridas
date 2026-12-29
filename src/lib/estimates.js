// Fórmulas e limites das estimativas do Painel da atleta, num lugar só para ajustar.
// São estimativas: ajudam a ler os seus registros, não são diagnóstico nem prescrição.

/** "No rumo" da próxima prova. */
export const ON_TRACK = {
  // Ritmo: tempo previsto pelas suas provas (Riegel) ÷ meta.
  pace: { ok: 1.0, close: 1.03 }, // até a meta = no rumo; até 3% acima = perto; acima disso = atenção
  // Volume: corridas feitas ÷ corridas planejadas nas últimas semanas.
  volume: { weeks: 4, ok: 0.8, close: 0.6 } // 80% ou mais = no rumo; 60–79% = perto; abaixo = atenção
}

/** ok | perto | atencao a partir de uma razão e dos limites (maior é melhor quando higherIsBetter). */
export function levelOf(ratio, { ok, close }, higherIsBetter = true) {
  if (ratio == null || !Number.isFinite(ratio)) return null
  if (higherIsBetter) return ratio >= ok ? 'ok' : ratio >= close ? 'perto' : 'atencao'
  return ratio <= ok ? 'ok' : ratio <= close ? 'perto' : 'atencao'
}

/** Junta os sinais: atenção se algum estiver em atenção; no rumo se todos estiverem; senão, perto. */
export function combineLevels(levels) {
  const xs = levels.filter(Boolean)
  if (!xs.length) return null
  if (xs.includes('atencao')) return 'atencao'
  if (xs.every((x) => x === 'ok')) return 'ok'
  return 'perto'
}

export const LEVEL_LABEL = { ok: 'No rumo', perto: 'Perto', atencao: 'Atenção' }

/** Tendência do esforço: média dos últimos 7 dias × 7 dias anteriores; diferença de 1 ponto ou mais muda. */
export const EFFORT_TREND = { days: 7, delta: 1, history: 28 }

/**
 * Fadiga muscular (estimativa, não diagnóstico). Cada série conta 1 ponto para o músculo principal e 0,5 para os
 * auxiliares; corrida, bike, caminhada e natação somam pontos por hora nos músculos que mais usam. O esforço
 * (0 a 10) ajusta: 5 ou sem esforço = ×1; 0 = ×0,6; 10 = ×1,4. Os pontos caem pela metade a cada `halfLifeH`
 * horas (grupos grandes ~48 h para voltar a descansado; pequenos ~30 h). Treino sem hora conta ao meio-dia.
 */
export const FATIGUE = {
  primary: 1,
  secondary: 0.5,
  effort: (e) => (e == null ? 1 : 0.6 + e * 0.08),
  raceEffort: 8, // prova sem esforço anotado
  halfLifeH: { big: 18, small: 13 },
  fatigued: 6, // pontos a partir dos quais o músculo está fatigado
  recovering: 2, // entre recovering e fatigued: recuperando; abaixo: descansado
  windowDays: 7, // só olha os últimos 7 dias
  perHour: {
    corrida: { quads: 6, calves: 6, hamstrings: 4, glutes: 4, adductors: 1.5 },
    caminhada: { calves: 2, quads: 1.5, glutes: 1 },
    bike: { quads: 5, glutes: 3, hamstrings: 1.5, calves: 1.5 },
    natacao: { back: 4, 'front-delts': 3, 'side-delts': 2, 'rear-delts': 2, triceps: 2, chest: 1.5 }
  }
}

/**
 * Carga do período no corpo (sem recuperação): soma os mesmos pontos da fadiga em 7 ou 28 dias. A cor é relativa ao
 * grupo mais trabalhado: a partir de `high` × o maior = alta; de `mid` = média; abaixo = baixa; 0 = nenhuma.
 */
export const LOAD = { windows: [7, 28], high: 0.66, mid: 0.33 }

/** Relógio: tendência = média dos últimos 7 dias × 7 anteriores (mínimo de dias com dado em cada semana; diferença mínima). */
export const WATCH_TREND = { days: 7, minDays: 3, history: 28, delta: { energia: 5, sono: 1800, hrv: 3, fcr: 2 } }

/**
 * Prontidão 0 a 100 (estimativa, não diagnóstico; não muda nem prescreve o treino). Começa em 100 e cada sinal
 * desconta pontos, comparando o dia com o seu normal dos 28 dias anteriores (mínimo de `minBaseline` dias).
 * Sem pelo menos `minWatch` sinais do relógio no dia, não há número.
 */
export const READINESS = {
  baselineDays: 28,
  minBaseline: 5,
  minWatch: 2,
  sleep: { max: 25, perHour: 15, refSec: 7 * 3600, lowScore: 60, lowScorePts: 5 }, // 15 pts por hora a menos que o normal; nota < 60: +5
  hrv: { max: 25, perPct: 1, status: { low: 8, poor: 15 } }, // 1 pt por % abaixo da faixa (ou de 95% da média); status da Garmin dá um mínimo
  rhr: { max: 15, perBpm: 3, tolerance: 1 }, // 3 pts por bpm acima do normal, depois de 1 bpm de folga
  energy: { max: 15, ref: 70, perPt: 0.5 }, // Body Battery ao acordar abaixo de 70: 0,5 pt por ponto
  app: { max: 20, fatigued: 4, recovering: 1, fatigueMax: 12, effort: [[8, 8], [6, 4]] }, // fadiga muscular e esforço dos 2 dias anteriores
  levels: [[75, 'pronta'], [50, 'moderada'], [0, 'leve']],
  morningHour: 7 // a fadiga é a da manhã do dia
}
