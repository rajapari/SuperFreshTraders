import { getStore } from '@netlify/blobs';

// Test deploys get their own data, so they can never touch real orders.
export const open = (context) => getStore({ name: context?.deploy?.context === 'production' ? 'shop' : 'shop-test', consistency: 'strong' });

export const readAll = async (store, prefix) => {
  const { blobs } = await store.list({ prefix });
  const out = [];
  for (let i = 0; i < blobs.length; i += 50) {
    out.push(...await Promise.all(blobs.slice(i, i + 50).map((b) => store.get(b.key, { type: 'json' }))));
  }
  return out.filter(Boolean);
};

// Read, change, write. If another device saved in between, read again so neither change is lost.
export const change = async (store, key, fn) => {
  for (let i = 0; i < 5; i++) {
    const old = await store.getWithMetadata(key, { type: 'json' });
    const next = fn(old?.data ?? null);
    if (!next) return null;
    const { modified } = await store.setJSON(key, next, old ? { onlyIfMatch: old.etag } : { onlyIfNew: true });
    if (modified) return next;
  }
  throw new Error('Too many people saving at once');
};

export const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers }
});

export const readBody = async (req, limit = 20000) => {
  const raw = await req.text();
  if (raw.length > limit) return null;
  try { const v = JSON.parse(raw); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; }
};

export const sameSite = (req) => {
  const origin = req.headers.get('origin');
  try { return !!origin && new URL(origin).host === new URL(req.url).host; } catch { return false; }
};

// Days are counted in Indian time.
export const today = (ms = Date.now()) => new Date(ms + 19800000).toISOString().slice(0, 10);
