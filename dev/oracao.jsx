// dev/oracao.jsx — a Oração (ACTS) SÓ em desenvolvimento
// (http://localhost:5173/dev/oracao.html): a tela REAL, com 8 minutos e sem
// conta, para conferir que o relógio do cabeçalho e o da etapa andam juntos.
// Uso: ?min=8 · &lang=en · &gratis=1 (sem Premium)
import React from 'react'
import { createRoot } from 'react-dom/client'
import '../src/index.css'
import PrayerScreen from '../src/screens/PrayerScreen'

const q = new URLSearchParams(window.location.search)
const lang = q.get('lang') === 'en' ? 'en' : 'pt'
const min = Number(q.get('min') ?? 8)

createRoot(document.getElementById('root')).render(
  <PrayerScreen
    session={{ lang, hasPremium: q.get('gratis') !== '1', hasAI: false, todaysSteps: ['prayer', 'reading', 'reflection'], todayRoutine: {}, plan: { prayerMinutes: min, readingMinutes: 15, reflectionMinutes: 5 } }}
    authUser={null} stepMinutes={{ prayer: min }}
    pedidosApi={{ load: async () => ({ pedidos: [] }), loadTags: async () => ({}) }}
    onPrayerCompleted={() => { document.title = 'terminou' }} onNavigate={() => {}} onBack={() => {}}
  />,
)
