-- 0120 — Placar do desafio de livros conferido pelo banco (2026-12-20).
--
-- O progresso de cada pessoa num desafio de livros (reading_challenge_progress
-- .completed_keys) é gravado pelo aparelho, e a RLS só garantia que cada um
-- mexe na própria linha. Dava para gravar qualquer coisa ali: capítulo de
-- livro que não é do desafio, capítulo que não existe, ou mudar o placar de
-- um desafio já encerrado.
--
-- Agora um gatilho confere toda gravação:
--   - só fica capítulo de livro do desafio, com número que existe no livro
--     (bible_chapter_count), sem repetição;
--   - com o desafio encerrado (prazo vencido ou concluído pelo moderador), a
--     lista não muda mais;
--   - ninguém troca a linha de dono nem de desafio.
-- A leitura continua sendo declarada pela pessoa (como em todo o app); o que
-- acaba é o placar com dado impossível.
--
-- Por que gatilho, e não fechar a tabela e deixar só a função
-- add_challenge_progress (0118): o app de iPhone já instalado grava direto
-- na tabela, e continuaria sem contar o desafio até ser atualizado.
--
-- Para o app: nada muda. Sem a 0120 tudo funciona como antes.
--
-- Como rodar: cole no SQL Editor do Supabase. Idempotente.

-- ── 1) Quantos capítulos cada livro tem ─────────────────────────────────
-- A mesma conta do app (computeBookChapterCounts sobre o plano padrão);
-- scripts/test-placar-conferido.mjs confere que as duas batem.
create or replace function public.bible_chapter_count(p_book text)
returns integer
language sql
immutable
set search_path = public
as $$
  select t.n from (values
    ('Gênesis', 50),
    ('Êxodo', 40),
    ('Levítico', 27),
    ('Números', 36),
    ('Deuteronômio', 34),
    ('Josué', 24),
    ('Juízes', 21),
    ('Rute', 4),
    ('1 Samuel', 31),
    ('2 Samuel', 24),
    ('1 Reis', 22),
    ('2 Reis', 25),
    ('1 Crônicas', 29),
    ('2 Crônicas', 36),
    ('Esdras', 10),
    ('Neemias', 13),
    ('Ester', 10),
    ('Jó', 42),
    ('Salmos', 150),
    ('Provérbios', 31),
    ('Eclesiastes', 12),
    ('Cântico dos Cânticos', 8),
    ('Isaías', 66),
    ('Jeremias', 52),
    ('Lamentações', 5),
    ('Ezequiel', 48),
    ('Daniel', 12),
    ('Oseias', 14),
    ('Joel', 3),
    ('Amós', 9),
    ('Obadias', 1),
    ('Jonas', 4),
    ('Miquéias', 7),
    ('Naum', 3),
    ('Habacuque', 3),
    ('Sofonias', 3),
    ('Ageu', 2),
    ('Zacarias', 14),
    ('Malaquias', 4),
    ('Mateus', 28),
    ('Marcos', 16),
    ('Lucas', 24),
    ('João', 21),
    ('Atos', 28),
    ('Romanos', 16),
    ('1 Coríntios', 16),
    ('2 Coríntios', 13),
    ('Gálatas', 6),
    ('Efésios', 6),
    ('Filipenses', 4),
    ('Colossenses', 4),
    ('1 Tessalonicenses', 5),
    ('2 Tessalonicenses', 3),
    ('1 Timóteo', 6),
    ('2 Timóteo', 4),
    ('Tito', 3),
    ('Filemon', 1),
    ('Hebreus', 13),
    ('Tiago', 5),
    ('1 Pedro', 5),
    ('2 Pedro', 3),
    ('1 João', 5),
    ('2 João', 1),
    ('3 João', 1),
    ('Judas', 1),
    ('Apocalipse', 22)
  ) as t(book, n)
  where t.book = p_book;
$$;

revoke all on function public.bible_chapter_count(text) from public, anon;
grant execute on function public.bible_chapter_count(text) to authenticated, service_role;

-- ── 2) O gatilho que confere o progresso ────────────────────────────────
create or replace function public.check_challenge_progress()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_books text[];
  v_active boolean;
begin
  if tg_op = 'UPDATE' then
    -- A linha é de uma pessoa num desafio: isso não muda.
    new.challenge_id := old.challenge_id;
    new.user_id := old.user_id;
    new.joined_at := old.joined_at;
    if new.completed_keys is not distinct from old.completed_keys then
      return new;
    end if;
  end if;

  select c.books, (c.completed_at is null and c.ends_at > now())
    into v_books, v_active
    from public.reading_challenges c
    where c.id = new.challenge_id;

  -- Desafio encerrado: o placar fica como terminou.
  if not coalesce(v_active, false) then
    new.completed_keys := case when tg_op = 'UPDATE' then old.completed_keys else '{}'::text[] end;
    return new;
  end if;

  select coalesce(array_agg(k order by k), '{}'::text[])
    into new.completed_keys
    from (
      select distinct k
      from unnest(coalesce(new.completed_keys, '{}'::text[])) as k
      where k ~ '^.+:[1-9][0-9]{0,2}$'
        and regexp_replace(k, ':[0-9]+$', '') = any (v_books)
        and substring(k from ':([0-9]+)$')::integer <= coalesce(public.bible_chapter_count(regexp_replace(k, ':[0-9]+$', '')), 0)
    ) validos;
  return new;
end;
$$;

-- Função de gatilho: ninguém chama direto.
revoke all on function public.check_challenge_progress() from public, anon, authenticated;

drop trigger if exists check_challenge_progress on public.reading_challenge_progress;
create trigger check_challenge_progress
  before insert or update on public.reading_challenge_progress
  for each row execute function public.check_challenge_progress();
