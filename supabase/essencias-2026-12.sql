-- Essências (dezembro de 2026): a moeda do jogo mudou de nome. Troca "moedas" por "essências" no texto das funções
-- (a mensagem de abrir pacotes). Saldo, preços, a coluna gold e o código de erro sem_moedas continuam iguais.
-- Rode uma vez no SQL Editor do Supabase. Pode rodar de novo sem problema.
do $do$
declare f record;
begin
  for f in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'game') and p.prokind = 'f' and p.prosrc ~ '[^_]moedas' loop
    execute regexp_replace(pg_get_functiondef(f.oid), '([^_])moedas( de ouro)?', '\1essências', 'g');
  end loop;
end $do$;
