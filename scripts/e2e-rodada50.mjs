// Rodada 50: Painel da atleta, fases 1 a 5 — aba nova, próxima prova (dias, distância, meta) e "no rumo"
// (ritmo previsto pelas provas × meta; corridas feitas × planejadas nas últimas 4 semanas) e a semana
// (planejado × feito, km de corrida, musculação do app e do relógio) e o calendário (semana em lista e mês);
// constância (mapa do ano, semanas seguidas) e últimas atividades; desempenho por modalidade (período,
// pace = tempo total ÷ distância total, carga na musculação, zonas de FC filtradas). Data fixa: 28/12/2026.
// Uso: npm run build && npx vite preview --port 4173 & node scripts/e2e-rodada50.mjs
import puppeteer from 'puppeteer-core'

const BASE = process.env.BASE || 'http://localhost:4173'
const SHOTS = process.env.SHOTS || 'shots'
const ok = (m) => console.log('✓ ' + m)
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
const lacks = async (sel, list) => { const t = (await T(sel)).toLowerCase(); for (const x of list) if (t.includes(x.toLowerCase())) throw new Error(`Em ${sel} não deveria ter “${x}”`) }
const seed = (races, workouts = [], goals = []) => p.evaluate((r, w, g) => { localStorage.clear(); localStorage.setItem('minhas-corridas:v1', JSON.stringify({ version: 2, races: r, goals: g, workouts: w })); localStorage.setItem('minhas-corridas:instalar-dispensado', String(Date.now())); localStorage.setItem('minhas-corridas:perfil', JSON.stringify({ data: { name: 'Corredora Exemplo' } })) }, races, workouts, goals)

const done = { id: 'a', name: 'Prova Exemplo A', status: 'concluida', state: 'SP', city: 'Campinas', date: '2026-11-08', distanceKm: 5, result: { isOfficial: true, officialDistanceKm: 5, netTime: 1500 } }
const next = { id: 'b', name: 'Prova Exemplo B', status: 'inscrita', state: 'SP', city: 'Jundiaí', date: '2027-01-25', startTime: '07:00', distanceKm: 5, targetTime: 1530 }
const W = (id, date, status, km) => ({ id, name: 'Rodagem', date, sport: 'corrida', status, items: [{ id: id + 's', type: 'corrida', duration: { kind: 'time', value: 1800 }, target: { kind: 'none', min: null, max: null } }], ...(status === 'feito' ? { result: { distanceKm: km, elapsedSec: 1800 } } : {}) })

await p.goto(BASE + '/', { waitUntil: 'networkidle0' })

// 1. Sem prova inscrita: estado vazio
await seed([done])
await p.goto(BASE + '/painel', { waitUntil: 'networkidle0' })
await has('body', ['Painel', 'Nenhuma prova inscrita pela frente', 'Ver corridas'])
ok('Sem prova inscrita: estado vazio com “Ver corridas”')

// 2. Aba no menu de baixo
await p.goto(BASE + '/', { waitUntil: 'networkidle0' })
await has('.bottom-nav', ['Início', 'Painel', 'Corridas', 'Objetivos', 'Histórico'])
await p.screenshot({ path: `${SHOTS}/r50-nav.png`, clip: { x: 0, y: 700, width: 360, height: 100 } })
ok('Menu de baixo com a aba Painel (Cadastrar corrida e as outras abas continuam)')

// 3. Prova com meta, provas para prever e treinos: no rumo
const ws = [W('w1', '2026-12-02', 'feito', 6), W('w2', '2026-12-09', 'feito', 7), W('w3', '2026-12-16', 'feito', 6.5), W('w4', '2026-12-20', 'pulado'), W('w5', '2026-12-23', 'feito', 8), W('w6', '2026-12-28', 'planejado')]
await seed([done, next], ws)
await p.goto(BASE + '/painel', { waitUntil: 'networkidle0' })
await p.waitForSelector('[data-testid=painel-race]')
await has('[data-testid=painel-race]', ['Próxima prova', 'Faltam 28 dias', 'Prova Exemplo B', '25/01/2027', '5 km', 'Meta 25:30'])
await has('[data-testid=painel-pace]', ['Ritmo', 'No rumo', 'Previsto 25:00', 'meta 25:30', '0:30 abaixo'])
await has('[data-testid=painel-volume]', ['Treinos', 'No rumo', '4 de 5', 'últimas 4 semanas', '27,5 km', '1 não feita'])
await has('[data-testid=painel-level]', ['No rumo'])
await has('[data-testid=painel-track]', ['Estimativa'])
await p.screenshot({ path: `${SHOTS}/r50-painel.png`, fullPage: true })
ok('Próxima prova: faltam 28 dias, 5 km, meta 25:30; ritmo previsto 25:00 (no rumo); 4 de 5 corridas, 27,5 km (no rumo)')

// 4. Sem meta e sem treinos: não dá nota, explica o que falta
await seed([done, { ...next, targetTime: null }], [])
await p.goto(BASE + '/painel', { waitUntil: 'networkidle0' })
await has('[data-testid=painel-race]', ['Sem meta'])
await has('[data-testid=painel-pace]', ['Sem meta nesta prova', 'pelas suas provas, ~25:00', 'Definir meta', 'Sem dados'])
await has('[data-testid=painel-volume]', ['Nenhuma corrida planejada ou feita', 'Planejar a semana', 'Sem dados'])
await has('[data-testid=painel-level]', ['Ainda sem dados para dizer'])
await lacks('[data-testid=painel-track]', ['No rumo ', '0 de 0'])
await p.screenshot({ path: `${SHOTS}/r50-sem-dados.png`, fullPage: true })
ok('Sem meta e sem treinos: “Ainda sem dados para dizer”, sem nota inventada')

// 5. Planejou e não fez: zero de verdade → atenção
await seed([done, next], [W('w7', '2026-12-21', 'planejado')])
await p.goto(BASE + '/painel', { waitUntil: 'networkidle0' })
await has('[data-testid=painel-volume]', ['0 de 1', 'Atenção', '1 sem marcar'])
await has('[data-testid=painel-level]', ['Atenção'])
ok('Planejou e não fez: “0 de 1” (é zero, não falta de registro) → Atenção')

// 6. Semana: planejado × feito, km e musculação (registrada no app e vinda do relógio)
const G = (id, date, status, o = {}) => ({ id, name: 'Academia', date, sport: 'academia', status, plannedMin: 50, items: [], ...o })
await seed([done, next], [
  W('s1', '2026-12-28', 'feito', 6.2), W('s2', '2026-12-30', 'planejado'), W('s3', '2026-12-22', 'feito', 8), W('s4', '2026-12-26', 'feito', 5),
  G('g1', '2026-12-28', 'feito'), G('g2', '2026-12-29', 'planejado'), G('g3', '2026-12-28', 'feito', { name: 'Força (relógio)', result: { garminId: 77, elapsedSec: 2700 } })
])
await p.goto(BASE + '/painel', { waitUntil: 'networkidle0' })
await p.waitForSelector('[data-testid=painel-week]')
await has('[data-testid=painel-week]', ['28/12 a 03/01', 'planejado × feito', 'semana passada: 13 km'])
await has('[data-testid=painel-week-all]', ['3 de 5', 'treinos'])
await has('[data-testid=painel-week-km]', ['6,2 km', 'de corrida'])
await has('[data-testid=painel-week-gym]', ['2 de 3', 'musculação'])
await has('body', ['Esta semana'])
await p.evaluate(() => document.querySelector('[data-testid=painel-week]').scrollIntoView({ block: 'center' }))
await p.screenshot({ path: `${SHOTS}/r50-semana.png`, fullPage: true })
ok('Semana: 3 de 5 treinos, 6,2 km de corrida, musculação 2 de 3 (uma vinda do relógio), semana passada 13 km')

// 7. Semana vazia: sem registro (não zero) e atalho para planejar
await seed([done, next], [])
await p.goto(BASE + '/painel', { waitUntil: 'networkidle0' })
await has('[data-testid=painel-week]', ['sem treino', 'sem corrida', 'sem musculação', 'Planejar a semana'])
await lacks('[data-testid=painel-week]', ['0 km', '0 de 0'])
ok('Semana vazia: “sem treino / sem corrida / sem musculação”, nada de 0 inventado')

// 8. Calendário: semana em lista (corrida, musculação e prova) e o mês
const sab = { id: 'c', name: 'Prova Exemplo C', status: 'inscrita', state: 'SP', city: 'Itu', date: '2027-01-02', distanceKm: 10 }
await seed([done, next, sab], [
  W('c1', '2026-12-28', 'feito', 6.2), W('c2', '2026-12-30', 'planejado'), G('c3', '2026-12-29', 'feito'), W('c4', '2027-01-06', 'planejado'), W('c5', '2026-12-27', 'pulado')
])
await p.goto(BASE + '/painel', { waitUntil: 'networkidle0' })
await p.waitForSelector('[data-testid=week-agenda]')
await has('[data-testid=week-agenda]', ['Esta semana', '28/12 – 03/01'])
await has('[data-testid=wa-day-2026-12-28]', ['Seg', 'Rodagem', '6,2km', 'feito'])
await has('[data-testid=wa-day-2026-12-29]', ['Academia', 'feito'])
await has('[data-testid=wa-day-2026-12-30]', ['Rodagem', 'planejado'])
await has('[data-testid=wa-day-2027-01-02]', ['Prova Exemplo C', 'prova'])
await has('[data-testid=wa-day-2026-12-31]', ['—'])
await p.evaluate(() => document.querySelector('[data-testid=painel-cal]').scrollIntoView({ block: 'start' }))
await p.screenshot({ path: `${SHOTS}/r50-cal-semana.png` })
await p.$eval('[data-testid=week-agenda] [aria-label="Próxima semana"]', (e) => e.click())
await has('[data-testid=week-agenda]', ['Próxima semana', '04/01 – 10/01', 'Voltar para esta semana'])
await has('[data-testid=wa-day-2027-01-06]', ['Rodagem', 'planejado'])
await p.$eval('[data-testid=week-agenda] [aria-label="Semana anterior"]', (e) => e.click())
await p.$eval('[data-testid=week-agenda] [aria-label="Semana anterior"]', (e) => e.click())
await has('[data-testid=wa-day-2026-12-27]', ['Rodagem', 'não fiz'])
ok('Calendário · semana: corrida feita (6,2 km), musculação, corrida planejada, prova no sábado, dia vazio “—”; navega entre semanas')
await p.$eval('[data-testid=cal-month]', (e) => e.click())
await p.waitForSelector('[data-testid=wk-month]')
await has('[data-testid=wk-month]', ['Dezembro 2026'])
const raceIc = await p.$$eval('[data-testid=wm-day-2027-01-02] .wm-race', (x) => x.length)
if (raceIc !== 1) throw new Error('Mês deveria mostrar a prova em 02/01')
const items = await p.$$eval('[data-testid=wm-day-2026-12-29] [data-testid=wm-item]', (x) => x.length)
if (items !== 1) throw new Error('Mês deveria mostrar a musculação em 29/12')
await p.evaluate(() => document.querySelector('[data-testid=painel-cal]').scrollIntoView({ block: 'start' }))
await p.screenshot({ path: `${SHOTS}/r50-cal-mes.png` })
ok('Calendário · mês: o mesmo calendário da aba Treinos, com a prova e a musculação')

// 9. Constância: mapa do ano, semanas seguidas com treino e últimas atividades
const corr = (id, date, km, sec, o = {}) => ({ ...W(id, date, 'feito', km), result: { distanceKm: km, elapsedSec: sec }, ...o })
await seed([done, next], [
  corr('k1', '2026-12-01', 6, 2100), corr('k2', '2026-12-09', 8, 2900), G('k3', '2026-12-17', 'feito'), corr('k4', '2026-12-25', 12, 4500, { result: { distanceKm: 12, elapsedSec: 4500, garminId: '5' } }),
  corr('k5', '2026-10-06', 5, 1800), corr('k6', '2026-10-13', 5, 1800), corr('k7', '2026-10-20', 5, 1800), corr('k8', '2026-10-27', 5, 1800), corr('k9', '2026-11-03', 5, 1800), corr('k10', '2026-11-10', 5, 1800),
  W('k11', '2026-12-30', 'planejado')
])
await p.goto(BASE + '/painel', { waitUntil: 'networkidle0' })
await p.waitForSelector('[data-testid=year-map]')
await has('[data-testid=ym-streak]', ['4', 'semanas seguidas'])
await has('[data-testid=ym-best]', ['6', 'maior sequência'])
await has('[data-testid=ym-days]', ['11', 'dias com treino'])
await has('[data-testid=year-map]', ['2026', '10 semanas com treino', 'a sequência conta até a semana passada', 'vazio = sem treino registrado'])
const lv = await p.$$eval('.ym-cell[data-date]', (xs) => Object.fromEntries(xs.map((x) => [x.dataset.date, x.className])))
if (!/l2/.test(lv['2026-12-01']) || !/l3/.test(lv['2026-12-25']) || !/l1/.test(lv['2026-12-17']) || !/l0/.test(lv['2026-12-02']) || !/fut/.test(lv['2026-12-30']) || !/ym-today/.test(lv['2026-12-28'])) throw new Error('Níveis do mapa errados: ' + JSON.stringify([lv['2026-12-01'], lv['2026-12-25'], lv['2026-12-17'], lv['2026-12-02'], lv['2026-12-30']]))
await has('[data-testid=recent]', ['Rodagem', '25/12/2026', 'relógio', '12 km', '1:15:00', 'Academia', '17/12/2026', '10/11/2026'])
const recentN = await p.$$eval('[data-testid=recent-item]', (x) => x.length)
if (recentN !== 5) throw new Error('Últimas atividades deveria ter 5 itens: ' + recentN)
await p.evaluate(() => document.querySelector('[data-testid=year-map]').scrollIntoView({ block: 'start' }))
await p.screenshot({ path: `${SHOTS}/r50-constancia.png` })
// nada antes de 2026: não deixa voltar para um ano vazio; próximo ano também bloqueado
if (!(await p.$eval('[data-testid=year-map] [aria-label="Ano anterior"]', (e) => e.disabled))) throw new Error('Ano anterior deveria estar desligado')
if (!(await p.$eval('[data-testid=year-map] [aria-label="Próximo ano"]', (e) => e.disabled))) throw new Error('Próximo ano deveria estar desligado')
await has('[data-testid=year-map]', ['6 h 03'])
ok('Constância: 4 semanas seguidas (esta ainda sem treino não quebra), maior 6, 11 dias; mapa por tempo do dia; últimas 5 atividades com origem')

// 10. Sem nenhuma atividade: estado vazio, sem mapa de zeros
await seed([next], [W('z1', '2026-12-30', 'planejado')])
await p.goto(BASE + '/painel', { waitUntil: 'networkidle0' })
await has('[data-testid=year-map-empty]', ['Nenhum treino feito'])
if (await p.$('[data-testid=recent]')) throw new Error('Sem atividades, não deveria listar últimas atividades')
ok('Sem atividade feita: estado vazio no lugar do mapa')

// 11. Desempenho por modalidade
const hh = (z) => { const h = new Array(32).fill(0); h[z] = 900; return h }
const rr = (id, date, km, sec, z) => ({ ...W(id, date, 'feito', km), result: { distanceKm: km, elapsedSec: sec, ...(z != null ? { hrHist: hh(z) } : {}) } })
const gg = (id, date, sets) => G(id, date, 'feito', { result: { elapsedSec: 3000, sets } })
await seed([done, next], [
  rr('p1', '2026-12-22', 10, 3000, 18), rr('p2', '2026-12-24', 2, 900, 24), rr('p3', '2026-12-08', 8, 2560, 18), rr('p4', '2026-10-06', 6, 2100),
  gg('p5', '2026-12-09', [{ cat: 28, reps: 10, kg: 40, sec: 40 }, { cat: 28, reps: 10, kg: 40, sec: 40 }]), gg('p6', '2026-12-23', [{ cat: 28, reps: 8, kg: 50, sec: 40 }])
])
await p.evaluate(() => localStorage.setItem('minhas-corridas:perfil', JSON.stringify({ data: { name: 'Corredora Exemplo', hr: { max: 190 } } })))
await p.goto(BASE + '/painel', { waitUntil: 'networkidle0' })
await p.waitForSelector('[data-testid=performance]')
await p.waitForSelector('[data-testid=perf-chart] svg')
await has('[data-testid=performance]', ['4 sem', '12 sem', '24 sem', '52 sem', 'Corrida', 'Musculação'])
// 12 semanas: 3 corridas + a prova (08/11); pace = (3000+900+2560+1500)/(10+2+8+5) = 318,4 → 5:18
await has('[data-testid=perf-km]', ['25 km'])
await has('[data-testid=perf-pace]', ['5:18', 'pace médio'])
await has('[data-testid=performance]', ['Pace médio = tempo total ÷ distância total'])
await has('[data-testid=perf-zones]', ['3 atividades com FC', 'Z4', '67%'])
await lacks('[data-testid=perf-zones]', ['rodagem leve'])
await p.evaluate(() => document.querySelector('[data-testid=performance]').scrollIntoView({ block: 'start' }))
await p.screenshot({ path: `${SHOTS}/r50-desempenho.png` })
await p.$eval('[data-testid=perf-w4]', (e) => e.click())
await has('[data-testid=perf-km]', ['20 km'])
await p.$eval('[data-testid=perf-w52]', (e) => e.click())
await has('[data-testid=perf-km]', ['31 km'])
ok('Desempenho · corrida: 12 sem = 25 km, pace 5:18 (tempo total ÷ distância total, com a prova); 4 sem = 20 km; 52 sem = 31 km; zonas de 3 atividades com FC')
await p.$eval('[data-testid=perf-w12]', (e) => e.click())
await p.$eval('[data-testid=perf-mod-academia]', (e) => e.click())
await has('[data-testid=perf-sessions]', ['2', 'sessões'])
await has('[data-testid=perf-volume]', ['1,2 t', 'volume'])
await has('[data-testid=perf-ex]', ['40 kg', '50 kg', '2 sessões'])
await has('[data-testid=perf-zones]', ['nenhuma atividade com FC'])
await p.evaluate(() => document.querySelector('[data-testid=performance]').scrollIntoView({ block: 'start' }))
await p.screenshot({ path: `${SHOTS}/r50-desempenho-musc.png` })
ok('Desempenho · musculação: 2 sessões, volume 1,2 t, carga 40 → 50 kg; zonas sem FC dizem que não há registro')

if (errors.length) throw new Error('Erros no console:\n' + errors.join('\n'))
await browser.close()
ok('Sem erros no console')
