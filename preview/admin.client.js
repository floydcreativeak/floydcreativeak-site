{
  const $ = (id) => document.getElementById(id);
  const store = { get: (k) => { try { return sessionStorage.getItem(k) || localStorage.getItem(k); } catch { return null; } } };
  let key = store.get('preview-admin-key');
  let lastSends = [];
  let canEmail = false;
  let shown = null; // { reviewer, url } for the link on screen
  $('site').textContent = location.host;

  async function api(method, path, body) {
    const res = await fetch(path, {
      method,
      headers: { Authorization: `Bearer ${key}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 401) throw Object.assign(new Error('That admin key did not work.'), { auth: true });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(ERRORS[data.error] || `Something went wrong (${res.status}).`);
    return data;
  }

  const ERRORS = {
    name_required: 'Add a name first.',
    no_email: 'This reviewer has no email address. Copy the link instead.',
    email_not_set_up: 'Email sending is not set up yet.',
    bad_link: 'That link is no longer active. Use New link.',
    send_failed: 'The email did not go through. Copy the link instead.',
  };

  function el(tag, props = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) if (k === 'text') n.textContent = v; else if (k === 'cls') n.className = v; else n.setAttribute(k, v);
    for (const c of kids) n.append(c);
    return n;
  }

  const when = (iso) => new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

  function showLink(reviewer, url) {
    $('newwho').textContent = `Link for ${reviewer.name}`;
    $('newurl').textContent = url;
    const first = reviewer.name.split(' ')[0];
    const body = `Hi ${first},\n\nYour website preview is ready. This link is just for you, no login needed:\n\n${url}\n\nTap Review in the bottom corner, then drop a pin, circle something or draw on the page and type what you'd change. Press Send feedback when you're done.\n\nThanks,\nLiam`;
    shown = { reviewer, url };
    $('mailmsg').hidden = true;
    $('mail').textContent = canEmail && reviewer.email ? `Email it to ${reviewer.email}` : 'Email it';
    $('mail').href = `mailto:${encodeURIComponent(reviewer.email || '')}?subject=${encodeURIComponent('Your website preview')}&body=${encodeURIComponent(body)}`;
    $('mail').hidden = false;
    $('newlink').hidden = false;
    $('copy').textContent = 'Copy link';
    $('newlink').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  async function loadPeople() {
    const data = await api('GET', '/review/admin/reviewers');
    const { reviewers } = data;
    canEmail = Boolean(data.canEmail);
    reviewers.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    $('people').replaceChildren(...reviewers.map((r) => {
      const status = r.revokedAt ? el('span', { cls: 'tag off', text: 'No access' }) : el('span', { cls: 'tag ok', text: 'Has access' });
      const again = el('button', { type: 'button', cls: 'ghost', text: 'New link' });
      again.onclick = async () => { if (!confirmStep(again)) return; const d = await api('POST', `/review/admin/reviewers/${r.id}/reissue`); showLink(d.reviewer, d.inviteUrl); loadPeople(); };
      const kids = [again];
      if (!r.revokedAt) {
        const cut = el('button', { type: 'button', cls: 'danger', text: 'Remove access' });
        cut.onclick = async () => { if (!confirmStep(cut)) return; await api('POST', `/review/admin/reviewers/${r.id}/revoke`); loadPeople(); };
        kids.push(cut);
      }
      return el('li', {}, [
        el('div', { cls: 'who' }, [el('b', { text: r.name }), el('span', { text: r.email || 'No email' })]),
        el('div', { cls: 'actions' }, [status, ...kids]),
      ]);
    }));
    $('nopeople').hidden = reviewers.length > 0;
  }

  // Two taps for anything that changes access, without a browser dialog.
  function confirmStep(btn) {
    if (btn.dataset.armed) return true;
    const label = btn.textContent;
    btn.dataset.armed = '1';
    btn.textContent = 'Tap again to confirm';
    setTimeout(() => { delete btn.dataset.armed; btn.textContent = label; }, 4000);
    return false;
  }

  const KIND = { pen: 'Drawing', shape: 'Box or circle', pin: 'Pin', highlight: 'Highlighted text', block: 'Section note', note: 'Note' };

  async function loadSends() {
    const { sends } = await api('GET', '/review/feedback');
    lastSends = sends;
    const list = [...sends].reverse();
    $('sends').replaceChildren(...list.map((s) => {
      const d = s.data || {};
      const who = d.sentBy || {};
      const page = String(d.page || '').replace(/^[^:]*:/, '') || '/';
      return el('div', { cls: 'send' }, [
        el('h3', { text: `${who.name || 'Unknown'}${who.verified ? '' : ' (shared password)'}` }),
        el('div', { cls: 'kind', text: `${when(d.receivedAt || s.id.slice(0, 24))} · page ${page} · ${s.count} comment${s.count === 1 ? '' : 's'}` }),
        el('ol', {}, (d.comments || []).map((c) => el('li', {}, [
          el('span', { cls: 'kind', text: `${KIND[c.type] || c.type}: ` }),
          document.createTextNode(c.text || '(no text)'),
          ...(c.replies?.length ? [el('div', { cls: 'kind', text: `${c.replies.length} repl${c.replies.length === 1 ? 'y' : 'ies'}` })] : []),
        ]))),
      ]);
    }));
    $('nosends').hidden = sends.length > 0;
  }

  async function start() {
    try {
      await Promise.all([loadPeople(), loadSends()]);
      $('signin').hidden = true;
      $('app').hidden = false;
    } catch (e) {
      if (e.auth) signOut(e.message); else { $('keymsg').textContent = e.message; $('keymsg').hidden = false; }
    }
  }

  function signOut(message) {
    key = null;
    try { sessionStorage.removeItem('preview-admin-key'); localStorage.removeItem('preview-admin-key'); } catch {}
    $('app').hidden = true;
    $('signin').hidden = false;
    $('keymsg').hidden = !message;
    $('keymsg').textContent = message || '';
  }

  $('keyform').onsubmit = (e) => {
    e.preventDefault();
    key = $('key').value.trim();
    try { ($('remember').checked ? localStorage : sessionStorage).setItem('preview-admin-key', key); } catch {}
    $('key').value = '';
    start();
  };
  $('signout').onclick = (e) => { e.preventDefault(); signOut(); };
  $('addform').onsubmit = async (e) => {
    e.preventDefault();
    $('addmsg').hidden = true;
    try {
      const d = await api('POST', '/review/admin/reviewers', { name: $('name').value, email: $('email').value });
      $('name').value = ''; $('email').value = '';
      showLink(d.reviewer, d.inviteUrl);
      loadPeople();
    } catch (err) { $('addmsg').textContent = err.message; $('addmsg').hidden = false; }
  };
  $('copy').onclick = async () => {
    try { await navigator.clipboard.writeText($('newurl').textContent); $('copy').textContent = 'Copied'; }
    catch { $('copy').textContent = 'Select and copy it above'; }
  };
  // Opens the preview as you, with every reviewer's comments shown in place.
  $('viewall').onclick = async () => {
    const res = await fetch('/review/admin/view', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, redirect: 'manual', credentials: 'same-origin' });
    if (res.status === 401) return signOut('That admin key did not work.');
    location.href = '/';
  };
  // A file the review toolbar's Import button accepts (all pages, all reviewers).
  $('download').onclick = async () => {
    const data = await api('GET', '/review/admin/export');
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = el('a', { href: URL.createObjectURL(blob), download: `review-feedback-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.append(a); a.click(); a.remove();
  };

  // With Resend set up, send the invite straight from here; otherwise open the mail app.
  $('mail').onclick = async (e) => {
    if (!canEmail || !shown?.reviewer.email) return;
    e.preventDefault();
    const btn = $('mail');
    if (btn.dataset.busy) return;
    btn.dataset.busy = '1';
    btn.textContent = 'Sending...';
    try {
      const d = await api('POST', `/review/admin/reviewers/${shown.reviewer.id}/email`, { inviteUrl: shown.url });
      btn.textContent = 'Sent';
      $('mailmsg').textContent = `Emailed to ${d.to}.`;
    } catch (err) {
      btn.textContent = 'Email it';
      $('mailmsg').textContent = err.message;
    } finally {
      delete btn.dataset.busy;
      $('mailmsg').hidden = false;
    }
  };

  if (key) start();
}
