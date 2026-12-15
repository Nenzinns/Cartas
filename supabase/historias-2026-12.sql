-- Cartas de História (dezembro de 2026): publish_card passa a aceitar o tipo 'historia'.
-- Rode uma vez no SQL Editor do Supabase. É a mesma função de supabase/cards.sql.
create or replace function public.publish_card(p_id text, p_kind text, p_rarity int, p_pack text, p_def jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare t timestamptz := now();
begin
  if not public.is_dev() then raise exception 'sem_permissao'; end if;
  -- carta criada no Editor (u_…) ou uma que já existe no catálogo (as originais também podem ser editadas)
  if p_id is null or (p_id !~ '^u_[a-z0-9]{4,40}$' and not exists (select 1 from public.cards where id = p_id)) then raise exception 'id_invalido'; end if;
  if p_kind not in ('criatura', 'item', 'terreno', 'historia') or p_rarity not between 1 and 4 then raise exception 'carta_invalida'; end if;
  if p_def is null or length(p_def::text) > 200000 then raise exception 'carta_grande_demais'; end if;
  insert into public.cards (id, rarity, pack, kind, def, active, updated_at, author)
  values (p_id, p_rarity, coalesce(nullif(p_pack, ''), 'todos'), p_kind, p_def, true, t, auth.uid())
  on conflict (id) do update set rarity = excluded.rarity, pack = excluded.pack, kind = excluded.kind,
    def = excluded.def, updated_at = t, author = excluded.author;
  return jsonb_build_object('id', p_id, 'updated_at', t);
end $$;

-- conferir: deve mostrar 'historia' no texto da função
select position('historia' in pg_get_functiondef('public.publish_card(text,text,int,text,jsonb)'::regprocedure)) > 0 as aceita_historia;
