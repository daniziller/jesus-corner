// dev/meta-do-grupo.jsx — pré-visualização da meta de leitura do grupo SÓ
// em desenvolvimento (http://localhost:5173/dev/meta-do-grupo.html). `vite
// build` só empacota index.html, então nada daqui vai pra produção.
//
// Renderiza as peças REAIS — o cartão da meta no Desafio do grupo
// (GrupoMeta), o "Como você lê" de Ajustar meu plano (LeituraEmGrupo) e a
// lista de pessoas de um grupo grande (GrupoPessoas) — com dados de exemplo
// na memória, no lugar do Supabase.
//
// Uso: ?estado=atrasado|emdia|semmeta|sozinho|espera (o grupo ainda não começou)|jalidos (a pergunta dos trechos já lidos) · &papel=membro · &lang=en ·
//      &escopo=bible|ot|nt|books
import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../src/index.css'
import GrupoMeta from '../src/components/comunidade/GrupoMeta'
import GrupoPessoas from '../src/components/comunidade/GrupoPessoas'
import WeekdayChipRow from '../src/components/WeekdayChipRow'
import LeituraEmGrupo from '../src/components/LeituraEmGrupo'
import FolhaTrechosJaLidos from '../src/components/FolhaTrechosJaLidos'
import { alreadyReadOptions } from '../src/plan/planRereadMath'
import { BIBLE_BLOCKS, SESSIONS_BY_PLAN } from '../src/data/bibleBlocks'
import { computeBookChapterCounts } from '../src/utils/progress'
import { groupSchedule, groupGoalBooks } from '../src/groups/groupGoalMath'
import { goalDateKey } from '../src/plan/readingGoalMath'

const q = new URLSearchParams(window.location.search)
const estado = q.get('estado') ?? 'atrasado'
const lang = q.get('lang') === 'en' ? 'en' : 'pt'
const moderador = q.get('papel') !== 'membro'
const escopo = q.get('escopo') ?? 'nt'

const counts = computeBookChapterCounts(SESSIONS_BY_PLAN.standard)
const blocks = BIBLE_BLOCKS.map(b => ({ id: b.id, name: b.name, nameEn: b.nameEn, books: b.books, booksEn: b.booksEn }))
const hoje = new Date()
const diasAtras = n => { const d = new Date(hoje); d.setDate(d.getDate() - n); return goalDateKey(d) }
const diasAFrente = n => { const d = new Date(hoje); d.setDate(d.getDate() + n); return goalDateKey(d) }
const metaInicial = estado === 'semmeta' ? null : {
  groupId: 'g1', groupName: 'Jovens da Igreja Central', scope: escopo,
  books: escopo === 'books' ? ['Rute', 'Jonas', 'Ester', 'Daniel'] : [],
  startKey: estado === 'espera' ? diasAFrente(6) : diasAtras(40), endKey: diasAFrente(325),
}
// O que "a pessoa" já leu: atrasada lê só 60 capítulos; em dia, o bastante.
const livros = metaInicial ? groupGoalBooks(metaInicial) : []
const lidos = new Set()
const alvo = Math.max(estado === 'emdia' ? 400 : 15, Number(q.get('grupo') ?? 0))
for (const b of livros) for (let c = 1; c <= (counts[b] ?? 0) && lidos.size < alvo; c++) lidos.add(`${b}:${c}`)

function Preview() {
  const [meta, setMeta] = useState(metaInicial)
  const [groupReading, setGroupReading] = useState(estado === 'sozinho' || !metaInicial ? null : estado === 'espera' ? { groupId: 'g1', waiting: true } : { groupId: 'g1', saved: { mode: 'canonical', customOrder: null } })
  // Trocar os dias mostra a regra: muda o tempo de cada dia, não a data.
  const [dias, setDias] = useState([true, true, true, true, true, false, false])
  // O progresso PRÓPRIO da leitura do grupo: começa do zero, mesmo que a
  // pessoa já tenha lido esses capítulos antes (`lidos`). &grupo=N começa com N.
  const [lidosNoGrupo, setLidosNoGrupo] = useState(() => new Set([...lidos].slice(0, Number(q.get('grupo') ?? 0))))
  const schedule = meta && groupReading ? groupSchedule({ goal: meta, completedSet: lidosNoGrupo, chapterCounts: counts }) : null
  const goalApi = {
    get: async () => meta,
    set: async (_id, form) => setMeta(m => ({ ...(m ?? { groupId: 'g1', groupName: 'Jovens da Igreja Central' }), ...form })),
    clear: async () => setMeta(null),
  }
  const membros = Array.from({ length: 320 }, (_, i) => ({ userId: `u${i}`, name: i === 0 ? 'Você' : `Pessoa ${i + 1}`, role: i < 2 ? 'moderator' : 'member' }))
  return (
    <div style={{ display: 'flex', gap: 24, padding: 24, flexWrap: 'wrap', alignItems: 'flex-start', background: '#e9e4dc', minHeight: '100vh' }}>
      {estado === 'jalidos' && (
        <FolhaTrechosJaLidos lang={lang} count={15} options={alreadyReadOptions(Array(15).fill('x'), 260)} onChoose={() => {}} onClose={() => {}} />
      )}
      <div style={col}>
        <p style={titulo}>Desafio do grupo · meta</p>
        <GrupoMeta key={meta ? meta.endKey + meta.scope : 'nada'} lang={lang} groupId="g1" isModerator={moderador} chapterCounts={counts} blocks={blocks}
          schedule={schedule} readingWithThisGroup={!!groupReading} onReadTogether={() => setGroupReading({ groupId: 'g1', saved: null })} api={goalApi}
          groupProgress={lidosNoGrupo} planDays={dias} onOpenBible={(book, ch) => alert(`abrir a Bíblia: ${book} ${ch}`)}
          onMarkRead={async keys => { await new Promise(r => setTimeout(r, 200)); setLidosNoGrupo(prev => new Set([...prev, ...keys])) }}
          onUnmarkRead={async keys => { await new Promise(r => setTimeout(r, 200)); setLidosNoGrupo(prev => new Set([...prev].filter(k => !keys.includes(k)))) }} />
      </div>
      <div style={col}>
        <p style={titulo}>Ajustar meu plano · como você lê</p>
        <LeituraEmGrupo lang={lang} groupReading={groupReading} schedule={schedule} completedSet={lidosNoGrupo}
          weeklyDays={dias} groupProgress={{ g1: lidosNoGrupo }}
          onChoose={async id => setGroupReading(id ? { groupId: id, saved: null } : null)}
          api={{ goals: async () => (meta ? [meta] : []) }} />
        <WeekdayChipRow days={dias} onChange={setDias} lang={lang} tone="ajustar" />
      </div>
      <div style={{ ...col, height: 640, overflow: 'hidden', borderRadius: 24 }}>
        <GrupoPessoas lang={lang} groupId="g1" groupName="Jovens da Igreja Central" members={membros} isModerator={moderador} myUserId="u0" createdBy="u0"
          onBack={() => {}} onChange={() => {}} api={{ friends: async () => [], setRole: async () => {}, invite: async () => {} }} />
      </div>
    </div>
  )
}
const col = { width: 390, display: 'flex', flexDirection: 'column', gap: 10 }
const titulo = { fontFamily: 'var(--font-bento)', fontSize: 11, fontWeight: 800, letterSpacing: '.1em', textTransform: 'uppercase', color: '#6b645b', margin: 0 }

createRoot(document.getElementById('root')).render(<Preview />)
