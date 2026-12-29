// Service worker customizado — o vite-plugin-pwa injeta o manifesto de
// precache aqui (self.__WB_MANIFEST) no build. Trocamos o modo padrão
// (generateSW, que gera tudo sozinho) por injectManifest só porque
// generateSW não deixa adicionar os listeners de push/notificationclick
// abaixo, essenciais pro lembrete de leitura funcionar de verdade (ver
// src/notifications/pushStore.js e api/send-reading-reminders.js).
import { precacheAndRoute } from 'workbox-precaching'
import { registerRoute } from 'workbox-routing'
import { CacheFirst } from 'workbox-strategies'
import { ExpirationPlugin } from 'workbox-expiration'

precacheAndRoute(self.__WB_MANIFEST)

// Cache offline do texto bíblico (a fonte Manrope é auto-hospedada e já
// vem no precache — a antiga rota do Google Fonts não servia mais nada).
// Trocar o número quando os arquivos de public/bible-text/ mudarem (v4:
// versículos agrupados em `spans`, NTLH); o cache antigo é apagado no
// activate, abaixo.
const BIBLE_TEXT_CACHE = 'bible-text-cache-v4'
registerRoute(
  ({ url }) => /\/bible-text\/.*\.json$/.test(url.pathname),
  new CacheFirst({
    cacheName: BIBLE_TEXT_CACHE,
    plugins: [new ExpirationPlugin({ maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 365 })],
  })
)
// Folha "No original" e estudo do capítulo: palavras em hebraico/grego,
// léxico, versículos ligados e o estudo de cada capítulo
// (public/bible-original/, public/bible-xrefs/, public/bible-context/;
// até 66 + 4 + 66 + 66 arquivos). Cache próprio:
// trocar o número quando esses arquivos forem gerados de novo.
const BIBLE_STUDY_CACHE = 'bible-study-cache-v2'
registerRoute(
  ({ url }) => /\/bible-(original|xrefs|context)\/.*\.json$/.test(url.pathname),
  new CacheFirst({
    cacheName: BIBLE_STUDY_CACHE,
    plugins: [new ExpirationPlugin({ maxEntries: 220, maxAgeSeconds: 60 * 60 * 24 * 365 })],
  })
)

self.addEventListener('install', () => self.skipWaiting())
// Apaga o cache da antiga rota do Google Fonts e as versões antigas do
// cache do texto bíblico nas instalações antigas.
self.addEventListener('activate', event => event.waitUntil(
  caches.keys()
    .then(keys => Promise.all(keys
      .filter(k => k === 'google-fonts-cache' || (k.startsWith('bible-text-cache') && k !== BIBLE_TEXT_CACHE) || (k.startsWith('bible-study-cache') && k !== BIBLE_STUDY_CACHE))
      .map(k => caches.delete(k))))
    .catch(() => {})
    .then(() => self.clients.claim())
))

// Lembrete diário de leitura (api/send-reading-reminders.js) chega aqui.
self.addEventListener('push', event => {
  let data = {}
  try { data = event.data?.json() ?? {} } catch { /* payload não era JSON */ }

  event.waitUntil(
    self.registration.showNotification(data.title ?? "Jesus' Corner", {
      body: data.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { url: data.url ?? '/' },
    })
  )
})

// Clicar na notificação foca uma aba já aberta em vez de abrir uma nova,
// se possível.
self.addEventListener('notificationclick', event => {
  event.notification.close()
  const url = event.notification.data?.url ?? '/'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clientList => {
      for (const client of clientList) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          // O app já está aberto: além de trazer para a frente, diz o que
          // abrir (ex.: o resumo da semana) — ver openTargetRef em App.jsx.
          client.postMessage({ type: 'abrir-endereco', url })
          return client.focus()
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(url)
      return undefined
    })
  )
})
