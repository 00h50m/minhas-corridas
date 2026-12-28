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
