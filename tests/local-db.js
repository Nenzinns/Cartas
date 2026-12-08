// Banco LOCAL para testar o jogo sem o Supabase: roda o Postgres de verdade dentro da página (PGlite)
// com os arquivos supabase/*.sql e liga o jogo nele (SB.rpc). Só para teste no navegador, em localhost.
// No console:  await import('./tests/local-db.js').then(m => m.start())   e depois   asUser('ana', 'Ana')
// Jogadores de teste: ana, beto, caio. Não cobre o tempo real nem a função pvp-move (use tests/fake-pvp-server.js).
export const FILES = 'schema economy catalog cards pvp pvp-server missions pvp-timer pvp-grants dev-content matchmaking ranking social open-packs wonder missions-more'.split(' ');
export const U = { ana: '11111111-1111-4111-8111-111111111111', beto: '22222222-2222-4222-8222-222222222222', caio: '33333333-3333-4333-8333-333333333333' };
export async function start() {
  const { PGlite } = await import('https://cdn.jsdelivr.net/npm/@electric-sql/pglite@0.2.17/dist/index.js');
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create schema storage; create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
    create publication supabase_realtime;`);
  for (const f of FILES) await db.exec(await (await fetch(`${f === 'catalog' ? 'tests/test-catalog' : 'supabase/' + f}.sql?${Date.now()}`)).text());
  await db.query(`insert into auth.users values ($1,'ana'),($2,'beto'),($3,'caio')`, Object.values(U));
  window.__db = db; window.U = U;
  window.asUser = (k, name) => { ONLINE.user = { id: U[k], email: k + '@teste' }; S.name = name || k; };
  SB.rpc = async (fn, args = {}) => {
    await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [ONLINE.user ? ONLINE.user.id : '']);
    const ks = Object.keys(args), vals = ks.map(k => (args[k] !== null && typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k]));
    try { const r = await db.query(`select public.${fn}(${ks.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as v`, vals); return { data: r.rows[0].v, error: null }; }
    catch (e) { return { data: null, error: { message: e.message } }; }
  };
  ONLINE.econ = true;
  for (const [k, n] of [['beto', 'Beto'], ['caio', 'Caio'], ['ana', 'Ana']]) { window.asUser(k, n); await SB.rpc('social_touch', { p_name: n }); }
  return db;
}
