// CSV dos exports do painel (desktop e mobile) num lugar só. Antes o mobile
// juntava as células com vírgula crua (um motivo com vírgula, aspas ou
// quebra de linha embaralhava as colunas) e nenhum dos dois punha o BOM
// (o Excel abria acentos quebrados) nem neutralizava célula começando com
// = + - @ — texto digitado por usuário (nome, motivo) virava fórmula ao
// abrir a planilha.

// Só strings passam pela neutralização: número negativo continua número.
const FORMULA_START = /^[=+\-@\t\r]/

export function csvCell(value) {
  let s = String(value ?? '')
  if (typeof value === 'string' && FORMULA_START.test(s)) s = `'${s}`
  return `"${s.replaceAll('"', '""')}"`
}

// rows: lista de linhas, cada linha uma lista de células (a 1ª é o cabeçalho).
export function toCsv(rows) {
  return rows.map(r => r.map(csvCell).join(',')).join('\r\n')
}

export function downloadCsvRows(filename, rows) {
  const blob = new Blob(['﻿' + toCsv(rows)], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
