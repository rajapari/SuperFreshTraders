// Runs the website and the dashboard on this computer only: npm run preview
// Data goes in .preview/ and is never sent anywhere. Add "-- --sample" to start with made-up orders.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BlobsServer } from '@netlify/blobs/server';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };

export async function start({ port = 0, directory = path.join(root, '.preview') } = {}) {
  fs.mkdirSync(directory, { recursive: true });
  const blobs = new BlobsServer({ directory, token: 'local' });
  const at = await blobs.start();
  const url = `http://localhost:${at.port}`;
  process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({ edgeURL: url, uncachedEdgeURL: url, token: 'local', siteID: 'local' })).toString('base64');
  const load = async (f) => import(pathToFileURL(path.join(root, 'netlify/functions', f)).href);
  const routes = {};
  for (const f of fs.readdirSync(path.join(root, 'netlify/functions'))) {
    const m = await load(f);
    for (const p of [m.config.path].flat()) routes[p] = m.default;
  }
  const server = http.createServer(async (q, r) => {
    const u = new URL(q.url, `http://${q.headers.host}`);
    try {
      if (routes[u.pathname]) {
        const parts = [];
        for await (const c of q) parts.push(c);
        const res = await routes[u.pathname](new Request(u, { method: q.method, headers: q.headers, body: ['GET', 'HEAD'].includes(q.method) ? undefined : Buffer.concat(parts) }), {});
        r.writeHead(res.status, Object.fromEntries(res.headers));
        return r.end(await res.text());
      }
      const dist = path.join(root, 'dist'), file = path.join(dist, u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
      if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { r.writeHead(404); return r.end('Not found'); }
      r.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      fs.createReadStream(file).pipe(r);
    } catch (e) { console.error(e); r.writeHead(500); r.end(); }
  });
  await new Promise((done) => server.listen(port, '127.0.0.1', done));
  return { base: `http://127.0.0.1:${server.address().port}`, stop: async () => { server.closeAllConnections(); server.close(); await blobs.stop(); } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.env.OWNER_PASSWORD ||= 'preview-password';
  const { base } = await start({ port: 8888 });
  if (process.argv.includes('--sample')) await (await import('./sample.mjs')).fill();
  console.log(`\nWebsite    ${base}\nDashboard  ${base}/dashboard.html\nPassword   ${process.env.OWNER_PASSWORD === 'preview-password' ? 'preview-password (this computer only)' : 'from OWNER_PASSWORD'}\nStop with Ctrl+C`);
}
