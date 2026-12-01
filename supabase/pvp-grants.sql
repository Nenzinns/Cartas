-- Open TCG — acesso da função pvp-move às tabelas das partidas.
-- A função usa a chave de serviço (service_role); neste banco essa chave não tinha permissão nas tabelas,
-- e toda jogada online era recusada ("permission denied for table matches"). Rode uma vez no SQL Editor.
grant usage on schema public to service_role;
grant select, insert, update, delete on public.matches, public.match_moves to service_role;
grant select on public.cards to service_role;
