// Teste ponta a ponta dos fluxos de conclusão (fases 1 e 2) no Chrome headless.
// Uso: npm run build && npx vite preview --port 4173 & node scripts/e2e.mjs
import puppeteer from 'puppeteer-core'
import fs from 'node:fs'
import path from 'node:path'
import { parseRacePage } from '../src/lib/pageParse.js'
import { Encoder, Profile } from '@garmin/fitsdk'
import { deflateRawSync } from 'node:zlib'

const BASE = process.env.BASE || 'http://localhost:4173'
const SHOTS = process.env.SHOTS || 'shots'
fs.mkdirSync(SHOTS, { recursive: true })
const DL = path.resolve(SHOTS, 'downloads')
fs.mkdirSync(DL, { recursive: true })

// Data fixa (25/11/2026): o teste usa provas do ano e quebrava perto da virada do ano.
const NOW = '2026-11-25T12:00:00-03:00'
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox'] })
const page = await browser.newPage()
await page.evaluateOnNewDocument((fixed) => {
  const Real = Date
  class FakeDate extends Real { constructor(...a) { super(...(a.length ? a : [fixed])) } static now() { return fixed } }
  window.Date = FakeDate
}, Date.parse(NOW))
await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
const cdp = await page.createCDPSession()
await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL })

const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && !m.text().includes('Failed to load resource') && errors.push(m.text()))
page.on('dialog', (d) => d.dismiss())

let step = 0
const ok = (msg) => console.log(`✓ ${msg}`)
const shot = async (name) => page.screenshot({ path: `${SHOTS}/${String(++step).padStart(2, '0')}-${name}.png`, fullPage: true })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const text = () => page.evaluate(() => document.body.innerText.replace(/\u00a0/g, ' '))
async function expectText(s) {
  const t = await text()
  if (!t.toLowerCase().includes(s.toLowerCase())) throw new Error(`Esperava encontrar "${s}" na tela.\n---\n${t.slice(0, 1500)}`)
}
async function clickText(sel, s) {
  const ok = await page.evaluate((sel, s) => {
    const el = [...document.querySelectorAll(sel)].find((e) => e.innerText.trim().includes(s) || e.textContent.trim().includes(s))
    if (!el) return false
    el.click()
    return true
  }, sel, s)
  if (!ok) throw new Error(`Não achei ${sel} com "${s}"`)
  await wait(150)
}
async function type(sel, value) {
  await page.$eval(sel, (el) => {
    const setter = Object.getOwnPropertyDescriptor(el.constructor.prototype, 'value').set
    setter.call(el, '')
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
  if (value) await page.type(sel, value)
}
async function setDate(sel, iso) {
  await page.$eval(sel, (el, v) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(el, v)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  }, iso)
}
// Arquivos de teste para anexos
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFklEQVR4nGP8z8DwnwEJMDEgAUwBAAWYAQ8rU3k8AAAAAElFTkSuQmCC', 'base64')
const imgPath = path.join(DL, 'largada.png'); fs.writeFileSync(imgPath, PNG)
const photoPath = path.join(DL, 'chegada.png'); fs.writeFileSync(photoPath, PNG)
const pdfPath = path.join(DL, 'comprovante.pdf'); fs.writeFileSync(pdfPath, '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF')
const txtPath = path.join(DL, 'nota.txt'); fs.writeFileSync(txtPath, 'x')
let t0, t
const go = (p) => page.goto(BASE + p, { waitUntil: 'networkidle0' })

// Datas relativas a hoje, sem fuso
// Dias até a meia (até 40, sem passar para o ano seguinte: os gastos e o orçamento contam por ano)
const MEIA = Math.max(8, Math.min(40, Math.round((new Date(new Date(NOW).getFullYear(), 11, 31) - new Date(NOW)) / 86400000) - 1))
const iso = (offset) => { const d = new Date(NOW); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const br = (s) => s.split('-').reverse().join('/')

await go('/')
await page.evaluate(() => localStorage.clear())
await go('/')
await expectText('Cadastre uma prova')
await shot('inicio-vazio')
ok('Estado vazio na página inicial, sem números fictícios')

// 1. Prova de interesse só com dados básicos
await page.$eval('[data-testid=fs-prova] a', (a) => a.click())
await page.waitForSelector('#name')
await clickText('button', 'Salvar corrida') // sem nada
await expectText('Informe o nome da prova')
ok('Validação: nome obrigatório e data ou "a confirmar"')
await type('#name', 'Meia de Jundiaí')
await setDate('#date', iso(MEIA))
await type('#city', 'Jundiaí')
await page.select('#state', 'SP')
await clickText('.seg button', '21,1')
await shot('form-basico')
await clickText('button', 'Salvar corrida')
await page.waitForFunction(() => location.pathname.match(/^\/corridas\/[^/]+$/))
await expectText('Tenho interesse')
await expectText(br(iso(MEIA)))
const raceUrl = new URL(page.url()).pathname
await shot('detalhe-interesse')
ok('1. Prova de interesse cadastrada só com dados básicos')

// 2. Atualizar para Inscrita e preencher kit e custos
await go(raceUrl + '/editar')
await clickText('.form > .card .seg button', 'Inscrita')
await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)))
await type('#fee', 'abc')
await clickText('button', 'Salvar alterações')
await expectText('Valor inválido')
ok('Validação de valor em reais')
await type('#fee', '149,90')
await type('#extraFees', '14,99')
await page.$eval('#shirtIncluded', (el) => el.click())
await wait(100)
await type('#shirtSize', 'Baby look M')
await type('#kitItems', 'Camiseta, medalha, sacochila')
await setDate('#kitPickupDate', iso(MEIA - 2))
await setDate('#kitPickupTime', '10:00')
await type('#kitPickupAddress', 'Shopping Maxi')
await type('#bibNumber', '1234')
await setDate('#startTime', '07:00')
await type('#targetTime', '2:05:00')
await shot('form-kit-custos')
await clickText('button', 'Salvar alterações')
await page.waitForFunction(() => !location.pathname.endsWith('/editar'))
await expectText('Inscrita')
await expectText('R$ 164,89')
await expectText('Baby look M')
await expectText('1234')
await shot('detalhe-inscrita')
ok('2. Atualizada para Inscrita com kit e custos (total R$ 164,89)')

// Custos detalhados: estimado x pago, sem somar a inscrição duas vezes
await expectText('Total da corrida')
await go(raceUrl + '/editar#custos')
await wait(200)
if (!(await page.$eval('#custos', (d) => d.open))) throw new Error('Seção de custos não abriu pelo link')
await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)))
await type('#feePaid', '160,00')
await type('#transportEst', '80')
await type('#lodgingEst', '250')
await type('#lodgingPaid', '230')
await type('#otherEst', 'dez')
await clickText('button', 'Salvar alterações')
await expectText('Valor inválido')
await type('#otherEst', '')
await shot('form-custos')
await clickText('button', 'Salvar alterações')
await page.waitForFunction(() => !location.pathname.endsWith('/editar'))
await expectText('R$ 470,00') // 160 pago + 80 transporte estimado + 230 hospedagem paga
await expectText('R$ 390,00 pagos + R$ 80,00 estimados')
ok('Custos por categoria: pago substitui estimado; total da corrida R$ 470,00')

// Checklist: marcar, adicionar, remover e desfazer
await expectText('0 de 7 itens feitos')
await clickText('.checklist label', 'Kit retirado')
await type('.checklist .add-row input', 'Gel de carboidrato')
await page.click('.checklist .add-row button')
await wait(150)
await expectText('Gel de carboidrato')
await page.click('button[aria-label="Remover “Relógio carregado”"]')
await wait(150)
if (await page.evaluate(() => [...document.querySelectorAll('.checklist li')].some((li) => li.innerText.includes('Relógio carregado')))) throw new Error('Item não removido')
await clickText('.toast button', 'Desfazer')
await wait(150)
await expectText('Relógio carregado')
await page.click('button[aria-label="Remover “Documento separado”"]')
await wait(150)
await page.reload({ waitUntil: 'networkidle0' })
await expectText('1 de 7 itens feitos')
t0 = await text()
if (t0.includes('Documento separado')) throw new Error('Remoção não persistiu')
await expectText('Gel de carboidrato')
ok('7b. Checklist: marcar, adicionar, remover (com desfazer) e persistir')

// Anexos
const fileInput = await page.$('input[data-testid=file-input]')
await fileInput.uploadFile(txtPath)
await wait(400)
await expectText('Formato não aceito')
await fileInput.uploadFile(pdfPath)
await page.waitForFunction(() => document.body.innerText.includes('comprovante.pdf'))
await page.select('select[id^=kind-]', 'imagem')
await fileInput.uploadFile(imgPath)
await page.waitForFunction(() => document.body.innerText.includes('largada.png'))
await expectText('Imagem da prova')
await shot('detalhe-custos-checklist-anexos')
await clickText('.file-open', 'comprovante.pdf')
await expectText('Abrir')
await clickText('.sheet button', 'Excluir')
await clickText('.dialog button', 'Cancelar')
await clickText('.sheet button', 'Fechar')
ok('Anexos: PDF e imagem guardados; formato inválido recusado')

// Outras provas para calendário, mesma data e dia seguido, e uma sem data
async function quickRace(name, date, city, km, status) {
  await go('/corridas/nova')
  await type('#name', name)
  if (date) await setDate('#date', date)
  else await page.$eval('.check input', (el) => el.click())
  if (city) await type('#city', city)
  if (km) await type('#distanceKm', km)
  if (status) await clickText('.form > .card .seg button', status)
  await clickText('button', 'Salvar corrida')
  await page.waitForFunction(() => /^\/corridas\/[^/]+$/.test(location.pathname)) ; await page.waitForFunction(() => [...document.querySelectorAll('.section-title h2')].some((h) => /status/i.test(h.textContent)), { timeout: 8000 }) // detalhe carrega sob demanda
}
await go('/corridas/nova')
await type('#name', 'Night Run')
await setDate('#date', iso(MEIA + 1))
await wait(100)
await expectText('Dia seguido')
await expectText('É só um aviso')
ok('Aviso informativo de dias consecutivos, sem bloquear')
await type('#city', 'São Paulo')
await type('#distanceKm', '5')
await clickText('button', 'Salvar corrida')
await page.waitForFunction(() => /^\/corridas\/[^/]+$/.test(location.pathname)) ; await page.waitForFunction(() => [...document.querySelectorAll('.section-title h2')].some((h) => /status/i.test(h.textContent)), { timeout: 8000 }) // detalhe carrega sob demanda
await quickRace('Corrida das Flores', iso(MEIA), 'Campinas', '10', 'Tenho interesse')
await quickRace('Maratona do Rio', null, 'Rio de Janeiro', '42,195', 'Tenho interesse')
// Provas já corridas, para histórico/recordes
await quickRace('5K do Parque', iso(-60), 'Jundiaí', '5', 'Inscrita')
await quickRace('Track & Field 5K', iso(-20), 'São Paulo', '5', 'Inscrita')

// 3. Encontrar no calendário e pelos filtros
await go('/corridas')
await expectText('Data a confirmar')
await expectText('Maratona do Rio')
await expectText('Mesma data')
await shot('lista')
await type('input[type=search]', 'jundi')
await wait(150)
await expectText('Meia de Jundiaí')
t = await text()
if (t.includes('Night Run')) throw new Error('Busca não filtrou')
ok('Busca por nome')
await type('input[type=search]', '')
await page.click('button[aria-label^="Filtros"]')
await wait(150)
await clickText('.sheet .seg button', 'Inscrita')
await page.select('#f-city', 'Jundiaí')
await clickText('.sheet .seg button', '21,1 km')
await shot('filtros')
await clickText('.sheet button', 'Aplicar')
await wait(150)
t = await text()
if (!t.includes('Meia de Jundiaí') || t.includes('5K do Parque') || t.includes('Corrida das Flores')) throw new Error('Filtros status/cidade/distância falharam:\n' + t)
await expectText('1 resultado')
ok('Filtros por status, cidade e distância')
await clickText('button', 'Limpar filtros')
await page.click('button[aria-label^="Filtros"]')
await wait(100)
await setDate('.sheet input[aria-label="De"]', iso(MEIA - 1))
await setDate('.sheet input[aria-label="Até"]', iso(MEIA + 1))
await clickText('.sheet button', 'Aplicar')
await wait(150)
t = await text()
if (!t.includes('Night Run') || t.includes('5K do Parque') || t.includes('Maratona do Rio')) throw new Error('Filtro de período falhou')
ok('Filtro por período (provas sem data não entram)')
await clickText('button', 'Limpar filtros')
await clickText('[role=tab]', 'Mês')
// Navegar até o mês da prova
const target = iso(MEIA).slice(0, 7)
for (let i = 0; i < 3; i++) {
  const label = await page.$eval('[role=grid]', (g) => g.getAttribute('aria-label'))
  const months = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
  const [m, , y] = label.split(' ')
  if (`${y}-${String(months.indexOf(m) + 1).padStart(2, '0')}` === target) break
  await page.click('button[aria-label="Próximo mês"]')
  await wait(100)
}
await page.click(`.cal button[aria-label^="${br(iso(MEIA))}"]`)
await wait(150)
await expectText('Meia de Jundiaí')
await expectText('Corrida das Flores')
await shot('calendario-mes')
ok('3. Prova encontrada no calendário mensal (com destaque de mesma data)')

// .ics (apaga calendários de execuções anteriores para ler o desta)
for (const f of fs.readdirSync(DL)) if (f.endsWith('.ics')) fs.unlinkSync(path.join(DL, f))
await page.click('button[aria-label^="Exportar provas"]')
await wait(800)
const ics = fs.readdirSync(DL).find((f) => f.endsWith('.ics'))
if (!ics) throw new Error('.ics não baixado')
const icsText = fs.readFileSync(path.join(DL, ics), 'utf8')
if (!icsText.includes(`DTSTART:${iso(MEIA).replace(/-/g, '')}T070000`) || icsText.includes('Maratona do Rio')) throw new Error('.ics incorreto')
if (!icsText.includes('BEGIN:VALARM') || !icsText.includes('Retirar kit – Meia de Jundiaí')) throw new Error('.ics sem lembrete/evento do kit')
ok(`Exportação .ics (${(icsText.match(/BEGIN:VEVENT/g) || []).length} eventos com lembretes e retirada do kit, sem a prova sem data)`)

// 4. Objetivo de tempo para 5 km (e outros tipos)
await go('/objetivos')
await expectText('Qual é a próxima meta?')
await clickText('a', 'Criar objetivo')
await page.waitForSelector('.type-opt')
await clickText('.type-opt', 'Tempo abaixo de uma marca')
await clickText('.seg button', '5')
await type('#g-target', '30:75')
await clickText('button', 'Salvar objetivo')
await expectText('Tempo inválido')
await type('#g-target', '30')
await expectText('= 30:00')
await expectText('Correr 5 km abaixo de 30:00') // título sugerido
await shot('objetivo-form')
await clickText('button', 'Salvar objetivo')
await page.waitForFunction(() => /^\/objetivos\/[^/]+$/.test(location.pathname))
const goalUrl = new URL(page.url()).pathname
await expectText('Sem resultado oficial')
ok('4. Objetivo de tempo para 5 km criado (título sugerido, validação de tempo)')
async function quickGoal(typeLabel, target, title) {
  await go('/objetivos/novo')
  await clickText('.type-opt', typeLabel)
  await type('#g-target', target)
  if (title) await type('#g-title', title)
  await clickText('button', 'Salvar objetivo')
  await page.waitForFunction(() => /^\/objetivos\/[^/]+$/.test(location.pathname))
}
await quickGoal('Quantidade de provas', '4')
await quickGoal('Orçamento de inscrições', '1.000,00')
await quickGoal('Distância acumulada', '100')
await quickGoal('Outro objetivo', '2', 'Correr uma prova com minha mãe')
await clickText('button', '+1')
await expectText('1 de 2')
await expectText('50%')
ok('Objetivos de quantidade, orçamento, km e manual (+1 manual)')

// 5. Concluir prova e registrar resultado
await go('/')
await expectText('Como foi?')
await expectText('Próxima prova')
await expectText(`Faltam ${MEIA} dias`)
await shot('inicio-com-dados')
ok('Início: próxima confirmada com contagem regressiva e aviso de resultado pendente')
await go('/corridas?concluir=1')
await clickText('a', '5K do Parque')
await page.waitForSelector('#netTime')
await type('#netTime', '3120') // teclado numérico do celular: sem ":"
await expectText('= 31:20')
await type('#watchDistanceKm', '5,08')
await clickText('.effort button', '7')
await clickText('button', 'Concluir prova')
await page.waitForFunction(() => !location.pathname.endsWith('/resultado')) ; await page.waitForFunction(() => [...document.querySelectorAll('.section-title h2')].some((h) => /status/i.test(h.textContent)), { timeout: 8000 }) // detalhe carrega sob demanda
await expectText('6:16') // pace 31:20/5km
ok('5. Prova concluída com resultado; pace 6:16 /km calculado pela distância oficial')
await go('/corridas?concluir=1')
await clickText('a', 'Track & Field 5K')
await page.waitForSelector('#netTime')
await type('#netTime', '1:75')
await clickText('button', 'Concluir prova')
await expectText('Tempo inválido')
ok('Validação de tempo')
await type('#netTime', '29:40')
const resPhoto = await page.$('input[data-testid=result-photo-input]')
await resPhoto.uploadFile(photoPath)
await wait(150)
await expectText('1 para salvar')
await clickText('button', 'Concluir prova')
await page.waitForFunction(() => !location.pathname.endsWith('/resultado')) ; await page.waitForFunction(() => [...document.querySelectorAll('.section-title h2')].some((h) => /status/i.test(h.textContent)), { timeout: 8000 }) // detalhe carrega sob demanda
await expectText('5:56')
await page.waitForSelector('.photo-grid img')
ok('Foto registrada junto com o resultado')

// Resultado acima de 1 hora (prova longa, registro pessoal)
await quickRace('Longão Serra do Japi', iso(-5), 'Jundiaí', '21,1', 'Inscrita')
await page.goto(page.url() + '/resultado', { waitUntil: 'networkidle0' })
await type('#netTime', '2:08:45')
await page.$eval('.check input', (el) => el.click()) // desmarca oficial
await clickText('button', 'Concluir prova')
await page.waitForFunction(() => !location.pathname.endsWith('/resultado')) ; await page.waitForFunction(() => [...document.querySelectorAll('.section-title h2')].some((h) => /status/i.test(h.textContent)), { timeout: 8000 }) // detalhe carrega sob demanda
await expectText('2:08:45')
await expectText('Registro pessoal')
ok('Tempo acima de 1 hora e registro pessoal sem resultado oficial')

// 6. Conferir pace, histórico e recordes
await go('/historico')
await expectText('3 provas concluídas')
await expectText('6:16 /km')
await shot('historico')
await clickText('[role=tab]', 'Recordes')
await expectText('29:40')
await expectText('Distâncias diferentes não são comparadas')
await expectText('Sem resultado oficial nesta distância')
await shot('recordes')
ok('6. Histórico, recordes por distância oficial e evolução nos 5 km')
await go('/')
await expectText('3')
await expectText('31,1')
await expectText('R$ 160') // inscrição paga substitui a estimativa
ok('Indicadores do ano: 3 provas, 31,1 km, gastos com inscrições')
await expectText('Correr 5 km abaixo de 30:00')
await expectText('✓ Atingido')
await shot('inicio-objetivos')
await go(goalUrl)
await expectText('Melhor: 29:40')
await expectText('Meta batida por 0:20')
await expectText('Track & Field 5K')
await clickText('button', 'Marcar como concluído')
await expectText('Objetivo concluído')
await shot('objetivo-detalhe')
await go('/objetivos')
await expectText('3 de 4')
await expectText('31,1 km de 100 km')
await expectText('R$ 160,00 de R$ 1.000,00')
await expectText('Concluídos')
await shot('objetivos')
ok('6b. Progresso automático: tempo (só oficial), quantidade, km e orçamento')

// Análise da prova, plano de prova e plano do objetivo
await go(raceUrl)
await expectText('Plano de prova')
await expectText('5:55 /km') // meta 2:05:00 em 21,1 km
await expectText('Metade (10,55 km)')
await go('/historico')
await clickText('a', 'Track & Field 5K')
await page.waitForFunction(() => /^\/corridas\/[^/]+$/.test(location.pathname)) ; await page.waitForFunction(() => [...document.querySelectorAll('.section-title h2')].some((h) => /status/i.test(h.textContent)), { timeout: 8000 }) // detalhe carrega sob demanda
await expectText('Como foi a prova')
await expectText('Em relação às suas provas')
await expectText('Novo recorde pessoal')
await shot('analise-prova')
ok('Análise da prova (comparação e recorde) e plano de prova com passagens')

await go('/historico')
await clickText('[role=tab]', 'Evolução')
await expectText('Provas por mês')
await expectText('Pace por distância')
await expectText('Melhor tempo oficial no ano')
await shot('evolucao')
ok('Aba Evolução: ano x anterior, provas por mês e pace por distância')

await go('/historico')
await clickText('[role=tab]', 'Gastos')
await expectText('R$ 470,00')
await expectText('Transporte')
await expectText('inclui estimativa')
await shot('gastos')
ok('Gastos por período e por categoria no Histórico')

// 7. Editar e excluir
await go(raceUrl + '/editar')
await type('#name', 'Meia Maratona de Jundiaí')
await clickText('button', 'Salvar alterações')
await page.waitForFunction(() => !location.pathname.endsWith('/editar'))
await expectText('Meia Maratona de Jundiaí')
await go('/corridas')
await clickText('a', 'Corrida das Flores')
await page.waitForFunction(() => /^\/corridas\/[^/]+$/.test(location.pathname)) ; await page.waitForFunction(() => [...document.querySelectorAll('.section-title h2')].some((h) => /status/i.test(h.textContent)), { timeout: 8000 }) // detalhe carrega sob demanda
await clickText('button', 'Excluir')
await expectText('Excluir esta corrida?')
await shot('confirmar-exclusao')
await clickText('.dialog button', 'Cancelar')
await expectText('Corrida das Flores')
await clickText('button', 'Excluir')
await clickText('.dialog button', 'Excluir')
await page.waitForFunction(() => location.pathname === '/corridas')
t = await text()
if (t.includes('Corrida das Flores')) throw new Error('Exclusão falhou')
ok('7. Edição e exclusão com confirmação')
await go(goalUrl + '/editar')
await type('#g-title', 'Sub 30 nos 5 km')
await clickText('button', 'Salvar alterações')
await page.waitForFunction(() => !location.pathname.endsWith('/editar'))
await expectText('Sub 30 nos 5 km')
await go('/objetivos')
await clickText('a', 'Correr uma prova com minha mãe')
await page.waitForFunction(() => /^\/objetivos\/[^/]+$/.test(location.pathname))
await clickText('button', 'Excluir')
await expectText('Excluir este objetivo?')
await clickText('.dialog button', 'Excluir')
await page.waitForFunction(() => location.pathname === '/objetivos')
if ((await text()).includes('minha mãe')) throw new Error('Objetivo não excluído')
ok('7c. Objetivo editado e excluído com confirmação')

// 8. Fechar e reabrir
const before = await page.evaluate(() => localStorage.getItem('minhas-corridas:v1'))
await page.close()
const page2 = await browser.newPage()
await page2.evaluateOnNewDocument((fixed) => {
  const Real = Date
  class FakeDate extends Real { constructor(...a) { super(...(a.length ? a : [fixed])) } static now() { return fixed } }
  window.Date = FakeDate
}, Date.parse(NOW))
await page2.setViewport({ width: 390, height: 844, isMobile: true })
await page2.goto(BASE + '/historico', { waitUntil: 'networkidle0' })
const t2 = await page2.evaluate(() => document.body.innerText)
if (!t2.includes('3 provas concluídas')) throw new Error('Dados perdidos ao reabrir')
await page2.goto(BASE + '/objetivos', { waitUntil: 'networkidle0' })
if (!(await page2.evaluate(() => document.body.innerText)).includes('Sub 30 nos 5 km')) throw new Error('Objetivos perdidos ao reabrir')
await page2.goto(BASE + raceUrl, { waitUntil: 'networkidle0' })
await page2.waitForFunction(() => document.body.innerText.includes('largada.png'))
ok('8. Dados mantidos ao fechar e reabrir')

// 9. Backup e restauração
const cdp2 = await page2.createCDPSession()
await cdp2.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL })
await page2.goto(BASE + '/ajustes', { waitUntil: 'networkidle0' })
await page2.waitForFunction(() => document.body.innerText.includes('3 anexos/fotos'))
await page2.evaluate(() => [...document.querySelectorAll('label.check')].find((b) => b.innerText.includes('Incluir anexos')).querySelector('input').click())
await page2.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Baixar backup')).click())
await wait(1200)
const bkName = fs.readdirSync(DL).find((f) => f.endsWith('.json') && f.includes('backup'))
const bkPath = path.join(DL, bkName)
const bk = JSON.parse(fs.readFileSync(bkPath, 'utf8'))
if (bk.races.length !== 6) throw new Error('Backup com quantidade errada: ' + bk.races.length)
if (bk.goals.length !== 4 || bk.files.length !== 3) throw new Error(`Backup sem objetivos/anexos: ${bk.goals.length} objetivos, ${bk.files.length} arquivos`)
await page2.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Apagar todos')).click())
await wait(150)
await page2.evaluate(() => [...document.querySelectorAll('.dialog button')].find((b) => b.innerText.includes('Apagar tudo')).click())
await wait(200)
if (!(await page2.evaluate(() => document.body.innerText)).includes('0 corridas e 0 objetivos')) throw new Error('Não apagou')
await page2.waitForFunction(() => document.body.innerText.includes('0 anexos/fotos'))
const input = await page2.$('input[type=file]')
// Arquivo inválido primeiro
const badPath = path.join(DL, 'ruim.json')
fs.writeFileSync(badPath, '{"foo": 1}')
await input.uploadFile(badPath)
await wait(300)
if (!(await page2.evaluate(() => document.body.innerText)).includes('não parece ser um backup')) throw new Error('Arquivo inválido aceito')
await input.uploadFile(bkPath)
await wait(300)
await page2.evaluate(() => [...document.querySelectorAll('.dialog button')].find((b) => b.innerText.includes('Restaurar')).click())
await wait(300)
const after = await page2.evaluate(() => localStorage.getItem('minhas-corridas:v1'))
if (JSON.parse(after).races.length !== JSON.parse(before).races.length) throw new Error('Restauração incompleta')
if (JSON.parse(after).goals.length !== 4) throw new Error('Objetivos não restaurados')
await page2.waitForFunction(() => document.body.innerText.includes('3 anexos/fotos'))
await page2.screenshot({ path: `${SHOTS}/${String(++step).padStart(2, '0')}-ajustes.png`, fullPage: true })
ok('9. Backup com objetivos e anexos exportado, dados apagados, arquivo inválido recusado e backup restaurado')

// Rota direta (refresh) numa página interna
await page2.goto(BASE + raceUrl, { waitUntil: 'networkidle0' })
if (!(await page2.evaluate(() => document.body.innerText)).toLowerCase().includes('meia maratona de jundiaí')) throw new Error('Rota direta falhou')
ok('Abrir link direto de uma corrida funciona')

// Rodada 1: avisos dos próximos 7 dias e repetir prova
await page2.goto(BASE + '/corridas/nova', { waitUntil: 'networkidle0' })
await page2.type('#name', 'Corrida Relâmpago')
await page2.$eval('#date', (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }, iso(5))
await page2.evaluate(() => [...document.querySelectorAll('.form > .card .seg button')].find((b) => b.innerText.includes('Inscrita')).click())
await page2.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)))
await page2.$eval('#kitPickupDate', (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }, iso(2))
await page2.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Salvar corrida')).click())
await page2.waitForFunction(() => /^\/corridas\/[^/]+$/.test(location.pathname)) ; await page2.waitForFunction(() => [...document.querySelectorAll('.section-title h2')].some((h) => /status/i.test(h.textContent)), { timeout: 8000 }) // detalhe carrega sob demanda
await page2.goto(BASE + '/', { waitUntil: 'networkidle0' })
let t3 = await page2.evaluate(() => document.body.innerText)
// A própria prova aparece no destaque (contagem), não repetida na lista da semana.
for (const s of ['Esta semana'.toUpperCase(), 'Retirar o kit', 'EM 2 DIAS', 'Faltam 5 dias', 'Corrida Relâmpago']) if (!t3.includes(s)) throw new Error('Aviso ausente: ' + s + '\n' + t3.slice(0, 900))
await page2.screenshot({ path: `${SHOTS}/${String(++step).padStart(2, '0')}-inicio-avisos.png`, fullPage: true })
ok('Avisos da semana no Início (kit) e a prova no destaque')

await page2.goto(BASE + '/corridas', { waitUntil: 'networkidle0' })
await page2.evaluate(() => [...document.querySelectorAll('a')].find((a) => a.innerText.includes('5K do Parque')).click())
await page2.waitForFunction(() => /^\/corridas\/[^/]+$/.test(location.pathname)) ; await page2.waitForFunction(() => [...document.querySelectorAll('.section-title h2')].some((h) => /status/i.test(h.textContent)), { timeout: 8000 }) // detalhe carrega sob demanda
const nextYear = Number(iso(-60).slice(0, 4)) + 1
await page2.waitForFunction((y) => [...document.querySelectorAll('a')].some((a) => a.innerText.includes('Repetir em ' + y)), { timeout: 8000 }, nextYear) // detalhe carrega sob demanda
await page2.evaluate((y) => [...document.querySelectorAll('a')].find((a) => a.innerText.includes('Repetir em ' + y)).click(), nextYear)
await page2.waitForSelector('#name')
const prefilled = await page2.$eval('#name', (el) => el.value)
const cityPrefilled = await page2.$eval('#city', (el) => el.value)
if (prefilled !== '5K do Parque' || cityPrefilled !== 'Jundiaí') throw new Error('Repetir não preencheu')
t3 = await page2.evaluate(() => document.body.innerText)
if (!t3.includes('Copiado de')) throw new Error('Sem aviso de cópia')
await page2.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Salvar corrida')).click())
await new Promise((r) => setTimeout(r, 200))
if (!(await page2.evaluate(() => document.body.innerText)).includes('Escolha a data')) throw new Error('Repetir salvou sem data')
await page2.$eval('#date', (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })) }, iso(300))
await page2.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Salvar corrida')).click())
await page2.waitForFunction(() => /^\/corridas\/[^/]+$/.test(location.pathname)) ; await page2.waitForFunction(() => [...document.querySelectorAll('.section-title h2')].some((h) => /status/i.test(h.textContent)), { timeout: 8000 }) // detalhe carrega sob demanda
t3 = await page2.evaluate(() => document.body.innerText)
if (!t3.includes('Tenho interesse') || t3.includes('Registrar resultado')) throw new Error('Cópia com status/resultado errado')
const count5k = await page2.evaluate(() => JSON.parse(localStorage.getItem('minhas-corridas:v1')).races.filter((r) => r.name === '5K do Parque').length)
if (count5k !== 2) throw new Error('Original alterado em vez de copiado')
ok('Repetir prova no ano seguinte: preenchida, sem data/resultado, original intacto')

// Rodada 2a: preencher pelo link (resposta da função simulada com o leitor real)
const fixture = `<html><head><title>Maratona de Floripa 2027 | Ticket</title><script type="application/ld+json">{"@type":"SportsEvent","name":"Maratona Internacional de Floripa","startDate":"${iso(200)}T06:30:00-03:00","location":{"name":"Beira-Mar Norte","address":{"addressLocality":"Florianópolis","addressRegion":"SC"}},"offers":{"price":"189.90"},"description":"Provas de 5K, 10K, meia maratona e maratona"}</script></head><body></body></html>`
await page2.setRequestInterception(true)
page2.on('request', (req) => {
  const u = new URL(req.url())
  if (u.pathname !== '/api/preview') return req.continue()
  const target = u.searchParams.get('url')
  if (target.includes('quebrado')) return req.respond({ status: 502, contentType: 'application/json', body: JSON.stringify({ error: 'O site respondeu com erro (500).' }) })
  const { fields, sources } = parseRacePage(fixture, target)
  req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ fields, sources }) })
})
await page2.goto(BASE + '/corridas/nova', { waitUntil: 'networkidle0' })
await page2.evaluate(() => (document.querySelector('details.link-import').open = true))
const linkInput = 'input[aria-label="Link da página de inscrição"]'
await page2.type(linkInput, 'site sem https')
await page2.evaluate(() => [...document.querySelectorAll('.link-import button')].find((b) => b.innerText === 'Buscar').click())
await new Promise((r) => setTimeout(r, 200))
if (!(await page2.evaluate(() => document.body.innerText)).includes('Cole o link completo')) throw new Error('Link inválido aceito')
await page2.$eval(linkInput, (el) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ''); el.dispatchEvent(new Event('input', { bubbles: true })) })
await page2.type(linkInput, 'https://exemplo.com/quebrado')
await page2.keyboard.press('Enter')
await page2.waitForFunction(() => document.body.innerText.includes('respondeu com erro'))
await page2.$eval(linkInput, (el) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, ''); el.dispatchEvent(new Event('input', { bubbles: true })) })
await page2.type(linkInput, 'https://exemplo.com/maratona-floripa')
await page2.evaluate(() => [...document.querySelectorAll('.link-import button')].find((b) => b.innerText === 'Buscar').click())
await page2.waitForSelector('.link-import .found')
await page2.screenshot({ path: `${SHOTS}/${String(++step).padStart(2, '0')}-link-encontrado.png`, fullPage: true })
// desmarca o valor
await page2.evaluate(() => [...document.querySelectorAll('.link-import .found label')].find((l) => l.innerText.includes('INSCRIÇÃO A PARTIR DE') || l.innerText.toLowerCase().includes('inscrição a partir de')).querySelector('input').click())
await page2.evaluate(() => [...document.querySelectorAll('.link-import button')].find((b) => b.innerText === 'Aplicar').click())
await new Promise((r) => setTimeout(r, 200))
const vals = await page2.evaluate(() => ({ name: document.querySelector('#name').value, date: document.querySelector('#date')?.value, city: document.querySelector('#city').value, state: document.querySelector('#state').value, start: document.querySelector('#startTime').value, fee: document.querySelector('#fee').value, url: document.querySelector('#signupUrl').value }))
if (vals.name !== 'Maratona Internacional de Floripa' || vals.date !== iso(200) || vals.city !== 'Florianópolis' || vals.state !== 'SC' || vals.start !== '06:30' || vals.fee !== '' || vals.url !== 'https://exemplo.com/maratona-floripa') throw new Error('Preenchimento pelo link incorreto: ' + JSON.stringify(vals))
await page2.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Salvar corrida')).click())
await page2.waitForFunction(() => /^\/corridas\/[^/]+$/.test(location.pathname)) ; await page2.waitForFunction(() => [...document.querySelectorAll('.section-title h2')].some((h) => /status/i.test(h.textContent)), { timeout: 8000 }) // detalhe carrega sob demanda
t3 = await page2.evaluate(() => document.body.innerText)
if (!t3.includes('Opções: 5 / 10 / 21,1 / 42,195 km')) throw new Error('Distâncias do evento não aplicadas\n' + t3.slice(0, 600))
ok('2a. Preencher pelo link: validação, erro do site, conferência campo a campo e aplicação')

// Rodada 2b: arquivo do relógio no resultado
function tcxFile() {
  let t = Date.parse(iso(-20) + 'T09:00:00Z')
  const pts = []
  for (let d = 0; d <= 5080; d += 40) { pts.push({ d, t, hr: 160, alt: 700 + (d % 1000) / 200 }); t += d >= 3000 && d < 4000 ? 15000 : 14000 }
  return `<?xml version="1.0"?><TrainingCenterDatabase><Activities><Activity Sport="Running"><Lap StartTime="x"><TotalTimeSeconds>${(pts.at(-1).t - pts[0].t) / 1000}</TotalTimeSeconds><DistanceMeters>5080</DistanceMeters><Track>${pts.map((x) => `<Trackpoint><Time>${new Date(x.t).toISOString()}</Time><AltitudeMeters>${x.alt}</AltitudeMeters><DistanceMeters>${x.d}</DistanceMeters><HeartRateBpm><Value>${x.hr}</Value></HeartRateBpm></Trackpoint>`).join('')}</Track></Lap></Activity></Activities></TrainingCenterDatabase>`
}
const tcxPath = path.join(DL, 'track-field.tcx'); fs.writeFileSync(tcxPath, tcxFile())
const fitPath = path.join(DL, 'atividade.fit'); fs.writeFileSync(fitPath, 'FIT')
await page2.goto(BASE + '/historico', { waitUntil: 'networkidle0' })
await page2.evaluate(() => [...document.querySelectorAll('[role=tab]')].find((b) => b.innerText === 'Provas').click())
await page2.evaluate(() => [...document.querySelectorAll('a')].find((a) => a.innerText.includes('Track & Field 5K')).click())
await page2.waitForFunction(() => /^\/corridas\/[^/]+$/.test(location.pathname)) ; await page2.waitForFunction(() => [...document.querySelectorAll('.section-title h2')].some((h) => /status/i.test(h.textContent)), { timeout: 8000 }) // detalhe carrega sob demanda
const tfUrl = new URL(page2.url()).pathname
await page2.goto(BASE + tfUrl + '/resultado', { waitUntil: 'networkidle0' })
const watchInput = await page2.$('input[data-testid=watch-input]')
await watchInput.uploadFile(fitPath)
await page2.waitForFunction(() => document.body.innerText.includes('não é um FIT'))
await watchInput.uploadFile(tcxPath)
await page2.waitForFunction(() => document.body.innerText.includes('Arquivo lido'))
t3 = await page2.evaluate(() => document.body.innerText)
if (!t3.includes('5,08 km') || !t3.includes('mais lento') || !t3.includes('+80 m da oficial')) throw new Error('Resumo do relógio incompleto\n' + t3.slice(0, 1500))
if ((await page2.$eval('#netTime', (el) => el.value)) !== '29:40') throw new Error('Tempo oficial foi sobrescrito')
await page2.screenshot({ path: `${SHOTS}/${String(++step).padStart(2, '0')}-resultado-relogio.png`, fullPage: true })
await page2.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Salvar resultado')).click())
await page2.waitForFunction(() => !location.pathname.endsWith('/resultado')) ; await page2.waitForFunction(() => [...document.querySelectorAll('.section-title h2')].some((h) => /status/i.test(h.textContent)), { timeout: 8000 }) // detalhe carrega sob demanda
// O detalhe da prova carrega sob demanda: espera o resumo do relógio aparecer.
await page2.waitForFunction(() => /do relógio/i.test(document.body.innerText), { timeout: 8000 }).catch(() => {})
t3 = await page2.evaluate(() => document.body.innerText)
if (!t3.includes('DO RELÓGIO') && !t3.includes('Do relógio')) throw new Error('Resumo do relógio não aparece no detalhe')
if (!t3.includes('29:40') || !t3.includes('5:56')) throw new Error('Pace oficial mudou')
await page2.reload({ waitUntil: 'networkidle0' })
if (!(await page2.evaluate(() => document.body.innerText)).includes('Frequência cardíaca')) throw new Error('Resumo do relógio não persistiu')
await page2.screenshot({ path: `${SHOTS}/${String(++step).padStart(2, '0')}-detalhe-relogio.png`, fullPage: true })
ok('2b. Arquivo do relógio: .FIT inválido recusado, TCX lido (parciais, FC, diferença p/ oficial), tempo oficial preservado')

// .ZIP do "Exportar original" do Garmin (FIT gerado com o codificador oficial)
{
  const enc = new Encoder()
  const st = new Date(iso(-20) + 'T09:00:00Z')
  enc.onMesg(Profile.MesgNum.FILE_ID, { manufacturer: 'development', product: 1, timeCreated: st, type: 'activity' })
  let tt = st.getTime()
  for (let d = 0; d <= 5030; d += 10) { enc.onMesg(Profile.MesgNum.RECORD, { timestamp: new Date(tt), distance: d, heartRate: 158 }); tt += 3540 }
  const end = new Date(tt - 3540)
  const tot = (end - st) / 1000
  enc.onMesg(Profile.MesgNum.SESSION, { timestamp: end, startTime: st, sport: 'running', totalElapsedTime: tot, totalTimerTime: tot, totalDistance: 5030, avgHeartRate: 158, maxHeartRate: 171, totalAscent: 12 })
  const fit = Buffer.from(enc.close())
  const comp = deflateRawSync(fit), nm = Buffer.from('987654_ACTIVITY.fit')
  const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(fit.length, 22); lh.writeUInt16LE(nm.length, 26)
  const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(fit.length, 24); ch.writeUInt16LE(nm.length, 28)
  const eo = Buffer.alloc(22); eo.writeUInt32LE(0x06054b50, 0); eo.writeUInt16LE(1, 8); eo.writeUInt16LE(1, 10); eo.writeUInt32LE(46 + nm.length, 12); eo.writeUInt32LE(30 + nm.length + comp.length, 16)
  const zipPath = path.join(DL, 'atividade_garmin.zip')
  fs.writeFileSync(zipPath, Buffer.concat([lh, nm, comp, ch, nm, eo]))
  await page2.goto(BASE + tfUrl + '/resultado', { waitUntil: 'networkidle0' })
  await (await page2.$('input[data-testid=watch-input]')).uploadFile(zipPath)
  await page2.waitForFunction(() => document.body.innerText.includes('Arquivo lido'))
  const tz = await page2.evaluate(() => document.body.innerText)
  if (!tz.includes('5,03 km') || !tz.includes('máx. 171 bpm') || !tz.includes('12 m')) throw new Error('ZIP/FIT não lido\n' + tz.slice(0, 1200))
  await page2.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.innerText.includes('Salvar resultado')).click())
  await page2.waitForFunction(() => !location.pathname.endsWith('/resultado')) ; await page2.waitForFunction(() => [...document.querySelectorAll('.section-title h2')].some((h) => /status/i.test(h.textContent)), { timeout: 8000 }) // detalhe carrega sob demanda
  await page2.waitForFunction(() => document.body.innerText.includes('(FIT)'), { timeout: 8000 }).catch(() => {}) // detalhe carrega sob demanda
  if (!(await page2.evaluate(() => document.body.innerText)).includes('(FIT)')) throw new Error('Resumo FIT não salvo')
  ok('2c. .ZIP do Garmin (“Exportar original”) com .FIT lido e salvo')
}

await browser.close()
if (errors.length) {
  console.log('\nErros no console:\n' + errors.join('\n'))
  process.exit(1)
}
console.log('\nTodos os fluxos passaram.')
