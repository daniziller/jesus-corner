// Pré-visualização da imagem "Compartilhar meu dia" (só desenvolvimento).
// ?sem=frase,tempos,roda,nome desliga partes, como os chips do editor.
import { renderDayCompleteImage } from '../src/routine/dayCompleteImage.js'
const q = new URLSearchParams(location.search)
const off = (q.get('sem') ?? '').split(',')
const include = { phrase: !off.includes('frase'), times: !off.includes('tempos'), whereInBible: !off.includes('roda'), name: !off.includes('nome') }
const data = {
  dayNumber: 12, dateLabel: 'Sexta, 26 de dezembro', name: 'Daniela',
  titleWithName: 'Daniela leu Gênesis 41 hoje.', titleWithoutName: 'Li Gênesis 41 hoje.',
  phrase: 'Deus transforma a espera em preparo.',
  minutes: { prayer: 300, reading: 900, reflection: 420 }, totalSeconds: 1620,
  percentRead: '4,2%', reads: { Gênesis: 41, Êxodo: 0, Mateus: 28, Marcos: 16, Salmos: 30 }, currentBook: 'Gênesis',
  book: { label: 'Gênesis 41', lidos: 41, total: 50, blocoId: 'lei' }, week: { feitos: 3, meta: 5 },
  labels: { day: 'Dia', minutes: '27 minutos', withGod: 'com Deus.', phraseSub: 'Minha frase de hoje', ofBible: 'da Bíblia',
    bookCount: '41 de 50', sealLeft: 'faltam 9 capítulos', weekValue: '3 de 5', daysThisWeek: 'dias nesta semana',
    prayer: 'Oração', reading: 'Leitura', reflection: 'Reflexão', min: 'min' },
}
renderDayCompleteImage(data, include).then(b => { document.getElementById('out').src = URL.createObjectURL(b); document.title = 'pronto' })
