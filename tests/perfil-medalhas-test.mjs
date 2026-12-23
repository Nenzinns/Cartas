/* Teste do supabase/perfil-medalhas-2026-12.sql num Postgres no Node (PGlite), sem o Supabase.
   Rode com:  node tests/perfil-medalhas-test.mjs
   Confere: o fim da temporada vira medalha no perfil (posição e faixa finais), o perfil dos bots e o id nas linhas do ranking. */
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
  + 'bots-2026-12 ranking-faixas-2026-12 ranking-premios-2026-12 ranking-premios-abrir-2026-12 perfil-medalhas-2026-12 perfil-medalhas-2026-12').split(' ')) {
  try { await load(f); } catch (e) { console.log('ERRO ao carregar', f, e.message); process.exit(1); }
}
const fails = []; const ok = (name, cond, info) => { if (!cond) fails.push(name + ' ' + JSON.stringify(info ?? '')); };
const as = u => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']);
const call = async (u, sql, args = []) => { await as(u); try { const r = await db.query(sql, args); return r.rows[0] ? Object.values(r.rows[0])[0] : null; } catch (e) { return { ERR: e.message }; } };
const [A, B, C] = [1, 2, 3].map(n => `${String(n).repeat(8)}-1111-4111-8111-111111111111`);
await db.query(`insert into auth.users values ($1,'a'),($2,'b'),($3,'c')`, [A, B, C]);
for (const [u, n] of [[A, 'Ana'], [B, 'Beto'], [C, 'Caio']]) await call(u, `select public.social_touch($1)`, [n]);
const bot = await call(null, `insert into public.bots (name, avatar) values ('Robo', '2') returning id`);
const score = (u, r, w, l) => db.query(`update public.player set rating = $2, rank_w = $3, rank_l = $4 where user_id = $1`, [u, r, w, l]);
const season = end => db.query(`insert into public.content (key, value) values ('economy', $1::jsonb) on conflict (key) do update set value = excluded.value`, [JSON.stringify({ season: { end } })]);

// ranking: cada linha com o id, também a do bot e nas abas
await score(A, 30, 3, 0); await score(B, 10, 1, 2); await db.query(`update public.bots set rating = 20, rank_w = 2, rank_l = 1`);
let r = await call(A, `select public.ranking()`); ok('ranking com id', r.top && r.top.slice(0, 3).map(x => x.id).join() === [A, bot, B].join(), r);
r = await call(A, `select public.ranking_tab('friends')`); ok('aba amigos com id', r.top && r.top.length === 1 && r.top[0].id === A, r);
// perfil do bot
r = await call(A, `select public.player_profile($1)`, [bot]); ok('perfil do bot', r.name === 'Robo' && r.rel === 'bot' && r.gpos === 2 && r.w === 2 && r.l === 1 && r.avatar_full === '2' && !('diff' in r), r);
r = await call(A, `select public.player_profile(gen_random_uuid())`); ok('perfil que não existe', r.ERR && /nao_encontrado/.test(r.ERR), r);
r = await call(null, `select public.player_profile($1)`, [bot]); ok('sem entrar', r.ERR && /precisa_entrar/.test(r.ERR), r);
// antes do fim: nenhuma medalha
r = await call(B, `select public.player_profile($1)`, [A]); ok('sem medalhas', Array.isArray(r.medals) && !r.medals.length && r.rel === 'none', r);
// 1ª temporada: Ana 1ª, bot 2º, Beto 3º; Caio não jogou
await season('2026-01-31'); r = await call(A, `select public.season_check()`); ok('a temporada fecha e avisa', r.awards && r.awards.length === 1 && r.awards[0].pos === 1, r);
r = await call(B, `select public.player_profile($1)`, [A]); ok('medalha da Ana', r.medals.length === 1 && r.medals[0].pos === 1 && r.medals[0].tier === 'Colorido' && r.medals[0].ends === '2026-01-31', r.medals);
r = await call(B, `select public.player_profile($1)`, [B]); ok('Beto em 3º, no próprio perfil', r.rel === 'me' && r.medals.length === 1 && r.medals[0].pos === 3, r);
r = await call(A, `select public.player_profile($1)`, [C]); ok('quem não jogou não ganha', !r.medals.length, r.medals);
// 2ª temporada: Beto 1º; a mais nova vem primeiro, e conferir de novo não repete
await score(A, 5, 1, 1); await score(B, 50, 5, 0); await season('2026-02-28');
await call(A, `select public.season_check()`); await call(B, `select public.season_check()`); await call(A, `select public.season_check()`);
r = await call(A, `select public.player_profile($1)`, [B]); ok('duas medalhas, a nova primeiro', r.medals.map(m => m.pos).join() === '1,3' && r.medals[0].ends === '2026-02-28', r.medals);
ok('só pelo servidor', await call(null, `select has_function_privilege('authenticated', 'game.medals(uuid)', 'execute')`) === false);
ok('perfil só para quem entrou', await call(null, `select has_function_privilege('anon', 'public.player_profile(uuid)', 'execute')`) === false);

console.log(fails.length ? 'FALHOU:\n' + fails.join('\n') : 'Perfil e medalhas: tudo certo');
process.exit(fails.length ? 1 : 0);
