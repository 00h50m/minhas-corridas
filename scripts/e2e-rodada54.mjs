// Rodada 54: Painel da atleta, fase 9 — prontidão 0 a 100: número do dia, o que descontou, tendência de 7 dias,
// 28 dias e o estado sem dados (sem número). Data fixa: 28/12/2026.
// Uso: npm run build && npx vite preview --port 4173 & node scripts/e2e-rodada54.mjs
import puppeteer from 'puppeteer-core'

const BASE = process.env.BASE || 'http://localhost:4173'
const SHOTS = process.env.SHOTS || 'shots'
const ok = (m) => console.log('✓ ' + m)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] })
const p = await browser.newPage()
await p.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
await p.emulateTimezone('America/Sao_Paulo')
await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }])
const FIXED = Date.parse('2026-12-28T15:00:00Z')
await p.evaluateOnNewDocument((fixed) => {
  const Real = Date
  class FakeDate extends Real { constructor(...a) { super(...(a.length ? a : [fixed])) } static now() { return fixed } }
  window.Date = FakeDate
}, FIXED)
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text()) && errors.push(m.text()))
const T = (sel = 'body') => p.$eval(sel, (e) => e.innerText.replace(/\s+/g, ' '))
const has = async (sel, list) => { const t = (await T(sel)).toLowerCase(); for (const x of list) if (!t.includes(x.toLowerCase())) throw new Error(`Em ${sel} faltou “${x}”:\n${t.slice(0, 2000)}`) }
const tap = async (sel) => { await p.waitForSelector(sel); await p.$eval(sel, (e) => e.click()) }
const shift = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10)
const TODAY = '2026-12-28'
await p.setRequestInterception(true)
p.on('request', (r) => (r.url().includes('/api/garmin') ? r.respond({ status: 200, contentType: 'application/json', body: '{"activities":[],"days":[]}' }) : r.continue()))
const recent = new Date(FIXED - 600e3).toISOString()
const seed = (wellness, workouts = []) => p.evaluate((wl, ws, at) => {
  localStorage.clear()
  localStorage.setItem('minhas-corridas:v1', JSON.stringify({ version: 2, races: [], goals: [], workouts: ws }))
  localStorage.setItem('minhas-corridas:instalar-dispensado', String(Date.now()))
  if (wl) localStorage.setItem('minhas-corridas:garmin', JSON.stringify({ key: 'gk_TESTE_chave_0123456789', done: [], pending: [], races: [], lastSync: at, wellness: wl, wellnessAt: at }))
}, wellness, workouts, recent)

await p.goto(BASE + '/', { waitUntil: 'networkidle0' })

// 1. Sem relógio: sem número
await seed(null)
await p.goto(BASE + '/painel', { waitUntil: 'networkidle0' })
await has('[data-testid=readiness-card]', ['Sem dados suficientes', 'Conecte o Garmin'])
if ((await p.$eval('.rs-num', (e) => e.textContent)) !== '—') throw new Error('Sem dados não pode ter número')
ok('Sem relógio: “sem dados suficientes”, sem número')

// 2. Dia abaixo do normal + treino forte ontem
const days = {}
for (let i = 1; i <= 28; i++) days[shift(TODAY, -i)] = { sleepSec: 7.5 * 3600, rhr: 52, hrv: 50, bbWake: 75 }
for (let i = 1; i <= 6; i++) days[shift(TODAY, -i)] = { sleepSec: 6.5 * 3600, rhr: 54, hrv: 47, bbWake: 62 }
days[TODAY] = { sleepSec: 6.5 * 3600, sleepScore: 70, rhr: 55, hrv: 44, hrvLow: 45, hrvHigh: 60, hrvStatus: 'low', bbWake: 60 }
const workouts = [{ id: 'g1', name: 'Treino A', date: shift(TODAY, -1), sport: 'academia', status: 'feito', exercises: [{ name: 'Agachamento', sets: 4 }, { name: 'Rosca direta', sets: 3 }], result: { effort: 8 } }]
await seed(days, workouts)
await p.goto(BASE + '/painel', { waitUntil: 'networkidle0' })
await p.waitForSelector('[data-testid=rs-parts]')
await has('[data-testid=rs-sono]', ['Sono', '6h30 (nota 70)', 'a menos que o seu normal'])
await has('[data-testid=rs-hrv]', ['HRV', '44 ms (faixa normal 45–60 ms)', '−8'])
await has('[data-testid=rs-fcr]', ['FC de repouso', '55 bpm (normal'])
await has('[data-testid=rs-energia]', ['Energia ao acordar', 'Body Battery 60', '−5'])
await has('[data-testid=rs-app]', ['Fadiga e esforço', 'maior esforço nos 2 dias anteriores 8/10'])
const pts = await p.$$eval('[data-testid=rs-parts] .rs-pts', (xs) => xs.map((x) => Number(x.textContent.replace('−', '')) || 0))
const score = Number(await p.$eval('.rs-num', (e) => e.textContent))
if (score !== 100 - pts.reduce((a, b) => a + b, 0)) throw new Error(`Número (${score}) não bate com os descontos (${pts})`)
const level = await T('[data-testid=rs-level]')
const want = score >= 75 ? 'Pronta' : score >= 50 ? 'Moderada' : 'Pegar leve'
if (level !== want) throw new Error(`Faixa errada: ${score} → ${level}`)
await has('[data-testid=readiness-card]', ['Média 7 dias', 'abaixo da semana anterior', 'Não é diagnóstico', 'procure um profissional'])
await p.evaluate(() => window.scrollTo(0, document.querySelector('[data-testid=readiness-card]').getBoundingClientRect().top + window.scrollY - 140))
await wait(200)
await p.screenshot({ path: `${SHOTS}/r54-prontidao.png` })
ok(`Prontidão ${score} (${level}) = 100 − os descontos mostrados (${pts.join(', ')}); cada um explicado e a média de 7 dias abaixo da semana anterior`)

// 3. 28 dias
await tap('[data-testid=rs-hist-toggle]')
const bars = await p.$$eval('[data-testid=rs-hist] .wt-bar', (xs) => xs.map((x) => x.className))
if (bars.length !== 28 || bars.filter((c) => /none/.test(c)).length) throw new Error('28 dias errados: ' + bars.length)
ok('28 dias em barras')

// 4. Só um sinal do relógio hoje: sem número, mas a parte do app aparece
days[TODAY] = { rhr: 55 }
await seed(days, workouts)
await p.goto(BASE + '/painel', { waitUntil: 'networkidle0' })
await has('[data-testid=readiness-card]', ['Sem dados suficientes', 'são precisos 2 deles', 'Fadiga e esforço'])
if ((await p.$eval('.rs-num', (e) => e.textContent)) !== '—') throw new Error('Com 1 sinal não pode ter número')
ok('Com só 1 sinal do relógio hoje: sem número (não inventa), e a parte do app continua visível')

if (errors.length) throw new Error('Erros no console:\n' + errors.join('\n'))
await browser.close()
ok('Sem erros no console')
