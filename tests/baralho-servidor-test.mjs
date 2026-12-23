/* Teste do supabase/baralho-servidor-2026-12.sql num Postgres no Node (PGlite), sem o Supabase.
   Rode com:  node tests/baralho-servidor-test.mjs */
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path'; import { fileURLToPath } from 'url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'supabase') + '/';
const sqlFile = f => f === 'catalog' ? path.join(root, '..', 'tests', 'test-catalog.sql') : root + f + '.sql';
const db = new PGlite();
await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema auth; create table auth.users (id uuid primary key, email text, encrypted_password text,
  raw_user_meta_data jsonb default '{}', raw_app_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create schema extensions; create function extensions.crypt(p text, s text) returns text language sql immutable as $$ select case when s = 'hash:' || p then s else 'x' end $$;
create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
create publication supabase_realtime;
`);
const load = f => db.exec(fs.readFileSync(sqlFile(f), 'utf8'));
for (const f of ('schema economy catalog cards pvp pvp-server missions pvp-timer pvp-grants dev-content matchmaking ranking social open-packs wonder missions-more '
  + 'bots-2026-12 ranking-faixas-2026-12 ranking-premios-2026-12 ranking-premios-abrir-2026-12 economia-taxas-energia-2026-12 ranking-zero-2026-12 perfil-medalhas-2026-12 troca-desafio-livre-2026-12 family vistoria-2026-12 baralho-servidor-2026-12 baralho-servidor-2026-12').split(' ')) {
  try { await load(f); } catch (e) { console.log('ERRO ao carregar', f, e.message); process.exit(1); }
}
const fails = []; const ok = (name, cond, info) => { if (!cond) fails.push(name + ' ' + JSON.stringify(info ?? '')); };
const as = u => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']);
const call = async (u, sql, args = []) => { await as(u); try { const r = await db.query(sql, args); return r.rows[0] ? Object.values(r.rows[0])[0] : null; } catch (e) { return { ERR: e.message }; } };
const [A, B, C] = [1, 2, 3].map(n => `${String(n).repeat(8)}-1111-4111-8111-111111111111`);
await db.query(`insert into auth.users values ($1,'a'),($2,'b'),($3,'c')`, [A, B, C]);
for (const [u, n] of [[A, 'Ana'], [B, 'Beto'], [C, 'Caio']]) await call(u, `select public.social_touch($1)`, [n]);
const setCol = (u, ids, n = 3) => db.query(`update public.player set collection = $2 where user_id = $1`, [u, JSON.stringify(Object.fromEntries(ids.map(i => [i, n])))]);
const econ = v => db.query(`insert into public.content (key, value) values ('economy', $1::jsonb) on conflict (key) do update set value = excluded.value`, [JSON.stringify(v)]);
// catálogo próprio do teste: 9 personagens e 9 itens
for (let i = 0; i < 9; i++) await db.query(`insert into public.cards (id, rarity, kind) values ($1, 1, 'criatura'), ($2, 1, 'item')`, ['tp' + i, 'ti' + i]);
const P = [...Array(9)].map((_, i) => 'tp' + i), I = [...Array(9)].map((_, i) => 'ti' + i);
for (const u of [A, B, C]) await setCol(u, [...P, ...I]);
const deck = (n, ids = P) => [...Array(n)].map((_, i) => ids[Math.floor(i / 3)]);   // até 3 cópias de cada
const good = deck(20);
const queue = (u, d) => call(u, `select public.pvp_queue('X', $1::jsonb)`, [JSON.stringify(d)]);
const create = (u, d) => call(u, `select public.pvp_create('X', $1::jsonb)`, [JSON.stringify(d)]);
const join = (u, code, d) => call(u, `select public.pvp_join($1, 'X', $2::jsonb)`, [code, JSON.stringify(d)]);
const bad = (name, r, re) => ok(name, r && r.ERR && re.test(r.ERR), r);
const cnt = async () => (await db.query(`select count(*)::int as n from public.matches`)).rows[0].n;

// recusados, sem criar partida
bad('poucas', await queue(A, deck(19)), /baralho_tamanho:20:20/);
bad('muitas', await queue(A, deck(21)), /baralho_tamanho/);
bad('vazio', await queue(A, []), /baralho_/);
bad('não é lista', await queue(A, { a: 1 }), /baralho_invalido/);
bad('sem personagem', await queue(A, deck(20, I)), /baralho_sem_personagem/);
bad('4 cópias', await queue(A, [P[0], P[0], P[0], P[0], ...deck(16, P.slice(1))]), /baralho_copias:3:tp0/);
bad('desconhecida', await queue(A, [...deck(19), 'sumiu']), /baralho_desconhecida/);
bad('nulo na lista', await queue(A, [...deck(19), null]), /baralho_desconhecida/);
bad('objeto na lista', await queue(A, [...deck(19), { id: 'tp0' }]), /baralho_desconhecida/);
await setCol(A, P, 2); bad('não tem 3 cópias', await queue(A, good), /baralho_nao_tem:tp0/);
await setCol(A, []); bad('não tem nenhuma', await create(A, good), /baralho_nao_tem/);
await setCol(A, [...P, ...I]);
ok('nenhuma partida criada', await cnt() === 0);

// Fila: quem tenta entrar com baralho ruim não estraga a espera do outro
let r = await queue(A, good); ok('A na fila', r.matched === false, r); const qid = r.id;
bad('B ruim', await queue(B, deck(19)), /baralho_tamanho/);
ok('A continua esperando', (await db.query(`select status, p2 from public.matches where id = $1`, [qid])).rows[0].status === 'waiting');
bad('A ruim não perde a espera', await queue(A, deck(19)), /baralho_tamanho/);
ok('A ainda esperando', (await db.query(`select status from public.matches where id = $1`, [qid])).rows[0].status === 'waiting');
r = await queue(B, good); ok('B entra', r.matched === true && r.id === qid, r);

// a partida segue sem conferir de novo, mesmo se a carta for trocada no meio
await setCol(A, []); await db.query(`update public.matches set status = 'over', winner = 'me', updated_at = now() where id = $1`, [qid]);
r = await call(null, `select public.pvp_reward($1)`, [qid]); ok('recompensa', r && r.ok, r); await setCol(A, [...P, ...I]);

// código e desafio
r = await create(A, good); ok('código', r.code, r);
bad('entrar com cópias demais', await join(B, r.code, [P[0], P[0], P[0], P[0], ...deck(16, P.slice(1))]), /baralho_copias/);
let j = await join(B, r.code, good); ok('entrar com código', j.id === r.id, j);
bad('desafio ruim', await call(A, `select public.friend_challenge($1, 'X', $2::jsonb)`, [B, JSON.stringify(deck(5))]), /baralho_tamanho/);
r = await call(A, `select public.friend_challenge($1, 'X', $2::jsonb)`, [B, JSON.stringify(good)]); ok('desafio', r.code, r);

// bot da Fila entra com o baralho dele, sem passar pela conferência
await db.query(`insert into public.bots (name, deck) values ('Robo', '["tp0"]')`);
r = await queue(C, good); await db.query(`update public.matches set created_at = now() - interval '1 minute' where id = $1`, [r.id]);
j = await call(C, `select public.pvp_queue_bot($1)`, [r.id]); ok('bot', j.matched, j);

// os números vêm da Economia
await econ({ deckMin: 5, deckMax: 8, copiesMax: 1 });
bad('economia: 20 é demais', await create(A, good), /baralho_tamanho:5:8/);
bad('economia: 2 cópias', await create(A, deck(6)), /baralho_copias:1/);
r = await create(A, P.slice(0, 6)); ok('economia: 6 cartas', r.code, r);
// o jogador não consegue chamar a conferência nem mexer na tabela direto
await db.exec(`set role authenticated`); r = await call(A, `select game.check_deck($1, '[]')`, [A]); await db.exec(`reset role`); bad('interna', r, /permission denied/);

console.log(fails.length ? 'FALHOU:\n' + fails.join('\n') : 'Baralho no servidor: tudo certo'); process.exit(fails.length ? 1 : 0);
