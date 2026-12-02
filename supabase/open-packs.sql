-- =========================================================
-- Open TCG — abrir vários pacotes de uma vez (até 10)
-- Rode no SQL Editor depois do dev-content.sql. Pode rodar de novo sem problema.
-- Usa a energia de pacote primeiro e depois as moedas (preço de cada pacote), abrindo um pacote por vez.
-- =========================================================
-- abrir vários pacotes de uma vez (até 10): usa a energia primeiro e depois as moedas, pacote a pacote
create or replace function public.open_packs(p_pack text, p_n int) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.player; pk jsonb; price int; n int := least(10, greatest(1, coalesce(p_n, 1))); ids jsonb := '[]'::jsonb; r jsonb;
  ne int := 0; ng int := 0;
begin
  p := game.load(auth.uid());
  pk := game.item('packs', p_pack);
  price := greatest(0, coalesce((pk->>'price')::int, game.econ('packGold', 12)));
  if price > 0 and p.stamina + p.gold / price < n then raise exception 'sem_energia'; end if;
  perform game.save(p);
  for i in 1..n loop
    r := public.open_pack(p_pack);
    ids := ids || (r->'ids');
    if r->>'msg' like 'Energia%' then ne := ne + 1; else ng := ng + price; end if;
  end loop;
  return jsonb_build_object('ids', ids, 'state', r->'state', 'msg',
    n || ' pacotes abertos' || case when ne > 0 then ' · ' || ne || ' energia' || case when ne > 1 then 's' else '' end else '' end
      || case when ng > 0 then ' · ' || ng || ' moedas' else '' end);
end $$;
revoke all on function public.open_packs(text, int) from public, anon;
grant execute on function public.open_packs(text, int) to authenticated;
