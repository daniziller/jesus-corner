// Pré-visualização do cartão de compartilhar a semana (só desenvolvimento):
// com o resumo escrito (Premium) e sem ele.
import { renderRecapImage } from '../src/recap/recapImage.js'
import { weekShareCard } from '../src/recap/weeklySummaryMath.js'
const L = (k, v) => ({ daysMetSuffix: 'dias cumpridos', cardWithGod: 'com Deus', chaptersLabel: 'capítulos', chaptersLabelOne: 'capítulo', pageTitle: 'Sua semana', cardReadLine: `Li ${v?.chapters}.` })[k]
const summary = { daysMet: [true, true, false, true, true, false, false], stepSeconds: { prayer: 600, reading: 2400, reflection: 900 }, chapters: Array.from({ length: 9 }, (_, i) => ({ book: 'Gênesis', capitulo: 33 + i })) }
const dias = [true, true, true, true, true, false, false]
const base = { summary, weeklyDays: dias, chaptersLabel: 'Gênesis 33 a 41', rangeLabel: '21 a 27 de dezembro', L }
const cards = [weekShareCard({ ...base, theme: 'Sua semana foi sobre confiar em Deus na espera. José passou anos na prisão.' }), weekShareCard({ ...base, theme: null })]
Promise.all(cards.map(c => renderRecapImage(c).then(b => {
  const img = document.createElement('img'); img.src = URL.createObjectURL(b); img.style.width = '420px'; document.body.appendChild(img)
}))).then(() => { document.title = 'pronto' })
