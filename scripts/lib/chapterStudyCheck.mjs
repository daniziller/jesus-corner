// Confere um capítulo do estudo (um BB-CCC.json) antes de ir para
// public/bible-context/ — ver scripts/build-chapter-study.mjs. Devolve a
// lista de problemas (vazia = ok). `verses[livro][cap-1]` = último versículo.

function refOk(r, verses) {
  if (!Array.isArray(r) || ![3, 5].includes(r.length) || !r.every(Number.isInteger)) return false
  const [b, c, v, c2, v2] = r
  const ch = verses[b]
  if (!ch || c < 1 || c > ch.length || v < 1 || v > ch[c - 1]) return false
  if (r.length === 5) {
    if (c2 < 1 || c2 > ch.length || v2 < 1 || v2 > ch[c2 - 1]) return false
    if (c2 < c || (c2 === c && v2 <= v)) return false
  }
  return true
}

const LIMITS = { contexto: [250, 700], observe: 240, porque: 200, comum: 260, resumo: 330 }

export function checkChapterStudy(d, verses) {
  const errs = []
  const count = verses[d?.b]?.[d?.c - 1]
  if (!count) return ['livro/capítulo inválidos']
  for (const lang of ['pt', 'en']) {
    const x = d[lang]
    if (!x || typeof x !== 'object') { errs.push(`${lang} ausente`); continue }
    const len = (x.contexto ?? '').length
    if (len < LIMITS.contexto[0] || len > LIMITS.contexto[1]) errs.push(`${lang}.contexto com ${len} caracteres`)
    const ob = x.observe ?? []
    if (ob.length < 1 || ob.length > 4) errs.push(`${lang}.observe com ${ob.length} itens`)
    if (ob.some(o => !o.versos || !o.texto || o.texto.length > LIMITS.observe)) errs.push(`${lang}.observe item inválido`)
    const li = x.ligacoes ?? []
    if (li.length > 5) errs.push(`${lang}.ligacoes acima de 5`)
    for (const l of li) {
      if (!refOk(l.ref, verses)) errs.push(`${lang}.ligacoes ref inválida ${JSON.stringify(l.ref)}`)
      if (!Number.isInteger(l.de) || l.de < 1 || l.de > count) errs.push(`${lang}.ligacoes "de" fora do capítulo`)
      if (!l.porque || l.porque.length > LIMITS.porque) errs.push(`${lang}.ligacoes porque inválido`)
    }
    const L = x.leituras
    if (L != null) {
      const vs = L.visoes ?? []
      if (!L.pergunta || !L.comum || vs.length < 2 || vs.length > 4) errs.push(`${lang}.leituras incompleto`)
      if ((L.comum ?? '').length > LIMITS.comum) errs.push(`${lang}.leituras.comum longo`)
      for (const v of vs) {
        if (!v.nome || !v.quem || !v.resumo || v.resumo.length > LIMITS.resumo) errs.push(`${lang}.visão inválida`)
        for (const r of v.apoio ?? []) if (!refOk(r, verses)) errs.push(`${lang}.apoio ref inválida ${JSON.stringify(r)}`)
      }
    }
  }
  // O leitor não sabe que o texto foi escrito a partir de um "pacote" de fontes.
  if (/\b(pacote|package|pack|in the sources|nas fontes)\b/i.test(JSON.stringify([d.pt, d.en]))) errs.push('o texto menciona o pacote de fontes')
  const refs = x => (x?.ligacoes ?? []).map(l => JSON.stringify(l.ref)).join('|')
  if (refs(d.pt) !== refs(d.en)) errs.push('ligações diferentes entre pt e en')
  if ((d.pt?.leituras == null) !== (d.en?.leituras == null)) errs.push('leituras em um idioma só')
  return errs
}
