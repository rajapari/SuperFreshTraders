// What the public website may send: an order, a trade enquiry, or an anonymous visit count. It can never read anything back.
import { randomUUID } from 'node:crypto';
import { open, json, readBody, sameSite, today, change } from '../lib/store.mjs';
import { fromWebsite, text, country, phone } from '../lib/orders.mjs';
import { products } from '../lib/catalog.mjs';

const DAY = 86400000;
const same = (a, b) => ['name', 'phone', 'address', 'pin', 'country', 'items', 'utr'].every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]));

const order = async (store, body) => {
  const now = new Date().toISOString(), o = fromWebsite(body, now);
  if (!o) return false;
  // Pressing Send twice updates the same order. Once the owner has worked on it, or a day later, it is a new one.
  for (let n = 1; n < 10; n++) {
    const ref = n === 1 ? o.ref : `${o.ref}-${n}`;
    let done = false;
    await change(store, `order/${ref}`, (old) => {
      if (!old) { done = true; return { ...o, ref }; }
      if (Date.now() - Date.parse(old.logged) > DAY) return null;
      if (same(old, o)) { done = true; return old.touched ? null : { ...o, ref, created: old.created, logged: old.logged }; }
      if (old.touched) return null;
      done = true;
      return { ...o, ref, created: old.created, logged: old.logged };
    });
    if (done) return true;
  }
  return false;
};

const enquiry = async (store, v) => {
  const lead = { id: randomUUID(), created: new Date().toISOString(), business: text(v.business, 120), country: country(v.country), phone: phone(v.phone, v.country), need: text(v.need, 1000), status: 'new', note: '' };
  if (!lead.business || !lead.need) return false;
  await store.setJSON(`lead/${lead.id}`, lead);
  return true;
};

// One tiny record per step. No cookie, address or name is kept.
const STEPS = ['visit', 'product', 'bag', 'checkout', 'order', 'flipkart'];
const event = async (store, v) => {
  if (!STEPS.includes(v.step)) return false;
  let detail = '-';
  if (v.step === 'visit') detail = /^[a-z0-9.-]{1,40}$/.test(v.detail || '') ? v.detail : 'direct';
  if (['product', 'bag'].includes(v.step)) {
    if (!products.some((p) => p.id === v.detail)) return false;
    detail = v.detail;
  }
  await store.set(`ev/${today()}/${v.step}/${detail}/${randomUUID().slice(0, 13)}`, '1');
  return true;
};

export default async (req, context) => {
  if (req.method !== 'POST') return json({ error: 'Not allowed' }, 405);
  if (!sameSite(req)) return json({ error: 'Not allowed' }, 403);
  const body = await readBody(req);
  const run = { order, enquiry, event }[new URL(req.url).pathname.split('/').pop()];
  if (!body || !run) return json({ ok: false }, 400);
  const ok = await run(open(context), body);
  return json({ ok }, ok ? 200 : 400);
};

export const config = { path: ['/api/order', '/api/enquiry', '/api/event'], rateLimit: { windowLimit: 40, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
