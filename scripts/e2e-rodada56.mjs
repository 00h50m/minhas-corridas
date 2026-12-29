// Rodada 56: corpo com período — “Agora” (fadiga) × “7 dias” e “28 dias” (carga do período, sem recuperação),
// e treino feito sem tempo contando pelo planejado. Data fixa: 28/12/2026 15:00.
// Uso: npm run build && npx vite preview --port 4173 & node scripts/e2e-rodada56.mjs
import puppeteer from 'puppeteer-core'

const BASE = process.env.BASE || 'http://localhost:4173'
const SHOTS = process.env.SHOTS || 'shots'
const ok = (m) => console.log('✓ ' + m)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await browser.newPage()
await p.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
await p.emulateTimezone('America/Sao_Paulo')
await p.evaluateOnNewDocument(() => {
  const fixed = Date.parse('2026-12-28T18:00:00Z')
  const Real = Date
  class FakeDate extends Real { constructor(...a) { super(...(a.length ? a : [fixed])) } static now() { return fixed } }
  window.Date = FakeDate
})
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => m.type() === 'error' && !/Failed to load resource|ERR_|WebGL|GPU stall/.test(m.text()) && errors.push(m.text()))
const T = (sel = 'body') => p.$eval(sel, (e) => e.innerText.replace(/\s+/g, ' '))
const has = async (sel, list) => { const t = (await T(sel)).toLowerCase(); for (const x of list) if (!t.includes(x.toLowerCase())) throw new Error(`Em ${sel} faltou “${x}”:\n${t.slice(0, 2000)}`) }
const tap = async (sel) => { await p.waitForSelector(sel); await p.$eval(sel, (e) => e.dispatchEvent(new MouseEvent('click', { bubbles: true }))) }
const v = (name) => p.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name)
const fill = (m) => p.$eval(`.body2d [data-m="${m}"]`, (e) => e.getAttribute('fill'))

// Perna forte há 5 dias, costas há 20 dias, uma bike feita sem tempo (vale o planejado) ontem
const W = [
  { id: 'g1', name: 'Treino A', date: '2026-12-23', sport: 'academia', status: 'feito', exercises: [{ name: 'Agachamento', sets: 4 }, { name: 'Leg press', sets: 4 }, { name: 'Cadeira extensora', sets: 3 }] },
  { id: 'g2', name: 'Treino B', date: '2026-12-08', sport: 'academia', status: 'feito', exercises: [{ name: 'Puxada frontal', sets: 4 }, { name: 'Remada baixa', sets: 4 }] },
  { id: 'b1', name: 'Bike leve', date: '2026-12-27', sport: 'bike', status: 'feito', plannedMin: 40 }
]
await p.goto(BASE + '/', { waitUntil: 'networkidle0' })
await p.evaluate((w) => { localStorage.clear(); localStorage.setItem('minhas-corridas:v1', JSON.stringify({ version: 2, races: [], goals: [], workouts: w })); localStorage.setItem('minhas-corridas:instalar-dispensado', String(Date.now())); localStorage.setItem('minhas-corridas:corpo-vista', '2d') }, W)
await p.goto(BASE + '/painel', { waitUntil: 'networkidle0' })
await p.waitForSelector('[data-testid=fat-mode]')

// 1. Agora: perna já recuperou; a bike sem tempo entrou pelo planejado
if ((await p.$eval('[data-testid=fat-mode-agora]', (e) => e.getAttribute('aria-pressed'))) !== 'true') throw new Error('Padrão deveria ser Agora')
if ((await fill('back')) !== (await v('--fat-rest'))) throw new Error('Costas (20 dias) agora: descansado')
if (await p.$('[data-testid=fat-skipped]')) throw new Error('A bike sem tempo deveria contar pelo planejado')
await tap('.body2d [data-m="quads"]')
await has('[data-testid=fat-detail]', ['Quadríceps', 'Bike leve', '40 min (pelo planejado)', 'Treino A'])
ok('Agora: fadiga de hoje; bike feita sem tempo conta pelos 40 min planejados e diz “pelo planejado”')

// 2. 7 dias: perna aparece como muito trabalhada, costas não trabalhadas
await tap('[data-testid=fat-mode-7]')
await p.waitForSelector('[data-testid=fat-load-sum]')
await has('[data-testid=fat-load-sum]', ['últimos 7 dias', 'sem descontar a recuperação'])
await has('[data-testid=fat-legend]', ['Muito trabalhado', 'Trabalhado', 'Pouco', 'Não trabalhado'])
if ((await fill('quads')) !== (await v('--load-hi'))) throw new Error('Quadríceps em 7 dias: muito trabalhado')
if ((await fill('back')) !== (await v('--fat-none'))) throw new Error('Costas em 7 dias: não trabalhado')
await has('[data-testid=fat-list]', ['Quadríceps', '2 treinos', 'Glúteos'])
await tap('[data-testid=fat-row-quads]')
await has('[data-testid=fat-detail]', ['Muito trabalhado', '2 treinos nos últimos 7 dias', 'Treino A'])
await p.evaluate(() => document.querySelector('[data-testid=fatigue-card]').scrollIntoView({ block: 'start' }))
await wait(250)
await p.screenshot({ path: `${SHOTS}/r56-carga-7.png` })
ok('7 dias: perna de 5 dias atrás pintada como muito trabalhada; costas (20 dias) não trabalhada; lista e detalhe por treinos')

// 3. 28 dias: costas entram
await tap('[data-testid=fat-mode-28]')
await p.waitForFunction(() => document.querySelector('[data-testid=fat-load-sum]')?.innerText.includes('28 dias'))
if ((await fill('back')) === (await v('--fat-none'))) throw new Error('Costas em 28 dias deveria aparecer')
await has('[data-testid=fat-list]', ['Costas'])
ok('28 dias: o treino de costas de 20 dias atrás aparece no corpo')

// 4. A escolha fica guardada; sem treinos no período, cinza
await p.reload({ waitUntil: 'networkidle0' })
await p.waitForSelector('[data-testid=fat-load-sum]')
if ((await p.$eval('[data-testid=fat-mode-28]', (e) => e.getAttribute('aria-pressed'))) !== 'true') throw new Error('Período não ficou guardado')
await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('minhas-corridas:v1')); s.workouts = []; localStorage.setItem('minhas-corridas:v1', JSON.stringify(s)) })
await p.reload({ waitUntil: 'networkidle0' })
await has('[data-testid=fat-empty]', ['últimos 28 dias', 'sem registro'])
ok('O período escolhido fica guardado; sem treinos no período o corpo fica cinza (sem registro)')

if (errors.length) throw new Error('Erros na página:\n' + errors.join('\n'))
await browser.close()
console.log('\nRodada 56: 0 falhas')
