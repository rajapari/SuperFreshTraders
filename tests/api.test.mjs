// Run with: npm test. Uses a temporary folder; it never touches real orders.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PASSWORD = 'a-long-test-password';
process.env.OWNER_PASSWORD = PASSWORD;
let site, cookie, dir;
const call = async (method, url, body, { signed = true, origin = site.base } = {}) => {
  const headers = { 'content-type': 'application/json', ...(origin ? { origin } : {}), ...(signed && cookie ? { cookie } : {}) };
  const res = await fetch(site.base + url, { method, headers, body: body && JSON.stringify(body) });
  return { status: res.status, body: await res.json().catch(() => null), cookie: res.headers.get('set-cookie') };
};
const all = async () => (await call('GET', '/api/owner')).body;
const act = (action, v = {}) => call('POST', '/api/owner', { action, ...v });
const send = (v = {}) => call('POST', '/api/order', {
  ref: 'SFTABCDEF', name: 'Test', phone: '98765 43210', address: '1 Road', pin: '600088', country: 'India', items: [{ id: 'jaggery-block', qty: 2 }], payment: 'chat', ...v
}, { signed: false });

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sft-test-'));
  site = await (await import('../scripts/preview.mjs')).start({ directory: dir });
});
after(async () => { await site.stop(); fs.rmSync(dir, { recursive: true, force: true }); });

test('nothing can be read or changed without signing in', async () => {
  assert.equal((await call('GET', '/api/owner')).status, 401);
  assert.equal((await call('GET', '/api/owner?view=visits')).status, 401);
  assert.equal((await act('goal.set', { goal: 5 })).status, 401);
  assert.equal((await call('POST', '/api/login', { password: 'wrong' })).status, 401);
  assert.equal((await call('POST', '/api/login', { password: PASSWORD }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await call('POST', '/api/order', {}, { origin: '' })).status, 403);
});

test('the right password signs in, and a changed cookie does not', async () => {
  const r = await call('POST', '/api/login', { password: PASSWORD });
  assert.equal(r.status, 200);
  assert.match(r.cookie, /HttpOnly; SameSite=Strict/);
  cookie = r.cookie.split(';')[0];
  assert.equal((await call('GET', '/api/owner')).status, 200);
  const good = cookie, [until, mark] = good.split('=')[1].split('.');
  for (const bad of [`${Number(until) + 1}.${mark}`, `${until}.`, `${until}.${'0'.repeat(64)}`, `1.${mark}`]) {
    cookie = `owner_session=${bad}`;
    assert.equal((await call('GET', '/api/owner')).status, 401, bad);
  }
  cookie = good;
  process.env.OWNER_PASSWORD = 'another-long-password';
  assert.equal((await call('GET', '/api/owner')).status, 401, 'a new password signs everyone out');
  process.env.OWNER_PASSWORD = 'short';
  assert.equal((await call('POST', '/api/login', { password: 'short' })).status, 503, 'a short password is refused');
  process.env.OWNER_PASSWORD = PASSWORD;
  assert.equal((await call('GET', '/api/owner')).status, 200);
});

test('a website order is saved with our price, not the browser\'s', async () => {
  assert.equal((await send({ items: [{ id: 'jaggery-block', qty: 2, price: 1 }, { id: 'made-up', qty: 1 }], status: 'delivered', pay: 'received' })).status, 200);
  const [o] = (await all()).orders;
  assert.deepEqual([o.items.length, o.items[0].price, o.items[0].qty, o.phone, o.status, o.pay], [1, 169, 2, '919876543210', 'new', 'pending']);
});

test('bad orders are refused', async () => {
  for (const v of [{ ref: '../secret' }, { ref: 'SFT1' }, { name: '' }, { items: [] }, { items: [{ id: 'jaggery-block', qty: -1 }] }, { items: 'x' }]) assert.equal((await send(v)).status, 400, JSON.stringify(v));
  assert.equal((await all()).orders.length, 1);
});

test('sending again updates the order, but never overwrites the owner\'s work', async () => {
  await send({ items: [{ id: 'jaggery-block', qty: 3 }] });
  let list = (await all()).orders;
  assert.deepEqual([list.length, list[0].items[0].qty], [1, 3]);
  await act('order.update', { ref: 'SFTABCDEF', status: 'packed', note: 'ready' });
  await send({ items: [{ id: 'jaggery-block', qty: 3 }] });
  assert.equal((await all()).orders.length, 1, 'the same order again is ignored');
  await send({ items: [{ id: 'jaggery-block', qty: 9 }] });
  list = (await all()).orders;
  assert.equal(list.length, 2);
  assert.deepEqual([list.find((o) => o.ref === 'SFTABCDEF').status, list.find((o) => o.ref === 'SFTABCDEF-2').items[0].qty], ['packed', 9]);
});

test('the owner can add, edit and delete orders', async () => {
  const made = (await act('order.create', { name: 'Shop', items: [{ id: 'rice-fryums', qty: 1, price: '200' }], delivery: '50', created: '2026-12-01', pay: 'received' })).body;
  assert.deepEqual([made.items[0].price, made.delivery, made.created.slice(0, 10), made.pay], [200, 50, '2026-12-01', 'received']);
  const edited = (await act('order.update', { ref: made.ref, status: 'nonsense', delivery: '', courier: 'Post' })).body;
  assert.deepEqual([edited.status, edited.delivery, edited.courier, edited.name], ['confirmed', null, 'Post', 'Shop']);
  assert.equal((await act('order.create', { name: 'Empty', items: [] })).status, 400);
  assert.equal((await act('order.update', { ref: made.ref, items: [] })).status, 400);
  assert.equal((await act('order.update', { ref: 'NOPE', status: 'new' })).status, 404);
  assert.equal((await act('order.delete', { ref: '../secret' })).status, 404);
  assert.equal((await act('order.delete', { ref: made.ref })).status, 200);
  assert.ok(!(await all()).orders.some((o) => o.ref === made.ref));
});

test('a save from another device in between is kept', async () => {
  // The local storage does not lock files, so the clash is made on purpose, right between the read and the write.
  const { open, change } = await import('../netlify/lib/store.mjs');
  const store = open({}), key = 'clash';
  await store.setJSON(key, { a: 0, b: 0 });
  let reads = 0;
  const busy = {
    getWithMetadata: async (...x) => { const r = await store.getWithMetadata(...x); if (++reads === 1) await store.setJSON(key, { a: 0, b: 1 }); return r; },
    setJSON: (...x) => store.setJSON(...x)
  };
  await change(busy, key, (old) => ({ ...old, a: 1 }));
  assert.equal(reads, 2);
  assert.deepEqual(await store.get(key, { type: 'json' }), { a: 1, b: 1 });
});

test('enquiries, expenses, stock, goal and visits', async () => {
  assert.equal((await call('POST', '/api/enquiry', { business: 'Cafe', country: 'UAE', phone: '050 123 4567', need: '10 cartons' }, { signed: false })).status, 200);
  assert.equal((await call('POST', '/api/event', { step: 'visit', detail: 'google.com' }, { signed: false })).status, 200);
  assert.equal((await call('POST', '/api/event', { step: 'visit', detail: '../../order/x' }, { signed: false })).status, 200);
  assert.equal((await call('POST', '/api/event', { step: 'product', detail: 'nope' }, { signed: false })).status, 400);
  assert.equal((await act('expense.add', { kind: 'Courier', amount: '45.5', day: '2026-12-02' })).status, 200);
  assert.equal((await act('expense.add', { kind: 'Courier', amount: 'x' })).status, 400);
  await act('stock.set', { id: 'rice-fryums', count: '12', cost: '90', low: '5' });
  await act('goal.set', { goal: '9000' });
  const d = await all();
  assert.equal(d.leads[0].phone, '971501234567');
  await act('lead.update', { id: d.leads[0].id, status: 'won', note: 'yes' });
  assert.deepEqual([d.expenses[0].amount, d.stock[0].count, d.stock[0].cost, d.settings.goal, (await all()).leads[0].status], [45.5, 12, 90, 9000, 'won']);
  assert.ok(!JSON.stringify(d).includes('secret'));
  const days = Object.values((await call('GET', '/api/owner?view=visits')).body.visits);
  assert.deepEqual(days[0].visit, { 'google.com': 1, direct: 1 });
});

test('unknown actions and private files are not served', async () => {
  assert.equal((await act('constructor')).status, 400);
  for (const f of ['/owner/product-details.xlsx', '/README.txt', '/netlify/lib/auth.mjs', '/package.json']) assert.equal((await fetch(site.base + f)).status, 404, f);
});
