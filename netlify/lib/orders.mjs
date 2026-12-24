import { products, deliveryCharge } from './catalog.mjs';

const COUNTRIES = { 'India': ['INR', '91'], 'UAE': ['AED', '971'], 'Saudi Arabia': ['SAR', '966'], 'Qatar': ['QAR', '974'], 'Kuwait': ['KWD', '965'], 'Oman': ['OMR', '968'], 'Bahrain': ['BHD', '973'] };
export const CHOICES = {
  channel: ['website', 'whatsapp', 'flipkart', 'shop', 'wholesale'],
  pay: ['pending', 'claimed', 'received', 'refunded'],
  method: ['', 'upi', 'cash', 'bank', 'cod', 'flipkart'],
  status: ['new', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled']
};
export const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').trim().slice(0, max) : '');
export const amount = (v) => (v !== null && v !== '' && Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) < 1e8 ? Math.round(Number(v) * 1000) / 1000 : null);
export const date = (v) => (/^\d{4}-\d\d-\d\d$/.test(v || '') && !Number.isNaN(Date.parse(v)) ? v : '');
export const country = (v) => (Object.hasOwn(COUNTRIES, v) ? v : 'India');

export const phone = (v, place) => {
  const code = COUNTRIES[country(place)][1];
  let n = String(v ?? '').replace(/\D/g, '').replace(/^0+/, '').slice(0, 15);
  if (n.length < 7) return '';
  if (code === '91') return n.length === 10 ? `91${n}` : n;
  return n.startsWith(code) && n.length >= code.length + 7 ? n : code + n;
};

// Names and sizes come from the product list. Only the signed-in owner may set a different price.
// Products you no longer sell stay on old orders.
const lines = (list, currency, owner, before = []) => (Array.isArray(list) ? list : []).slice(0, 50).flatMap((x) => {
  const p = products.find((q) => q.id === x?.id) || before.find((q) => q.id === x?.id), qty = Math.floor(Number(x?.qty));
  if (!p || !(qty > 0 && qty < 100000)) return [];
  const listed = p.price?.[currency] ?? null;
  return [{ id: p.id, name: p.name, size: p.size, qty, price: owner && x.price !== undefined ? amount(x.price) : listed }];
});

const who = (v) => {
  const place = country(v.country);
  return {
    name: text(v.name, 100), phone: phone(v.phone, place), address: text(v.address, 500),
    pin: place === 'India' ? text(v.pin, 10).replace(/\D/g, '').slice(0, 6) : '', country: place, currency: COUNTRIES[place][0], offers: v.offers === true
  };
};

export const fromWebsite = (v, now) => {
  const ref = /^SFT[A-Z2-9]{6}$/.test(v.ref || '') ? v.ref : '';
  const person = who(v), items = lines(v.items, person.currency, false);
  if (!ref || !person.name || !person.address || !items.length) return null;
  const upi = v.payment === 'upi' && person.currency === 'INR';
  return {
    ref, ...person, items, channel: 'website', created: now, logged: now, updated: now,
    delivery: person.country === 'India' ? amount(deliveryCharge) : null, discount: 0,
    pay: upi ? 'claimed' : 'pending', method: upi ? 'upi' : '', utr: text(v.utr, 20).replace(/\D/g, '').slice(0, 12), paidOn: '',
    status: 'new', courier: '', tracking: '', due: '', note: '', touched: false
  };
};

export const byOwner = (old, v, now) => {
  const o = { ...old }, has = (k) => v[k] !== undefined;
  if (['name', 'phone', 'address', 'pin', 'country', 'offers'].some(has)) Object.assign(o, who({ ...old, ...v }));
  if (has('items')) o.items = lines(v.items, o.currency, true, old.items);
  for (const k of Object.keys(CHOICES)) if (has(k) && CHOICES[k].includes(v[k])) o[k] = v[k];
  if (has('delivery')) o.delivery = amount(v.delivery);
  if (has('discount')) o.discount = amount(v.discount) ?? 0;
  for (const [k, max] of [['utr', 40], ['courier', 60], ['tracking', 60], ['note', 1000]]) if (has(k)) o[k] = text(v[k], max);
  for (const k of ['due', 'paidOn']) if (has(k)) o[k] = date(v[k]);
  if (has('created') && date(v.created)) o.created = `${v.created}T06:30:00.000Z`; // noon in India
  return { ...o, updated: now, touched: true };
};

export const blank = (ref, now) => ({
  ref, ...who({}), items: [], channel: 'whatsapp', created: now, logged: now, updated: now, delivery: null, discount: 0,
  pay: 'pending', method: '', utr: '', paidOn: '', status: 'confirmed', courier: '', tracking: '', due: '', note: '', touched: true
});
