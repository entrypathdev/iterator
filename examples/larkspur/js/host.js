/*
 * Larkspur host app. A tiny history-routed SPA standing in for "your app on the
 * dev server". It knows nothing about Iterator; the overlay only reads its DOM
 * and listens to route changes, as the real runtime would.
 *
 * The step 2 change ships with a deliberate flaw (the Undo toast leaves after
 * about two seconds rather than six) so there is something real to push back on.
 */
(() => {
  'use strict';
  const D = window.LARKSPUR_DATA;
  const BEFORE = new URLSearchParams(location.search).has('before');
  const view = document.getElementById('view');
  const toasts = document.getElementById('toasts');

  const store = {
    get(key, fallback) { try { return JSON.parse(sessionStorage.getItem('larkspur:' + key)) ?? fallback; } catch { return fallback; } },
    set(key, value) { try { sessionStorage.setItem('larkspur:' + key, JSON.stringify(value)); } catch { /* private mode */ } },
  };

  const state = {
    orders: D.orders.map((o) => ({ ...o })),
    selected: new Set(),
    notes: store.get('notes', {}),
    checkout: { ...D.checkout },
    page: null,
  };

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const money = (n) => '£' + Number(n).toFixed(2);
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const time = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

  const ICON = {
    orders: '<path d="M3 4.5h12M3 9h12M3 13.5h7"/>',
    stock: '<path d="M4 3h3.5v12H4zM9.5 3H13l2 12h-3.5z"/>',
    customers: '<circle cx="9" cy="6" r="3"/><path d="M3.5 15c.7-2.8 2.9-4.3 5.5-4.3s4.8 1.5 5.5 4.3"/>',
    settings: '<circle cx="9" cy="9" r="2.3"/><path d="M9 2v2M9 14v2M2 9h2M14 9h2M4 4l1.4 1.4M12.6 12.6 14 14M4 14l1.4-1.4M12.6 5.4 14 4"/>',
    search: '<circle cx="8" cy="8" r="5"/><path d="m12 12 3.5 3.5"/>',
    plus: '<path d="M9 3.5v11M3.5 9h11"/>',
    download: '<path d="M9 3v8M5.5 7.5 9 11l3.5-3.5M3.5 14.5h11"/>',
    check: '<path d="m4 9.5 3.2 3L14 5.5"/>',
    chevron: '<path d="m5 7 4 4 4-4"/>',
    back: '<path d="M11 4 6 9l5 5"/>',
  };
  const ico = (name, size = 16) => `<svg viewBox="0 0 18 18" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[name]}</svg>`;

  // ---------------------------------------------------------------- routing
  function parse() {
    const path = location.pathname.replace(/\/+$/, '');
    return { path: path && path !== '/index.html' ? path : '/orders', query: new URLSearchParams(location.search) };
  }

  if (location.pathname === '/' || location.pathname === '/index.html') history.replaceState(null, '', '/orders' + location.search);

  function go(href) {
    if (href === location.pathname + location.search) return;
    history.pushState(null, '', href);
    render();
  }

  const SECTIONS = [
    { key: 'orders', label: 'Orders', href: '/orders' },
    { key: 'stock', label: 'Stock', href: '/stock' },
    { key: 'customers', label: 'Customers', href: '/customers/c-1042' },
    { key: 'settings', label: 'Settings', href: '/settings/checkout' },
  ];

  function renderNav(section) {
    const waiting = state.orders.filter((o) => o.status === 'awaiting-dispatch').length;
    const html = SECTIONS.map((s) => `
      <a href="${s.href}" ${s.key === section ? 'aria-current="page"' : ''}>
        ${ico(s.key, 17)}<span>${s.label}</span>${s.key === 'orders' && waiting ? `<span class="count">${waiting}</span>` : ''}
      </a>`).join('');
    $$('[data-nav]').forEach((n) => { n.innerHTML = html; });
  }

  function render() {
    const { path, query } = parse();
    const section = path.split('/')[1];
    const pageKey = section === 'customers' || section === 'settings' ? path : section;
    const samePage = pageKey === state.page;
    renderNav(section);

    if (section === 'orders') {
      if (!samePage) view.innerHTML = ordersPage();
      updateOrders(query);
      document.title = 'Orders · Larkspur';
    } else if (section === 'stock') {
      if (!samePage) view.innerHTML = stockPage();
      document.title = 'Stock · Larkspur';
    } else if (section === 'customers') {
      view.innerHTML = customersPage(path.split('/')[2]);
      document.title = 'Customers · Larkspur';
    } else if (section === 'settings') {
      view.innerHTML = settingsPage(path.split('/')[2] || 'checkout');
      document.title = 'Settings · Larkspur';
    } else {
      view.innerHTML = `<div class="page not-found"><h1 style="font-family:var(--serif);font-weight:400">Page not found</h1><p>Nothing lives at <code>${esc(path)}</code>.</p></div>`;
    }
    if (!samePage && state.page !== null) window.scrollTo(0, 0);
    state.page = pageKey;
  }

  // ---------------------------------------------------------------- orders
  function ordersPage() {
    const filter = BEFORE
      ? `<label class="select-old">Status
           <select aria-label="Status"><option>All statuses</option>${D.statuses.slice(1).map((s) => `<option>${s.label}</option>`).join('')}</select>
         </label>`
      : `<div class="chips" role="group" aria-label="Filter by status" data-testid="status-filter"></div>`;
    return `
      <div class="page">
        <header class="page-head">
          <div><h1>Orders</h1><p>${D.today} · <span data-orders-sub></span></p></div>
          <div class="head-actions">
            <button class="btn" type="button">${ico('download')}<span class="lbl">Export</span></button>
            <button class="btn btn-primary" type="button" aria-label="New order">${ico('plus')}<span class="lbl">New order</span></button>
          </div>
        </header>
        <div class="filters">
          ${filter}
          <label class="search">${ico('search')}<input type="search" data-order-search placeholder="Search orders or customers" aria-label="Search orders"></label>
        </div>
        <section class="panel table-panel" aria-label="Orders">
          <div class="table-bar" data-testid="orders-toolbar"></div>
          <table class="orders">
            <thead>
              <tr>
                <th class="col-check"><input type="checkbox" data-select-all aria-label="Select all visible orders"></th>
                <th class="col-no">Order</th>
                <th>Customer</th>
                <th class="col-items num">Items</th>
                <th class="col-total num">Total</th>
                <th class="col-placed">Placed</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody data-orders-body></tbody>
          </table>
          <div class="table-empty" data-orders-empty hidden>No orders match that search.</div>
        </section>
      </div>`;
  }

  function visibleOrders() {
    const status = parse().query.get('status') || 'all';
    const term = ($('[data-order-search]')?.value || '').trim().toLowerCase();
    return state.orders.filter((o) =>
      (status === 'all' || o.status === status) &&
      (!term || o.no.toLowerCase().includes(term) || o.customer.toLowerCase().includes(term)));
  }

  function updateOrders(query = parse().query) {
    const status = query.get('status') || 'all';
    const chips = $('.chips');
    if (chips) {
      chips.innerHTML = D.statuses.map((s) => {
        const n = s.key === 'all' ? state.orders.length : state.orders.filter((o) => o.status === s.key).length;
        return `<button type="button" class="chip" data-status="${s.key}" aria-pressed="${s.key === status}">${s.label}<span class="n">${n}</span></button>`;
      }).join('');
    }
    const rows = visibleOrders();
    const label = D.statuses.find((s) => s.key === status)?.label.toLowerCase();
    const sub = $('[data-orders-sub]');
    if (sub) sub.textContent = `${state.orders.filter((o) => o.status === 'awaiting-dispatch').length} awaiting dispatch`;

    $('[data-orders-body]').innerHTML = rows.map((o) => `
      <tr data-no="${o.no}" class="${state.selected.has(o.no) ? 'is-selected' : ''}">
        <td class="col-check"><input type="checkbox" data-select="${o.no}" ${state.selected.has(o.no) ? 'checked' : ''} aria-label="Select order ${o.no}"></td>
        <td class="col-no"><span class="order-no">#${o.no}</span></td>
        <td><span class="cust-name">${esc(o.customer)}</span><span class="cust-sub"><span class="order-no">#${o.no}</span> · ${money(o.total)}</span></td>
        <td class="col-items num">${o.items}</td>
        <td class="col-total num">${money(o.total)}</td>
        <td class="col-placed placed">${esc(o.placed)}</td>
        <td><span class="status ${o.status}">${D.statuses.find((s) => s.key === o.status).label}</span></td>
      </tr>`).join('');
    $('[data-orders-empty]').hidden = rows.length > 0;

    const all = $('[data-select-all]');
    const selectedVisible = rows.filter((o) => state.selected.has(o.no)).length;
    all.checked = rows.length > 0 && selectedVisible === rows.length;
    all.indeterminate = selectedVisible > 0 && selectedVisible < rows.length;

    const bar = $('[data-testid="orders-toolbar"]');
    const n = state.selected.size;
    bar.classList.toggle('is-selecting', n > 0);
    bar.innerHTML = n
      ? `<span class="tb-count">${n} selected</span>
         <span class="tb-actions">
           <button type="button" class="btn btn-sm btn-primary" data-act="dispatch">Mark dispatched</button>
           <button type="button" class="btn btn-sm" data-act="labels">Print labels</button>
         </span>
         <button type="button" class="link-btn tb-clear" data-act="clear">Clear</button>`
      : `<span class="tb-count">${rows.length} ${status === 'all' ? 'orders' : label}</span>
         <span class="tb-hint">Tick orders to dispatch them together</span>
         <span class="tb-sort">Newest first ${ico('chevron', 14)}</span>`;
    renderNav('orders');
  }

  function dispatchSelected() {
    const changed = state.orders.filter((o) => state.selected.has(o.no) && o.status !== 'dispatched');
    if (!changed.length) { toast('Those orders are already dispatched.'); return; }
    const previous = changed.map((o) => [o.no, o.status]);
    changed.forEach((o) => { o.status = 'dispatched'; });
    state.selected.clear();
    updateOrders();
    flashRows(changed.map((o) => o.no));
    const word = changed.length === 1 ? 'order' : 'orders';
    // The flaw under review: the brief says six seconds, this gives ~two.
    toast(`${changed.length} ${word} marked as dispatched`, {
      action: 'Undo',
      ms: 2200,
      onAction() {
        previous.forEach(([no, status]) => { state.orders.find((o) => o.no === no).status = status; });
        updateOrders();
        flashRows(previous.map(([no]) => no));
        toast(`${changed.length} ${word} moved back`, { ms: 2400 });
      },
    });
  }

  function flashRows(nos) {
    nos.forEach((no) => {
      const tr = $(`tr[data-no="${no}"]`);
      if (tr) { tr.classList.add('just-changed'); setTimeout(() => tr.classList.remove('just-changed'), 1300); }
    });
  }

  // ---------------------------------------------------------------- stock
  function stockPage() {
    const low = D.books.filter((b) => b.stock > 0 && b.stock <= b.reorder).length;
    const rows = D.books.map((b) => {
      const isLow = !BEFORE && b.stock > 0 && b.stock <= b.reorder;
      const badge = isLow
        ? `<span class="low" tabindex="0" data-testid="low-stock-${b.isbn}" aria-describedby="tip-${b.isbn}">Low
             <span class="tip" role="tooltip" id="tip-${b.isbn}">Reorder point is <b>${b.reorder}</b>. ${D.supplier.name} usually delivers in ${D.supplier.lead} working days.</span>
           </span>`
        : '';
      const qty = b.stock === 0 ? '<span class="oos">Out of stock</span>' : '';
      return `
        <div class="stock-row" data-isbn="${b.isbn}">
          <span class="cover" style="--c:${b.colour};--c2:${b.colour2}" aria-hidden="true"></span>
          <div class="book">
            <div class="book-title">${esc(b.title)}</div>
            <div class="book-meta">${esc(b.author)} · <span class="isbn">${b.isbn}</span><span class="m-price">${money(b.price)}</span></div>
          </div>
          <span class="c-format">${b.format}</span>
          <span class="c-price">${money(b.price)}</span>
          <span class="c-stock">${badge}${qty}<span class="qty ${b.stock === 0 ? 'zero' : ''}">${b.stock}</span></span>
        </div>`;
    }).join('');
    return `
      <div class="page">
        <header class="page-head">
          <div><h1>Stock</h1><p>1,284 titles · ${low} at or below reorder point</p></div>
          <div class="head-actions">
            <button class="btn" type="button">Import</button>
            <button class="btn btn-primary" type="button" aria-label="Add title">${ico('plus')}<span class="lbl">Add title</span></button>
          </div>
        </header>
        <div class="filters">
          <label class="search" style="margin-left:0">${ico('search')}<input type="search" placeholder="Search titles, authors or ISBN" aria-label="Search stock"></label>
        </div>
        <section class="panel stock-panel" aria-label="Titles">
          <div class="stock-head"><span></span><span>Title</span><span>Format</span><span style="text-align:right">Price</span><span style="text-align:right">In stock</span></div>
          ${rows}
        </section>
      </div>`;
  }

  // ---------------------------------------------------------------- customers
  function customersPage(id) {
    const index = !id;
    const c = D.customers.find((x) => x.id === id) || D.customers[0];
    const note = state.notes[c.id]?.text ?? c.note;
    const saved = state.notes[c.id]?.at ?? c.noteSaved;
    const initials = (name) => name.split(' ').map((p) => p[0]).join('').slice(0, 2);
    const recent = state.orders.filter((o) => o.cid === c.id).slice(0, 3);
    const recentRows = (recent.length ? recent : [{ no: 'LB-1988', placed: '21 Nov', total: 17.98, status: 'dispatched' }, { no: 'LB-1904', placed: '2 Nov', total: 31.47, status: 'dispatched' }])
      .map((o) => `<li><span class="order-no">#${o.no}</span><span class="placed">${esc(o.placed)}</span><span class="status ${o.status}">${D.statuses.find((s) => s.key === o.status).label}</span><span class="t">${money(o.total)}</span></li>`).join('');
    return `
      <div class="page">
        <header class="page-head"><div><h1>Customers</h1><p>612 customers · 38 new this month</p></div></header>
        <div class="cust-layout ${index ? 'is-index' : ''}">
          <aside class="panel cust-list" aria-label="Customer list">
            <label class="search">${ico('search')}<input type="search" placeholder="Search customers" aria-label="Search customers"></label>
            <ul>${D.customers.map((x) => `
              <li><a href="/customers/${x.id}" ${!index && x.id === c.id ? 'aria-current="page"' : ''}>
                <span class="avatar sm" aria-hidden="true">${initials(x.name)}</span>
                <span><b>${esc(x.name)}</b><small>${x.orders} orders · ${esc(x.town)}</small></span>
              </a></li>`).join('')}
            </ul>
          </aside>
          <section class="panel cust-detail" aria-label="${esc(c.name)}">
            <a class="back" href="/customers">${ico('back', 15)} All customers</a>
            <div class="cust-top">
              <span class="avatar lg" aria-hidden="true">${initials(c.name)}</span>
              <div><h2>${esc(c.name)}</h2><p>Customer since ${c.since} · ${c.orders} orders · ${money(c.spent)} spent</p></div>
              <button class="btn btn-sm" type="button">Email</button>
            </div>
            <dl class="facts">
              <div><dt>Email</dt><dd>${c.email}</dd></div>
              <div><dt>Phone</dt><dd>${c.phone}</dd></div>
              <div><dt>Town</dt><dd>${esc(c.town)}</dd></div>
              <div><dt>Marketing</dt><dd>Opted in</dd></div>
            </dl>
            <div class="notes">
              <div class="notes-head">
                <label for="customer-notes">Notes</label>
                <span class="save-state ${saved ? 'is-saved' : ''}" data-save-state data-cid="${c.id}">${saved ? `Saved ${esc(saved)}` : 'No notes yet'}</span>
              </div>
              <textarea id="customer-notes" class="notes-input" data-cid="${c.id}" rows="4" placeholder="Anything the team should know about ${esc(c.name.split(' ')[0])}">${esc(note)}</textarea>
              <p class="notes-help">Only staff can see notes. They save as you type.</p>
            </div>
            <h3 class="sub-h">Recent orders</h3>
            <ul class="mini-orders">${recentRows}</ul>
          </section>
        </div>
      </div>`;
  }

  let noteTimer = null;
  function onNoteInput(el) {
    const cid = el.dataset.cid;
    const label = $('[data-save-state]');
    label.className = 'save-state is-editing';
    label.textContent = 'Editing…';
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => {
      label.className = 'save-state is-saving';
      label.textContent = 'Saving…';
      setTimeout(() => {
        const at = time();
        state.notes[cid] = { text: el.value, at };
        store.set('notes', state.notes);
        if (label.isConnected) { label.className = 'save-state is-saved'; label.textContent = `Saved at ${at}`; }
      }, 650);
    }, 900);
  }

  // ---------------------------------------------------------------- settings
  function settingsPage(tab) {
    const tabs = [['shop', 'Shop details'], ['checkout', 'Checkout'], ['notifications', 'Notifications'], ['staff', 'Staff']];
    const nav = `<nav class="subtabs" aria-label="Settings">${tabs.map(([k, l]) => `<a href="/settings/${k}" ${k === tab ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;
    const s = state.checkout;
    const sw = (key, on, extra = '') => `<button type="button" class="switch" role="switch" aria-checked="${on}" data-switch="${key}" ${extra}></button>`;
    let body;
    if (tab === 'checkout') {
      // Note: no gift wrap section. The agent's step 5 target is genuinely absent here.
      body = `
        <section class="panel set-section">
          <header><h2>Delivery</h2><p>What customers can choose at checkout.</p></header>
          <div class="set-row"><div class="label"><b>Standard delivery</b><small>2–4 working days, tracked</small></div>
            <label class="money ${s.standard ? '' : 'is-off'}">£<input inputmode="decimal" value="${s.standardPrice}" aria-label="Standard delivery price"></label>${sw('standard', s.standard, 'aria-label="Standard delivery"')}</div>
          <div class="set-row"><div class="label"><b>Next-day delivery</b><small>Order by 2pm, Monday to Thursday</small></div>
            <label class="money ${s.nextDay ? '' : 'is-off'}">£<input inputmode="decimal" value="${s.nextDayPrice}" aria-label="Next-day delivery price"></label>${sw('nextDay', s.nextDay, 'aria-label="Next-day delivery"')}</div>
          <div class="set-row"><div class="label"><b>Click and collect</b><small>Ready in two hours during opening times</small></div>${sw('collect', s.collect, 'aria-label="Click and collect"')}</div>
        </section>
        <section class="panel set-section">
          <header><h2>Free delivery</h2><p>Waive standard delivery above a basket total.</p></header>
          <div class="set-row"><div class="label"><b>Free over</b><small>Applies to standard delivery only</small></div>
            <label class="money">£<input inputmode="decimal" value="${s.freeOver}" aria-label="Free delivery threshold"></label></div>
        </section>
        <section class="panel set-section">
          <header><h2>Payments</h2></header>
          <div class="set-row"><div class="label"><b>Card payments</b><small>Required while the shop is open</small></div>${sw('card', true, 'disabled aria-label="Card payments"')}</div>
          <div class="set-row"><div class="label"><b>Pay by bank</b><small>Instant bank transfer at checkout</small></div>${sw('bank', s.bank, 'aria-label="Pay by bank"')}</div>
        </section>
        <div class="set-actions"><span class="saved" data-settings-saved></span><button type="button" class="btn btn-primary" data-act="save-settings">Save changes</button></div>`;
    } else if (tab === 'shop') {
      body = `
        <section class="panel set-section">
          <header><h2>Shop details</h2><p>Shown on receipts and the shop website.</p></header>
          <div class="field"><label for="f-name">Shop name</label><input id="f-name" value="Larkspur Books"></div>
          <div class="field"><label for="f-addr">Address</label><input id="f-addr" value="14 Market Street, Hebden Bridge"></div>
          <div class="field"><label for="f-hours">Opening times</label><input id="f-hours" value="Tue–Sat, 9:30 to 17:30"></div>
        </section>`;
    } else {
      body = `<section class="panel set-section placeholder">Nothing to change here in this demo.</section>`;
    }
    return `
      <div class="page">
        <header class="page-head"><div><h1>Settings</h1><p>Larkspur Books, Hebden Bridge</p></div></header>
        ${nav}
        ${body}
      </div>`;
  }

  // ---------------------------------------------------------------- toasts
  function toast(text, { action, onAction, ms = 3200 } = {}) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.innerHTML = `<span class="tick">${ico('check', 14)}</span><span>${esc(text)}</span>${action ? `<button type="button" class="toast-act">${esc(action)}</button>` : ''}`;
    toasts.append(el);
    const leave = () => { el.classList.add('is-leaving'); setTimeout(() => el.remove(), 180); };
    const t = setTimeout(leave, ms);
    if (action) el.querySelector('button').addEventListener('click', () => { clearTimeout(t); leave(); onAction?.(); });
  }

  // ---------------------------------------------------------------- events
  view.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-status]');
    if (chip) {
      const status = chip.dataset.status;
      go(status === 'all' ? '/orders' : `/orders?status=${status}`);
      return;
    }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'dispatch') dispatchSelected();
    if (act === 'labels') toast(`Sent ${state.selected.size} ${state.selected.size === 1 ? 'label' : 'labels'} to the shop printer`);
    if (act === 'clear') { state.selected.clear(); updateOrders(); }
    if (act === 'save-settings') {
      const out = $('[data-settings-saved]');
      out.textContent = `Saved at ${time()}`;
      toast('Checkout settings saved');
    }
    const sw = e.target.closest('[data-switch]');
    if (sw && !sw.disabled) {
      const on = sw.getAttribute('aria-checked') !== 'true';
      sw.setAttribute('aria-checked', String(on));
      state.checkout[sw.dataset.switch] = on;
      sw.closest('.set-row')?.querySelector('.money')?.classList.toggle('is-off', !on);
    }
  });

  view.addEventListener('change', (e) => {
    const box = e.target.closest('[data-select]');
    if (box) {
      box.checked ? state.selected.add(box.dataset.select) : state.selected.delete(box.dataset.select);
      updateOrders();
      return;
    }
    if (e.target.matches('[data-select-all]')) {
      const rows = visibleOrders();
      if (e.target.checked) rows.forEach((o) => state.selected.add(o.no));
      else rows.forEach((o) => state.selected.delete(o.no));
      updateOrders();
    }
  });

  view.addEventListener('input', (e) => {
    if (e.target.matches('[data-order-search]')) updateOrders();
    if (e.target.matches('#customer-notes')) onNoteInput(e.target);
  });

  // Links within the app go through the router, not a page load.
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="/"]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || a.target) return;
    e.preventDefault();
    go(a.getAttribute('href'));
  });
  addEventListener('popstate', render);

  // Iterator asks before it changes the page, so the app's own router can
  // take it there instead of a full page load.
  addEventListener('iterator:navigate', (e) => {
    e.preventDefault();
    go(e.detail.route);
  });

  render();

})();
