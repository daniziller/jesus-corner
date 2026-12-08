-- Apaga TUDO o que é fictício da conta de marketing "Aurora": as 6 contas
-- fictícias (com cascata nos dados delas), o grupo "Jovens da Fé" e o
-- progresso, notas e pedidos da Aurora. A conta info@jesuscorner.app em si
-- continua existindo (só fica vazia). NÃO é migração; roda à mão.
do $$
declare
  aurora uuid := '9926f2a3-fd48-4133-9837-d2051b6d4bba';
  amigos uuid[] := array(select id from auth.users where raw_user_meta_data->>'marketing_fake' = 'true');
begin
  delete from public.reading_groups where id = 'a0f0a0f0-0000-4000-8000-0000000000a1';
  delete from public.friendships where requester_id = any(amigos) or addressee_id = any(amigos);
  delete from public.friend_activity where user_id = any(amigos) or user_id = aurora;
  delete from public.group_prayer_requests where user_id = any(amigos) or (user_id = aurora and group_id is null);
  delete from public.group_comments where user_id = any(amigos);
  delete from public.group_chapter_posts where user_id = any(amigos);
  delete from public.profiles where user_id = any(amigos);
  delete from auth.users where id = any(amigos);

  delete from public.chapters_read where user_id = aurora;
  delete from public.session_seconds where user_id = aurora;
  update public.user_data set completed_keys = '{}', daily_routine = '{}'::jsonb, streak = 0, reading_seconds = 0,
    highlights = '[]'::jsonb, notes = '{}'::jsonb, sermon_notes = '[]'::jsonb, prayer_stats = '{}'::jsonb, updated_at = now()
  where user_id = aurora;
end $$;
