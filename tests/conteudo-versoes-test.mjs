/* Teste do supabase/conteudo-versoes-2026-12.sql num Postgres no Node (PGlite), sem o Supabase.
   Rode com:  node tests/conteudo-versoes-test.mjs
   Confere: publicar guarda a versão anterior, só as últimas 30 ficam, publicar o mesmo conteúdo não guarda nada,
   só desenvolvedores listam e leem as versões. */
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
const files = 'schema economy catalog cards pvp pvp-server missions pvp-timer pvp-grants dev-content matchmaking ranking social open-packs wonder missions-more conteudo-versoes-2026-12'.split(' ');
for (const f of files) {
  try { await db.exec(fs.readFileSync(sqlFile(f), 'utf8')); }
  catch (e) { console.log('ERRO ao carregar', f, e.message); process.exit(1); }
}
const D = '11111111-1111-4111-8111-111111111111', P = '22222222-2222-4222-8222-222222222222';
await db.query(`insert into auth.users values ($1,'dev'),($2,'jogador')`, [D, P]);
await db.query(`insert into public.devs (user_id) values ($1)`, [D]).catch(async () => db.query(`insert into public.devs values ($1)`, [D]));
const as = async u => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u]);
const one = async (sql, args = []) => { try { const r = await db.query(sql, args); return r.rows[0] ? Object.values(r.rows[0])[0] : null; } catch (e) { return { ERR: e.message }; } };
const fails = []; const ok = (name, cond, info) => { if (!cond) fails.push(name + ' ' + JSON.stringify(info ?? '')); };
const pub = async v => one(`select public.save_content('economy', $1::jsonb)`, [JSON.stringify(v)]);

await as(D);
let r = await pub({ giftGold: 1 }); ok('publica', r && r.key === 'economy', r);
r = await one(`select public.content_versions('economy')`); ok('1ª publicação: nada guardado', r.list.length === 0 && r.cur, r);
await pub({ giftGold: 2 }); await pub({ giftGold: 2 });   // a segunda é igual: não guarda
r = await one(`select public.content_versions('economy')`); ok('guarda a anterior (só quando muda)', r.list.length === 1, r);
const v = await one(`select public.content_version($1)`, [r.list[0].id]); ok('lê a versão guardada', v.value.giftGold === 1 && v.key === 'economy', v);
for (let i = 3; i < 40; i++) await pub({ giftGold: i });
r = await one(`select public.content_versions('economy')`); ok('só as últimas 30', r.list.length === 30, r.list.length);
ok('mais nova primeiro', (await one(`select public.content_version($1)`, [r.list[0].id])).value.giftGold === 38);
await as(P);
ok('jogador não lista', (await one(`select public.content_versions('economy')`)).ERR, '');
ok('jogador não lê', (await one(`select public.content_version(1)`)).ERR, '');

console.log(fails.length ? 'FALHOU:\n' + fails.join('\n') : 'Versões do conteúdo: tudo certo');
process.exit(fails.length ? 1 : 0);
