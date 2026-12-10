// Sends [data-contact-form] forms to Web3Forms with fetch, with spam checks.
// See ContactForm.astro for how the pieces fit.

const ENDPOINT = 'https://api.web3forms.com/submit';
// Web3Forms' own hCaptcha site key: the free plan uses theirs, not the client's.
const HCAPTCHA_SITEKEY = '50b2fe65-b00b-4b9e-ad62-3ba471098be2';
// A person can't fill in a contact form this fast; most bots do.
const MIN_SECONDS = 5;

type HCaptcha = { render: (el: HTMLElement, o: object) => string; getResponse: (id: string) => string; reset: (id: string) => void };
const hc = () => (window as unknown as { hcaptcha?: HCaptcha }).hcaptcha;

let captchaLoading = false;
function loadCaptcha(onReady: () => void) {
  if (hc()) return onReady();
  if (captchaLoading) return;
  captchaLoading = true;
  (window as unknown as Record<string, unknown>).cfCaptchaReady = onReady;
  const s = document.createElement('script');
  s.src = 'https://js.hcaptcha.com/1/api.js?render=explicit&onload=cfCaptchaReady&recaptchacompat=off';
  s.async = true;
  s.onerror = () => { captchaLoading = false; };
  document.head.append(s);
}

const MESSAGES = {
  missing: 'Please fill in the highlighted fields.',
  fast: 'That was quick! Please check your message, then send it again.',
  captcha: 'Please tick the box to confirm you’re a person.',
  sending: 'Sending…',
  sent: 'Thanks, your message is on its way. We’ll get back to you soon.',
  failed: 'Sorry, that didn’t go through. Please try again, or email us directly.',
  noKey: 'This form isn’t connected yet. Please email us directly.',
};

export function initContactForms() {
  document.querySelectorAll<HTMLFormElement>('form[data-contact-form]').forEach((form) => {
    if (form.dataset.ready) return;
    form.dataset.ready = 'true';
    const started = Date.now();
    const status = form.querySelector<HTMLElement>('[data-status]')!;
    const captchaOn = form.dataset.captcha === 'true';
    let captchaId: string | null = null;

    // Load hCaptcha only once someone starts filling in the form.
    if (captchaOn) {
      form.addEventListener('focusin', () => loadCaptcha(() => {
        const box = form.querySelector<HTMLElement>('[data-captcha-box]');
        if (box && captchaId === null) captchaId = hc()!.render(box, { sitekey: HCAPTCHA_SITEKEY });
      }), { once: true });
    }

    form.addEventListener('input', (e) => {
      const el = e.target as HTMLElement;
      if (el.getAttribute('aria-invalid')) el.removeAttribute('aria-invalid');
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const say = (m: string) => { status.textContent = m; };

      const invalid = [...form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea, select')]
        .filter((el) => el.name !== 'botcheck' && !el.checkValidity());
      form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
      if (invalid.length) {
        invalid.forEach((el) => el.setAttribute('aria-invalid', 'true'));
        invalid[0].focus();
        return say(MESSAGES.missing);
      }
      if (!form.dataset.key) return say(MESSAGES.noKey);
      if ((Date.now() - started) / 1000 < MIN_SECONDS) return say(MESSAGES.fast);

      const data = Object.fromEntries(new FormData(form)) as Record<string, string | boolean>;
      if ((form.elements.namedItem('botcheck') as HTMLInputElement).checked) return say(MESSAGES.sent); // quietly drop bots
      delete data.botcheck;
      if (captchaOn) {
        const token = captchaId !== null ? hc()?.getResponse(captchaId) ?? '' : '';
        if (!token) return say(MESSAGES.captcha);
        data['h-captcha-response'] = token;
      }

      const button = form.querySelector<HTMLButtonElement>('button[type="submit"]');
      if (button) button.disabled = true;
      say(MESSAGES.sending);
      try {
        const res = await fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            ...data,
            access_key: form.dataset.key,
            subject: form.dataset.subject,
            from_name: document.title,
            botcheck: false,
          }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || json.success === false) throw new Error(json.message || res.statusText);
        form.reset();
        say(MESSAGES.sent);
      } catch {
        say(MESSAGES.failed);
      } finally {
        if (button) button.disabled = false;
        if (captchaId !== null) hc()?.reset(captchaId);
      }
    });
  });
}
