-- EXP por nível crescente (dezembro de 2026). Rode depois do ranking-premios-2026-12.sql.
-- Aba Economia: levelExp = EXP para subir do nível 1; levelGrow = % a mais em cada nível seguinte (padrão 25).
-- Nível lv pede round(levelExp × (1 + levelGrow/100)^(lv − 1)) — igual a levelExp() em js/data.js.
-- Os níveis e o EXP que os jogadores já têm ficam como estão.
create or replace function game.level_need(lv int) returns int
language sql stable as $$
  select greatest(1, round(greatest(1, game.econ('levelExp', 100))
         * power(1 + greatest(0, game.econ('levelGrow', 25)) / 100.0, greatest(0, coalesce(lv, 1) - 1)))::int)
$$;
create or replace function game.add_exp(p public.player, n int) returns public.player
language plpgsql as $$
begin
  p.exp := p.exp + n;
  while p.exp >= game.level_need(p.level) loop p.exp := p.exp - game.level_need(p.level); p.level := p.level + 1; end loop;
  return p;
end $$;
select lv, game.level_need(lv) from generate_series(1, 6) lv;
