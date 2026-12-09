// bibleAudioMath.js — as regras do áudio do capítulo na tela de leitura
// (useBibleAudio em src/components/BibleAudioPlayer.jsx), parte pura, sem
// React nem áudio. Testes em scripts/test-audio-capitulo.mjs.
//
// Estados do áudio: idle | loading | playing | paused | done | error.

// O mini-player fixo perto do rodapé (item R9) aparece enquanto o áudio
// carrega, toca ou está pausado — e no erro, pra pessoa ver que não deu e
// fechar. Parado ou no fim do capítulo, some.
export function miniPlayerVisible(status) {
  return status === 'loading' || status === 'playing' || status === 'paused' || status === 'error'
}

// A linha "Ouvir o capítulo" das Ferramentas é só um atalho: parado, no
// fim ou depois de um erro, começa a tocar; já tocando, carregando ou
// pausado, só fecha a folha e deixa o mini-player à vista.
export function audioShortcutStarts(status) {
  return status === 'idle' || status === 'done' || status === 'error'
}

// Troca de capítulo com o áudio ligado: tocando (ou carregando), segue no
// capítulo novo, do começo — o texto na tela e a voz continuam juntos;
// pausado, com erro ou no fim, para e o mini-player some (retomar tocaria o
// áudio do capítulo anterior); parado, nada.
export function chapterChangeAction(status) {
  if (status === 'playing' || status === 'loading') return 'restart'
  if (status === 'idle') return 'none'
  return 'stop'
}
