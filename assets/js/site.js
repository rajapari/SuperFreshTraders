// Shared behaviour for every page. You should not need to edit this file.
{
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const isLink = (v) => /^https:\/\//i.test(v || '');

  const COUNTRIES = {
    'India': ['INR', '₹'], 'UAE': ['AED', 'AED '], 'Saudi Arabia': ['SAR', 'SAR '], 'Qatar': ['QAR', 'QAR '],
    'Kuwait': ['KWD', 'KWD '], 'Oman': ['OMR', 'OMR '], 'Bahrain': ['BHD', 'BHD ']
  };

  // The bag is remembered in the visitor's own browser.
  const KEY = 'order-list-v1';
  const text = (v) => (typeof v === 'string' ? v : '');
  const digits = (v) => v.replace(/[\s-]/g, ''); // people type "600 088"
  const state = { items: {}, country: 'India', name: '', phone: '', area: '', pin: '', ref: '', offers: false };
  const load = () => {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return; }
    state.items = {};
    for (const p of PRODUCTS) {
      const n = Math.floor(Number(saved.items?.[p.id]));
      if (n > 0) state.items[p.id] = Math.min(n, 999);
    }
    state.country = COUNTRIES[saved.country] ? saved.country : 'India';
    for (const k of ['name', 'phone', 'area', 'pin', 'ref']) state[k] = text(saved[k]);
    state.offers = saved.offers === true;
  };
  load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} };

  // Orders, enquiries and visit counts go to the owner's dashboard. WhatsApp still works if this fails.
  const post = (path, body) => { if (location.protocol.startsWith('http')) fetch(`/api/${path}`, { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {}); };
  // Each step counts once per browser tab, without cookies or personal details. The owner's own device is not counted.
  const count = (step, detail = '-') => {
    try {
      const k = `seen:${step}:${step === 'visit' ? '' : detail}`;
      if (localStorage.getItem('owner-device') || sessionStorage.getItem(k)) return;
      sessionStorage.setItem(k, '1');
    } catch { return; }
    post('event', { step, detail });
  };
  const source = () => {
    const named = new URLSearchParams(location.search).get('utm_source');
    if (named) return named.toLowerCase();
    try { const host = new URL(document.referrer).hostname.replace(/^www\./, ''); return host === location.hostname.replace(/^www\./, '') ? 'direct' : host; } catch { return 'direct'; }
  };

  // Events are also queued here so an analytics service can be connected later.
  const track = (event, data) => (window.dataLayer = window.dataLayer || []).push({ event, ...data });

  // Prices
  const money = (v) => {
    const sign = COUNTRIES[state.country][1];
    return typeof v === 'number' ? sign + v.toLocaleString('en-IN', { maximumFractionDigits: 3 }) : `${sign}[price]`;
  };
  const unit = (p) => p.price?.[COUNTRIES[state.country][0]];
  const inBag = () => PRODUCTS.filter((p) => state.items[p.id]);
  const lineTotal = (p) => (typeof unit(p) === 'number' ? unit(p) * state.items[p.id] : undefined);
  const subtotal = () => inBag().reduce((sum, p) => (sum === undefined || lineTotal(p) === undefined ? undefined : sum + lineTotal(p)), 0);
  const delivery = () => (state.country === 'India' && typeof CONFIG.deliveryCharge === 'number' ? CONFIG.deliveryCharge : undefined);
  const total = () => { const s = subtotal(); return s === undefined ? undefined : s + (delivery() || 0); };
  const deliveryText = () => (delivery() === undefined ? 'Agreed on WhatsApp' : delivery() ? money(delivery()) : 'Free');

  const photo = (p) => `assets/img/${encodeURI(p.photo)}`;
  const tint = (p) => `--tint:${esc(p.tint || '#EEE8E6')}`;

  const say = (box, words) => { if (box) { box.textContent = words; box.hidden = false; } };
  const whatsapp = (words, box) => {
    const number = CONFIG.whatsapp.replace(/\D/g, '');
    if (!number) { say(box, 'Nothing was sent: add your WhatsApp number in assets/js/config.js first.'); return false; }
    window.open(`https://wa.me/${number}?text=${encodeURIComponent(words)}`, '_blank', 'noopener');
    say(box, 'WhatsApp opens with your message written. Press Send there to finish.');
    return true;
  };

  // Business details from config.js
  const blanks = { company: '[Company name]', whatsapp: '[business number]', email: '[email address]', address: '[Office address]', gstin: '[number]', fssai: '[number]', gccLicence: '[if any]', upiId: '[your UPI ID]', upiName: '[payee name]' };
  for (const el of $$('[data-config]')) {
    const k = el.dataset.config, v = CONFIG[k];
    el.textContent = v ? (k === 'whatsapp' ? '+' + v.replace(/\D/g, '') : v) : blanks[k];
  }
  for (const el of $$('[data-store]')) {
    const link = CONFIG[el.dataset.store];
    if (!isLink(link)) { el.hidden = true; continue; }
    el.href = link; el.target = '_blank'; el.rel = 'noopener';
    el.addEventListener('click', () => { track('marketplace_click', { store: el.dataset.store }); if (el.dataset.store === 'flipkart') count('flipkart'); });
  }

  // Bag
  document.body.insertAdjacentHTML('beforeend', `<dialog id="bag" aria-labelledby="bag-title">
    <header><h2 id="bag-title">Your bag</h2><button type="button" class="close" data-close>Close</button></header>
    <div id="bag-lines"></div>
    <footer id="bag-foot"><div class="sum total"><span>Subtotal</span><span id="bag-total"></span></div>
    <p class="note" id="bag-delivery"></p><a class="button wide" href="order.html">Check out</a></footer></dialog>`);
  const bag = $('#bag');
  bag.addEventListener('click', (e) => { if (e.target === bag || e.target.closest('[data-close]')) bag.close(); });

  const change = (id, by) => {
    const n = Math.min(999, Math.max(0, (state.items[id] || 0) + by));
    if (n) state.items[id] = n; else delete state.items[id];
    if (by > 0) { track('add_to_order', { product: id }); count('bag', id); }
    save(); draw();
  };
  const stepper = (p) => {
    const label = esc(`${p.name}, ${p.size}`), id = esc(p.id);
    return `<div class="stepper"><button type="button" data-id="${id}" data-by="-1" aria-label="One less ${label}">−</button><strong>${state.items[p.id]}</strong><button type="button" data-id="${id}" data-by="1" aria-label="One more ${label}">+</button></div>`;
  };
  const controls = (p) => (state.items[p.id] ? stepper(p)
    : `<button type="button" class="add" data-id="${esc(p.id)}" data-by="1" aria-label="Add ${esc(`${p.name}, ${p.size}`)} to bag">Add to bag</button>`);
  const card = (p) => {
    const href = `product.html?id=${encodeURIComponent(p.id)}`;
    return `<article class="card" style="${tint(p)}"><a class="shot" href="${href}" tabindex="-1" aria-hidden="true"><img src="${esc(photo(p))}" alt=""></a>
      <div class="info"><a class="name" href="${href}">${esc(p.name)}</a><span>${esc(p.size)}</span><div class="buy"><strong>${esc(money(unit(p)))}</strong>${controls(p)}</div></div></article>`;
  };
  const item = (p) => `<div class="item" style="${tint(p)}"><div class="pic"><img src="${esc(photo(p))}" alt=""></div><div><b>${esc(p.name)}</b><span class="note">${esc(p.size)}</span><br>${stepper(p)}</div><strong>${esc(money(lineTotal(p)))}</strong></div>`;

  // UPI payment. A web page cannot see whether money arrived, so nothing here ever says "paid".
  const upiId = text(CONFIG.upiId).trim(), upiName = text(CONFIG.upiName).trim();
  const upiReady = /^[\w.-]{2,}@[a-z][a-z0-9.-]*$/i.test(upiId) && !!upiName;
  const upiPossible = () => upiReady && state.country === 'India' && total() > 0;
  const orderRef = () => {
    if (!state.ref) {
      const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      state.ref = 'SFT' + [...crypto.getRandomValues(new Uint8Array(6))].map((n) => letters[n % 32]).join('');
      save();
    }
    return state.ref;
  };
  const upiLink = () => {
    const q = { pn: upiName, am: total().toFixed(2), cu: 'INR', tn: `Order ${orderRef()}`, ...(CONFIG.upiBusiness ? { tr: orderRef() } : {}) };
    return `upi://pay?pa=${upiId}&` + Object.entries(q).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  };

  const grid = $('#products'), find = $('#find'), shelves = $('#shelves'), featured = $('#featured'), one = $('#product-controls'), form = $('#order-form');
  let shelf = 'All';
  const slug = (s) => s.toLowerCase().replace(/ /g, '-');
  const fromHash = () => { shelf = SHELVES.find((x) => [slug(x), encodeURIComponent(slug(x))].includes(location.hash.slice(1))) || 'All'; };
  const wanted = new URLSearchParams(location.search).get('id');
  const known = PRODUCTS.find((p) => p.id === wanted);
  if (one && wanted && !known) location.replace('products.html'); // an old or mistyped link: never show a different product
  const current = one && (known || PRODUCTS[0]);
  let wantsUpi = true; // the customer's own choice, kept while UPI is unavailable for another country
  const payment = () => (form && upiPossible() && form.elements.pay.value === 'upi' ? 'upi' : 'chat');

  function draw() {
    const packs = Object.values(state.items).reduce((a, b) => a + b, 0);
    for (const el of $$('[data-count]')) el.textContent = packs;
    $('#bag-lines').innerHTML = packs ? inBag().map(item).join('') : '<p style="padding-block:24px">Your bag is empty.</p><a class="button" href="products.html">See all products</a>';
    $('#bag-foot').hidden = !packs;
    $('#bag-total').textContent = money(subtotal());
    $('#bag-delivery').textContent = `Delivery: ${deliveryText().toLowerCase().replace('whatsapp', 'WhatsApp')}`;
    if (featured) featured.innerHTML = PRODUCTS.slice(0, 4).map(card).join('');
    if (grid) {
      const q = find.value.trim().toLowerCase();
      grid.innerHTML = PRODUCTS.filter((p) => (shelf === 'All' || p.shelf === shelf) && `${p.name} ${p.shelf}`.toLowerCase().includes(q)).map(card).join('')
        || '<p>Nothing matches. Clear the search or choose All.</p>';
      shelves.innerHTML = ['All', ...SHELVES].map((s) => `<button type="button" aria-pressed="${s === shelf}" data-shelf="${esc(s)}">${esc(s)}</button>`).join('');
    }
    if (one) { one.innerHTML = controls(current); $('#p-price').textContent = money(unit(current)); }
    if (form) drawCheckout(packs);
  }

  function drawCheckout(packs) {
    $('#checkout').hidden = !packs;
    $('#empty').hidden = !!packs;
    if (!packs) return;
    $('#sum-lines').innerHTML = inBag().map(item).join('');
    $('#sum-sub').textContent = money(subtotal());
    $('#sum-delivery').textContent = deliveryText();
    $('#sum-total').textContent = money(total());
    $('#pin-label').hidden = state.country !== 'India';
    const can = upiPossible(), upi = form.elements.pay[0];
    upi.disabled = !can;
    form.elements.pay[can && wantsUpi ? 0 : 1].checked = true;
    $('#upi-note').textContent = !upiReady ? 'Switched off until [your UPI ID] is added.'
      : state.country !== 'India' ? 'Only for orders delivered in India.' : 'Google Pay, PhonePe, Paytm, BHIM or any other UPI app.';
    const paying = payment() === 'upi';
    $('#upi').hidden = !paying;
    if (paying) {
      const qr = qrcode(0, 'M');
      qr.addData(upiLink()); qr.make();
      $('#qr').innerHTML = qr.createSvgTag({ scalable: true, margin: 8 });
      $('#qr svg').setAttribute('aria-label', 'UPI QR code for this order');
      $('#upi-amount').textContent = money(total());
      $('#upi-ref').textContent = orderRef();
      $('#upi-open').hidden = !(CONFIG.upiBusiness && matchMedia('(pointer:coarse)').matches);
      $('#upi-open').href = upiLink();
      $('#upi-extra').hidden = delivery() !== undefined;
    }
    $('#send-order').textContent = paying ? 'I have paid, send my order' : 'Send my order on WhatsApp';
  }

  const message = () => {
    const paying = payment() === 'upi', utr = digits(form.elements.utr.value);
    return [
      `Hello, I would like to order (${orderRef()}):`,
      ...inBag().map((p) => `${state.items[p.id]} × ${p.name}, ${p.size}: ${money(lineTotal(p))}`),
      `Delivery: ${deliveryText()}`,
      `Total: ${money(total())}${delivery() === undefined ? ' plus delivery' : ''}`,
      '',
      `Name: ${state.name.trim()}`,
      `Phone: ${state.phone.trim()}`,
      `Deliver to: ${[state.area.trim(), state.country === 'India' ? digits(state.pin) : '', state.country].filter(Boolean).join(', ')}`,
      paying ? `Payment: I sent ${money(total())} by UPI${utr ? `, UPI reference ${utr}` : ''}. Please check and confirm.` : 'Payment: please tell me how to pay.'
    ].join('\n');
  };

  document.addEventListener('click', async (e) => {
    if (e.target.closest('[data-bag]')) { bag.showModal(); return; }
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.by) {
      const { id, by } = b.dataset, home = b.closest('#bag-lines,#sum-lines,#featured,#products,#product-controls');
      change(id, Number(by));
      const again = $$('[data-id]', home || document).filter((x) => x.dataset.id === id);
      (again.find((x) => x.dataset.by === by) || again[0])?.focus();
    }
    if (b.dataset.shelf) { shelf = b.dataset.shelf; draw(); $$('[data-shelf]').find((x) => x.dataset.shelf === shelf)?.focus(); }
    if (b.dataset.copy) {
      const words = b.dataset.copy === 'id' ? upiId : total().toFixed(2);
      try { await navigator.clipboard.writeText(words); b.textContent = 'Copied'; } catch { b.textContent = 'Press and hold to copy'; }
      setTimeout(() => { b.textContent = 'Copy'; }, 2000);
    }
  });

  for (const select of $$('[data-country]')) {
    select.innerHTML = Object.keys(COUNTRIES).map((c) => `<option>${c}</option>`).join('');
    select.value = state.country;
    select.addEventListener('change', () => { state.country = select.value; save(); draw(); });
  }
  if (grid) { fromHash(); find.addEventListener('input', draw); window.addEventListener('hashchange', () => { fromHash(); draw(); }); }

  if (form) {
    const need = {
      name: [() => state.name.trim(), 'Enter your name.'],
      phone: [() => (state.country === 'India' ? /^(\+?91|0)?[6-9]\d{9}$/ : /^\+?\d{7,15}$/).test(state.phone.replace(/[\s()-]/g, '')), 'Enter your mobile number, so we can reach you about the delivery.'],
      area: [() => state.area.trim(), 'Enter your delivery address.'],
      pin: [() => state.country !== 'India' || /^[1-9]\d{5}$/.test(digits(state.pin)), 'Enter the 6-digit PIN code.'],
      utr: [() => payment() !== 'upi' || /^(\d{12})?$/.test(digits(form.elements.utr.value)), 'A UPI reference has 12 digits. Leave it empty if you cannot find it.']
    };
    const check = (k) => {
      const ok = !!need[k][0](), input = form.elements[k];
      input.setAttribute('aria-invalid', !ok);
      $(`#${k}-error`).textContent = ok ? '' : need[k][1];
      return ok;
    };
    form.elements.offers.checked = state.offers;
    form.elements.offers.addEventListener('change', () => { state.offers = form.elements.offers.checked; save(); });
    for (const k of ['name', 'phone', 'area', 'pin']) {
      form.elements[k].value = state[k];
      form.elements[k].addEventListener('input', () => { state[k] = form.elements[k].value; save(); });
    }
    for (const k of Object.keys(need)) form.elements[k].addEventListener('input', () => { if (form.elements[k].getAttribute('aria-invalid') === 'true') check(k); });
    for (const r of form.elements.pay) r.addEventListener('change', () => { wantsUpi = r.value === 'upi'; draw(); });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const wrong = Object.keys(need).filter((k) => !check(k));
      if (wrong.length) return form.elements[wrong[0]].focus();
      track('whatsapp_order', { country: state.country, payment: payment() });
      $('#new-order').hidden = !whatsapp(message(), $('#order-status'));
      count('order');
      post('order', {
        ref: orderRef(), name: state.name, phone: state.phone, address: state.area, pin: state.pin, country: state.country, offers: state.offers,
        items: inBag().map((p) => ({ id: p.id, qty: state.items[p.id] })), payment: payment(), utr: form.elements.utr.value
      });
    });
    $('#new-order').addEventListener('click', () => {
      state.items = {}; state.ref = ''; form.elements.utr.value = '';
      $('#order-status').hidden = true; $('#new-order').hidden = true;
      save(); draw();
    });
  }

  if (one) {
    const p = current;
    document.title = `${p.name} | ${CONFIG.company}`;
    $('.detail').style.setProperty('--tint', p.tint || '#EEE8E6');
    $('#p-name').textContent = p.name;
    $('#p-about').textContent = p.about || '';
    $('#p-photo').src = photo(p); $('#p-photo').alt = p.name;
    const label = { 'p-size': p.size, 'p-ingredients': p.ingredients, 'p-use': p.use, 'p-storage': p.storage, 'p-nutrition': p.nutrition, 'p-best': p.bestBefore, 'p-origin': p.origin, 'p-packer': p.packer };
    for (const [id, v] of Object.entries(label)) { $('#' + id).textContent = v || ''; $('#' + id).parentElement.hidden = !v; }
    $('#p-pack').textContent = p.size;
    const link = isLink(p.flipkart) ? p.flipkart : isLink(CONFIG.flipkart) ? CONFIG.flipkart : '';
    if (link) { const a = $('#p-flipkart'); a.href = link; a.hidden = false; a.addEventListener('click', () => { track('marketplace_click', { store: 'flipkart', product: p.id }); count('flipkart'); }); }
  }
  for (const el of $$('[data-if-upi]')) el.hidden = (el.dataset.ifUpi === 'on') !== upiReady;
  draw();

  // The bag can change in another tab, or on a later page before the visitor presses Back. Read it again, so it is not overwritten.
  const refresh = () => {
    load();
    for (const select of $$('[data-country]')) select.value = state.country;
    if (form) {
      for (const k of ['name', 'phone', 'area', 'pin']) if (form.elements[k].value !== state[k]) form.elements[k].value = state[k];
      form.elements.offers.checked = state.offers;
    }
    draw();
  };
  window.addEventListener('pageshow', (e) => { if (e.persisted) refresh(); });
  window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) refresh(); });

  count('visit', source());
  if (one && known) count('product', known.id);
  if (form && inBag().length) count('checkout');

  // Forms open a ready-written WhatsApp message.
  $('#trade-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target));
    track('trade_enquiry', { country: v.country });
    whatsapp(`Trade enquiry\nBusiness: ${v.business}\nCountry: ${v.country}\nPhone: ${v.phone}\nNeeds each month: ${v.need}`, $('#trade-status'));
    post('enquiry', v);
  });
  for (const b of $$('[data-message]')) b.addEventListener('click', () => { track('offer_message', { offer: b.dataset.message }); whatsapp(b.dataset.message, $('#' + b.dataset.status)); });
}
