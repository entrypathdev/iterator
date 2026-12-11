/**
 * What the reviewer sends back: one entry per step, keyed by step ID and the
 * playlist's rev. The runtime builds it; the dev server writes it to disk as
 * JSON and Markdown, and the copy button hands over the same text.
 */
import type { Playlist } from './playlist.ts';

export const FEEDBACK_FORMAT = 'iterator.feedback/v1';

export type Verdict = 'approved' | 'changes_requested' | 'skipped' | 'not_reviewed';

export interface StepFeedback {
  id: string;
  title: string;
  route?: string;
  verdict: Verdict;
  note?: string;
  /** Present only when the reviewer couldn't find the step's target. */
  target?: { selector: string; route?: string; found: false };
}

export interface Feedback {
  format: typeof FEEDBACK_FORMAT;
  playlist: string;
  title: string;
  version: { rev: number; commit?: string; branch?: string };
  reviewedAt: string | null;
  summary: { approved: number; changesRequested: number; skipped: number; notReviewed: number };
  steps: StepFeedback[];
}

/** A verdict as the runtime stores it. */
export interface Recorded {
  verdict: 'approved' | 'changes' | 'skipped';
  note?: string;
  at?: string;
  targetFound?: boolean | null;
}

export const VERDICT_LABEL: Record<Verdict, string> = {
  approved: 'Approved',
  changes_requested: 'Changes requested',
  skipped: 'Skipped',
  not_reviewed: 'Not reviewed',
};

export function buildFeedback(p: Playlist, verdicts: Record<string, Recorded | undefined>, reviewedAt: string | null): Feedback {
  const steps = p.steps.map((s): StepFeedback => {
    const r = verdicts[s.id];
    const o: StepFeedback = { id: s.id, title: s.title, verdict: r ? (r.verdict === 'changes' ? 'changes_requested' : r.verdict) : 'not_reviewed' };
    if (s.route) o.route = s.route;
    if (r?.note) o.note = r.note;
    if (r?.targetFound === false && s.target) o.target = { selector: s.target, ...(s.route ? { route: s.route } : {}), found: false };
    return o;
  });
  const count = (v: Verdict) => steps.filter((s) => s.verdict === v).length;
  const { rev, commit, branch } = p.version;
  return {
    format: FEEDBACK_FORMAT,
    playlist: p.id,
    title: p.title,
    version: { rev, ...(commit ? { commit } : {}), ...(branch ? { branch } : {}) },
    reviewedAt,
    summary: { approved: count('approved'), changesRequested: count('changes_requested'), skipped: count('skipped'), notReviewed: count('not_reviewed') },
    steps,
  };
}

export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

export function summaryLine(f: Feedback): string {
  const s = f.summary;
  return [`${s.approved} approved`, `${s.changesRequested} changes requested`, `${s.skipped} skipped`, s.notReviewed ? `${s.notReviewed} not reviewed` : '']
    .filter(Boolean).join(', ');
}

export function feedbackMarkdown(f: Feedback): string {
  const v = f.version;
  const where = [v.commit && `\`${v.commit}\``, v.branch && `on \`${v.branch}\``].filter(Boolean).join(' ');
  const out = [
    `## Iterator feedback: ${f.title}`,
    '',
    `Playlist \`${f.playlist}\`, rev ${v.rev}${where ? ` (${where})` : ''}. Reviewed ${f.reviewedAt ? formatDate(f.reviewedAt) : 'just now'}.`,
    `${summaryLine(f)}.`,
    '',
  ];
  f.steps.forEach((s, i) => {
    out.push(`### ${i + 1}. \`${s.id}\`: ${VERDICT_LABEL[s.verdict]}`);
    out.push(s.route ? `${s.title}, on \`${s.route}\`.` : `${s.title}.`);
    if (s.target) out.push(`Target \`${s.target.selector}\` was not found on the page.`);
    if (s.note) { out.push(''); s.note.split('\n').forEach((line) => out.push(`> ${line}`.trimEnd())); }
    out.push('');
  });
  return out.join('\n').trimEnd() + '\n';
}

/** Loose shape check for feedback arriving over HTTP. */
export function isFeedback(v: unknown): v is Feedback {
  if (typeof v !== 'object' || v === null) return false;
  const f = v as Record<string, unknown>;
  const ver = f.version as Record<string, unknown> | undefined;
  return f.format === FEEDBACK_FORMAT && typeof f.playlist === 'string' && typeof f.title === 'string'
    && !!ver && Number.isInteger(ver.rev) && typeof f.summary === 'object' && f.summary !== null && Array.isArray(f.steps)
    && f.steps.every((s) => typeof s === 'object' && s !== null && typeof (s as StepFeedback).id === 'string' && (s as StepFeedback).verdict in VERDICT_LABEL);
}
