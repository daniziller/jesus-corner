// dev/estudo-proposta.jsx — pré-visualização da proposta de um estudo por
// tema SÓ em desenvolvimento (http://localhost:5173/dev/estudo-proposta.html):
// a tela REAL (StudyProposalNewScreen) com 7 dias sobre ansiedade — a
// palavra para observar e as leituras diferentes de cada dia.
// Uso: &modo=preview (estudo pronto, só "Começar") · &lang=en · &gratis=1 (toques levam à assinatura)
import React from 'react'
import { createRoot } from 'react-dom/client'
import '../src/index.css'
import StudyProposalNewScreen from '../src/screens/StudyProposalNewScreen'

const q = new URLSearchParams(window.location.search)
const lang = q.get('lang') === 'en' ? 'en' : 'pt'
const p = (book, ch, reason) => ({ book, chStart: ch, chEnd: ch, title: `${book} ${ch}`, reason, minutes: 6 })
const plan = {
  title: 'Ansiedade: o que a Bíblia diz', scope: 'Ansiedade e confiança em Deus', format: 'thematic',
  overview: 'Do convite de Jesus a não se preocupar com o amanhã até a paz que guarda o coração.',
  passages: [
    p('Mateus', 6, 'Jesus fala de não se preocupar com o amanhã.'),
    p('Filipenses', 4, 'Oração no lugar da ansiedade e a paz de Deus.'),
    p('Salmos', 23, 'O cuidado do pastor, mesmo no vale escuro.'),
    p('João', 3, 'Nascer de novo: confiança que vem de Deus.'),
    p('1 Pedro', 5, 'Lançar sobre Deus toda a ansiedade.'),
    p('Isaías', 41, 'Não tema, eu estou com você.'),
    p('João', 14, 'A paz que Jesus deixa.'),
  ],
}
createRoot(document.getElementById('root')).render(
  <StudyProposalNewScreen
    session={{ lang, hasNoPlan: false }} plan={plan} hasPremium={q.get('gratis') !== '1'} onUpgrade={() => alert('Tela de assinatura')} mode={q.get('modo') === 'preview' ? 'preview' : 'generate'}
    onBack={() => {}} onRefazer={async () => {}} onSwapDay={async () => {}} onSaveForLater={async () => {}} onStart={async () => {}}
  />
)
