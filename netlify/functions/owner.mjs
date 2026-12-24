// Everything the dashboard reads and saves. Every request needs the owner's session.
import { randomBytes, randomUUID } from 'node:crypto';
import { open, json, readBody, sameSite, readAll, change, today } from '../lib/store.mjs';
import { signedIn, ready } from '../lib/auth.mjs';
import { byOwner, blank, text, amount, date } from '../lib/orders.mjs';
import { products } from '../lib/catalog.mjs';

const visits = async (store) => {
  const days = {}, from = today(Date.now() - 89 * 86400000);
  const months = new Set(Array.from({ length: 90 }, (_, i) => today(Date.now() - i * 86400000).slice(0, 7)));
  for (const { blobs } of await Promise.all([...months].map((m) => store.list({ prefix: `ev/${m}` })))) {
    for (const { key } of blobs) {
      const [, day, step, detail] = key.split('/');
      if (day < from) continue;
      const at = ((days[day] ??= {})[step] ??= {});
      at[detail] = (at[detail] || 0) + 1;
    }
  }
  return days;
};

const isOrder = (r) => /^[A-Z0-9-]{3,20}$/.test(r || '');
const isId = (r) => /^[0-9a-f-]{36}$/.test(r || '');
const actions = {
  'order.create': async (store, v, now) => {
    const ref = `M${randomBytes(4).toString('hex').toUpperCase()}`;
    const o = byOwner(blank(ref, now), v, now);
    if (!o.items.length) return { error: 'Add at least one product.' };
    await store.setJSON(`order/${ref}`, o, { onlyIfNew: true });
    return o;
  },
  'order.update': async (store, v, now) => {
    if (!isOrder(v.ref)) return null;
    if (v.items !== undefined && !(Array.isArray(v.items) && v.items.length)) return { error: 'Add at least one product.' };
    return change(store, `order/${v.ref}`, (old) => old && byOwner(old, v, now));
  },
  'order.delete': async (store, v) => (isOrder(v.ref) ? (await store.delete(`order/${v.ref}`), { ok: true }) : null),
  'lead.update': async (store, v) => (isId(v.id) ? change(store, `lead/${v.id}`, (old) => old && {
    ...old, status: ['new', 'quoted', 'won', 'lost'].includes(v.status) ? v.status : old.status, note: v.note === undefined ? old.note : text(v.note, 1000)
  }) : null),
  'lead.delete': async (store, v) => (isId(v.id) ? (await store.delete(`lead/${v.id}`), { ok: true }) : null),
  'expense.add': async (store, v) => {
    const e = { id: randomUUID(), day: date(v.day) || today(), kind: text(v.kind, 40), note: text(v.note, 200), amount: amount(v.amount) };
    if (!e.kind || !e.amount) return { error: 'Enter what it was for and the amount.' };
    await store.setJSON(`expense/${e.id}`, e);
    return e;
  },
  'expense.delete': async (store, v) => (isId(v.id) ? (await store.delete(`expense/${v.id}`), { ok: true }) : null),
  'stock.set': async (store, v, now) => {
    if (!products.some((p) => p.id === v.id)) return null;
    return change(store, `stock/${v.id}`, (old) => {
      const s = { id: v.id, count: null, countedAt: '', low: 10, cost: null, ...old };
      if (v.count !== undefined) { s.count = amount(v.count); s.countedAt = now; }
      if (v.low !== undefined) s.low = amount(v.low) ?? 0;
      if (v.cost !== undefined) s.cost = amount(v.cost);
      return s;
    });
  },
  'goal.set': async (store, v) => { const s = { goal: amount(v.goal) }; await store.setJSON('settings', s); return s; }
};

export default async (req, context) => {
  const store = open(context);
  if (!ready()) return json({ error: 'setup' }, 503);
  if (!await signedIn(req, store)) return json({ error: 'Please sign in' }, 401);
  if (req.method === 'GET') {
    if (new URL(req.url).searchParams.get('view') === 'visits') return json({ visits: await visits(store) });
    const [orders, leads, expenses, stock, settings] = await Promise.all([
      ...['order/', 'lead/', 'expense/', 'stock/'].map((p) => readAll(store, p)), store.get('settings', { type: 'json' })
    ]);
    return json({ orders, leads, expenses, stock, settings: settings || {} });
  }
  if (req.method !== 'POST') return json({ error: 'Not allowed' }, 405);
  if (!sameSite(req)) return json({ error: 'Not allowed' }, 403);
  const body = await readBody(req, 50000);
  if (!body || !Object.hasOwn(actions, body.action)) return json({ error: 'Unknown request' }, 400);
  const result = await actions[body.action](store, body, new Date().toISOString());
  if (!result) return json({ error: 'Not found' }, 404);
  return json(result, result.error ? 400 : 200);
};

export const config = { path: '/api/owner' };
