// Rodada 48: melhor trecho dentro da prova informado à mão (ex.: 5 km em 37:11 numa prova de 5,46 km, sem
// o arquivo do relógio): campo no resultado, validação, recorde na prova e na análise. Data fixa: 14/12/2026.
// Uso: npm run build && npx vite preview --port 4173 & node scripts/e2e-rodada48.mjs
import puppeteer from 'puppeteer-core'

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
const typeIn = async (sel, v) => { await p.$eval(sel, (e) => { e.scrollIntoView({ block: 'center' }); e.focus() }); await p.keyboard.down('Control'); await p.keyboard.press('a'); await p.keyboard.up('Control'); await p.keyboard.type(v) }
const submit = () => p.evaluate(() => document.querySelector('form button[type=submit]').click())

const races = [
  { id: 'eco', name: 'Eco XII', date: '2026-11-08', status: 'concluida', distanceKm: 5, state: 'SP', result: { isOfficial: true, officialDistanceKm: 5, netTime: 2267 } },
  { id: 'nr', name: 'Night Run', date: '2026-12-12', status: 'concluida', distanceKm: 5.46, state: 'SP', result: null },
  // importada antes do cálculo exato: só as parciais (soma dos 5 primeiros km = 38:20)
  { id: 'ant', name: 'Prova antiga', date: '2026-12-13', status: 'concluida', distanceKm: 5.46, state: 'SP', result: { isOfficial: true, officialDistanceKm: 5.46, netTime: 2392, watch: { source: 'gpx', fileName: 'a.gpx', distanceKm: 5.462, elapsedSec: 2404, splits: [460, 460, 460, 460, 460].map((sec, i) => ({ km: i + 1, sec })).concat([{ km: 5.462, sec: 173, partial: 462 }]) } } }
]
await p.goto(BASE + '/', { waitUntil: 'networkidle0' })
await p.evaluate((r) => { localStorage.clear(); localStorage.setItem('minhas-corridas:v1', JSON.stringify({ version: 2, races: r, goals: [], workouts: [] })); localStorage.setItem('minhas-corridas:instalar-dispensado', String(Date.now())) }, races)

// 1. Campo no resultado: só distâncias menores que a da prova
await p.goto(BASE + '/corridas/nr/resultado', { waitUntil: 'networkidle0' })
await p.waitForSelector('#bestTime')
await typeIn('#officialDistanceKm', '5,46')
const opts = await p.$$eval('#bestKm option', (o) => o.map((x) => x.textContent))
if (opts.join() !== '1 km,3 km,5 km') throw new Error('Distâncias: ' + opts)
await typeIn('#netTime', '3952')
// trecho mais lento que a prova inteira: recusa
await typeIn('#bestTime', '4100')
await submit()
await wait(300)
if (!(await T()).includes('mais rápido que o tempo da prova inteira')) throw new Error('Sem validação')
await typeIn('#bestTime', '3711')
await p.screenshot({ path: `${SHOTS}/r48-campo.png`, fullPage: true })
await submit()
await p.waitForFunction(() => /^\/corridas\/nr$/.test(location.pathname), { timeout: 8000 })
await p.waitForSelector('[data-testid=efforts]')
ok('Resultado: campo “Melhor trecho dentro da prova” (1, 3 ou 5 km numa prova de 5,46 km), recusa trecho mais lento que a prova')

// 2. Na prova: trecho informado, recorde sobre o oficial (37:47) e a análise
const ef = await T('[data-testid=efforts]')
for (const x of ['Melhor trecho nesta prova', '5 km', '37:11', 'informado', 'Recorde pessoal dentro da prova', 'abaixo de 37:47', 'Eco XII']) if (!ef.toLowerCase().includes(x.toLowerCase())) throw new Error(`Faltou “${x}”: ${ef}`)
if (await p.$('[data-testid=effort-pr] svg') === null) throw new Error('Sem ícone do recorde')
if (/🏅/.test(ef)) throw new Error('Emoji no lugar do ícone')
if (!(await T()).includes('Recorde nos 5 km dentro da prova')) throw new Error('Análise sem o recorde')
await p.screenshot({ path: `${SHOTS}/r48-prova.png`, fullPage: true })
ok('Na prova: “5 km 37:11 · informado”, recorde pessoal (abaixo dos 37:47 da Eco XII) e o item na análise')

// 3. Editar mantém o valor
await p.goto(BASE + '/corridas/nr/resultado', { waitUntil: 'networkidle0' })
const kept = await p.$eval('#bestTime', (e) => e.value)
if (!kept.includes('37') || !kept.includes('11')) throw new Error('Não guardou: ' + kept)
ok('Ao editar o resultado, o trecho continua lá')

// 4. Prova importada antes: valores marcados como estimativa, com o caminho para o valor exato
await p.goto(BASE + '/corridas/ant', { waitUntil: 'networkidle0' })
await p.waitForSelector('[data-testid=efforts-approx]')
const ap = await T('[data-testid=efforts]')
for (const x of ['estimados pelas parciais', '≈ 38:20', 'Valores estimados', '.FIT', 'Importar o arquivo de novo']) if (!ap.toLowerCase().includes(x.toLowerCase())) throw new Error(`Estimativa sem “${x}”: ${ap}`)
const cols = await p.$eval('.efforts-table thead tr', (tr) => [...tr.children].map((c) => Math.round(c.getBoundingClientRect().left)))
if (!(cols[1] - cols[0] > 60)) throw new Error('Cabeçalho colado: ' + cols)
await p.screenshot({ path: `${SHOTS}/r48-estimado.png`, fullPage: true })
await p.click('[data-testid=efforts-reimport]')
await p.waitForFunction(() => location.pathname === '/corridas/ant/resultado')
ok('Prova importada antes: “≈ 38:20”, aviso de valores estimados, dica do .FIT e link para importar de novo; cabeçalho da tabela alinhado')

for (const W of [320, 1280]) {
  await p.setViewport({ width: W, height: 800, isMobile: W < 1000, hasTouch: W < 1000 })
  for (const r of ['/corridas/nr', '/corridas/nr/resultado']) {
    await p.goto(BASE + r, { waitUntil: 'networkidle0' })
    const o = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    if (o > 0) throw new Error(`Rolagem lateral ${W}px ${r}: ${o}`)
  }
}
ok('320 e 1280 px: sem rolagem lateral')

await browser.close()
if (errors.length) { console.log('\nErros:\n' + errors.join('\n')); process.exit(1) }
console.log('\nTodos os testes da rodada 48 passaram.')
