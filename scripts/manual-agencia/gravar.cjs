// Como usar: npx vite --port 5179 (em outro terminal), depois
//   node scripts/manual-agencia/gravar.cjs
// Grava os quadros na pasta de rascunho (OUT); o vídeo sai com ffmpeg
// (um trecho por quadro, com fade) e o PDF com uma página por quadro.
// Grava o manual da agência: percorre dev/painel-agencia.html passo a passo,
// destaca a parte da tela e põe a legenda embaixo. Salva quadros PNG + roteiro.
const { chromium } = require('playwright')
const fs = require('fs')
const OUT = '/tmp/claude-0/s/053995877798/scratchpad/manual/quadros'
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true })
const URL = 'http://localhost:5179/dev/painel-agencia.html?papel=agencia'

const STEPS = []
let n = 0

;(async () => {
  const b = await chromium.launch()
  const p = await b.newPage({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1.5 })
  p.on('pageerror', e => console.log('ERR', e.message))
  await p.goto(URL); await p.waitForTimeout(1500)
  // Espaço no fim da página para a legenda não cobrir o último bloco.
  await p.addStyleTag({ content: 'main::after{content:"";display:block;height:240px}' })

  const clear = () => p.evaluate(() => document.querySelectorAll('[data-manual]').forEach(e => e.remove()))
  async function scrollTo(loc) {
    await p.evaluate(el => {
      const main = el.closest('main')
      if (!main) return
      const r = el.getBoundingClientRect(), m = main.getBoundingClientRect()
      main.scrollTop += r.top - m.top - 70
    }, await loc.first().elementHandle())
    await p.waitForTimeout(250)
  }
  async function rectOf(locs) {
    const rs = []
    for (const l of locs) { const bx = await l.first().boundingBox(); if (bx) rs.push(bx) }
    const x = Math.min(...rs.map(r => r.x)), y = Math.min(...rs.map(r => r.y))
    return { x, y, w: Math.max(...rs.map(r => r.x + r.width)) - x, h: Math.max(...rs.map(r => r.y + r.height)) - y }
  }
  async function frame({ title, text, locs = null, scroll = true, card = null }) {
    n++
    await clear()
    if (locs && scroll) await scrollTo(locs[0])
    const rect = locs ? await rectOf(locs) : null
    await p.evaluate(({ title, text, rect, card, step }) => {
      const mk = (css, html = '') => { const d = document.createElement('div'); d.dataset.manual = ''; d.style.cssText = css; d.innerHTML = html; document.body.appendChild(d); return d }
      if (card) {
        mk(`position:fixed;inset:0;z-index:9998;background:#1C1814;display:flex;flex-direction:column;justify-content:center;padding:0 120px;font-family:var(--font-bento);color:#fff`,
          `<p style="font:800 15px/1 var(--font-bento);letter-spacing:.18em;text-transform:uppercase;color:#E8A33D;margin:0 0 22px">${card.kicker}</p>
           <h1 style="font:800 46px/1.1 var(--font-bento);letter-spacing:-1.5px;margin:0 0 26px;max-width:960px">${card.title}</h1>
           ${card.items ? `<ol style="margin:0;padding-left:28px;font:500 22px/1.55 var(--font-bento);color:rgba(255,255,255,.86);max-width:980px">${card.items.map(i => `<li style="margin:0 0 12px">${i}</li>`).join('')}</ol>` : ''}
           ${card.sub ? `<p style="font:500 22px/1.5 var(--font-bento);color:rgba(255,255,255,.75);margin:0;max-width:900px">${card.sub}</p>` : ''}`)
        return
      }
      if (rect) {
        const pad = 8
        mk(`position:fixed;z-index:9997;left:${rect.x - pad}px;top:${rect.y - pad}px;width:${rect.w + pad * 2}px;height:${rect.h + pad * 2}px;border:3px solid #F26B1D;border-radius:16px;box-shadow:0 0 0 9999px rgba(20,16,12,.42);pointer-events:none`)
      }
      mk(`position:fixed;left:0;right:0;bottom:0;z-index:9999;background:#1C1814;color:#fff;padding:18px 36px 20px;display:flex;gap:22px;align-items:flex-start;font-family:var(--font-bento)`,
        `<span style="flex-shrink:0;margin-top:2px;border-radius:10px;background:#F26B1D;color:#1C1814;padding:7px 12px;font:800 14px/1 var(--font-bento)">${step}</span>
         <div><p style="margin:0 0 6px;font:800 21px/1.2 var(--font-bento)">${title}</p><p style="margin:0;font:500 16.5px/1.45 var(--font-bento);color:rgba(255,255,255,.82)">${text}</p></div>`)
    }, { title, text, rect, card, step: `Passo ${n}` })
    await p.waitForTimeout(200)
    const file = `${OUT}/${String(n).padStart(2, '0')}.png`
    await p.screenshot({ path: file })
    STEPS.push({ file, title: title ?? card?.title, text: text ?? (card?.items ?? [card?.sub]).join(' ') })
    await clear()
  }

  const main = p.locator('main')
  // ── Abertura e entrada ─────────────────────────────────────────────────
  await frame({ card: { kicker: "Jesus' Corner · Manual da agência", title: 'Campanhas e Marketing: como criar os links dos anúncios e acompanhar os resultados', sub: 'Um passo a passo do painel, na versão web do app. Os números destas telas são de exemplo.' } })
  await frame({ card: { kicker: 'Antes de começar', title: 'Como entrar no painel', items: [
    'No computador, abra <b>app.jesuscorner.app</b> no navegador.',
    'Clique em <b>Entrar</b> e use o e-mail e a senha da conta da Aurora.',
    'O painel abre sozinho, já na área Campanhas. Não precisa procurar nenhum menu.',
    'Funciona também no celular, mas no computador é mais fácil ver as tabelas.',
  ] } })
  await frame({ title: 'As duas abas do painel', text: '<b>Campanhas</b>: os links dos anúncios e o resultado de cada um. <b>Marketing</b>: os números gerais do app (cadastros, uso, retenção e assinantes). Para sair, use <b>Sair</b>, no canto de cima.', locs: [p.getByRole('tab', { name: 'Campanhas' }), p.getByRole('tab', { name: 'Marketing' })], scroll: false })

  // ── Campanhas: visão geral ─────────────────────────────────────────────
  await frame({ title: 'Escolha o período', text: 'Todos os números da página seguem o período escolhido: últimos 7, 30 ou 90 dias, ou desde o começo.', locs: [main.getByRole('group', { name: 'Período' })] })
  await frame({ title: 'O resumo de todos os anúncios', text: 'Somando todos os links no período: visitas ao site, cadastros, primeira abertura do app, volta no 3º e 7º dia, testes grátis, assinaturas e renovações. Valores em dinheiro não aparecem no painel.', locs: [main.locator('[data-stat="visits"]'), main.locator('[data-stat="linked"]')] })

  // ── Criar link ─────────────────────────────────────────────────────────
  await frame({ title: 'Criar o link de um anúncio novo', text: 'Para cada anúncio novo, clique em <b>Criar link</b>. Faça isso antes de publicar o anúncio, para já usar o link certo.', locs: [main.getByRole('button', { name: 'Criar link' }).first()] })
  await main.getByRole('button', { name: 'Criar link' }).first().click(); await p.waitForTimeout(300)
  const dlg = p.locator('[data-folha="criar-link"]')
  await dlg.locator('input').first().fill('Carrossel de Natal'); await p.waitForTimeout(200)
  await frame({ title: 'Dê um nome ao anúncio', text: 'Um nome que vocês reconheçam no relatório, por exemplo "Carrossel de Natal". Quem clica no anúncio não vê esse nome.', locs: [dlg.locator('label').nth(0)], scroll: false })
  await frame({ title: 'O código e a opção "Separar por rede"', text: 'O código é sugerido pelo nome (pode trocar, até 10 letras e números). Deixe <b>Separar por rede</b> marcado: o painel cria um link para o <b>Meta</b>, um para o <b>TikTok</b> e um para a <b>Web</b>, e o relatório mostra cada rede separada.', locs: [dlg.locator('label').nth(1), dlg.locator('label').nth(2)], scroll: false })
  await frame({ title: 'Confira os links antes de criar', text: 'Aqui aparecem os três links que serão criados. Depois é só clicar em <b>Criar link</b>.', locs: [dlg.locator('span', { hasText: 'Meta: https' }).locator('..')], scroll: false })
  await dlg.locator('button[type="submit"]').click(); await p.waitForTimeout(500)
  await frame({ title: 'Pronto: um link por rede', text: 'Cada rede tem dois links. <b>Site</b> leva ao site jesuscorner.app. <b>Lojas</b> leva direto à loja do celular (App Store no iPhone, Google Play no Android); no computador, ou enquanto o app não estiver na App Store, abre o app na web.', locs: [dlg], scroll: false })
  await frame({ title: 'Copie e cole no anúncio da rede certa', text: 'Clique em <b>Site</b> ou <b>Lojas</b> para copiar e cole no anúncio do <b>Meta</b>. Depois faça o mesmo com o link do <b>TikTok</b> e o da <b>Web</b>. Nunca use o link de uma rede na outra: é isso que separa os números.', locs: [dlg.locator('[data-rede="meta"]')], scroll: false })
  await dlg.getByRole('button', { name: 'Fechar' }).first().click().catch(async () => { await p.keyboard.press('Escape') }); await p.waitForTimeout(500)
  if (await dlg.count()) { await dlg.locator('button').first().click(); await p.waitForTimeout(500) }

  // ── Relatório ──────────────────────────────────────────────────────────
  const vd = main.locator('[data-linha="VD01"]')
  await frame({ title: 'O resultado de cada anúncio', text: 'Cada anúncio aparece com o <b>total</b> e, embaixo, uma linha por <b>rede</b>: aqui dá para ver quantas visitas e cadastros vieram do Meta, do TikTok e da Web.', locs: [vd, main.locator('[data-linha="VD01|VD01WB"]')] })
  await frame({ title: 'Abrir, fechar e copiar de novo', text: 'O botão <b>3 redes</b> mostra ou esconde as linhas das redes. Em cada rede, <b>Site</b> e <b>Lojas</b> copiam o link de novo quando precisar.', locs: [vd.getByRole('button', { name: /redes/ }), main.locator('[data-linha="VD01|VD01ME"]')] })
  const grupo = main.getByRole('group', { name: 'O que ver' })
  await frame({ title: 'O que ver na tabela', text: '<b>Visitas e cadastros</b>: quem abriu o site e criou conta. <b>Uso do app</b>: quem abriu o app e voltou no 3º e no 7º dia. <b>Premium</b>: testes grátis e assinaturas.', locs: [grupo] })
  await grupo.getByRole('button', { name: 'Uso do app' }).click(); await p.waitForTimeout(300)
  await frame({ title: 'Exemplo: Uso do app', text: 'Mostra quantas pessoas de cada anúncio e de cada rede abriram o app depois do cadastro e quantas voltaram no 3º e no 7º dia: um bom sinal da qualidade de quem o anúncio trouxe.', locs: [vd, main.locator('[data-linha="VD01|VD01WB"]')] })
  await grupo.getByRole('button', { name: 'Premium' }).click(); await p.waitForTimeout(300)
  await frame({ title: 'Exemplo: Premium', text: 'Testes grátis, assinaturas mensais e anuais, renovações e cancelamentos de quem veio por cada anúncio.', locs: [vd, main.locator('[data-linha="VD01|VD01WB"]')] })
  await grupo.getByRole('button', { name: 'Visitas e cadastros' }).click()
  await main.getByRole('button', { name: 'Por dia', exact: true }).click(); await p.waitForTimeout(300)
  await frame({ title: 'Ver dia a dia', text: 'Em <b>Por dia</b>, cada linha é um dia de um anúncio (ou de uma rede). Útil para ver o efeito de um post ou de uma mudança de verba.', locs: [main.getByRole('group', { name: 'Como ver' }), main.locator('[role="table"]')] })
  await main.getByRole('button', { name: 'Por anúncio', exact: true }).click(); await p.waitForTimeout(300)
  await frame({ title: 'Levar os números para uma planilha', text: '<b>Planilha por anúncio</b> baixa um arquivo com o total de cada anúncio e de cada rede. <b>Planilha por dia</b> baixa o dia a dia. Os dois abrem no Excel e no Google Planilhas.', locs: [main.getByRole('button', { name: 'Planilha por anúncio' }), main.getByRole('button', { name: 'Planilha por dia' })] })
  await frame({ title: 'Quando o anúncio acabar, arquive', text: '<b>Arquivar</b> tira o anúncio da lista sem apagar nada: os números continuam guardados. Para ver de novo, use <b>Mostrar arquivados</b>, no canto da tabela.', locs: [vd.getByRole('button', { name: /Arquivar/ })] })
  await frame({ title: 'Dúvida sobre um número?', text: 'No fim da página, <b>Como ler os números</b> explica cada coluna, inclusive por que alguns números dependem de a pessoa ter autorizado a medição no cadastro.', locs: [main.getByText('Como ler os números').locator('..')] })

  // ── Marketing ──────────────────────────────────────────────────────────
  await p.getByRole('tab', { name: 'Marketing' }).click(); await p.waitForTimeout(800)
  const sec = i => main.locator('section').nth(i)
  await frame({ title: 'Aba Marketing: os números gerais do app', text: 'Aqui estão os números de todo o app, não só dos anúncios. São só totais e porcentagens, sem dados de pessoas. Escolha o período (7, 30 ou 90 dias) no topo.', locs: [main.getByRole('group', { name: 'Período' })] })
  await frame({ title: 'Cadastros e de onde vieram', text: 'Contas novas no período, a comparação com o período anterior, o gráfico por dia e de onde vieram as contas: site, Google Play ou App Store.', locs: [sec(0)] })
  await frame({ title: 'Uso do app', text: 'Quantas pessoas estão online agora e quantas usaram o app hoje, em 7 e em 30 dias. Usar = ler, orar ou refletir no app. "Voltam todo dia" mostra o hábito.', locs: [sec(1)] })
  await frame({ title: 'Quem volta depois de criar a conta', text: 'Quantos voltam no dia seguinte, no 3º e no 7º dia. A tabela mostra cada semana de cadastro: quanto de cada turma usou o app na 1ª, 2ª, 3ª e 4ª semana.', locs: [sec(2)] })
  await frame({ title: 'O começo do app', text: 'Quantas pessoas passam por cada passo: boas-vindas, perguntas, tela de cadastro, conta criada e tela de assinatura. Mostra onde as pessoas desistem.', locs: [sec(3)] })
  await frame({ title: 'Teste grátis e assinantes', text: 'Testes grátis iniciados, quantos testes viraram assinatura, novos assinantes e assinantes ativos. Só contagens, sem valores.', locs: [sec(4)] })

  // ── Dicas ──────────────────────────────────────────────────────────────
  await frame({ card: { kicker: 'Para lembrar', title: 'Dicas para os números saírem certos', items: [
    'Um anúncio novo = um link novo, criado antes de publicar.',
    'Use cada link só na sua rede (Meta, TikTok, Web).',
    '<b>Site</b> para mandar ao site; <b>Lojas</b> para levar direto à instalação.',
    'Quem instala pela loja conta como visita do anúncio, mas o cadastro feito no app da loja não fica ligado a ele.',
    'Arquive os anúncios que acabaram: nada se perde.',
  ] } })

  fs.writeFileSync('/tmp/claude-0/s/053995877798/scratchpad/manual/roteiro.json', JSON.stringify(STEPS, null, 2))
  console.log('quadros:', n)
  await b.close()
})()
