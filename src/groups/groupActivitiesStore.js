// groupActivitiesStore.js — os desafios variados do grupo da igreja, no
// Supabase (migration 0131). Quem pode ver, sugerir, publicar e tirar é
// conferido no banco; aqui só se chama. As regras são de
// groupActivitiesMath.js.
import { supabase } from '../lib/supabaseClient'
import { dateKey } from '../utils/dateKey'
import { fetchBookText } from '../bible-text/bibleTextStore'
import { getVersionIdInLanguage } from '../bible-text/bibleVersionSelection'
import { flattenVerseText } from '../home/homeVerseMath'
import { bookNameFor } from '../utils/progress'
import { verseTextFrom } from './groupActivitiesMath'

async function call(name, args) {
  const { data, error } = await supabase.rpc(name, args)
  if (error) { const err = new Error(error.message); err.code = error.code; throw err }
  return data
}

const fromRow = r => ({
  id: r.id, groupId: r.group_id, groupName: r.group_name ?? '', kind: r.kind, title: r.title, details: r.details ?? '',
  book: r.book, chapter: r.chapter, verseStart: r.verse_start, verseEnd: r.verse_end,
  mode: r.mode, startsOn: r.starts_on, days: r.days, status: r.status, authorName: r.author_name ?? '', isMine: !!r.is_mine,
  people: Number(r.people ?? 0), peopleDone: Number(r.people_done ?? 0), joined: !!r.joined, myDays: r.my_days ?? [],
})

// Os desafios de um grupo; sem grupo, os em andamento de que a pessoa
// participa (Hoje). null quando o banco ainda não tem a 0131: a parte não
// aparece. Outras falhas lançam.
export async function getGroupActivities(groupId = null, todayKey = dateKey()) {
  try {
    return (await call('get_group_activities', { p_group_id: groupId, p_today: todayKey }) ?? []).map(fromRow)
  } catch (err) {
    if (err.code === 'PGRST202' || err.code === '42883') return null
    throw err
  }
}

// Devolve 'published' (quem modera) ou 'pending' (membro: espera aprovação).
export function suggestGroupActivity(groupId, a) {
  return call('suggest_group_activity', {
    p_group_id: groupId, p_kind: a.kind, p_title: a.title, p_details: a.details,
    p_book: a.book, p_chapter: a.chapter, p_verse_start: a.verseStart, p_verse_end: a.verseEnd,
    p_mode: a.mode, p_starts_on: a.startsOn, p_days: a.days, p_today: dateKey(),
  })
}

export const publishGroupActivity = id => call('publish_group_activity', { p_activity_id: id, p_today: dateKey() })
export const removeGroupActivity = id => call('remove_group_activity', { p_activity_id: id })
export const joinGroupActivity = (id, join) => call('join_group_activity', { p_activity_id: id, p_join: join, p_today: dateKey() })
export const markGroupActivity = (id, done, todayKey = dateKey()) => call('mark_group_activity', { p_activity_id: id, p_today: todayKey, p_done: done })

// O texto do versículo na tradução da pessoa ('' sem rede e sem cópia).
export async function getActivityVerseText(activity, lang) {
  const bookJson = await fetchBookText(getVersionIdInLanguage(lang), bookNameFor(activity.book, lang))
  return verseTextFrom(bookJson, activity, flattenVerseText)
}
