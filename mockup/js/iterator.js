/*
 * Iterator: reviewer overlay runtime (static mock-up).
 *
 * No dependencies. Reads a playlist the agent prepared, drives the host's
 * router to each step, rings the target without dimming anything, and
 * collects a verdict per step. Feedback is copied as Markdown or JSON keyed
 * by step ID and playlist version. Nothing is sent anywhere.
 *
 * Demo only: ?state=<name> stages a fixed state for the gallery and turns
 * off persistence. See PRESETS at the bottom.
 */
(() => {
  'use strict';
  const P = window.ITERATOR_PLAYLIST;
  if (!P || !P.steps || !P.steps.length) return;

  const N = P.steps.length;
  const PRESET = new URLSearchParams(location.search).get('state');
  const KEY = `iterator:${P.id}:rev-${P.version.rev}`;
  const SEARCH_MS = 2000;
  const phone = matchMedia('(max-width: 720px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const isMac = /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
  const VLABEL = { approved: 'Approved', changes: 'Changes requested', skipped: 'Skipped' };

  // ------------------------------------------------------------------ state
  // S is what the reviewer did (persisted per playlist + rev, so a dev-server
  // reload mid-review picks up where they left off). ui is transient.
  const fresh = () => ({ phase: 'intro', index: 0, collapsed: false, verdicts: {}, startedAt: null, finishedAt: null, copiedAt: null });
  let S = fresh();
  if (!PRESET) {
    try {
      const saved = JSON.parse(sessionStorage.getItem(KEY));
      if (saved && saved.verdicts) S = { ...fresh(), ...saved };
    } catch { /* ignore */ }
  }
  const ui = {
    list: false, composing: false, drafts: {}, openBefore: {}, detailsOpen: false,
    target: null, status: 'idle', token: 0, searchMs: SEARCH_MS, radius: 8,
    ringBox: null, ringKey: '', glide: null,
    format: 'markdown', copied: false, copyFailed: false, copyTimer: 0,
    dir: 0, stepChanged: true, confirmRestart: false, advanceTimer: 0,
    batching: false, offsetTop: 0,
  };
  const save = () => { if (!PRESET) try { sessionStorage.setItem(KEY, JSON.stringify(S)); } catch { /* ignore */ } };

  // ---------------------------------------------------------------- helpers
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const cur = () => P.steps[S.index];
  const path = () => {
    const h = location.hash.replace(/^#/, '');
    return (h ? h.split('?')[0] : '/').replace(/(.)\/+$/, '$1');
  };
  const fmtTime = (iso) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const fmtDate = (iso) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  const tally = () => {
    const t = { approved: 0, changes: 0, skipped: 0, todo: 0 };
    P.steps.forEach((s) => { t[S.verdicts[s.id]?.verdict || 'todo'] += 1; });
    return t;
  };
  const reviewedCount = () => P.steps.filter((s) => S.verdicts[s.id]).length;

  const ICONS = {
    check: '<path d="M3.4 8.4 6.6 11.6 12.6 4.6"/>',
    pencil: '<path d="M10.3 2.7a1.6 1.6 0 0 1 2.3 0l.7.7a1.6 1.6 0 0 1 0 2.3l-6.8 6.8-3.4.5.5-3.4z"/>',
    skip: '<path d="M3.6 3.8 9 8l-5.4 4.2z"/><path d="M12.2 3.8v8.4"/>',
    left: '<path d="M10 3.5 5.5 8l4.5 4.5"/>',
    right: '<path d="M6 3.5 10.5 8 6 12.5"/>',
    up: '<path d="M3.5 10 8 5.5l4.5 4.5"/>',
    down: '<path d="M3.5 6 8 10.5 12.5 6"/>',
    list: '<path d="M6 4h7.5M6 8h7.5M6 12h7.5"/><path d="M2.6 4h.01M2.6 8h.01M2.6 12h.01" stroke-width="2.4"/>',
    alert: '<path d="M8 2.2 14.3 13H1.7z"/><path d="M8 6.4v3"/><path d="M8 11.3h.01" stroke-width="2.3"/>',
    locate: '<circle cx="8" cy="8" r="4.3"/><circle cx="8" cy="8" r="1.1" fill="currentColor"/><path d="M8 1.2v2.3M8 12.5v2.3M1.2 8h2.3M12.5 8h2.3"/>',
    copy: '<rect x="5.5" y="5.5" width="8" height="8" rx="1.6"/><path d="M10.5 5.5V4A1.5 1.5 0 0 0 9 2.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5"/>',
    route: '<path d="M2.5 8h8"/><path d="M7.4 4.8 10.6 8l-3.2 3.2"/><path d="M13.5 3v10"/>',
    restart: '<path d="M2.8 8a5.2 5.2 0 1 0 1.6-3.8"/><path d="M2.6 2.2v3.1h3.1"/>',
    image: '<rect x="2" y="3" width="12" height="10" rx="1.8"/><path d="m2.6 11 3.4-3.4 3 3 2-2 2.4 2.4"/><circle cx="10.6" cy="6" r=".9"/>',
    chevron: '<path d="M6 3.5 10.5 8 6 12.5"/>',
    arrowUp: '<path d="M8 13V3.5"/><path d="M4 7.5 8 3.5l4 4"/>',
    arrowDown: '<path d="M8 3v9.5"/><path d="M4 8.5l4 4 4-4"/>',
    search: '<circle cx="7" cy="7" r="4.4"/><path d="m10.4 10.4 3.1 3.1"/>',
  };
  // The Iterator mark: two finished steps and a tick, cut out of a tile.
  // One colour (currentColor), so it takes the accent, or green when done.
  let markN = 0;
  const brandMark = (cls = '') => {
    const id = `itr-mark-${++markN}`;
    return `<span class="itr-mark ${cls}" aria-hidden="true"><svg viewBox="0 0 100 100"><mask id="${id}"><rect width="100" height="100" fill="#fff"/><g stroke="#000" stroke-width="9.14" fill="none"><path d="M13 60.5H25M34.5 60.5H46.5"/><path d="M55.5 50.5 65.5 60.5 87 35.5"/></g></mask><rect width="100" height="100" rx="17.86" fill="currentColor" mask="url(#${id})"/></svg></span>`;
  };

  const icon = (n, s = 16, sw = 1.6) => `<svg class="itr-i" viewBox="0 0 16 16" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;

  // -------------------------------------------------------------------- DOM
  const root = document.createElement('div');
  root.className = 'itr-root';
  root.setAttribute('data-iterator', '');
  root.innerHTML = `
    <div class="itr-ring" aria-hidden="true"><button class="itr-tag" type="button" tabindex="-1" data-act="expand" title="Open this step"></button></div>
    <button class="itr-offscreen" type="button" data-act="locate" hidden></button>
    <section class="itr-card" aria-label="Iterator review" data-corner="br"></section>
    <div class="itr-sr" aria-live="polite"></div>`;
  const ring = root.querySelector('.itr-ring');
  const tag = root.querySelector('.itr-tag');
  const off = root.querySelector('.itr-offscreen');
  const card = root.querySelector('.itr-card');
  const live = root.querySelector('.itr-sr');
  const spacer = document.createElement('div');
  spacer.setAttribute('data-iterator-spacer', '');
  spacer.setAttribute('aria-hidden', 'true');
  document.body.append(spacer, root);

  const announce = (msg) => { live.textContent = ''; setTimeout(() => { live.textContent = msg; }, 40); };

  // ------------------------------------------------------------------ views
  // The crumb names the playlist; the intro leaves it out because its title is right below.
  function head({ list = false, collapse = true, crumb = true } = {}) {
    return `
      <button class="itr-grab" type="button" data-act="collapse" tabindex="-1" aria-hidden="true"></button>
      <header class="itr-head">
        ${brandMark()}
        <span class="itr-brand">Iterator</span>
        ${crumb ? `<span class="itr-sep">/</span>
        <span class="itr-pl" title="${esc(P.title)}">${esc(P.title)}</span>` : '<span class="itr-pl"></span>'}
        ${list ? `<button class="itr-iconbtn" type="button" data-act="list" aria-expanded="${ui.list}" title="All steps" aria-label="All steps">${icon('list')}</button>` : ''}
        ${collapse ? `<button class="itr-iconbtn" type="button" data-act="collapse" title="Tuck away (Esc)" aria-label="Tuck away">${icon('down')}</button>` : ''}
      </header>`;
  }

  function progress() {
    const segs = P.steps.map((s, i) => {
      const v = S.verdicts[s.id]?.verdict;
      const label = `${i + 1}. ${s.title}${v ? ` (${VLABEL[v].toLowerCase()})` : ''}`;
      return `<li><button type="button" class="itr-seg" data-act="jump" data-arg="${i}" ${v ? `data-v="${v}"` : ''} ${i === S.index ? 'aria-current="step"' : ''} title="${esc(label)}" aria-label="Go to step ${esc(label)}"></button></li>`;
    }).join('');
    const last = S.index === N - 1;
    return `
      <nav class="itr-progress" aria-label="Steps">
        <div class="itr-progress-row">
          <span class="itr-count">Step <b>${S.index + 1}</b> of ${N}<span class="itr-count-sub"> · ${reviewedCount()} reviewed</span></span>
          <button class="itr-iconbtn" type="button" data-act="prev" ${S.index === 0 ? 'disabled' : ''} title="Previous step  [" aria-label="Previous step">${icon('left')}</button>
          <button class="itr-iconbtn" type="button" data-act="next" title="${last ? 'Wrap up' : 'Next step  ]'}" aria-label="${last ? 'Wrap up' : 'Next step'}">${icon('right')}</button>
        </div>
        <ol class="itr-segs">${segs}</ol>
      </nav>`;
  }

  function viewIntro() {
    const v = P.version;
    return `
      ${head({ crumb: false })}
      <div class="itr-body">
        <h2 class="itr-title itr-title-lg">${esc(P.title)}</h2>
        <ol class="itr-plan">
          ${P.steps.map((s, i) => `<li><span class="itr-n">${String(i + 1).padStart(2, '0')}</span><span class="t">${esc(s.title)}</span></li>`).join('')}
        </ol>
      </div>
      <div class="itr-foot">
        <button class="itr-btn itr-primary is-block" type="button" data-act="start">Start review ${icon('right', 14, 2)}</button>
        <p class="itr-vermeta"><span>rev ${v.rev}</span><span>·</span><code>${esc(v.commit)}</code><span>·</span><code>${esc(v.branch)}</code><span>·</span><span>prepared ${fmtTime(v.preparedAt)}</span></p>
      </div>`;
  }

  function notice(s) {
    if (ui.status === 'offroute') {
      return `
        <div class="itr-notice is-route" role="status">${icon('route')}
          <div>
            <h4>This step is on <code>${esc(s.route)}</code></h4>
            <p>You’re on <code>${esc(path())}</code>. The highlight comes back when you return.</p>
            <div class="itr-row"><button class="itr-chipbtn" type="button" data-act="goto">Take me back</button></div>
          </div>
        </div>`;
    }
    if (ui.status === 'missing') {
      return `
        <div class="itr-notice" role="status">${icon('alert')}
          <div>
            <h4>Can’t find this step’s target</h4>
            <p>Looked for <code>${esc(s.target)}</code> on <code>${esc(s.route)}</code> for ${SEARCH_MS / 1000} seconds. It may be behind a flag, renamed or not built yet. You can still follow the steps by hand.</p>
            <div class="itr-row">
              <button class="itr-chipbtn" type="button" data-act="retry">${icon('search', 13, 1.8)} Look again</button>
              ${ui.composing ? '' : `<button class="itr-chipbtn is-warn" type="button" data-act="flag">${icon('pencil', 13, 1.8)} Tell the agent</button>`}
            </div>
          </div>
        </div>`;
    }
    return '';
  }

  function verdictLine(v) {
    const when = v.at ? ` at ${fmtTime(v.at)}` : '';
    let html = `<div class="itr-vline is-${v.verdict}"><span class="itr-dot"></span><span><b>${VLABEL[v.verdict]}</b>${when}</span></div>`;
    if (v.verdict === 'changes' && v.note && !ui.composing) {
      html += `<div class="itr-quote">${esc(v.note)} <button class="itr-link" type="button" data-act="edit-note">Edit</button></div>`;
    }
    return html;
  }

  function beforeShot(s) {
    const open = !!ui.openBefore[s.id];
    return `
      <figure class="itr-before ${open ? 'is-open' : ''}">
        <button type="button" data-act="before" aria-expanded="${open}" aria-label="${open ? 'Shrink' : 'Expand'} the before screenshot"><img src="${esc(s.before)}" alt="How this looked before the change" style="object-position:${esc(s.beforeFocus || 'left top')}"></button>
        <figcaption>${icon('image', 13)}<span>Before the change, captured by the agent</span><span>${open ? 'Shrink' : 'Expand'}</span></figcaption>
      </figure>`;
  }

  function details(s) {
    return `
      <details class="itr-details" ${ui.detailsOpen ? 'open' : ''}>
        <summary>${icon('chevron', 12, 2)} Technical details</summary>
        <dl>
          <dt>Target</dt><dd>${esc(s.target)}</dd>
          ${s.files ? `<dt>Files</dt><dd>${s.files.map(esc).join('<br>')}</dd>` : ''}
          <dt>Version</dt><dd>rev ${P.version.rev} · ${esc(P.version.commit)}</dd>
        </dl>
      </details>`;
  }

  function verdictButtons(v) {
    const pressed = (k) => String(v?.verdict === k);
    return `
      <div class="itr-verdicts" role="group" aria-label="Your verdict on this step">
        <button class="itr-btn itr-approve" type="button" data-act="approve" aria-pressed="${pressed('approved')}">${icon('check', 15, 2)} Approve</button>
        <button class="itr-btn itr-changes" type="button" data-act="changes" aria-pressed="${pressed('changes')}">${icon('pencil', 14, 1.8)} Request changes</button>
        <button class="itr-btn itr-skip" type="button" data-act="skip" aria-pressed="${pressed('skipped')}">Skip</button>
      </div>`;
  }

  function composer(s, v) {
    const draft = ui.drafts[s.id] ?? v?.note ?? '';
    return `
      <div class="itr-compose">
        <label class="itr-compose-label" for="itr-note">${icon('pencil', 14, 1.8)} Request changes <span>on <code>${esc(s.id)}</code></span></label>
        <textarea id="itr-note" rows="4" placeholder="What happened, and what should happen instead?">${esc(draft)}</textarea>
        <div class="itr-compose-row">
          <span class="itr-hint"><kbd>${isMac ? '⌘' : 'Ctrl'}</kbd><kbd>↵</kbd><span>to save</span></span>
          <button class="itr-btn itr-ghost" type="button" data-act="cancel-note">Cancel</button>
          <button class="itr-btn itr-save" type="button" data-act="save-note" ${draft.trim() ? '' : 'disabled'}>Save request</button>
        </div>
      </div>`;
  }

  function viewStep() {
    const s = cur();
    const v = S.verdicts[s.id];
    const status = ui.status === 'searching'
      ? '<span class="itr-finding">Finding target…</span>'
      : ui.status === 'found'
        ? `<button class="itr-iconbtn" type="button" data-act="locate" title="Show me the target" aria-label="Scroll to the target">${icon('locate', 15)}</button>`
        : '';
    return `
      ${head({ list: true })}
      ${progress()}
      <div class="itr-body">
        <div class="itr-meta"><code class="itr-id" title="Step ID">${esc(s.id)}</code><span class="itr-route">${esc(s.route)}</span>${status}</div>
        <h2 class="itr-title" tabindex="-1">${esc(s.title)}</h2>
        ${v ? verdictLine(v) : ''}
        ${notice(s)}
        <section class="itr-sec"><h3 class="itr-label">Try</h3><ol class="itr-try">${s.instructions.map((t) => `<li><span>${t}</span></li>`).join('')}</ol></section>
        <section class="itr-sec"><h3 class="itr-label">Expect</h3><div class="itr-expect">${s.expected}</div></section>
        ${s.before ? beforeShot(s) : ''}
        ${details(s)}
      </div>
      <div class="itr-foot">${ui.composing ? composer(s, v) : verdictButtons(v)}</div>`;
  }

  function stepRow(s, i, { route }, extra = '') {
    const v = S.verdicts[s.id]?.verdict;
    const isCur = S.phase === 'step' && i === S.index;
    const glyph = v === 'approved' ? icon('check', 12, 2.2) : v === 'changes' ? icon('pencil', 11, 2) : v === 'skipped' ? icon('skip', 11, 1.8) : String(i + 1);
    const right = route
      ? `<span class="itr-jr">${esc(s.route)}</span>`
      : `<span class="itr-vlabel ${v ? `is-${v}` : ''}">${v ? VLABEL[v] : 'Not reviewed'}</span>`;
    return `
      <li>
        <button class="itr-jumprow ${isCur ? 'is-current' : ''}" type="button" data-act="jump" data-arg="${i}" ${isCur ? 'aria-current="step"' : ''}>
          <span class="itr-vicon ${v ? `is-${v}` : isCur ? 'is-current' : ''}">${glyph}</span>
          <span class="itr-jt"><span class="t">${esc(s.title)}</span><code>${esc(s.id)}</code></span>
          ${right}
        </button>
        ${extra}
      </li>`;
  }

  function viewList() {
    return `
      ${head({ list: true })}
      ${progress()}
      <div class="itr-body">
        <div class="itr-listhead"><h3 class="itr-label">All steps</h3><span>${reviewedCount()} of ${N} reviewed</span></div>
        <ol class="itr-jump">${P.steps.map((s, i) => stepRow(s, i, { route: true })).join('')}</ol>
      </div>
      <div class="itr-foot itr-foot-split">
        <button class="itr-btn itr-ghost" type="button" data-act="restart">${icon('restart', 14)} ${ui.confirmRestart ? 'Clear every verdict?' : 'Start over'}</button>
        <button class="itr-btn itr-primary" type="button" data-act="wrap">Wrap up ${icon('right', 14, 2)}</button>
      </div>`;
  }

  function viewRecap() {
    const t = tally();
    const v = P.version;
    const done = t.todo === 0;
    const firstTodo = P.steps.findIndex((s) => !S.verdicts[s.id]);
    const stack = ['approved', 'changes', 'skipped', 'todo'].filter((k) => t[k]).map((k) => `<span class="${k}" style="flex:${t[k]}"></span>`).join('');
    const legend = [['approved', 'approved'], ['changes', 'changes requested'], ['skipped', 'skipped'], ['todo', 'not reviewed']]
      .filter(([k]) => t[k]).map(([k, l]) => `<li class="${k}"><i></i><b>${t[k]}</b> ${l}</li>`).join('');
    const rows = P.steps.map((s, i) => {
      const r = S.verdicts[s.id];
      let extra = '';
      if (r?.targetFound === false) extra += `<span class="itr-flag">${icon('alert', 11, 2)} Target not found</span>`;
      if (r?.note) extra += `<blockquote class="itr-rnote">${esc(r.note)}</blockquote>`;
      return stepRow(s, i, { route: false }, extra);
    }).join('');
    const fmtName = ui.format === 'json' ? 'JSON' : 'Markdown';
    return `
      ${head()}
      <div class="itr-body">
        <h2 class="itr-title">${done ? 'Review complete' : 'Wrapping up early'}</h2>
        <p class="itr-vermeta is-left"><span>rev ${v.rev}</span><span>·</span><code>${esc(v.commit)}</code>${S.finishedAt ? `<span>·</span><span>reviewed ${fmtDate(S.finishedAt)}</span>` : ''}</p>
        <div class="itr-stack" aria-hidden="true">${stack}</div>
        <ul class="itr-legend">${legend}</ul>
        ${done ? '' : `
          <div class="itr-notice is-todo">${icon('alert')}
            <div>
              <h4>${t.todo} ${t.todo === 1 ? 'step has' : 'steps have'} no verdict yet</h4>
              <p>They’ll be listed as not reviewed. You can still copy your feedback now.</p>
              <div class="itr-row"><button class="itr-chipbtn" type="button" data-act="jump" data-arg="${firstTodo}">Review step ${firstTodo + 1}</button></div>
            </div>
          </div>`}
        <ol class="itr-rlist">${rows}</ol>
        <h3 class="itr-label">What you’ll copy</h3>
        <pre class="itr-pre" tabindex="0" aria-label="${fmtName} feedback preview">${highlight(output())}</pre>
      </div>
      <div class="itr-foot">
        <div class="itr-export-head">
          <h3 class="itr-label">Copy for your agent</h3>
          <div class="itr-tabs" role="tablist" aria-label="Format">
            <button type="button" role="tab" aria-selected="${ui.format === 'markdown'}" data-act="format" data-arg="markdown">Markdown</button>
            <button type="button" role="tab" aria-selected="${ui.format === 'json'}" data-act="format" data-arg="json">JSON</button>
          </div>
        </div>
        <div class="itr-copyrow">
          <button class="itr-btn itr-primary ${ui.copied ? 'is-done' : ''}" type="button" data-act="copy">${ui.copied ? `${icon('check', 15, 2)} Copied ${fmtName}` : `${icon('copy', 15)} Copy ${fmtName}`}</button>
          <button class="itr-btn itr-skip" type="button" data-act="finish">Done</button>
        </div>
        ${ui.copyFailed ? '<p class="itr-foot-note">Your browser blocked copying. Select the preview above and copy it by hand.</p>' : ''}
      </div>`;
  }

  function mini(withCurrent = true) {
    return `<span class="itr-mini" aria-hidden="true">${P.steps.map((s, i) => {
      const v = S.verdicts[s.id]?.verdict;
      return `<i class="${v || (withCurrent && i === S.index ? 'current' : '')}"></i>`;
    }).join('')}</span>`;
  }

  function viewPill() {
    if (S.phase === 'intro') {
      return `
        <button class="itr-pill" type="button" data-act="expand" aria-label="Open the review playlist">
          ${brandMark()}
          <span class="itr-pill-title">${N} steps to review</span>
          <span class="itr-pill-count">${esc(P.title)}</span>
          ${icon('up', 15)}
        </button>`;
    }
    const s = cur();
    return `
      <button class="itr-pill" type="button" data-act="expand" aria-label="Open step ${S.index + 1} of ${N}: ${esc(s.title)}">
        ${brandMark()}
        <span class="itr-pill-count"><b>${S.index + 1}</b>/${N}</span>
        ${mini()}
        <span class="itr-pill-title">${esc(s.title)}</span>
        ${icon('up', 15)}
      </button>`;
  }

  function viewDone() {
    const t = tally();
    const sum = [t.approved && `${t.approved} approved`, t.changes && `${t.changes} to change`, t.skipped && `${t.skipped} skipped`, t.todo && `${t.todo} open`].filter(Boolean).join(' · ');
    return `
      <div class="itr-done">
        ${brandMark('is-ok')}
        <span class="itr-done-text"><b>${S.copiedAt ? 'Feedback copied' : t.todo ? 'Wrapped up early' : 'Review finished'}</b><span>${sum}</span></span>
        ${mini(false)}
        <button class="itr-iconbtn ${ui.copied ? 'is-done' : ''}" type="button" data-act="copy" title="Copy ${ui.format === 'json' ? 'JSON' : 'Markdown'} again" aria-label="Copy feedback again">${icon(ui.copied ? 'check' : 'copy', 15)}</button>
        <button class="itr-iconbtn" type="button" data-act="expand" title="Open the recap" aria-label="Open the recap">${icon('up', 15)}</button>
      </div>`;
  }

  const VIEWS = { intro: viewIntro, step: viewStep, list: viewList, recap: viewRecap, pill: viewPill, done: viewDone };
  function viewName() {
    if (S.collapsed) return S.phase === 'recap' ? 'done' : 'pill';
    if (S.phase === 'intro') return 'intro';
    if (S.phase === 'recap') return 'recap';
    return ui.list ? 'list' : 'step';
  }

  // ----------------------------------------------------------------- render
  function render({ animate = true } = {}) {
    const name = viewName();
    const prevName = card.dataset.view;
    const entering = !prevName || name !== prevName || ui.stepChanged;

    // Keep focus, caret and scroll steady across re-renders.
    const a = document.activeElement;
    let focusSel = null;
    if (a && card.contains(a)) {
      focusSel = a.id ? `#${a.id}` : a.dataset.act ? `[data-act="${a.dataset.act}"]${a.dataset.arg ? `[data-arg="${a.dataset.arg}"]` : ''}` : '.itr-title';
    }
    const sel = a && 'selectionStart' in a ? [a.selectionStart, a.selectionEnd] : null;
    const bodyScroll = card.querySelector('.itr-body')?.scrollTop || 0;
    const before = prevName ? card.getBoundingClientRect() : null;
    const beforeRadius = prevName ? getComputedStyle(card).borderRadius : null;
    card.getAnimations().forEach((x) => x.cancel()); // the morph picks up from `before`

    card.dataset.view = name;
    card.innerHTML = `<div class="itr-view ${entering && prevName ? 'is-entering' : ''}" data-dir="${ui.dir}">${VIEWS[name]()}</div>`;
    ui.stepChanged = false;
    ui.dir = 0;

    if (!entering) { const b = card.querySelector('.itr-body'); if (b) b.scrollTop = bodyScroll; }
    if (focusSel) {
      const el = card.querySelector(focusSel) || card.querySelector('.itr-title[tabindex]') || card.querySelector('.itr-head [data-act="collapse"]') || card.querySelector('.itr-pill, .itr-done button');
      if (el) {
        el.focus({ preventScroll: true });
        if (sel && el.setSelectionRange) try { el.setSelectionRange(sel[0], sel[1]); } catch { /* ignore */ }
      }
    }
    tag.textContent = String(S.index + 1);
    measure(); // before the morph animation overrides the size
    keepClear({ instant: true });
    updateSpacer();
    if (before && animate && !reduced.matches) morph(before, beforeRadius);
  }

  // Grow or shrink from the anchored corner, so pill ⇄ card reads as one object.
  function morph(before, radius) {
    const after = card.getBoundingClientRect();
    if (Math.abs(after.width - before.width) < 2 && Math.abs(after.height - before.height) < 2 &&
        Math.abs(after.left - before.left) < 2 && Math.abs(after.top - before.top) < 2) return;
    const corner = phone.matches ? 'bl' : card.dataset.corner || 'br';
    const anchoredLeft = corner[1] === 'r' ? after.right - before.width : after.left;
    const anchoredTop = corner[0] === 'b' ? after.bottom - before.height : after.top;
    card.animate([
      { width: `${before.width}px`, height: `${before.height}px`, borderRadius: radius, transform: `translate(${before.left - anchoredLeft}px, ${before.top - anchoredTop}px)` },
      { width: `${after.width}px`, height: `${after.height}px`, borderRadius: getComputedStyle(card).borderRadius, transform: 'none' },
    ], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }

  // -------------------------------------------------------- card placement
  // The card docks in a corner, never covers the target, and moves as little
  // as it can:
  // - It picks its side once, when a step opens. Scrolling only moves the page
  //   up and down, so a side that is clear of the target sideways stays clear
  //   however far the reviewer scrolls.
  // - It also keeps out of the target's row, so whatever labels it is readable.
  // - A target too wide to avoid sideways (a toolbar across the table) keeps
  //   the card on its side, and the page scrolls the target into the space
  //   above or below the card.
  // - While the reviewer scrolls, it moves only if it would actually touch the
  //   target, and only to a corner that is fully clear, nearest first. If no
  //   corner is clear, it stays put rather than hop across the screen.
  // - With no target (intro, recap, a missing step) it goes home, bottom right.
  const EDGE = 16;   // gap between the card and the viewport edge
  const ROOM = 14;   // clearance kept around the target when choosing a spot
  const TOUCH = 2;   // how close the target can get before the card moves

  const spot = (k, w, h) => ({ x: k[1] === 'r' ? innerWidth - EDGE - w : EDGE, y: k[0] === 'b' ? innerHeight - EDGE - h : EDGE, w, h });
  const shift = (r, dy) => ({ left: r.left, right: r.right, top: r.top - dy, bottom: r.bottom - dy, height: r.height });
  const flipV = (k) => (k[0] === 'b' ? 't' : 'b') + k[1];
  const flipH = (k) => k[0] + (k[1] === 'r' ? 'l' : 'r');
  function hits(a, r, pad) {
    const ix = Math.min(a.x + a.w, r.right + pad) - Math.max(a.x, r.left - pad);
    const iy = Math.min(a.y + a.h, r.bottom + pad) - Math.max(a.y, r.top - pad);
    return ix > 0 && iy > 0 ? ix * iy : 0;
  }
  const clearSideways = (a, r) => a.x + a.w <= r.left - ROOM || a.x >= r.right + ROOM;
  const clearOfRow = (a, r) => a.y + a.h <= r.top - ROOM || a.y >= r.bottom + ROOM;

  // Where the target will be once any scroll the runtime started has landed.
  function targetRect() {
    const el = S.phase === 'step' && ui.status === 'found' && ui.target?.isConnected ? ui.target : null;
    if (!el || !el.getClientRects().length) return null;
    return shift(el.getBoundingClientRect(), ui.scrollGoal == null ? 0 : ui.scrollGoal - scrollY);
  }

  function moveCard(k, instant = false) {
    if (k === (card.dataset.corner || 'br')) return;
    const from = card.getBoundingClientRect();
    card.dataset.corner = k;
    if (instant || reduced.matches) return;
    const to = card.getBoundingClientRect();
    card.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)` }, { transform: 'none' }],
      { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }

  // After a scroll, a resize or a change in the card's size.
  function keepClear({ instant = false } = {}) {
    if (phone.matches || (ui.arriving && ui.arriving === ui.target)) return;
    const current = card.dataset.corner || 'br';
    const r = targetRect();
    if (!r) {
      if (S.phase !== 'step' || ui.status === 'missing' || ui.status === 'offroute') moveCard('br', instant);
      return;
    }
    const { cardW: w, cardH: h } = ui;
    const here = spot(current, w, h);
    if (!hits(here, r, TOUCH)) return;
    // The nearest corner that is fully clear. If none is, stay put rather
    // than swap one bad spot for another across the screen.
    const dest = [flipV(current), flipH(current), flipV(flipH(current))]
      .map((k) => { const a = spot(k, w, h); return { k, room: hits(a, r, ROOM), touch: hits(a, r, TOUCH), dist: Math.abs(a.x - here.x) + Math.abs(a.y - here.y) }; })
      .filter((c) => !c.touch)
      .sort((a, b) => a.room - b.room || a.dist - b.dist)[0];
    if (!dest) return;
    moveCard(dest.k, instant);
  }

  // How far to scroll so the target sits inside [lo, hi], as the page allows.
  function scrollDelta(r, lo, hi, force = false) {
    if (!force && r.top >= lo && r.bottom <= hi) return 0;
    const room = hi - lo;
    const want = r.height > room ? r.top - lo : r.top + r.height / 2 - (lo + room / 2);
    const se = document.scrollingElement;
    return Math.max(-se.scrollTop, Math.min(se.scrollHeight - innerHeight - se.scrollTop, want));
  }
  function scrollPage(dy) {
    if (Math.abs(dy) <= 2) return;
    ui.scrollGoal = scrollY + dy;
    clearTimeout(ui.goalTimer); // in case the page never actually scrolls
    ui.goalTimer = setTimeout(() => { ui.scrollGoal = null; }, 1500);
    window.scrollBy({ top: dy, behavior: reduced.matches ? 'auto' : 'smooth' });
  }

  // When a step's target turns up: choose the corner for the step and bring
  // the target into view beside it.
  function arrive(el, force = false) {
    if (phone.matches) { scrollToTarget(el, force); return; }
    const r0 = el.getBoundingClientRect();
    const { cardW: w, cardH: h } = ui;
    const current = card.dataset.corner || 'br';
    // A side clear of the target sideways stays clear however far the page
    // scrolls. Without one (a target spanning the page), stay on this side.
    const side = [current, flipH(current)].find((k) => clearSideways(spot(k, w, h), r0)) || current;
    // Then above or below: whichever keeps the card out of the target's row
    // for the shortest scroll, with the target in the space beside the card.
    let best = null;
    for (const c of [side, flipV(side)]) {
      const a = spot(c, w, h);
      const lo = c[0] === 't' ? a.y + a.h + ROOM : EDGE;
      const hi = c[0] === 'b' ? a.y - ROOM : innerHeight - EDGE;
      if (hi - lo < r0.height) continue;
      const d = scrollDelta(r0, lo, hi, force);
      if (clearOfRow(a, shift(r0, d)) && (!best || Math.abs(d) < Math.abs(best.d))) best = { c, d };
    }
    let k = best?.c;
    let dy = best?.d;
    if (!best) {
      // No room for both: the target matters more than its row.
      dy = scrollDelta(r0, EDGE, innerHeight - EDGE, force);
      const r = shift(r0, dy);
      k = [side, flipV(side), flipH(side), flipV(flipH(side))]
        .map((c) => [c, hits(spot(c, w, h), r, ROOM)]).sort((p, q) => p[1] - q[1])[0][0];
    }
    scrollPage(dy);
    moveCard(k);
  }

  // On phone the sheet covers the lower part of the page, so add scroll room
  // and treat the sheet as the bottom edge when bringing targets into view.
  // The spacer stays the height of a full sheet while reviewing, so tucking the
  // sheet away never shortens the page and makes it jump.
  function measure() {
    ui.cardW = card.offsetWidth;
    ui.cardH = card.offsetHeight;
  }
  function updateSpacer() {
    spacer.style.height = phone.matches && S.phase === 'step' ? `${Math.round(Math.min(innerHeight * 0.6, 560)) + 24}px` : '0px';
  }
  function cacheOffsets() {
    ui.offsetTop = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--iterator-offset-top')) || 0;
  }
  const bottomInset = () => (phone.matches ? (ui.cardH || card.offsetHeight) + 8 : 0); // settled height, not mid-animation

  function scrollToTarget(el, force = false) {
    scrollPage(scrollDelta(el.getBoundingClientRect(), ui.offsetTop + 16, innerHeight - bottomInset() - 16, force));
  }

  // ------------------------------------------------------- target tracking
  function setStatus(s) {
    if (ui.status === s) return;
    ui.status = s;
    if (!ui.batching && S.phase === 'step') render();
  }

  function findTarget() {
    const token = ++ui.token;
    ui.target = null;
    if (S.phase !== 'step') { ui.status = 'idle'; return; }
    const s = cur();
    if (path() !== s.route) { setStatus('offroute'); return; }
    const t0 = performance.now();
    const limit = ui.searchMs;
    const tick = () => {
      if (token !== ui.token) return;
      const el = document.querySelector(s.target);
      if (el && el.getClientRects().length) { found(el); return; }
      if (performance.now() - t0 >= limit) {
        setStatus('missing');
        announce(`Step ${S.index + 1}: can’t find the target on this page.`);
        ui.searchMs = SEARCH_MS;
        return;
      }
      setStatus('searching');
      setTimeout(tick, 120);
    };
    tick();
  }

  function found(el) {
    const wasOn = ring.classList.contains('is-on') && ui.ringBox;
    ui.target = el;
    ui.radius = Math.max(4, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0);
    if (wasOn) ui.glide = { from: { ...ui.ringBox }, t0: performance.now(), dur: 480 };
    ui.arriving = el; // the arrival places the card, so renders until then leave it be
    setStatus('found');
    requestAnimationFrame(() => {
      if (ui.target !== el) return;
      ui.arriving = null;
      arrive(el);
      setTimeout(ping, wasOn ? 380 : 120);
    });
  }

  function ping() {
    ring.classList.remove('is-ping');
    void ring.offsetWidth;
    ring.classList.add('is-ping');
  }

  function hideRing() {
    if (ring.classList.contains('is-on')) ring.classList.remove('is-on');
    ui.glide = null;
    if (!off.hidden) off.hidden = true;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const active = S.phase === 'step' && ui.status === 'found';
    if (!active) { hideRing(); return; }
    let el = ui.target;
    // Hosts re-render. Follow the selector, not a stale node.
    if (!el || !el.isConnected) {
      el = ui.target = document.querySelector(cur().target);
      if (el) ui.radius = Math.max(4, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0);
    }
    const r = el && el.getClientRects().length ? el.getBoundingClientRect() : null;
    if (!r) { hideRing(); return; }

    const pad = Math.min(r.width, r.height) < 30 ? 4 : 6;
    let box = { x: r.left - pad, y: r.top - pad, w: r.width + pad * 2, h: r.height + pad * 2 };
    if (ui.glide) {
      const t = Math.min(1, (now - ui.glide.t0) / ui.glide.dur);
      const e = 1 - Math.pow(1 - t, 3);
      const f = ui.glide.from;
      box = { x: f.x + (box.x - f.x) * e, y: f.y + (box.y - f.y) * e, w: f.w + (box.w - f.w) * e, h: f.h + (box.h - f.h) * e };
      if (t >= 1) ui.glide = null;
    }
    const radius = Math.min(ui.radius + pad, box.h / 2, box.w / 2);
    const key = `${box.x.toFixed(1)}|${box.y.toFixed(1)}|${box.w.toFixed(1)}|${box.h.toFixed(1)}|${radius.toFixed(1)}`;
    if (key !== ui.ringKey) {
      ring.style.transform = `translate(${box.x}px, ${box.y}px)`;
      ring.style.width = `${box.w}px`;
      ring.style.height = `${box.h}px`;
      ring.style.borderRadius = `${radius}px`;
      ring.classList.toggle('tag-below', box.y < ui.offsetTop + 14);
      // Keep the step tag on screen when the target hugs an edge.
      const tagLeft = Math.min(Math.max(box.x - 11, 4), innerWidth - 28);
      tag.style.left = `${tagLeft - box.x}px`;
      ui.ringKey = key;
    }
    if (!ring.classList.contains('is-on')) ring.classList.add('is-on');
    ui.ringBox = box;

    // Point at the target when it has scrolled out of the free area.
    const top = ui.offsetTop;
    const bottom = innerHeight - bottomInset();
    if (r.bottom < top + 6) showOff('up', r, top, bottom);
    else if (r.top > bottom - 6) showOff('down', r, top, bottom);
    else if (!off.hidden) off.hidden = true;
  }

  function showOff(dir, r, top, bottom) {
    if (off.hidden || off.dataset.dir !== dir) {
      off.innerHTML = `${icon(dir === 'up' ? 'arrowUp' : 'arrowDown', 14, 2)} Step ${S.index + 1} target is ${dir === 'up' ? 'above' : 'below'}`;
      off.dataset.dir = dir;
      off.hidden = false;
    }
    const w = off.offsetWidth || 170;
    const x = Math.min(Math.max(r.left + r.width / 2 - w / 2, 12), innerWidth - w - 12);
    const y = dir === 'up' ? top + 12 : bottom - 12 - 30;
    off.style.transform = `translate(${x}px, ${y}px)`;
  }

  // ------------------------------------------------------------- navigation
  function goTo(i) {
    i = Math.max(0, Math.min(N - 1, i));
    ui.dir = S.phase === 'step' && !ui.list ? Math.sign(i - S.index) : 0;
    ui.stepChanged = true;
    S.phase = 'step';
    S.index = i;
    S.collapsed = false;
    ui.list = false;
    ui.composing = false;
    ui.confirmRestart = false;
    ui.detailsOpen = false;
    clearTimeout(ui.advanceTimer);
    save();
    const s = cur();
    // The runtime drives the host router to the step's route.
    if (path() !== s.route) location.hash = `#${s.route}`;
    ui.batching = true;
    ui.status = 'idle';
    findTarget();
    ui.batching = false;
    render();
    announce(`Step ${i + 1} of ${N}: ${s.title}`);
  }

  function advance() {
    const after = P.steps.findIndex((s, i) => i > S.index && !S.verdicts[s.id]);
    const any = P.steps.findIndex((s) => !S.verdicts[s.id]);
    const next = after !== -1 ? after : any;
    if (next === -1) wrap(); else goTo(next);
  }

  function wrap() {
    S.phase = 'recap';
    S.collapsed = false;
    S.finishedAt = new Date().toISOString();
    ui.list = false;
    ui.composing = false;
    ui.copied = false;
    ui.copyFailed = false;
    ui.token += 1;
    ui.target = null;
    ui.status = 'idle';
    clearTimeout(ui.advanceTimer);
    save();
    render();
    announce('Review recap. Copy your feedback for the agent.');
  }

  function verdict(kind, note) {
    const s = cur();
    S.verdicts[s.id] = {
      verdict: kind,
      ...(note ? { note } : {}),
      at: new Date().toISOString(),
      targetFound: ui.status === 'found' ? true : ui.status === 'missing' ? false : null,
    };
    ui.composing = false;
    delete ui.drafts[s.id];
    save();
    announce(`${VLABEL[kind]}: ${s.title}.`);
    render();
    // A beat to see the verdict land, then on to the next open step.
    const at = S.index;
    clearTimeout(ui.advanceTimer);
    ui.advanceTimer = setTimeout(() => {
      if (S.phase === 'step' && S.index === at && !ui.composing && !ui.list && !S.collapsed) advance();
    }, 700);
  }

  const focusNote = () => requestAnimationFrame(() => {
    const t = card.querySelector('#itr-note');
    if (!t) return;
    t.focus();
    t.setSelectionRange(t.value.length, t.value.length);
  });

  // ----------------------------------------------------------------- export
  function feedback() {
    const v = P.version;
    const t = tally();
    return {
      format: 'iterator.feedback/v1',
      playlist: P.id,
      title: P.title,
      version: { rev: v.rev, commit: v.commit, branch: v.branch },
      reviewedAt: S.finishedAt,
      summary: { approved: t.approved, changesRequested: t.changes, skipped: t.skipped, notReviewed: t.todo },
      steps: P.steps.map((s) => {
        const r = S.verdicts[s.id];
        const o = { id: s.id, verdict: r ? (r.verdict === 'changes' ? 'changes_requested' : r.verdict) : 'not_reviewed' };
        if (r?.note) o.note = r.note;
        if (r?.targetFound === false) o.target = { selector: s.target, route: s.route, found: false };
        return o;
      }),
    };
  }

  function toMarkdown() {
    const v = P.version;
    const t = tally();
    const sum = [`${t.approved} approved`, `${t.changes} changes requested`, `${t.skipped} skipped`, t.todo ? `${t.todo} not reviewed` : ''].filter(Boolean).join(', ');
    const out = [
      `## Iterator feedback: ${P.title}`,
      '',
      `Playlist \`${P.id}\`, rev ${v.rev} (\`${v.commit}\` on \`${v.branch}\`). Reviewed ${S.finishedAt ? fmtDate(S.finishedAt) : 'just now'}.`,
      `${sum}.`,
      '',
    ];
    P.steps.forEach((s, i) => {
      const r = S.verdicts[s.id];
      out.push(`### ${i + 1}. \`${s.id}\`: ${r ? VLABEL[r.verdict] : 'Not reviewed'}`);
      out.push(`${s.title}, on \`${s.route}\`.`);
      if (r?.targetFound === false) out.push(`Target \`${s.target}\` was not found on the page.`);
      if (r?.note) { out.push(''); r.note.split('\n').forEach((line) => out.push(`> ${line}`)); }
      out.push('');
    });
    return out.join('\n').trimEnd() + '\n';
  }

  const output = () => (ui.format === 'json' ? JSON.stringify(feedback(), null, 2) : toMarkdown());

  function highlight(text) {
    if (ui.format !== 'json') {
      return text.split('\n').map((l) => (/^#{2,3} /.test(l) ? `<span class="h">${esc(l)}</span>` : esc(l))).join('\n');
    }
    let html = '';
    let last = 0;
    for (const m of text.matchAll(/("(?:\\.|[^"\\])*")(\s*:)?/g)) {
      html += esc(text.slice(last, m.index));
      html += m[2] ? `<span class="k">${esc(m[1])}</span>${m[2]}` : `<span class="s">${esc(m[1])}</span>`;
      last = m.index + m[0].length;
    }
    return html + esc(text.slice(last));
  }

  async function copy() {
    const text = output();
    window.__iteratorLastCopy = text; // handy for checking the demo
    let ok = false;
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); ok = true; }
    } catch { /* fall through */ }
    if (!ok) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
      root.append(ta);
      ta.select();
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      ta.remove();
    }
    ui.copied = ok;
    ui.copyFailed = !ok;
    if (ok) { S.copiedAt = new Date().toISOString(); save(); announce('Feedback copied.'); }
    render();
    clearTimeout(ui.copyTimer);
    ui.copyTimer = setTimeout(() => {
      ui.copied = false;
      if (card.dataset.view === 'recap' || card.dataset.view === 'done') render({ animate: false });
    }, 2200);
  }

  // ---------------------------------------------------------------- actions
  const actions = {
    start() { S.startedAt = S.startedAt || new Date().toISOString(); S.phase = 'step'; ui.dir = 0; goTo(0); },
    collapse() {
      if (S.collapsed) return;
      S.collapsed = true;
      ui.list = false;
      save();
      render();
    },
    expand() {
      S.collapsed = false;
      ui.stepChanged = true;
      save();
      render();
      if (phone.matches && S.phase === 'step' && ui.target) requestAnimationFrame(() => scrollToTarget(ui.target));
    },
    prev() { if (S.index > 0) goTo(S.index - 1); },
    next() { if (S.index < N - 1) goTo(S.index + 1); else wrap(); },
    jump(i) { goTo(Number(i)); },
    list() { ui.list = !ui.list; ui.confirmRestart = false; render(); },
    approve() { verdict('approved'); },
    skip() { verdict('skipped'); },
    changes() { ui.composing = true; clearTimeout(ui.advanceTimer); render(); focusNote(); },
    'edit-note'() { actions.changes(); },
    'cancel-note'() {
      ui.composing = false;
      delete ui.drafts[cur().id];
      render();
      card.querySelector('[data-act="changes"]')?.focus();
    },
    'save-note'() {
      const note = (card.querySelector('#itr-note')?.value ?? ui.drafts[cur().id] ?? '').trim();
      if (note) verdict('changes', note);
    },
    flag() {
      const s = cur();
      ui.drafts[s.id] = ui.drafts[s.id] || `Couldn’t find ${s.target} on ${s.route}, so I couldn’t try this step. `;
      actions.changes();
    },
    retry() { ui.searchMs = SEARCH_MS; findTarget(); },
    goto() { location.hash = `#${cur().route}`; },
    locate() { if (ui.target) { arrive(ui.target, true); setTimeout(ping, 250); } },
    before() { const id = cur().id; ui.openBefore[id] = !ui.openBefore[id]; render(); },
    wrap() { wrap(); },
    restart() {
      if (!ui.confirmRestart) {
        ui.confirmRestart = true;
        render();
        setTimeout(() => { if (ui.confirmRestart) { ui.confirmRestart = false; if (ui.list) render({ animate: false }); } }, 4000);
        return;
      }
      S = fresh();
      Object.assign(ui, { list: false, composing: false, drafts: {}, confirmRestart: false, status: 'idle', target: null });
      ui.token += 1;
      save();
      render();
      announce('Review restarted.');
    },
    format(f) { ui.format = f; ui.copied = false; ui.copyFailed = false; render({ animate: false }); },
    copy() { copy(); },
    finish() { S.collapsed = true; save(); render(); },
  };

  // ----------------------------------------------------------------- events
  root.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || !root.contains(b) || b.disabled) return;
    const fn = actions[b.dataset.act];
    if (fn) { e.preventDefault(); fn(b.dataset.arg, b); }
  });
  root.addEventListener('input', (e) => {
    if (e.target.id !== 'itr-note') return;
    ui.drafts[cur().id] = e.target.value;
    const b = card.querySelector('[data-act="save-note"]');
    if (b) b.disabled = !e.target.value.trim();
  });
  root.addEventListener('toggle', (e) => {
    if (e.target.classList?.contains('itr-details')) ui.detailsOpen = e.target.open;
  }, true);

  document.addEventListener('keydown', (e) => {
    const a = document.activeElement;
    const typing = a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
    const inCard = root.contains(a);
    if (inCard && a.id === 'itr-note' && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      actions['save-note']();
      return;
    }
    if (e.key === 'Escape') {
      if (typing && !inCard) return;
      if (ui.composing && inCard) { // keep the draft
        ui.composing = false;
        render();
        card.querySelector('[data-act="changes"]')?.focus();
      } else if (ui.list) { ui.list = false; render(); }
      else actions.collapse();
      return;
    }
    if (typing || e.metaKey || e.ctrlKey || e.altKey || S.phase !== 'step') return;
    if (e.key === ']') { e.preventDefault(); actions.next(); }
    if (e.key === '[') { e.preventDefault(); actions.prev(); }
  });

  addEventListener('hashchange', () => {
    if (S.phase !== 'step') return;
    if (path() !== cur().route) { ui.token += 1; ui.target = null; setStatus('offroute'); }
    else if (ui.status === 'offroute' || ui.status === 'missing' || ui.status === 'idle') findTarget();
  });

  // Phone: touching the page tucks the sheet away so you can try the change.
  document.addEventListener('pointerdown', (e) => {
    if (!phone.matches || root.contains(e.target)) return;
    if (S.phase === 'step' && !S.collapsed && !ui.composing && !ui.list) actions.collapse();
  }, true);

  // Phone: drag the sheet down to tuck it away, or the pill up to open it.
  let drag = null;
  card.addEventListener('pointerdown', (e) => {
    if (!phone.matches) return;
    const handle = e.target.closest('.itr-head, .itr-grab, .itr-pill');
    if (!handle || e.target.closest('.itr-iconbtn')) return;
    drag = { y: e.clientY, id: e.pointerId };
  });
  addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = e.clientY - drag.y;
    if (!S.collapsed && dy > 0) card.style.transform = `translateY(${dy * 0.7}px)`;
    if (S.collapsed && dy < -28) { drag = null; actions.expand(); }
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = e.clientY - drag.y;
    drag = null;
    card.style.transform = '';
    if (!S.collapsed && dy > 56) actions.collapse();
  };
  addEventListener('pointerup', endDrag);
  addEventListener('pointercancel', endDrag);

  addEventListener('resize', () => { cacheOffsets(); measure(); keepClear(); updateSpacer(); });
  // Wait for the page to settle, then make sure the card is still out of the way.
  let scrollTimer = 0;
  addEventListener('scroll', () => {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => { ui.scrollGoal = null; keepClear(); }, 150);
  }, { passive: true });
  phone.addEventListener('change', () => { cacheOffsets(); render({ animate: false }); });

  // --------------------------------------------------------------- presets
  // Fixed states for the mock-up gallery (states.html). Not part of the design.
  const NOTES = {
    'orders.bulk-dispatch': 'The Undo confirmation disappears after about two seconds, not six. I missed it twice. Please keep it for six seconds, or until it’s dismissed.',
    'settings.gift-wrap': 'Couldn’t find [data-testid="gift-wrap-toggle"] on /settings/checkout, and there’s no gift wrap option anywhere in Checkout settings. Is it behind a flag?',
  };
  const at = (m) => `2026-12-11T14:${String(m).padStart(2, '0')}:00Z`;
  const ALL = {
    'orders.status-filter': { verdict: 'approved', at: at(18), targetFound: true },
    'orders.bulk-dispatch': { verdict: 'changes', note: NOTES['orders.bulk-dispatch'], at: at(21), targetFound: true },
    'stock.low-stock-badge': { verdict: 'approved', at: at(24), targetFound: true },
    'customers.notes-autosave': { verdict: 'skipped', at: at(26), targetFound: true },
    'settings.gift-wrap': { verdict: 'changes', note: NOTES['settings.gift-wrap'], at: at(29), targetFound: false },
  };
  const ids = P.steps.map((s) => s.id);
  const pick = (n) => Object.fromEntries(ids.slice(0, n).map((id) => [id, ALL[id]]));
  const PRESETS = {
    intro: {},
    step: { phase: 'step', index: 0 },
    changes: { phase: 'step', index: 1, verdicts: pick(1), ui: { composing: true, drafts: { [ids[1]]: NOTES[ids[1]] } }, host: () => window.Larkspur?.select(['LB-2041', 'LB-2040']) },
    list: { phase: 'step', index: 2, verdicts: pick(2), ui: { list: true } },
    collapsed: { phase: 'step', index: 2, collapsed: true, verdicts: pick(2) },
    offroute: { phase: 'step', index: 2, verdicts: pick(2), route: '/customers/c-1042' },
    missing: { phase: 'step', index: 4, verdicts: pick(4), ui: { searchMs: 0 } },
    recap: { phase: 'recap', verdicts: ALL, finishedAt: at(31) },
    finished: { phase: 'recap', collapsed: true, verdicts: ALL, finishedAt: at(31), copiedAt: at(31) },
  };

  // ------------------------------------------------------------------- boot
  cacheOffsets();
  const preset = PRESET && PRESETS[PRESET];
  if (preset) {
    Object.assign(S, {
      phase: preset.phase || 'intro', index: preset.index || 0, collapsed: !!preset.collapsed,
      verdicts: { ...(preset.verdicts || {}) }, startedAt: at(15), finishedAt: preset.finishedAt || null, copiedAt: preset.copiedAt || null,
    });
    Object.assign(ui, preset.ui || {});
    if (S.phase === 'step') {
      const route = preset.route || cur().route;
      if (path() !== route) location.hash = `#${route}`;
      ui.batching = true;
      findTarget();
      ui.batching = false;
    }
    if (preset.host) setTimeout(preset.host, 80);
  } else if (S.phase === 'step') {
    if (path() !== cur().route) location.hash = `#${cur().route}`;
    ui.batching = true;
    findTarget();
    ui.batching = false;
  }
  render({ animate: false });
  requestAnimationFrame(frame);
})();
