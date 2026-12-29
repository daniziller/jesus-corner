// Gera as capturas da App Store (9) e do Google Play (8, o máximo de lá), em
// pt-BR e en-US, a partir das telas reais do app (2026-12-26; refeitas em
// 2026-12-29 com a página da igreja, o estudo do capítulo e o mãos-livres). A ordem conta uma história para quem
// ainda não conhece o app: o que é (a Bíblia no seu ritmo), como começa (você
// escolhe o tempo), o medo de falhar (nada zera), a leitura, e só então os
// recursos do Premium, cada um com o selo PREMIUM, e por fim o que é grátis.
//
// Uso (com o app rodando em http://localhost:5173 — `npm run dev`):
//   node scripts/capturas-da-loja.mjs
//
// De onde vem cada tela:
//  - a pré-visualização de desenvolvimento (dev/gamificacao.html), que
//    renderiza as telas de verdade com a persona Diego;
//  - dev/estudo.html, a folha "Estudo do capítulo" de verdade;
//  - o onboarding de verdade (a tela "Quanto tempo você quer ler?").
//
// Sai em fastlane/screenshots/{pt-BR,en-US}/ (1290×2796 e, com _6.3,
// 1206×2622) e fastlane/metadata/android/{pt-BR,en-US}/images/
// phoneScreenshots/ (1080×1920). Apaga as capturas antigas dessas pastas.
import { chromium } from 'playwright'
import { mkdtempSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const APP = process.env.APP_URL || 'http://localhost:5173'
const ROOT = new URL('..', import.meta.url).pathname
const TMP = mkdtempSync(join(tmpdir(), 'capturas-loja-'))
const DEV = '/dev/gamificacao.html'

// Telas capturadas a 390 pt de largura, em 3× (1170 px), e 844 de altura.
// Duas são mais altas: a folha do estudo, que perde o topo escurecido
// (`from`), e a do tempo, para o cartão da previsão caber inteiro.
const ALTURA = { estudo: 960, tempo: 900 }
const tela390 = nome => ({ viewport: { width: 390, height: ALTURA[nome] ?? 844 }, deviceScaleFactor: 3 })
const TELAS = {
  hoje: `${DEV}?tela=hoje&plano=p2&premium=nao&aplicacao=nenhuma`,
  biblia: `${DEV}?tela=biblia&livro=Salmos&cap=23&parabens=nao`,
  pedidos: `${DEV}?tela=pedidos&pedidos=7&respondidos=12`,
  igreja: `${DEV}?tela=grupo&igreja=sim&relacao=minha`,
  maoslivres: `${DEV}?tela=maoslivres`,
  estudo: '/dev/estudo.html?livro=Salmos&cap=23',
  planos: `${DEV}?tela=planos`,
}

// Cada captura (o fundo alterna claro e escuro pela posição): selo Premium, título em duas linhas (a segunda em
// laranja), apoio e a tela — inteira num celular que sai pela borda de
// baixo, ou um recorte ampliado (crop em pt da tela de 390). `from`: a tela
// começa neste ponto (pt), para tirar o fundo escurecido acima de uma folha.
// `only`: a captura só existe nessa loja. O número do arquivo é a posição
// em cada loja: é ele que dá a ordem.
const SLIDES = [
  {
    file: { pt: 'leitura-de-hoje', en: 'todays-reading' }, tela: 'hoje',
    pt: ['A Bíblia inteira,', 'no seu ritmo', 'Leituras do tamanho do seu dia. O app mostra o que ler hoje e quando você termina.'],
    en: ['The whole Bible,', 'at your pace', 'Readings sized to your day. The app shows what to read today and when you’ll finish.'],
  },
  {
    file: { pt: 'seu-tempo', en: 'your-time' }, tela: 'tempo',
    pt: ['Você diz o tempo.', 'O app faz o resto.', 'Escolha os minutos e os dias da semana. Dá para mudar quando quiser.'],
    en: ['You pick the time.', 'We build the plan.', 'Choose the minutes and the days of the week. Change them anytime.'],
  },
  {
    // No iPhone, mais alto, o recorte desce até a leitura de hoje.
    file: { pt: 'nada-zera', en: 'nothing-resets' }, tela: 'hoje', crop: { ios: [10, 70, 380, 592], android: [10, 70, 380, 380] },
    pt: ['Perdeu um dia?', 'Nada zera.', 'A meta é da semana, não do dia. Seus números só sobem.'],
    en: ['Missed a day?', 'Nothing resets.', 'Your goal is weekly, not daily. Your numbers only go up.'],
  },
  {
    file: { pt: 'biblia', en: 'bible' }, tela: 'biblia',
    pt: ['O texto completo,', 'capítulo a capítulo', 'Leia dentro do plano ou por conta própria e marque o que já leu.'],
    en: ['Every chapter,', 'in full', 'Read in your plan or on your own, and mark what you’ve read.'],
  },
  {
    file: { pt: 'entenda', en: 'understand' }, tela: 'estudo', premium: true, from: 98, only: 'ios',
    pt: ['Entenda o que', 'você está lendo', 'O estudo de cada capítulo e o hebraico e o grego explicados de um jeito simples.'],
    en: ['Understand what', 'you’re reading', 'A study of every chapter, plus the Hebrew and Greek explained in plain language.'],
  },
  {
    file: { pt: 'maos-livres', en: 'hands-free' }, tela: 'maoslivres', premium: true,
    pt: ['Ouça no carro', 'ou na caminhada', 'O modo mãos-livres conduz a oração, a leitura e a reflexão só por áudio.'],
    en: ['Listen in the car', 'or on a walk', 'Hands-free mode guides prayer, reading and reflection by audio alone.'],
  },
  {
    file: { pt: 'pedidos', en: 'prayer' }, tela: 'pedidos', premium: true,
    pt: ['Ore por quem', 'você ama', 'Seus pedidos, os do grupo e dos amigos — e como Deus respondeu.'],
    en: ['Pray for the people', 'you love', 'Your requests, your group’s and your friends’ — and how God answered.'],
  },
  {
    file: { pt: 'igreja', en: 'church' }, tela: 'igreja', premium: true,
    pt: ['A sua igreja,', 'lendo junta', 'Leitura em grupo, estudos, desafios e pedidos de oração num lugar só.'],
    en: ['Your church,', 'reading together', 'Group reading, studies, challenges and prayer requests, all in one place.'],
  },
  {
    file: { pt: 'gratis', en: 'free' }, tela: 'planos', crop: { pt: [22, 250, 368, 522], en: [22, 272, 368, 544] }, card: true,
    pt: ['Grátis para ler.', 'Sem anúncios.'],
    en: ['Free to read.', 'No ads.'],
    // O teste grátis só existe fora do iPhone (src/billing/trialStore.js).
    sub: {
      ios: { pt: 'O Premium é opcional: você assina dentro do app, quando quiser.', en: 'Premium is optional: subscribe in the app, whenever you like.' },
      android: { pt: 'Ao criar a conta, o Premium fica 3 dias grátis, sem cartão.', en: 'When you sign up, Premium is free for 3 days, no card needed.' },
    },
  },
]

const SAIDAS = [
  { store: 'ios', w: 1290, h: 2796, dir: l => `fastlane/screenshots/${l}`, suffix: '' },
  { store: 'ios', w: 1206, h: 2622, dir: l => `fastlane/screenshots/${l}`, suffix: '_6.3' },
  { store: 'android', w: 1080, h: 1920, dir: l => `fastlane/metadata/android/${l}/images/phoneScreenshots`, suffix: '' },
]
const LOCALE = { pt: 'pt-BR', en: 'en-US' }

async function capturar(browser) {
  const telas = {}
  await Promise.all(['pt', 'en'].map(async lang => {
    for (const [nome, url] of Object.entries(TELAS)) {
      const ctx = await browser.newContext(tela390(nome))
      const page = await ctx.newPage()
      await page.goto(APP + url + (lang === 'en' ? '&lang=en' : ''), { waitUntil: 'networkidle' }).catch(() => {})
      await page.waitForTimeout(2500)
      const path = join(TMP, `${nome}-${lang}.png`)
      await page.screenshot({ path })
      telas[`${nome}-${lang}`] = path
      await ctx.close()
    }
    // O onboarding de verdade, com 20 min por dia (um toque no +).
    const ctx = await browser.newContext(tela390('tempo'))
    await ctx.addInitScript(l => { localStorage.setItem('jc_app_language', l) }, lang)
    const page = await ctx.newPage()
    await page.goto(APP + '/', { waitUntil: 'networkidle' }).catch(() => {})
    await page.waitForTimeout(2000)
    await page.getByRole('button', { name: lang === 'pt' ? /Começar grátis/ : /Start free/ }).click()
    await page.waitForTimeout(1000)
    await page.getByRole('button', { name: lang === 'pt' ? /mais/i : /more/i }).first().click()
    await page.waitForTimeout(600)
    telas[`tempo-${lang}`] = join(TMP, `tempo-${lang}.png`)
    await page.screenshot({ path: telas[`tempo-${lang}`] })
    await ctx.close()
  }))
  return telas
}

// A Manrope do app, embutida na página (a página das capturas não tem
// origem: '/fonts/…' não resolveria e a fonte de outra origem é bloqueada).
const FONTES = readFileSync(join(ROOT, 'public/fonts/fonts.css'), 'utf8').replace(/url\('\/fonts\/([^']+)'\)/g,
  (_, f) => `url('data:font/woff2;base64,${readFileSync(join(ROOT, 'public/fonts', f)).toString('base64')}')`)

const dataUrl = path => `data:image/png;base64,${readFileSync(path).toString('base64')}`

function html(slide, lang, store, img, { w, h }, dark) {
  const [t1, t2, sub0] = slide[lang]
  const sub = slide.sub ? slide.sub[store][lang] : sub0
  const u = w / 100 // 1vw
  const tall = h / w > 1.9 // iPhone; o Android é 16:9
  const top = (tall ? 13 : 8) * u
  const textBlock = `
    ${slide.premium ? `<div class="badge">PREMIUM</div>` : ''}
    <div class="t">${t1}<br><span>${t2}</span></div>
    <div class="s">${sub}</div>`
  let shot
  if (slide.crop) {
    const c = slide.crop
    const [x0, y0, x1, y1] = Array.isArray(c) ? c : c[store] ?? c[lang]
    const boxW = (slide.card ? 86 : 92) * u
    const k = boxW / (x1 - x0) // px por pt
    shot = `<div class="crop ${slide.card ? 'card' : ''}" style="width:${boxW}px;height:${(y1 - y0) * k}px">
      <img src="${img}" style="width:${390 * k}px;margin-left:${-x0 * k}px;margin-top:${-y0 * k}px"></div>`
  } else {
    shot = `<div class="phone"><img src="${img}" style="margin-top:${-(slide.from ?? 0) * 76.6 * u / 390}px"></div>`
  }
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<style>${FONTES}</style>
<style>
  * { margin: 0; box-sizing: border-box; }
  html, body { width: ${w}px; height: ${h}px; overflow: hidden; }
  body { background: ${dark ? '#1A1714' : '#EDE8E2'}; font-family: 'Manrope'; position: relative; }
  .text { position: absolute; left: ${7.5 * u}px; right: ${7.5 * u}px; top: ${top}px; }
  .badge { display: inline-block; background: #F0662B; color: #1A1714; font-weight: 800; font-size: ${2.7 * u}px;
    letter-spacing: .16em; padding: ${1.3 * u}px ${2.6 * u}px ${1.2 * u}px; border-radius: 99px; margin-bottom: ${3.4 * u}px; }
  .t { font-weight: 800; font-size: ${9.4 * u}px; line-height: 1.04; letter-spacing: -0.045em; color: ${dark ? '#fff' : '#1A1714'}; }
  .t span { color: #F0662B; }
  .s { margin-top: ${3.2 * u}px; font-weight: 500; font-size: ${3.9 * u}px; line-height: 1.42; color: ${dark ? 'rgba(255,255,255,.62)' : '#7A7169'}; max-width: ${82 * u}px; text-wrap: pretty; }
  .shot { position: absolute; left: 0; right: 0; display: flex; justify-content: center; }
  .phone { width: ${80 * u}px; border: ${1.7 * u}px solid ${dark ? '#3B3530' : '#1A1714'}; border-bottom: none;
    border-radius: ${11 * u}px ${11 * u}px 0 0; overflow: hidden; background: #EDE8E2;
    box-shadow: 0 ${4 * u}px ${12 * u}px rgba(0,0,0,${dark ? '.45' : '.16'}); }
  .phone img { display: block; width: 100%; }
  .crop { overflow: hidden; }
  .crop img { display: block; }
  .crop.card { border-radius: ${6 * u}px; box-shadow: 0 ${4 * u}px ${12 * u}px rgba(0,0,0,${dark ? '.45' : '.12'}); }
</style></head><body>
  <div class="text" id="text">${textBlock}</div>
  <div class="shot" id="shot">${shot}</div>
</body></html>`
}

async function compor(browser, telas) {
  await Promise.all(['pt', 'en'].map(async lang => {
    for (const saida of SAIDAS) {
      const dir = join(ROOT, saida.dir(LOCALE[lang]))
      // Tira as capturas antigas (só as deste tamanho, para o 6,3" e o 6,9"
      // conviverem na mesma pasta).
      for (const f of readdirSync(dir)) {
        if (!f.endsWith('.png')) continue
        if ((saida.suffix === '_6.3') === f.endsWith('_6.3.png')) unlinkSync(join(dir, f))
      }
      const ctx = await browser.newContext({ viewport: { width: saida.w, height: saida.h }, deviceScaleFactor: 1 })
      const page = await ctx.newPage()
      const slides = SLIDES.filter(x => !x.only || x.only === saida.store)
      for (const [i, slide] of slides.entries()) {
        const img = dataUrl(telas[`${slide.tela}-${lang}`])
        await page.setContent(html(slide, lang, saida.store, img, saida, i % 2 === 1), { waitUntil: 'networkidle' })
        await page.evaluate(() => document.fonts.ready)
        // O celular começa logo abaixo do texto e sai pela borda de baixo.
        const gap = (saida.h / saida.w > 1.9 ? 8 : 6) * saida.w / 100
        await page.evaluate(g => {
          const t = document.getElementById('text').getBoundingClientRect()
          document.getElementById('shot').style.top = `${t.bottom + g}px`
        }, gap)
        await page.waitForTimeout(150)
        const out = join(dir, `${String(i + 1).padStart(2, '0')}-${slide.file[lang]}${saida.suffix}.png`)
        writeFileSync(out, await page.screenshot({ type: 'png' }))
        console.log('ok', out.replace(ROOT, ''))
      }
      await ctx.close()
    }
  }))
}

const browser = await chromium.launch()
try {
  const telas = await capturar(browser)
  await compor(browser, telas)
} finally {
  await browser.close()
}
