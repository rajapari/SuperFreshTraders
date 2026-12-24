// The owner's dashboard. All data comes from the server after sign in; none of it is kept in this file.
{
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => [...root.querySelectorAll(s)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const DAY = 86400000;
  const dayOf = (v) => new Date((typeof v === 'number' ? v : Date.parse(v)) + 19800000).toISOString().slice(0, 10); // Indian time
  const today = () => dayOf(Date.now());
  const back = (n) => dayOf(Date.now() - n * DAY);
  const nice = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const sum = (list, f) => list.reduce((a, x) => a + (f(x) || 0), 0);
  const money = (v, cur = 'INR') => (v === null || v === undefined ? 'No price yet' : `${v < 0 ? '−' : ''}${cur === 'INR' ? '₹' : `${cur} `}${Math.abs(v).toLocaleString('en-IN', { maximumFractionDigits: cur === 'INR' ? 2 : 3 })}`);
  const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

  const WORDS = {
    status: { new: 'New', confirmed: 'Confirmed', packed: 'Packed', shipped: 'On the way', delivered: 'Delivered', cancelled: 'Cancelled' },
    pay: { pending: 'Not paid', claimed: 'Says paid: check', received: 'Paid', refunded: 'Refunded' },
    channel: { website: 'Website', whatsapp: 'WhatsApp', flipkart: 'Flipkart', shop: 'In person', wholesale: 'Wholesale' },
    method: { '': 'Not known', upi: 'UPI', cash: 'Cash', bank: 'Bank transfer', cod: 'Cash on delivery', flipkart: 'Flipkart' },
    lead: { new: 'New', quoted: 'Quoted', won: 'Won', lost: 'Lost' }
  };
  const TABS = { today: 'Today', orders: 'Orders', payments: 'Payments', delivery: 'Delivery', sales: 'Sales', stock: 'Stock', customers: 'Customers', enquiries: 'Enquiries', visitors: 'Visitors' };
  const COUNTRIES = ['India', 'UAE', 'Saudi Arabia', 'Qatar', 'Kuwait', 'Oman', 'Bahrain'];
  let data = null, visits = null, loaded = 0, filter = 'open', query = '', span = 30;

  // Server
  const api = async (method, path, body) => {
    let res;
    try { res = await fetch(path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body && JSON.stringify(body) }); }
    catch { throw new Error('No connection. Check the internet and try again.'); }
    const out = await res.json().catch(() => ({}));
    if (res.ok) return out;
    if (res.status === 401 && path !== '/api/login') { showLogin(); throw new Error('Please sign in again.'); }
    const known = { 401: 'That password is not right.', 404: out.error || 'The dashboard server is not running here. Open it on your live website.', 429: 'Too many tries. Wait a minute and try again.', 503: 'Not set up yet: add OWNER_PASSWORD (12 characters or more) in Netlify, then deploy again.' };
    throw new Error(known[res.status] || out.error || 'Something went wrong. Please try again.');
  };
  let toastTimer;
  const toast = (words) => { const t = $('#toast'); t.textContent = words; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 5000); };
  function showLogin() {
    data = visits = null;
    $('#app').hidden = true; $('#login').hidden = false; $('#view').innerHTML = '';
    if ($('#box').open) $('#box').close();
    $('#password').focus();
  }
  const load = async () => {
    data = await api('GET', '/api/owner');
    visits = null; loaded = Date.now();
    data.orders.sort((a, b) => b.created.localeCompare(a.created));
    data.leads.sort((a, b) => b.created.localeCompare(a.created));
    data.expenses.sort((a, b) => b.day.localeCompare(a.day));
    try { localStorage.setItem('owner-device', '1'); } catch {} // so your own visits are not counted
    $('#login').hidden = true; $('#app').hidden = false;
    draw();
  };
  const save = async (body, words) => { const out = await api('POST', '/api/owner', body); await load(); toast(words); return out; };

  // Sums
  const goods = (o) => (o.items.some((x) => x.price === null) ? null : sum(o.items, (x) => x.price * x.qty));
  const total = (o) => (goods(o) === null ? null : goods(o) + (o.delivery || 0) - (o.discount || 0));
  const sold = (o) => o.status !== 'cancelled' && o.pay !== 'refunded';
  const rupees = (o) => o.currency === 'INR' && total(o) !== null;
  const between = (from, to = '9999') => data.orders.filter((o) => sold(o) && dayOf(o.created) >= from && dayOf(o.created) <= to);
  const owed = () => data.orders.filter((o) => sold(o) && ['pending', 'claimed'].includes(o.pay));
  const at = (...s) => data.orders.filter((o) => s.includes(o.status));
  const late = (o) => o.due && o.due < today() && ['new', 'confirmed', 'packed', 'shipped'].includes(o.status);
  const stockOf = (p) => {
    const s = data.stock.find((x) => x.id === p.id) || { count: null, low: 10, cost: null, countedAt: '' };
    const units = (list) => sum(list, (o) => sum(o.items.filter((x) => x.id === p.id), (x) => x.qty));
    const left = s.count === null ? null : s.count - units(data.orders.filter((o) => o.status !== 'cancelled' && o.logged > s.countedAt));
    const month = units(between(back(29)));
    return { ...s, left, month, days: left > 0 && month ? Math.floor(left / (month / 30)) : null };
  };
  const lowStock = () => PRODUCTS.filter((p) => { const s = stockOf(p); return s.left !== null && s.left <= s.low; });
  const customers = () => {
    const map = new Map();
    for (const o of data.orders.filter(sold)) {
      const k = o.phone || o.name.toLowerCase(); if (!k) continue;
      const c = map.get(k) || { key: k, name: o.name, phone: o.phone, orders: 0, spent: 0, last: dayOf(o.created), offers: o.offers, place: o.pin || o.country };
      c.orders++; c.spent += rupees(o) ? total(o) : 0;
      map.set(k, c);
    }
    return [...map.values()].sort((a, b) => b.spent - a.spent);
  };
  const quiet = () => customers().filter((c) => c.offers && c.phone && c.last < back(30));

  // WhatsApp messages, ready written
  const chat = (phone, words) => window.open(`https://wa.me/${phone}?text=${encodeURIComponent(words)}`, '_blank', 'noopener');
  const listing = (o) => o.items.map((x) => `${x.qty} × ${x.name}, ${x.size}`).join('\n');
  const LETTERS = {
    confirm: ['Confirm order', (o) => `Hello ${o.name}, thank you for your order ${o.ref}.\n${listing(o)}\nTotal: ${total(o) === null ? 'we will tell you the price shortly' : money(total(o), o.currency)}${o.delivery === null ? ' plus delivery' : ' including delivery'}.\nWe will tell you when it is sent.\n${CONFIG.company}`],
    pay: ['Ask for payment', (o) => `Hello ${o.name}, the payment for order ${o.ref} is ${total(o) === null ? 'to be agreed' : money(total(o), o.currency)}.${CONFIG.upiId ? `\nUPI ID: ${CONFIG.upiId}` : ''}\nIf you have already paid, please send us the UPI reference number. Thank you.\n${CONFIG.company}`],
    sent: ['Tell them it is sent', (o) => `Hello ${o.name}, your order ${o.ref} is on the way.${o.courier ? `\nCourier: ${o.courier}` : ''}${o.tracking ? `\nTracking number: ${o.tracking}` : ''}${o.due ? `\nExpected by ${nice(o.due)}` : ''}\n${CONFIG.company}`],
    done: ['Ask how it was', (o) => `Hello ${o.name}, we hope your order ${o.ref} arrived safely. How did you like it? Reply here and we will help with anything that is not right.\n${CONFIG.company}`]
  };

  // Small pieces of the page
  const stat = (label, value, note = '', extra = '') => `<div class="stat">${esc(label)}<strong>${esc(value)}</strong><span class="note">${esc(note)}</span>${extra}</div>`;
  const tone = { claimed: 'wait', pending: 'wait', received: 'good', refunded: 'stop', new: 'wait', delivered: 'good', cancelled: 'stop' };
  const mark = (kind, v) => `<span class="mark ${tone[v] || ''}">${esc(WORDS[kind][v])}</span>`;
  const options = (map, v) => Object.entries(map).map(([k, w]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(w)}</option>`).join('');
  const button = (act, label, id = '', cls = '') => `<button type="button" class="small ${cls}" data-act="${act}" data-id="${esc(id)}">${esc(label)}</button>`;
  const table = (heads, rows) => `<div class="scroll"><table><thead><tr>${heads.map((h) => `<th scope="col"${h[0] === '#' ? ' class="num"' : ''}>${esc(h.replace(/^#/, ''))}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<td${heads[i][0] === '#' ? ' class="num"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const bars = (rows, show = String) => {
    const max = Math.max(...rows.map((r) => r[1]), 0);
    return max ? `<ul class="bars">${rows.map(([k, v]) => `<li><div><span>${esc(k)}</span><b>${esc(show(v))}</b></div><i style="--w:${(Math.max(v, 0) / max) * 100}%"></i></li>`).join('')}</ul>` : '<p class="empty">Nothing in this period yet.</p>';
  };
  const columns = (rows, show, name) => {
    const max = Math.max(...rows.map((r) => r[1]), 0);
    if (!max) return '<p class="empty">Nothing in this period yet.</p>';
    return `<div class="chart"><span class="top-value">${esc(show(max))}</span><div class="plot">${rows.map(([k, v]) => `<div tabindex="0" role="img" aria-label="${esc(`${k}: ${show(v)}`)}" data-tip="${esc(`${k}: ${show(v)}`)}"><i style="height:${(v / max) * 100}%"></i></div>`).join('')}</div>
      <div class="axis"><span>${esc(rows[0][0])}</span><span>${esc(rows[Math.floor((rows.length - 1) / 2)][0])}</span><span>${esc(rows.at(-1)[0])}</span></div></div>
      <details><summary>Show as a table</summary>${table(['When', `#${name}`], rows.map(([k, v]) => [esc(k), esc(show(v))]))}</details>`;
  };
  const salesBy = (days) => {
    const list = between(back(days - 1)).filter(rupees);
    if (days > 90) {
      const months = [...new Set(Array.from({ length: days }, (_, i) => back(days - 1 - i).slice(0, 7)))];
      return months.map((m) => [new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' }), sum(list.filter((o) => dayOf(o.created).startsWith(m)), total)]);
    }
    const step = days > 31 ? 7 : 1, out = [];
    for (let i = days - 1; i >= 0; i -= step) {
      const from = back(i), to = back(Math.max(0, i - step + 1));
      out.push([from === to ? nice(from) : `${nice(from)} to ${nice(to)}`, sum(list.filter((o) => dayOf(o.created) >= from && dayOf(o.created) <= to), total)]);
    }
    return out;
  };

  const NEXT = { new: ['confirmed', 'Confirm'], confirmed: ['packed', 'Mark packed'], packed: ['shipped', 'Mark sent'], shipped: ['delivered', 'Mark delivered'] };
  const letterFor = { new: 'confirm', confirmed: 'pay', packed: 'pay', shipped: 'sent', delivered: 'done' };
  const card = (o) => {
    const letter = o.pay === 'received' && ['confirmed', 'packed'].includes(o.status) ? 'confirm' : letterFor[o.status];
    return `<li class="order"><div><b>${esc(o.name || 'No name')}</b><br><span class="note">${esc(o.ref)}, ${nice(dayOf(o.created))}, ${esc(WORDS.channel[o.channel])}</span><br>${esc(o.address)}${o.pin ? `, ${esc(o.pin)}` : ''}${o.country === 'India' ? '' : `, ${esc(o.country)}`}${o.phone ? `<br>+${esc(o.phone)}` : ''}</div>
      <div>${o.items.map((x) => `${x.qty} × ${esc(x.name)}, ${esc(x.size)}`).join('<br>')}<br><span class="sum-line">${esc(money(total(o), o.currency))}</span>${o.delivery === null ? ' <span class="note">delivery not set</span>' : ''}${o.utr ? `<br><span class="note">UPI reference ${esc(o.utr)}</span>` : ''}${o.courier || o.tracking ? `<br><span class="note">${esc([o.courier, o.tracking].filter(Boolean).join(' '))}</span>` : ''}${o.note ? `<br><span class="note">Note: ${esc(o.note)}</span>` : ''}</div>
      <div class="marks">${mark('status', o.status)}${mark('pay', o.pay)}${late(o) ? '<span class="mark stop">Late</span>' : ''}</div>
      <div class="do">${NEXT[o.status] ? button('step', NEXT[o.status][1], o.ref, 'strong') : ''}${sold(o) && ['pending', 'claimed'].includes(o.pay) ? button('paid', 'Money arrived', o.ref) : ''}${o.phone && letter ? button('letter', `WhatsApp: ${LETTERS[letter][0].toLowerCase()}`, `${o.ref}|${letter}`) : ''}${button('order-edit', 'Open', o.ref)}</div></li>`;
  };
  const cards = (list, none) => (list.length ? `<ul class="orders">${list.slice(0, 200).map(card).join('')}</ul>${list.length > 200 ? '<p class="note">Showing the newest 200. Use search to find older ones.</p>' : ''}` : `<p class="empty">${esc(none)}</p>`);
  const spans = () => `<select data-span aria-label="Period">${options({ 7: 'Last 7 days', 30: 'Last 30 days', 90: 'Last 90 days', 365: 'Last 12 months' }, String(span))}</select>`;

  const PAGES = {
    today() {
      const month = `${today().slice(0, 7)}-01`, m = between(month).filter(rupees), t = between(today()).filter(rupees), due = owed().filter(rupees), goal = data.settings.goal;
      const tasks = [
        [at('new').length, ['new order to confirm', 'new orders to confirm'], 'orders'], [data.orders.filter((o) => sold(o) && o.pay === 'claimed').length, ['customer says they paid: check your UPI app', 'customers say they paid: check your UPI app'], 'payments'],
        [at('confirmed', 'packed').length, ['order to pack or send', 'orders to pack or send'], 'delivery'], [at('shipped').filter((o) => !o.tracking).length, ['sent order with no tracking number', 'sent orders with no tracking number'], 'delivery'],
        [data.orders.filter(late).length, ['order past its delivery date', 'orders past their delivery date'], 'delivery'], [lowStock().length, ['product running low', 'products running low'], 'stock'],
        [data.leads.filter((l) => l.status === 'new').length, ['trade enquiry to answer', 'trade enquiries to answer'], 'enquiries'], [quiet().length, ['past customer who wants offers and has not ordered for 30 days', 'past customers who want offers and have not ordered for 30 days'], 'customers']
      ].filter((x) => x[0]);
      const done = sum(m, total);
      return `<div class="head"><h1>Today</h1>${button('goal', goal ? 'Change monthly goal' : 'Set a monthly goal')}</div>
        <div class="stats">${stat('Sales today', money(sum(t, total)), plural(t.length, 'order'))}
        ${stat('Sales this month', money(done), goal ? `${Math.round((done / goal) * 100)}% of ${money(goal)}` : plural(m.length, 'order'), goal ? `<div class="meter"><i style="width:${Math.min(100, (done / goal) * 100)}%"></i></div>` : '')}
        ${stat('Still to collect', money(sum(due, total)), plural(due.length, 'order'))}
        ${stat('To pack or send', at('confirmed', 'packed').length, 'orders')}</div>
        <div class="half"><section><h2>To do</h2>${tasks.length ? `<ul class="tasks">${tasks.map(([n, w, to]) => `<li><a href="#${to}"><b>${n}</b><span>${esc(w[n === 1 ? 0 : 1])}</span></a></li>`).join('')}</ul>` : '<p class="empty">All done. Nothing needs you right now.</p>'}</section>
        <section><h2>Sales in the last 14 days</h2>${columns(salesBy(14), money, 'Sales')}</section></div>`;
    },
    orders() {
      const kinds = { open: 'Open', new: 'New', confirmed: 'Confirmed', packed: 'Packed', shipped: 'On the way', delivered: 'Delivered', cancelled: 'Cancelled', all: 'All' };
      const q = query.toLowerCase();
      const list = data.orders.filter((o) => (q || filter === 'all' || (filter === 'open' ? !['delivered', 'cancelled'].includes(o.status) : o.status === filter))
        && `${o.ref} ${o.name} ${o.phone} ${o.address} ${o.pin} ${o.utr} ${o.tracking}`.toLowerCase().includes(q));
      return `<div class="head"><h1>Orders</h1><div class="row"><input type="search" id="q" placeholder="Name, phone or order number" aria-label="Search orders" value="${esc(query)}">${button('csv-orders', 'Download for Excel')}</div></div>
        <div class="pills">${Object.entries(kinds).map(([k, w]) => `<button type="button" data-filter="${k}" aria-pressed="${!q && k === filter}">${w}</button>`).join('')}</div>${cards(list, q ? 'No order matches that search.' : 'No orders here.')}`;
    },
    payments() {
      const from = back(span - 1), got = data.orders.filter((o) => sold(o) && o.pay === 'received' && rupees(o) && (o.paidOn || dayOf(o.created)) >= from);
      const claimed = data.orders.filter((o) => sold(o) && o.pay === 'claimed'), open = data.orders.filter((o) => sold(o) && o.pay === 'pending');
      const methods = Object.keys(WORDS.method).map((k) => [WORDS.method[k], sum(got.filter((o) => o.method === k), total)]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]);
      return `<div class="head"><h1>Payments</h1><div class="row">${spans()}</div></div>
        <div class="stats">${stat('Received', money(sum(got, total)), plural(got.length, 'order'))}${stat('To check', money(sum(claimed.filter(rupees), total)), `${plural(claimed.length, 'order')} marked as paid by customers`)}${stat('Not paid', money(sum(open.filter(rupees), total)), plural(open.length, 'order'))}</div>
        <section><h2>Check these in your UPI app</h2><p class="note">The website cannot see your bank. Press "Money arrived" only after you see the amount there.</p>${cards(claimed, 'Nothing to check.')}</section>
        <section><h2>Not paid yet</h2>${cards(open, 'Everyone has paid.')}</section><section><h2>How the money came in</h2>${bars(methods, money)}</section>`;
    },
    delivery() {
      const slips = at('confirmed', 'packed');
      return `<div class="head"><h1>Delivery</h1>${slips.length ? button('slips', `Print ${plural(slips.length, 'packing slip')}`) : ''}</div>
        <section><h2>To pack (${at('confirmed').length})</h2>${cards(at('confirmed'), 'Nothing to pack.')}</section>
        <section><h2>Packed, ready to send (${at('packed').length})</h2>${cards(at('packed'), 'Nothing waiting to be sent.')}</section>
        <section><h2>On the way (${at('shipped').length})</h2>${cards(at('shipped').sort((a, b) => Number(!!late(b)) - Number(!!late(a))), 'Nothing on the way.')}</section>`;
    },
    sales() {
      const from = back(span - 1), all = between(from), list = all.filter(rupees), before = between(back(span * 2 - 1), back(span)).filter(rupees);
      const now = sum(list, total), then = sum(before, total), spent = data.expenses.filter((e) => e.day >= from);
      const lines = list.flatMap((o) => o.items), missing = lines.some((x) => { const s = data.stock.find((y) => y.id === x.id); return !s || s.cost === null; });
      const cost = sum(lines, (x) => (data.stock.find((y) => y.id === x.id)?.cost || 0) * x.qty);
      const by = (names, key) => Object.entries(names).map(([k, w]) => [w, sum(list.filter((o) => o[key] === k), total)]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]);
      const names = [...new Map(lines.map((x) => [x.id, x.name]))];
      return `<div class="head"><h1>Sales</h1><div class="row">${spans()}${button('csv-orders', 'Download for Excel')}${button('backup', 'Download a backup')}</div></div>
        <div class="stats">${stat('Sales', money(now), then ? `${now >= then ? 'Up' : 'Down'} ${Math.abs(Math.round((now / then - 1) * 100))}% on the period before` : 'No earlier sales to compare')}
        ${stat('Orders', list.length, `${sum(lines, (x) => x.qty)} packs`)}${stat('Average order', list.length ? money(Math.round(now / list.length)) : money(0))}
        ${stat('Estimated profit', !list.length || missing ? 'Not known' : money(now - cost - sum(spent, (e) => e.amount)), missing ? 'Add what each pack costs you under Stock' : 'Sales less pack cost and expenses, before tax')}</div>
        ${all.length > list.length ? `<p class="note" style="margin-top:12px">${plural(all.length - list.length, 'order')} in another currency or without a price not included.</p>` : ''}
        <section><h2>Sales over time</h2>${columns(salesBy(span), money, 'Sales')}</section>
        <div class="half"><section><h2>By product</h2>${bars(names.map(([id, n]) => [n, sum(lines.filter((x) => x.id === id), (x) => x.price * x.qty)]).sort((a, b) => b[1] - a[1]), money)}</section><section><h2>Where orders came from</h2>${bars(by(WORDS.channel, 'channel'), money)}</section></div>
        <section><div class="head"><h2>Expenses: ${money(sum(spent, (e) => e.amount))}</h2>${button('expense', 'Add expense')}</div>${spent.length ? table(['Date', 'For', 'Note', '#Amount', ''], spent.map((e) => [nice(e.day), esc(e.kind), esc(e.note), money(e.amount), button('expense-delete', 'Delete', e.id)])) : '<p class="empty">Add courier, packing and other costs to see your profit.</p>'}</section>`;
    },
    stock() {
      return `<h1>Stock</h1><p class="note" style="margin-top:12px">Count your packs once. After that, every order you do not cancel takes its packs off. Add Flipkart and in-person orders too, so the count stays right.</p>
        <section>${table(['Product', '#Left', '#Sold in 30 days', '#Lasts about', '#Price', '#Costs you', '#You keep', ''], PRODUCTS.map((p) => {
          const s = stockOf(p), price = p.price?.INR ?? null;
          return [`<b>${esc(p.name)}</b> ${esc(p.size)}${s.left !== null && s.left <= s.low ? ' <span class="mark stop">Low</span>' : ''}`, s.left === null ? 'Not counted' : s.left, s.month, s.days === null ? '' : plural(s.days, 'day'), money(price), s.cost === null ? '' : money(s.cost), s.cost === null || !price ? '' : `${money(price - s.cost)} (${Math.round((1 - s.cost / price) * 100)}%)`, button('stock', 'Update', p.id)];
        }))}</section>`;
    },
    customers() {
      const list = customers(), again = list.filter((c) => c.orders > 1).length;
      return `<div class="head"><h1>Customers</h1>${button('csv-customers', 'Download for Excel')}</div>
        <div class="stats">${stat('Customers', list.length)}${stat('Came back', again, list.length ? `${Math.round((again / list.length) * 100)}% ordered more than once` : '')}${stat('Want offers', list.filter((c) => c.offers).length, 'Only send offers to these')}</div>
        <section>${list.length ? table(['Customer', 'PIN or country', '#Orders', '#Spent', 'Last order', 'Offers', ''], list.slice(0, 300).map((c) => [`<b>${esc(c.name)}</b>${c.phone ? `<br>+${esc(c.phone)}` : ''}`, esc(c.place), c.orders, money(c.spent), nice(c.last), c.offers ? 'Yes' : 'No', c.phone && c.offers ? button('remind', 'WhatsApp a reminder', c.key) : ''])) : '<p class="empty">Customers appear here with their first order.</p>'}</section>`;
    },
    enquiries() {
      return `<h1>Trade enquiries</h1>${data.leads.length ? `<ul class="orders">${data.leads.map((l) => `<li class="order"><div><b>${esc(l.business)}</b><br><span class="note">${esc(l.country)}, ${nice(dayOf(l.created))}</span>${l.phone ? `<br>+${esc(l.phone)}` : ''}</div><div>${esc(l.need)}${l.note ? `<br><span class="note">Note: ${esc(l.note)}</span>` : ''}</div><div class="marks"><span class="mark ${l.status === 'new' ? 'wait' : l.status === 'won' ? 'good' : ''}">${WORDS.lead[l.status]}</span></div><div class="do">${l.phone ? button('lead-chat', 'Reply on WhatsApp', l.id, 'strong') : ''}${button('lead', 'Open', l.id)}</div></li>`).join('')}</ul>` : '<p class="empty">Enquiries from the wholesale page appear here.</p>'}`;
    },
    visitors() {
      if (!visits) { api('GET', '/api/owner?view=visits').then((r) => { visits = r.visits; if (tab() === 'visitors') draw(); }).catch((e) => toast(e.message)); return '<h1>Visitors</h1><p class="empty">Loading</p>'; }
      const days = Math.min(span, 90), list = Array.from({ length: days }, (_, i) => back(days - 1 - i));
      const count = (step, detail) => sum(list, (d) => (detail === undefined ? sum(Object.values(visits[d]?.[step] || {}), Number) : visits[d]?.[step]?.[detail]));
      const sources = {};
      for (const d of list) for (const [k, n] of Object.entries(visits[d]?.visit || {})) sources[k] = (sources[k] || 0) + n;
      const seen = count('visit'), sent = count('order');
      const looks = sum(PRODUCTS, (p) => count('product', p.id));
      return `<div class="head"><h1>Visitors</h1><div class="row">${spans()}</div></div>${span > 90 ? '<p class="note">Visitor numbers go back 90 days.</p>' : ''}
        <div class="stats">${stat('Visits', seen)}${stat('Orders sent', sent, seen ? `${((sent / seen) * 100).toFixed(1)}% of visits` : '')}${stat('Went to Flipkart', count('flipkart'))}</div>
        <section><h2>Visits by day</h2>${columns(list.map((d) => [nice(d), count('visit')]), String, 'Visits')}</section>
        <div class="half"><section><h2>How far people get</h2>${bars([['Visited', seen], ['Opened the checkout', count('checkout')], ['Sent an order', sent]])}</section>
        <section><h2>Where they came from</h2><p class="note">Add ?utm_source=instagram to a link you share, and it is counted by that name.</p>${bars(Object.entries(sources).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, n]) => [k === 'direct' ? 'Typed, WhatsApp or unknown' : k, n]))}</section></div>
        <section><h2>Products</h2>${looks || count('bag') ? table(['Product', '#Page opened', '#Added to bag'], PRODUCTS.map((p) => [esc(p.name), count('product', p.id), count('bag', p.id)])) : '<p class="empty">Nothing in this period yet.</p>'}</section>
        <p class="note">Counts one visit per browser tab. No cookies, names or addresses are used, and this device is not counted.</p>`;
    }
  };

  const tab = () => { const t = location.hash.slice(1); return Object.hasOwn(TABS, t) ? t : 'today'; };
  function draw() {
    if (!data) return;
    const now = tab(), badge = { orders: at('new').length, payments: data.orders.filter((o) => sold(o) && o.pay === 'claimed').length, stock: lowStock().length, enquiries: data.leads.filter((l) => l.status === 'new').length };
    $('#tabs').innerHTML = Object.entries(TABS).map(([k, w]) => `<a href="#${k}"${k === now ? ' aria-current="page"' : ''}>${w}${badge[k] ? `<b>${badge[k]}</b>` : ''}</a>`).join('');
    $('#view').innerHTML = PAGES[now]();
    $('#tip').hidden = true;
    document.title = `${at('new').length ? `(${at('new').length}) ` : ''}${TABS[now]} | Owner dashboard`;
  }

  // Pop-up forms
  let onSave = null;
  const popup = (title, body, fn, extra = '') => {
    $('#box').innerHTML = `<form><h2 id="box-title">${esc(title)}</h2>${body}<p class="bad" id="box-error" role="alert" hidden></p><div class="end">${extra}${button('close', 'Cancel')}<button class="small strong" type="submit">Save</button></div></form>`;
    onSave = fn;
    if (!$('#box').open) $('#box').showModal();
  };
  const field = (label, name, value = '', more = '') => `<label>${esc(label)}<input name="${name}" value="${esc(value ?? '')}" ${more}></label>`;
  const pick = (label, name, map, v) => `<label>${esc(label)}<select name="${name}">${options(map, v)}</select></label>`;
  const number = 'type="number" min="0" step="any" inputmode="decimal"';

  const orderForm = (old, set = {}) => {
    const o = { name: '', phone: '', address: '', pin: '', country: 'India', items: [], channel: 'whatsapp', pay: 'pending', method: '', status: 'confirmed', delivery: null, discount: 0, ...old, ...set };
    const goodsList = [...PRODUCTS, ...o.items.filter((x) => !PRODUCTS.some((p) => p.id === x.id))];
    const line = (p) => {
      const x = o.items.find((y) => y.id === p.id), price = x ? x.price : (typeof p.price === 'object' ? p.price?.INR : p.price);
      return `<span>${esc(p.name)}, ${esc(p.size)}</span><input type="number" min="0" step="1" inputmode="numeric" name="qty:${esc(p.id)}" value="${x?.qty || ''}" aria-label="Packs of ${esc(p.name)}"><input ${number} name="price:${esc(p.id)}" value="${esc(price ?? '')}" aria-label="Price of ${esc(p.name)}">`;
    };
    popup(old ? `Order ${o.ref}` : 'Add an order', `
      <div class="pair">${field('Customer name', 'name', o.name)}${field('Phone', 'phone', o.phone, 'type="tel"')}</div>
      <label>Address<textarea name="address" rows="2">${esc(o.address)}</textarea></label>
      <div class="pair">${pick('Country', 'country', Object.fromEntries(COUNTRIES.map((c) => [c, c])), o.country)}${field('PIN code', 'pin', o.pin, 'inputmode="numeric"')}</div>
      <div class="lines"><span class="cap">Product</span><span class="cap">Packs</span><span class="cap">Price each</span>${goodsList.map(line).join('')}</div>
      <div class="pair">${field('Delivery charge', 'delivery', o.delivery, number)}${field('Discount', 'discount', o.discount || '', number)}</div>
      <div class="pair">${pick('Order status', 'status', WORDS.status, o.status)}${pick('Came from', 'channel', WORDS.channel, o.channel)}</div>
      <div class="pair">${pick('Payment', 'pay', WORDS.pay, o.pay)}${pick('Paid by', 'method', WORDS.method, o.method)}</div>
      <div class="pair">${field('Payment reference', 'utr', o.utr)}${field('Paid on', 'paidOn', o.paidOn, 'type="date"')}</div>
      <div class="pair">${field('Courier', 'courier', o.courier)}${field('Tracking number', 'tracking', o.tracking)}</div>
      <div class="pair">${field('Order date', 'created', old ? dayOf(o.created) : today(), 'type="date" required')}${field('Deliver by', 'due', o.due, 'type="date"')}</div>
      <label>Private note<textarea name="note" rows="2">${esc(o.note)}</textarea></label>
      <label class="tick"><input type="checkbox" name="offers"${o.offers ? ' checked' : ''}>Customer asked to receive offers</label>
      ${old && o.phone ? `<div class="row">${Object.entries(LETTERS).map(([k, l]) => button('letter', `WhatsApp: ${l[0].toLowerCase()}`, `${o.ref}|${k}`)).join('')}</div>` : ''}`,
    async (f) => {
      const v = Object.fromEntries(f);
      const body = { action: old ? 'order.update' : 'order.create', ref: old?.ref, offers: f.has('offers') };
      for (const k of ['name', 'phone', 'address', 'country', 'pin', 'delivery', 'discount', 'status', 'channel', 'pay', 'method', 'utr', 'paidOn', 'courier', 'tracking', 'due', 'note']) body[k] = v[k];
      if (v.created !== (old ? dayOf(old.created) : today())) body.created = v.created;
      if (body.pay === 'received' && !body.paidOn) body.paidOn = today();
      body.items = goodsList.filter((p) => Number(v[`qty:${p.id}`]) > 0).map((p) => ({ id: p.id, qty: Number(v[`qty:${p.id}`]), price: v[`price:${p.id}`] }));
      await save(body, old ? 'Order saved' : 'Order added');
    }, old ? button('order-delete', 'Delete', o.ref, 'danger') + button('slip', 'Print slip', o.ref) : '');
  };

  const slip = (o) => `<div class="slip"><h2>${esc(CONFIG.company)}</h2><p>${esc(CONFIG.address)}<br>FSSAI ${esc(CONFIG.fssai)}, GSTIN ${esc(CONFIG.gstin)}, +${esc(CONFIG.whatsapp)}</p>
    <p style="margin-top:18px"><b>Packing slip ${esc(o.ref)}</b>, ${nice(dayOf(o.created))}</p><p style="margin-top:18px">Deliver to<br><b>${esc(o.name)}</b><br>${esc(o.address)}${o.pin ? `, ${esc(o.pin)}` : ''}<br>${esc(o.country)}${o.phone ? `<br>+${esc(o.phone)}` : ''}</p>
    <table><thead><tr><th>Product</th><th>Size</th><th>Packs</th></tr></thead><tbody>${o.items.map((x) => `<tr><td>${esc(x.name)}</td><td>${esc(x.size)}</td><td>${x.qty}</td></tr>`).join('')}</tbody></table>
    <p>Total ${esc(money(total(o), o.currency))}: ${o.pay === 'received' ? 'paid' : o.method === 'cod' ? 'collect cash on delivery' : 'not paid yet'}. This is not a tax invoice.</p></div>`;
  const print = (list) => { $('#print').innerHTML = list.map(slip).join(''); window.print(); };

  const download = (name, type, words) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([words], { type })); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  // A customer could type a formula as their name; the apostrophe stops Excel running it.
  const cell = (v) => { const s = String(v ?? ''); return `"${(typeof v !== 'number' && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
  const csv = (name, rows) => download(`${name}-${today()}.csv`, 'text/csv', `\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\r\n')}`);

  const order = (ref) => data.orders.find((o) => o.ref === ref);
  const ACTS = {
    refresh: async () => { await load(); toast('Up to date'); },
    signout: async () => { await api('DELETE', '/api/login'); showLogin(); },
    close: () => $('#box').close(),
    'order-new': () => orderForm(null),
    'order-edit': (id) => orderForm(order(id)),
    'order-delete': async (id) => { if (confirm(`Delete order ${id} for good? To keep a record, set its status to Cancelled instead.`)) { await save({ action: 'order.delete', ref: id }, 'Order deleted'); $('#box').close(); } },
    step: async (id) => {
      const o = order(id), to = NEXT[o.status][0];
      if (to === 'shipped' && !o.tracking) { orderForm(o, { status: 'shipped' }); $('[name=courier]', $('#box')).focus(); return; }
      await save({ action: 'order.update', ref: id, status: to }, `${o.name || id}: ${WORDS.status[to].toLowerCase()}`);
    },
    paid: async (id) => { const o = order(id); await save({ action: 'order.update', ref: id, pay: 'received', paidOn: today(), ...(o.method ? {} : { method: 'upi' }) }, `${money(total(o), o.currency)} from ${o.name || id} marked as received`); },
    letter: (id) => { const [ref, k] = id.split('|'), o = order(ref); chat(o.phone, LETTERS[k][1](o)); },
    slip: (id) => print([order(id)]),
    slips: () => print(at('confirmed', 'packed')),
    goal: () => popup('Monthly sales goal', field('Goal in rupees', 'goal', data.settings.goal, number), (f) => save({ action: 'goal.set', goal: f.get('goal') }, 'Goal saved')),
    expense: () => popup('Add an expense', `<div class="pair">${field('Date', 'day', today(), 'type="date" required')}${field('Amount in rupees', 'amount', '', `${number} required`)}</div>${pick('For', 'kind', Object.fromEntries(['Courier', 'Packing', 'Ingredients or stock', 'Advertising', 'Flipkart fees', 'Travel', 'Other'].map((k) => [k, k])), 'Courier')}${field('Note', 'note')}`,
      (f) => save({ action: 'expense.add', ...Object.fromEntries(f) }, 'Expense added')),
    'expense-delete': async (id) => { if (confirm('Delete this expense?')) await save({ action: 'expense.delete', id }, 'Expense deleted'); },
    stock: (id) => {
      const p = PRODUCTS.find((x) => x.id === id), s = stockOf(p);
      popup(`${p.name}, ${p.size}`, `${field('Packs you have now', 'count', s.left, 'type="number" min="0" step="1"')}${field('Warn me when this many are left', 'low', s.low, 'type="number" min="0" step="1"')}${field('What one pack costs you, in rupees', 'cost', s.cost, number)}`, (f) => {
        const v = Object.fromEntries(f), body = { action: 'stock.set', id, low: v.low, cost: v.cost };
        if (v.count !== String(s.left ?? '')) body.count = v.count;
        return save(body, 'Stock saved');
      });
    },
    remind: (id) => { const c = customers().find((x) => x.key === id); chat(c.phone, `Hello ${c.name}, thank you for ordering from ${CONFIG.company}. Would you like your jaggery or fryums again? Reply here and we will send them.\nReply STOP if you do not want these messages.`); },
    lead: (id) => {
      const l = data.leads.find((x) => x.id === id);
      popup(l.business, `<p>${esc(l.need)}</p>${pick('Status', 'status', WORDS.lead, l.status)}<label>Private note<textarea name="note" rows="4">${esc(l.note)}</textarea></label>`, (f) => save({ action: 'lead.update', id, ...Object.fromEntries(f) }, 'Enquiry saved'), button('lead-delete', 'Delete', id, 'danger'));
    },
    'lead-delete': async (id) => { if (confirm('Delete this enquiry for good?')) { await save({ action: 'lead.delete', id }, 'Enquiry deleted'); $('#box').close(); } },
    'lead-chat': (id) => { const l = data.leads.find((x) => x.id === id); chat(l.phone, `Hello, this is ${CONFIG.company}. Thank you for your enquiry for ${l.business}: ${l.need}`); },
    'csv-orders': () => csv('orders', [['Order', 'Date', 'Customer', 'Phone', 'Address', 'PIN', 'Country', 'Items', 'Currency', 'Goods', 'Delivery', 'Discount', 'Total', 'Status', 'Payment', 'Paid by', 'Reference', 'Paid on', 'Came from', 'Courier', 'Tracking', 'Note'],
      ...data.orders.map((o) => [o.ref, dayOf(o.created), o.name, o.phone, o.address, o.pin, o.country, o.items.map((x) => `${x.qty} x ${x.name} ${x.size}`).join('; '), o.currency, goods(o) ?? '', o.delivery ?? '', o.discount, total(o) ?? '', WORDS.status[o.status], WORDS.pay[o.pay], WORDS.method[o.method], o.utr, o.paidOn, WORDS.channel[o.channel], o.courier, o.tracking, o.note])]),
    'csv-customers': () => csv('customers', [['Customer', 'Phone', 'PIN or country', 'Orders', 'Spent in rupees', 'Last order', 'Wants offers'], ...customers().map((c) => [c.name, c.phone, c.place, c.orders, c.spent, c.last, c.offers ? 'Yes' : 'No'])]),
    backup: () => download(`backup-${today()}.json`, 'application/json', JSON.stringify(data, null, 2))
  };

  document.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (b?.dataset.filter) { filter = b.dataset.filter; query = ''; draw(); $(`[data-filter="${filter}"]`).focus(); return; }
    if (!b?.dataset.act) return;
    b.disabled = true;
    try { await ACTS[b.dataset.act](b.dataset.id); } catch (err) { toast(err.message); }
    b.disabled = false;
  });
  document.addEventListener('submit', async (e) => {
    e.preventDefault();
    const login = e.target.id === 'login-form', err = login ? $('#login-error') : $('#box-error'), go = $('[type=submit]', e.target), f = new FormData(e.target);
    err.hidden = true; go.disabled = true;
    try {
      if (login) { await api('POST', '/api/login', { password: f.get('password') }); e.target.reset(); $('#password').type = 'password'; await load(); $('#view').focus(); }
      else { await onSave(f); $('#box').close(); }
    } catch (x) { err.textContent = x.message; err.hidden = false; }
    go.disabled = false;
  });
  document.addEventListener('input', (e) => {
    if (e.target.id === 'show-password') $('#password').type = e.target.checked ? 'text' : 'password';
    if (e.target.id === 'q') { const at = e.target.selectionStart; query = e.target.value.trim() ? e.target.value : ''; draw(); $('#q').focus(); $('#q').setSelectionRange(at, at); }
    if (e.target.matches('[data-span]')) { span = Number(e.target.value); draw(); $('[data-span]').focus(); }
  });
  const tip = (e) => {
    const d = e.target.closest?.('[data-tip]'), t = $('#tip');
    t.hidden = !d; if (!d) return;
    t.textContent = d.dataset.tip;
    const r = d.getBoundingClientRect(), w = t.offsetWidth;
    t.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`; t.style.top = `${r.top - 38}px`;
  };
  document.addEventListener('pointerover', tip);
  document.addEventListener('focusin', tip);
  window.addEventListener('hashchange', () => { draw(); window.scrollTo(0, 0); });
  // Fresh orders when you come back to this page, unless a form is open or you are typing a search.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && data && Date.now() - loaded > 60000 && !$('#box').open && document.activeElement?.id !== 'q') load().catch((e) => toast(e.message));
  });
  load().catch((e) => { showLogin(); if (e.message !== 'Please sign in again.') { $('#login-error').textContent = e.message; $('#login-error').hidden = false; } });
}
