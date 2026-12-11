/*
 * Iterator overlay styles, mounted inside a shadow root so the host app's CSS
 * can't reach in and ours can't leak out.
 *
 * Principles:
 *  - Never dim the page and never sit on the target. The highlight is a ring,
 *    not a spotlight, and the card picks a clear side and stays there.
 *  - Look nothing like the host app: ink and paper, system type, and colour
 *    kept for the verdicts.
 *  - Approve and Request changes carry equal visual weight. Skip is quieter.
 */
export const styles = `
/* The host only positions the layer. Everything else hangs off .itr-root,
   which outer styles can't reach, and all: initial stops the page's
   inherited type and colour from leaking in. */
:host { all: initial; }
.itr-root {
  all: initial;
  display: block;
  --itr-bg: #141414;
  --itr-bg-2: #1c1c1c;
  --itr-bg-3: #282828;
  --itr-line: rgba(255, 255, 255, 0.075);
  --itr-line-2: rgba(255, 255, 255, 0.12);
  --itr-text: #eeeef3;
  --itr-text-2: #ababb8;
  --itr-text-3: #777784;
  /* Ink and paper: colour is kept for the verdicts. */
  /* Accent: the mark, current-step cues and links, on the dark card. */
  --itr-accent: #f2f2f2;
  --itr-accent-soft: rgba(255, 255, 255, 0.08);
  --itr-accent-line: rgba(255, 255, 255, 0.22);
  --itr-accent-ink: #e6e6e6;
  /* Primary button. */
  --itr-primary: #f2f2f2;
  --itr-primary-hover: #fff;
  --itr-on-primary: #141414;
  --itr-primary-glow: rgba(0, 0, 0, 0.45);
  /* The ring, step tag and off-screen pill, drawn over the host page: ink
     with a white hairline, so it reads on light and dark pages alike. */
  --itr-ring: #141414;
  --itr-on-ring: #fff;
  --itr-ring-edge: transparent;
  --itr-ring-halo: rgba(20, 20, 20, 0.1);
  --itr-ring-glow: rgba(20, 20, 20, 0.08);
  --itr-ring-shadow: rgba(0, 0, 0, 0.3);
  --itr-ok: #3ed58c;
  --itr-ok-text: #86efbd;
  --itr-warn: #f5b84a;
  --itr-warn-text: #ffd590;
  --itr-skip: #8a8a97;
  --itr-miss: #ff8170;
  --itr-ease: cubic-bezier(0.2, 0.8, 0.2, 1);
  --itr-font: -apple-system, BlinkMacSystemFont, "Segoe UI Variable Text", "Segoe UI", "Adwaita Sans", Inter, Roboto, "Helvetica Neue", Arial, sans-serif;
  --itr-mono: ui-monospace, "SF Mono", SFMono-Regular, "Cascadia Mono", "Adwaita Mono", Menlo, Consolas, monospace;

  position: fixed; inset: 0; z-index: 2147483000;
  pointer-events: none;
  font: 13px/1.45 var(--itr-font);
  color: var(--itr-text);
  -webkit-font-smoothing: antialiased;
  interpolate-size: allow-keywords;
}
*, *::before, *::after { box-sizing: border-box; }
button { font: inherit; color: inherit; margin: 0; }
:focus { outline: none; }
:focus-visible { outline: 2px solid var(--itr-accent); outline-offset: 2px; }
code { font: 0.92em var(--itr-mono); }
kbd {
  display: inline-grid; place-items: center; min-width: 18px; height: 18px; padding: 0 4px;
  border-radius: 4px; background: var(--itr-bg-3); border: 1px solid var(--itr-line-2);
  font: 10.5px/1 var(--itr-mono); color: var(--itr-text-2);
}
.itr-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.itr-i { flex: none; display: block; }

/* ------------------------------------------------------------------ ring */
.itr-ring {
  position: absolute; left: 0; top: 0; width: 0; height: 0;
  pointer-events: none;
  border-radius: 10px;
  box-shadow:
    0 0 0 1.5px rgba(255, 255, 255, 0.96),
    0 0 0 3.5px var(--itr-ring),
    0 0 0 4.5px var(--itr-ring-edge),
    0 0 0 8px var(--itr-ring-halo),
    0 4px 18px 4px var(--itr-ring-glow);
  opacity: 0;
  transition: opacity 0.22s var(--itr-ease);
  will-change: transform, width, height;
}
.itr-ring.is-on { opacity: 1; }
.itr-ring::after {
  content: ""; position: absolute; inset: -4px;
  border-radius: inherit; border: 2px solid var(--itr-ring);
  opacity: 0; pointer-events: none;
}
.itr-ring.is-ping::after { animation: itr-ping 1s var(--itr-ease); }
@keyframes itr-ping {
  0% { inset: -4px; opacity: 0.75; }
  100% { inset: -20px; opacity: 0; }
}
.itr-tag {
  position: absolute; left: -11px; top: -11px;
  min-width: 22px; height: 22px; padding: 0 7px;
  display: grid; place-items: center;
  border: 0; border-radius: 999px;
  background: var(--itr-ring); color: var(--itr-on-ring) !important;
  font: 700 11.5px/1 var(--itr-font) !important; font-variant-numeric: tabular-nums;
  box-shadow: 0 0 0 2px #fff, 0 3px 8px var(--itr-ring-shadow);
  pointer-events: auto; cursor: pointer;
  transition: transform 0.15s var(--itr-ease);
}
.itr-tag:hover { transform: scale(1.08); }
.itr-ring.tag-below .itr-tag { top: auto; bottom: -11px; }

/* --------------------------------------------- off-screen target indicator */
.itr-offscreen {
  position: absolute; left: 0; top: 0;
  display: inline-flex; align-items: center; gap: 6px;
  height: 30px; padding: 0 12px 0 9px; border: 0; border-radius: 999px;
  background: var(--itr-ring); color: var(--itr-on-ring) !important;
  font-weight: 600 !important; font-size: 12px !important;
  box-shadow: 0 0 0 2px #fff, 0 8px 20px var(--itr-ring-shadow);
  pointer-events: auto; cursor: pointer;
  animation: itr-pop 0.2s var(--itr-ease);
}
.itr-offscreen[hidden] { display: none; }
@keyframes itr-pop { from { opacity: 0; transform: var(--itr-off-t) scale(0.9); } }

/* ------------------------------------------------------------------ card */
.itr-card {
  position: absolute;
  width: 372px;
  max-height: min(640px, calc(100vh - 32px));
  display: flex; flex-direction: column;
  overflow: hidden;
  background: var(--itr-bg);
  border-radius: 16px;
  box-shadow:
    0 0 0 1px rgba(10, 10, 16, 0.55),
    inset 0 1px 0 rgba(255, 255, 255, 0.06),
    0 22px 50px -14px rgba(14, 14, 28, 0.55),
    0 6px 16px rgba(14, 14, 28, 0.2);
  pointer-events: auto;
}
.itr-card[data-corner="br"] { right: 16px; bottom: 16px; }
.itr-card[data-corner="bl"] { left: 16px; bottom: 16px; }
.itr-card[data-corner="tr"] { right: 16px; top: 16px; }
.itr-card[data-corner="tl"] { left: 16px; top: 16px; }
/* While a target is on screen, leave a band above or below the card for it,
   so on a short screen the card can step aside instead of covering it. */
.itr-card[data-view="step"], .itr-card[data-view="list"] { max-height: min(640px, calc(100vh - 200px)); }
.itr-card[data-view="recap"] { width: 404px; max-height: min(760px, calc(100vh - 32px)); }
.itr-card[data-view="pill"], .itr-card[data-view="done"] { width: auto; max-width: 420px; border-radius: 999px; }

.itr-view { display: flex; flex-direction: column; min-height: 0; flex: 1 1 auto; }
.itr-view.is-entering { animation: itr-enter 0.26s var(--itr-ease); }
.itr-view.is-entering[data-dir="1"] .itr-body { animation: itr-slide-l 0.28s var(--itr-ease); }
.itr-view.is-entering[data-dir="-1"] .itr-body { animation: itr-slide-r 0.28s var(--itr-ease); }
@keyframes itr-enter { from { opacity: 0; } }
@keyframes itr-slide-l { from { transform: translateX(14px); opacity: 0; } }
@keyframes itr-slide-r { from { transform: translateX(-14px); opacity: 0; } }

/* Head */
.itr-head { display: flex; align-items: center; gap: 8px; padding: 10px 8px 0 14px; min-height: 40px; }
.itr-mark { width: 20px; height: 20px; flex: none; color: var(--itr-accent); }
.itr-mark svg { display: block; width: 100%; height: 100%; }
.itr-mark.is-ok { color: var(--itr-ok); }
.itr-brand { font-weight: 650; font-size: 12.5px; letter-spacing: 0.005em; }
.itr-head .itr-sep { color: var(--itr-text-3); }
.itr-head .itr-pl { flex: 1; min-width: 0; color: var(--itr-text-3); font-size: 12.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.itr-iconbtn {
  width: 30px; height: 30px; flex: none; padding: 0;
  display: grid; place-items: center;
  border: 0; border-radius: 8px; background: transparent;
  color: var(--itr-text-2) !important; cursor: pointer;
  transition: background 0.15s, color 0.15s;
}
.itr-iconbtn:hover { background: rgba(255, 255, 255, 0.07); color: var(--itr-text) !important; }
.itr-iconbtn[aria-expanded="true"] { background: var(--itr-accent-soft); color: var(--itr-accent) !important; }
.itr-iconbtn:disabled { opacity: 0.3; cursor: default; background: transparent; }

/* Progress */
.itr-progress { padding: 8px 14px 12px; border-bottom: 1px solid var(--itr-line); }
.itr-progress-row { display: flex; align-items: center; gap: 2px; margin-bottom: 6px; }
.itr-count { flex: 1; font-size: 12px; color: var(--itr-text-2); font-variant-numeric: tabular-nums; }
.itr-count b { color: var(--itr-text); font-weight: 600; }
.itr-count-sub { color: var(--itr-text-3); }
.itr-progress-row .itr-iconbtn { width: 28px; height: 28px; }
.itr-segs { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 4px; margin: 0; padding: 0; list-style: none; }
.itr-seg {
  display: flex; align-items: center; width: 100%; height: 14px; padding: 0;
  border: 0; background: none; cursor: pointer;
}
.itr-seg::before {
  content: ""; width: 100%; height: 4px; border-radius: 2px;
  background: rgba(255, 255, 255, 0.11);
  transition: height 0.18s var(--itr-ease), background 0.25s;
}
.itr-seg:hover::before { height: 6px; background: rgba(255, 255, 255, 0.2); }
.itr-seg[data-v="approved"]::before { background: var(--itr-ok); }
.itr-seg[data-v="changes"]::before { background: var(--itr-warn); }
.itr-seg[data-v="skipped"]::before { background: repeating-linear-gradient(-45deg, var(--itr-skip) 0 3px, rgba(138, 138, 151, 0.45) 3px 6px); }
.itr-seg[aria-current="step"]::before { height: 6px; }
.itr-seg[aria-current="step"]:not([data-v])::before { background: var(--itr-accent); }

/* Body */
.itr-body {
  flex: 1 1 auto; min-height: 0;
  padding: 14px 14px 6px;
  overflow-y: auto; overscroll-behavior: contain;
  scrollbar-width: thin; scrollbar-color: rgba(255, 255, 255, 0.15) transparent;
}
.itr-meta { display: flex; align-items: center; gap: 8px; margin-bottom: 7px; min-height: 24px; }
.itr-id {
  padding: 3px 7px; border-radius: 6px;
  background: var(--itr-accent-soft); color: var(--itr-accent-ink);
  font: 500 11.5px/1.4 var(--itr-mono) !important;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0;
}
.itr-route { color: var(--itr-text-3); font: 11.5px var(--itr-mono); white-space: nowrap; }
.itr-meta .itr-iconbtn { margin-left: auto; width: 26px; height: 26px; }
.itr-finding { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; color: var(--itr-text-3); font-size: 11.5px; }
.itr-finding::before { content: ""; width: 6px; height: 6px; border-radius: 50%; background: var(--itr-accent); animation: itr-blink 0.9s ease-in-out infinite alternate; }
@keyframes itr-blink { to { opacity: 0.25; } }

.itr-title { margin: 0 0 12px; font-size: 16px; line-height: 1.3; font-weight: 650; letter-spacing: -0.008em; color: var(--itr-text); }
/* Focus lands on the title so screen readers announce the step; no box needed. */
.itr-title[tabindex="-1"]:focus-visible { outline: none; }
.itr-title-lg { font-size: 19px; letter-spacing: -0.012em; }
.itr-label { margin: 0 0 6px; font-size: 12px; font-weight: 600; color: var(--itr-text-2); }
.itr-sec { margin-bottom: 14px; }
.itr-try { margin: 0; padding: 0; list-style: none; counter-reset: itr; display: grid; gap: 7px; }
.itr-try li { display: grid; grid-template-columns: 20px 1fr; gap: 8px; counter-increment: itr; color: var(--itr-text); }
.itr-try li::before {
  content: counter(itr); width: 20px; height: 20px; margin-top: -1px; border-radius: 6px;
  display: grid; place-items: center;
  background: var(--itr-bg-3); color: var(--itr-text-2);
  font: 600 11px/1 var(--itr-font); font-variant-numeric: tabular-nums;
}
.itr-try b, .itr-expect b { font-weight: 600; color: #fff; }
.itr-expect {
  padding: 10px 12px; border-radius: 10px;
  background: var(--itr-bg-2); border: 1px solid var(--itr-line);
  color: #dcdce4;
}
.itr-expect code, .itr-try code { padding: 1px 4px; border-radius: 4px; background: rgba(255, 255, 255, 0.07); color: var(--itr-accent-ink); }

.itr-before { margin: 0 0 14px; border-radius: 10px; overflow: hidden; border: 1px solid var(--itr-line); background: var(--itr-bg-2); }
.itr-before button { display: block; width: 100%; padding: 0; border: 0; background: #fff; cursor: zoom-in; }
.itr-before img { display: block; width: 100%; height: 64px; object-fit: cover; object-position: left top; transition: height 0.3s var(--itr-ease); }
.itr-before.is-open button { cursor: zoom-out; }
.itr-before.is-open img { height: auto; }
.itr-before figcaption { display: flex; align-items: center; gap: 6px; padding: 7px 10px; font-size: 11.5px; color: var(--itr-text-3); }
.itr-before figcaption span:last-child { margin-left: auto; color: var(--itr-text-2); }

.itr-details { margin: 0 0 10px; border-top: 1px solid var(--itr-line); padding-top: 8px; }
.itr-details summary {
  display: inline-flex; align-items: center; gap: 5px; list-style: none;
  font-size: 11.5px; color: var(--itr-text-3); cursor: pointer; padding: 3px 0;
}
.itr-details summary::-webkit-details-marker { display: none; }
.itr-details summary:hover { color: var(--itr-text-2); }
.itr-details summary .itr-i { transition: transform 0.2s var(--itr-ease); }
.itr-details[open] summary .itr-i { transform: rotate(90deg); }
.itr-details dl { margin: 6px 0 4px; display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; font-size: 11.5px; }
.itr-details dt { color: var(--itr-text-3); }
.itr-details dd { margin: 0; color: var(--itr-text-2); font-family: var(--itr-mono); word-break: break-all; }

/* Verdict already given */
.itr-vline { display: flex; align-items: center; gap: 7px; margin: -4px 0 12px; font-size: 12px; color: var(--itr-text-2); }
.itr-vline .itr-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--itr-skip); }
.itr-vline.is-approved .itr-dot { background: var(--itr-ok); }
.itr-vline.is-changes .itr-dot { background: var(--itr-warn); }
.itr-vline b { color: var(--itr-text); font-weight: 600; }
.itr-quote {
  margin: -4px 0 14px; padding: 8px 11px;
  border-left: 2px solid var(--itr-warn); border-radius: 0 8px 8px 0;
  background: rgba(245, 184, 74, 0.07);
  color: #ece7dc; white-space: pre-wrap; font-size: 12.5px;
}
.itr-quote .itr-link { display: inline; margin-left: 4px; }

/* Notices */
.itr-notice {
  display: grid; grid-template-columns: 18px 1fr; gap: 10px;
  margin: 0 0 14px; padding: 11px 12px;
  border-radius: 11px;
  background: rgba(255, 129, 112, 0.075); border: 1px solid rgba(255, 129, 112, 0.24);
  animation: itr-enter 0.25s var(--itr-ease);
}
.itr-notice > .itr-i { color: var(--itr-miss); margin-top: 1px; }
.itr-notice.is-route { background: var(--itr-accent-soft); border-color: var(--itr-accent-line); }
.itr-notice.is-route > .itr-i { color: var(--itr-accent); }
.itr-notice.is-todo { background: rgba(255, 255, 255, 0.04); border-color: var(--itr-line-2); }
.itr-notice.is-todo > .itr-i { color: var(--itr-text-2); }
.itr-notice h4 { margin: 0 0 3px; font-size: 13px; font-weight: 600; color: var(--itr-text); }
.itr-notice p { margin: 0; color: var(--itr-text-2); font-size: 12px; }
.itr-notice code { color: #ffd0c8; word-break: break-all; }
.itr-notice.is-route code { color: var(--itr-accent-ink); }
.itr-notice .itr-row { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 9px; }
.itr-chipbtn {
  display: inline-flex; align-items: center; gap: 5px;
  height: 28px; padding: 0 10px; border: 0; border-radius: 8px;
  background: rgba(255, 255, 255, 0.09); color: var(--itr-text) !important;
  font-weight: 600 !important; font-size: 12px !important; cursor: pointer;
  transition: background 0.15s;
}
.itr-chipbtn:hover { background: rgba(255, 255, 255, 0.15); }
.itr-chipbtn.is-warn { background: rgba(245, 184, 74, 0.16); color: var(--itr-warn-text) !important; }
.itr-chipbtn.is-warn:hover { background: rgba(245, 184, 74, 0.24); }

.itr-link {
  display: inline-flex; align-items: center; gap: 4px; padding: 0; border: 0; background: none;
  color: var(--itr-accent) !important; font-weight: 600 !important; font-size: 12px !important; cursor: pointer;
}
.itr-link:hover { text-decoration: underline; }

/* Foot + buttons */
.itr-foot { flex: none; padding: 12px 14px 14px; border-top: 1px solid var(--itr-line); background: var(--itr-bg); }
.itr-verdicts { display: grid; grid-template-columns: 1fr 1.32fr auto; gap: 8px; }
.itr-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 7px;
  height: 36px; padding: 0 13px;
  border: 1px solid transparent; border-radius: 10px;
  font-weight: 600 !important; font-size: 12.5px !important; white-space: nowrap;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s, color 0.15s, transform 0.1s, box-shadow 0.2s;
}
.itr-btn:active { transform: translateY(1px); }
.itr-btn:disabled { opacity: 0.4; cursor: default; transform: none; }
.itr-btn.is-block { width: 100%; }
.itr-approve { background: rgba(62, 213, 140, 0.11); border-color: rgba(62, 213, 140, 0.24); color: var(--itr-ok-text) !important; }
.itr-approve:hover { background: rgba(62, 213, 140, 0.19); }
.itr-approve[aria-pressed="true"] { background: var(--itr-ok); border-color: var(--itr-ok); color: #032515 !important; box-shadow: 0 0 0 3px rgba(62, 213, 140, 0.18); }
.itr-changes { background: rgba(245, 184, 74, 0.11); border-color: rgba(245, 184, 74, 0.24); color: var(--itr-warn-text) !important; }
.itr-changes:hover { background: rgba(245, 184, 74, 0.19); }
.itr-changes[aria-pressed="true"] { background: var(--itr-warn); border-color: var(--itr-warn); color: #2d1c02 !important; box-shadow: 0 0 0 3px rgba(245, 184, 74, 0.18); }
.itr-skip { background: transparent; border-color: var(--itr-line-2); color: var(--itr-text-2) !important; }
.itr-skip:hover { background: rgba(255, 255, 255, 0.06); color: var(--itr-text) !important; }
.itr-skip[aria-pressed="true"] { background: rgba(255, 255, 255, 0.14); color: #fff !important; border-color: transparent; }
.itr-primary { background: var(--itr-primary); color: var(--itr-on-primary) !important; box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18), 0 6px 16px -6px var(--itr-primary-glow); }
.itr-primary:hover { background: var(--itr-primary-hover); }
.itr-primary.is-done { background: var(--itr-ok); color: #032515 !important; box-shadow: none; }
.itr-ghost { background: transparent; color: var(--itr-text-2) !important; }
.itr-ghost:hover { background: rgba(255, 255, 255, 0.07); color: var(--itr-text) !important; }
.itr-save { background: var(--itr-warn); color: #2d1c02 !important; }
.itr-save:hover:not(:disabled) { background: #ffc764; }

.itr-foot-split { display: flex; align-items: center; gap: 8px; }
.itr-foot-split .itr-primary { margin-left: auto; }
.itr-foot-note { margin: 9px 0 0; font-size: 11.5px; color: var(--itr-text-3); text-align: center; }
.itr-foot-note code { color: var(--itr-text-2); }

/* Request changes composer */
.itr-compose { animation: itr-enter 0.2s var(--itr-ease); }
.itr-compose-label { display: flex; align-items: center; gap: 7px; margin-bottom: 8px; font-size: 12.5px; font-weight: 600; color: var(--itr-warn-text); }
.itr-compose-label span { margin-left: auto; font-weight: 400; color: var(--itr-text-3); font-size: 11.5px; }
.itr-compose-label code { color: var(--itr-text-2); }
.itr-compose textarea {
  display: block; width: 100%; min-height: 96px; max-height: 40vh; resize: vertical;
  padding: 9px 11px; border-radius: 10px;
  background: var(--itr-bg-2); color: var(--itr-text);
  border: 1px solid var(--itr-line-2);
  font: 13px/1.5 var(--itr-font);
  transition: border-color 0.15s, box-shadow 0.15s;
}
.itr-compose textarea::placeholder { color: var(--itr-text-3); }
.itr-compose textarea:focus, .itr-compose textarea:focus-visible { outline: none; border-color: rgba(245, 184, 74, 0.6); box-shadow: 0 0 0 3px rgba(245, 184, 74, 0.14); }
.itr-compose-row { display: flex; align-items: center; gap: 6px; margin-top: 10px; }
.itr-hint { margin-right: auto; display: inline-flex; align-items: center; gap: 3px; color: var(--itr-text-3); font-size: 11.5px; }
.itr-hint kbd { margin-right: 1px; }
.itr-hint span { margin-left: 4px; }

/* Intro */
.itr-plan { margin: 0 0 14px; padding: 4px 0; list-style: none; border-radius: 11px; background: var(--itr-bg-2); border: 1px solid var(--itr-line); }
.itr-plan:last-child { margin-bottom: 0; }
.itr-plan li { display: grid; grid-template-columns: 22px 1fr; align-items: baseline; gap: 8px; padding: 6px 11px; }
.itr-plan li + li { border-top: 1px solid var(--itr-line); }
.itr-plan .itr-n { font: 600 11px/1 var(--itr-mono); color: var(--itr-text-3); }
.itr-plan .t { font-size: 12.5px; color: var(--itr-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.itr-plan .r { font: 11px var(--itr-mono); color: var(--itr-text-3); }
.itr-vermeta { margin: 10px 0 0; display: flex; flex-wrap: wrap; align-items: baseline; justify-content: center; gap: 4px 8px; font-size: 11.5px; color: var(--itr-text-3); }
.itr-vermeta code { color: var(--itr-text-2); }
.itr-vermeta.is-left { justify-content: flex-start; margin: 0 0 14px; }

/* Step list (jump) */
.itr-listhead { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 6px; }
.itr-listhead span { font-size: 11.5px; color: var(--itr-text-3); }
.itr-jump { margin: 0 -6px 8px; padding: 0; list-style: none; }
.itr-jumprow {
  display: grid; grid-template-columns: 22px minmax(0, 1fr) auto; align-items: center; gap: 10px;
  width: 100%; padding: 8px 8px; border: 0; border-radius: 10px;
  background: transparent; text-align: left; cursor: pointer;
  transition: background 0.15s;
}
.itr-jumprow:hover { background: rgba(255, 255, 255, 0.05); }
.itr-jumprow.is-current { background: var(--itr-accent-soft); }
.itr-jt { min-width: 0; }
.itr-jt .t { display: block; font-size: 13px; font-weight: 550; color: var(--itr-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.itr-jt code { display: block; font-size: 11px; color: var(--itr-text-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.itr-jr { font: 11px var(--itr-mono); color: var(--itr-text-3); }
.itr-vicon {
  width: 22px; height: 22px; border-radius: 50%;
  display: grid; place-items: center;
  background: var(--itr-bg-3); color: var(--itr-text-3);
  font: 600 11px/1 var(--itr-font);
}
.itr-vicon.is-approved { background: rgba(62, 213, 140, 0.16); color: var(--itr-ok); }
.itr-vicon.is-changes { background: rgba(245, 184, 74, 0.16); color: var(--itr-warn); }
.itr-vicon.is-skipped { background: rgba(255, 255, 255, 0.08); color: var(--itr-text-2); }
.itr-vicon.is-current { background: var(--itr-primary); color: var(--itr-on-primary); }

/* Recap */
.itr-stack { display: flex; gap: 3px; height: 8px; margin: 2px 0 10px; }
.itr-stack span { border-radius: 3px; min-width: 6px; }
.itr-stack .approved { background: var(--itr-ok); }
.itr-stack .changes { background: var(--itr-warn); }
.itr-stack .skipped { background: repeating-linear-gradient(-45deg, var(--itr-skip) 0 3px, rgba(138, 138, 151, 0.45) 3px 6px); }
.itr-stack .todo { background: rgba(255, 255, 255, 0.11); }
.itr-legend { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 0 0 14px; padding: 0; list-style: none; font-size: 12px; color: var(--itr-text-2); }
.itr-legend li { display: inline-flex; align-items: center; gap: 6px; }
.itr-legend b { color: var(--itr-text); font-weight: 650; font-variant-numeric: tabular-nums; }
.itr-legend i { width: 8px; height: 8px; border-radius: 2px; }
.itr-legend .approved i { background: var(--itr-ok); }
.itr-legend .changes i { background: var(--itr-warn); }
.itr-legend .skipped i { background: var(--itr-skip); }
.itr-legend .todo i { background: rgba(255, 255, 255, 0.25); }
.itr-rlist { margin: 0 -6px 12px; padding: 0; list-style: none; }
.itr-rlist > li + li { border-top: 1px solid var(--itr-line); }
.itr-rlist .itr-jumprow { grid-template-columns: 22px minmax(0, 1fr) auto; border-radius: 9px; }
.itr-vlabel { font-size: 11.5px; font-weight: 600; color: var(--itr-text-3); white-space: nowrap; }
.itr-vlabel.is-approved { color: var(--itr-ok); }
.itr-vlabel.is-changes { color: var(--itr-warn); }
.itr-vlabel.is-skipped { color: var(--itr-text-2); }
.itr-rnote { margin: -2px 8px 10px 40px; padding: 7px 10px; border-left: 2px solid var(--itr-warn); border-radius: 0 7px 7px 0; background: rgba(245, 184, 74, 0.07); font-size: 12px; color: #e4dfd4; white-space: pre-wrap; }
.itr-flag { display: inline-flex; align-items: center; gap: 4px; margin: -4px 0 10px 40px; padding: 2px 7px; border-radius: 6px; background: rgba(255, 129, 112, 0.1); color: var(--itr-miss); font-size: 11px; font-weight: 600; }
.itr-pre {
  margin: 0 0 8px; padding: 10px 12px; max-height: 188px; overflow: auto;
  border-radius: 10px; background: #0d0d11; border: 1px solid var(--itr-line);
  font: 11px/1.55 var(--itr-mono); color: #c9c9d4; white-space: pre-wrap; word-break: break-word;
  scrollbar-width: thin; scrollbar-color: rgba(255, 255, 255, 0.15) transparent;
}
.itr-pre .k { color: #b7acff; }
.itr-pre .s { color: #9fe0bf; }
.itr-pre .h { color: #fff; font-weight: 600; }
.itr-export-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
.itr-export-head .itr-label { margin: 0; }
.itr-tabs { display: inline-flex; padding: 2px; border-radius: 9px; background: var(--itr-bg-3); }
.itr-tabs button {
  height: 26px; padding: 0 10px; border: 0; border-radius: 7px; background: transparent;
  color: var(--itr-text-2) !important; font-weight: 600 !important; font-size: 12px !important; cursor: pointer;
}
.itr-tabs button[aria-selected="true"] { background: #3a3a47; color: #fff !important; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.3); }
.itr-copyrow { display: flex; gap: 8px; }
.itr-copyrow .itr-primary { flex: 1; }

/* Collapsed pill + finished pill */
.itr-pill {
  display: flex; align-items: center; gap: 10px;
  width: 100%; height: 44px; padding: 0 14px 0 12px;
  border: 0; background: transparent; cursor: pointer; text-align: left;
}
.itr-pill:hover { background: rgba(255, 255, 255, 0.04); }
.itr-pill-count { font-size: 12.5px; color: var(--itr-text-3); font-variant-numeric: tabular-nums; white-space: nowrap; }
.itr-pill-count b { color: var(--itr-text); font-weight: 650; }
.itr-mini { display: inline-flex; gap: 3px; flex: none; }
.itr-mini i { width: 9px; height: 4px; border-radius: 2px; background: rgba(255, 255, 255, 0.14); }
.itr-mini i.approved { background: var(--itr-ok); }
.itr-mini i.changes { background: var(--itr-warn); }
.itr-mini i.skipped { background: var(--itr-skip); }
.itr-mini i.current { background: var(--itr-accent); box-shadow: 0 0 0 1.5px var(--itr-accent-line); }
.itr-pill-title { flex: 1; min-width: 0; font-size: 12.5px; font-weight: 550; color: var(--itr-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.itr-pill .itr-i { color: var(--itr-text-3); }
.itr-done { display: flex; align-items: center; gap: 10px; height: 44px; padding: 0 6px 0 12px; }
.itr-done-text { flex: 1 1 auto; display: flex; flex-direction: column; line-height: 1.25; min-width: 0; margin-right: 4px; }
.itr-done-text b { font-size: 12.5px; font-weight: 650; white-space: nowrap; }
.itr-done-text span { font-size: 11px; color: var(--itr-text-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.itr-done .itr-iconbtn { width: 32px; height: 32px; border-radius: 999px; }
.itr-done .itr-iconbtn.is-done { color: var(--itr-ok) !important; }

/* Grab handle (phone only) */
.itr-grab { display: none; }

/* --------------------------------------------------------------- phone */
@media (max-width: 720px) {
  .itr-card,
  .itr-card[data-corner] {
    left: 8px; right: 8px; top: auto;
    bottom: calc(8px + env(safe-area-inset-bottom));
    width: auto; max-width: 520px; margin: 0 auto;
    max-height: min(60vh, 560px);
    border-radius: 22px;
  }
  .itr-card[data-view="recap"] { width: auto; max-height: calc(100vh - 72px); }
  .itr-card[data-view="intro"] { max-height: min(78vh, 640px); }
  .itr-card[data-view="pill"], .itr-card[data-view="done"] { width: auto; max-width: 520px; border-radius: 18px; }
  .itr-grab {
    display: block; flex: none; height: 16px; margin-bottom: -8px; padding: 0; border: 0; background: none; cursor: grab; touch-action: none;
  }
  .itr-grab::before { content: ""; display: block; width: 38px; height: 4px; margin: 7px auto 0; border-radius: 2px; background: rgba(255, 255, 255, 0.2); }
  .itr-head { touch-action: none; padding-left: 16px; }
  .itr-iconbtn { width: 36px; height: 36px; }
  .itr-progress-row .itr-iconbtn { width: 36px; height: 32px; }
  .itr-body { padding: 12px 16px 6px; }
  .itr-progress { padding: 6px 16px 10px; }
  .itr-foot { padding: 12px 16px 14px; }
  .itr-btn { height: 42px; font-size: 13.5px !important; border-radius: 12px; }
  .itr-verdicts { grid-template-columns: 1fr 1.4fr auto; }
  .itr-title { font-size: 17px; }
  .itr-body, .itr-try li, .itr-expect { font-size: 13.5px; }
  .itr-pill { height: 52px; padding: 0 16px; }
  .itr-done { height: 52px; padding: 0 8px 0 14px; }
  .itr-done .itr-iconbtn { width: 38px; height: 38px; }
  .itr-chipbtn { height: 32px; }
  .itr-compose textarea { font-size: 16px; } /* stops iOS zooming on focus */
  .itr-jump .itr-jr { display: none; }
  .itr-done .itr-mini { display: none; }
}

/* ------------------------------------------------- library additions */
.itr-card { color-scheme: dark; }
h2, h3, h4, p, ol, ul, dl, figure, blockquote, pre { margin: 0; }
ol, ul { padding: 0; }
img { max-width: none; }

/* A pending review, tucked away: open it, or put it off until the next rev. */
.itr-pillrow { display: flex; align-items: center; padding-right: 6px; }
.itr-pillrow .itr-pill { flex: 1; min-width: 0; padding-right: 8px; }
.itr-pillrow .itr-iconbtn { width: 32px; height: 32px; border-radius: 999px; }
.itr-pill-lead { flex: none; font-size: 12.5px; font-weight: 550; color: var(--itr-text); white-space: nowrap; }
.itr-pill-sub { flex: 1; min-width: 0; font-size: 12.5px; color: var(--itr-text-3); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* Send to agent, with copy kept to hand. */
.itr-copyrow .itr-iconbtn { width: 36px; height: 36px; border-radius: 10px; border: 1px solid var(--itr-line-2); }
.itr-copyrow .itr-iconbtn.is-done { color: var(--itr-ok) !important; border-color: rgba(62, 213, 140, 0.35); }

/* A playlist that can't run: say why, in the agent's terms. */
.itr-problems { margin: 0 0 12px; padding: 10px 12px 10px 30px; border-radius: 10px; background: var(--itr-bg-2); border: 1px solid var(--itr-line); display: grid; gap: 6px; }
.itr-problems li { font: 11.5px/1.5 var(--itr-mono); color: #ffd0c8; word-break: break-word; }
.itr-problems li::marker { color: var(--itr-text-3); }
.itr-lead { margin: 0 0 12px; color: var(--itr-text-2); font-size: 12.5px; }
.itr-lead code { color: var(--itr-text); }
.itr-problems:last-child { margin-bottom: 8px; }

@media (max-width: 720px) {
  .itr-pillrow .itr-iconbtn { width: 38px; height: 38px; }
  .itr-copyrow .itr-iconbtn { width: 42px; height: 42px; border-radius: 12px; }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation: none !important; transition: none !important; }
}
`;
