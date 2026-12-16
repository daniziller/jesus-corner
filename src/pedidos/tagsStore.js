// tagsStore.js — as tags dos pedidos de oração, lidas e gravadas na linha
// da pessoa em user_data (coluna prayer_tags, migration 0106). Só ela lê.
import { fetchRow, updateRow, withRowLock } from '../backend/userDataStore'
import { normalizeTags } from './tagsMath.js'

export async function loadPrayerTags() {
  const row = await fetchRow()
  return normalizeTags(row?.prayer_tags)
}

// Aplica `change` (estado -> estado) sobre o que está gravado AGORA e
// grava o resultado. Ler antes de gravar, na fila da linha: a Súplica e a
// lista de pedidos ficam montadas ao mesmo tempo, cada uma com a sua cópia
// das tags — gravar a cópia inteira de uma apagaria o que a outra criou.
export function changePrayerTags(change) {
  return withRowLock(async () => {
    const row = await fetchRow()
    const clean = normalizeTags(change(normalizeTags(row?.prayer_tags)))
    await updateRow({ prayer_tags: clean })
    return clean
  })
}
