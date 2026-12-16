// Revisão das funções (2026-12-16), migração 0109:
// 1) o bloqueio esconde a pessoa também na lista "interceder", nos pedidos
//    abertos do grupo e nos destaques do capítulo;
// 2) só quem criou o grupo tira a moderação de outra pessoa, quem criou
//    nunca a perde por aqui, o grupo nunca fica sem moderador e toda troca
//    fica registrada.
// node scripts/test-papel-e-bloqueio.mjs
import { readFileSync } from 'node:fs'
import { canChangeRole, roleErrorKey } from '../src/comunidade/comunidadeMath.js'
import { STRINGS } from '../src/i18n/translations.js'

let failures = 0
function check(name, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  if (!ok) failures++
  console.log(`${ok ? 'OK    ' : 'FALHOU'} ${name}${ok ? '' : ` — esperado ${JSON.stringify(expected)}, veio ${JSON.stringify(actual)}`}`)
}
const ler = caminho => readFileSync(new URL(`../${caminho}`, import.meta.url), 'utf8')

// ── Banco ───────────────────────────────────────────────────────────────
const sql = ler('supabase/migrations/0109_bloqueio_nas_listas_e_papel_no_grupo.sql')
const fn = nome => {
  const start = sql.indexOf(`create or replace function public.${nome}(`)
  return start < 0 ? '' : sql.slice(start, sql.indexOf('$function$;', start))
}
for (const nome of ['get_supplication_requests', 'get_my_prayer_requests', 'group_chapter_marks']) {
  const corpo = fn(nome)
  check(`${nome}: filtra quem está bloqueado (nos dois sentidos)`, /not public\.is_blocked_between\(auth\.uid\(\), (r|m)\.user_id\)/.test(corpo), true)
  check(`${nome}: continua security definer com search_path fixo`, [/security definer/.test(corpo), /set search_path to 'public'/.test(corpo)], [true, true])
}
check('get_my_prayer_requests: os pedidos da própria pessoa nunca somem',
  /r\.user_id = auth\.uid\(\)\s+or \(/.test(fn('get_my_prayer_requests')), true)

const papel = fn('set_group_member_role')
check('papel: só moderador do grupo chama', /role = 'moderator' and status = 'joined'\s+\) then\s+raise exception 'Só um moderador/.test(papel), true)
check('papel: quem criou não perde a moderação', /if target_user_id = creator then\s+raise exception 'cannot_demote_creator'/.test(papel), true)
check('papel: tirar a moderação de outra pessoa é de quem criou (enquanto modera)',
  [/target_user_id <> me/.test(papel), /me is distinct from creator/.test(papel), /raise exception 'only_creator_demotes'/.test(papel)], [true, true, true])
check('papel: o grupo nunca fica sem moderador', /user_id <> target_user_id\s+\) then\s+raise exception 'last_moderator'/.test(papel), true)
check('papel: toda troca vai para o registro de moderação',
  [/insert into public\.moderation_actions/.test(papel), /'promoted_moderator'/.test(papel), /'demoted_moderator'/.test(papel)], [true, true, true])
check('papel: as checagens vêm antes do update',
  papel.indexOf("'last_moderator'") < papel.indexOf('update public.reading_group_members'), true)

// ── Regra no app (igual à do banco) ─────────────────────────────────────
const criadora = { userId: 'c', role: 'moderator' }
const mod = { userId: 'm', role: 'moderator' }
const mod2 = { userId: 'm2', role: 'moderator' }
const membro = { userId: 'x', role: 'member' }
const members = [criadora, mod, mod2, membro]
const ctx = (myUserId, extra = {}) => ({ members, myUserId, isModerator: true, createdBy: 'c', ...extra })
check('qualquer moderador torna alguém moderador', [canChangeRole(membro, ctx('m')), canChangeRole(membro, ctx('c'))], [true, true])
check('quem criou tira a moderação de outro moderador', canChangeRole(mod, ctx('c')), true)
check('outro moderador não tira a moderação de ninguém', [canChangeRole(mod2, ctx('m')), canChangeRole(criadora, ctx('m'))], [false, false])
check('ninguém tira a moderação de quem criou', canChangeRole(criadora, ctx('c')), false)
check('membro comum não vê o botão', canChangeRole(membro, ctx('x', { isModerator: false })), false)
check('não aparece para a própria pessoa', canChangeRole(mod, ctx('m')), false)
const semCriadora = [mod, mod2, membro]
check('quem criou saiu: qualquer moderador tira a moderação de outro',
  canChangeRole(mod2, { members: semCriadora, myUserId: 'm', isModerator: true, createdBy: 'c' }), true)
check('não tira a moderação do último moderador',
  canChangeRole(mod, { members: [mod, membro], myUserId: 'z', isModerator: true, createdBy: null }), false)
check('erros do banco viram texto próprio',
  [roleErrorKey('only_creator_demotes'), roleErrorKey('cannot_demote_creator'), roleErrorKey('last_moderator'), roleErrorKey('Failed to fetch')],
  ['demoteOnlyCreator', 'demoteCreator', 'demoteLastModerator', 'actionFailed'])
for (const lang of ['pt', 'en']) {
  const c = STRINGS[lang].community
  check(`textos em ${lang}`, [!!c.demoteOnlyCreator, !!c.demoteCreator, !!c.demoteLastModerator], [true, true, true])
}

// ── Telas ───────────────────────────────────────────────────────────────
const pessoas = ler('src/components/comunidade/GrupoPessoas.jsx')
check('tela de pessoas usa a regra e traduz o erro', [/canChangeRole\(m, \{ members, myUserId, isModerator, createdBy \}\)/.test(pessoas), /roleErrorKey\(msg\)/.test(pessoas)], [true, true])
check('a tela recebe quem criou o grupo', /<GrupoPessoas [^>]*createdBy=\{detail\.createdBy\}/.test(ler('src/screens/GroupsScreen.jsx')), true)
const painel = ler('src/screens/AdminMobileShell.jsx')
check('painel descreve as trocas de papel', [/'promoted_moderator'/.test(painel), /'demoted_moderator'/.test(painel)], [true, true])

if (failures) { console.log(`\n${failures} teste(s) falharam.`); process.exit(1) }
console.log('\nTodos os testes de papel no grupo e bloqueio passaram.')
