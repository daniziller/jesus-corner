// Manual da agência em PDF (Campanhas e Marketing), com sumário.
// Como usar: npx vite --port 5179 (em outro terminal), depois
//   node scripts/manual-agencia/manual.cjs [pasta-de-saída]
// Percorre dev/painel-agencia.html (dados de exemplo), tira as telas com a
// parte importante destacada e monta o PDF: capa, sumário, uma página por
// passo (tela + explicação) e dicas. Não vai para produção.
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')

const OUT = path.resolve(process.argv[2] ?? 'manual-agencia')
fs.mkdirSync(OUT, { recursive: true })
const URL = 'http://localhost:5179/dev/painel-agencia.html?papel=agencia'

// Partes do manual; cada passo ganha a tela capturada abaixo.
const PARTS = [
  { title: 'Entrar no painel', intro: 'No computador, abra app.jesuscorner.app, clique em Entrar e entre com a conta vanessa@somosaurora.com.br (só ela tem acesso a esta parte). O painel abre sozinho.', steps: [] },
  { title: 'Criar o link de uma campanha', intro: 'Cada campanha tem um link próprio, criado antes de publicar o anúncio.', steps: [] },
  { title: 'Acompanhar os resultados', intro: 'Tudo na aba Campanhas.', steps: [] },
  { title: 'Encerrar uma campanha', intro: '', steps: [] },
  { title: 'Números gerais do app', intro: 'Tudo na aba Marketing: só totais e porcentagens.', steps: [] },
]
const TIPS = [
  'Uma campanha nova = um link novo, criado antes de publicar.',
  'Deixe <b>Separar por rede</b> marcado e use cada link só na sua rede.',
  '<b>Use sempre o link “Lojas”</b>, em todas as redes. Ele descobre se o celular é iPhone ou Android e leva para a loja certa (enquanto o app não estiver na App Store, no iPhone abre o app na web).',
  'Quando a campanha acabar, <b>Arquivar</b>. Nada se perde.',
  'Dúvida sobre um número? Veja <b>Como ler os números</b>, no fim da aba Campanhas.',
]

;(async () => {
  const b = await chromium.launch()
  const p = await b.newPage({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1.5 })
  p.on('pageerror', e => console.log('ERR', e.message))
  await p.goto(URL); await p.waitForTimeout(1500)
  await p.addStyleTag({ content: 'main::after{content:"";display:block;height:200px}' })
  const main = p.locator('main')
  const clear = () => p.evaluate(() => document.querySelectorAll('[data-manual]').forEach(e => e.remove()))

  async function shot(part, title, text, locs, { scroll = true } = {}) {
    await clear()
    if (scroll) {
      await p.evaluate(el => {
        const m = el.closest('main'); if (!m) return
        m.scrollTop += el.getBoundingClientRect().top - m.getBoundingClientRect().top - 70
      }, await locs[0].first().elementHandle())
      await p.waitForTimeout(250)
    }
    const rs = []
    for (const l of locs) { const r = await l.first().boundingBox(); if (r) rs.push(r) }
    const x = Math.min(...rs.map(r => r.x)), y = Math.min(...rs.map(r => r.y))
    const rect = { x, y, w: Math.max(...rs.map(r => r.x + r.width)) - x, h: Math.max(...rs.map(r => r.y + r.height)) - y }
    await p.evaluate(r => {
      const d = document.createElement('div'); d.dataset.manual = ''
      d.style.cssText = `position:fixed;z-index:9999;left:${r.x - 8}px;top:${r.y - 8}px;width:${r.w + 16}px;height:${r.h + 16}px;border:3px solid #F26B1D;border-radius:16px;box-shadow:0 0 0 9999px rgba(20,16,12,.38);pointer-events:none`
      document.body.appendChild(d)
    }, rect)
    await p.waitForTimeout(150)
    const buf = await p.screenshot({ type: 'jpeg', quality: 85 })
    PARTS[part].steps.push({ title, text, img: buf.toString('base64') })
    await clear()
  }

  // 1. Entrar
  await shot(0, 'As duas abas do painel', '<b>Campanhas</b>: os links dos anúncios e o resultado de cada um. <b>Marketing</b>: os números gerais do app. Para sair, use <b>Sair</b>, no canto de cima.', [p.getByRole('tab', { name: 'Campanhas' }), p.getByRole('tab', { name: 'Marketing' })], { scroll: false })

  // 2. Criar link
  await shot(1, 'Clique em “Criar link”', 'Faça isso para cada campanha nova, antes de publicar o anúncio.', [main.getByRole('button', { name: 'Criar link' }).first()])
  await main.getByRole('button', { name: 'Criar link' }).first().click(); await p.waitForTimeout(300)
  const dlg = p.locator('[data-folha="criar-link"]')
  await dlg.locator('input').first().fill('Carrossel de Natal'); await p.waitForTimeout(200)
  await shot(1, 'Nome, código e “Separar por rede”', 'Dê um nome que vocês reconheçam (ex.: “Carrossel de Natal”). O código é sugerido sozinho. Deixe <b>Separar por rede</b> marcado: o painel cria um link para o <b>Meta</b>, um para o <b>TikTok</b> e um para a <b>Web</b>. Depois clique em <b>Criar link</b>.', [dlg.locator('label').nth(0), dlg.locator('label').nth(2)], { scroll: false })
  await dlg.locator('button[type="submit"]').click(); await p.waitForTimeout(500)
  await shot(1, 'Copie o link certo para cada rede', '<b>Use sempre o botão “Lojas”</b>, em todas as redes: o link descobre se o celular é iPhone ou Android e leva para a loja certa. Clique em <b>Lojas</b> para copiar e cole no anúncio daquela rede. Nunca use o link de uma rede na outra.', [dlg.locator('[data-rede="meta"]')], { scroll: false })
  await p.keyboard.press('Escape'); await p.waitForTimeout(300)
  if (await dlg.count()) { await dlg.getByRole('button').first().click(); await p.waitForTimeout(400) }

  // 3. Resultados
  await shot(2, 'Período e resumo', 'Escolha o período: 7, 30 ou 90 dias, desde o começo, <b>Este mês</b> ou <b>Escolher datas</b> (de… até…). Os cartões somam todas as campanhas: visitas, cadastros, primeira abertura do app, testes grátis e assinaturas.', [main.getByRole('group', { name: 'Período' }), main.locator('[data-stat="linked"]')])
  const vd = main.locator('[data-linha="VD01"]')
  await shot(2, 'Resultado de cada campanha e de cada rede', 'Cada campanha mostra o <b>total</b> e, embaixo, uma linha por rede (Meta, TikTok, Web). O botão <b>3 redes</b> abre e fecha essas linhas; <b>Lojas</b> copia o link de novo.', [vd, main.locator('[data-linha="VD01|VD01WB"]')])
  await shot(2, 'Escolha o que ver na tabela', '<b>Visitas e cadastros</b>: quem abriu o link e criou conta. <b>Uso do app</b>: quem abriu o app e voltou no 3º e no 7º dia. <b>Premium</b>: testes grátis e assinaturas. <b>Por dia</b> mostra o dia a dia.', [main.getByRole('group', { name: 'Como ver' }), main.getByRole('group', { name: 'O que ver' })])
  await shot(2, 'Baixar em planilha', '<b>Planilha por anúncio</b> (total de cada campanha e rede) ou <b>Planilha por dia</b>. Abrem no Excel e no Google Planilhas.', [main.getByRole('button', { name: 'Planilha por anúncio' }), main.getByRole('button', { name: 'Planilha por dia' })])

  // 4. Arquivar
  await shot(3, 'Arquivar', 'Quando a campanha acabar, clique em <b>Arquivar</b>. Ela sai da lista, mas os números continuam guardados (veja em <b>Mostrar arquivados</b>).', [vd.getByRole('button', { name: /Arquivar/ })])

  // 5. Marketing
  await p.getByRole('tab', { name: 'Marketing' }).click(); await p.waitForTimeout(800)
  const sec = i => main.locator('section').nth(i)
  await shot(4, 'Cadastros e de onde vieram', 'O período também pode ser <b>Este mês</b> ou datas escolhidas. Contas novas no período, comparação com o período anterior e de onde vieram: site, Google Play ou App Store.', [sec(0)])
  await shot(4, 'Uso do app e quem volta', 'Quantos usam o app hoje, em 7 e em 30 dias, e quantos voltam no dia seguinte, no 3º e no 7º dia depois de criar a conta.', [sec(1), sec(2)])
  await shot(4, 'Começo do app e assinantes', 'Quantas pessoas passam por cada passo do começo do app (mostra onde desistem), testes grátis e assinantes. Só contagens.', [sec(3), sec(4)])
  await b.close()

  // ── PDF ────────────────────────────────────────────────────────────────
  let n = 0
  const parts = PARTS.map((pt, i) => ({ ...pt, num: i + 1, steps: pt.steps.map(s => ({ ...s, n: ++n })) }))
  const toc = parts.map(pt => `<li><a href="#p${pt.num}">${pt.num}. ${pt.title}</a><ul>${pt.steps.map(s => `<li><a href="#s${s.n}">Passo ${s.n} · ${s.title}</a></li>`).join('')}</ul></li>`).join('')
    + `<li><a href="#dicas">${parts.length + 1}. Dicas para lembrar</a></li>`
  const pages = parts.map(pt => pt.steps.map((s, j) => `
    <section class="step" id="s${s.n}">${j === 0 ? `<a id="p${pt.num}"></a>` : ''}
      <p class="kicker">${pt.num}. ${pt.title}${j === 0 && pt.intro ? ` <span>— ${pt.intro}</span>` : ''}</p>
      <img src="data:image/jpeg;base64,${s.img}">
      <div class="cap"><span class="num">${s.n}</span><div><h2>${s.title}</h2><p>${s.text}</p></div></div>
    </section>`).join('')).join('')
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Manual da agência — Campanhas e Marketing</title>
<link rel="stylesheet" href="http://localhost:5179/fonts/fonts.css"><style>
@page { size: A4 landscape; margin: 0 }
* { box-sizing: border-box }
body { margin: 0; font-family: Manrope, system-ui, sans-serif; color: #1C1814; background: #fff }
section { width: 297mm; height: 210mm; padding: 13mm 18mm; page-break-after: always; overflow: hidden }
.cover { background: #1C1814; color: #fff; display: flex; flex-direction: column; justify-content: center; padding: 0 28mm }
.cover .k { font: 800 12pt/1 Manrope; letter-spacing: .18em; text-transform: uppercase; color: #E8A33D; margin: 0 0 8mm }
.cover h1 { font: 800 32pt/1.12 Manrope; letter-spacing: -1px; margin: 0 0 8mm; max-width: 220mm }
.cover p { font: 500 14pt/1.5 Manrope; color: rgba(255,255,255,.78); margin: 0; max-width: 200mm }
h1.t { font: 800 24pt/1.1 Manrope; margin: 0 0 8mm }
.toc { columns: 2; column-gap: 16mm; font: 700 13pt/1.5 Manrope; margin: 0; padding: 0; list-style: none }
.toc > li { break-inside: avoid; margin: 0 0 6mm }
.toc ul { list-style: none; padding: 1mm 0 0 6mm; margin: 0; font: 500 11.5pt/1.7 Manrope }
.toc a { color: #1C1814; text-decoration: none }
.toc ul a { color: #6b6258 }
.kicker { font: 800 10pt/1.3 Manrope; letter-spacing: .06em; text-transform: uppercase; color: #F26B1D; margin: 0 0 4mm }
.kicker span { text-transform: none; letter-spacing: 0; color: #6b6258; font-weight: 600 }
.step img { display: block; width: 100%; height: 128mm; object-fit: cover; object-position: top; border-radius: 4mm; border: 1px solid #e6dfd6 }
.cap { display: flex; gap: 6mm; margin-top: 6mm; align-items: flex-start }
.num { flex-shrink: 0; width: 11mm; height: 11mm; border-radius: 50%; background: #F26B1D; color: #fff; font: 800 13pt/11mm Manrope; text-align: center }
.cap h2 { font: 800 16pt/1.2 Manrope; margin: 0 0 2mm }
.cap p { font: 500 12pt/1.5 Manrope; margin: 0; color: #3b342d }
.tips ol { font: 500 14pt/1.55 Manrope; padding-left: 8mm; margin: 0 }
.tips li { margin: 0 0 4mm }
</style></head><body>
<section class="cover"><p class="k">Jesus' Corner · Manual da agência</p><h1>Campanhas e Marketing: criar os links dos anúncios e acompanhar os resultados</h1><p>Passo a passo do painel, na versão web do app (app.jesuscorner.app). Os números das telas são de exemplo.</p></section>
<section><h1 class="t">Sumário</h1><ul class="toc">${toc}</ul></section>
${pages}
<section class="tips" id="dicas"><p class="kicker">${parts.length + 1}. Dicas para lembrar</p><h1 class="t">Para os números saírem certos</h1><ol>${TIPS.map(t => `<li>${t}</li>`).join('')}</ol></section>
</body></html>`
  const b2 = await chromium.launch(); const p2 = await b2.newPage()
  // Abre uma página do servidor antes, para a fonte (/fonts/…) carregar.
  await p2.goto('http://localhost:5179/fonts/fonts.css')
  await p2.setContent(html, { waitUntil: 'networkidle' })
  await p2.evaluate(() => document.fonts.ready)
  const file = path.join(OUT, 'Manual-Aurora-Campanhas-e-Marketing.pdf')
  await p2.pdf({ path: file, format: 'A4', landscape: true, printBackground: true })
  await b2.close()
  console.log('PDF:', file, '· passos:', n)
})()
