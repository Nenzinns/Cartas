-- Atributos de Elemento, Raça e Classe (dezembro de 2026): save_content passa a aceitar o conteúdo 'traits' (um objeto),
-- publicado pela aba Atributos da Área do desenvolvedor. Lê a função que está no servidor e só acrescenta 'traits'
-- às listas de chaves, para não desfazer mudanças feitas por outros arquivos (dev-content.sql, missions-more.sql).
do $$
declare d text;
begin
  d := pg_get_functiondef('public.save_content(text,jsonb)'::regprocedure);
  if position('traits' in d) = 0 then
    d := replace(d, $q$'arenas', 'map')$q$, $q$'arenas', 'map', 'traits')$q$);
    d := replace(d, $q$('economy', 'map')$q$, $q$('economy', 'map', 'traits')$q$);
    execute d;
  end if;
end $$;

-- conferir: as duas listas devem citar 'traits'
select (length(d) - length(replace(d, 'traits', ''))) / length('traits') as vezes_traits
from (select pg_get_functiondef('public.save_content(text,jsonb)'::regprocedure) d) x;
