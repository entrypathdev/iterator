/**
 * The reviewer overlay: one card, a ring around each step's target, and a
 * verdict per step. Lives in a shadow root on <iterator-review>, plus one
 * light-DOM spacer so the phone sheet never hides the end of the page.
 */
import type { Playlist, Step } from '../shared/playlist.ts';
import { buildFeedback, feedbackMarkdown, formatDate, type Recorded } from '../shared/feedback.ts';
import { brandMark, icon } from './icons.ts';
import { esc, inline } from './markdown.ts';
import { arrival, keepClear as clearCorner, scrollDelta, shift, type Corner, type Rect, type Viewport } from './placement.ts';
import { currentPath, navigate, onRoute } from './route.ts';
import { styles } from './styles.ts';

export interface OverlayOptions {
  /** Dev-server endpoint. With one, the recap sends feedback straight to the agent. */
  endpoint?: string;
  /** Open as the tucked-away pill rather than the intro card. */
  collapsed?: boolean;
  /** Open the card even if the reviewer tucked it away last time. */
  open?: boolean;
  /** Resolve a step's `before` path to a URL. */
  asset?: (path: string) => string;
  /** The reviewer opened the review (expanded the pill or started). */
  onOpen?: () => void;
  /** The reviewer dismissed or closed the review. The overlay is already gone. */
  onClose?: () => void;
}

export interface Overlay {
  readonly playlist: Playlist;
  destroy(): void;
}

type Phase = 'intro' | 'step' | 'recap';
type Status = 'idle' | 'searching' | 'found' | 'missing' | 'offroute' | 'none';
type ViewName = 'intro' | 'step' | 'list' | 'recap' | 'pill' | 'done';
type Format = 'markdown' | 'json';

interface State {
  phase: Phase;
  index: number;
  collapsed: boolean;
  verdicts: Record<string, Recorded>;
  startedAt: string | null;
  finishedAt: string | null;
  copiedAt: string | null;
  sentAt: string | null;
}

const SEARCH_MS = 2000;
const VLABEL = { approved: 'Approved', changes: 'Changes requested', skipped: 'Skipped' } as const;
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export const storageKey = (p: Playlist) => `iterator:${p.id}:rev-${p.version.rev}`;

/** The review the reviewer has saved for this playlist and rev, if any. */
export function savedState(p: Playlist): State | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey(p)) || 'null');
    return saved && typeof saved === 'object' && saved.verdicts ? saved : null;
  } catch {
    return null;
  }
}

function shell() {
  const host = document.createElement('iterator-review');
  // Outer styles beat :host rules, so pin the essentials inline.
  host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;z-index:2147483000!important;pointer-events:none!important;display:block!important;margin:0!important;transform:none!important';
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = styles;
  const root = document.createElement('div');
  root.className = 'itr-root';
  shadow.append(style, root);
  return { host, shadow, root };
}

export function mountOverlay(P: Playlist, opts: OverlayOptions = {}): Overlay {
  const N = P.steps.length;
  const KEY = storageKey(P);
  const phone = matchMedia('(max-width: 720px)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const isMac = /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
  const asset = opts.asset ?? ((p: string) => p);
  const ac = new AbortController();
  const { signal } = ac;

  // ------------------------------------------------------------------ state
  // S is what the reviewer did, saved per playlist and rev, so a reload or a
  // page change mid-review picks up where they left off. ui is transient.
  const fresh = (): State => ({ phase: 'intro', index: 0, collapsed: !!opts.collapsed, verdicts: {}, startedAt: null, finishedAt: null, copiedAt: null, sentAt: null });
  let S: State = { ...fresh(), ...(savedState(P) ?? {}) };
  if (S.index >= N) S.index = 0;
  if (opts.open) S.collapsed = false;
  else if (opts.collapsed) S.collapsed = true; // offered, not opened: even a review in progress waits as a pill
  const ui = {
    list: false, composing: false, drafts: {} as Record<string, string>, openBefore: {} as Record<string, boolean>, detailsOpen: false,
    target: null as Element | null, status: 'idle' as Status, token: 0, searchMs: SEARCH_MS, radius: 8, badSelector: false,
    ringBox: null as { x: number; y: number; w: number; h: number } | null, ringKey: '',
    glide: null as { from: { x: number; y: number; w: number; h: number }; t0: number; dur: number } | null,
    format: 'markdown' as Format, copied: false, copyFailed: false, copyTimer: 0,
    sending: false, sendFailed: false, sentTo: '',
    dir: 0, stepChanged: true, confirmRestart: false, advanceTimer: 0,
    batching: false, offsetTop: 0, cardW: 0, cardH: 0,
    scrollGoal: null as number | null, goalTimer: 0, arriving: null as Element | null,
    navUntil: 0, href: location.href, raf: 0, opened: false,
  };
  const save = () => { try { sessionStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode */ } };
  const opened = () => { if (!ui.opened) { ui.opened = true; opts.onOpen?.(); } };
  if (!S.collapsed) opened();

  const cur = (): Step => P.steps[S.index];
  const tally = () => {
    const t = { approved: 0, changes: 0, skipped: 0, todo: 0 };
    P.steps.forEach((s) => { t[S.verdicts[s.id]?.verdict || 'todo'] += 1; });
    return t;
  };
  const reviewedCount = () => P.steps.filter((s) => S.verdicts[s.id]).length;

  // -------------------------------------------------------------------- DOM
  const { host, shadow, root } = shell();
  root.innerHTML = `
    <div class="itr-ring" aria-hidden="true"><button class="itr-tag" type="button" tabindex="-1" data-act="expand" title="Open this step"></button></div>
    <button class="itr-offscreen" type="button" data-act="locate" hidden></button>
    <section class="itr-card" aria-label="Iterator review" data-corner="br"></section>
    <div class="itr-sr" aria-live="polite"></div>`;
  const $ = <T extends Element = HTMLElement>(sel: string) => shadow.querySelector<T & Element>(sel) as T;
  const ring = $('.itr-ring');
  const tag = $('.itr-tag');
  const off = $<HTMLButtonElement>('.itr-offscreen');
  const card = $('.itr-card');
  const live = $('.itr-sr');
  const spacer = document.createElement('div');
  spacer.setAttribute('data-iterator-spacer', '');
  spacer.setAttribute('aria-hidden', 'true');
  spacer.style.cssText = 'display:block;height:0;margin:0;padding:0;border:0';
  document.body.append(spacer, host);

  const announce = (msg: string) => { live.textContent = ''; setTimeout(() => { live.textContent = msg; }, 40); };
  const corner = () => (card.dataset.corner || 'br') as Corner;
  const viewport = (): Viewport => {
    const se = document.scrollingElement || document.documentElement;
    return { width: innerWidth, height: innerHeight, scrollUp: se.scrollTop, scrollDown: se.scrollHeight - innerHeight - se.scrollTop, top: ui.offsetTop };
  };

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

  function vermeta(left = false, extra = '') {
    const v = P.version;
    const bits = [`<span>rev ${v.rev}</span>`];
    if (v.commit) bits.push(`<code>${esc(v.commit)}</code>`);
    if (v.branch && !left) bits.push(`<code>${esc(v.branch)}</code>`);
    if (v.preparedAt && !left) bits.push(`<span>prepared ${fmtTime(v.preparedAt)}</span>`);
    if (extra) bits.push(extra);
    return `<p class="itr-vermeta ${left ? 'is-left' : ''}">${bits.join('<span>·</span>')}</p>`;
  }

  function viewIntro() {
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
        ${vermeta()}
      </div>`;
  }

  function notice(s: Step) {
    if (ui.status === 'offroute' && s.route) {
      return `
        <div class="itr-notice is-route" role="status">${icon('route')}
          <div>
            <h4>This step is on <code>${esc(s.route)}</code></h4>
            <p>You’re on <code>${esc(currentPath(s.route))}</code>. The highlight comes back when you return.</p>
            <div class="itr-row"><button class="itr-chipbtn" type="button" data-act="goto">Take me back</button></div>
          </div>
        </div>`;
    }
    if (ui.status === 'missing' && s.target) {
      const where = s.route ? ` on <code>${esc(s.route)}</code>` : '';
      const why = ui.badSelector
        ? `<code>${esc(s.target)}</code> isn’t a valid CSS selector, so there’s nothing to highlight. You can still follow the steps by hand.`
        : `Looked for <code>${esc(s.target)}</code>${where} for ${SEARCH_MS / 1000} seconds. It may be behind a flag, renamed or not built yet. You can still follow the steps by hand.`;
      return `
        <div class="itr-notice" role="status">${icon('alert')}
          <div>
            <h4>Can’t find this step’s target</h4>
            <p>${why}</p>
            <div class="itr-row">
              ${ui.badSelector ? '' : `<button class="itr-chipbtn" type="button" data-act="retry">${icon('search', 13, 1.8)} Look again</button>`}
              ${ui.composing ? '' : `<button class="itr-chipbtn is-warn" type="button" data-act="flag">${icon('pencil', 13, 1.8)} Tell the agent</button>`}
            </div>
          </div>
        </div>`;
    }
    return '';
  }

  function verdictLine(v: Recorded) {
    const when = v.at ? ` at ${fmtTime(v.at)}` : '';
    let html = `<div class="itr-vline is-${v.verdict}"><span class="itr-dot"></span><span><b>${VLABEL[v.verdict]}</b>${when}</span></div>`;
    if (v.verdict === 'changes' && v.note && !ui.composing) {
      html += `<div class="itr-quote">${esc(v.note)} <button class="itr-link" type="button" data-act="edit-note">Edit</button></div>`;
    }
    return html;
  }

  function beforeShot(s: Step) {
    const open = !!ui.openBefore[s.id];
    return `
      <figure class="itr-before ${open ? 'is-open' : ''}">
        <button type="button" data-act="before" aria-expanded="${open}" aria-label="${open ? 'Shrink' : 'Expand'} the before screenshot"><img src="${esc(asset(s.before!))}" alt="How this looked before the change" style="object-position:${esc(s.beforeFocus || 'left top')}"></button>
        <figcaption>${icon('image', 13)}<span>Before the change, captured by the agent</span><span>${open ? 'Shrink' : 'Expand'}</span></figcaption>
      </figure>`;
  }

  function details(s: Step) {
    return `
      <details class="itr-details" ${ui.detailsOpen ? 'open' : ''}>
        <summary>${icon('chevron', 12, 2)} Technical details</summary>
        <dl>
          ${s.target ? `<dt>Target</dt><dd>${esc(s.target)}</dd>` : ''}
          ${s.files?.length ? `<dt>Files</dt><dd>${s.files.map(esc).join('<br>')}</dd>` : ''}
          <dt>Version</dt><dd>rev ${P.version.rev}${P.version.commit ? ` · ${esc(P.version.commit)}` : ''}</dd>
        </dl>
      </details>`;
  }

  function verdictButtons(v: Recorded | undefined) {
    const pressed = (k: Recorded['verdict']) => String(v?.verdict === k);
    return `
      <div class="itr-verdicts" role="group" aria-label="Your verdict on this step">
        <button class="itr-btn itr-approve" type="button" data-act="approve" aria-pressed="${pressed('approved')}">${icon('check', 15, 2)} Approve</button>
        <button class="itr-btn itr-changes" type="button" data-act="changes" aria-pressed="${pressed('changes')}">${icon('pencil', 14, 1.8)} Request changes</button>
        <button class="itr-btn itr-skip" type="button" data-act="skip" aria-pressed="${pressed('skipped')}">Skip</button>
      </div>`;
  }

  function composer(s: Step, v: Recorded | undefined) {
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
        <div class="itr-meta"><code class="itr-id" title="Step ID">${esc(s.id)}</code>${s.route ? `<span class="itr-route">${esc(s.route)}</span>` : ''}${status}</div>
        <h2 class="itr-title" tabindex="-1">${esc(s.title)}</h2>
        ${v ? verdictLine(v) : ''}
        ${notice(s)}
        <section class="itr-sec"><h3 class="itr-label">Try</h3><ol class="itr-try">${s.instructions.map((t) => `<li><span>${inline(t)}</span></li>`).join('')}</ol></section>
        <section class="itr-sec"><h3 class="itr-label">Expect</h3><div class="itr-expect">${inline(s.expected)}</div></section>
        ${s.before ? beforeShot(s) : ''}
        ${details(s)}
      </div>
      <div class="itr-foot">${ui.composing ? composer(s, v) : verdictButtons(v)}</div>`;
  }

  function stepRow(s: Step, i: number, { route }: { route: boolean }, extra = '') {
    const v = S.verdicts[s.id]?.verdict;
    const isCur = S.phase === 'step' && i === S.index;
    const glyph = v === 'approved' ? icon('check', 12, 2.2) : v === 'changes' ? icon('pencil', 11, 2) : v === 'skipped' ? icon('skip', 11, 1.8) : String(i + 1);
    const right = route
      ? `<span class="itr-jr">${esc(s.route ?? '')}</span>`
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

  function sendRow(fmtName: string) {
    if (!opts.endpoint) {
      return `
        <div class="itr-copyrow">
          <button class="itr-btn itr-primary ${ui.copied ? 'is-done' : ''}" type="button" data-act="copy">${ui.copied ? `${icon('check', 15, 2)} Copied ${fmtName}` : `${icon('copy', 15)} Copy ${fmtName}`}</button>
          <button class="itr-btn itr-skip" type="button" data-act="finish">Done</button>
        </div>`;
    }
    const sent = !!S.sentAt && !ui.sending;
    const label = ui.sending ? `${icon('send', 15)} Sending…` : sent ? `${icon('check', 15, 2)} Sent to agent` : `${icon('send', 15)} Send to agent`;
    return `
      <div class="itr-copyrow">
        <button class="itr-btn itr-primary ${sent ? 'is-done' : ''}" type="button" data-act="send" ${ui.sending ? 'disabled' : ''} ${sent && ui.sentTo ? `title="Saved to ${esc(ui.sentTo)}"` : ''}>${label}</button>
        <button class="itr-iconbtn ${ui.copied ? 'is-done' : ''}" type="button" data-act="copy" title="Copy ${fmtName}" aria-label="Copy ${fmtName}">${icon(ui.copied ? 'check' : 'copy', 15)}</button>
        <button class="itr-btn itr-skip" type="button" data-act="finish">Done</button>
      </div>`;
  }

  function viewRecap() {
    const t = tally();
    const done = t.todo === 0;
    const firstTodo = P.steps.findIndex((s) => !S.verdicts[s.id]);
    const stack = (['approved', 'changes', 'skipped', 'todo'] as const).filter((k) => t[k]).map((k) => `<span class="${k}" style="flex:${t[k]}"></span>`).join('');
    const legend = ([['approved', 'approved'], ['changes', 'changes requested'], ['skipped', 'skipped'], ['todo', 'not reviewed']] as const)
      .filter(([k]) => t[k]).map(([k, l]) => `<li class="${k}"><i></i><b>${t[k]}</b> ${l}</li>`).join('');
    const rows = P.steps.map((s, i) => {
      const r = S.verdicts[s.id];
      let extra = '';
      if (r?.targetFound === false) extra += `<span class="itr-flag">${icon('alert', 11, 2)} Target not found</span>`;
      if (r?.note) extra += `<blockquote class="itr-rnote">${esc(r.note)}</blockquote>`;
      return stepRow(s, i, { route: false }, extra);
    }).join('');
    const fmtName = ui.format === 'json' ? 'JSON' : 'Markdown';
    const send = !!opts.endpoint;
    return `
      ${head()}
      <div class="itr-body">
        <h2 class="itr-title">${done ? 'Review complete' : 'Wrapping up early'}</h2>
        ${vermeta(true, S.finishedAt ? `<span>reviewed ${formatDate(S.finishedAt)}</span>` : '')}
        <div class="itr-stack" aria-hidden="true">${stack}</div>
        <ul class="itr-legend">${legend}</ul>
        ${done ? '' : `
          <div class="itr-notice is-todo">${icon('alert')}
            <div>
              <h4>${t.todo} ${t.todo === 1 ? 'step has' : 'steps have'} no verdict yet</h4>
              <p>They’ll be listed as not reviewed. You can still ${send ? 'send' : 'copy'} your feedback now.</p>
              <div class="itr-row"><button class="itr-chipbtn" type="button" data-act="jump" data-arg="${firstTodo}">Review step ${firstTodo + 1}</button></div>
            </div>
          </div>`}
        <ol class="itr-rlist">${rows}</ol>
        <h3 class="itr-label">${send ? 'What your agent gets' : 'What you’ll copy'}</h3>
        <pre class="itr-pre" tabindex="0" aria-label="${fmtName} feedback preview">${highlight(output())}</pre>
      </div>
      <div class="itr-foot">
        <div class="itr-export-head">
          <h3 class="itr-label">${send ? 'Send to your agent' : 'Copy for your agent'}</h3>
          <div class="itr-tabs" role="tablist" aria-label="Format">
            <button type="button" role="tab" aria-selected="${ui.format === 'markdown'}" data-act="format" data-arg="markdown">Markdown</button>
            <button type="button" role="tab" aria-selected="${ui.format === 'json'}" data-act="format" data-arg="json">JSON</button>
          </div>
        </div>
        ${sendRow(fmtName)}
        ${ui.sendFailed ? '<p class="itr-foot-note">Couldn’t reach the dev server. Copy your feedback instead.</p>' : ''}
        ${ui.copyFailed ? '<p class="itr-foot-note">Your browser blocked copying. Select the preview above and copy it by hand.</p>' : ''}
      </div>`;
  }

  function mini(withCurrent = true) {
    return `<span class="itr-mini" aria-hidden="true">${P.steps.map((s, i) => {
      const v = S.verdicts[s.id]?.verdict;
      return `<i class="${v || (withCurrent && i === S.index ? 'current' : '')}"></i>`;
    }).join('')}</span>`;
  }

  const closeBtn = (label: string) => (opts.onClose
    ? `<button class="itr-iconbtn" type="button" data-act="close" title="${label}" aria-label="${label}">${icon('close', 15)}</button>`
    : '');

  function viewPill() {
    if (S.phase === 'intro') {
      const pill = `
        <button class="itr-pill" type="button" data-act="expand" aria-label="Open the review playlist">
          ${brandMark()}
          <span class="itr-pill-lead">${N} ${N === 1 ? 'step' : 'steps'} to review</span>
          <span class="itr-pill-sub">${esc(P.title)}</span>
          ${icon('up', 15)}
        </button>`;
      return opts.onClose ? `<div class="itr-pillrow">${pill}${closeBtn('Not now')}</div>` : pill;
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
    const title = S.sentAt ? 'Feedback sent' : S.copiedAt ? 'Feedback copied' : t.todo ? 'Wrapped up early' : 'Review finished';
    const copy = !opts.endpoint || !S.sentAt
      ? `<button class="itr-iconbtn ${ui.copied ? 'is-done' : ''}" type="button" data-act="copy" title="Copy ${ui.format === 'json' ? 'JSON' : 'Markdown'} again" aria-label="Copy feedback again">${icon(ui.copied ? 'check' : 'copy', 15)}</button>`
      : '';
    return `
      <div class="itr-done">
        ${brandMark('is-ok')}
        <span class="itr-done-text"><b>${title}</b><span>${sum}</span></span>
        ${mini(false)}
        ${copy}
        <button class="itr-iconbtn" type="button" data-act="expand" title="Open the recap" aria-label="Open the recap">${icon('up', 15)}</button>
        ${closeBtn('Close Iterator')}
      </div>`;
  }

  const VIEWS: Record<ViewName, () => string> = { intro: viewIntro, step: viewStep, list: viewList, recap: viewRecap, pill: viewPill, done: viewDone };
  function viewName(): ViewName {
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
    const a = shadow.activeElement as HTMLElement | null;
    let focusSel: string | null = null;
    if (a && card.contains(a)) {
      focusSel = a.id ? `#${a.id}` : a.dataset.act ? `[data-act="${a.dataset.act}"]${a.dataset.arg ? `[data-arg="${a.dataset.arg}"]` : ''}` : '.itr-title';
    }
    const sel = a && 'selectionStart' in a ? [(a as HTMLTextAreaElement).selectionStart, (a as HTMLTextAreaElement).selectionEnd] : null;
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
      const el = (card.querySelector(focusSel) || card.querySelector('.itr-title[tabindex]') || card.querySelector('.itr-head [data-act="collapse"]') || card.querySelector('.itr-pill, .itr-done button')) as HTMLElement | null;
      if (el) {
        el.focus({ preventScroll: true });
        if (sel && 'setSelectionRange' in el) try { (el as HTMLTextAreaElement).setSelectionRange(sel[0], sel[1]); } catch { /* not a text field */ }
      }
    }
    tag.textContent = String(S.index + 1);
    measure(); // before the morph animation overrides the size
    keepClear({ instant: true });
    updateSpacer();
    if (before && animate && !reduced.matches) morph(before, beforeRadius!);
  }

  // Grow or shrink from the anchored corner, so pill ⇄ card reads as one object.
  function morph(before: DOMRect, radius: string) {
    const after = card.getBoundingClientRect();
    if (Math.abs(after.width - before.width) < 2 && Math.abs(after.height - before.height) < 2 &&
        Math.abs(after.left - before.left) < 2 && Math.abs(after.top - before.top) < 2) return;
    const k = phone.matches ? 'bl' : corner();
    const anchoredLeft = k[1] === 'r' ? after.right - before.width : after.left;
    const anchoredTop = k[0] === 'b' ? after.bottom - before.height : after.top;
    card.animate([
      { width: `${before.width}px`, height: `${before.height}px`, borderRadius: radius, transform: `translate(${before.left - anchoredLeft}px, ${before.top - anchoredTop}px)` },
      { width: `${after.width}px`, height: `${after.height}px`, borderRadius: getComputedStyle(card).borderRadius, transform: 'none' },
    ], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }

  // -------------------------------------------------------- card placement
  // Where the target will be once any scroll the runtime started has landed.
  function targetRect(): Rect | null {
    const el = S.phase === 'step' && ui.status === 'found' && ui.target?.isConnected ? ui.target : null;
    if (!el || !el.getClientRects().length) return null;
    return shift(el.getBoundingClientRect(), ui.scrollGoal == null ? 0 : ui.scrollGoal - scrollY);
  }

  function moveCard(k: Corner, instant = false) {
    if (k === corner()) return;
    const from = card.getBoundingClientRect();
    card.dataset.corner = k;
    if (instant || reduced.matches) return;
    const to = card.getBoundingClientRect();
    card.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)` }, { transform: 'none' }],
      { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }

  // After a scroll, a resize or a change in the card's size. With no target
  // (intro, recap, a missing step) the card goes home, bottom right.
  function keepClear({ instant = false } = {}) {
    if (phone.matches || (ui.arriving && ui.arriving === ui.target)) return;
    const r = targetRect();
    if (!r) {
      if (S.phase !== 'step' || ui.status === 'missing' || ui.status === 'offroute' || ui.status === 'none') moveCard('br', instant);
      return;
    }
    const k = clearCorner(corner(), ui.cardW, ui.cardH, r, viewport());
    if (k) moveCard(k, instant);
  }

  function scrollPage(dy: number) {
    if (Math.abs(dy) <= 2) return;
    ui.scrollGoal = scrollY + dy;
    clearTimeout(ui.goalTimer); // in case the page never actually scrolls
    ui.goalTimer = window.setTimeout(() => { ui.scrollGoal = null; }, 1500);
    window.scrollBy({ top: dy, behavior: reduced.matches ? 'auto' : 'smooth' });
  }

  // When a step's target turns up: choose the corner for the step and bring
  // the target into view beside it.
  function arrive(el: Element, force = false) {
    if (phone.matches) { scrollToTarget(el, force); return; }
    const { corner: k, dy } = arrival(corner(), ui.cardW, ui.cardH, el.getBoundingClientRect(), viewport(), force);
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

  function scrollToTarget(el: Element, force = false) {
    scrollPage(scrollDelta(el.getBoundingClientRect(), ui.offsetTop + 16, innerHeight - bottomInset() - 16, viewport(), force));
  }

  // ------------------------------------------------------- target tracking
  function setStatus(s: Status) {
    if (ui.status === s) return;
    ui.status = s;
    if (!ui.batching && S.phase === 'step') render();
  }

  function query(sel: string): Element | null {
    try { return document.querySelector(sel); } catch { ui.badSelector = true; return null; }
  }

  function findTarget() {
    const token = ++ui.token;
    ui.target = null;
    ui.badSelector = false;
    if (S.phase !== 'step') { ui.status = 'idle'; return; }
    const s = cur();
    let t0 = 0;
    const limit = ui.searchMs;
    const tick = () => {
      if (token !== ui.token) return;
      if (!onRoute(s.route)) {
        // The app may still be on its way there.
        if (performance.now() < ui.navUntil) { setStatus('searching'); setTimeout(tick, 120); return; }
        setStatus('offroute');
        return;
      }
      if (!s.target) { setStatus('none'); return; }
      t0 ||= performance.now();
      const el = query(s.target);
      if (el && el.getClientRects().length) { found(el); return; }
      if (ui.badSelector || performance.now() - t0 >= limit) {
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

  function radiusOf(el: Element) {
    return Math.max(4, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0);
  }

  function found(el: Element) {
    const wasOn = ring.classList.contains('is-on') && ui.ringBox;
    ui.target = el;
    ui.radius = radiusOf(el);
    if (wasOn && ui.ringBox) ui.glide = { from: { ...ui.ringBox }, t0: performance.now(), dur: 480 };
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

  function onRouteChange() {
    if (S.phase !== 'step') return;
    if (!onRoute(cur().route)) {
      if (performance.now() < ui.navUntil) return; // findTarget is already waiting for it
      ui.token += 1;
      ui.target = null;
      setStatus('offroute');
    } else if (ui.status === 'offroute' || ui.status === 'missing' || ui.status === 'idle') {
      findTarget();
    }
  }

  function frame(now: number) {
    ui.raf = requestAnimationFrame(frame);
    // Client-side routers change the URL without telling anyone.
    if (location.href !== ui.href) { ui.href = location.href; onRouteChange(); }
    const active = S.phase === 'step' && ui.status === 'found';
    if (!active) { hideRing(); return; }
    let el = ui.target;
    // Hosts re-render. Follow the selector, not a stale node.
    if (!el || !el.isConnected) {
      el = ui.target = query(cur().target!);
      if (el) ui.radius = radiusOf(el);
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

  function showOff(dir: 'up' | 'down', r: DOMRect, top: number, bottom: number) {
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
  function go(s: Step) {
    if (!s.route || onRoute(s.route)) return;
    ui.navUntil = performance.now() + 3000;
    navigate(s.route, s.id);
  }

  function goTo(i: number) {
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
    go(s); // may load another page; the review resumes there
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
    ui.sendFailed = false;
    ui.token += 1;
    ui.target = null;
    ui.status = 'idle';
    clearTimeout(ui.advanceTimer);
    save();
    render();
    announce(`Review recap. ${opts.endpoint ? 'Send' : 'Copy'} your feedback for the agent.`);
  }

  function verdict(kind: Recorded['verdict'], note?: string) {
    const s = cur();
    S.verdicts[s.id] = {
      verdict: kind,
      ...(note ? { note } : {}),
      at: new Date().toISOString(),
      targetFound: ui.status === 'found' ? true : ui.status === 'missing' ? false : null,
    };
    S.sentAt = null; // anything sent before is out of date now
    ui.composing = false;
    delete ui.drafts[s.id];
    save();
    announce(`${VLABEL[kind]}: ${s.title}.`);
    render();
    // A beat to see the verdict land, then on to the next open step.
    const at = S.index;
    clearTimeout(ui.advanceTimer);
    ui.advanceTimer = window.setTimeout(() => {
      if (S.phase === 'step' && S.index === at && !ui.composing && !ui.list && !S.collapsed) advance();
    }, 700);
  }

  const focusNote = () => requestAnimationFrame(() => {
    const t = card.querySelector<HTMLTextAreaElement>('#itr-note');
    if (!t) return;
    t.focus();
    t.setSelectionRange(t.value.length, t.value.length);
  });

  // ----------------------------------------------------------------- export
  const feedback = () => buildFeedback(P, S.verdicts, S.finishedAt);
  const output = () => (ui.format === 'json' ? JSON.stringify(feedback(), null, 2) : feedbackMarkdown(feedback()));

  function highlight(text: string) {
    if (ui.format !== 'json') {
      return text.split('\n').map((l) => (/^#{2,3} /.test(l) ? `<span class="h">${esc(l)}</span>` : esc(l))).join('\n');
    }
    let html = '';
    let last = 0;
    for (const m of text.matchAll(/("(?:\\.|[^"\\])*")(\s*:)?/g)) {
      html += esc(text.slice(last, m.index));
      html += m[2] ? `<span class="k">${esc(m[1])}</span>${m[2]}` : `<span class="s">${esc(m[1])}</span>`;
      last = (m.index ?? 0) + m[0].length;
    }
    return html + esc(text.slice(last));
  }

  async function copy() {
    const text = output();
    let ok = false;
    try {
      if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); ok = true; }
    } catch { /* fall back below */ }
    if (!ok) {
      // execCommand needs a selection in the light DOM.
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
      document.body.append(ta);
      ta.select();
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      ta.remove();
    }
    ui.copied = ok;
    ui.copyFailed = !ok;
    if (ok) { S.copiedAt = new Date().toISOString(); save(); announce('Feedback copied.'); }
    render();
    clearTimeout(ui.copyTimer);
    ui.copyTimer = window.setTimeout(() => {
      ui.copied = false;
      if (card.dataset.view === 'recap' || card.dataset.view === 'done') render({ animate: false });
    }, 2200);
  }

  async function send() {
    if (!opts.endpoint || ui.sending) return;
    ui.sending = true;
    ui.sendFailed = false;
    render({ animate: false });
    try {
      const res = await fetch(`${opts.endpoint}/feedback/${encodeURIComponent(P.id)}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(feedback()),
      });
      if (!res.ok) throw new Error(String(res.status));
      const body = await res.json().catch(() => ({}));
      ui.sentTo = typeof body.markdown === 'string' ? body.markdown : '';
      S.sentAt = new Date().toISOString();
      save();
      announce('Feedback sent to your agent.');
    } catch {
      ui.sendFailed = true;
    }
    ui.sending = false;
    render({ animate: false });
  }

  // ---------------------------------------------------------------- actions
  const actions: Record<string, (arg?: string) => void> = {
    start() { S.startedAt = S.startedAt || new Date().toISOString(); opened(); goTo(0); },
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
      opened();
      save();
      render();
      if (phone.matches && S.phase === 'step' && ui.target) requestAnimationFrame(() => scrollToTarget(ui.target!));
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
      card.querySelector<HTMLElement>('[data-act="changes"]')?.focus();
    },
    'save-note'() {
      const note = (card.querySelector<HTMLTextAreaElement>('#itr-note')?.value ?? ui.drafts[cur().id] ?? '').trim();
      if (note) verdict('changes', note);
    },
    flag() {
      const s = cur();
      const where = s.route ? ` on ${s.route}` : '';
      ui.drafts[s.id] = ui.drafts[s.id] || `Couldn’t find ${s.target}${where}, so I couldn’t try this step. `;
      actions.changes();
    },
    retry() { ui.searchMs = SEARCH_MS; findTarget(); },
    goto() { go(cur()); findTarget(); },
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
      S = { ...fresh(), collapsed: false };
      Object.assign(ui, { list: false, composing: false, drafts: {}, confirmRestart: false, status: 'idle', target: null });
      ui.token += 1;
      save();
      render();
      announce('Review restarted.');
    },
    format(f) { ui.format = f === 'json' ? 'json' : 'markdown'; ui.copied = false; ui.copyFailed = false; render({ animate: false }); },
    copy() { void copy(); },
    send() { void send(); },
    finish() { S.collapsed = true; save(); render(); },
    close() { destroy(); opts.onClose?.(); },
  };

  // ----------------------------------------------------------------- events
  shadow.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>('[data-act]');
    if (!b || b.disabled) return;
    const fn = actions[b.dataset.act!];
    if (fn) { e.preventDefault(); fn(b.dataset.arg); }
  }, { signal });
  shadow.addEventListener('input', (e) => {
    const t = e.target as HTMLTextAreaElement;
    if (t.id !== 'itr-note') return;
    ui.drafts[cur().id] = t.value;
    const b = card.querySelector<HTMLButtonElement>('[data-act="save-note"]');
    if (b) b.disabled = !t.value.trim();
  }, { signal });
  shadow.addEventListener('toggle', (e) => {
    const d = e.target as HTMLDetailsElement;
    if (d.classList?.contains('itr-details')) ui.detailsOpen = d.open;
  }, { capture: true, signal });

  document.addEventListener('keydown', (e) => {
    const inCard = !!shadow.activeElement;
    const a = (shadow.activeElement || document.activeElement) as HTMLElement | null;
    const typing = !!a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
    if (inCard && a?.id === 'itr-note' && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      actions['save-note']();
      return;
    }
    if (e.key === 'Escape') {
      if (typing && !inCard) return;
      if (ui.composing && inCard) { // keep the draft
        ui.composing = false;
        render();
        card.querySelector<HTMLElement>('[data-act="changes"]')?.focus();
      } else if (ui.list) { ui.list = false; render(); }
      else if (!S.collapsed) actions.collapse();
      return;
    }
    if (typing || e.metaKey || e.ctrlKey || e.altKey || S.phase !== 'step') return;
    if (e.key === ']') { e.preventDefault(); actions.next(); }
    if (e.key === '[') { e.preventDefault(); actions.prev(); }
  }, { signal });

  addEventListener('hashchange', () => { ui.href = location.href; onRouteChange(); }, { signal });
  addEventListener('popstate', () => { ui.href = location.href; onRouteChange(); }, { signal });

  // Phone: touching the page tucks the sheet away so you can try the change.
  document.addEventListener('pointerdown', (e) => {
    if (!phone.matches || e.composedPath().includes(host)) return;
    if (S.phase === 'step' && !S.collapsed && !ui.composing && !ui.list) actions.collapse();
  }, { capture: true, signal });

  // Phone: drag the sheet down to tuck it away, or the pill up to open it.
  let drag: { y: number; id: number } | null = null;
  card.addEventListener('pointerdown', (e) => {
    if (!phone.matches) return;
    const t = e.target as Element;
    const handle = t.closest('.itr-head, .itr-grab, .itr-pill');
    if (!handle || t.closest('.itr-iconbtn')) return;
    drag = { y: e.clientY, id: e.pointerId };
  }, { signal });
  addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = e.clientY - drag.y;
    if (!S.collapsed && dy > 0) card.style.transform = `translateY(${dy * 0.7}px)`;
    if (S.collapsed && dy < -28) { drag = null; actions.expand(); }
  }, { signal });
  const endDrag = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = e.clientY - drag.y;
    drag = null;
    card.style.transform = '';
    if (!S.collapsed && dy > 56) actions.collapse();
  };
  addEventListener('pointerup', endDrag, { signal });
  addEventListener('pointercancel', endDrag, { signal });

  addEventListener('resize', () => { cacheOffsets(); measure(); keepClear(); updateSpacer(); }, { signal });
  // Wait for the page to settle, then make sure the card is still out of the way.
  let scrollTimer = 0;
  addEventListener('scroll', () => {
    clearTimeout(scrollTimer);
    scrollTimer = window.setTimeout(() => { ui.scrollGoal = null; keepClear(); }, 150);
  }, { passive: true, signal });
  phone.addEventListener('change', () => { cacheOffsets(); render({ animate: false }); }, { signal });

  // ------------------------------------------------------------------- boot
  cacheOffsets();
  if (S.phase === 'step') {
    ui.batching = true;
    findTarget(); // off the step's route, this says so rather than dragging the reviewer back
    ui.batching = false;
  }
  render({ animate: false });
  ui.raf = requestAnimationFrame(frame);

  function destroy() {
    ac.abort();
    cancelAnimationFrame(ui.raf);
    clearTimeout(ui.advanceTimer);
    clearTimeout(ui.copyTimer);
    clearTimeout(ui.goalTimer);
    clearTimeout(scrollTimer);
    ui.token += 1;
    host.remove();
    spacer.remove();
  }

  return { playlist: P, destroy };
}

/** A card that explains why a requested playlist can't run. */
export function mountProblem(title: string, lead: string, problems: string[], onClose: () => void): { destroy(): void } {
  const { host, shadow, root } = shell();
  const card = document.createElement('section');
  card.className = 'itr-card';
  card.dataset.corner = 'br';
  card.dataset.view = 'intro';
  card.setAttribute('aria-label', 'Iterator');
  card.innerHTML = `
    <div class="itr-view">
      <header class="itr-head">
        ${brandMark()}
        <span class="itr-brand">Iterator</span>
        <span class="itr-pl"></span>
        <button class="itr-iconbtn" type="button" data-act="close" title="Close" aria-label="Close">${icon('close', 15)}</button>
      </header>
      <div class="itr-body">
        <h2 class="itr-title">${esc(title)}</h2>
        <p class="itr-lead">${lead}</p>
        ${problems.length ? `<ol class="itr-problems">${problems.map((p) => `<li>${esc(p)}</li>`).join('')}</ol>` : ''}
      </div>
    </div>`;
  root.append(card);
  document.body.append(host);
  const destroy = () => host.remove();
  shadow.addEventListener('click', (e) => {
    if ((e.target as Element).closest('[data-act="close"]')) { destroy(); onClose(); }
  });
  return { destroy };
}
