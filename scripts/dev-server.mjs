// Serveur de développement local, sans compte Netlify : `npm run dev` puis http://localhost:8888
// Sert les fichiers du site et l'API /api/* avec un stockage sur disque (dossier .data/, ignoré par git).
// Au premier accès, l'écran de connexion propose de créer le compte administrateur.
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { createApi } from '../netlify/lib/core.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = { COOKIE_INSECURE: '1', ...process.env };

class FileStore {
  constructor(name) { this.dir = path.join(root, '.data', name); fs.mkdirSync(this.dir, { recursive: true }); }
  p(k) { return path.join(this.dir, encodeURIComponent(k)); }
  async get(k, { type } = {}) {
    try { const b = await fsp.readFile(this.p(k)); return type === 'json' ? JSON.parse(b) : type === 'arrayBuffer' ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : b.toString(); }
    catch { return null; }
  }
  async getWithMetadata(k, opts = {}) {
    const data = await this.get(k, opts); if (data == null) return null;
    let metadata = {}; try { metadata = JSON.parse(await fsp.readFile(this.p(k) + '.meta', 'utf8')); } catch {}
    return { data, metadata, etag: '' };
  }
  async setJSON(k, v, { onlyIfNew } = {}) {
    try { await fsp.writeFile(this.p(k), JSON.stringify(v), { flag: onlyIfNew ? 'wx' : 'w' }); return { modified: true }; }
    catch (e) { if (e.code === 'EEXIST') return { modified: false }; throw e; }
  }
  async set(k, v, { metadata } = {}) {
    await fsp.writeFile(this.p(k), Buffer.from(v instanceof ArrayBuffer ? new Uint8Array(v) : v));
    if (metadata) await fsp.writeFile(this.p(k) + '.meta', JSON.stringify(metadata));
  }
  async delete(k) { await fsp.rm(this.p(k), { force: true }); await fsp.rm(this.p(k) + '.meta', { force: true }); }
  async list() { return { blobs: (await fsp.readdir(this.dir)).filter((f) => !f.endsWith('.meta')).map((f) => ({ key: decodeURIComponent(f), etag: '' })) }; }
}

const api = createApi({ data: new FileStore('compta'), files: new FileStore('imports'), auth: new FileStore('auth'), env, loadPage: () => fsp.readFile(path.join(root, 'index.html'), 'utf8') });
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon', '.webp': 'image/webp' };
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'";

http.createServer(async (req, res) => {
  try {
    const host = req.headers.host || 'localhost';
    if (req.url.startsWith('/api/') || /^\/embed\/?(\?|$)/.test(req.url)) {
      const r = new Request('http://' + host + req.url, {
        method: req.method, headers: req.headers,
        body: ['GET', 'HEAD'].includes(req.method) ? undefined : Readable.toWeb(req), duplex: 'half',
      });
      const out = await api(r, { ip: req.socket.remoteAddress });
      const headers = {};
      out.headers.forEach((v, k) => { if (k !== 'set-cookie') headers[k] = v; });
      const cookies = out.headers.getSetCookie ? out.headers.getSetCookie() : [];
      if (cookies.length) headers['set-cookie'] = cookies;
      res.writeHead(out.status, headers);
      res.end(Buffer.from(await out.arrayBuffer()));
      return;
    }
    let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (rel === '/') rel = '/index.html';
    const file = path.join(root, rel);
    if (!file.startsWith(root + path.sep) || /[\\/]\.|node_modules|netlify[\\/]|scripts[\\/]/.test(path.relative(root, file))) { res.writeHead(404); res.end(); return; }
    const body = await fsp.readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff' });
    res.end(body);
  } catch {
    res.writeHead(404); res.end('Introuvable');
  }
}).listen(Number(env.PORT) || 8888, () => console.log(`Pilotage comptable : http://localhost:${Number(env.PORT) || 8888}`));
