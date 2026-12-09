// Versículos de jornada e caminhada com Deus — mostrados três por dia, em
// rodízio, no fim da tela Sua trilha (TrilhaScreen.jsx). Texto copiado
// literalmente dos arquivos de public/bible-text/{pt-nvt,en-nlt}/ (mesma
// regra de upliftingVerses.js): quebras de linha da poesia juntadas e,
// em Josué 1.9 e João 14.6, só as aspas soltas da fala tiradas (e o "No," que
// abre Miqueias 6.8 em inglês, resposta ao versículo anterior).
export const VERSICULOS_CAMINHADA = [
  { book: "Salmos", bookEn: "Psalm", chapter: 119, verse: 105,
    textPt: "Tua palavra é lâmpada para meus pés e luz para meu caminho.",
    textEn: "Your word is a lamp to guide my feet and a light for my path." },
  { book: "Provérbios", bookEn: "Proverbs", chapter: 3, verse: 6,
    textPt: "Busque a vontade dele em tudo que fizer, e ele lhe mostrará o caminho que deve seguir.",
    textEn: "Seek his will in all you do, and he will show you which path to take." },
  { book: "Isaías", bookEn: "Isaiah", chapter: 40, verse: 31,
    textPt: "Mas os que confiam no Senhor renovam suas forças; voam alto, como águias. Correm e não se cansam, caminham e não desfalecem.",
    textEn: "But those who trust in the Lord will find new strength. They will soar high on wings like eagles. They will run and not grow weary. They will walk and not faint." },
  { book: "Miqueias", bookEn: "Micah", chapter: 6, verse: 8,
    textPt: "Ó povo, o Senhor já lhe declarou o que é bom e o que ele requer de você: que pratique a justiça, ame a misericórdia e ande humildemente com seu Deus.",
    textEn: "O people, the Lord has told you what is good, and this is what he requires of you: to do what is right, to love mercy, and to walk humbly with your God." },
  { book: "Salmos", bookEn: "Psalm", chapter: 16, verse: 11,
    textPt: "Tu me mostrarás o caminho da vida e me darás a alegria de tua presença e o prazer de viver contigo para sempre.",
    textEn: "You will show me the way of life, granting me the joy of your presence and the pleasures of living with you forever." },
  { book: "Josué", bookEn: "Joshua", chapter: 1, verse: 9,
    textPt: "Esta é minha ordem: Seja forte e corajoso! Não tenha medo nem desanime, pois o Senhor, seu Deus, estará com você por onde você andar.",
    textEn: "This is my command—be strong and courageous! Do not be afraid or discouraged. For the Lord your God is with you wherever you go." },
  { book: "Salmos", bookEn: "Psalm", chapter: 37, verse: 23,
    textPt: "O Senhor dirige os passos do justo; ele se agrada de quem anda em seu caminho.",
    textEn: "The Lord directs the steps of the godly. He delights in every detail of their lives." },
  { book: "Hebreus", bookEn: "Hebrews", chapter: 12, verse: 1,
    textPt: "Portanto, uma vez que estamos rodeados de tão grande multidão de testemunhas, livremo-nos de todo peso que nos torna vagarosos e do pecado que nos atrapalha, e corramos com perseverança a corrida que foi posta diante de nós.",
    textEn: "Therefore, since we are surrounded by such a huge crowd of witnesses to the life of faith, let us strip off every weight that slows us down, especially the sin that so easily trips us up. And let us run with endurance the race God has set before us." },
  { book: "Gálatas", bookEn: "Galatians", chapter: 5, verse: 25,
    textPt: "Uma vez que vivemos pelo Espírito, sigamos a direção do Espírito em todas as áreas de nossa vida.",
    textEn: "Since we are living by the Spirit, let us follow the Spirit’s leading in every part of our lives." },
  { book: "2 Coríntios", bookEn: "2 Corinthians", chapter: 5, verse: 7,
    textPt: "Porque vivemos por fé, e não pelo que vemos.",
    textEn: "For we live by believing and not by seeing." },
  { book: "Salmos", bookEn: "Psalm", chapter: 23, verse: 4,
    textPt: "Mesmo quando eu andar pelo escuro vale da morte, não terei medo, pois tu estás ao meu lado. Tua vara e teu cajado me protegem.",
    textEn: "Even when I walk through the darkest valley, I will not be afraid, for you are close beside me. Your rod and your staff protect and comfort me." },
  { book: "João", bookEn: "John", chapter: 14, verse: 6,
    textPt: "Eu sou o caminho, a verdade e a vida. Ninguém pode vir ao Pai senão por mim.",
    textEn: "I am the way, the truth, and the life. No one can come to the Father except through me." },
]

// Os três do dia: o rodízio anda de três em três, trocando todo dia.
export function versiculosDoDia(date = new Date(), n = 3) {
  const day = Math.floor((date.getTime() - date.getTimezoneOffset() * 60000) / 86400000)
  const len = VERSICULOS_CAMINHADA.length
  const start = ((day * n) % len + len) % len
  return Array.from({ length: n }, (_, k) => VERSICULOS_CAMINHADA[(start + k) % len])
}
