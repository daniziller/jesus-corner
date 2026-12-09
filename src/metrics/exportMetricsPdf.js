// "Exportar meu histórico" (30c, rodapé) — gera um PDF de verdade com
// jsPDF, no aparelho, sem servidor. Só layout: quem chama (MetricsBlocksScreen)
// já traduziu e formatou cada linha (mesma separação de responsabilidade de
// sessionDurationMath.js/metricsSummary.js — cálculo/texto num lugar,
// desenho noutro), pra este módulo não duplicar i18n nem regra de negócio.
// O jsPDF (com o pako que ele traz) tem cerca de 450 KB: carregado só
// quando a pessoa exporta, fica fora do arquivo principal do app, que tem
// de caber no limite do modo offline (ver vite.config.js). O pedaço
// separado também entra no precache, então exportar funciona sem internet.

import { saveBlobAsFile } from '../utils/saveFile'

const MARGIN_X = 14
const PAGE_BOTTOM = 280
const COL_X = [MARGIN_X, 120, 155, 182]

function ensureSpace(doc, y, needed = 6) {
  if (y + needed <= PAGE_BOTTOM) return y
  doc.addPage()
  return 20
}

// `model`: { fileName, title, generatedLabel, sections }
// section: { heading, lines?: string[], table?: { headers: string[], rows: string[][] } }
export async function exportMetricsPdf(model) {
  const { fileName, title, generatedLabel, sections } = model
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF()

  let y = 20
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.text(title, MARGIN_X, y)
  y += 8

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.setTextColor(120)
  doc.text(generatedLabel, MARGIN_X, y)
  doc.setTextColor(20)
  y += 10

  for (const section of sections) {
    y = ensureSpace(doc, y, 10)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12.5)
    doc.text(section.heading, MARGIN_X, y)
    y += 7

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10.5)
    for (const line of section.lines ?? []) {
      y = ensureSpace(doc, y)
      doc.text(line, MARGIN_X, y)
      y += 6
    }

    if (section.table) {
      const { headers, rows } = section.table
      y = ensureSpace(doc, y, 8)
      doc.setFont('helvetica', 'bold')
      headers.forEach((h, i) => doc.text(h, COL_X[i] ?? MARGIN_X, y))
      y += 6
      doc.setFont('helvetica', 'normal')
      for (const row of rows) {
        y = ensureSpace(doc, y)
        row.forEach((cell, i) => doc.text(String(cell), COL_X[i] ?? MARGIN_X, y))
        y += 6
      }
    }

    y += 6
  }

  // No iPhone/iPad, doc.save() (um link com download) era ignorado e nada
  // era salvo (T-x3): o arquivo vai pela folha de compartilhar do sistema,
  // que tem "Salvar em Arquivos". Nos outros aparelhos, download direto.
  return saveBlobAsFile(doc.output('blob'), fileName, { title })
}
