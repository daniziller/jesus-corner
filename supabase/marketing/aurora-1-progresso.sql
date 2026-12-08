-- Conta de marketing "Aurora" (info@jesuscorner.app) — PROGRESSO FICTÍCIO.
-- NÃO é migração. Roda à mão no SQL Editor do Supabase. Pode rodar de novo:
-- refaz tudo com as datas contadas a partir de hoje (fuso de São Paulo), o
-- que mantém a sequência viva para novas imagens. Não mexe em senha.
do $$
declare
  aurora uuid := '9926f2a3-fd48-4133-9837-d2051b6d4bba';
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  d int; dia date; rotina jsonb := '{}'::jsonb; entrada jsonb; completo boolean; so_leitura boolean; pulou boolean;
  chaves text[] := '{}'; dias_leitura date[] := '{}'; n_dias int; i int; total_leitura int := 0; seg int;
  livros text[] := array['Gênesis','Êxodo','Levítico','Números']; caps int[] := array[50,40,27,8]; b int; c int;
begin
  for b in 1..4 loop for c in 1..caps[b] loop chaves := chaves || (livros[b] || ':' || c); end loop; end loop;

  delete from public.chapters_read where user_id = aurora;
  delete from public.session_seconds where user_id = aurora;

  for d in reverse 74..0 loop
    dia := hoje - d;
    pulou := d = 19 or (d > 19 and (d % 7 = 3 or d % 13 = 0));
    so_leitura := d >= 19 and not pulou and d % 11 = 5;
    completo := d between 1 and 18 or (d >= 19 and not pulou and not so_leitura);
    if d = 0 then
      entrada := jsonb_build_object('planId','standard','prayer',true,'prayerAt', (dia::text || 'T07:12:00-03:00'));
      insert into public.session_seconds (user_id, data, passo, segundos) values (aurora, dia, 'prayer', 312);
    elsif completo or so_leitura then
      entrada := jsonb_build_object('planId','standard','reading',true,'readingAt', (dia::text || 'T07:' || lpad(((20 + d % 30))::text,2,'0') || ':00-03:00'));
      if completo then
        entrada := entrada || jsonb_build_object('prayer',true,'prayerAt',(dia::text || 'T07:05:00-03:00'),'reflection',true,'reflectionAt',(dia::text || 'T07:48:00-03:00'));
        insert into public.session_seconds (user_id, data, passo, segundos) values
          (aurora, dia, 'prayer', 240 + (d * 37) % 180), (aurora, dia, 'reflection', 180 + (d * 29) % 240);
      end if;
      seg := 780 + (d * 53) % 600; total_leitura := total_leitura + seg;
      insert into public.session_seconds (user_id, data, passo, segundos) values (aurora, dia, 'reading', seg);
      dias_leitura := dias_leitura || dia;
    else
      entrada := null;
    end if;
    if entrada is not null then rotina := rotina || jsonb_build_object(dia::text, entrada); end if;
  end loop;

  n_dias := array_length(dias_leitura, 1);
  for i in 1..array_length(chaves, 1) loop
    insert into public.chapters_read (user_id, livro, capitulo, origem, created_at)
    values (aurora, split_part(chaves[i], ':', 1), split_part(chaves[i], ':', 2)::int, 'sessao',
            (dias_leitura[1 + ((i - 1) * n_dias) / array_length(chaves, 1)])::timestamp + time '10:30' + make_interval(mins => i % 40));
  end loop;

  update public.user_data set
    plan_id = 'standard', reading_order = 'ot_first', bible_order_mode = 'canonical',
    routine_modules = '["prayer","reading","reflection"]'::jsonb,
    weekly_days = array[true,true,true,true,true,true,false], weekly_goal_days = 5,
    prayer_minutes = 5, reading_minutes = 15, reflection_minutes = 5,
    completed_keys = chaves, daily_routine = rotina, streak = 18, reading_seconds = total_leitura,
    last_login_at = now(),
    prayer_stats = '{"requestsAdded": 4, "requestsAnswered": 1, "timerCompletions": 58}'::jsonb,
    highlights = jsonb_build_array(
      jsonb_build_object('id','hl-mkt-0001','book','Gênesis','bookEn','Genesis','chapter',1,'verses',jsonb_build_array(1),'color','yellow','tags','[]'::jsonb,'sharedGroupIds','[]'::jsonb,'date',(hoje-70)::text,'createdAt',((hoje-70)::text||'T10:35:00.000Z'),'sessionMode','plan'),
      jsonb_build_object('id','hl-mkt-0002','book','Gênesis','bookEn','Genesis','chapter',50,'verses',jsonb_build_array(20),'color','green','text','Deus transforma até o que era para o mal. José escolheu não guardar mágoa.','tags',jsonb_build_array('esperança'),'sharedGroupIds','[]'::jsonb,'date',(hoje-48)::text,'createdAt',((hoje-48)::text||'T10:41:00.000Z'),'sessionMode','plan'),
      jsonb_build_object('id','hl-mkt-0003','book','Êxodo','bookEn','Exodus','chapter',14,'verses',jsonb_build_array(13,14),'color','blue','text','Lembrar disso quando a ansiedade apertar: ficar quieta e confiar.','tags',jsonb_build_array('ansiedade','confiança'),'sharedGroupIds','[]'::jsonb,'date',(hoje-40)::text,'createdAt',((hoje-40)::text||'T10:22:00.000Z'),'sessionMode','plan'),
      jsonb_build_object('id','hl-mkt-0004','book','Êxodo','bookEn','Exodus','chapter',33,'verses',jsonb_build_array(14),'color','yellow','tags','[]'::jsonb,'sharedGroupIds','[]'::jsonb,'date',(hoje-31)::text,'createdAt',((hoje-31)::text||'T10:18:00.000Z'),'sessionMode','plan'),
      jsonb_build_object('id','hl-mkt-0005','book','Levítico','bookEn','Leviticus','chapter',19,'verses',jsonb_build_array(18),'color','pink','text','Amar o próximo como a si mesmo já estava aqui, bem antes de Jesus repetir.','tags',jsonb_build_array('amor'),'sharedGroupIds','[]'::jsonb,'date',(hoje-15)::text,'createdAt',((hoje-15)::text||'T10:27:00.000Z'),'sessionMode','plan'),
      jsonb_build_object('id','hl-mkt-0006','book','Números','bookEn','Numbers','chapter',6,'verses',jsonb_build_array(24,25,26),'color','yellow','text','A bênção que minha avó orava sobre mim todas as noites.','tags',jsonb_build_array('família'),'sharedGroupIds',jsonb_build_array('a0f0a0f0-0000-4000-8000-0000000000a1'),'date',(hoje-3)::text,'createdAt',((hoje-3)::text||'T10:33:00.000Z'),'sessionMode','plan')
    ),
    notes = jsonb_build_object(
      'reflection:' || (hoje-1)::text, jsonb_build_object('text','Deus caminhava no meio do acampamento. Ele não fica longe, quer estar perto do seu povo. Quero lembrar disso hoje no trabalho.','updatedAt',((hoje-1)::text||'T10:48:00.000Z')),
      'reflection:' || (hoje-2)::text, jsonb_build_object('text','Cada tribo tinha seu lugar. Ninguém sobrava. Me senti vista.','updatedAt',((hoje-2)::text||'T10:46:00.000Z')),
      'reflection:' || (hoje-4)::text, jsonb_build_object('text','Gratidão pela semana. Orar antes de abrir o celular está mudando minhas manhãs.','updatedAt',((hoje-4)::text||'T10:50:00.000Z')),
      'reflection:' || (hoje-6)::text, jsonb_build_object('text','Santidade não é perfeição, é pertencer a Deus.','updatedAt',((hoje-6)::text||'T10:44:00.000Z')),
      'application:' || (hoje-1)::text, jsonb_build_object('text','Ligar para minha avó e orar com ela.','updatedAt',((hoje-1)::text||'T10:49:00.000Z'))
    ),
    sermon_notes = jsonb_build_array(
      jsonb_build_object('id','sermon-mkt-0001','createdAt',((hoje-5)::text||'T22:10:00.000Z'),'date',(hoje-5)::text,'updatedAt',((hoje-5)::text||'T23:05:00.000Z'),
        'noteType','sermon','title','Quando Deus parece estar em silêncio','preacher','Pr. André Matos','church','Igreja Esperança','link','','passages','[]'::jsonb,
        'body', jsonb_build_array(
          jsonb_build_object('id','seg-mkt-01','type','topic','text','O silêncio não é ausência'),
          jsonb_build_object('id','seg-mkt-02','type','text','text','José passou anos na prisão sem entender nada, e Deus estava trabalhando o tempo todo.'),
          jsonb_build_object('id','seg-mkt-03','type','topic','text','Esperar também é obedecer'),
          jsonb_build_object('id','seg-mkt-04','type','text','text','Esperar não é ficar parada: é continuar fiel no pequeno enquanto a resposta não vem.')),
        'text','O silêncio não é ausência. José passou anos na prisão sem entender nada, e Deus estava trabalhando o tempo todo. Esperar também é obedecer. Esperar não é ficar parada: é continuar fiel no pequeno enquanto a resposta não vem.',
        'finalizedAt',((hoje-5)::text||'T23:05:00.000Z'),'durationSeconds',2460,'topics',jsonb_build_array('O silêncio não é ausência','Esperar também é obedecer'),'tags',jsonb_build_array('fé','espera'),'sharedGroupIds','[]'::jsonb,'groupId',null),
      jsonb_build_object('id','sermon-mkt-0002','createdAt',((hoje-19)::text||'T23:00:00.000Z'),'date',(hoje-19)::text,'updatedAt',((hoje-19)::text||'T23:40:00.000Z'),
        'noteType','sermon','title','A sarça que não se consumia','preacher','Mariana Lima','church','Célula de quinta','link','','passages','[]'::jsonb,
        'body', jsonb_build_array(
          jsonb_build_object('id','seg-mkt-11','type','topic','text','Deus chama no meio do comum'),
          jsonb_build_object('id','seg-mkt-12','type','text','text','Moisés estava cuidando de ovelhas, num dia qualquer. Deus não espera o momento perfeito.'),
          jsonb_build_object('id','seg-mkt-13','type','topic','text','Tirar as sandálias'),
          jsonb_build_object('id','seg-mkt-14','type','text','text','Reverência é reconhecer que o lugar onde estou pode ser santo, porque Deus está ali.')),
        'text','Deus chama no meio do comum. Moisés estava cuidando de ovelhas, num dia qualquer. Deus não espera o momento perfeito. Tirar as sandálias. Reverência é reconhecer que o lugar onde estou pode ser santo, porque Deus está ali.',
        'finalizedAt',((hoje-19)::text||'T23:40:00.000Z'),'durationSeconds',1980,'topics',jsonb_build_array('Deus chama no meio do comum','Tirar as sandálias'),'tags',jsonb_build_array('chamado'),'sharedGroupIds','[]'::jsonb,'groupId',null)
    ),
    updated_at = now()
  where user_id = aurora;
end $$;

select array_length(completed_keys,1) capitulos, (select count(*) from jsonb_object_keys(daily_routine)) dias, streak, reading_seconds,
  (select count(*) from public.chapters_read where user_id = '9926f2a3-fd48-4133-9837-d2051b6d4bba') chapters_read,
  (select count(*) from public.session_seconds where user_id = '9926f2a3-fd48-4133-9837-d2051b6d4bba') sessoes
from public.user_data where user_id = '9926f2a3-fd48-4133-9837-d2051b6d4bba';
