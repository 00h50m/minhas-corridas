// Rodada 49 (a prova da noite está cadastrada como 5 km oficiais, 5,46 km no relógio): melhor tempo por distância (oficial ou trecho dentro de prova maior) nos Recordes, meta de tempo
// contando o trecho, aviso de novo melhor ao salvar, evolução de várias provas e imagem para o feed. Data fixa: 14/12/2026.
// Uso: npm run build && npx vite preview --port 4173 & node scripts/e2e-rodada49.mjs
import puppeteer from 'puppeteer-core'
import { writeFileSync } from 'node:fs'

const BASE = process.env.BASE || 'http://localhost:4173'
const SHOTS = process.env.SHOTS || 'shots'
const ok = (m) => console.log('✓ ' + m)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] })
const p = await browser.newPage()
await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
await p.emulateTimezone('America/Sao_Paulo')
await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }])
await p.evaluateOnNewDocument(() => {
  const fixed = Date.parse('2026-12-14T15:00:00Z')
  const Real = Date
  class FakeDate extends Real { constructor(...a) { super(...(a.length ? a : [fixed])) } static now() { return fixed } }
  window.Date = FakeDate
})
const errors = []
p.on('pageerror', (e) => errors.push(e.message))
p.on('console', (m) => m.type() === 'error' && !/Failed to load resource|ERR_/.test(m.text()) && errors.push(m.text()))
const T = (sel = 'body') => p.$eval(sel, (e) => e.innerText.replace(/\s+/g, ' '))
const has = async (sel, list) => { const t = (await T(sel)).toLowerCase(); for (const x of list) if (!t.includes(x.toLowerCase())) throw new Error(`Em ${sel} faltou “${x}”:\n${t.slice(0, 2000)}`) }
const tap = (sel) => p.$eval(sel, (e) => { e.scrollIntoView({ block: 'center' }); e.click() })

const splits = (arr) => arr.map((sec, i) => ({ km: i + 1, sec }))
const R = (o) => ({ status: 'concluida', state: 'SP', city: 'Campinas', ...o })
const races = [
  R({ id: 'ant', name: 'Corrida de Outono', date: '2026-10-04', distanceKm: 6, result: { isOfficial: true, officialDistanceKm: 6, netTime: 2900, watch: { source: 'gpx', fileName: 'a.gpx', distanceKm: 6.08, elapsedSec: 2920, splits: splits([470, 468, 466, 470, 472, 474]) } } }),
  R({ id: 'eco', name: 'Circuito Eco XII', date: '2026-11-08', distanceKm: 5, result: { isOfficial: true, officialDistanceKm: 5, netTime: 2267 } }),
  R({ id: 'blue', name: 'Blue Run 2026', date: '2026-11-22', distanceKm: 5, result: { isOfficial: true, officialDistanceKm: 5, netTime: 2397 } }),
  R({ id: 'night', name: "Women's Night Run Campinas", date: '2026-12-12', distanceKm: 5, result: { isOfficial: true, officialDistanceKm: 5, watchDistanceKm: 5.46, netTime: 2392, watch: { source: 'fit', fileName: 'n.fit', distanceKm: 5.462, elapsedSec: 2404, splits: splits([454, 453, 438, 445, 441]), best: [{ km: 1, sec: 438, from: 2 }, { km: 3, sec: 1310, from: 2 }, { km: 5, sec: 2209, from: 0.3 }] } } })
]
const goals = [{ id: 'g5', title: '5 km abaixo de 37:00', type: 'tempo', distanceKm: 5, targetValue: 2220, status: 'andamento', notes: '', unit: '', startDate: null, deadline: null }]
await p.goto(BASE + '/', { waitUntil: 'networkidle0' })
await p.evaluate((r, g) => { localStorage.clear(); localStorage.setItem('minhas-corridas:v1', JSON.stringify({ version: 2, races: r, goals: g, workouts: [] })); localStorage.setItem('minhas-corridas:instalar-dispensado', String(Date.now())); localStorage.setItem('minhas-corridas:perfil', JSON.stringify({ data: { name: 'Corredora Exemplo', city: 'Jundiaí' } })) }, races, goals)

// 1. Recordes: melhor 5 km dentro da prova maior, oficial ao lado
await p.goto(BASE + '/historico', { waitUntil: 'networkidle0' })
await p.evaluate(() => [...document.querySelectorAll('[role=tab]')].find((b) => b.innerText === 'Recordes').click())
await p.waitForSelector('[data-testid=best-times]')
await has('[data-testid=best-5]', ['5 km', '36:49', "dentro de Women's Night Run Campinas", '5 km · 5,46 no relógio', 'relógio', 'Oficial: 37:47 (Circuito Eco XII)', 'Ver a evolução (4 provas)'])
await p.screenshot({ path: `${SHOTS}/r49-recordes.png`, fullPage: true })
ok('Recordes: “Seu melhor tempo em cada distância” — 5 km 36:49 dentro da Women\'s Night Run (5,46 km, relógio), oficial 37:47 ao lado')

// 2. Meta: conta o trecho; desligar volta ao oficial
await p.goto(BASE + '/objetivos/g5', { waitUntil: 'networkidle0' })
await has('body', ['Melhor: 36:49 (pelo relógio)', 'Meta batida', "dentro de Women's Night Run Campinas", 'Melhor resultado oficial: 37:47'])
await p.screenshot({ path: `${SHOTS}/r49-meta.png`, fullPage: true })
await p.goto(BASE + '/objetivos/g5/editar', { waitUntil: 'networkidle0' })
await p.waitForSelector('#g-splits')
if (!(await p.$eval('#g-splits', (e) => e.checked))) throw new Error('Contar trecho deveria vir ligado')
await tap('#g-splits')
await p.evaluate(() => document.querySelector('form button[type=submit]').click())
await wait(500)
await p.goto(BASE + '/objetivos/g5', { waitUntil: 'networkidle0' })
await has('body', ['Melhor: 37:47', 'desligado neste objetivo'])
ok('Meta de 5 km: conta os 36:49 de dentro da prova maior (batida); com a opção desligada, volta ao oficial 37:47')

// 3. Evolução de várias provas + imagem
await p.goto(BASE + '/historico', { waitUntil: 'networkidle0' })
await p.evaluate(() => [...document.querySelectorAll('[role=tab]')].find((b) => b.innerText === 'Recordes').click())
await tap('[data-testid=best-evol-5]')
await p.waitForSelector('[data-testid=cm-table]')
const rows = await p.$$eval('[data-testid=cm-table] tbody tr', (trs) => trs.map((tr) => tr.innerText.replace(/\s+/g, ' ')))
if (rows.length !== 4 || !/Outono.*≈ 39:06/.test(rows[0]) || !/Night Run.*39:52.*36:49.*relógio/.test(rows[3])) throw new Error('Tabela: ' + JSON.stringify(rows))
await has('[data-testid=cm-gain]', ['2:17 mais rápida', 'melhor: 36:49'])
// desmarca uma, fica com 3
await tap('[data-testid=cm-blue]')
await wait(200)
if ((await p.$$('[data-testid=cm-table] tbody tr')).length !== 3) throw new Error('Não desmarcou')
await p.waitForSelector('[data-testid=cm-canvas]')
await wait(600)
const png = await p.$eval('[data-testid=cm-canvas]', (c) => [c.width, c.height, c.toDataURL('image/png')])
if (png[0] !== 1080 || png[1] !== 1350) throw new Error('Tamanho da imagem: ' + png.slice(0, 2))
writeFileSync(`${SHOTS}/r49-imagem.png`, Buffer.from(png[2].split(',')[1], 'base64'))
await p.screenshot({ path: `${SHOTS}/r49-evolucao.png`, fullPage: true })
ok('Evolução: 4 provas em ordem de data com oficial, 5 km (≈ estimado, relógio), pace e diferença; 3 escolhidas → imagem 1080×1350')

// 4. Atalhos: Histórico e Comparar levam à evolução
await p.goto(BASE + '/comparar', { waitUntil: 'networkidle0' })
await tap('[data-testid=cmp-many-link]')
await p.waitForSelector('[data-testid=compare-many]')
ok('Comparar → “Comparar 3 ou mais provas”')

// 5. Aviso de novo melhor ao salvar o resultado
await p.goto(BASE + '/corridas/night/resultado', { waitUntil: 'networkidle0' })
await p.evaluate(() => document.querySelector('form button[type=submit]').click())
await p.waitForFunction(() => /Novo melhor 5 km: 36:49, 0:58 abaixo do anterior/.test(document.body.innerText), { timeout: 5000 })
ok('Ao salvar o resultado: “Novo melhor 5 km: 36:49, 0:58 abaixo do anterior”')

for (const W of [320, 1280]) {
  await p.setViewport({ width: W, height: 800, isMobile: W < 1000, hasTouch: W < 1000 })
  for (const r of ['/evolucao?ids=ant,eco,night&km=5', '/historico']) {
    await p.goto(BASE + r, { waitUntil: 'networkidle0' })
    const o = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    if (o > 0) throw new Error(`Rolagem lateral ${W}px ${r}: ${o}`)
  }
}
ok('320 e 1280 px: sem rolagem lateral')

await browser.close()
if (errors.length) { console.log('\nErros:\n' + errors.join('\n')); process.exit(1) }
console.log('\nTodos os testes da rodada 49 passaram.')
