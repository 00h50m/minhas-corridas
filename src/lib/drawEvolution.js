// Imagem de evolução numa distância (feed do Instagram, 1080×1350): título, melhor tempo e quanto melhorou,
// gráfico e uma linha por prova (data, nome, distância e tempo oficiais, tempo na distância). Tudo numa imagem.
import { BRAND, DISPLAY, TEXT, background, fit, getLogo, roundRect, wrap } from './drawCard.js'
import { formatDuration, formatKm, formatPace } from './format.js'
import { formatDateBR } from './dates.js'
import { effortLabel } from './bestEfforts.js'

export const FEED = { w: 1080, h: 1350 }
const PAD = 72
const DIM = 'rgba(255,244,236,0.74)'
const SOFT = 'rgba(255,244,236,0.14)'
const GOOD = '#2ecc71'

const t = (r) => `${r.approx ? '≈ ' : ''}${formatDuration(r.sec)}`

/** Conteúdo da imagem a partir de evolutionAt (src/lib/distanceBest.js). */
export function evolutionCard(ev, { name = '' } = {}) {
  const rows = ev.rows.filter((r) => r.sec != null)
  const label = effortLabel(ev.km)
  const dates = rows.map((r) => r.race.date).filter(Boolean)
  const period = dates.length ? (dates[0].slice(0, 4) === dates.at(-1).slice(0, 4) ? `${formatDateBR(dates[0]).slice(0, 5)} a ${formatDateBR(dates.at(-1))}` : `${formatDateBR(dates[0])} a ${formatDateBR(dates.at(-1))}`) : ''
  return {
    ok: rows.length >= 2,
    reason: rows.length >= 2 ? null : `Escolha pelo menos 2 provas com tempo nos ${label}.`,
    title: `Evolução nos ${label}`,
    sub: [name, period].filter(Boolean).join(' · '),
    km: ev.km,
    rows,
    best: ev.best,
    gain: ev.gain,
    approx: ev.approx
  }
}

export function drawEvolution(canvas, c) {
  canvas.width = FEED.w
  canvas.height = FEED.h
  const ctx = canvas.getContext('2d')
  background(ctx, FEED.w, FEED.h, null)
  ctx.textBaseline = 'alphabetic'
  const W = FEED.w
  const inner = W - PAD * 2

  // Marca
  const logo = getLogo()
  if (logo) {
    ctx.save()
    roundRect(ctx, PAD, 56, 52, 52, 13)
    ctx.clip()
    ctx.drawImage(logo, PAD, 56, 52, 52)
    ctx.restore()
  }
  const bx = logo ? PAD + 66 : PAD
  ctx.font = `italic 800 34px ${TEXT}`
  ctx.fillStyle = '#fff'
  ctx.fillText('PACE', bx, 94)
  ctx.fillStyle = BRAND
  ctx.fillText('ON', bx + ctx.measureText('PACE').width, 94)

  // Título
  ctx.fillStyle = '#fff'
  const title = c.title.toUpperCase()
  const ts = fit(ctx, title, (n) => `800 ${n}px ${DISPLAY}`, 104, inner, 60)
  ctx.font = `800 ${ts}px ${DISPLAY}`
  ctx.fillText(title, PAD, 210)
  if (c.sub) {
    ctx.font = `700 32px ${TEXT}`
    ctx.fillStyle = DIM
    ctx.fillText(wrap(ctx, c.sub, inner, 1)[0], PAD, 258)
  }

  // Números: melhor tempo e quanto melhorou
  const half = inner / 2
  ctx.fillStyle = BRAND
  ctx.font = `800 104px ${DISPLAY}`
  ctx.fillText(t(c.best), PAD, 380)
  ctx.font = `700 28px ${TEXT}`
  ctx.fillStyle = DIM
  ctx.fillText(`melhor · ${formatPace(c.best.sec / c.km)}`, PAD, 420)
  if (c.gain != null) {
    const better = c.gain > 0
    ctx.fillStyle = better ? GOOD : '#fff'
    ctx.font = `800 104px ${DISPLAY}`
    ctx.fillText(`${better ? '−' : c.gain < 0 ? '+' : ''}${formatDuration(Math.abs(c.gain))}`, PAD + half, 380)
    ctx.font = `700 28px ${TEXT}`
    ctx.fillStyle = DIM
    ctx.fillText(better ? 'da primeira para a última' : c.gain < 0 ? 'acima da primeira' : 'igual à primeira', PAD + half, 420)
  }

  // Gráfico (tempo: mais rápido = mais alto)
  const gx0 = PAD + 30
  const gx1 = W - PAD - 30
  const gy0 = 490
  const gy1 = 680
  ctx.fillStyle = 'rgba(18,17,31,0.5)'
  roundRect(ctx, PAD, gy0 - 34, inner, gy1 - gy0 + 68, 28)
  ctx.fill()
  ctx.strokeStyle = SOFT
  ctx.lineWidth = 2
  ctx.stroke()
  const secs = c.rows.map((r) => r.sec)
  const min = Math.min(...secs)
  const span = Math.max(Math.max(...secs) - min, 20)
  const px = (i) => gx0 + (i * (gx1 - gx0)) / Math.max(1, c.rows.length - 1)
  const py = (v) => gy0 + ((v - min) / span) * (gy1 - gy0)
  ctx.strokeStyle = BRAND
  ctx.lineWidth = 8
  ctx.lineJoin = 'round'
  ctx.beginPath()
  c.rows.forEach((r, i) => (i ? ctx.lineTo(px(i), py(r.sec)) : ctx.moveTo(px(i), py(r.sec))))
  ctx.stroke()
  c.rows.forEach((r, i) => {
    const isBest = r === c.best
    ctx.fillStyle = isBest ? GOOD : BRAND
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(px(i), py(r.sec), isBest ? 18 : 14, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#fff'
    ctx.font = `800 26px ${TEXT}`
    ctx.textAlign = i === 0 ? 'left' : i === c.rows.length - 1 ? 'right' : 'center'
    const ly = py(r.sec) < gy0 + 40 ? py(r.sec) + 46 : py(r.sec) - 26
    ctx.fillText(t(r), px(i) + (i === 0 ? -14 : i === c.rows.length - 1 ? 14 : 0), ly)
    ctx.textAlign = 'left'
  })

  // Lista de provas
  const top = 760
  const bottom = FEED.h - 110
  const rh = Math.min(118, (bottom - top) / c.rows.length)
  const big = Math.min(58, rh * 0.52)
  const small = Math.min(28, Math.max(20, rh * 0.24))
  c.rows.forEach((r, i) => {
    const y = top + i * rh
    if (i) {
      ctx.strokeStyle = SOFT
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(PAD, y)
      ctx.lineTo(W - PAD, y)
      ctx.stroke()
    }
    const mid = y + rh / 2
    // tempo na distância, à direita
    ctx.textAlign = 'right'
    ctx.fillStyle = r === c.best ? GOOD : '#fff'
    ctx.font = `800 ${big}px ${DISPLAY}`
    ctx.fillText(t(r), W - PAD, mid + big * 0.34)
    const tw = ctx.measureText(t(r)).width
    ctx.textAlign = 'left'
    // nome e detalhes
    const res = r.race.result
    const rk = res.officialDistanceKm ?? r.race.distanceKm
    const maxW = inner - tw - 30
    ctx.fillStyle = '#fff'
    ctx.font = `800 ${small + 4}px ${TEXT}`
    ctx.fillText(wrap(ctx, r.race.name, maxW, 1)[0], PAD, mid - 4)
    ctx.fillStyle = DIM
    ctx.font = `700 ${small}px ${TEXT}`
    const long = r.at?.longCourse
    const detail = `${formatDateBR(r.race.date)} · ${rk ? formatKm(rk) : ''}${long ? ` (${formatKm(Math.round(r.at.measuredKm * 100) / 100, { unit: false })} no relógio)` : ''}${res.netTime && rk && (long || Math.abs(rk - c.km) > 0.05) ? ` · oficial ${formatDuration(res.netTime)}` : ''}${r.source === 'relogio' ? ' · relógio' : r.source === 'informado' ? ' · informado' : r.source === 'estimado' ? ' · estimado' : ''}`
    ctx.fillText(wrap(ctx, detail, maxW, 1)[0], PAD, mid + small + 6)
  })

  // Rodapé
  ctx.font = `700 24px ${TEXT}`
  ctx.fillStyle = 'rgba(255,244,236,0.6)'
  ctx.textAlign = 'center'
  const note = c.rows.some((r) => r.source && r.source !== 'oficial' && r.source !== 'pessoal')
    ? `Provas maiores: trecho mais rápido de ${effortLabel(c.km)}${c.approx ? ' · ≈ estimado' : ''} · PaceOn`
    : 'Tempos líquidos · PaceOn'
  ctx.fillText(wrap(ctx, note, inner, 1)[0], W / 2, FEED.h - 56)
  ctx.textAlign = 'left'
  return canvas
}
