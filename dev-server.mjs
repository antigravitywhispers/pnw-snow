#!/usr/bin/env node
// Zero-dependency local dev server mirroring Cloudflare Pages (`public/` + `functions/api/*.js`)
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const API_DIR = path.join(__dirname, 'functions', 'api');
const PORT = Number(process.env.PORT || 8788);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

// Simple in-memory KV shim for local testing of /api/intel*
const memKv = new Map();
const localKv = {
  async get(key, type) {
    const val = memKv.get(key) ?? null;
    if (val === null) return null;
    return type === 'json' ? JSON.parse(val) : val;
  },
  async put(key, value) {
    memKv.set(key, typeof value === 'string' ? value : JSON.stringify(value));
  },
};

const env = { ...process.env, INTEL_KV: localKv };

const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
    if (urlObj.pathname.startsWith('/api/')) {
      const slug = urlObj.pathname.slice('/api/'.length).replace(/\/+$/, '');
      const candidates = [
        path.join(API_DIR, `${slug}.js`),
        path.join(API_DIR, slug, 'index.js'),
      ];
      let fnFile = null;
      for (const c of candidates) {
        try {
          await fs.access(c);
          fnFile = c;
          break;
        } catch {}
      }
      if (!fnFile) {
        res.writeHead(404, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'API route not found' }));
        return;
      }
      const mod = await import(`${pathToFileURL(fnFile).href}?t=${Date.now()}`);
      const chunks = [];
      for await (const ch of req) chunks.push(ch);
      const body = chunks.length ? Buffer.concat(chunks) : undefined;
      const webReq = new Request(urlObj.toString(), {
        method: req.method,
        headers: req.headers,
        body: req.method === 'GET' || req.method === 'HEAD' ? undefined : body,
      });
      const handler =
        mod[`onRequest${req.method[0].toUpperCase()}${req.method.slice(1).toLowerCase()}`] ||
        mod.onRequest;
      if (!handler) {
        res.writeHead(405, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'Method not allowed' }));
        return;
      }
      const webRes = await handler({ request: webReq, env, params: {} });
      res.writeHead(webRes.status, Object.fromEntries(webRes.headers.entries()));
      const buf = Buffer.from(await webRes.arrayBuffer());
      res.end(buf);
      return;
    }

    let filePath = path.join(PUBLIC_DIR, urlObj.pathname === '/' ? 'index.html' : urlObj.pathname);
    if (!filePath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    const stat = await fs.stat(filePath).catch(() => null);
    if (!stat || stat.isDirectory()) {
      filePath = path.join(PUBLIC_DIR, 'index.html');
    }
    const ext = path.extname(filePath).toLowerCase();
    const content = await fs.readFile(filePath);
    res.writeHead(200, { 'content-type': MIME[ext] || 'application/octet-stream' });
    res.end(content);
  } catch (err) {
    console.error('[dev-server]', err);
    res.writeHead(500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: String(err?.message || err) }));
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`PNW Snow Hub dev server running at http://127.0.0.1:${PORT}/`);
});
