// Rodada 53: Painel da atleta, fase 8 — relógio (energia, sono, HRV, FC de repouso: atual, 7 dias e 28 dias)
// e integrações (status, última sincronização, atualizar agora). Garmin simulado. Data fixa: 28/12/2026.
// Uso: npm run build && npx vite preview --port 4173 & node scripts/e2e-rodada53.mjs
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
const KEY = 'gk_TESTE_chave_pessoal_0123456789'

// 28 dias: semana atual dorme menos, HRV mais baixa e FC de repouso mais alta; um dia sem registro
const days = {}
for (let i = 27; i >= 0; i--) {
  const d = shift(TODAY, -i)
  const cur = i < 7
  days[d] = { sleepSec: cur ? 6 * 3600 + 600 : 7.5 * 3600, sleepScore: cur ? 62 : 80, bbWake: cur ? 55 : 75, rhr: cur ? 56 : 52, hrv: cur ? 44 : 51, hrvWeek: 47, hrvLow: 45, hrvHigh: 60 }
}
delete days[shift(TODAY, -3)]
days[TODAY].hrvStatus = 'low'
const apiCalls = []
await p.setRequestInterception(true)
p.on('request', (r) => {
  if (!r.url().includes('/api/garmin')) return r.continue()
  const b = JSON.parse(r.postData() || '{}')
  apiCalls.push(b.action)
  if (b.key !== KEY) return r.respond({ status: 401, contentType: 'application/json', body: '{"error":"chave"}' })
  if (b.action === 'list') return r.respond({ status: 200, contentType: 'application/json', body: '{"activities":[]}' })
  if (b.action === 'wellness') return r.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ days: [{ date: TODAY, sleepSec: 6 * 3600 + 600, bbWake: 55, bbLast: 41, rhr: 56, hrv: 44, hrvStatus: 'low', hrvLow: 45, hrvHigh: 60 }] }) })
  return r.respond({ status: 400, body: '{}' })
})
const seed = (garmin) => p.evaluate((g) => { localStorage.clear(); localStorage.setItem('minhas-corridas:v1', JSON.stringify({ version: 2, races: [], goals: [], workouts: [] })); localStorage.setItem('minhas-corridas:instalar-dispensado', String(Date.now())); if (g) localStorage.setItem('minhas-corridas:garmin', JSON.stringify(g)) }, garmin)
const scrollTo = async (sel) => { await p.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), sel); await wait(200) }

await p.goto(BASE + '/', { waitUntil: 'networkidle0' })

// 1. Sem Garmin: estado vazio e integração desligada
await seed(null)
await p.goto(BASE + '/painel', { waitUntil: 'networkidle0' })
await has('[data-testid=watch-empty]', ['Sem dados do relógio', 'Conecte o Garmin', 'HRV'])
await has('[data-testid=integrations]', ['Não conectado neste aparelho', 'Conectar o Garmin', 'Está tudo ligado?'])
if ((await p.$eval('[data-testid=int-garmin]', (e) => e.dataset.status)) !== 'off') throw new Error('Garmin deveria estar desligado')
ok('Sem Garmin: “sem dados do relógio” (nenhum número inventado) e integração desligada com o caminho para conectar')

// 2. Com Garmin: valores atuais, 7 dias × anteriores
const hourAgo = new Date(FIXED - 600e3).toISOString()
await seed({ key: KEY, done: [], pending: [], races: [], lastSync: hourAgo, wellness: days, wellnessAt: hourAgo })
await p.goto(BASE + '/painel', { waitUntil: 'networkidle0' })
await p.waitForSelector('[data-testid=watch-card]')
await has('[data-testid=wt-energia]', ['Energia', '55', 'ao acordar', '7 dias: 55', 'abaixo da semana anterior'])
await has('[data-testid=wt-sono]', ['Sono', '6h10', 'hoje', '7 dias: 6h10', 'abaixo da semana anterior'])
await has('[data-testid=wt-hrv]', ['HRV', '44', 'ms', 'baixa', 'abaixo da semana anterior'])
await has('[data-testid=wt-fcr]', ['FC de repouso', '56', 'bpm', 'acima da semana anterior'])
await has('[data-testid=int-garmin]', ['Última sincronização há 10 min'])
await has('[data-testid=int-wellness]', ['Última sincronização há 10 min'])
ok('Relógio: energia 55 ao acordar, sono 6h10, HRV 44 ms (baixa), FC 56 bpm, cada um com a média de 7 dias e a comparação com a semana anterior')

// 3. Histórico de 28 dias (HRV), com o dia sem registro vazio
await tap('[data-testid=wt-hrv]')
await has('[data-testid=wt-hist]', ['HRV', 'média da última noite', 'últimos 28 dias', 'Média 7 dias 44 (6 dias)', '7 anteriores 51', 'Seu normal (Garmin): 45–60 ms'])
const bars = await p.$$eval('[data-testid=wt-hist] .wt-bar', (xs) => xs.map((x) => [x.dataset.date, x.className]))
if (bars.length !== 28 || !/none/.test(bars.find(([d]) => d === shift(TODAY, -3))[1])) throw new Error('Histórico de 28 dias errado')
await scrollTo('[data-testid=watch-card]')
await p.screenshot({ path: `${SHOTS}/r53-relogio.png` })
ok('Tocar na HRV: 28 dias em barras (o dia sem registro fica vazio), médias e o normal que a Garmin calcula')

// 4. Atualizar agora: busca atividades e bem-estar; energia passa a ser a de agora
apiCalls.length = 0
await tap('[data-testid=int-refresh]')
await p.waitForFunction(() => document.querySelector('[data-testid=integrations]')?.innerText.includes('Atualizado.'), { timeout: 15000 })
if (!apiCalls.includes('list') || !apiCalls.includes('wellness')) throw new Error('Atualizar deveria buscar atividades e bem-estar: ' + apiCalls)
await has('[data-testid=wt-energia]', ['41', 'agora'])
await has('[data-testid=int-wellness]', ['agora há pouco'])
const ls = await p.evaluate(() => JSON.parse(localStorage.getItem('minhas-corridas:garmin')))
if (ls.key !== KEY) throw new Error('A chave deveria continuar só neste aparelho')
await scrollTo('[data-testid=integrations]')
await p.screenshot({ path: `${SHOTS}/r53-integracoes.png` })
ok('“Atualizar agora”: busca atividades e sono/energia/HRV; a energia passa a ser a de agora (41) e a sincronização fica “agora há pouco”')

await tap('[data-testid=int-status]')
await p.waitForSelector('[data-testid=setup-status]')
await has('[data-testid=st-garmin]', ['Conectado'])
ok('“Está tudo ligado?” abre o painel completo, com o Garmin conectado')

if (errors.length) throw new Error('Erros no console:\n' + errors.join('\n'))
await browser.close()
ok('Sem erros no console')
