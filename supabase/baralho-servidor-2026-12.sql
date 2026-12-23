-- O servidor confere o baralho em toda partida online (Fila, código e desafio). Rode por último, uma vez, no SQL Editor
-- do Supabase. Pode rodar de novo.
-- As regras são as do jogo (js/app.js, deckProblem) com os números da Economia: mínimo e máximo de cartas, cópias de cada
-- carta e pelo menos 1 personagem. E o que só o servidor sabe com certeza: se o jogador tem as cartas.
-- Fica num gatilho da tabela de partidas, então vale para qualquer entrada. O baralho dos bots não passa por aqui.

create or replace function game.check_deck(u uuid, d jsonb) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  n int; lo int := least(40, greatest(1, coalesce(nullif(game.econ('deckMin', 20), 0), 20)));
  hi int := least(40, greatest(lo, coalesce(nullif(game.econ('deckMax', 20), 0), 20)));
  mx int := greatest(1, coalesce(nullif(game.econ('copiesMax', 3), 0), 3));
  col jsonb; bad text;
begin
  if d is null or jsonb_typeof(d) <> 'array' then raise exception 'baralho_invalido'; end if;
  n := jsonb_array_length(d);
  if n < lo or n > hi then raise exception 'baralho_tamanho:%:%', lo, hi; end if;
  if exists (select 1 from jsonb_array_elements_text(d) x(id) where not exists (select 1 from public.cards c where c.id = x.id)) then
    raise exception 'baralho_desconhecida';
  end if;
  if not exists (select 1 from jsonb_array_elements_text(d) x(id) join public.cards c on c.id = x.id where c.kind = 'criatura') then
    raise exception 'baralho_sem_personagem';
  end if;
  select x.id into bad from jsonb_array_elements_text(d) x(id) group by x.id having count(*) > mx order by x.id limit 1;
  if bad is not null then raise exception 'baralho_copias:%:%', mx, bad; end if;
  select coalesce(p.collection, '{}'::jsonb) into col from public.player p where p.user_id = u;
  select x.id into bad from jsonb_array_elements_text(d) x(id)
    group by x.id having count(*) > coalesce((col->>x.id)::int, 0) order by x.id limit 1;
  if bad is not null then raise exception 'baralho_nao_tem:%', bad; end if;
end $$;

create or replace function game.match_deck() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' or new.p1_deck is distinct from old.p1_deck or new.p1 is distinct from old.p1 then
    if new.p1 is not null then perform game.check_deck(new.p1, new.p1_deck); end if;
  end if;
  -- sem p2: ninguém entrou ainda ou é um bot
  if new.p2 is not null and (tg_op = 'INSERT' or new.p2_deck is distinct from old.p2_deck or new.p2 is distinct from old.p2) then
    perform game.check_deck(new.p2, new.p2_deck);
  end if;
  return new;
end $$;
revoke all on function game.check_deck(uuid, jsonb), game.match_deck() from public, anon, authenticated;

drop trigger if exists match_deck on public.matches;
create trigger match_deck before insert or update of p1, p2, p1_deck, p2_deck on public.matches
  for each row execute function game.match_deck();
