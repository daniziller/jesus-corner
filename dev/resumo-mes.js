// Pré-visualização da imagem do resumo do mês (só desenvolvimento): um mês
// completo e um mês curto, lado a lado.
import { renderRecapImage } from '../src/recap/recapImage.js'
const cheio = {
  month: 'Dezembro de 2026', title: 'Você leu de Gênesis a Êxodo.',
  tiles: [
    { num: '62', label: 'capítulos lidos' }, { num: '9', unit: 'h40', label: 'de leitura' },
    { num: '4', unit: '/5', label: 'semanas na meta', accent: true }, { num: '18', label: 'marcações' },
    { num: '6', label: 'frases do dia escritas' },
  ],
  verse: { label: 'Versículo que você mais marcou', text: 'Sejam fortes e corajosos. Não tenham medo nem desanimem, pois o Senhor, seu Deus, estará com vocês por onde forem.', ref: 'Josué 1:9' },
  next: 'Em janeiro: Levítico.',
}
const curto = { month: 'Novembro de 2026', title: 'Seu primeiro mês.', tiles: [{ num: '12', label: 'capítulos lidos' }, { num: '48', unit: 'min', label: 'de leitura' }], verse: null, next: null }
Promise.all([cheio, curto].map(d => renderRecapImage(d).then(b => {
  const img = document.createElement('img'); img.src = URL.createObjectURL(b); img.style.width = '420px'; document.body.appendChild(img)
}))).then(() => { document.title = 'pronto' })
