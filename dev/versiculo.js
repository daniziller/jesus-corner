// Pré-visualização do cartão do Versículo do dia (só desenvolvimento).
// ?curto=1 usa um versículo curto; ?sem=1 tira o rótulo (como no estudo).
import { renderVerseShareImage } from '../src/home/verseShareImage.js'
const q = new URLSearchParams(location.search)
const text = q.get('curto') ? 'O Senhor é o meu pastor; nada me faltará.' : 'Assim, a Palavra se tornou ser humano, carne e osso, e habitou entre nós. Ele era cheio de graça e verdade. E vimos sua glória, a glória do Filho único do Pai.'
const ref = q.get('curto') ? 'Salmos 23:1' : 'João 1:14'
renderVerseShareImage({ text, ref, version: q.get('sem') ? undefined : 'NVT', label: q.get('sem') ? undefined : 'Versículo do dia' })
  .then(b => { document.getElementById('out').src = URL.createObjectURL(b); document.title = 'pronto' })
