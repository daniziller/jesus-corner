// Pré-visualização do cartão de compartilhar da leitura (só desenvolvimento):
// os três estilos em cada proporção. ?nota=1 inclui a nota da pessoa.
import { renderVerseCardImage, VERSE_CARD_STYLES, VERSE_CARD_FORMATS } from '../src/bible/verseCardImage.js'
const q = new URLSearchParams(location.search)
const text = 'Porque Deus amou tanto o mundo que deu seu Filho único, para que todo o que nele crer não pereça, mas tenha a vida eterna.'
const note = q.get('nota') ? 'Lembrar disso quando eu me sentir longe de Deus.' : null
const jobs = []
for (const format of VERSE_CARD_FORMATS) for (const style of VERSE_CARD_STYLES) {
  jobs.push(renderVerseCardImage({ text, ref: 'João 3:16', versionShort: 'NVT', note, style, format }).then(b => {
    const img = document.createElement('img'); img.src = URL.createObjectURL(b); img.style.width = '300px'; document.body.appendChild(img)
  }))
}
Promise.all(jobs).then(() => { document.title = 'pronto' })
