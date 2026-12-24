// Made-up data for trying the dashboard on this computer. The names and numbers are not real.
import { open, today } from '../netlify/lib/store.mjs';
import { blank, byOwner } from '../netlify/lib/orders.mjs';
import { products } from '../netlify/lib/catalog.mjs';

export async function fill() {
  const store = open({});
  const names = ['Sample Asha', 'Sample Babu', 'Sample Chitra', 'Sample Dinesh', 'Sample Eswari', 'Sample Farook'];
  const at = (days) => new Date(Date.now() - days * 86400000).toISOString();
  for (let i = 0; i < 36; i++) {
    const ago = Math.floor(i * 1.7), now = at(ago), ref = `SAMPLE${String(i + 1).padStart(2, '0')}`, n = (i * 5) % 6;
    const o = byOwner(blank(ref, now), {
      name: names[n], phone: `900000000${n}`, address: `${i + 1} Sample Street, Chennai`, pin: '600088', offers: n % 2 === 0,
      items: [{ id: products[i % products.length].id, qty: 1 + (i % 3) }, ...(i % 4 ? [] : [{ id: products[(i + 1) % products.length].id, qty: 2 }])],
      channel: ['website', 'whatsapp', 'flipkart'][i % 3], delivery: 60,
      status: i < 2 ? 'new' : i < 4 ? 'confirmed' : i < 6 ? 'packed' : i < 9 ? 'shipped' : i === 20 ? 'cancelled' : 'delivered',
      pay: i < 1 ? 'claimed' : i < 4 ? 'pending' : 'received', method: 'upi', courier: i > 5 ? 'India Post' : '', tracking: i > 5 && i !== 7 ? `EX${1000 + i}IN` : ''
    }, now);
    await store.setJSON(`order/${ref}`, o);
  }
  for (const [i, p] of products.entries()) await store.setJSON(`stock/${p.id}`, { id: p.id, count: 40 - i * 9, countedAt: at(20), low: 10, cost: 90 + i * 10 });
  await store.setJSON('settings', { goal: 15000 });
  const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  await store.setJSON(`lead/${uuid(1)}`, { id: uuid(1), created: at(3), business: 'Sample Stores', country: 'UAE', phone: '971500000000', need: '40 cartons of jaggery powder', status: 'new', note: '' });
  await store.setJSON(`expense/${uuid(2)}`, { id: uuid(2), day: today(), kind: 'Courier', note: 'Sample', amount: 450 });
  for (let i = 0; i < 120; i++) {
    const day = today(Date.now() - (i % 28) * 86400000), p = products[i % products.length].id;
    const add = (s, d) => store.set(`ev/${day}/${s}/${d}/s${i}`, '1');
    await add('visit', ['direct', 'google.com', 'instagram.com', 'direct', 'facebook.com'][i % 5]);
    if (i % 2) await add('product', p);
    if (i % 4 === 1) await add('bag', p);
    if (i % 8 === 1) await add('checkout', '-');
    if (i % 12 === 1) await add('order', '-');
    if (i % 9 === 2) await add('flipkart', '-');
  }
}
