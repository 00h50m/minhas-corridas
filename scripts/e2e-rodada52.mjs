// Rodada 52: Painel da atleta, fase 7 — fadiga muscular (estimativa): corpo 2D e 3D pintados por estado,
// seleção de músculo, sem registro ≠ descansado, exercícios sem músculo conhecido e os créditos do modelo 3D.
// Data fixa: 28/12/2026 15:00. Uso: npm run build && npx vite preview --port 4173 & node scripts/e2e-rodada52.mjs
import puppeteer from 'puppeteer-core'

const BASE = process.env.BASE || 'http://localhost:4173'
const SHOTS = process.env.SHOTS || 'shots'
const ok = (m) => console.log('✓ ' + m)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const p = await browser.newPage()
await p.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
await p.emulateTimezone('America/Sao_Paulo')
await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }])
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
const seed = (workouts, races = [], view = '2d') => p.evaluate((w, r, v) => { localStorage.clear(); localStorage.setItem('minhas-corridas:v1', JSON.stringify({ version: 2, races: r, goals: [], workouts: w })); localStorage.setItem('minhas-corridas:instalar-dispensado', String(Date.now())); localStorage.setItem('minhas-corridas:corpo-vista', v) }, workouts, races, view)
const fill = (m) => p.$eval(`.body2d [data-m="${m}"]`, (e) => e.getAttribute('fill'))
const scrollTo = async (sel) => { await p.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'start' }), sel); await wait(250) }

await p.goto(BASE + '/', { waitUntil: 'networkidle0' })

// 1. Sem treinos nos últimos 7 dias: sem registro (cinza), não “descansado”
await seed([{ id: 'old', name: 'Rodagem', date: '2026-12-10', sport: 'corrida', status: 'feito', result: { elapsedSec: 3600 } }])
await p.goto(BASE + '/painel', { waitUntil: 'networkidle0' })
await p.waitForSelector('[data-testid=fatigue-card]')
await has('[data-testid=fat-empty]', ['Sem treinos nos últimos 7 dias', 'sem registro'])
const none = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--fat-none').trim())
if ((await fill('quads')) !== none) throw new Error('Sem registro deveria ficar cinza')
if (await p.$('[data-testid=fat-list]')) throw new Error('Sem dados não deveria listar estados')
ok('Sem treinos nos últimos 7 dias: corpo cinza, “sem registro” (não “descansado”), sem contagem')

// 2. Perna hoje + corrida longa ontem + braço há 3 dias + um exercício desconhecido + treino sem dados
const W = [
  { id: 'g1', name: 'Treino A', date: '2026-12-28', sport: 'academia', status: 'feito', exercises: [{ name: 'Agachamento livre', sets: 4 }, { name: 'Leg press', sets: 3 }, { name: 'Cadeira extensora', sets: 3 }, { name: 'Movimento novo', sets: 2 }] },
  { id: 'r1', name: 'Longão', date: '2026-12-27', sport: 'corrida', status: 'feito', result: { elapsedSec: 6000, distanceKm: 14, effort: 7 } },
  { id: 'g2', name: 'Treino B', date: '2026-12-25', sport: 'academia', status: 'feito', exercises: [{ name: 'Rosca direta', sets: 4 }, { name: 'Tríceps testa', sets: 4 }] },
  { id: 'g3', name: 'Treino C', date: '2026-12-26', sport: 'academia', status: 'feito' }
]
await seed(W)
await p.goto(BASE + '/painel', { waitUntil: 'networkidle0' })
await p.waitForSelector('[data-testid=fat-counts]')
await has('[data-testid=fat-counts]', ['fatigado', 'recuperando', 'descansados'])
await has('[data-testid=fat-list]', ['Quadríceps', 'Fatigado', 'Panturrilhas'])
await has('[data-testid=fat-unknown]', ['Movimento novo'])
await has('[data-testid=fat-skipped]', ['1 treino feito sem tempo (registrado ou planejado) ou exercícios não entra'])
const hot = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--fat-hot').trim())
const rest = await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--fat-rest').trim())
if ((await fill('quads')) !== hot) throw new Error('Quadríceps deveria estar fatigado (cor)')
if ((await fill('chest')) !== rest) throw new Error('Peito deveria estar descansado (cor)')
if ((await fill('biceps')) !== rest) throw new Error('Bíceps (há 3 dias) deveria estar descansado')
await scrollTo('[data-testid=fatigue-card]')
await p.screenshot({ path: `${SHOTS}/r52-2d.png` })
ok('2D: quadríceps fatigado (perna hoje + longão ontem), peito e bíceps (há 3 dias) descansados; exercício desconhecido e treino sem dados avisados')

// 3. Tocar no músculo (2D) mostra os detalhes
await p.$eval('.body2d [data-m="quads"]', (e) => e.dispatchEvent(new MouseEvent('click', { bubbles: true })))
await has('[data-testid=fat-detail]', ['Quadríceps', 'Fatigado', 'Volta a descansado em cerca de', '28/12 · Treino A · 10 séries (pela ficha)', '27/12 · Longão · 100 min'])
await tap('[data-testid=fat-row-calves]')
await has('[data-testid=fat-detail]', ['Panturrilhas', '27/12 · Longão'])
await p.$eval('.body2d [data-m="back"]', (e) => e.dispatchEvent(new MouseEvent('click', { bubbles: true })))
await has('[data-testid=fat-detail]', ['Costas', 'Descansado', 'Nenhum estímulo registrado nos últimos 7 dias'])
await p.$eval('.body2d [data-m="chest"]', (e) => e.dispatchEvent(new MouseEvent('click', { bubbles: true })))
await has('[data-testid=fat-detail]', ['Peito', 'Descansado', '25/12 · Treino B · 8 séries']) // tríceps testa ajuda o peito
await p.$eval('[data-testid=fat-detail]', (e) => e.scrollIntoView({ block: 'center' })); await wait(150)
await p.screenshot({ path: `${SHOTS}/r52-detalhe.png` })
ok('Tocar no músculo (corpo ou lista): estado, quando volta a descansado e os últimos estímulos')

// 4. 3D: carrega o modelo sob demanda e pinta
const glb = []
p.on('response', (r) => { if (r.url().includes('/anatomia/atleta.glb')) glb.push(r.status()) })
if (glb.length) throw new Error('O 2D não deveria baixar o modelo 3D')
await tap('[data-testid=fat-3d]')
await p.waitForSelector('[data-testid=body-3d][data-ready="1"], [data-testid=fat-3d-failed]', { timeout: 60000 })
if (await p.$('[data-testid=fat-3d-failed]')) throw new Error('O 3D não abriu no navegador de teste')
if (!glb.includes(200)) throw new Error('Modelo 3D não foi baixado')
if ((await p.evaluate(() => localStorage.getItem('minhas-corridas:corpo-vista'))) !== '3d') throw new Error('Escolha 3D não ficou guardada')
await wait(800)
await scrollTo('[data-testid=fatigue-card]')
const shot = await (await p.$('[data-testid=body-3d]')).screenshot({ encoding: 'base64' })
const painted = await p.evaluate(async (b64, hotC) => {
  const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode()
  const g = document.createElement('canvas'); g.width = img.width; g.height = img.height; const x = g.getContext('2d'); x.drawImage(img, 0, 0)
  const d = x.getImageData(0, 0, g.width, g.height).data; let n = 0
  for (let i = 0; i < d.length; i += 16) { const r = d[i], gg = d[i + 1], b = d[i + 2]; if (r > 150 && gg < 140 && b < 120) n++ } // tons de laranja (fatigado)
  return n
}, shot)
if (painted < 200) throw new Error('O 3D não mostra músculo fatigado (laranja): ' + painted)
await (await p.$('[data-testid=body-3d]')).screenshot({ path: `${SHOTS}/r52-3d.png` })
ok(`3D: modelo baixado só ao escolher 3D, pintado (${painted} pontos em laranja = fatigado) e a escolha guardada`)

// 5. Créditos do modelo
await tap('[data-testid=fat-credits]')
await p.waitForSelector('[data-testid=credits]')
await has('[data-testid=credits]', ['atleta.glb', 'Gavu', 'gavu-dashboards v1.0.2', 'Écorché', 'Charleeh', 'BodyParts3D', 'Database Center for Life Science', 'Z-Anatomy', 'Gauthier Kervyn', 'BodyExplorer', 'CC BY-SA 4.0', 'Mudanças feitas pelo PaceOn', 'Three.js', 'MIT', 'ECharts', 'Apache'])
const links = await p.$$eval('[data-testid=credits] a', (as) => as.map((a) => a.getAttribute('href')))
for (const l of ['https://creativecommons.org/licenses/by-sa/4.0/', '/anatomia/CC-BY-SA-4.0.txt', '/anatomia/ATTRIBUTION.md', '/anatomia/creditos.txt']) if (!links.includes(l)) throw new Error('Falta o link ' + l)
for (const f of ['/anatomia/CC-BY-SA-4.0.txt', '/anatomia/creditos.txt', '/anatomia/ATTRIBUTION.md']) {
  const st = await p.evaluate((u) => fetch(u).then((r) => r.status + ':' + r.headers.get('content-type')), f)
  if (!st.startsWith('200') || /text\/html/.test(st)) throw new Error(`${f} não está publicado: ${st}`)
}
await p.screenshot({ path: `${SHOTS}/r52-creditos.png` })
await p.goto(BASE + '/ajustes', { waitUntil: 'networkidle0' })
if (!(await p.$('a[href="/creditos"]'))) throw new Error('Ajustes sem link para os créditos')
ok('Créditos: cadeia de autoria, licença CC BY-SA 4.0 com link, mudanças, arquivos publicados e link em Ajustes')

if (errors.length) throw new Error('Erros no console:\n' + errors.join('\n'))
await browser.close()
ok('Sem erros no console')
