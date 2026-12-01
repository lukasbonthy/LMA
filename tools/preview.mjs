import { randomUUID } from 'node:crypto';
import { createReadStream, mkdirSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import application from '../dist/server/index.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const assets = path.join(root, 'dist/client');
const data = path.resolve(process.env.DATA_DIR || path.join(root, '.data'));
mkdirSync(data, { recursive: true });
const db = new DatabaseSync(path.join(data, 'wisdom.sqlite'));
db.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; BEGIN IMMEDIATE');
try {
  if (db.prepare('PRAGMA user_version').get().user_version === 0) {
    db.exec(readFileSync(path.join(root, 'drizzle/0000_wisdom_activity.sql'), 'utf8'));
    db.exec('PRAGMA user_version = 1');
  }
  db.exec('COMMIT');
} catch (error) {
  db.exec('ROLLBACK');
  throw error;
}

const DB = {
  prepare(sql) {
    return { bind: (...args) => ({ statement: db.prepare(sql), args }) };
  },
  async batch(statements) {
    db.exec('BEGIN');
    try {
      const rows = statements.map(({ statement, args }) => ({ results: statement.all(...args) }));
      db.exec('COMMIT');
      return rows;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  },
};

const types = {
  html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css',
  json: 'application/json', svg: 'image/svg+xml', webp: 'image/webp', jpg: 'image/jpeg',
  png: 'image/png', ico: 'image/x-icon', woff: 'font/woff', woff2: 'font/woff2',
  mp3: 'audio/mpeg', mp4: 'video/mp4', m4a: 'audio/mp4', wav: 'audio/wav',
  webm: 'video/webm', vtt: 'text/vtt',
};

function visitor(req, res, url) {
  const cookie = /(?:^|;\s*)lma_visitor=([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})(?:;|$)/i;
  const existing = cookie.exec(req.headers.cookie || '');
  if (existing) return existing[1];
  const id = randomUUID();
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  res.setHeader('Set-Cookie', 'lma_visitor=' + id + '; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax' + secure);
  return id;
}

function staticFile(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  const file = path.resolve(assets, '.' + decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
  const stat = file.startsWith(assets + path.sep) && statSync(file, { throwIfNoEntry: false });
  if (!stat || !stat.isFile()) {
    res.writeHead(404).end();
    return;
  }
  const ext = path.extname(file).slice(1);
  const headers = {
    'Content-Type': types[ext] || 'application/octet-stream',
    'Accept-Ranges': 'bytes',
    'Cache-Control': ext === 'html' ? 'private, no-cache' : 'public, max-age=0, must-revalidate',
    'Last-Modified': stat.mtime.toUTCString(),
  };
  if (ext === 'html') visitor(req, res, url);
  if (!req.headers.range && req.headers['if-modified-since'] === headers['Last-Modified']) {
    res.writeHead(304, headers).end();
    return;
  }

  const { size } = stat;
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  let start = 0;
  let end = size - 1;
  if (range) {
    start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start > end || start >= size) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + size }).end();
      return;
    }
    headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size;
  }
  res.writeHead(range ? 206 : 200, { ...headers, 'Content-Length': end - start + 1 });
  if (req.method === 'HEAD' || size === 0) {
    res.end();
    return;
  }
  const stream = createReadStream(file, { start, end });
  res.on('close', () => stream.destroy());
  stream.on('error', () => res.destroy()).pipe(res);
}

async function activity(req, res, url) {
  const headers = new Headers(req.headers);
  headers.set('oai-authenticated-user-id', visitor(req, res, url));
  const init = { method: req.method, headers };
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    let length = 0;
    const chunks = [];
    for await (const chunk of req) {
      length += chunk.length;
      if (length > 512) {
        res.writeHead(413).end();
        return;
      }
      chunks.push(chunk);
    }
    init.body = Buffer.concat(chunks);
  }
  const result = await application.fetch(new Request(url, init), { DB });
  res.writeHead(result.status, Object.fromEntries(result.headers)).end(await result.text());
}

const server = createServer(async (req, res) => {
  try {
    const protocol = req.headers['x-forwarded-proto']?.split(',')[0].trim() === 'https' ? 'https' : 'http';
    const url = new URL(req.url, protocol + '://' + req.headers.host);
    if (url.pathname === '/healthz') {
      res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' }).end('ok\n');
    } else if (url.pathname.startsWith('/api/wisdom/')) {
      await activity(req, res, url);
    } else {
      staticFile(req, res, url);
    }
  } catch {
    if (res.headersSent) res.destroy();
    else res.writeHead(400).end();
  }
});

const portIndex = process.argv.indexOf('--port');
const port = Number(portIndex >= 0 ? process.argv[portIndex + 1] : process.env.PORT || 5173);
server.listen(port, '0.0.0.0', () => console.log('Academy listening on port ' + server.address().port));
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => server.close(() => db.close()));
}
