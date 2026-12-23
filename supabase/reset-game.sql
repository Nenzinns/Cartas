-- =========================================================
-- Open TCG — RECOMEÇAR O JOGO (apaga cartas, pacotes e o progresso de TODAS as contas)
-- Rode no SQL Editor só quando quiser zerar tudo para configurar o jogo do começo. NÃO DÁ PARA DESFAZER.
-- Ficam: as contas (login, e-mail, senha), a Família e os controles parentais, quem é desenvolvedor,
--   o nome e a foto de cada jogador, amigos e guildas, oponentes, missões, economia e cenários.
-- Saem: todas as cartas (publicadas e do catálogo), os pacotes publicados, a coleção inicial, e de cada conta:
--   coleção, essências, EXP, nível, energias, missões resgatadas, Progressão, ranking, baralhos, partidas,
--   trocas e anúncios da Comunidade.
-- As artes das cartas (Storage → card-art) se apagam pelo painel do Supabase (Storage não aceita apagar por SQL).
-- =========================================================
begin;

-- cartas e pacotes
delete from public.cards;
insert into public.content (key, value, updated_at) values ('packs', '[]'::jsonb, now())
on conflict (key) do update set value = '[]'::jsonb, updated_at = now();
insert into public.config (key, value) values ('starter_collection', '{}'::jsonb)
on conflict (key) do update set value = excluded.value;

-- partidas, trocas e Comunidade
delete from public.matches;
delete from public.trades;
delete from public.market;

-- progresso de cada conta (economia no servidor)
update public.player set
  gold = default, exp = default, level = default, stamina = default, stamina_ts = now(),
  wonder = default, wonder_ids = null, wonder_ts = now(), stats = default, claimed = default, progress = default,
  gift_day = null, collection = '{}'::jsonb, pstats = default, battle_opp = null, battle_started = null,
  rating = default, rank_w = default, rank_l = default, updated_at = now();

-- save da nuvem: fica só o nome e a foto (baralhos, cartas do Editor e o resto voltam ao começo)
update public.saves set data = jsonb_strip_nulls(jsonb_build_object('name', data -> 'name', 'avatar', data -> 'avatar')), updated_at = now();

commit;

select (select count(*) from public.cards) as cartas, (select value from public.content where key = 'packs') as pacotes,
  (select count(*) from public.player where collection <> '{}'::jsonb or gold <> 24 or level <> 1) as contas_com_progresso,
  (select count(*) from public.player) as contas_zeradas, (select count(*) from public.matches) as partidas;
