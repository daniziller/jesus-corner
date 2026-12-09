import { findBibleVersion, defaultBibleVersion } from '../data/bibleVersions.js'

// Preferência de versão bíblica — mesmo padrão de appLanguageStore.js/
// textScaleStore.js (localStorage, por dispositivo). Guardada por idioma
// do APP: quem troca o app de idioma volta à versão que usava naquele
// idioma. A versão escolhida pode ser de qualquer idioma (NLT com o app
// em português, por exemplo). Sem valor salvo, ou com uma versão que não
// existe mais, vale a padrão do idioma do app.
const KEY = 'jc_bible_version'
// A segunda versão, para comparar com a primeira. Nulo: sem comparação.
const COMPARE_KEY = 'jc_bible_compare'

function readMap(key) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? {}
  } catch {
    return {}
  }
}

function writeMap(key, lang, value) {
  const map = readMap(key)
  if (value == null) delete map[lang]
  else map[lang] = value
  try { localStorage.setItem(key, JSON.stringify(map)) } catch { /* modo privado: fica só na tela */ }
}

export function getSelectedVersionId(lang) {
  const saved = readMap(KEY)[lang]
  if (saved && findBibleVersion(saved)) return saved
  return defaultBibleVersion(lang)?.id
}

export function setSelectedVersionId(lang, versionId) {
  writeMap(KEY, lang, versionId)
  // Comparar uma versão com ela mesma não mostra nada novo.
  if (getCompareVersionId(lang) === versionId) setCompareVersionId(lang, null)
}

export function getCompareVersionId(lang) {
  const saved = readMap(COMPARE_KEY)[lang]
  if (!saved || !findBibleVersion(saved)) return null
  const primary = readMap(KEY)[lang] ?? defaultBibleVersion(lang)?.id
  return saved === primary ? null : saved
}

export function setCompareVersionId(lang, versionId) {
  writeMap(COMPARE_KEY, lang, versionId || null)
}

// A versão escolhida, se for do idioma do app; senão, a padrão dele. Vale
// onde o idioma do texto precisa bater com o do app: ouvir (a voz fala no
// idioma do app: áudio do capítulo, mãos livres) e buscar (a pessoa digita
// no idioma do app).
export function getVersionIdInLanguage(lang) {
  const id = getSelectedVersionId(lang)
  return findBibleVersion(id)?.lang === lang ? id : defaultBibleVersion(lang)?.id
}
export const getSpeechVersionId = getVersionIdInLanguage
