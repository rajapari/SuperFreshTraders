// Shared behaviour for every page. You should not need to edit this file.
{
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const isLink = (v) => /^https:\/\//i.test(v || '');

  const COUNTRIES = {
    'India': ['INR', '₹'], 'UAE': ['AED', 'AED'], 'Saudi Arabia': ['SAR', 'SAR'], 'Qatar': ['QAR', 'QAR'],
    'Kuwait': ['KWD', 'KWD'], 'Oman': ['OMR', 'OMR'], 'Bahrain': ['BHD', 'BHD']
  };

  // The order list is remembered in the visitor's own browser.
  const KEY = 'order-list-v1';
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const state = { items: {}, country: COUNTRIES[saved.country] ? saved.country : 'India', name: String(saved.name || ''), area: String(saved.area || '') };
  for (const p of PRODUCTS) {
    const n = Math.floor(Number(saved.items?.[p.id]));
    if (n > 0) state.items[p.id] = Math.min(n, 999);
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };

  // Events are queued here so an analytics service can be connected later. Nothing is sent now.
  const track = (event, data) => (window.dataLayer = window.dataLayer || []).push({ event, ...data });

  const price = (p) => {
    const [code, sign] = COUNTRIES[state.country];
    const v = p.price?.[code];
    return typeof v === 'number' ? `${sign} ${v.toLocaleString('en-IN')}` : `${sign} [price]`;
  };
  const photo = (p) => `assets/img/${encodeURI(p.photo)}`;

  const say = (box, text) => { if (box) { box.textContent = text; box.hidden = false; } };
  const whatsapp = (text, box) => {
    const number = CONFIG.whatsapp.replace(/\D/g, '');
    if (!number) return say(box, 'Nothing was sent: add your WhatsApp number in assets/js/config.js first.');
    const link = `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
    if (!window.open(link, '_blank', 'noopener')) say(box, 'WhatsApp should open in a new tab.');
  };

  // Business details from config.js
  const blanks = { company: '[Company name]', whatsapp: '[business number]', email: '[email address]', address: '[Office address]', gstin: '[number]', fssai: '[number]', gccLicence: '[if any]', gccMarketplaceName: '[GCC marketplace]' };
  for (const el of $$('[data-config]')) {
    const k = el.dataset.config, v = CONFIG[k];
    el.textContent = v ? (k === 'whatsapp' ? '+' + v.replace(/\D/g, '') : v) : blanks[k];
  }
  document.title = document.title.replace('[Company name]', CONFIG.company || '[Company name]');
  for (const el of $$('[data-store]')) {
    if (isLink(CONFIG[el.dataset.store])) {
      el.href = CONFIG[el.dataset.store]; el.target = '_blank'; el.rel = 'noopener';
      $('[data-hint]', el)?.remove();
      el.addEventListener('click', () => track('marketplace_click', { store: el.dataset.store }));
    }
  }

  // Order list
  const lines = () => PRODUCTS.filter((p) => state.items[p.id]).map((p) => `${state.items[p.id]} × ${p.name}, ${p.size}`);
  const message = () => ['Hello, I would like to order:', ...lines(),
    `Deliver to: ${state.area.trim() ? state.area.trim() + ', ' : ''}${state.country}`,
    ...(state.name.trim() ? [`Name: ${state.name.trim()}`] : [])].join('\n');
  const change = (id, by) => {
    const n = Math.min(999, Math.max(0, (state.items[id] || 0) + by));
    if (n) state.items[id] = n; else delete state.items[id];
    if (by > 0) track('add_to_order', { product: id });
    save(); draw();
  };

  const controls = (p) => {
    const n = state.items[p.id] || 0, label = esc(`${p.name}, ${p.size}`), id = esc(p.id);
    return n
      ? `<div class="stepper"><button type="button" data-id="${id}" data-by="-1" aria-label="One less ${label}">−</button><strong>${n}</strong><button type="button" data-id="${id}" data-by="1" aria-label="One more ${label}">+</button></div>`
      : `<button type="button" class="add" data-id="${id}" data-by="1" aria-label="Add ${label} to order">Add to order</button>`;
  };

  const grid = $('#products'), find = $('#find'), shelves = $('#shelves'), panel = $('#order'), one = $('#product-controls');
  let shelf = 'All';
  const fromHash = () => { const s = decodeURIComponent(location.hash.slice(1)).replace(/-/g, ' '); shelf = SHELVES.find((x) => x.toLowerCase() === s) || shelf; };
  const current = one && (PRODUCTS.find((p) => p.id === new URLSearchParams(location.search).get('id')) || PRODUCTS[0]);

  function draw() {
    const count = Object.values(state.items).reduce((a, b) => a + b, 0);
    for (const el of $$('[data-count]')) el.textContent = count ? ` (${count})` : '';
    if (grid) {
      const q = find.value.trim().toLowerCase();
      const list = PRODUCTS.filter((p) => (shelf === 'All' || p.shelf === shelf) && `${p.name} ${p.shelf}`.toLowerCase().includes(q));
      grid.innerHTML = list.map((p) => `<article class="card"><img src="${esc(photo(p))}" alt="" width="98" height="130"><div><a href="product.html?id=${encodeURIComponent(p.id)}">${esc(p.name)}</a><span>${esc(p.size)}</span><strong>${esc(price(p))}</strong>${controls(p)}</div></article>`).join('')
        || '<p>Nothing matches. Clear the search or choose All.</p>';
      shelves.innerHTML = ['All', ...SHELVES].map((s) => `<button type="button" aria-pressed="${s === shelf}" data-shelf="${esc(s)}">${esc(s)}</button>`).join('');
    }
    if (panel) {
      $('#has-order').hidden = !count;
      $('#no-order').hidden = !!count;
      $('#message').textContent = message();
      $('#india-only').hidden = state.country !== 'India';
      $('#order-status').hidden = true;
    }
    if (one) { one.innerHTML = controls(current); $('#p-price').textContent = price(current); }
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.by) {
      const { id, by } = b.dataset;
      change(id, Number(by));
      const again = $$('[data-id]').filter((x) => x.dataset.id === id);
      (again.find((x) => x.dataset.by === by) || again[0])?.focus();
    }
    if (b.dataset.shelf) { shelf = b.dataset.shelf; draw(); $$('[data-shelf]').find((x) => x.dataset.shelf === shelf)?.focus(); }
  });

  for (const select of $$('[data-country]')) {
    select.innerHTML = Object.keys(COUNTRIES).map((c) => `<option>${c}</option>`).join('');
    select.value = state.country;
    select.addEventListener('change', () => { state.country = select.value; save(); draw(); });
  }
  if (grid) { fromHash(); find.addEventListener('input', draw); window.addEventListener('hashchange', () => { fromHash(); draw(); }); }
  if (panel) {
    for (const k of ['name', 'area']) {
      const input = $(`#order-${k}`);
      input.value = state[k];
      input.addEventListener('input', () => { state[k] = input.value; save(); draw(); });
    }
    $('#send-order').addEventListener('click', () => { track('whatsapp_order', { country: state.country }); whatsapp(message(), $('#order-status')); });
  }
  if (one) {
    const p = current;
    document.title = `${p.name} | ${CONFIG.company || '[Company name]'}`;
    $('#p-name').textContent = p.name;
    $('#p-about').textContent = p.about || '';
    $('#p-photo').src = photo(p); $('#p-photo').alt = p.name;
    const label = { 'p-size': p.size, 'p-ingredients': p.ingredients, 'p-use': p.use, 'p-storage': p.storage, 'p-nutrition': p.nutrition, 'p-best': p.bestBefore, 'p-origin': p.origin, 'p-packer': p.packer };
    for (const [id, v] of Object.entries(label)) { $('#' + id).textContent = v || ''; $('#' + id).parentElement.hidden = !v; }
    const link = isLink(p.flipkart) ? p.flipkart : isLink(CONFIG.flipkart) ? CONFIG.flipkart : '';
    if (link) { const a = $('#p-flipkart'); a.href = link; a.hidden = false; a.addEventListener('click', () => track('marketplace_click', { store: 'flipkart', product: p.id })); }
  }
  draw();
  if (panel && location.hash === '#order') panel.scrollIntoView();

  // Forms open a ready-written WhatsApp message; the website itself stores nothing.
  $('#trade-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    track('trade_enquiry', { country: v.country });
    whatsapp(`Trade enquiry\nBusiness: ${v.business}\nCountry: ${v.country}\nNeeds each month: ${v.need}`, $('#trade-status'));
  });
  for (const b of $$('[data-message]')) b.addEventListener('click', () => { track('offer_message', { offer: b.dataset.message }); whatsapp(b.dataset.message, $('#' + b.dataset.status)); });
}
