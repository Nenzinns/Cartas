/* Teste do SQL do servidor (supabase/*.sql) num Postgres de verdade rodando no Node (PGlite), sem o Supabase.
   Rode com:  npm install --no-save @electric-sql/pglite@0.2.17  e depois  node tests/sql-test.mjs
   Carrega todos os arquivos na ordem do README e testa amigos, desafios, guilda, troca, pacote, fila e ranking. */
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path'; import { fileURLToPath } from 'url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'supabase') + '/';
// o catálogo do jogo não tem cartas: os testes usam o catálogo de teste (tests/test-catalog.sql, gerado junto)
const sqlFile = f => f === 'catalog' ? path.join(root, '..', 'tests', 'test-catalog.sql') : root + f + '.sql';
const db = new PGlite();
await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema auth; create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
create publication supabase_realtime;
`);
const files = (process.argv[2] || 'schema economy catalog cards pvp pvp-server missions pvp-timer pvp-grants dev-content matchmaking ranking social open-packs wonder missions-more').split(' ');
for (const f of files) {
  try { await db.exec(fs.readFileSync(sqlFile(f), 'utf8')); console.log('ok', f); }
  catch (e) { console.log('ERRO', f, e.message); process.exit(1); }
}
const as = async u => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']);
const call = async (u, sql, args = []) => { await as(u); try { const r = await db.query(sql, args); return r.rows[0] ? Object.values(r.rows[0])[0] : null; } catch (e) { return { ERR: e.message }; } };

  const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222', C = '33333333-3333-4333-8333-333333333333';
  await db.query(`insert into auth.users values ($1,'a'),($2,'b'),($3,'c')`, [A, B, C]);
  const fails = []; const ok = (name, cond, info) => { if (!cond) fails.push(name + ' ' + JSON.stringify(info)); };
  for (const [u, n] of [[A, 'Ana'], [B, 'Beto'], [C, 'Caio']]) { const r = await call(u, `select public.social_touch($1)`, [n]); ok('touch ' + n, r && r.code, r); }
  const codeB = (await call(B, `select public.social_touch('Beto')`)).code;
  // cartas: só desenvolvedor publica; dá para editar as originais, mas não inventar códigos
  const pub = (u, id) => call(u, `select public.publish_card($1, 'criatura', 3, 'todos', '{"look":{}}'::jsonb)`, [id]);
  let pc = await pub(B, 'brasinho'); ok('publicar sem permissão', pc.ERR && /sem_permissao/.test(pc.ERR), pc);
  await db.query(`insert into public.devs (user_id) values ($1)`, [A]);
  pc = await pub(A, 'brasinho'); ok('editar carta original', pc.id === 'brasinho', pc);
  pc = await pub(A, 'u_teste123'); ok('publicar carta nova', pc.id === 'u_teste123', pc);
  pc = await pub(A, 'inventada'); ok('código inventado', pc.ERR && /id_invalido/.test(pc.ERR), pc);
  await db.exec(fs.readFileSync(sqlFile('catalog'), 'utf8'));
  pc = (await db.query(`select rarity, def is not null as d from public.cards where id = 'brasinho'`)).rows[0]; ok('catálogo não desfaz a edição', pc.rarity === 3 && pc.d, pc);
  await db.exec(`delete from public.devs; delete from public.cards where id = 'u_teste123'; update public.cards set def = null where id = 'brasinho'`);
  await db.exec(fs.readFileSync(sqlFile('catalog'), 'utf8'));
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
  r = await call(C, `select public.friend_challenge($1, 'Caio', '["serpe"]'::jsonb)`, [A]); ok('desafio sem amizade', r.code, r);
  r = await call(A, `select public.friends_list()`); ok('A vê o desafio de quem não é amigo', r.challenges.length === 1 && r.challenges[0].from.name === 'Caio', r);
  await call(A, `select public.challenge_decline($1)`, [r.challenges[0].id]);
  r = await call(A, `select public.friend_challenge($1, 'Ana', '["serpe"]'::jsonb)`, [A]); ok('desafiar a si mesmo', r.ERR && /voce_mesmo/.test(r.ERR), r);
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
  r = await call(A, `select public.trade_cards($1)`, [B]); ok('repetidas', r.mine.length === 1 && r.theirs.length === 3, r);
  if (diff) { r = await call(A, `select public.trade_offer($1, 'serpe', $2)`, [B, diff]); ok('raridade diferente recusada', r.ERR && /raridade/.test(r.ERR), r); }
  r = await call(A, `select public.trade_offer($1, 'fenix', $2)`, [B, same || 'lich']); ok('sem repetida', r.ERR, r);
  if (same) {
    r = await call(A, `select public.trade_offer($1, 'serpe', $2)`, [B, same]); ok('oferta', r.id, r);
    const l = await call(B, `select public.trade_list()`); ok('B ve oferta', l.incoming.length === 1, l);
    r = await call(B, `select public.trade_respond($1, true)`, [l.incoming[0].id]); ok('aceitar troca', r.ok && r.got === 'serpe', r);
    const ca = (await db.query(`select collection from public.player where user_id = $1`, [A])).rows[0].collection;
    const cb = (await db.query(`select collection from public.player where user_id = $1`, [B])).rows[0].collection;
    ok('cartas trocadas', ca.serpe === 2 && ca[same] === 1 && cb.serpe === 1, { ca, cb });
    const l2 = await call(A, `select public.trade_list()`); ok('historico', l2.recent.length === 1, l2);
  } else console.log('sem carta de mesma raridade para testar a troca');
  r = await call(C, `select public.trade_cards($1)`, [A]); ok('troca sem amizade (C saiu da guilda)', r.mine && r.theirs, r);
  if (same) {   // troca completa entre quem não é amigo nem da mesma guilda (depois volta as coleções)
    const old = (await db.query(`select user_id, collection from public.player`)).rows;
    await db.query(`update public.player set collection = jsonb_build_object($2::text, 2) where user_id = $1`, [C, same]);
    r = await call(C, `select public.trade_offer($1, $2, 'serpe')`, [A, same]); ok('oferta sem amizade', r.id, r);
    r = await call(A, `select public.trade_respond($1, true)`, [r.id]); ok('aceitar sem amizade', r.ok && r.got === same, r);
    for (const x of old) await db.query(`update public.player set collection = $2 where user_id = $1`, [x.user_id, x.collection]);
    await db.query(`delete from public.trades where from_id = $1`, [C]);
  }
  r = await call(C, `select public.trade_cards(gen_random_uuid())`); ok('troca com quem não existe', r.ERR && /nao_encontrado/.test(r.ERR), r);
  r = await call(null, `select public.trade_cards($1)`, [A]); ok('troca sem entrar', r.ERR && /precisa_entrar/.test(r.ERR), r);
  await call(A, `select public.friend_remove($1)`, [B]); r = await call(B, `select public.friends_list()`); ok('remover', r.friends.length === 0, r);
  // fluxos anteriores continuam funcionando
  r = await call(A, `select public.open_pack('dragao')`); ok('abrir pacote', r.ids && r.ids.length === 5, r);
  r = await call(B, `select public.pvp_queue('Beto', '["serpe"]'::jsonb)`); const r2 = await call(A, `select public.pvp_queue('Ana', '["serpe"]'::jsonb)`);
  ok('fila', r.matched === false && r2.matched === true, [r, r2]);
  await db.query(`update public.matches set status = 'over', winner = 'op' where id = $1`, [r2.id]);
  const pr = await call(null, `select public.pvp_reward($1)`, [r2.id]); ok('pontos', pr.points === 16, pr);
  r = await call(A, `select public.ranking()`); ok('ranking', r.top.length === 2 && r.top[0].name === 'Ana', r);
  // ---------- perfil, ícone da guilda e mural com comentários ----------
  const img = 'data:image/jpeg;base64,' + 'A'.repeat(400);
  r = await call(B, `select public.social_avatar($1, $2)`, [img, img]); ok('foto do perfil', r.ok, r);
  r = await call(B, `select public.social_avatar('3', null)`); ok('desenho do perfil', r.ok, r);
  r = await call(B, `select public.social_avatar('<script>', 'x')`); ok('foto invalida', r.ERR && /imagem_invalida/.test(r.ERR), r);
  await db.query(`update public.player set collection = '{"lich":1,"serpe":5,"javali":2,"fenix":1}'::jsonb where user_id = $1`, [B]);
  r = await call(A, `select public.player_profile($1)`, [B]);
  ok('perfil', r.name === 'Beto' && r.avatar_full === '3' && r.avatar === '3' && r.rel === 'none' && r.highlights.length === 3 && ['lich', 'fenix'].includes(r.highlights[0]), r);
  // guilda nova com A líder e B membro
  await call(A, `select public.guild_settings(true, null, null, null)`);
  r = await call(B, `select public.guild_join($1)`, [gid]); ok('B entra', r.joined, r);
  r = await call(A, `select public.player_profile($1)`, [B]); ok('perfil membro', r.close && r.role === 'member', r);
  r = await call(A, `select public.guild_settings(null, null, null, $1)`, [img]); ok('icone', r.icon === img, r);
  r = await call(B, `select public.guild_settings(null, null, null, '')`); ok('icone so lider', r.ERR && /so_o_lider/.test(r.ERR), r);
  r = await call(A, `select public.guild_post('Primeiro recado')`); const post = r.posts.find(x => x.body === 'Primeiro recado');
  r = await call(B, `select public.guild_post('Um comentário', $1)`, [post.id]); const com = r.posts.find(x => x.body === 'Um comentário');
  ok('comentario', com && com.parent === post.id && com.root === post.id, com);
  r = await call(A, `select public.guild_post('Uma resposta', $1)`, [com.id]); const rep1 = r.posts.find(x => x.body === 'Uma resposta');
  ok('resposta', rep1 && rep1.parent === com.id && rep1.root === post.id, rep1);
  r = await call(B, `select public.guild_post('Resposta da resposta', $1)`, [rep1.id]); const rep2 = r.posts.find(x => x.body === 'Resposta da resposta');
  ok('resposta da resposta fica no comentario', rep2 && rep2.parent === com.id, rep2);
  await call(A, `select public.guild_react($1, 1)`, [post.id]);
  r = await call(B, `select public.guild_react($1, -1)`, [post.id]); let pp = r.posts.find(x => x.id === post.id);
  ok('reacoes', pp.up === 1 && pp.down === 1 && pp.my === -1, pp);
  r = await call(B, `select public.guild_react($1, 0)`, [post.id]); pp = r.posts.find(x => x.id === post.id); ok('tirar reacao', pp.down === 0 && pp.my === 0, pp);
  r = await call(B, `select public.guild_react($1, 2)`, [post.id]); pp = r.posts.find(x => x.id === post.id); ok('amei', pp.love === 1 && pp.my === 2 && pp.up === 1, pp);
  r = await call(B, `select public.guild_react($1, 3)`, [post.id]); ok('reacao invalida', r.ERR, r);
  r = await call(B, `select public.guild_post_delete($1)`, [post.id]); ok('membro nao apaga recado dos outros', r.ERR, r);
  r = await call(A, `select public.guild_post_delete($1)`, [post.id]); ok('apagar leva os comentarios', !r.posts.some(x => x.root === post.id), r.posts);
  // ---------- comunidade: vender e trocar ----------
  await db.query(`update public.player set collection = '{"serpe":3,"gladiador":1}'::jsonb, gold = 50 where user_id = $1`, [A]);
  await db.query(`update public.player set collection = '{"gladiador":2,"javali":1}'::jsonb, gold = 30 where user_id = $1`, [C]);
  r = await call(A, `select public.my_dupes()`); ok('minhas repetidas', r.length === 1 && r[0].id === 'serpe', r);
  r = await call(A, `select public.market_create('serpe', null, null)`); ok('anuncio vazio', r.ERR && /anuncio_vazio/.test(r.ERR), r);
  r = await call(A, `select public.market_create('serpe', 10, null)`); const m1 = r.id; ok('anunciar venda', m1, r);
  r = await call(A, `select public.market_create('serpe', null, 'gladiador')`); const m2 = r.id; ok('anunciar troca', m2, r);
  r = await call(A, `select public.market_create('serpe', 5, null)`); ok('sem mais repetidas para anunciar', r.ERR && /sem_repetida/.test(r.ERR), r);
  r = await call(A, `select public.market_create('gladiador', 5, null)`); ok('anunciar sem ter repetida', r.ERR && /sem_repetida/.test(r.ERR), r);
  r = await call(C, `select public.market_list()`); ok('C ve anuncios', r.open.length === 2 && r.open.some(x => x.want === 'gladiador' && x.can_card), r.open);
  r = await call(A, `select public.market_list()`); ok('A ve os seus', r.mine.length === 2 && r.open.length === 0, r);
  r = await call(C, `select public.market_buy($1, 'card')`, [m1]); ok('so venda', r.ERR && /so_venda/.test(r.ERR), r);
  r = await call(A, `select public.market_buy($1, 'gold')`, [m1]); ok('propria oferta', r.ERR && /propria_oferta/.test(r.ERR), r);
  r = await call(C, `select public.market_buy($1, 'gold')`, [m1]); ok('comprar', r.ok && r.state.gold === 20, r);
  r = await call(C, `select public.market_buy($1, 'gold')`, [m1]); ok('comprar 2x', r.ERR && /oferta_indisponivel/.test(r.ERR), r);
  r = await call(C, `select public.market_buy($1, 'card')`, [m2]); ok('trocar', r.ok && r.got === 'serpe', r);
  { const ca = (await db.query(`select collection, gold from public.player where user_id = $1`, [A])).rows[0];
    const cc = (await db.query(`select collection, gold from public.player where user_id = $1`, [C])).rows[0];
    ok('cartas e essências', ca.gold === 60 && ca.collection.serpe === 1 && ca.collection.gladiador === 2 && cc.collection.serpe === 2 && cc.collection.gladiador === 1 && cc.gold === 20, { ca, cc }); }
  r = await call(A, `select public.market_list()`); ok('vendidos', r.sold.length === 2 && r.mine.length === 0, r.sold);
  // ---------- vários pacotes de uma vez ----------
  await db.query(`update public.player set stamina = 2, gold = 30 where user_id = $1`, [B]);
  r = await call(B, `select public.open_packs('dragao', 5)`); ok('5 pacotes sem essências suficientes', r.ERR && /sem_energia/.test(r.ERR), r);
  r = await call(B, `select public.open_packs('dragao', 4)`); ok('4 pacotes (2 energias + 24 essências)', r.ids && r.ids.length === 20 && r.state.stamina === 0 && r.state.gold === 6 && /2 energias/.test(r.msg) && /24 essências/.test(r.msg), r);
  // ---------- sem pacotes nem escolhas infinitas ----------
  await db.query(`update public.player set stamina = 0, stamina_ts = now(), gold = 0, wonder = 5, wonder_ts = now() - interval '9 days', wonder_ids = null where user_id = $1`, [B]);
  r = await call(B, `select public.open_pack('dragao')`); ok('pacote sem energia nem essências', r.ERR && /sem_energia/.test(r.ERR), r);
  await db.exec(`insert into public.content (key, value) values ('packs', '[{"id":"dragao","price":0}]') on conflict (key) do update set value = excluded.value`);
  r = await call(B, `select public.open_pack('dragao')`); ok('pacote de preço 0 não é grátis', r.ERR && /sem_energia/.test(r.ERR), r);
  r = await call(B, `select public.open_packs('dragao', 3)`); ok('vários de preço 0 não são grátis', r.ERR && /sem_energia/.test(r.ERR), r);
  await db.exec(`delete from public.content where key = 'packs'`);
  for (let k = 4; k >= 0; k--) {
    r = await call(B, `select public.wonder_start()`); ok('escolha gasta 1', r.ids && r.ids.length === 5 && r.state.wonder === k && r.state.wonderOpen === true, r);
    const again = await call(B, `select public.wonder_start()`); ok('escolha aberta continua sem gastar', again.resumed && again.state.wonder === k && JSON.stringify(again.ids) === JSON.stringify(r.ids), again);
    r = await call(B, `select public.wonder_pick(0)`); ok('escolher', r.id && r.state.wonderOpen === false, r);
  }
  r = await call(B, `select public.wonder_start()`); ok('escolha sem energia recusada', r.ERR && /sem_escolha_energia/.test(r.ERR), r);
  await db.query(`update public.player set wonder_ts = now() - interval '25 hours' where user_id = $1`, [B]);
  r = await call(B, `select public.game_state()`); ok('recarrega 1 a cada 12 h', r.wonder === 2, r);
  // ---------- missões novas (missions-more.sql) ----------
  const st = async u => (await call(u, `select public.game_state()`));
  let sa = await st(A), sb = await st(B), sc = await st(C);
  ok('amigos contam (aceito)', sa.stats.friends === 1 && sb.stats.friends === 1 && sa.pstats.week.friends === 1, [sa.stats, sb.stats]);
  ok('entrar em guilda conta', sa.stats.guild_join === 1 && sb.stats.guild_join === 1 && sc.stats.guild_join === 1, [sa.stats, sb.stats, sc.stats]);
  ok('ranqueada conta', sa.stats.ranked === 1 && sa.stats.ranked_wins === 1 && sb.stats.ranked === 1 && !sb.stats.ranked_wins, [sa.stats, sb.stats]);
  ok('posição na ranqueada', sa.stats.rank_pos === 1 && sb.stats.rank_pos === 2 && sa.pstats.month.rank_pos === 1, [sa.stats, sb.stats]);
  // A e C viram amigos e jogam por convite
  r = await call(A, `select public.friend_request($1)`, [sc.code || (await call(C, `select public.social_touch('Caio')`)).code]);
  await call(C, `select public.friend_respond($1, true)`, [A]);
  r = await call(A, `select public.friend_challenge($1, 'Ana', '["serpe"]'::jsonb)`, [C]);
  const jn = await call(C, `select public.pvp_join($1, 'Caio', '["serpe"]'::jsonb)`, [r.code]); ok('C entra no desafio', jn && !jn.ERR, jn);
  await db.query(`update public.matches set status = 'over', winner = 'me' where id = $1`, [r.id]);
  await call(null, `select public.pvp_reward($1)`, [r.id]);
  sa = await st(A); sc = await st(C);
  ok('partida com amigo conta', sa.stats.friend_battles === 1 && sa.stats.friend_wins === 1 && sc.stats.friend_battles === 1 && !sc.stats.friend_wins && sa.stats.ranked === 1, [sa.stats, sc.stats]);
  ok('amizade nova conta', sa.stats.friends === 2 && sc.stats.friends === 1, [sa.stats, sc.stats]);
  // Progressão
  await call(A, `select public.battle_start('o1')`);
  await db.query(`update public.player set battle_started = now() - interval '30 seconds' where user_id = $1`, [A]);
  r = await call(A, `select public.battle_finish('o1', true)`);
  ok('progressão conta', r.state && r.state.stats.prog_battles === 1 && r.state.stats.prog_wins === 1 && r.state.stats['pw:o1'] === 1 && r.state.pstats.day['pw:o1'] === 1, r.state ? r.state.stats : r);
  await call(B, `select public.battle_start('rand')`);
  await db.query(`update public.player set battle_started = now() - interval '30 seconds' where user_id = $1`, [B]);
  r = await call(B, `select public.battle_finish('rand', true)`); ok('solo não conta como progressão', r.state && !r.state.stats.prog_battles, r.state ? r.state.stats : r);
  // publicar e resgatar
  await db.query(`insert into public.devs (user_id) values ($1)`, [A]);
  const ms = [{ id: 'x_o1', tab: 'semana', title: 'Vencer o1', stat: 'prog_wins', opp: 'o1', goal: 1, reward: { gold: 7 } },
    { id: 'x_top1', tab: 'mes', title: 'Top 1', stat: 'rank_pos', goal: 1, reward: { gold: 9 } },
    { id: 'x_fr', tab: 'conquista', title: 'Amigos', stat: 'friends', goal: 2, reward: { gold: 3 } }];
  r = await call(A, `select public.save_content('missions', $1::jsonb)`, [JSON.stringify(ms)]); ok('publicar missões novas', r && r.key === 'missions', r);
  r = (await db.query(`select stat from public.missions where id = 'x_o1'`)).rows[0]; ok('missão do oponente conta pw:o1', r && r.stat === 'pw:o1', r);
  r = await call(A, `select public.save_content('missions', $1::jsonb)`, [JSON.stringify([{ ...ms[0], stat: 'inventado' }])]); ok('tipo inválido recusado', r.ERR && /missao_invalida/.test(r.ERR), r);
  r = await call(A, `select public.claim_mission('x_o1')`); ok('resgatar vencer oponente', r.gold === 7, r);
  r = await call(A, `select public.claim_mission('x_top1')`); ok('resgatar top 1', r.gold === 9, r);
  r = await call(B, `select public.claim_mission('x_top1')`); ok('posição 2 não completa top 1', r.ERR && /missao_incompleta/.test(r.ERR), r);
  r = await call(A, `select public.claim_mission('x_fr')`); ok('resgatar 2 amigos', r.gold === 3, r);
  r = await call(C, `select public.claim_mission('x_fr')`); ok('1 amigo não completa', r.ERR && /missao_incompleta/.test(r.ERR), r);
  console.log(fails.length ? 'FALHAS:\n' + fails.join('\n') : 'TUDO OK');
if (fails.length) process.exit(1);
