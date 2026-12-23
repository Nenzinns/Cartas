/* Teste do supabase/economia-taxas-energia-2026-12.sql num Postgres no Node (PGlite), sem o Supabase.
   Rode com:  node tests/economia-taxas-test.mjs
   Confere: sem valores na Economia tudo fica como antes (2 energias, 5 escolhas, 12 h e as chances antigas);
   com valores, o sorteio, a energia máxima e a recarga seguem a Economia; lista de chances inválida volta ao padrão. */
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
const files = ('schema economy catalog cards pvp pvp-server missions pvp-timer pvp-grants dev-content matchmaking ranking social open-packs wonder missions-more '
  + 'bots-2026-12 ranking-premios-2026-12 ranking-premios-abrir-2026-12 economia-taxas-energia-2026-12 ranking-pontos-sinal-2026-12').split(' ');
for (const f of files) {
  try { await db.exec(fs.readFileSync(sqlFile(f), 'utf8')); }
  catch (e) { console.log('ERRO ao carregar', f, e.message); process.exit(1); }
}
const A = '11111111-1111-4111-8111-111111111111';
await db.query(`insert into auth.users values ($1,'a')`, [A]);
await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [A]);
const one = async (sql, args = []) => { const r = await db.query(sql, args); return r.rows[0] ? Object.values(r.rows[0])[0] : null; };
const econ = async v => db.query(`insert into public.content (key, value) values ('economy', $1::jsonb) on conflict (key) do update set value = excluded.value`, [JSON.stringify(v)]);
const fails = []; const ok = (name, cond, info) => { if (!cond) fails.push(name + ' ' + JSON.stringify(info ?? '')); };
// conta as raridades de n sorteios
const hist = async (k, d, n = 4000) => { const r = await db.query(`select game.roll_rar($1, $2::int[]) r, count(*)::int c from generate_series(1, $3) group by 1 order by 1`, [k, d, n]);
  const h = [0, 0, 0, 0]; r.rows.forEach(x => { h[x.r - 1] = x.c / n * 100; }); return h; };
const near = (h, w, tol = 3.5) => h.every((x, i) => Math.abs(x - w[i]) <= tol);

// sem nada na Economia: como antes
let h = await hist('rate4', '{70,22,8,0}'); ok('padrão carta 4', near(h, [70, 22, 8, 0]), h);
h = await hist('rate5', '{0,55,31,14}'); ok('padrão carta 5', near(h, [0, 55, 31, 14]) && h[0] === 0, h);
h = await hist('rateLow', '{100,0,0,0}', 500); ok('padrão cartas 1-3', h[0] === 100, h);
const st = await one(`select public.my_state()`).catch(() => null) ?? await one(`select game.out(game.load(auth.uid()))`);
ok('energia inicial 2', st.stamina === 2, st); ok('escolhas iniciais 5', st.wonder === 5, st);
// abrir pacote gasta a energia e começa a recarga
let r = await one(`select public.open_pack((select value->0->>'id' from public.content where key = 'packs'))`).catch(e => ({ ERR: e.message }));
if (r && r.ERR) r = await one(`select public.open_pack('a1')`).catch(e => ({ ERR: e.message }));
ok('open_pack funciona', r && r.ids && r.ids.length === 5, r);
ok('open_pack usa energia', r && r.state && r.state.stamina === 1, r && r.state);
r = await one(`select public.wonder_start()`).catch(e => ({ ERR: e.message }));
ok('wonder_start funciona', r && r.ids && r.ids.length === 5 && r.state.wonder === 4, r);

// com valores na Economia
await econ({ rate4: [0, 0, 100, 0], rate5: [0, 0, 0, 100], rateLow: [0, 100, 0, 0], rateWonder: [0, 0, 0, 100], packEnergy: 4, wonderMax: 7, energyHours: 1 });
h = await hist('rate4', '{70,22,8,0}', 300); ok('Economia carta 4', h[2] === 100, h);
h = await hist('rateWonder', '{45,30,17,8}', 300); ok('Economia escolha', h[3] === 100, h);
// recarga: volta 2 horas no tempo; com 1 h por energia e máximo 4, enche até 4
await db.query(`update public.player set stamina = 0, stamina_ts = now() - interval '2 hours 5 minutes', wonder = 0, wonder_ts = now() - interval '9 hours' where user_id = $1`, [A]);
let p = await one(`select game.out(game.load(auth.uid()))`);
ok('recarga de 1 h', p.stamina === 2, p); ok('escolhas até o máximo 7', p.wonder === 7, p);
await db.query(`update public.player set stamina = 0, stamina_ts = now() - interval '10 hours' where user_id = $1`, [A]);
p = await one(`select game.out(game.load(auth.uid()))`); ok('energia até o máximo 4', p.stamina === 4, p);
// lista inválida ou zerada volta ao padrão; números fora do limite ficam no limite
await econ({ rate4: [0, 0, 0, 0], rate5: ['x', 1, 2, 3], packEnergy: 999, energyHours: 0 });
h = await hist('rate4', '{70,22,8,0}'); ok('zerada = padrão', near(h, [70, 22, 8, 0]), h);
h = await hist('rate5', '{0,55,31,14}'); ok('inválida = padrão', near(h, [0, 55, 31, 14]), h);
ok('packEnergy no limite', await one(`select game.econ_in('packEnergy', 2, 1, 10)`) === 10);
ok('energyHours no limite', await one(`select game.econ_in('energyHours', 12, 1, 168)`) === 1);

// Ranking: pontos com sinal (ranking-pontos-sinal-2026-12.sql)
const B = '22222222-2222-4222-8222-222222222222';
await db.query(`insert into auth.users values ($1,'b')`, [B]);
await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [B]); await one(`select game.out(game.load(auth.uid()))`);
const bot = await one(`select id from public.bots limit 1`) ?? await one(`insert into public.bots (name) values ('Robo') returning id`);
async function match(win, lose, winner, rA, rB, vsBot) {
  await econ({ ...(win == null ? {} : { rankWinPts: win }), ...(lose == null ? {} : { rankLosePts: lose }) });
  await db.query(`update public.player set rating = case when user_id = $1 then $2::int else $3::int end`, [A, rA, rB]);
  await db.query(`update public.bots set rating = $1`, [rB]);
  const id = await one(`insert into public.matches (code, status, seed, p1, p2, p1_name, p2_name, p1_deck, p2_deck, winner, public_queue, bot, bot_diff)
    values (substr(md5(random()::text), 1, 6), 'over', 1, $1, $2, 'A', 'B', '{}', '{}', $3, true, $4, $5) returning id`, [A, vsBot ? null : B, winner, vsBot ? bot : null, vsBot ? 'Avançado' : null]);
  await db.query(`select public.pvp_reward($1)`, [id]);
  const m = (await db.query(`select p1_delta a, p2_delta b from public.matches where id = $1`, [id])).rows[0];
  const ra = await one(`select rating from public.player where user_id = $1`, [A]), rb = vsBot ? await one(`select rating from public.bots where id = $1`, [bot]) : await one(`select rating from public.player where user_id = $1`, [B]);
  return [m.a, m.b, ra, rb].join();
}
for (const v of [false, true]) { const n = v ? 'bot' : 'jogador', eq = async (t, w, ...a) => { const x = await match(...a, v); ok(`ranking contra ${n}: ${t}`, x === w, { x, w }); };
  await eq('derrota 3 dá pontos', '12,3,12,3', 12, 3, 'me', 0, 0);
  await eq('derrota 3, quem perde é o p1', '3,12,8,17', 12, 3, 'op', 5, 5);
  await eq('derrota -3 tira', '12,-3,22,7', 12, -3, 'me', 10, 10);
  await eq('derrota -3 não passa de 0', '-2,12,0,12', 12, -3, 'op', 2, 0);
  await eq('derrota 0', '12,0,12,5', 12, 0, 'me', 0, 5);
  await eq('vitória negativa tira, até 0', '-4,3,0,3', -12, 3, 'me', 4, 0);
  await eq('sem valor na Economia: +25 e -10', '25,-10,25,20', null, null, 'me', 0, 30); }

// recálculo com as partidas já jogadas (ranking-recalcular-2026-12.sql)
await econ({ rankWinPts: 12, rankLosePts: 3 });
const recalc = () => db.exec(fs.readFileSync(sqlFile('ranking-recalcular-2026-12'), 'utf8'));
const gold0 = await one('select sum(gold + exp) from public.player');
await recalc(); await recalc();   // rodar duas vezes dá o mesmo
const all = (await db.query('select rating r, rank_w w, rank_l l from public.player union all select rating, rank_w, rank_l from public.bots')).rows.filter(x => x.w + x.l);
ok('recálculo: 12 por vitória e 3 por derrota', all.length === 3 && all.every(x => x.r === 12 * x.w + 3 * x.l), all);
ok('recálculo: conta todas as partidas', all.reduce((v, x) => v + x.w + x.l, 0) === 28, all);
ok('recálculo: não mexe em essências e EXP', await one('select sum(gold + exp) from public.player') === gold0);
await econ({ rankWinPts: 12, rankLosePts: -3 }); await recalc();
ok('recálculo com derrota negativa: ninguém abaixo de 0', await one('select min(rating) from public.player') >= 0);

console.log(fails.length ? 'FALHOU:\n' + fails.join('\n') : 'Economia (chances e energia): tudo certo');
process.exit(fails.length ? 1 : 0);
