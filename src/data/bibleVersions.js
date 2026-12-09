// Versões bíblicas disponíveis — uma lista por idioma do TEXTO. A primeira
// de cada idioma é a padrão de quem usa o app naquele idioma, mas qualquer
// pessoa pode escolher qualquer versão (uma em inglês com o app em
// português, por exemplo) e comparar duas lado a lado (ver
// BibleVersionChip.jsx e BibleTextPanel em ReadingBlockView.jsx).
// Adicionar uma versão nova = nova entrada aqui + nova pasta em
// public/bible-text/ (gerada por scripts/build-bible-text.mjs).
//
// Todas são licenciadas via API.Bible (rest.api.bible). O texto de
// attribution é o do campo "copyright" da API para cada uma, exigido pela
// licença (na NTLH, só o aviso de direitos, sem o texto de divulgação da
// SBB que vem depois).
export const BIBLE_VERSIONS = {
  en: [
    {
      id: 'en-nlt',
      lang: 'en',
      label: 'New Living Translation (NLT)',
      short: 'NLT',
      folder: 'en-nlt',
      attribution: 'Holy Bible, New Living Translation, copyright © 1996, 2004, 2015 by Tyndale House Foundation. All rights reserved. Used by permission of Tyndale House Publishers, Carol Stream, Illinois 60188. All rights reserved.',
    },
  ],
  pt: [
    {
      id: 'pt-nvt',
      lang: 'pt',
      label: 'Nova Versão Transformadora (NVT)',
      short: 'NVT',
      folder: 'pt-nvt',
      attribution: 'Bíblia Sagrada, Nova Versão Transformadora © 2016 por Editora Mundo Cristão. Copyright atribuído a Tyndale House Foundation, 2021. Todos os direitos reservados.',
    },
    {
      id: 'pt-ntlh',
      lang: 'pt',
      label: 'Nova Tradução na Linguagem de Hoje (NTLH)',
      short: 'NTLH',
      folder: 'pt-ntlh',
      attribution: 'Nova Tradução na Linguagem de Hoje® Copyright © 2000 Sociedade Bíblica do Brasil. Todos os direitos reservados.',
    },
  ],
}

// Bíblia gravada (narrada) por idioma do app — toca no lugar da voz
// sintetizada na leitura em voz alta (src/audio/recordedBible.js). Só há
// em português: a Nova Almeida Atualizada em áudio, pela API.Bible
// (api/bible-audio.js). O aviso de direitos é o do campo "copyright" da API.
export const BIBLE_AUDIO = {
  pt: {
    id: 'pt-naa-audio',
    lang: 'pt',
    label: 'Nova Almeida Atualizada (NAA)',
    short: 'NAA',
    attribution: '℗ 2023 Sociedade Bíblica do Brasil. Todos os direitos reservados.',
  },
}

// O nome de cada idioma escrito nele mesmo — é como a pessoa reconhece a
// própria língua no seletor, qualquer que seja o idioma do app.
export const BIBLE_LANGUAGE_NAMES = { pt: 'Português', en: 'English' }

export const ALL_BIBLE_VERSIONS = Object.values(BIBLE_VERSIONS).flat()

export function findBibleVersion(id) {
  return ALL_BIBLE_VERSIONS.find(v => v.id === id) ?? null
}

// A versão padrão de um idioma do app (a primeira da lista dele).
export function defaultBibleVersion(lang) {
  return (BIBLE_VERSIONS[lang] ?? BIBLE_VERSIONS.pt)[0]
}

// Os idiomas na ordem do seletor: o do app primeiro.
export function bibleLanguagesFor(appLang) {
  const langs = Object.keys(BIBLE_VERSIONS)
  return [...langs.filter(l => l === appLang), ...langs.filter(l => l !== appLang)]
}
