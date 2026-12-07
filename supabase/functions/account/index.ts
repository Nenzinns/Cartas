// @ts-nocheck
/* Função account: logins da Família (controle parental). Precisa do supabase/family.sql.
   Publique no Supabase: Edge Functions → account → colar este arquivo → Deploy.
   Recebe de um jogador logado { action, ... }:
   - kid_create   { login, password }          conta principal cria um login da família (sem e-mail)
   - kid_password { kid, password }            responsável troca a senha de um login da família
   - kid_delete   { kid }                      responsável apaga um login da família (e todo o progresso dele)
   - emancipate   { kid, email, password, adult: true }    o responsável dá e-mail e senha a um login da família,
                                                que deixa de ser ligado à conta principal (o próprio login não pode)
   Os logins da família recebem um e-mail interno (que ninguém usa): <id>@familia.opentcg.invalid */
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const KID_DOMAIN = 'familia.opentcg.invalid';
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const fail = (error, why = '', status = 400) => reply({ error, why }, status);
const sqlErr = e => (String((e && e.message) || e).match(/[a-z_]+/) || ['servidor'])[0];
const okPass = p => typeof p === 'string' && p.length >= 6 && p.length <= 72;
const okMail = m => typeof m === 'string' && m.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m) && !m.toLowerCase().endsWith('@' + KID_DOMAIN);

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return fail('metodo', '', 405);
  const admin = createClient(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: auth, error: authErr } = await admin.auth.getUser(jwt);
  if (authErr || !auth || !auth.user) return fail('precisa_entrar', '', 401);
  const uid = auth.user.id;
  let b;
  try { b = await req.json(); } catch (e) { return fail('pedido_invalido'); }
  b = b || {};
  const owner = async kid => {
    if (typeof kid !== 'string' || kid.length > 40) return false;
    const { data } = await admin.rpc('family_owner', { p_parent: uid, p_kid: kid });
    return data === true;
  };

  if (b.action === 'kid_create') {
    const login = String(b.login || '').trim();
    if (!okPass(b.password)) return fail('senha_curta');
    const { error: e1 } = await admin.rpc('family_can_add', { p_parent: uid, p_login: login });
    if (e1) return fail(sqlErr(e1));
    const { data, error } = await admin.auth.admin.createUser({
      email: `${crypto.randomUUID()}@${KID_DOMAIN}`, password: b.password, email_confirm: true,
      user_metadata: { login }, app_metadata: { parent: uid },
    });
    if (error) return fail(/login_em_uso/.test(error.message) ? 'login_em_uso' : 'servidor', error.message);
    return reply({ ok: true, id: data.user.id, login });
  }

  if (b.action === 'kid_password') {
    if (!(await owner(b.kid))) return fail('sem_permissao', '', 403);
    if (!okPass(b.password)) return fail('senha_curta');
    const { error } = await admin.auth.admin.updateUserById(b.kid, { password: b.password });
    if (error) return fail('servidor', error.message);
    return reply({ ok: true });
  }

  if (b.action === 'kid_delete') {
    if (!(await owner(b.kid))) return fail('sem_permissao', '', 403);
    const { error } = await admin.auth.admin.deleteUser(b.kid);
    if (error) return fail('servidor', error.message);
    return reply({ ok: true });
  }

  if (b.action === 'emancipate') {
    const kid = b.kid;
    if (!(await owner(kid))) return fail('sem_permissao', '', 403);
    const { data: acc } = await admin.from('accounts').select('parent').eq('user_id', kid).maybeSingle();
    if (!acc || !acc.parent) return fail('nao_vinculada');
    if (b.adult !== true) return fail('nao_adulto');
    const email = String(b.email || '').trim().toLowerCase();
    if (!okMail(email)) return fail('email_invalido');
    if (!okPass(b.password)) return fail('senha_curta');
    const { data: who } = await admin.auth.admin.getUserById(kid);
    const meta = (who && who.user && who.user.app_metadata) || {};
    const { error } = await admin.auth.admin.updateUserById(kid, { email, password: b.password, email_confirm: true, app_metadata: { ...meta, parent: null } });
    if (error) return fail(/already|registered|exists/i.test(error.message) ? 'email_em_uso' : 'servidor', error.message);
    const { data, error: e2 } = await admin.rpc('family_free', { p_caller: uid, p_kid: kid });
    if (e2) return fail(sqlErr(e2), e2.message);
    return reply({ ok: true, login: data && data.login, email });
  }

  return fail('pedido_invalido');
});
