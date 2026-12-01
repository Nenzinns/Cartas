/* Teste do SQL do servidor (supabase/*.sql) num Postgres de verdade rodando no Node (PGlite), sem o Supabase.
   Rode com:  npm install --no-save @electric-sql/pglite@0.2.17  e depois  node tests/sql-test.mjs
   Carrega todos os arquivos na ordem do README e testa amigos, desafios, guilda, troca, pacote, fila e ranking. */
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path'; import { fileURLToPath } from 'url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'supabase') + '/';
const db = new PGlite();
await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema auth; create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
create publication supabase_realtime;
`);
const files = (process.argv[2] || 'schema economy catalog cards pvp pvp-server missions pvp-timer pvp-grants dev-content matchmaking ranking social').split(' ');
for (const f of files) {
  try { await db.exec(fs.readFileSync(root + f + '.sql', 'utf8')); console.log('ok', f); }
  catch (e) { console.log('ERRO', f, e.message); process.exit(1); }
}
const as = async u => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']);
const call = async (u, sql, args = []) => { await as(u); try { const r = await db.query(sql, args); return r.rows[0] ? Object.values(r.rows[0])[0] : null; } catch (e) { return { ERR: e.message }; } };

  const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222', C = '33333333-3333-4333-8333-333333333333';
  await db.query(`insert into auth.users values ($1,'a'),($2,'b'),($3,'c')`, [A, B, C]);
  const fails = []; const ok = (name, cond, info) => { if (!cond) fails.push(name + ' ' + JSON.stringify(info)); };
  for (const [u, n] of [[A, 'Ana'], [B, 'Beto'], [C, 'Caio']]) { const r = await call(u, `select public.social_touch($1)`, [n]); ok('touch ' + n, r && r.code, r); }
  const codeB = (await call(B, `select public.social_touch('Beto')`)).code;
  // amigos
  let r = await call(A, `select public.friend_request($1)`, [codeB.replace(/(\d{3})(\d{3})/, '$1-$2-')]); ok('pedido', r.requested, r);
  r = await call(A, `select public.friend_request('000000000')`); ok('codigo errado', r.ERR && /nao_encontrado/.test(r.ERR), r);
  r = await call(B, `select public.friends_list()`); ok('B recebe pedido', r.incoming.length === 1 && r.incoming[0].name === 'Ana', r);
  r = await call(B, `select public.friend_respond($1, true)`, [A]); ok('aceitar', r.ok, r);
  r = await call(A, `select public.friends_list()`); ok('lista A', r.friends.length === 1 && r.friends[0].name === 'Beto' && r.friends[0].online === true, r);
  r = await call(A, `select public.friend_request($1)`, [codeB]); ok('ja amigos', r.ERR && /ja_amigos/.test(r.ERR), r);
  // desafio
  r = await call(A, `select public.friend_challenge($1, 'Ana', '["serpe","serpe"]'::jsonb)`, [B]); ok('desafio', r.code, r);
  r = await call(B, `select public.friends_list()`); ok('B ve desafio', r.challenges.length === 1, r);
  r = await call(C, `select public.friend_challenge($1, 'Caio', '["serpe"]'::jsonb)`, [A]); ok('desafio sem amizade', r.ERR && /nao_e_amigo/.test(r.ERR), r);
  const ch = (await call(B, `select public.friends_list()`)).challenges[0];
  await call(B, `select public.challenge_decline($1)`, [ch.id]); r = await call(B, `select public.friends_list()`); ok('recusar desafio', r.challenges.length === 0, r);
  // guilda
  r = await call(A, `select public.guild_create('Dragões', 'fogo', '#ff0000', false)`); ok('criar guilda', r.name === 'Dragões' && r.role === 'leader', r);
  r = await call(C, `select public.guild_create('dragões', 'agua', '#00ff00', true)`); ok('nome repetido', r.ERR && /nome_em_uso/.test(r.ERR), r);
  const gid = (await call(A, `select public.guild_info()`)).id;
  r = await call(C, `select public.guild_search('drag')`); ok('buscar', r.length === 1 && r[0].members === 1, r);
  r = await call(C, `select public.guild_join($1)`, [gid]); ok('pedido guilda fechada', r.requested, r);
  r = await call(A, `select public.guild_info()`); ok('lider ve pedido', r.requests.length === 1 && r.requests[0].name === 'Caio', r);
  r = await call(A, `select public.guild_respond($1, true)`, [C]); ok('aceitar membro', r.members && r.members.length === 2, r);
  r = await call(C, `select public.guild_post('Olá, guilda!')`); ok('recado', r.posts && r.posts.length === 1 && r.posts[0].mine, r);
  r = await call(C, `select public.guild_kick($1)`, [A]); ok('so lider remove', r.ERR && /so_o_lider/.test(r.ERR), r);
  // missão semanal: vitórias dos membros
  await call(A, `select game.save(game.stat(game.load(auth.uid()), 'wins', 30))`);
  await call(C, `select game.save(game.stat(game.load(auth.uid()), 'wins', 25))`);
  r = await call(C, `select public.guild_info()`); ok('missao soma', r.mission && r.mission.wins === 55 && r.mission.goal === 50, r.mission || r);
  const g0 = (await call(C, `select public.game_state()`)).gold;
  r = await call(C, `select public.guild_claim()`); ok('resgatar', r.gold === 20 && r.state.gold === g0 + 20, r);
  r = await call(C, `select public.guild_claim()`); ok('resgatar 2x', r.ERR && /ja_resgatada/.test(r.ERR), r);
  r = await call(A, `select public.guild_ranking()`); ok('ranking guildas', r.length === 1 && r[0].members === 2 && r[0].mine, r);
  r = await call(A, `select public.guild_transfer($1)`, [C]); ok('passar lideranca', r.role === 'member', r);
  await call(C, `select public.guild_leave()`); r = await call(A, `select public.guild_info()`); ok('lider sai, A vira lider', r.role === 'leader' && r.members.length === 1, r);
  // troca (A e B amigos)
  await db.query(`update public.player set collection = '{"serpe":3,"fenix":1}'::jsonb where user_id = $1`, [A]);
  await db.query(`update public.player set collection = '{"lich":2,"javali":4,"gladiador":2}'::jsonb where user_id = $1`, [B]);
  const rar = Object.fromEntries((await db.query(`select id, rarity from public.cards where id in ('serpe','lich','javali','fenix','gladiador')`)).rows.map(x => [x.id, x.rarity]));
  console.log('raridades', JSON.stringify(rar));
  const same = ['lich', 'javali', 'gladiador'].find(k => rar[k] === rar.serpe), diff = ['lich', 'javali', 'gladiador'].find(k => rar[k] !== rar.serpe);
  r = await call(A, `select public.trade_cards($1)`, [B]); ok('repetidas', r.mine.length === 1 && r.theirs.length === 3 && r.left === 3, r);
  if (diff) { r = await call(A, `select public.trade_offer($1, 'serpe', $2)`, [B, diff]); ok('raridade diferente recusada', r.ERR && /raridade/.test(r.ERR), r); }
  r = await call(A, `select public.trade_offer($1, 'fenix', $2)`, [B, same || 'lich']); ok('sem repetida', r.ERR, r);
  if (same) {
    r = await call(A, `select public.trade_offer($1, 'serpe', $2)`, [B, same]); ok('oferta', r.id, r);
    const l = await call(B, `select public.trade_list()`); ok('B ve oferta', l.incoming.length === 1, l);
    r = await call(B, `select public.trade_respond($1, true)`, [l.incoming[0].id]); ok('aceitar troca', r.ok && r.got === 'serpe', r);
    const ca = (await db.query(`select collection from public.player where user_id = $1`, [A])).rows[0].collection;
    const cb = (await db.query(`select collection from public.player where user_id = $1`, [B])).rows[0].collection;
    ok('cartas trocadas', ca.serpe === 2 && ca[same] === 1 && cb.serpe === 1, { ca, cb });
    const l2 = await call(A, `select public.trade_list()`); ok('historico', l2.recent.length === 1 && l2.left === 2, l2);
  } else console.log('sem carta de mesma raridade para testar a troca');
  r = await call(C, `select public.trade_cards($1)`, [A]); ok('troca sem amizade (C saiu da guilda)', r.ERR && /nao_e_amigo/.test(r.ERR), r);
  await call(A, `select public.friend_remove($1)`, [B]); r = await call(B, `select public.friends_list()`); ok('remover', r.friends.length === 0, r);
  // fluxos anteriores continuam funcionando
  r = await call(A, `select public.open_pack('dragao')`); ok('abrir pacote', r.ids && r.ids.length === 5, r);
  r = await call(B, `select public.pvp_queue('Beto', '["serpe"]'::jsonb)`); const r2 = await call(A, `select public.pvp_queue('Ana', '["serpe"]'::jsonb)`);
  ok('fila', r.matched === false && r2.matched === true, [r, r2]);
  await db.query(`update public.matches set status = 'over', winner = 'op' where id = $1`, [r2.id]);
  const pr = await call(null, `select public.pvp_reward($1)`, [r2.id]); ok('pontos', pr.points === 16, pr);
  r = await call(A, `select public.ranking()`); ok('ranking', r.top.length === 2 && r.top[0].name === 'Ana', r);
  console.log(fails.length ? 'FALHAS:\n' + fails.join('\n') : 'TUDO OK');
if (fails.length) process.exit(1);
