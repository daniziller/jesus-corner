-- Jesus' Corner — revisão de 2026-12-16: denúncias travadas e desempenho.
--
-- 1) Denúncias travadas. O painel do Master decide uma denúncia de
--    mensagem com 'blocked_account' ou 'archived' (api/admin/moderation.js,
--    decideCase), mas o check de group_message_reports.decision (0065) só
--    conhecia as decisões do admin de grupo. O update falhava (3 violações
--    do check no log de 2026-12-16), a API respondia ok mesmo assim, e a
--    denúncia ficava 'escalated' pra sempre — com o aviso já mandado à
--    pessoa e o alerta da Master aberto. O check passa a aceitar as seis
--    decisões; a API agora também devolve erro se o update falhar.
--
-- 2) RLS reavaliando auth.uid() por linha (lint auth_rls_initplan, 61
--    policies). `auth.uid()` solto numa policy roda uma vez POR LINHA;
--    `(select auth.uid())` vira InitPlan e roda uma vez por consulta — mesmo
--    resultado, sem custo por linha. Em vez de redigitar 61 policies (e
--    arriscar mudar uma regra sem querer), o bloco abaixo lê cada policy de
--    public no catálogo e troca só auth.uid() por (select auth.uid()) na
--    própria expressão, com ALTER POLICY (nome, comando, papéis e o resto da
--    regra ficam como estão). As que já estão embrulhadas não mudam.
--
-- 3) Chaves estrangeiras sem índice (lint unindexed_foreign_keys, 43). Sem
--    índice na coluna que referencia, apagar a linha referenciada (excluir
--    conta, apagar grupo) faz varredura completa de cada tabela filha, e os
--    joins do painel pela FK também. Um índice simples em cada uma.
--
-- Seguro rodar mais de uma vez (idempotente). Pressupõe 0107 já rodada.

-- 1) Decisões do Master no check de group_message_reports ----------------

alter table public.group_message_reports
  drop constraint if exists group_message_reports_decision_check;
alter table public.group_message_reports
  add constraint group_message_reports_decision_check
  check (decision in (
    'deleted_message', 'muted_user', 'removed_member', 'kept_message',
    'blocked_account', 'archived'
  ));

-- 2) auth.uid() uma vez por consulta, não por linha ----------------------

do $$
declare
  p record;
  wrapped constant text := '( SELECT auth.uid() AS uid)';
  new_qual text;
  new_check text;
  stmt text;
begin
  for p in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname = 'public'
      and (
        replace(coalesce(qual, ''), wrapped, '') like '%auth.uid()%'
        or replace(coalesce(with_check, ''), wrapped, '') like '%auth.uid()%'
      )
  loop
    -- Protege as já embrulhadas (como o Postgres as escreve de volta),
    -- embrulha as soltas e devolve as protegidas: nunca vira select dentro
    -- de select.
    new_qual := replace(replace(replace(p.qual, wrapped, '§uid§'), 'auth.uid()', '(select auth.uid())'), '§uid§', '(select auth.uid())');
    new_check := replace(replace(replace(p.with_check, wrapped, '§uid§'), 'auth.uid()', '(select auth.uid())'), '§uid§', '(select auth.uid())');
    stmt := format('alter policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
    if new_qual is not null then
      stmt := stmt || format(' using (%s)', new_qual);
    end if;
    if new_check is not null then
      stmt := stmt || format(' with check (%s)', new_check);
    end if;
    execute stmt;
  end loop;
end
$$;

-- 3) Índices das chaves estrangeiras -------------------------------------

create index if not exists access_grants_granted_by_idx on public.access_grants (granted_by);
create index if not exists admin_broadcast_log_sent_by_idx on public.admin_broadcast_log (sent_by);
create index if not exists admin_invites_claimed_by_idx on public.admin_invites (claimed_by);
create index if not exists admin_invites_created_by_idx on public.admin_invites (created_by);
create index if not exists admin_reports_attached_user_id_idx on public.admin_reports (attached_user_id);
create index if not exists admin_reports_created_by_idx on public.admin_reports (created_by);
create index if not exists admin_reports_group_id_idx on public.admin_reports (group_id);
create index if not exists ai_answer_reports_user_id_idx on public.ai_answer_reports (user_id);
create index if not exists blocked_accounts_blocked_by_idx on public.blocked_accounts (blocked_by);
create index if not exists campaign_links_created_by_idx on public.campaign_links (created_by);
create index if not exists contact_messages_replied_by_idx on public.contact_messages (replied_by);
create index if not exists friendships_addressee_id_idx on public.friendships (addressee_id);
create index if not exists group_bans_banned_by_idx on public.group_bans (banned_by);
create index if not exists group_challenge_members_user_id_idx on public.group_challenge_members (user_id);
create index if not exists group_challenges_created_by_idx on public.group_challenges (created_by);
create index if not exists group_chapter_posts_user_id_idx on public.group_chapter_posts (user_id);
create index if not exists group_chapter_questions_author_id_idx on public.group_chapter_questions (author_id);
create index if not exists group_comment_likes_user_id_idx on public.group_comment_likes (user_id);
create index if not exists group_comments_group_id_idx on public.group_comments (group_id);
create index if not exists group_comments_user_id_idx on public.group_comments (user_id);
create index if not exists group_message_reports_decided_by_idx on public.group_message_reports (decided_by);
create index if not exists group_message_reports_reported_user_id_idx on public.group_message_reports (reported_user_id);
create index if not exists group_message_reports_reporter_id_idx on public.group_message_reports (reporter_id);
create index if not exists group_post_amens_user_id_idx on public.group_post_amens (user_id);
create index if not exists group_prayer_comments_user_id_idx on public.group_prayer_comments (user_id);
create index if not exists group_prayer_intentions_user_id_idx on public.group_prayer_intentions (user_id);
create index if not exists group_prayer_requests_user_id_idx on public.group_prayer_requests (user_id);
create index if not exists group_reading_plan_members_user_id_idx on public.group_reading_plan_members (user_id);
create index if not exists group_reading_plans_created_by_idx on public.group_reading_plans (created_by);
create index if not exists group_reading_plans_group_id_idx on public.group_reading_plans (group_id);
create index if not exists message_reads_group_id_idx on public.message_reads (group_id);
create index if not exists moderation_actions_actor_id_idx on public.moderation_actions (actor_id);
create index if not exists moderation_actions_group_id_idx on public.moderation_actions (group_id);
create index if not exists onboarding_events_user_id_idx on public.onboarding_events (user_id);
create index if not exists reading_challenge_progress_user_id_idx on public.reading_challenge_progress (user_id);
create index if not exists reading_challenges_created_by_idx on public.reading_challenges (created_by);
create index if not exists reading_challenges_group_id_idx on public.reading_challenges (group_id);
create index if not exists reading_group_members_invited_by_idx on public.reading_group_members (invited_by);
create index if not exists reading_group_members_user_id_idx on public.reading_group_members (user_id);
create index if not exists reading_groups_created_by_idx on public.reading_groups (created_by);
create index if not exists studies_author_id_idx on public.studies (author_id);
create index if not exists study_reports_reporter_id_idx on public.study_reports (reporter_id);
create index if not exists study_uses_user_id_idx on public.study_uses (user_id);
