// Client questionnaire: one part at a time, saved in the browser as you go,
// sent to Liam through Web3Forms with a readable summary and a Claude Code prompt.
import { sections, isVisible, answerText, summary, prompt, type Answers } from './brief';

const STORE = 'fc-questionnaire-v1';
const form = document.getElementById('q-form') as HTMLFormElement;
const steps = Array.from(form.querySelectorAll<HTMLElement>('.q-step'));
const toc = document.querySelector<HTMLOListElement>('[data-toc]')!;
const tocButtons = Array.from(toc.querySelectorAll<HTMLButtonElement>('[data-goto]'));
const bar = document.querySelector<HTMLElement>('[data-progress-bar]')!;
const savedNote = document.querySelector<HTMLElement>('[data-saved]')!;
const review = form.querySelector<HTMLElement>('[data-review]')!;
const status = form.querySelector<HTMLElement>('[data-status]')!;
const REVIEW = sections.length + 1;
const DONE = sections.length + 2;
const key = form.dataset.key ?? '';
const captchaOn = form.dataset.captcha === 'true';
let current = 0;
// Time spent on the questionnaire, across visits. Bots finish in seconds.
const MIN_SECONDS = 60;
const sessionStart = Date.now();
let priorSeconds = 0;
const elapsed = () => priorSeconds + (Date.now() - sessionStart) / 1000;
let resumeStep = 0;

toc.hidden = false;

/* ---------- Reading and writing answers ---------- */
const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | RadioNodeList | null;

function readAnswers(): Answers {
  const a: Answers = {};
  for (const s of sections) {
    for (const q of s.questions) {
      if (q.type === 'list') {
        const rows = Array.from(form.querySelectorAll<HTMLElement>(`[data-q="${q.id}"] .q-list__row`)).map((row) =>
          Array.from(row.querySelectorAll<HTMLInputElement>('input')).map((i) => i.value),
        );
        if (rows.some((r) => r.some((c) => c.trim()))) a[q.id] = rows;
        continue;
      }
      if (q.type === 'checkbox') {
        const vals = Array.from(form.querySelectorAll<HTMLInputElement>(`input[name="${q.id}"]:checked`)).map((i) => i.value);
        if (vals.length) a[q.id] = vals;
      } else {
        const f = field(q.id);
        const v = f ? (f as HTMLInputElement).value : '';
        if (v) a[q.id] = v;
      }
      if (q.other) {
        const o = (field(`${q.id}__other`) as HTMLInputElement | null)?.value;
        if (o) a[`${q.id}__other`] = o;
      }
    }
  }
  return a;
}

function writeAnswers(a: Answers) {
  form.reset();
  for (const s of sections) {
    for (const q of s.questions) {
      const v = a[q.id];
      if (q.type === 'list') {
        const rows = (v as string[][]) || [];
        const wrap = form.querySelector<HTMLElement>(`[data-q="${q.id}"]`)!;
        while (wrap.querySelectorAll('.q-list__row').length < rows.length) addRow(wrap);
        wrap.querySelectorAll('.q-list__row').forEach((row, r) =>
          row.querySelectorAll('input').forEach((input, c) => (input.value = rows[r]?.[c] ?? '')),
        );
        continue;
      }
      if (q.type === 'checkbox' || q.type === 'radio' || q.type === 'scale') {
        const vals = Array.isArray(v) ? (v as string[]) : v ? [v as string] : [];
        form.querySelectorAll<HTMLInputElement>(`input[name="${q.id}"]`).forEach((i) => (i.checked = vals.includes(i.value)));
      } else {
        const f = field(q.id) as HTMLInputElement | null;
        if (f) f.value = (v as string) ?? '';
      }
      if (q.other) {
        const f = field(`${q.id}__other`) as HTMLInputElement | null;
        if (f) f.value = (a[`${q.id}__other`] as string) ?? '';
      }
    }
  }
  refresh();
}

function load(): { answers: Answers; step: number; seconds?: number } | null {
  try {
    const raw = localStorage.getItem(STORE);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

let saveTimer = 0;
function save() {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(STORE, JSON.stringify({ answers: readAnswers(), step: current, seconds: Math.round(elapsed()), savedAt: Date.now() }));
      savedNote.textContent = 'Saved on this device';
    } catch {
      savedNote.textContent = '';
    }
  }, 300);
}

/* ---------- Showing and hiding ---------- */
function refresh() {
  const a = readAnswers();
  for (const s of sections) {
    for (const q of s.questions) {
      const el = form.querySelector<HTMLElement>(`[data-q="${q.id}"]`);
      if (el && q.showIf) el.hidden = !isVisible(q, a);
      if (q.other) {
        const other = form.querySelector<HTMLElement>(`[data-other-for="${q.id}"]`);
        const vals = a[q.id];
        if (other) other.hidden = !(Array.isArray(vals) ? (vals as string[]).includes('Other') : vals === 'Other');
      }
    }
  }
  // Limit "pick up to N" questions.
  form.querySelectorAll<HTMLElement>('[data-max]').forEach((fs) => {
    const max = Number(fs.dataset.max);
    const boxes = Array.from(fs.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    const full = boxes.filter((b) => b.checked).length >= max;
    boxes.forEach((b) => (b.disabled = full && !b.checked));
  });
}

function addRow(wrap: HTMLElement) {
  const rows = wrap.querySelector<HTMLElement>('[data-rows]')!;
  const first = rows.querySelector<HTMLElement>('.q-list__row')!;
  const row = first.cloneNode(true) as HTMLElement;
  const n = rows.children.length;
  row.querySelectorAll<HTMLInputElement>('input').forEach((input, c) => {
    input.value = '';
    input.name = `${wrap.dataset.q}[${n}][${c}]`;
  });
  rows.append(row);
  return row;
}

/* ---------- Moving between parts ---------- */
function go(n: number, focus = true) {
  current = Math.max(0, Math.min(n, DONE));
  steps.forEach((s, i) => s.classList.toggle('is-current', i === current));
  tocButtons.forEach((b) => {
    const i = Number(b.dataset.goto);
    if (i === current) b.setAttribute('aria-current', 'step');
    else b.removeAttribute('aria-current');
  });
  bar.style.width = `${Math.min(100, (current / REVIEW) * 100)}%`;
  if (current === REVIEW) {
    renderReview();
    if (captchaOn) loadCaptcha();
  }
  if (focus) {
    const heading = steps[current].querySelector<HTMLElement>('.q-title, h1, h2');
    if (heading) {
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    }
    form.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  if (current !== DONE) save();
}

/** Checks required fields in a part. Returns the first problem field, if any. */
function validate(step: HTMLElement): HTMLElement | null {
  let first: HTMLElement | null = null;
  step.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('.q-input[required], .q-input[type="email"]').forEach((input) => {
    const wrap = input.closest('.q-q')!;
    wrap.querySelector('.q-error')?.remove();
    input.removeAttribute('aria-invalid');
    const empty = input.required && !input.value.trim();
    const bad = !empty && input.value && !input.checkValidity();
    if (!empty && !bad) return;
    input.setAttribute('aria-invalid', 'true');
    const msg = document.createElement('p');
    msg.className = 'q-error';
    msg.id = `${input.id}-error`;
    msg.textContent = empty ? 'This one is needed so I can get back to you.' : 'That doesn’t look like a complete email address.';
    input.after(msg);
    input.setAttribute('aria-describedby', [input.getAttribute('aria-describedby'), msg.id].filter(Boolean).join(' '));
    first ??= input;
  });
  return first;
}

form.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  if (t.closest('[data-next]')) {
    const bad = validate(steps[current]);
    if (bad) return bad.focus();
    go(current + 1);
  } else if (t.closest('[data-prev]')) {
    go(current - 1);
  } else if (t.closest('[data-add-row]')) {
    const row = addRow(t.closest<HTMLElement>('.q-list')!);
    row.querySelector('input')?.focus();
  } else if (t.closest('[data-restart]')) {
    if (!confirm('Clear all your answers and start over?')) return;
    try { localStorage.removeItem(STORE); } catch {}
    writeAnswers({});
    resumeStep = 0;
    steps[0].querySelector<HTMLElement>('[data-next]')!.textContent = 'Start';
    form.querySelector<HTMLElement>('[data-restart]')!.hidden = true;
    savedNote.textContent = '';
    go(0);
  } else if (t.closest('[data-download]')) {
    download();
  } else if (t.closest('[data-goto]')) {
    go(Number(t.closest<HTMLElement>('[data-goto]')!.dataset.goto));
  }
});
toc.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-goto]');
  if (b) go(Number(b.dataset.goto));
});
form.addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement;
  if (t.getAttribute('aria-invalid') && t.value.trim() && t.checkValidity()) {
    t.removeAttribute('aria-invalid');
    t.closest('.q-q')?.querySelector('.q-error')?.remove();
  }
  refresh();
  save();
});
form.addEventListener('change', () => { refresh(); save(); });
// Enter in a one-line field moves on rather than sending the form early.
form.addEventListener('keydown', (e) => {
  const t = e.target as HTMLElement;
  if (e.key === 'Enter' && t instanceof HTMLInputElement && t.type !== 'checkbox' && t.type !== 'radio' && current !== REVIEW) {
    e.preventDefault();
  }
});

/* ---------- Review ---------- */
function renderReview() {
  const a = readAnswers();
  review.replaceChildren();
  sections.forEach((s, i) => {
    const box = document.createElement('div');
    const h = document.createElement('h3');
    h.textContent = s.title;
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.dataset.goto = String(i + 1);
    edit.textContent = 'Edit';
    edit.setAttribute('aria-label', `Edit ${s.title}`);
    h.append(edit);
    box.append(h);
    const dl = document.createElement('dl');
    for (const q of s.questions) {
      if (!isVisible(q, a)) continue;
      const text = answerText(q, a);
      if (!text) continue;
      const row = document.createElement('div');
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = q.label;
      dd.textContent = text;
      row.append(dt, dd);
      dl.append(row);
    }
    if (dl.children.length) box.append(dl);
    else {
      const p = document.createElement('p');
      p.className = 'q-empty';
      p.textContent = 'Skipped';
      box.append(p);
    }
    review.append(box);
  });
}

/* ---------- Sending ---------- */
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'answers';
const DATA_MARK = '--- Answers data, for Floyd Creative ---';

function saveFile(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function download() {
  const a = readAnswers();
  saveFile(`floyd-creative-questionnaire-${slug(String(a.business ?? ''))}.txt`, `${summary(a)}\n${DATA_MARK}\n${JSON.stringify(a, null, 2)}\n`);
}

function showFallback(reason: string) {
  status.innerHTML = '';
  const p = document.createElement('p');
  p.innerHTML = `<strong>${reason}</strong> Your answers are still saved here. Download a copy and email it to <a href="mailto:liam@floydcreativeak.com">liam@floydcreativeak.com</a>, and I'll take it from there.`;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn btn--line';
  btn.dataset.download = '';
  btn.style.marginTop = '0.75rem';
  btn.textContent = 'Download your answers';
  status.append(p, btn);
}

/* ---------- hCaptcha (optional, switched on in Pages CMS) ----------
   Loaded only when someone reaches the review step. Uses the sitekey that
   Web3Forms gives free accounts. */
const HCAPTCHA_SITEKEY = '50b2fe65-b00b-4b9e-ad62-3ba471098be2';
type HCaptcha = { render(el: HTMLElement, o: object): string; getResponse(id?: string): string; reset(id?: string): void };
let captchaId: string | null = null;
let captchaLoading = false;
function loadCaptcha() {
  if (captchaLoading) return;
  captchaLoading = true;
  (window as any).fcCaptchaReady = () => {
    const box = form.querySelector<HTMLElement>('[data-captcha-box]');
    const t = document.documentElement.dataset.theme;
    const dark = t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
    if (box) captchaId = (window as any).hcaptcha.render(box, { sitekey: HCAPTCHA_SITEKEY, theme: dark ? 'dark' : 'light' });
  };
  const s = document.createElement('script');
  s.src = 'https://js.hcaptcha.com/1/api.js?render=explicit&onload=fcCaptchaReady&recaptchacompat=off';
  s.async = true;
  s.onerror = () => { captchaLoading = false; };
  document.head.append(s);
}
const hc = () => (window as any).hcaptcha as HCaptcha | undefined;

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  // Only the Send button on the review step sends.
  if (current !== REVIEW) return;
  const first = validate(steps[1]);
  if (first) {
    go(1);
    first.focus();
    return;
  }
  const a = readAnswers();
  if (!key) return showFallback('Sending isn’t set up yet.');
  if (elapsed() < MIN_SECONDS) {
    status.textContent = 'Please take a moment to look over your answers, then send again.';
    return;
  }
  let token = '';
  if (captchaOn) {
    token = captchaId !== null ? hc()?.getResponse(captchaId) ?? '' : '';
    if (!token) {
      status.textContent = captchaId === null
        ? 'The confirmation box didn’t load. Check your connection and reload the page. Your answers are saved.'
        : 'Please complete the confirmation box above, then send again.';
      return;
    }
  }
  const send = form.querySelector<HTMLButtonElement>('[data-send]')!;
  send.disabled = true;
  status.textContent = 'Sending…';
  try {
    const res = await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        access_key: key,
        subject: `New website questionnaire: ${a.business}`,
        from_name: 'Floyd Creative questionnaire',
        name: a.name,
        email: a.email,
        botcheck: (form.elements.namedItem('botcheck') as HTMLInputElement).checked,
        Summary: summary(a),
        'Claude Code prompt': prompt(a),
        'Answers (JSON)': JSON.stringify(a),
        ...(token ? { 'h-captcha-response': token } : {}),
      }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || out.success === false) throw new Error(out.message || res.statusText);
    status.textContent = '';
    try { localStorage.setItem(STORE, JSON.stringify({ answers: a, step: DONE, sentAt: Date.now() })); } catch {}
    go(DONE);
  } catch {
    if (captchaId !== null) hc()?.reset(captchaId);
    showFallback('Something went wrong sending your answers.');
  } finally {
    send.disabled = false;
  }
});

/* ---------- Start ---------- */
const saved = load();
priorSeconds = Number(saved?.seconds) || 0;
if (saved?.answers && Object.keys(saved.answers).length) {
  writeAnswers(saved.answers);
  form.querySelector<HTMLElement>('[data-restart]')!.hidden = false;
  steps[0].querySelector<HTMLElement>('[data-next]')!.textContent = 'Pick up where you left off';
  savedNote.textContent = 'Saved on this device';
}
refresh();
go(0, false);
// "Pick up where you left off" jumps to the part they were on.
if (saved && saved.step > 0 && saved.step < DONE) resumeStep = saved.step;
steps[0].querySelector<HTMLElement>('[data-next]')!.addEventListener('click', (e) => {
  if (!resumeStep) return;
  e.stopImmediatePropagation();
  const n = resumeStep;
  resumeStep = 0;
  go(n);
});

/* ---------- Builder mode (for Liam): /start/#builder ---------- */
const builder = document.querySelector<HTMLElement>('[data-builder]')!;
const out = document.getElementById('builder-prompt') as HTMLTextAreaElement;
const pasted = document.getElementById('builder-json') as HTMLTextAreaElement;
const bStatus = document.querySelector<HTMLElement>('[data-builder-status]')!;
let builderAnswers: Answers | null = null;

function parseAnswers(text: string): Answers {
  const at = text.indexOf(DATA_MARK);
  const body = at >= 0 ? text.slice(at + DATA_MARK.length) : text;
  return JSON.parse(body.slice(body.indexOf('{'), body.lastIndexOf('}') + 1));
}
function showPrompt(a: Answers, from: string) {
  builderAnswers = a;
  out.value = prompt(a);
  bStatus.textContent = `Showing the prompt for ${a.business || 'unnamed business'}, from ${from}.`;
}
function openBuilder() {
  if (location.hash !== '#builder') return;
  builder.hidden = false;
  if (!builderAnswers) showPrompt(readAnswers(), 'the answers saved in this browser');
}
window.addEventListener('hashchange', openBuilder);
openBuilder();

builder.addEventListener('click', async (e) => {
  const t = e.target as HTMLElement;
  try {
    if (t.closest('[data-builder-load]')) showPrompt(parseAnswers(pasted.value), 'the pasted answers');
    if (t.closest('[data-builder-edit]') && builderAnswers) {
      if (!confirm('This replaces the answers saved in this browser. Continue?')) return;
      writeAnswers(builderAnswers);
      save();
      go(1);
    }
    if (t.closest('[data-copy]')) {
      await navigator.clipboard.writeText(out.value);
      bStatus.textContent = 'Prompt copied.';
    }
    if (t.closest('[data-builder-save]')) saveFile(`prompt-${slug(String(builderAnswers?.business ?? ''))}.md`, out.value);
  } catch (err) {
    bStatus.textContent = `Couldn’t read those answers. Paste the whole "Answers (JSON)" part, starting with { and ending with }.`;
  }
});
builder.querySelector<HTMLInputElement>('[data-builder-file]')!.addEventListener('change', async (e) => {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  try { showPrompt(parseAnswers(await file.text()), file.name); }
  catch { bStatus.textContent = 'Couldn’t read that file.'; }
});
