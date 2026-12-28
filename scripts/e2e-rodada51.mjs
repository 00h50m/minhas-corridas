// Rodada 51: Painel da atleta, fase 6 — registro rápido em 3 toques (o quê → tempo → esforço 0 a 10),
// o planejado do dia, “Ontem”, esforço e sequência (último, média de 7 dias, 28 dias) e o esforço no treino.
// Data fixa: 28/12/2026. Uso: npm run build && npx vite preview --port 4173 & node scripts/e2e-rodada51.mjs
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
await p.evaluateOnNewDocument(() => {
  const fixed = Date.parse('2026-12-28T15:00:00Z')
  const Real = Date
  class FakeDate extends Real { constructor(...a) { super(...(a.length ? a : [fixed])) } static now() { return fixed } }
  window.Date = FakeDate
})
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text()) && errors.push(m.text()))
const T = (sel = 'body') => p.$eval(sel, (e) => e.innerText.replace(/\s+/g, ' '))
const has = async (sel, list) => { const t = (await T(sel)).toLowerCase(); for (const x of list) if (!t.includes(x.toLowerCase())) throw new Error(`Em ${sel} faltou “${x}”:\n${t.slice(0, 2000)}`) }
const tap = async (sel) => { await p.waitForSelector(sel); await p.$eval(sel, (e) => e.click()) }
const store = () => p.evaluate(() => JSON.parse(localStorage.getItem('minhas-corridas:v1')))
const seed = (races, workouts = []) => p.evaluate((r, w) => { localStorage.clear(); localStorage.setItem('minhas-corridas:v1', JSON.stringify({ version: 2, races: r, goals: [], workouts: w })); localStorage.setItem('minhas-corridas:instalar-dispensado', String(Date.now())); localStorage.setItem('minhas-corridas:perfil', JSON.stringify({ data: { name: 'Corredora Exemplo' } })) }, races, workouts)

const next = { id: 'b', name: 'Prova Exemplo B', status: 'inscrita', state: 'SP', city: 'Jundiaí', date: '2027-01-25', distanceKm: 5, targetTime: 1530 }
const run = (id, date, status, o = {}) => ({ id, name: 'Rodagem', date, sport: 'corrida', status, items: [{ id: id + 's', type: 'corrida', duration: { kind: 'time', value: 2400 }, target: { kind: 'none', min: null, max: null } }], ...o })

await p.goto(BASE + '/', { waitUntil: 'networkidle0' })
await seed([next], [
  run('e1', '2026-12-16', 'feito', { result: { elapsedSec: 2400, effort: 4 } }), run('e2', '2026-12-18', 'feito', { result: { elapsedSec: 2400, effort: 4 } }),
  run('e3', '2026-12-23', 'feito', { result: { elapsedSec: 2400, effort: 6 } }), run('e4', '2026-12-26', 'feito', { result: { elapsedSec: 2400, distanceKm: 7, effort: 7, garminId: '55' } }),
  run('hoje', '2026-12-28', 'planejado', { name: 'Intervalado curto' })
])

// 1. Esforço e sequência
await p.goto(BASE + '/painel', { waitUntil: 'networkidle0' })
await p.waitForSelector('[data-testid=effort-card]')
await has('[data-testid=ef-last]', ['7', 'último', 'forte', '26/12'])
await has('[data-testid=ef-avg]', ['6,5', 'média 7 dias (2)', 'acima dos 7 dias anteriores'])
await has('[data-testid=ef-streak]', ['2', 'semanas seguidas com treino'])
const bars = await p.$$eval('[data-testid=ef-bars] .ef-bar', (xs) => xs.map((x) => [x.dataset.date, x.className]))
if (bars.length !== 28 || !/none/.test(bars.find(([d]) => d === '2026-12-27')[1]) || /none/.test(bars.find(([d]) => d === '2026-12-26')[1])) throw new Error('Barras de 28 dias erradas')
ok('Esforço: último 7 (forte, 26/12), média 7 dias 6,5 acima da semana anterior, 2 semanas seguidas, 28 dias em barras (dia sem registro vazio)')

// 2. Registro rápido: o planejado de hoje em 3 toques
await tap('[data-testid=quick-log-open]')
await p.waitForSelector('[data-testid=quick-log]')
await has('[data-testid=quick-log]', ['Passo 1 de 3', 'Planejado para hoje', 'Intervalado curto', '40 min', 'Corrida', 'Musculação', 'Bike'])
await p.screenshot({ path: `${SHOTS}/r51-passo1.png` })
await tap('[data-testid=ql-planned]') // toque 1
await has('[data-testid=quick-log]', ['Passo 2 de 3', '40 min', 'planejado'])
await p.screenshot({ path: `${SHOTS}/r51-passo2.png` })
await tap('[data-testid=ql-min-planned]') // toque 2
await has('[data-testid=quick-log]', ['Passo 3 de 3', 'Toque para salvar', 'Intervalado curto · 40 min', 'completam este registro'])
await p.screenshot({ path: `${SHOTS}/r51-passo3.png` })
await tap('[data-testid=ql-e0]') // toque 3: esforço 0 também vale
await p.waitForFunction(() => !document.querySelector('[data-testid=quick-log]'))
let st = await store()
let w = st.workouts.find((x) => x.id === 'hoje')
if (w.status !== 'feito' || w.origin !== 'manual' || w.result.effort !== 0 || w.result.elapsedSec !== 2400) throw new Error('Planejado de hoje não ficou feito: ' + JSON.stringify(w))
if (st.workouts.length !== 5) throw new Error('Não deveria criar outro treino')
await has('[data-testid=ef-last]', ['0', 'nada', '28/12'])
await has('[data-testid=ef-streak]', ['3', 'semanas seguidas']) // o treino de hoje conta a semana atual
ok('Registro rápido em 3 toques: “Intervalado curto” (planejado de hoje) → 40 min → esforço 0; marcou o mesmo treino como feito, origem manual, sem criar outro')

// 3. Avulso ontem: Musculação, 45 min, esforço 8
await tap('[data-testid=quick-log-open]')
await tap('[data-testid=ql-date-ontem]')
await has('[data-testid=quick-log]', ['Corrida'])
await tap('[data-testid=ql-sport-academia]')
await tap('[data-testid=ql-min-45]')
await tap('[data-testid=ql-e8]')
await p.waitForFunction(() => !document.querySelector('[data-testid=quick-log]'))
st = await store()
w = st.workouts.find((x) => x.sport === 'academia')
if (!w || w.date !== '2026-12-27' || w.status !== 'feito' || w.origin !== 'manual' || w.result.effort !== 8 || w.result.elapsedSec !== 2700) throw new Error('Avulso de ontem errado: ' + JSON.stringify(w))
await has('[data-testid=painel-week-gym]', ['sem musculação']) // ontem foi na semana passada (domingo)
ok('Avulso em 3 toques (Ontem): Musculação → 45 min → esforço 8, registrado em 27/12 como manual')

// 4. Outro tempo e voltar
await tap('[data-testid=quick-log-open]')
await tap('[data-testid=ql-sport-bike]')
await p.type('[data-testid=ql-min-other]', '100')
await p.$eval('.ql-other', (f) => f.requestSubmit())
await has('[data-testid=quick-log]', ['Bike · 100 min'])
await tap('[data-testid=ql-back]')
await has('[data-testid=quick-log]', ['Passo 2 de 3'])
await tap('[data-testid=ql-back]')
await has('[data-testid=quick-log]', ['Passo 1 de 3'])
await p.keyboard.press('Escape')
await p.waitForFunction(() => !document.querySelector('[data-testid=quick-log]'))
st = await store()
if (st.workouts.some((x) => x.sport === 'bike')) throw new Error('Fechar sem escolher o esforço não deveria salvar')
ok('“Outro” tempo (100 min), voltar passo a passo e fechar sem salvar')

// 5. Esforço no treino feito (vindo do relógio) e a origem
await p.goto(BASE + '/treinos/e4', { waitUntil: 'networkidle0' })
await p.waitForSelector('[data-testid=wk-effort]')
await has('[data-testid=wk-effort]', ['Esforço 7/10 · forte', 'relógio'])
await tap('[data-testid=wk-e5]')
await has('[data-testid=wk-effort]', ['Esforço 5/10 · moderado'])
await tap('[data-testid=wk-e5]')
await has('[data-testid=wk-effort]', ['Esforço (0 a 10)'])
st = await store()
if (st.workouts.find((x) => x.id === 'e4').result.effort !== null) throw new Error('Tocar de novo deveria apagar o esforço (sem registro, não 0)')
await p.goto(BASE + '/treinos/hoje', { waitUntil: 'networkidle0' })
await has('[data-testid=wk-effort]', ['Esforço 0/10 · nada', 'registro manual'])
ok('No treino: esforço 0 a 10 (tocar de novo apaga, sem virar 0) e a origem — relógio / registro manual')

await p.goto(BASE + '/painel', { waitUntil: 'networkidle0' })
await p.evaluate(() => document.querySelector('[data-testid=effort-card]').scrollIntoView({ block: 'start' }))
await wait(200)
await p.screenshot({ path: `${SHOTS}/r51-esforco.png` })
if (errors.length) throw new Error('Erros no console:\n' + errors.join('\n'))
await browser.close()
ok('Sem erros no console')
