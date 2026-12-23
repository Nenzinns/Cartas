/* Teste do supabase/batalha-servidor-2026-12.sql num Postgres no Node (PGlite), sem o Supabase.
   Rode com:  node tests/batalha-servidor-test.mjs   (a conferência das jogadas é testada em tests/function-test.mjs) */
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
  + 'bots-2026-12 ranking-faixas-2026-12 ranking-premios-2026-12 ranking-premios-abrir-2026-12 economia-taxas-energia-2026-12 ranking-zero-2026-12 perfil-medalhas-2026-12 troca-desafio-livre-2026-12 family vistoria-2026-12 baralho-servidor-2026-12 batalha-servidor-2026-12 batalha-servidor-2026-12').split(' ')) {
  try { await load(f); } catch (e) { console.log('ERRO ao carregar', f, e.message); process.exit(1); }
}
const fails = []; const ok = (name, cond, info) => { if (!cond) fails.push(name + ' ' + JSON.stringify(info ?? '')); };
const as = u => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']);
const call = async (u, sql, args = []) => { await as(u); try { const r = await db.query(sql, args); return r.rows[0] ? Object.values(r.rows[0])[0] : null; } catch (e) { return { ERR: e.message }; } };
const [A, B, C] = [1, 2, 3].map(n => `${String(n).repeat(8)}-1111-4111-8111-111111111111`);
await db.query(`insert into auth.users values ($1,'a'),($2,'b'),($3,'c')`, [A, B, C]);
for (const [u, n] of [[A, 'Ana'], [B, 'Beto'], [C, 'Caio']]) await call(u, `select public.social_touch($1)`, [n]);
const bad = (name, r, re) => ok(name, r && r.ERR && re.test(r.ERR), r);
const P = [...Array(9)].map((_, i) => 'tp' + i); for (const id of P) await db.query(`insert into public.cards (id, rarity, kind) values ($1, 1, 'criatura')`, [id]);
const deck = [...Array(20)].map((_, i) => P[Math.floor(i / 3)]);
await db.query(`update public.player set collection = $1`, [JSON.stringify(Object.fromEntries(P.map(i => [i, 3])))]);
await db.query(`insert into public.content (key, value) values ('opponents', $1::jsonb) on conflict (key) do update set value = excluded.value`, [JSON.stringify([
  { id: 'o1', level: 1, deck: ['tp1', 'sumiu', 'tp0'], expWin: 40, expLose: 4, firstGold: 9 }, { id: 'o2', level: 50, deck: ['tp1'] }, { id: 'o3', level: 1, deck: ['sumiu'] }])]);
const start = (u, o, d = deck) => call(u, `select public.battle_start($1, $2::jsonb)`, [o, JSON.stringify(d)]);
const done = (u, id, w) => call(null, `select public.battle_done($1, $2, $3)`, [u, id, w]);
const age = u => db.query(`update public.solo_battles set started_at = now() - interval '30 seconds' where user_id = $1`, [u]);

bad('oponente desconhecido', await start(A, 'rand'), /oponente_desconhecido/);
bad('nível', await start(A, 'o2'), /nivel_baixo/);
bad('oponente sem cartas', await start(A, 'o3'), /oponente_sem_cartas/);
bad('baralho pequeno', await start(A, 'o1', deck.slice(1)), /baralho_tamanho/);
bad('cópias demais', await start(A, 'o1', Array(20).fill('tp0')), /baralho_copias/);
let b = await start(A, 'o1'); ok('começa', b.id && b.seed >= 0 && b.seed < 4294967296 && b.op_deck.join() === 'tp1,tp0' && b.deck.length === 20, b);
bad('curta demais', await done(A, b.id, true), /batalha_invalida/);
bad('de outro jogador', await done(B, b.id, true), /batalha_trocada/);
await age(A);
const g0 = (await db.query(`select gold from public.player where user_id = $1`, [A])).rows[0].gold;
let r = await done(A, b.id, true);
ok('vitória', r.win && r.exp === 40 && r.gold === 9 && r.first && r.state.gold === g0 + 9 && r.state.stats.prog_wins === 1 && r.state.stats['pw:o1'] === 1 && r.state.stats.battles === 1, r);
r = await done(A, b.id, true); ok('repetir não paga de novo', r.exp === 40 && r.state.gold === g0 + 9 && r.state.stats.battles === 1, r);
const velha = b.id; b = await start(A, 'o1'); ok('outra partida', b.id !== velha); await age(A);
bad('partida antiga', await done(A, velha, true), /batalha_trocada/);
r = await done(A, b.id, false); ok('derrota', r.exp === 4 && r.gold === 0 && !r.first && r.state.stats.wins === 1 && r.state.stats.battles === 2, r);
b = await start(A, 'o1'); await age(A); r = await done(A, b.id, true); ok('2ª vitória sem prêmio de primeira', r.gold === 0 && !r.first, r);

// o jogador não chama o pagamento, não lê nem muda a partida, e o caminho antigo acabou
await db.exec(`set role authenticated`);
bad('pagar a si mesmo', await call(A, `select public.battle_done($1, $2, true)`, [A, b.id]), /permission denied/);
bad('ler a tabela', await call(A, `select * from public.solo_battles`), /permission denied/);
bad('mudar a tabela', await call(A, `update public.solo_battles set result = null`), /permission denied/);
bad('caminho antigo', await call(A, `select public.battle_finish('o1', true)`), /does not exist/);
r = await start(A, 'o1'); ok('começar como jogador', r.id, r);
await db.exec(`reset role`);
await db.exec(`set role service_role`); r = await done(A, r.id, true); bad('a função chega no pagamento', r, /batalha_invalida/); await db.exec(`reset role`);

console.log(fails.length ? 'FALHOU:\n' + fails.join('\n') : 'Batalha no servidor: tudo certo'); process.exit(fails.length ? 1 : 0);
