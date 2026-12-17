---
name: nova-migration
description: Escreve uma migration do Supabase (supabase/migrations/NNNN_*.sql) para o Jesus' Corner do jeito do projeto — numerada, idempotente, com RLS e funções SECURITY DEFINER seguras, testada num Postgres local antes de chegar perto de produção e com teste em scripts/test-*.mjs. Use sempre que a tarefa mexer no banco: tabela, coluna, índice, policy de RLS, RPC/função, trigger, grant/revoke, correção apontada pela auditoria do Supabase — mesmo que o pedido não diga "migration" (ex.: "guardar X por pessoa", "deixar o moderador fazer Y", "o linter do Supabase reclamou de Z").
---

# Migration nova no Supabase

O cliente fala direto com o Postgres usando a chave anon + o JWT da pessoa. Então
**o banco é o controle de acesso**: uma policy frouxa ou uma função `SECURITY
DEFINER` aberta vira vazamento de dados de outras pessoas, sem passar por nenhum
código nosso. Por isso cada migration é escrita pensando em "quem consegue chamar
isto pela API, e com que ids?".

## 1. Antes de escrever

- **Número**: o próximo livre olhando **três** lugares, porque outras sessões e PRs
  criam migrations em paralelo: `ls supabase/migrations | tail -1` na sua cópia,
  `git fetch origin master && git ls-tree --name-only origin/master supabase/migrations/ | tail -1`,
  e `list_migrations` do MCP do Supabase (o que já foi aplicado em produção). Use
  o maior dos três + 1. Repetir um número já aplicado faz a migration parecer
  "já rodada" e confunde quem aplica.
  Nome em português, curto, dizendo o que muda: `0108_lembrete_por_grupo.sql`.
- **Veja o que existe em produção**, não só no repositório (alguém pode ter mexido
  pelo painel). Pelo MCP do Supabase (projeto `fbnfgpnjlrxufcwooojw`), só leitura:
  `pg_get_functiondef(oid)` das funções que vai trocar, `pg_policies` da tabela,
  `information_schema.columns`. Ao trocar uma função, parta da definição de
  produção — e procure quem a chama (`pg_proc.prosrc ~ 'nome\('` e
  `pg_policies.qual/with_check`) antes de mudar assinatura ou schema.
- Leia uma migration recente parecida (ex.: `0099_bloquear_pessoa.sql`,
  `0107_funcoes_de_apoio_so_sobre_si.sql`) para o tom do cabeçalho.

## 2. Como escrever

**Cabeçalho em comentário** (o arquivo é lido por gente depois): o que muda e por
quê, com a data e de onde veio o pedido; o que fica igual para o app; e no fim
`-- Como rodar: cole no SQL Editor do Supabase. Idempotente.`

**Idempotente** — vai ser colada à mão e às vezes duas vezes:
`create table if not exists`, `add column if not exists`, `create index if not exists`,
`drop policy if exists` antes de `create policy`, `create or replace function`,
`drop index if exists`. Dados: `insert ... on conflict do nothing/update`.

**Tabela nova**: `alter table ... enable row level security` na mesma migration,
com as policies. Sem policy = só a service role (as funções de `api/`) lê — às vezes
é o que se quer (logs, cobrança); diga isso no comentário.

**Dado por pessoa** (tabela com `user_id` ou coluna nova que guarda algo da pessoa):
pela LGPD a pessoa pode baixar e apagar o que é dela. Inclua a tabela em
`EXPORT_SOURCES` de `api/export-my-data.js` (o `scripts/test-exportacao.mjs` cobra
isso) e garanta que some quando a conta é apagada — `references auth.users(id) on
delete cascade` ou o passo correspondente na exclusão de conta.

**Policies**: escreva `(select auth.uid())` em vez de `auth.uid()` — o Postgres
avalia uma vez por consulta, não uma por linha (o linter chama de `auth_rls_initplan`).
Uma policy por papel e ação quando der; duas permissivas na mesma ação somam custo.

**Funções `SECURITY DEFINER`** (ignoram RLS, rodam como o dono):
- sempre `set search_path = public` (ou `''` com tudo qualificado);
- quem pode chamar: toda função em `public` é RPC em `/rest/v1/rpc/<nome>`. Se só as
  policies ou outras funções usam, ela não pode responder sobre **outra pessoa**:
  siga o padrão da 0107 (lógica em `private.x`, e `public.x` `SECURITY INVOKER` que
  responde `false` quando `current_user in ('anon','authenticated')` e o id pedido
  não é `auth.uid()`);
- RPC que a pessoa chama: confira o direito dentro dela (`auth.uid()`, ou
  `is_group_moderator(gid)` etc.) e levante exceção em português se não puder;
- função nova nasce com `EXECUTE` para `PUBLIC`: `revoke ... from public, anon` e
  `grant execute ... to authenticated` (e/ou `service_role`) explícitos;
- função de trigger: `revoke execute ... from public, anon, authenticated` (o trigger
  dispara sem precisar disso);
- cuidado com parâmetro que tem o mesmo nome de uma coluna: dentro de SQL a coluna
  ganha. Prefixe (`p_`, `target_`) ou use `$1`, `$2`.

**Anônimo** (`anon`): só o que a página sem login precisa de verdade (ex.: as
funções de campanha). Diga no comentário que é de propósito.

## 3. Testar num Postgres local (antes de produção)

Há um roteiro pronto em `scripts/` desta skill: papéis `anon`/`authenticated`/
`service_role`, `auth.uid()` pelo `request.jwt.claim.sub` e `auth.users`.

```bash
S=.claude/skills/nova-migration/scripts
$S/pg-local.sh start
$S/pg-local.sh psql -f /caminho/estado-de-antes.sql   # tabelas/funções/policies que a migration toca, copiadas de produção
$S/pg-local.sh psql -f supabase/migrations/NNNN_x.sql  # duas vezes: tem de passar nas duas
$S/pg-local.sh psql -f supabase/migrations/NNNN_x.sql
$S/pg-local.sh psql -f /caminho/casos.sql              # cenários como pessoa logada
$S/pg-local.sh stop
```

O banco local usa a porta 54329; para rodar dois testes ao mesmo tempo, defina
`PGTEST_PORT=54330` (cada porta tem sua própria pasta em `/var/tmp`).

Monte o "estado de antes" só com o que a migration toca (não o banco todo), com
dados de exemplo de pessoas fictícias. Nos casos, simule cada papel dentro de uma
transação (`begin; set local role authenticated; select set_config('request.jwt.claim.sub', '<id>', true); ...; rollback;`)
e cubra: a pessoa vê/faz o que deve; **não** vê/faz o de outra pessoa; um visitante
(`anon`) não passa; a service role continua podendo; triggers ainda disparam. Rode os
casos **antes e depois** da migration e mostre a diferença — é a prova de que ela
corrige sem quebrar.

Se não houver Postgres na máquina, diga isso e não finja o teste.

## 4. Teste do repositório

Crie `scripts/test-<assunto>.mjs` no padrão dos outros (sem framework, `check(label,
actual, expected)`, imprime `OK`/`FALHOU`, `process.exit(1)` se falhar). Para SQL,
o teste lê o arquivo da migration como texto e confere o que importa: RLS ligado,
`set search_path`, os `revoke`/`grant`, a assinatura que as policies usam, nenhum
`security definer` sem conferência. Se a migration muda regra que o app também
aplica, teste a regra pura (`*Math.js`) também. Rode `npm test`.

## 5. Entregar

- Commit em português com o porquê; diga no fim **"Migration ainda não aplicada no
  Supabase."**
- Ao usuário: o que muda, como foi testado (antes/depois) e que ela precisa ser
  aplicada. **Nunca aplique em produção sem a pessoa pedir.** Se pedir: confira de
  novo que as funções/tabelas não mudaram desde a leitura, aplique com
  `apply_migration` (nome = nome do arquivo sem `.sql`), e verifique lá —
  estrutura (`pg_proc.prosecdef`, `has_function_privilege`, `pg_policies`), um
  cenário real só com contagens (sem ler conteúdo de ninguém, desfazendo no fim),
  `get_issues` de segurança e erros novos nos logs do Postgres.
- Se o app depende da migration, diga que ela tem de ser aplicada **antes** do deploy.
