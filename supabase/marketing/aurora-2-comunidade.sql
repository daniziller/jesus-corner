-- Conta de marketing "Aurora" — AMIGOS E COMUNIDADE FICTÍCIOS.
-- NÃO é migração. Precisa das 6 contas fictícias (ids a0f0a0f0-...-00000000000N,
-- e-mails @ficticio.invalid, que nunca recebem nada). Pode rodar de novo: apaga
-- e recria o grupo "Jovens da Fé" e tudo dos amigos, com datas a partir de hoje.
do $$
declare
  aurora uuid := '9926f2a3-fd48-4133-9837-d2051b6d4bba';
  gab uuid := 'a0f0a0f0-0000-4000-8000-000000000001';
  mar uuid := 'a0f0a0f0-0000-4000-8000-000000000002';
  luc uuid := 'a0f0a0f0-0000-4000-8000-000000000003';
  bea uuid := 'a0f0a0f0-0000-4000-8000-000000000004';
  raf uuid := 'a0f0a0f0-0000-4000-8000-000000000005';
  jul uuid := 'a0f0a0f0-0000-4000-8000-000000000006';
  amigos uuid[] := array['a0f0a0f0-0000-4000-8000-000000000001','a0f0a0f0-0000-4000-8000-000000000002','a0f0a0f0-0000-4000-8000-000000000003','a0f0a0f0-0000-4000-8000-000000000004','a0f0a0f0-0000-4000-8000-000000000005','a0f0a0f0-0000-4000-8000-000000000006']::uuid[];
  grupo uuid := 'a0f0a0f0-0000-4000-8000-0000000000a1';
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  agora timestamptz := now();
  c1 uuid; p1 uuid; p2 uuid; p3 uuid; p4 uuid; r1 uuid; r2 uuid; r3 uuid; r4 uuid; r5 uuid; desafio uuid;
begin
  -- limpa a rodada anterior
  delete from public.reading_groups where id = grupo;
  delete from public.friendships where requester_id = any(amigos) or addressee_id = any(amigos);
  delete from public.friend_activity where user_id = any(amigos) or user_id = aurora;
  delete from public.group_prayer_requests where user_id = aurora and group_id is null;

  -- perfis e progresso dos amigos (o grupo mostra quem concluiu cada capítulo)
  update public.profiles set is_public = true, has_seen_tour = true where user_id = any(amigos);
  update public.user_data set completed_keys = array(select l || ':' || g from (values ('Gênesis',50),('Êxodo',40),('Levítico',27),('Números',36),('Mateus',28),('Marcos',16),('Romanos',16)) v(l,n), generate_series(1, n) g), updated_at = agora where user_id = gab;
  update public.user_data set completed_keys = array(select l || ':' || g from (values ('Gênesis',50),('Êxodo',40),('Levítico',27),('Números',12),('Salmos',150)) v(l,n), generate_series(1, n) g), updated_at = agora where user_id = mar;
  update public.user_data set completed_keys = array(select l || ':' || g from (values ('Gênesis',50),('Êxodo',40),('Levítico',27)) v(l,n), generate_series(1, n) g), updated_at = agora where user_id = luc;
  update public.user_data set completed_keys = array(select l || ':' || g from (values ('Gênesis',50),('Êxodo',40),('Levítico',27),('Números',10)) v(l,n), generate_series(1, n) g), updated_at = agora where user_id = bea;
  update public.user_data set completed_keys = array(select l || ':' || g from (values ('Gênesis',30)) v(l,n), generate_series(1, n) g), updated_at = agora where user_id = raf;
  update public.user_data set completed_keys = array(select l || ':' || g from (values ('Gênesis',50),('Êxodo',40),('Levítico',19)) v(l,n), generate_series(1, n) g), updated_at = agora where user_id = jul;
  update public.user_data set highlights = jsonb_build_array(jsonb_build_object('id','hl-mkt-m1','book','Números','bookEn','Numbers','chapter',6,'verses',jsonb_build_array(24,25,26),'color','green','text','É Deus quem quer abençoar. A gente não precisa merecer.','tags','[]'::jsonb,'sharedGroupIds',jsonb_build_array(grupo::text),'date',(hoje-6)::text,'createdAt',((hoje-6)::text||'T11:00:00.000Z'),'sessionMode','plan')) where user_id = mar;
  update public.user_data set highlights = jsonb_build_array(jsonb_build_object('id','hl-mkt-g1','book','Números','bookEn','Numbers','chapter',6,'verses',jsonb_build_array(24),'color','yellow','text','Li em voz alta para os meus filhos antes de dormir.','tags','[]'::jsonb,'sharedGroupIds',jsonb_build_array(grupo::text),'date',(hoje-9)::text,'createdAt',((hoje-9)::text||'T11:00:00.000Z'),'sessionMode','plan')) where user_id = gab;
  update public.user_data set highlights = jsonb_build_array(jsonb_build_object('id','hl-mkt-l1','book','Levítico','bookEn','Leviticus','chapter',19,'verses',jsonb_build_array(18),'color','blue','tags','[]'::jsonb,'sharedGroupIds','[]'::jsonb,'date',(hoje-12)::text,'createdAt',((hoje-12)::text||'T11:00:00.000Z'),'sessionMode','plan')) where user_id = luc;

  -- amizades aceitas
  insert into public.friendships (requester_id, addressee_id, status, created_at) values
    (aurora, gab, 'accepted', agora - interval '62 days'), (mar, aurora, 'accepted', agora - interval '58 days'),
    (aurora, luc, 'accepted', agora - interval '40 days'), (bea, aurora, 'accepted', agora - interval '33 days'),
    (aurora, raf, 'accepted', agora - interval '21 days'), (jul, aurora, 'accepted', agora - interval '14 days'),
    (gab, mar, 'accepted', agora - interval '90 days'), (mar, bea, 'accepted', agora - interval '70 days');

  -- atividade dos amigos
  insert into public.friend_activity (user_id, type, payload, created_at) values
    (mar, 'book_completed', '{"book":"Salmos"}', agora - interval '5 hours'),
    (luc, 'book_completed', '{"book":"Levítico"}', agora - interval '1 day 2 hours'),
    (gab, 'book_completed', '{"book":"Romanos"}', agora - interval '2 days 4 hours'),
    (jul, 'book_completed', '{"book":"Êxodo"}', agora - interval '3 days 6 hours'),
    (raf, 'joined_group', '{"groupName":"Jovens da Fé"}', agora - interval '10 days'),
    (bea, 'joined_group', '{"groupName":"Jovens da Fé"}', agora - interval '12 days'),
    (aurora, 'book_completed', '{"book":"Levítico"}', agora - interval '6 days');

  -- grupo
  insert into public.reading_groups (id, name, created_by, created_at, invite_code, description, reading_mode, pinned_notice)
  values (grupo, 'Jovens da Fé', aurora, agora - interval '30 days', 'JOVENSFE', 'Lendo a Bíblia juntos, um capítulo por dia.', 'individual', 'Encontro sábado às 17h na casa da Mariana. Tragam um lanche!');
  insert into public.reading_group_members (group_id, user_id, status, role, invited_by, joined_at, created_at) values
    (grupo, aurora, 'joined', 'moderator', null, agora - interval '30 days', agora - interval '30 days'),
    (grupo, mar, 'joined', 'moderator', aurora, agora - interval '29 days', agora - interval '29 days'),
    (grupo, gab, 'joined', 'member', aurora, agora - interval '28 days', agora - interval '28 days'),
    (grupo, luc, 'joined', 'member', aurora, agora - interval '20 days', agora - interval '20 days'),
    (grupo, bea, 'joined', 'member', mar, agora - interval '12 days', agora - interval '12 days'),
    (grupo, raf, 'joined', 'member', aurora, agora - interval '10 days', agora - interval '10 days'),
    (grupo, jul, 'joined', 'member', aurora, agora - interval '9 days', agora - interval '9 days');

  -- mural
  insert into public.group_comments (group_id, user_id, body, created_at, pinned, pinned_at) values
    (grupo, aurora, 'Bem-vindos! A ideia é cada um seguir o seu plano e contar aqui o que Deus falar ao coração. Sem pressa e sem culpa.', agora - interval '30 days', true, agora - interval '30 days')
    returning id into c1;
  insert into public.group_comments (group_id, user_id, body, created_at) values
    (grupo, jul, 'Comecei Levítico achando que ia ser difícil, mas o capítulo 19 me surpreendeu.', agora - interval '5 days'),
    (grupo, gab, 'Terminei Romanos! O capítulo 8 é de outro mundo: nenhuma condenação para quem está em Cristo.', agora - interval '2 days 3 hours'),
    (grupo, mar, 'Alguém mais se identificando com os Salmos de lamento? É bom saber que dá para ser honesto com Deus.', agora - interval '1 day 1 hour'),
    (grupo, luc, 'Sábado eu levo o café!', agora - interval '6 hours'),
    (grupo, bea, 'Orando por todos vocês essa semana. Contem comigo.', agora - interval '3 hours');
  insert into public.group_comment_likes (comment_id, user_id, created_at)
    select gc.id, m.user_id, gc.created_at + interval '1 hour'
    from public.group_comments gc cross join unnest(amigos || aurora) m(user_id)
    where gc.group_id = grupo and gc.user_id <> m.user_id and (abs(hashtext(gc.id::text || m.user_id::text)) % 3) <> 0;

  -- salas dos capítulos
  insert into public.group_chapter_posts (group_id, book, chapter, user_id, body, quote_text, quote_ref, created_at) values
    (grupo, 'Números', 6, mar, 'Essa bênção é linda porque é Deus quem quer abençoar. A gente não precisa merecer.', 'O Senhor te abençoe e te guarde', 'Números 6:24', agora - interval '6 days') returning id into p1;
  insert into public.group_chapter_posts (group_id, book, chapter, user_id, body, created_at) values
    (grupo, 'Números', 6, gab, 'Li em voz alta para os meus filhos antes de dormir. Virou nossa oração da noite.', agora - interval '9 days') returning id into p2;
  insert into public.group_chapter_posts (group_id, book, chapter, user_id, body, created_at) values
    (grupo, 'Números', 6, aurora, 'Minha avó orava isso sobre mim todas as noites. Ler hoje foi como ouvir a voz dela.', agora - interval '3 days') returning id into p3;
  insert into public.group_chapter_posts (group_id, book, chapter, user_id, body, created_at) values
    (grupo, 'Levítico', 19, jul, 'Não colher os cantos do campo para deixar para quem precisa. Deus pensa em quem fica de fora.', agora - interval '5 days') returning id into p4;
  insert into public.group_chapter_posts (group_id, book, chapter, user_id, body, created_at) values
    (grupo, 'Levítico', 19, luc, 'O versículo 18 é a base de tudo o que Jesus ensinou depois.', agora - interval '12 days');
  insert into public.group_post_amens (post_id, user_id, created_at)
    select p.id, m.user_id, p.created_at + interval '2 hours'
    from public.group_chapter_posts p cross join unnest(amigos || aurora) m(user_id)
    where p.group_id = grupo and p.user_id <> m.user_id and (abs(hashtext(p.id::text || m.user_id::text)) % 4) <> 0;

  -- pedidos de oração
  insert into public.group_prayer_requests (group_id, user_id, body, created_at, scope, status) values
    (grupo, bea, 'Pela minha entrevista de emprego na quinta. Que eu tenha paz e clareza.', agora - interval '20 hours', 'group', 'open') returning id into r1;
  insert into public.group_prayer_requests (group_id, user_id, body, created_at, scope, status) values
    (grupo, raf, 'Meu pai vai fazer uma cirurgia no coração semana que vem. Orem pela equipe médica e pela recuperação.', agora - interval '3 days', 'group', 'open') returning id into r2;
  insert into public.group_prayer_requests (group_id, user_id, body, created_at, scope, status, anonymous) values
    (grupo, mar, 'Por sabedoria para lidar com um conflito em casa.', agora - interval '4 days', 'group', 'open', true) returning id into r3;
  insert into public.group_prayer_requests (group_id, user_id, body, created_at, scope, status, resposta, nota_resposta, respondido_em) values
    (grupo, luc, 'Pela aprovação no vestibular.', agora - interval '25 days', 'group', 'closed', 'sim', 'Passei! Obrigado a todos pelas orações.', agora - interval '2 days');
  insert into public.group_prayer_requests (group_id, user_id, body, created_at, scope, status) values
    (null, aurora, 'Pela saúde da minha mãe, que está se recuperando de uma gripe forte.', agora - interval '2 days', 'friends', 'open') returning id into r4;
  insert into public.group_prayer_requests (group_id, user_id, body, created_at, scope, status) values
    (null, aurora, 'Disciplina para manter meu tempo com Deus logo cedo.', agora - interval '8 days', 'only_me', 'open') returning id into r5;
  insert into public.group_prayer_intentions (prayer_request_id, user_id, created_at, prayed_date) values
    (r1, gab, agora - interval '18 hours', hoje), (r1, mar, agora - interval '15 hours', hoje), (r1, luc, agora - interval '10 hours', hoje),
    (r2, aurora, agora - interval '2 days', hoje - 2), (r2, gab, agora - interval '2 days', hoje - 2), (r2, mar, agora - interval '1 day', hoje - 1),
    (r2, bea, agora - interval '1 day', hoje - 1), (r2, jul, agora - interval '20 hours', hoje),
    (r3, aurora, agora - interval '3 days', hoje - 3), (r3, bea, agora - interval '3 days', hoje - 3),
    (r4, gab, agora - interval '1 day', hoje - 1), (r4, jul, agora - interval '1 day', hoje - 1), (r4, mar, agora - interval '6 hours', hoje);
  insert into public.group_prayer_comments (prayer_request_id, user_id, body, created_at) values
    (r2, mar, 'Orando, Rafa! Deus está no controle.', agora - interval '2 days 20 hours'),
    (r2, jul, 'Estamos juntos. Me avisa quando sair a data.', agora - interval '2 days'),
    (r1, gab, 'Você vai arrasar, Bia!', agora - interval '16 hours'),
    (r4, jul, 'Melhoras para a sua mãe!', agora - interval '1 day');

  -- desafio de leitura do grupo
  insert into public.reading_challenges (group_id, books, starts_at, ends_at, created_by, created_at, name, description)
  values (grupo, array['Números'], agora - interval '12 days', agora + interval '18 days', aurora, agora - interval '12 days', 'Números em 30 dias', 'Um pouco por dia, todo mundo junto até o fim do livro.')
  returning id into desafio;
  insert into public.reading_challenge_progress (challenge_id, user_id, completed_keys, joined_at) values
    (desafio, aurora, array(select 'Números:' || g from generate_series(1,8) g), agora - interval '12 days'),
    (desafio, gab, array(select 'Números:' || g from generate_series(1,36) g), agora - interval '12 days'),
    (desafio, mar, array(select 'Números:' || g from generate_series(1,12) g), agora - interval '11 days'),
    (desafio, bea, array(select 'Números:' || g from generate_series(1,10) g), agora - interval '10 days'),
    (desafio, jul, '{}'::text[], agora - interval '4 days')
  on conflict (challenge_id, user_id) do update set completed_keys = excluded.completed_keys, joined_at = excluded.joined_at;
end $$;

select (select count(*) from public.friendships where aurora_id in (requester_id, addressee_id) and status = 'accepted') amigos,
  (select count(*) from public.reading_group_members where group_id = 'a0f0a0f0-0000-4000-8000-0000000000a1') membros,
  (select count(*) from public.group_comments where group_id = 'a0f0a0f0-0000-4000-8000-0000000000a1') mural,
  (select count(*) from public.group_chapter_posts where group_id = 'a0f0a0f0-0000-4000-8000-0000000000a1') salas,
  (select count(*) from public.group_prayer_requests where group_id = 'a0f0a0f0-0000-4000-8000-0000000000a1' or user_id = aurora_id) pedidos,
  (select count(*) from public.friend_activity where user_id <> aurora_id) atividade
from (select '9926f2a3-fd48-4133-9837-d2051b6d4bba'::uuid as aurora_id) a;
