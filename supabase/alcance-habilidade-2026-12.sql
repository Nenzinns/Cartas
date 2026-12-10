-- Alcance por habilidade (cartas/regras-de-balanceamento.md, seção 4): o alcance sai da carta (def.range) e vai para
-- cada habilidade (def.abil[i].range). Cada habilidade sem alcance próprio fica com o alcance que a carta tinha
-- (o que não é 'melee' nem 'mid' conta como 'ranged', como no jogo); depois def.range é apagado.
-- A Vida não muda: hoje todas as habilidades de uma carta têm o mesmo alcance, e só a mais cara é cobrada,
-- então o custo continua o mesmo (alcance + habilidade mais cara).
-- O texto da carta (look.rulesText) não precisa mudar aqui: o jogo e o servidor geram ele de novo ao abrir a carta.
-- Pode rodar de novo sem efeito (só mexe nas cartas que ainda têm def.range).
-- Para desfazer: update public.cards c set def = b.def, updated_at = now() from public.cards_backup_alcance_habilidade_2026_12 b where b.id = c.id;
create table if not exists public.cards_backup_alcance_habilidade_2026_12 as select * from public.cards;
alter table public.cards_backup_alcance_habilidade_2026_12 enable row level security;
update public.cards c
   set def = (c.def - 'range') || case when jsonb_typeof(c.def->'abil') = 'array' then jsonb_build_object('abil', coalesce((
         select jsonb_agg(case when x.a->>'range' in ('melee', 'mid', 'ranged') then x.a
                               else x.a || jsonb_build_object('range', case when c.def->>'range' in ('melee', 'mid') then c.def->>'range' else 'ranged' end) end
                          order by x.ord)
           from jsonb_array_elements(c.def->'abil') with ordinality as x(a, ord)), '[]'::jsonb))
       else '{}'::jsonb end,
       updated_at = now()
 where c.def ? 'range';
-- conferência: alcance de cada habilidade, antes (da carta) e agora
select c.id, b.def->>'range' as alcance_da_carta_antes,
       (select string_agg(coalesce(a->>'name', '?') || ': ' || coalesce(a->>'range', '—'), ' · ') from jsonb_array_elements(case when jsonb_typeof(c.def->'abil') = 'array' then c.def->'abil' else '[]'::jsonb end) a) as alcance_das_habilidades,
       c.def ? 'range' as ainda_tem_range_na_carta
  from public.cards c join public.cards_backup_alcance_habilidade_2026_12 b using (id)
 where b.def ? 'range'
 order by c.id;
