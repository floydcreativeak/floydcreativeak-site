import { prompt } from './prompt';
import type { Answers } from '../../src/scripts/brief';

// The questionnaire's download file puts this line before the answers data.
const DATA_MARK = '--- Answers data, for Floyd Creative ---';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const answers = $<HTMLTextAreaElement>('answers');
const out = $<HTMLTextAreaElement>('prompt');
const status = $<HTMLElement>('status');
let business = '';

function parse(text: string): Answers {
  const at = text.indexOf(DATA_MARK);
  const body = at >= 0 ? text.slice(at + DATA_MARK.length) : text;
  return JSON.parse(body.slice(body.indexOf('{'), body.lastIndexOf('}') + 1));
}

function show(text: string, from: string) {
  try {
    const a = parse(text);
    business = String(a.business ?? '');
    out.value = prompt(a);
    status.textContent = `Prompt for ${business || 'an unnamed business'}, from ${from}.`;
  } catch {
    status.textContent = 'Couldn’t read those answers. Paste the whole "Answers (JSON)" part, from { to }.';
  }
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'client';

$('make').addEventListener('click', () => show(answers.value, 'the pasted answers'));
$<HTMLInputElement>('file').addEventListener('change', async (e) => {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (file) show(await file.text(), file.name);
});
$('copy').addEventListener('click', async () => {
  if (!out.value) return;
  await navigator.clipboard.writeText(out.value);
  status.textContent = 'Prompt copied.';
});
$('save').addEventListener('click', () => {
  if (!out.value) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([out.value], { type: 'text/markdown' }));
  a.download = `prompt-${slug(business)}.md`;
  a.click();
  URL.revokeObjectURL(a.href);
});
