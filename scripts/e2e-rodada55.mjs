// Rodada 55: Painel da atleta, fase 10 — sugestões da IA. A IA sugere, a atleta aprova: Aceitar remarca ou marca
// "não fiz"; Ignorar não muda nada. Resumo enviado sem nomes nem ids; dor ou sintoma → procurar um profissional.
// A função /api/ai é simulada (nenhuma chamada real à IA). Data fixa: 29/12/2026.
// Uso: npm run build && npx vite preview --port 4173 & node scripts/e2e-rodada55.mjs
import puppeteer from 'puppeteer-core'

const BASE = process.env.BASE || 'http://localhost:4173'
const SHOTS = process.env.SHOTS || 'shots'
const SB = 'https://yovlefpwtcahmgqkbwsr.supabase.co'
const ok = (m) => console.log('✓ ' + m)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] })
const p = await browser.newPage()
await p.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
await p.emulateTimezone('America/Sao_Paulo')
const FIXED = Date.parse('2026-12-29T15:00:00Z')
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

let aiCalls = []
let aiReply = { status: 200, body: { suggestions: [], alerta: null } }
await p.setRequestInterception(true)
p.on('request', (req) => {
  const url = req.url()
  const json = (status, body) => req.respond({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: body === undefined ? '' : JSON.stringify(body) })
  if (url.includes('/api/ai')) {
    aiCalls.push({ auth: req.headers().authorization, body: JSON.parse(req.postData() || '{}') })
    return json(aiReply.status, aiReply.body)
  }
  if (url.includes('/api/')) return json(200, {})
  if (!url.startsWith(SB)) return req.continue()
  const u = new URL(url)
  if (req.method() === 'OPTIONS') return json(200, {})
  if (u.pathname === '/auth/v1/settings') return json(200, { external: { email: true } })
  if (u.pathname.startsWith('/rest/v1/')) return json(200, [])
  return json(404, { message: 'não simulado' })
})

const races = [{ id: 'r1', name: 'Prova Exemplo A', city: 'Cidade Exemplo', status: 'inscrita', date: '2027-02-14', distanceKm: 21.1 }]
const workouts = [
  { id: 'w-ontem', name: 'Intervalado', date: '2026-12-28', sport: 'corrida', status: 'feito', items: [], result: { distanceKm: 9, elapsedSec: 3000, effort: 9 } },
  { id: 'w-qua', name: 'Longão Corredora Exemplo', date: '2026-12-30', sport: 'corrida', status: 'planejado', items: [] },
  { id: 'w-qui', name: 'Treino B', date: '2026-12-31', sport: 'academia', status: 'planejado', plannedMin: 50 }
]
const seed = (auth) => p.evaluate((races, ws, s) => {
  localStorage.clear()
  localStorage.setItem('minhas-corridas:v1', JSON.stringify({ version: 2, races, goals: [], workouts: ws }))
  localStorage.setItem('minhas-corridas:instalar-dispensado', String(Date.now()))
  if (s) {
    localStorage.setItem('minhas-corridas:auth', JSON.stringify(s))
    localStorage.setItem('minhas-corridas:sync', JSON.stringify({ ownerId: s.user.id, cursor: null, dirty: {}, tombstones: {} }))
  }
}, races, workouts, auth)
const stored = () => p.evaluate(() => JSON.parse(localStorage.getItem('minhas-corridas:v1')).workouts)

await p.goto(BASE + '/', { waitUntil: 'networkidle0' })

// 1. Sem conta: explica e não chama a IA. Recado com dor → profissional
await seed(null)
await p.goto(BASE + '/painel', { waitUntil: 'networkidle0' })
await p.waitForSelector('[data-testid=ai-card]')
await has('[data-testid=ai-card]', ['nada muda sem tocar em Aceitar', 'estimativas', 'não faz diagnóstico', 'Pedir sugestões'])
await p.type('[data-testid=ai-note]', 'Estou com dor no joelho')
await p.waitForSelector('[data-testid=ai-symptom]')
await has('[data-testid=ai-symptom]', ['profissional de saúde', 'não fazem diagnóstico'])
await tap('[data-testid=ai-ask]')
await p.waitForSelector('[data-testid=ai-error]')
await has('[data-testid=ai-error]', ['Entre na conta'])
if (aiCalls.length) throw new Error('Sem conta não pode chamar a IA')
ok('Sem conta: pede login e não chama a IA; recado com dor mostra “procure um profissional” na hora')

// 2. O que é enviado: sem nomes, ids, local
await tap('[data-testid=ai-preview-toggle]')
const pre = await T('[data-testid=ai-preview] pre')
for (const bad of ['Prova Exemplo', 'Cidade Exemplo', 'Corredora Exemplo', 'Longão', 'Treino B', 'w-qua', 'w-qui']) if (pre.includes(bad)) throw new Error(`Resumo leva “${bad}”`)
for (const need of ['"ref": "t1"', '"ref": "t2"', '"dias": 47', '"recado": "Estou com dor no joelho"']) if (!pre.includes(need)) throw new Error(`Resumo sem ${need}:\n${pre}`)
ok('“Ver o que é enviado”: treinos como t1/t2, sem nomes de prova, treino, cidade nem ids')

// 3. Com conta: pede, mostra com motivo, Aceitar/Ignorar
const exp = Math.floor(FIXED / 1000) + 3600
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const user = { id: '11111111-2222-3333-4444-555555555555', email: 'teste@exemplo.com', aud: 'authenticated', role: 'authenticated' }
const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: user.id, exp, role: 'authenticated', aud: 'authenticated' })}.assinatura`
await seed({ access_token: token, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: exp, user })
aiReply = {
  status: 200,
  body: {
    alerta: null,
    suggestions: [
      { kind: 'remarcar', title: 'Passar o longão para sexta', reason: 'O esforço de ontem foi 9/10 (estimativa de cansaço alta).', ref: 't1', from: '2026-12-30', to: '2027-01-01', what: 'Corrida · Livre' },
      { kind: 'nao_fiz', title: 'Pular a musculação de quinta', reason: 'Exemplo para ignorar.', ref: 't2', from: '2026-12-31', what: 'Academia / força · 50 min' },
      { kind: 'observacao', title: 'Semana equilibrada', reason: 'Você fez 1 de 3 treinos até agora.' }
    ]
  }
}
await p.goto(BASE + '/painel', { waitUntil: 'networkidle0' })
await tap('[data-testid=ai-ask]')
await p.waitForFunction(() => document.querySelectorAll('[data-testid=ai-sug]').length === 3)
if (aiCalls.length !== 1 || aiCalls[0].auth !== `Bearer ${token}`) throw new Error('Pedido sem o login da conta')
const sent = JSON.stringify(aiCalls[0].body)
for (const bad of ['Prova Exemplo', 'Corredora Exemplo', 'Treino B', 'w-qua', 'teste@exemplo.com', user.id]) if (sent.includes(bad)) throw new Error(`Pedido leva “${bad}”`)
await has('[data-testid=ai-card]', ['Remarcar', 'Passar o longão para sexta', 'qua 30/12 para sex 01/01', 'esforço de ontem foi 9/10', 'Observação'])
const before = await stored()
await p.evaluate(() => window.scrollTo(0, document.querySelector('[data-testid=ai-card]').getBoundingClientRect().top + window.scrollY - 120))
await wait(200)
await p.screenshot({ path: `${SHOTS}/r55-sugestoes.png` })
if (!before.find((w) => w.id === 'w-qua' && w.date === '2026-12-30')) throw new Error('Mudou antes de aceitar')
ok(`Com conta: 3 sugestões com motivo; o pedido vai com o login e sem nomes/ids/e-mail; nada mudou antes de aceitar`)

const sug = (i, sel) => `[data-testid=ai-sug]:nth-child(${i}) ${sel}`
await tap(sug(1, '[data-testid=ai-accept]'))
await p.waitForSelector(sug(1, '[data-testid=ai-state]'))
await has(sug(1, '[data-testid=ai-state]'), ['Aceita e aplicada'])
await tap(sug(2, '[data-testid=ai-ignore]'))
await tap(sug(3, '[data-testid=ai-accept]'))
await has(sug(2, '[data-testid=ai-state]'), ['Ignorada'])
await has(sug(3, '[data-testid=ai-state]'), ['Anotada'])
const after = await stored()
const qua = after.find((w) => w.id === 'w-qua')
const qui = after.find((w) => w.id === 'w-qui')
if (qua.date !== '2027-01-01' || qua.status !== 'planejado' || qua.moves?.at(-1)?.from !== '2026-12-30') throw new Error('Aceitar não remarcou: ' + JSON.stringify(qua))
if (qui.status !== 'planejado' || qui.date !== '2026-12-31') throw new Error('Ignorar mudou o treino')
ok('Aceitar remarcou o longão (com histórico do remanejamento); Ignorar não mudou nada; observação só fica anotada')

// 4. Recarregar mantém o estado do dia; aceitar de novo não é possível
await p.reload({ waitUntil: 'networkidle0' })
await p.waitForFunction(() => document.querySelectorAll('[data-testid=ai-state]').length === 3)
if (await p.$('[data-testid=ai-accept]')) throw new Error('Depois de decidir não pode aparecer Aceitar de novo')
ok('Ao reabrir o Painel, as decisões do dia continuam lá')

// 5. Treino mudou desde a sugestão → não aplica
aiReply = { status: 200, body: { alerta: null, suggestions: [{ kind: 'nao_fiz', title: 'Pular a quinta', reason: 'Teste.', ref: 't9', from: '2026-12-31', what: 'x' }] } }
await tap('[data-testid=ai-ask]')
await p.waitForFunction(() => document.querySelectorAll('[data-testid=ai-sug]').length === 1)
await tap('[data-testid=ai-accept]')
await has('[data-testid=ai-state]', ['mudou desde a sugestão'])
if ((await stored()).find((w) => w.id === 'w-qui').status !== 'planejado') throw new Error('Aplicou sugestão inválida')
ok('Sugestão de um treino que não bate mais: avisa e não muda nada')

// 6. Alerta de sintoma vindo do servidor e erro de limite
aiReply = { status: 200, body: { alerta: 'Dor, lesão ou qualquer sintoma pedem avaliação de um profissional de saúde (médico ou fisioterapeuta). O app e a IA não fazem diagnóstico.', suggestions: [] } }
await tap('[data-testid=ai-ask]')
await p.waitForSelector('[data-testid=ai-alert]')
await has('[data-testid=ai-card]', ['profissional de saúde', 'Nenhum ajuste sugerido hoje'])
aiReply = { status: 429, body: { error: 'Você já pediu sugestões o bastante hoje. Amanhã tem mais.' } }
await tap('[data-testid=ai-ask]')
await p.waitForSelector('[data-testid=ai-error]')
await has('[data-testid=ai-error]', ['o bastante hoje'])
ok('Alerta de profissional quando há sintoma; limite do dia explicado')

if (errors.length) throw new Error('Erros na página:\n' + errors.join('\n'))
await browser.close()
console.log('\nRodada 55: 0 falhas')
