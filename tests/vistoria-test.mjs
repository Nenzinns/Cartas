/* Teste do supabase/vistoria-2026-12.sql num Postgres no Node (PGlite), sem o Supabase.
   Rode com:  node tests/vistoria-test.mjs */
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path'; import { fileURLToPath } from 'url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'supabase') + '/';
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
const load = f => db.exec(fs.readFileSync(sqlFile(f), 'utf8'));
for (const f of ('schema economy catalog cards pvp pvp-server missions pvp-timer pvp-grants dev-content matchmaking ranking social open-packs wonder missions-more '
  + 'bots-2026-12 ranking-faixas-2026-12 ranking-premios-2026-12 ranking-premios-abrir-2026-12 economia-taxas-energia-2026-12 ranking-zero-2026-12 perfil-medalhas-2026-12 troca-desafio-livre-2026-12 vistoria-2026-12 vistoria-2026-12 ranking-pontos-sinal-2026-12 bots-perfil-2026-12 bots-perfil-2026-12').split(' ')) {
  try { await load(f); } catch (e) { console.log('ERRO ao carregar', f, e.message); process.exit(1); }
}
const fails = []; const ok = (name, cond, info) => { if (!cond) fails.push(name + ' ' + JSON.stringify(info ?? '')); };
const as = u => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']);
const call = async (u, sql, args = []) => { await as(u); try { const r = await db.query(sql, args); return r.rows[0] ? Object.values(r.rows[0])[0] : null; } catch (e) { return { ERR: e.message }; } };
const [A, B, C] = [1, 2, 3].map(n => `${String(n).repeat(8)}-1111-4111-8111-111111111111`);
await db.query(`insert into auth.users values ($1,'a'),($2,'b'),($3,'c')`, [A, B, C]);
for (const [u, n] of [[A, 'Ana'], [B, 'Beto'], [C, 'Caio']]) await call(u, `select public.social_touch($1)`, [n]);
const col = (u, c) => db.query(`update public.player set collection = $2 where user_id = $1`, [u, JSON.stringify(c)]);
const row = async u => (await db.query(`select * from public.player where user_id = $1`, [u])).rows[0];
await db.query(`insert into public.content (key, value) values ('packs', '[{"id":"pk","cards":[]}]') on conflict (key) do update set value = excluded.value`);
const [x, y] = (await db.query(`select min(id) as a, max(id) as b from public.cards group by rarity having count(*) > 1 limit 1`)).rows.map(r => [r.a, r.b])[0];

// ofertas e anúncios que não valem mais saem da lista
await col(A, { [x]: 3 }); await col(B, { [y]: 3 });
let r = await call(A, `select public.trade_offer($1, $2, $3)`, [B, x, y]); ok('oferta', r.id, r);
r = await call(B, `select public.trade_list()`); ok('oferta válida fica', r.incoming.length === 1, r);
await col(A, { [x]: 1 });
r = await call(B, `select public.trade_list()`); ok('sem repetida: sai', r.incoming.length === 0 && r.recent[0].status === 'canceled', r);
await col(A, { [x]: 3 }); r = await call(A, `select public.market_create($1, 5, null)`, [x]); ok('anúncio', r.id, r);
r = await call(B, `select public.market_list()`); ok('anúncio válido fica', r.open.length === 1, r);
await col(A, { [x]: 1 }); r = await call(B, `select public.market_list()`); ok('anúncio sem repetida sai', r.open.length === 0, r);

// Escolha do dia: continua a aberta; com carta que saiu do jogo, sorteia outra sem gastar energia
r = await call(A, `select public.wonder_start()`); const w = (await row(A)).wonder; ok('escolha', r.ids.length === 5 && w === 4, [r, w]);
const r2 = await call(A, `select public.wonder_start()`); ok('continua a mesma', r2.resumed && r2.ids.join() === r.ids.join(), r2);
await db.query(`update public.player set wonder_ids = '["sumiu",null,null,null,null]' where user_id = $1`, [A]);
r = await call(A, `select public.wonder_pick(0)`); ok('carta que saiu', /sem_escolha/.test(r.ERR), r);
r = await call(A, `select public.wonder_start()`); ok('sorteia outra', !r.resumed && r.ids.every(Boolean) && (await row(A)).wonder === w, r);
r = await call(A, `select public.wonder_pick(1)`); ok('pega a carta', r.id && r.state.collection[r.id] >= 1, r);

// cartas diferentes: só as que existem
await col(B, { [y]: 2, sumiu: 4 });
r = await call(A, `select public.player_profile($1)`, [B]); ok('perfil conta só as que existem', r.unique === 1, r);
await db.query(`insert into public.missions (id, stat, goal, gold, exp, period) values ('t_un', 'unique', 2, 5, 0, 'once')`);
r = await call(B, `select public.claim_mission('t_un')`); ok('missão incompleta', /missao_incompleta/.test(r.ERR), r);
await col(B, { [x]: 1, [y]: 2 }); r = await call(B, `select public.claim_mission('t_un')`); ok('missão completa', r.gold === 5, r);

// Fila: bot sem cartas não entra; com parte das cartas, entra só com as que existem
const cr = (await db.query(`select id from public.cards where kind = 'criatura' limit 1`)).rows[0].id;
await db.query(`insert into public.bots (name, deck) values ('Robo', '["sumiu","sumiu"]')`);
const q = await call(C, `select public.pvp_queue('Caio', $1::jsonb)`, [JSON.stringify([cr])]);
await db.query(`update public.matches set created_at = now() - interval '1 minute' where id = $1`, [q.id]);
r = await call(C, `select public.pvp_queue_bot($1)`, [q.id]); ok('bot sem cartas', r.nobots, r);
await db.query(`update public.bots set deck = $1`, [JSON.stringify([cr, 'sumiu', cr])]);
r = await call(C, `select public.pvp_queue_bot($1)`, [q.id]); ok('bot com cartas', r.matched, r);
ok('só cartas que existem', (await db.query(`select p2_deck from public.matches where id = $1`, [q.id])).rows[0].p2_deck.join() === [cr, cr].join());

// perfil do bot: os campos de um jogador; desafio: aceita na hora, amistoso (EXP sim, Ranking não); a Fila continua valendo pontos
const bot = (await db.query(`select id from public.bots where name = 'Robo'`)).rows[0].id, botRow = async () => (await db.query(`select rating, rank_w, rank_l from public.bots where id = $1`, [bot])).rows[0];
r = await call(C, `select public.player_profile($1)`, [bot]); ok('perfil do bot', r.rel === 'bot' && r.level >= 1 && r.unique === 1 && r.highlights.join() === cr && r.online && Array.isArray(r.medals) && 'packs' in r && 'wins' in r, r);
const fim = async (id, w) => { await db.query(`update public.matches set status = 'over', winner = $2 where id = $1`, [id, w]); return call(null, `select public.pvp_reward($1)`, [id]); };
await col(C, { [cr]: 3 });
r = await call(C, `select public.friend_challenge($1, 'Caio', $2::jsonb)`, [bot, JSON.stringify([cr])]); ok('bot aceita o desafio', r.matched && r.id, r);
const ch = (await db.query(`select * from public.matches where id = $1`, [r.id])).rows[0];
ok('partida do desafio', ch.status === 'playing' && ch.bot === bot && ch.bot_diff && !ch.public_queue && ch.p2_deck.length === 2 && ch.waiting_for.length === 1 && ch.p2 === null, ch);
const c0 = await row(C), b0 = await botRow(); r = await fim(ch.id, 'me'); const c1 = await row(C), b1 = await botRow();
ok('desafio: EXP sim, Ranking não', r.ok && c1.stats.battles === (c0.stats.battles || 0) + 1 && (c1.exp !== c0.exp || c1.level !== c0.level) && c1.rating === c0.rating && c1.rank_w === c0.rank_w && (c1.stats.ranked || 0) === (c0.stats.ranked || 0) && JSON.stringify(b0) === JSON.stringify(b1), [r, c0.stats, c1.stats, b0, b1]);
r = await fim(q.id, 'me'); const c2 = await row(C); ok('Fila contra bot vale pontos', r.ok && c2.rank_w === c1.rank_w + 1 && c2.rating > c1.rating && c2.stats.ranked === 1, [r, c2.rating, c2.stats]);
r = await call(A, `select public.friend_challenge($1, 'Ana', $2::jsonb)`, [B, JSON.stringify([cr])]); ok('desafio entre jogadores continua', r.id && !r.matched || /baralho|precisa/.test(r.ERR || ''), r);

// prêmio com cartas e sem nenhuma carta no jogo
r = await call(null, `select game.give_open($1, 7, 'pk', 1)`, [A]); ok('prêmio com pacote', r.ids.length === 5 && r.gold === 7, r);
await db.exec(`delete from public.cards`);
r = await call(null, `select game.give_open($1, 7, 'pk', 1)`, [A]); ok('prêmio sem cartas', r.ids.length === 0 && r.gold === 7, r);
const antes = await row(B);
r = await call(B, `select public.wonder_start()`); ok('escolha sem cartas', /sem_cartas/.test(r.ERR), r);
r = await call(B, `select public.open_pack('pk')`); ok('pacote sem cartas', /sem_cartas/.test(r.ERR), r);
const dep = await row(B); ok('nada foi gasto', dep.wonder === antes.wonder && dep.stamina === antes.stamina && dep.gold === antes.gold, [antes, dep]);
r = await call(B, `select public.trade_list()`); ok('lista sem cartas', Array.isArray(r.incoming), r);

console.log(fails.length ? 'FALHOU:\n' + fails.join('\n') : 'Vistoria: tudo certo'); process.exit(fails.length ? 1 : 0);
