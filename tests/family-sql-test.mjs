/* Teste do supabase/family.sql (login e Família) num Postgres de verdade rodando no Node (PGlite).
   Rode com:  npm install --no-save @electric-sql/pglite@0.2.17  e depois  node tests/family-sql-test.mjs
   A senha do auth.users é simulada (crypt de mentira): 'hash:<senha>'. */
import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
import path from 'path'; import { fileURLToPath } from 'url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'supabase') + '/';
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
for (const f of 'schema economy catalog cards pvp pvp-server missions pvp-timer pvp-grants dev-content matchmaking ranking social open-packs wonder family'.split(' ')) {
  try { await db.exec(fs.readFileSync(f === 'catalog' ? path.join(root, '..', 'tests', 'test-catalog.sql') : root + f + '.sql', 'utf8')); } catch (e) { console.log('ERRO', f, e.message); process.exit(1); }
}
await db.exec(fs.readFileSync(root + 'family.sql', 'utf8')); // de novo: pode rodar duas vezes
const as = u => db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [u || '']);
const call = async (u, sql, args = []) => { await as(u); try { const r = await db.query(sql, args); return r.rows[0] ? Object.values(r.rows[0])[0] : null; } catch (e) { return { ERR: e.message }; } };
const fails = []; const ok = (name, cond, info) => { if (!cond) fails.push(name + ' ' + JSON.stringify(info)); };
const id = () => crypto.randomUUID();
const newUser = async (email, pass, meta = {}, app = {}) => {
  const u = id();
  try { await db.query(`insert into auth.users values ($1, $2, $3, $4, $5)`, [u, email, 'hash:' + pass, JSON.stringify(meta), JSON.stringify(app)]); return u; }
  catch (e) { return { ERR: e.message }; }
};

// cadastro com login e 18 anos
const P = await newUser('mae@x.com', 'segredo1', { login: 'Mae.Silva', adult: true });
ok('cadastro', typeof P === 'string', P);
let r = await newUser('outra@x.com', 'abc123', { login: 'mae.silva' }); ok('login repetido (maiúsculas)', r.ERR && /login_em_uso/.test(r.ERR), r);
r = await newUser('o2@x.com', 'abc123', { login: 'a@b' }); ok('login inválido', r.ERR && /login_invalido/.test(r.ERR), r);
const OLD = await newUser('antigo@x.com', 'abc123'); ok('conta sem login', typeof OLD === 'string', OLD);
r = await call('', `select public.login_free('mae.silva')`); ok('login_free em uso', r === 'em_uso', r);
r = await call('', `select public.login_free('x')`); ok('login_free inválido', r === 'invalido', r);
r = await call('', `select public.login_free('novo_login')`); ok('login_free ok', r === 'ok', r);
// entrar pelo login
r = await call('', `select public.login_email('MAE.SILVA', 'segredo1')`); ok('entrar pelo login', r === 'mae@x.com', r);
r = await call('', `select public.login_email('mae.silva', 'errada')`); ok('senha errada', r === null, r);
for (let i = 0; i < 8; i++) await call('', `select public.login_email('mae.silva', 'errada')`);
r = await call('', `select public.login_email('mae.silva', 'segredo1')`); ok('bloqueio após erros', r && r.ERR && /muitas_tentativas/.test(r.ERR), r);
await db.exec(`update public.login_fails set at = now() - interval '11 minutes'`);
r = await call('', `select public.login_email('mae.silva', 'segredo1')`); ok('desbloqueia depois', r === 'mae@x.com', r);
// minha conta
r = await call(P, `select public.account_me()`); ok('account_me', r.login === 'Mae.Silva' && r.adult && !r.kid && r.kids.length === 0 && r.max === 20, r);
r = await call(OLD, `select public.account_me()`); ok('account_me sem login', r.login === null && !r.adult, r);
r = await call(OLD, `select public.family_can_add($1, 'filho')`, [OLD]); ok('sem login não cria', r && r.ERR && /sem_login/.test(r.ERR), r);
r = await call(OLD, `select public.account_set_login('mae.silva', false)`); ok('escolher login em uso', r.ERR && /login_em_uso/.test(r.ERR), r);
r = await call(OLD, `select public.account_set_login('Antigo', false)`); ok('escolher login', r.login === 'Antigo' && !r.adult, r);
r = await call(OLD, `select public.family_can_add($1, 'filho')`, [OLD]); ok('sem 18 não cria', r && r.ERR && /nao_adulto/.test(r.ERR), r);
r = await call(OLD, `select public.account_set_login('', true)`); ok('confirmar 18', r.login === 'Antigo' && r.adult, r);
// família
r = await call(P, `select public.family_can_add($1, 'Joao')`, [P]); ok('pode criar', r === null || r === '', r);
const K = await newUser('k1@familia.opentcg.invalid', 'kid123', { login: 'Joao', adult: true }, { parent: P });
ok('criar login filho', typeof K === 'string', K);
const K0 = await newUser('k0@familia.opentcg.invalid', 'kid123', { login: 'Depois' }); // como o Supabase faz: app_metadata gravado depois
await db.query(`update auth.users set raw_app_meta_data = $2 where id = $1`, [K0, JSON.stringify({ provider: 'email', parent: P })]);
r = await call(K0, `select public.account_me()`); ok('vínculo gravado depois', r.kid && r.parent_login === 'Mae.Silva', r);
await db.query(`delete from auth.users where id = $1`, [K0]);
r = await call(P, `select public.account_me()`); ok('lista de filhos', r.kids.length === 1 && r.kids[0].login === 'Joao', r);
r = await call(K, `select public.account_me()`); ok('filho vinculado', r.kid && r.parent_login === 'Mae.Silva' && !r.adult, r);
r = await call(K, `select public.family_can_add($1, 'neto')`, [K]); ok('filho não cria', r && r.ERR && /conta_vinculada/.test(r.ERR), r);
r = await call('', `select public.login_email('joao', 'kid123')`); ok('filho entra pelo login', r === 'k1@familia.opentcg.invalid', r);
r = await call('', `select public.family_owner($1, $2)`, [P, K]); ok('dono', r === true, r);
r = await call('', `select public.family_owner($1, $2)`, [OLD, K]); ok('não dono', r === false, r);
r = await newUser('falso@x.com', 'abc123', { login: 'Falso', parent: P }); // parent em user_metadata não vale
r = await call(P, `select public.account_me()`); ok('parent só pelo servidor', r.kids.length === 1, r);
// controle parental
const F = await newUser('f@familia.opentcg.invalid', 'kid123', { login: 'Filha' }, { parent: P });
const AD = await newUser('adulto@x.com', 'abc123', { login: 'Adulto', adult: true });
for (const [u, n] of [[P, 'Mae'], [F, 'Filha'], [AD, 'Adulto']]) await call(u, `select public.social_touch($1)`, [n]);
r = await call(P, `select public.account_me()`); const fk = r.kids.find(k => k.login === 'Filha');
ok('controles padrão', fk.controls.pvp === 'friends' && fk.controls.friends && fk.today === 0, fk);
r = await call(AD, `select public.family_controls_set($1, '{"pvp":"off"}')`, [F]); ok('estranho não muda controles', r.ERR && /sem_permissao/.test(r.ERR), r);
const setC = c => call(P, `select public.family_controls_set($1, $2)`, [F, JSON.stringify(c)]);
r = await setC({ pvp: 'friends', friends: false, guild: false, trade: true, rename: false, minutes: 0 }); ok('mudar controles', r.kids.find(k => k.login === 'Filha').controls.friends === false, r);
const codeAD = (await call(AD, `select public.social_touch('Adulto')`)).code;
const codeF = (await call(F, `select public.social_touch('Filha')`)).code;
r = await call(F, `select public.friend_request($1)`, [codeAD]); ok('filha sem amigos', r.ERR && /controle_pais_friends/.test(r.ERR), r);
r = await call(AD, `select public.friend_request($1)`, [codeF]); ok('não recebe pedido', r.ERR && /controle_pais_friends/.test(r.ERR), r);
r = await call(F, `select public.guild_create('Clube', 'fogo', '#ff0000', true)`); ok('filha sem guilda', r.ERR && /controle_pais_guild/.test(r.ERR), r);
r = await call(F, `select public.pvp_queue('Filha', '["serpe"]'::jsonb)`); ok('fila só liberado', r.ERR && /controle_pais_pvp_queue/.test(r.ERR), r);
r = await call(F, `select public.pvp_create('Filha', '["serpe"]'::jsonb)`); ok('código com só amigos', r && r.code, r);
r = await call(AD, `select public.pvp_join($1, 'Adulto', '["serpe"]'::jsonb)`, [r.code]); ok('estranho não entra', r.ERR && /controle_pais_amigos/.test(r.ERR), r);
await setC({ pvp: 'off', friends: true, guild: true, trade: true, rename: false, minutes: 0 });
r = await call(F, `select public.pvp_create('Filha', '["serpe"]'::jsonb)`); ok('pvp desligado', r.ERR && /controle_pais_pvp/.test(r.ERR), r);
r = await call(F, `select public.friend_request($1)`, [codeAD]); ok('amigos liberados', r && r.requested, r);
r = await call(F, `select public.social_touch('Outro nome')`); r = (await db.query(`select pname from public.player where user_id = $1`, [F])).rows[0].pname;
ok('nome travado', r === 'Filha', r);
await setC({ pvp: 'all', friends: true, guild: true, trade: true, rename: true, minutes: 0 });
r = await call(F, `select public.social_touch('Outro nome')`); r = (await db.query(`select pname from public.player where user_id = $1`, [F])).rows[0].pname;
ok('nome liberado', r === 'Outro nome', r);
// tempo
await db.query(`update public.player set last_seen = now() - interval '90 seconds' where user_id = $1`, [F]);
await call(F, `select public.social_touch('Outro nome')`);
r = (await db.query(`select secs from public.kid_play where user_id = $1`, [F])).rows[0]; ok('conta o tempo', r && r.secs >= 85 && r.secs <= 95, r);
await db.query(`update public.player set last_seen = now() - interval '2 hours' where user_id = $1`, [F]);
await call(F, `select public.social_touch('Outro nome')`);
r = (await db.query(`select secs from public.kid_play where user_id = $1`, [F])).rows[0]; ok('pausa longa conta só 2 min', r.secs <= 215, r);
await setC({ pvp: 'all', minutes: 1 });
r = await call(F, `select public.account_me()`); ok('tempo esgotado', r.block === 'tempo' && r.today >= 1 && r.controls.minutes === 1, r);
r = await call(F, `select public.pvp_create('Filha', '["serpe"]'::jsonb)`); ok('sem pvp fora do tempo', r.ERR && /tempo_esgotado/.test(r.ERR), r);
r = await call(F, `select 1 from (select game.save(p) from public.player p where user_id = $1) x`, [F]); ok('salvar sem mudar passa', !(r && r.ERR), r);
await as(F); r = await db.query(`update public.player set gold = gold + 5 where user_id = $1`, [F]).catch(e => ({ ERR: e.message })); ok('sem essências fora do tempo', r.ERR && /tempo_esgotado/.test(r.ERR), r);
const h = (await db.query(`select extract(hour from now() at time zone 'America/Sao_Paulo')::int as h`)).rows[0].h;
await setC({ pvp: 'all', minutes: 0, hour_from: (h + 1) % 24, hour_to: (h + 2) % 24 });
r = await call(F, `select public.account_me()`); ok('fora do horário', r.block === 'horario', r);
await setC({ pvp: 'all', minutes: 0, hour_from: h, hour_to: (h + 1) % 24 });
r = await call(F, `select public.account_me()`); ok('dentro do horário', r.block === null, r);
r = await call(AD, `select public.account_me()`); ok('adulto sem controles', r.block === null && r.controls === null, r);
await db.query(`delete from auth.users where id = $1`, [F]);

// limite
for (let i = 2; i <= 20; i++) await newUser(`k${i}@f.invalid`, 'kid123', { login: 'filho' + i }, { parent: P });
r = await call(P, `select public.family_can_add($1, 'filho21')`, [P]); ok('limite 20', r && r.ERR && /limite_familia/.test(r.ERR), r);
// emancipar
r = await call('', `select public.family_free($1, $2)`, [OLD, K]); ok('estranho não emancipa', r.ERR && /sem_permissao/.test(r.ERR), r);
r = await call('', `select public.family_free($1, $2)`, [K, K]); ok('filho não se emancipa', r.ERR && /sem_permissao/.test(r.ERR), r);
r = await call('', `select public.family_free($1, $2)`, [P, K]); ok('mãe emancipa', r.ok && r.login === 'Joao', r);
r = await call(K, `select public.account_me()`); ok('independente', !r.kid && r.adult, r);
r = await call(P, `select public.account_me()`); ok('saiu da família', r.kids.length === 19, r);
r = await call('', `select public.family_free($1, $2)`, [P, K]); ok('já independente', r.ERR && /nao_vinculada/.test(r.ERR), r);
// permissões
const can = async (role, fn) => (await db.query(`select has_function_privilege($1, $2, 'execute') as v`, [role, fn])).rows[0].v;
ok('anon login_email', await can('anon', 'public.login_email(text, text)'));
ok('anon sem account_me', !(await can('anon', 'public.account_me()')));
ok('usuário sem family_free', !(await can('authenticated', 'public.family_free(uuid, uuid)')));
ok('usuário sem family_can_add', !(await can('authenticated', 'public.family_can_add(uuid, text)')));
// apagar o filho apaga o login
const K2 = (await call(P, `select public.account_me()`)).kids[0].id;
await db.query(`delete from auth.users where id = $1`, [K2]);
r = await call(P, `select public.account_me()`); ok('apagar filho', r.kids.length === 18, r);
console.log(fails.length ? 'FALHAS:\n' + fails.join('\n') : 'TUDO OK');
if (fails.length) process.exit(1);
