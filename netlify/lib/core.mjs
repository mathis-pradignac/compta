// Lewys · Pilotage financier : API sécurisée (comptes, connexion, stockage des données et des imports).
// Aucune variable d'environnement requise : les comptes (mots de passe chiffrés en scrypt) et la clé de
// signature des sessions sont conservés dans le store "auth". Indépendant de Netlify : reçoit trois stores
// ayant l'interface de Netlify Blobs.
import crypto from 'node:crypto';

const DOC_ID = /^(meta|tx-\d{4}-\d{2}|inv-[a-z0-9]{4,40})$/;
const FILE_ID = /^[a-z0-9]{6,40}$/;
const LOGIN_RE = /^[a-z0-9][a-z0-9._-]{1,39}$/;
const MAX_DOC = 2 * 1024 * 1024;   // 2 Mo par document JSON
const MAX_FILE = 5 * 1024 * 1024;  // 5 Mo par export archivé
const LOCK_AFTER = 5, LOCK_MIN = 15, IP_LOCK_AFTER = 20, MIN_PW = 8;
const TTL = 7 * 24 * 3600;         // durée d'une session : 7 jours

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();
const hmac = (key, s) => crypto.createHmac('sha256', key).update(s).digest();
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(a, b);
const SCRYPT = { N: 16384, r: 8, p: 1 };

export function hashPassword(password, salt = crypto.randomBytes(16)) {
  return `scrypt$${b64u(salt)}$${b64u(crypto.scryptSync(String(password), salt, 32, SCRYPT))}`;
}
function checkPassword(password, stored) {
  const [, salt, key] = String(stored).split('$');
  if (!salt || !key) return false;
  return same(crypto.scryptSync(String(password), Buffer.from(salt, 'base64url'), 32, SCRYPT), Buffer.from(key, 'base64url'));
}
const err = (status, message) => Object.assign(new Error(message), { status });

// Intégration dans un hub (iframe) : adresses des sites autorisés à afficher l'application.
const CSP_BASE = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'";
const SHARED_SUFFIX = /\.(netlify\.app|netlify\.com|vercel\.app|github\.io|pages\.dev|web\.app|firebaseapp\.com|herokuapp\.com|onrender\.com|azurewebsites\.net|webflow\.io|wixsite\.com|framer\.website)$/;
export function normOrigin(input) {
  let s = String(input || '').trim().replace(/\/+$/, '');
  if (!s) return null;
  if (!/^[a-z]+:\/\//i.test(s)) s = 'https://' + s;
  const wild = /^https:\/\/\*\.([a-z0-9-]+(\.[a-z0-9-]+)+)$/i.exec(s);
  if (wild) {
    const host = wild[1].toLowerCase();
    if (SHARED_SUFFIX.test('.' + host)) throw err(400, `« *.${host} » autoriserait n'importe quel site hébergé chez ce prestataire : indiquez l'adresse exacte du hub.`);
    return 'https://*.' + host;
  }
  let u; try { u = new URL(s); } catch { throw err(400, `Adresse invalide : « ${String(input).slice(0, 80)} ».`); }
  const local = /^(localhost|127\.0\.0\.1)$/.test(u.hostname);
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) throw err(400, `L'adresse doit commencer par https:// : « ${String(input).slice(0, 80)} ».`);
  if (u.username || u.password || !/^[a-z0-9.-]+$/i.test(u.hostname)) throw err(400, `Adresse invalide : « ${String(input).slice(0, 80)} ».`);
  return u.origin;
}

export function createApi({ data, files, auth, env = {}, loadPage = null }) {
  const insecure = env.COOKIE_INSECURE === '1';
  let secretCache = null;

  const json = (status, body, headers = {}) => new Response(JSON.stringify(body), {
    status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers },
  });
  // SameSite=None + Partitioned : la session fonctionne aussi quand l'application est affichée dans un hub (iframe).
  // La protection contre les requêtes d'un autre site reste assurée par l'en-tête X-Lewys et le contrôle d'origine.
  const cookie = (value, maxAge) => `lw_session=${value}; Path=/; HttpOnly; Max-Age=${maxAge}${insecure ? '; SameSite=Lax' : '; Secure; SameSite=None; Partitioned'}`;

  const getEmbed = async () => (await auth.get('embed', { type: 'json' })) || { origins: [] };
  let pageCache = null;
  async function embedPage(req) {
    if (!loadPage) return new Response('Introuvable', { status: 404 });
    if (!pageCache || Date.now() - pageCache.at > 60000) pageCache = { html: await loadPage(req), at: Date.now() };
    const { origins } = await getEmbed();
    const ancestors = ["'self'", ...origins].join(' ');
    return new Response(pageCache.html, { status: 200, headers: {
      'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
      'Content-Security-Policy': `${CSP_BASE}; frame-ancestors ${ancestors}`,
      'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
      'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    } });
  }
  async function embedApi(req, me) {
    if (req.method.toUpperCase() === 'GET') return json(200, await getEmbed());
    if (req.method.toUpperCase() !== 'PUT') throw err(405, 'Méthode non autorisée.');
    if (me.role !== 'admin') throw err(403, 'Réservé aux administrateurs.');
    const body = await readJson(req, 20000);
    const list = Array.isArray(body.origins) ? body.origins : [];
    if (list.length > 10) throw err(400, '10 adresses au maximum.');
    const origins = [...new Set(list.map(normOrigin).filter(Boolean))];
    const cfg = { origins, by: me.name, at: new Date().toISOString() };
    await auth.setJSON('embed', cfg);
    return json(200, cfg);
  }

  // clé de signature générée une seule fois, puis conservée dans le store
  async function secret() {
    if (secretCache) return secretCache;
    let s = await auth.get('secret', { type: 'json' });
    if (!s || !s.k) {
      await auth.setJSON('secret', { k: b64u(crypto.randomBytes(48)), at: new Date().toISOString() }, { onlyIfNew: true });
      s = await auth.get('secret', { type: 'json' });
    }
    return (secretCache = s.k);
  }
  const getUsers = async () => (await auth.get('users', { type: 'json' })) || {};
  const saveUsers = (u) => auth.setJSON('users', u);
  const pub = (u) => ({ name: u.name, role: u.role });
  const pwv = (u, key) => b64u(sha(u.hash + '|' + key)).slice(0, 12); // change avec le mot de passe : les anciennes sessions tombent

  async function sign(u) {
    const key = await secret(), now = Math.floor(Date.now() / 1000);
    const payload = b64u(JSON.stringify({ u: u.name.toLowerCase(), v: pwv(u, key), exp: now + TTL }));
    return payload + '.' + b64u(hmac(key, payload));
  }
  async function session(req) {
    const m = (req.headers.get('cookie') || '').match(/(?:^|;\s*)lw_session=([^;]+)/);
    if (!m) return null;
    const key = await secret();
    const [payload, sig] = m[1].split('.');
    if (!payload || !sig || !same(Buffer.from(sig), Buffer.from(b64u(hmac(key, payload))))) return null;
    let p; try { p = JSON.parse(Buffer.from(payload, 'base64url').toString()); } catch { return null; }
    const u = (await getUsers())[p.u];
    if (!u || p.v !== pwv(u, key) || !(p.exp > Date.now() / 1000)) return null;
    return u;
  }
  const maskIp = (ip) => !ip ? '' : ip.includes(':') ? ip.split(':').slice(0, 3).join(':') + ':…' : ip.split('.').slice(0, 2).join('.') + '.x.x';
  async function log(entry) {
    try { const L = (await auth.get('log', { type: 'json' })) || []; L.unshift(entry); await auth.setJSON('log', L.slice(0, 60)); } catch {}
  }
  async function readJson(req, max) {
    const text = await req.text();
    if (text.length > max) throw err(413, 'Document trop volumineux.');
    let v; try { v = JSON.parse(text); } catch { throw err(400, 'Requête invalide.'); }
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw err(400, 'Requête invalide.');
    return v;
  }
  function checkNew(login, password) {
    if (!LOGIN_RE.test(login)) throw err(400, 'Identifiant : 2 à 40 caractères, lettres minuscules, chiffres, point, tiret ou tiret bas.');
    if (String(password || '').length < MIN_PW) throw err(400, `Le mot de passe doit contenir au moins ${MIN_PW} caractères.`);
    if (String(password).length > 200) throw err(400, 'Mot de passe trop long.');
  }
  async function openSession(u, ip, status = 200) {
    await log({ at: new Date().toISOString(), u: u.name, ok: true, ip: maskIp(ip) });
    return json(status, { user: pub(u) }, { 'Set-Cookie': cookie(await sign(u), TTL) });
  }

  async function login(req, ip) {
    const body = await readJson(req, 4096);
    const name = String(body.login || '').trim().toLowerCase().slice(0, 80);
    const password = String(body.password || '').slice(0, 200);
    const kU = 'fail-u-' + b64u(sha(name)).slice(0, 24), kI = 'fail-ip-' + b64u(sha(ip || '?')).slice(0, 24);
    const now = Date.now();
    const [fu, fi] = await Promise.all([auth.get(kU, { type: 'json' }), auth.get(kI, { type: 'json' })]);
    const locked = [fu, fi].find((f) => f && f.until > now);
    if (locked) return json(429, { error: `Trop de tentatives. Réessayez dans ${Math.ceil((locked.until - now) / 60000)} min.` });
    const users = await getUsers();
    const u = users[name];
    // même coût de calcul que l'identifiant existe ou non
    const ok = u ? checkPassword(password, u.hash) : (crypto.scryptSync(password, 'lewys-leurre', 32, SCRYPT), false);
    if (!ok) {
      const bump = (f, lim) => { const fresh = f && (f.until > now || (!f.until && now - (f.at || 0) < 3600000)); const n = (fresh ? f.n : 0) + 1; return { n, at: now, until: n >= lim ? now + LOCK_MIN * 60000 : 0 }; };
      await Promise.all([auth.setJSON(kU, bump(fu, LOCK_AFTER)), auth.setJSON(kI, bump(fi, IP_LOCK_AFTER))]);
      await log({ at: new Date().toISOString(), u: name, ok: false, ip: maskIp(ip) });
      return json(401, { error: 'Identifiant ou mot de passe incorrect.' });
    }
    await Promise.all([fu ? auth.delete(kU) : null, fi ? auth.delete(kI) : null]);
    users[name] = { ...u, last: new Date().toISOString() };
    await saveUsers(users);
    return openSession(users[name], ip);
  }

  // premier accès : création du compte administrateur, possible uniquement tant qu'aucun compte n'existe
  async function setup(req, ip) {
    if (Object.keys(await getUsers()).length) return json(409, { error: 'Le compte administrateur existe déjà. Connectez-vous.' });
    const body = await readJson(req, 4096);
    const login = String(body.login || '').trim().toLowerCase(), password = String(body.password || '');
    checkNew(login, password);
    const u = { name: login, role: 'admin', hash: hashPassword(password), created: new Date().toISOString(), by: login, last: new Date().toISOString() };
    await auth.setJSON('users', { [login]: u }, { onlyIfNew: true });
    const check = await getUsers();
    if (!check[login] || check[login].hash !== u.hash) return json(409, { error: 'Un compte a déjà été créé. Connectez-vous.' });
    return openSession(u, ip, 201);
  }

  async function usersApi(req, me, sub) {
    const method = req.method.toUpperCase();
    const users = await getUsers();
    const list = () => Object.values(users).map((u) => ({ name: u.name, role: u.role, created: u.created, by: u.by, last: u.last || null })).sort((a, b) => a.name.localeCompare(b.name));
    if (sub === 'me/password' && method === 'PUT') { // tout utilisateur : changer son propre mot de passe
      const b = await readJson(req, 4096);
      const mine = users[me.name.toLowerCase()];
      if (!checkPassword(String(b.current || ''), mine.hash)) throw err(400, 'Mot de passe actuel incorrect.');
      checkNew(mine.name, b.password);
      users[mine.name] = { ...mine, hash: hashPassword(b.password) };
      await saveUsers(users);
      return json(200, { ok: true }, { 'Set-Cookie': cookie(await sign(users[mine.name]), TTL) });
    }
    if (me.role !== 'admin') throw err(403, 'Réservé aux administrateurs.');
    const admins = () => Object.values(users).filter((u) => u.role === 'admin').length;
    if (!sub && method === 'GET') return json(200, { users: list() });
    if (!sub && method === 'POST') {
      const b = await readJson(req, 4096);
      const login = String(b.login || '').trim().toLowerCase();
      checkNew(login, b.password);
      if (users[login]) throw err(409, 'Cet identifiant existe déjà.');
      users[login] = { name: login, role: b.role === 'admin' ? 'admin' : 'user', hash: hashPassword(b.password), created: new Date().toISOString(), by: me.name };
      await saveUsers(users);
      return json(201, { users: list() });
    }
    const target = users[decodeURIComponent(sub || '').toLowerCase()];
    if (!target) throw err(404, 'Utilisateur introuvable.');
    if (method === 'PUT') {
      const b = await readJson(req, 4096);
      const next = { ...target };
      if (b.password !== undefined) { checkNew(target.name, b.password); next.hash = hashPassword(b.password); }
      if (b.role !== undefined) {
        next.role = b.role === 'admin' ? 'admin' : 'user';
        if (target.role === 'admin' && next.role !== 'admin' && admins() < 2) throw err(400, 'Il faut garder au moins un administrateur.');
      }
      users[target.name] = next;
      await saveUsers(users);
      return json(200, { users: list() });
    }
    if (method === 'DELETE') {
      if (target.name === me.name.toLowerCase()) throw err(400, 'Vous ne pouvez pas supprimer votre propre compte.');
      if (target.role === 'admin' && admins() < 2) throw err(400, 'Il faut garder au moins un administrateur.');
      delete users[target.name];
      await saveUsers(users);
      return json(200, { users: list() });
    }
    throw err(404, 'Route inconnue.');
  }

  return async function handle(req, ctx = {}) {
    const url = new URL(req.url);
    const path = url.pathname.replace(/^\/api\/?/, '').replace(/\/+$/, '');
    const method = req.method.toUpperCase();
    try {
      if (url.pathname.replace(/\/+$/, '') === '/embed') return method === 'GET' || method === 'HEAD' ? await embedPage(req) : json(405, { error: 'Méthode non autorisée.' });
      if (method !== 'GET' && method !== 'HEAD') {
        // anti-CSRF : en-tête dédié (impossible depuis un autre site sans CORS) et même origine
        const origin = req.headers.get('origin');
        if (req.headers.get('x-lewys') !== '1' || (origin && origin !== url.origin)) return json(403, { error: 'Requête refusée.' });
      }
      if (path === 'health' && method === 'GET') { await secret(); return json(200, { ok: true, message: 'Fonction serveur et stockage opérationnels.', comptes: Object.keys(await getUsers()).length > 0 }); }
      if (path === 'login' && method === 'POST') return await login(req, ctx.ip);
      if (path === 'setup' && method === 'POST') return await setup(req, ctx.ip);
      if (path === 'logout' && method === 'POST') return json(200, { ok: true }, { 'Set-Cookie': cookie('', 0) });

      const me = await session(req);
      if (!me) return json(401, { error: 'Non connecté.', setup: !Object.keys(await getUsers()).length });
      if (path === 'me') return json(200, { user: pub(me) });
      if (path === 'log' && method === 'GET') return json(200, { log: (await auth.get('log', { type: 'json' })) || [] });
      if (path === 'users' || path.startsWith('users/')) return await usersApi(req, me, path.slice(6));
      if (path === 'embed') return await embedApi(req, me);

      if (path === 'docs' && method === 'GET') {
        const { blobs } = await data.list();
        const ids = blobs.map((b) => b.key).filter((k) => DOC_ID.test(k));
        const vals = await Promise.all(ids.map((k) => data.get(k, { type: 'json' })));
        const docs = {};
        ids.forEach((k, i) => { if (vals[i] != null) docs[k] = vals[i]; });
        return json(200, { docs });
      }
      let m = path.match(/^docs\/([^/]+)$/);
      if (m) {
        const id = m[1];
        if (!DOC_ID.test(id)) return json(400, { error: 'Identifiant de document invalide.' });
        if (method === 'PUT') { await data.setJSON(id, await readJson(req, MAX_DOC)); return json(200, { ok: true }); }
        if (method === 'DELETE') { await data.delete(id); return json(200, { ok: true }); }
        if (method === 'GET') { const v = await data.get(id, { type: 'json' }); return v == null ? json(404, { error: 'Introuvable.' }) : json(200, v); }
      }
      m = path.match(/^files\/([^/]+)$/);
      if (m) {
        const id = m[1];
        if (!FILE_ID.test(id)) return json(400, { error: 'Identifiant de fichier invalide.' });
        if (method === 'PUT') {
          const buf = await req.arrayBuffer();
          if (buf.byteLength > MAX_FILE) return json(413, { error: 'Fichier trop volumineux (5 Mo maximum).' });
          let name = 'export'; try { name = decodeURIComponent(req.headers.get('x-file-name') || 'export').slice(0, 160); } catch {}
          await files.set(id, buf, { metadata: { name, by: me.name, at: new Date().toISOString(), size: buf.byteLength } });
          return json(200, { ok: true });
        }
        if (method === 'GET') {
          const r = await files.getWithMetadata(id, { type: 'arrayBuffer' });
          if (!r || r.data == null) return json(404, { error: 'Fichier introuvable.' });
          const md = r.metadata || {};
          return new Response(r.data, { status: 200, headers: { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(md.name || 'export')}`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } });
        }
      }
      return json(404, { error: 'Route inconnue.' });
    } catch (e) {
      if (e && e.status) return json(e.status, { error: e.message });
      console.error(e);
      return json(500, { error: 'Erreur serveur.' });
    }
  };
}
