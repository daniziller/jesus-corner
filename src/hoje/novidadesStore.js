// novidadesStore.js — o que o Hoje precisa lembrar neste aparelho: quantas
// pessoas já tinham orado por cada pedido da última vez que a pessoa abriu
// os pedidos (o que passar disso é novidade) e se ela dispensou o convite
// para ler com outras pessoas. Sem armazenamento, tudo funciona: a novidade
// só volta a aparecer.
const PRAYED_KEY = 'jc_oracoes_vistas'
const INVITE_KEY = 'jc_convite_ler_junto'

function read(key) {
  try { return localStorage.getItem(key) } catch { return null }
}
function write(key, value) {
  try { localStorage.setItem(key, value) } catch { /* sem armazenamento */ }
}

export function getSeenPrayers() {
  try { return JSON.parse(read(PRAYED_KEY) || '{}') || {} } catch { return {} }
}
// `list`: os pedidos carregados; só os da própria pessoa contam, e os que
// saíram da lista deixam de ocupar lugar.
export function markPrayersSeen(list) {
  write(PRAYED_KEY, JSON.stringify(Object.fromEntries((list ?? []).filter(r => r.isMine && r.prayCount > 0).map(r => [r.id, r.prayCount]))))
}

export const isReadTogetherDismissed = () => read(INVITE_KEY) === '1'
export const dismissReadTogether = () => write(INVITE_KEY, '1')
