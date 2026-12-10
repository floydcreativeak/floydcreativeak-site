// Turns questionnaire answers into a readable summary (for the client and for
// Liam). The Claude Code prompt lives in tools/builder, off the public site.
import schema from '../data/questionnaire.json';

export type Answer = string | string[] | string[][];
export type Answers = Record<string, Answer>;

type Option = string | { label: string; help?: string };
export interface Question {
  id: string;
  type: string;
  label: string;
  help?: string;
  required?: boolean;
  options?: Option[];
  other?: boolean;
  max?: number;
  fields?: string[];
  left?: string;
  right?: string;
  showIf?: { id: string; in: string[] };
}
export interface Section { id: string; title: string; intro?: string; questions: Question[] }

export const sections = schema.sections as Section[];
export const optionLabel = (o: Option) => (typeof o === 'string' ? o : o.label);
export const byId = new Map(sections.flatMap((s) => s.questions.map((q) => [q.id, q] as const)));

export function isVisible(q: Question, a: Answers): boolean {
  if (!q.showIf) return true;
  const parent = byId.get(q.showIf.id);
  if (parent && !isVisible(parent, a)) return false;
  const v = a[q.showIf.id];
  const vals = Array.isArray(v) ? (v as string[]) : v ? [v] : [];
  return vals.some((x) => q.showIf!.in.includes(x));
}

/** The answer as plain text, or '' if unanswered. */
export function answerText(q: Question, a: Answers): string {
  const v = a[q.id];
  const other = (a[`${q.id}__other`] as string | undefined)?.trim();
  const withOther = (x: string) => (x === 'Other' && other ? `Other: ${other}` : x);
  if (q.type === 'list') {
    const rows = ((v as string[][]) || []).filter((r) => r.some((c) => c?.trim()));
    return rows.map((r) => r.map((c) => c.trim()).filter(Boolean).join(' · ')).join('\n');
  }
  if (q.type === 'scale') return v ? scaleText(q, Number(v)) : '';
  if (Array.isArray(v)) return (v as string[]).map(withOther).join(', ');
  return v ? withOther(String(v).trim()) : '';
}

function scaleText(q: Question, n: number): string {
  const l = q.left ?? '', r = q.right ?? '';
  return ['', `Strongly ${l.toLowerCase()}`, `Leans ${l.toLowerCase()}`, 'Right in between', `Leans ${r.toLowerCase()}`, `Strongly ${r.toLowerCase()}`][n] + ` (${n} of 5, ${l} to ${r})`;
}

export const has = (a: Answers, id: string, val: string) => {
  const v = a[id];
  return Array.isArray(v) ? (v as string[]).includes(val) : v === val;
};

/** Readable summary of every answered question, grouped by section. */
export function summary(a: Answers): string {
  const out: string[] = [];
  out.push(`${schema.title}`);
  out.push(`${a.business || 'Unnamed business'}, from ${a.name || 'unknown'}`);
  out.push('');
  for (const s of sections) {
    const lines: string[] = [];
    for (const q of s.questions) {
      if (!isVisible(q, a)) continue;
      const t = answerText(q, a);
      if (!t) continue;
      lines.push(t.includes('\n') ? `${q.label}:\n${indent(t)}` : `${q.label}: ${t}`);
    }
    if (!lines.length) continue;
    out.push(s.title.toUpperCase());
    out.push(...lines);
    out.push('');
  }
  return out.join('\n').trim() + '\n';
}

export const indent = (t: string) => t.split('\n').map((l) => `  ${l}`).join('\n');

