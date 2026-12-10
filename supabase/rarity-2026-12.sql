-- Raridade pelo número de habilidades (regras em cartas/regras-de-balanceamento.md):
-- Bronze 1 · Prata 1 ou 2 · Ouro 2 ou 3 · Colorido 3. As Bronze com 2 habilidades viram Prata e as com 3 viram Ouro;
-- a Vida de cada uma é a da regra (só a habilidade mais cara desconta Vida). Lich e Gigante só mudam a Vida.
-- Para desfazer: update public.cards c set rarity = b.rarity, def = b.def, updated_at = now() from public.cards_backup_rarity_2026_12 b where b.id = c.id;
create table if not exists public.cards_backup_rarity_2026_12 as select * from public.cards;
alter table public.cards_backup_rarity_2026_12 enable row level security;
do $do$ declare r record; n int := 0; begin
  for r in select * from jsonb_to_recordset($rar$[{"id":"u_ciclope","r":2,"hp":28,"rt":"diamond-silver"},{"id":"u_paladinorunico","r":2,"hp":41,"rt":"diamond-silver"},{"id":"u_gigante","r":3,"hp":35,"rt":"pentagon-gold"},{"id":"u_ent0","r":2,"hp":34,"rt":"diamond-silver"},{"id":"u_lich","r":1,"hp":18,"rt":"triangle-bronze"},{"id":"u_cavaleirodamorte","r":2,"hp":33,"rt":"diamond-silver"},{"id":"u_oraculo","r":2,"hp":30,"rt":"diamond-silver"},{"id":"u_gnomodasrochas","r":2,"hp":32,"rt":"diamond-silver"},{"id":"u_feiticeiradovazio","r":2,"hp":38,"rt":"diamond-silver"},{"id":"u_relojoeiroarcano","r":2,"hp":38,"rt":"diamond-silver"},{"id":"u_sucubo","r":2,"hp":38,"rt":"diamond-silver"},{"id":"u_banshee","r":2,"hp":26,"rt":"diamond-silver"},{"id":"u_behemoth","r":2,"hp":44,"rt":"diamond-silver"},{"id":"u_gigantegentil","r":2,"hp":29,"rt":"diamond-silver"},{"id":"u_kraken","r":2,"hp":24,"rt":"diamond-silver"},{"id":"u_centauro","r":2,"hp":14,"rt":"diamond-silver"},{"id":"u_elementaldatempestade","r":2,"hp":32,"rt":"diamond-silver"},{"id":"u_monge","r":2,"hp":28,"rt":"diamond-silver"},{"id":"u_bardo","r":2,"hp":31,"rt":"diamond-silver"},{"id":"u_escorpiaogigante","r":2,"hp":38,"rt":"diamond-silver"},{"id":"u_djinn","r":3,"hp":37,"rt":"pentagon-gold"},{"id":"u_alquimistalouco","r":3,"hp":36,"rt":"pentagon-gold"},{"id":"u_sacerdotesombrio","r":2,"hp":22,"rt":"diamond-silver"},{"id":"u_coruja","r":2,"hp":38,"rt":"diamond-silver"},{"id":"u_kitsune","r":3,"hp":39,"rt":"pentagon-gold"}]$rar$::jsonb) as x(id text, r int, hp int, rt text)
  loop
    update public.cards set rarity = r.r, updated_at = now(),
      def = jsonb_set(jsonb_set(jsonb_set(def, '{rarity}', to_jsonb(r.r)), '{look,hp}', to_jsonb(r.hp)), '{look,rarityType}', to_jsonb(r.rt))
    where id = r.id;
    if not found then raise exception 'carta % não encontrada', r.id; end if;
    n := n + 1;
  end loop;
  raise notice 'atualizadas: %', n;
end $do$;
select count(*) as atualizadas from public.cards where updated_at > now() - interval '2 minutes';
