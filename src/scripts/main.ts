import * as SunCalc from 'suncalc';

const root = document.documentElement;
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/* ---------------------------------------------------------------------------
   Sketch to ink
   Sections marked [data-sketch] start in pencil and ink in once, when they
   scroll into view. With reduced motion they are shown finished right away.
   --------------------------------------------------------------------------- */
const sketchSections = Array.from(document.querySelectorAll<HTMLElement>('[data-sketch]'));
let showingSketch = false;

function ink(section: HTMLElement) {
  section.dataset.inked = 'true';
  if (!showingSketch) section.dataset.state = 'ink';
}

if (reducedMotion.matches || !('IntersectionObserver' in window)) {
  sketchSections.forEach(ink);
} else {
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          ink(entry.target as HTMLElement);
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.2, rootMargin: '0px 0px -10% 0px' },
  );
  sketchSections.forEach((s) => observer.observe(s));
}

const sketchToggle = document.getElementById('sketch-toggle');
const sketchLabel = sketchToggle?.querySelector('.tool__label');
sketchToggle?.addEventListener('click', () => {
  showingSketch = !showingSketch;
  sketchToggle.setAttribute('aria-pressed', String(showingSketch));
  if (sketchLabel) sketchLabel.textContent = showingSketch ? 'Show finished' : 'Show sketch';
  sketchSections.forEach((s) => {
    s.dataset.state = showingSketch ? 'sketch' : 'ink';
    if (!showingSketch) s.dataset.inked = 'true';
  });
});

/* ---------------------------------------------------------------------------
   Light / dark: Midnight sun and Polar night
   --------------------------------------------------------------------------- */
const themeToggles = document.querySelectorAll<HTMLElement>('[data-theme-toggle]');
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

function currentTheme(): 'light' | 'dark' {
  const set = root.dataset.theme;
  if (set === 'light' || set === 'dark') return set;
  return systemDark.matches ? 'dark' : 'light';
}
function syncThemeUI() {
  const t = currentTheme();
  root.dataset.themeCurrent = t;
  for (const b of themeToggles) {
    if (b.hasAttribute('data-theme-switch')) {
      // The switch in the side menu: "Dark mode", on or off.
      b.setAttribute('aria-checked', String(t === 'dark'));
      const sub = b.querySelector('[data-theme-sub]');
      if (sub) sub.textContent = t === 'dark' ? 'Polar night is on' : 'Midnight sun is on';
    } else {
      b.setAttribute('aria-label', t === 'dark' ? 'Switch to midnight sun (light mode)' : 'Switch to polar night (dark mode)');
    }
  }
}
for (const b of themeToggles) {
  b.addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch { /* storage unavailable */ }
    syncThemeUI();
  });
}
systemDark.addEventListener('change', syncThemeUI);
syncThemeUI();

/* ---------------------------------------------------------------------------
   Side menu (phones and small tablets)
   A <dialog>: it keeps focus inside, closes on Escape, and returns focus to
   the menu button. A tap on the dimmed page or a link also closes it.
   --------------------------------------------------------------------------- */
const drawer = document.getElementById('drawer') as HTMLDialogElement | null;
const menuOpen = document.querySelector<HTMLButtonElement>('[data-menu-open]');
if (drawer && menuOpen) {
  menuOpen.addEventListener('click', () => {
    drawer.showModal();
    menuOpen.setAttribute('aria-expanded', 'true');
  });
  drawer.addEventListener('close', () => menuOpen.setAttribute('aria-expanded', 'false'));
  drawer.querySelector('[data-menu-close]')?.addEventListener('click', () => drawer.close());
  drawer.addEventListener('click', (e) => {
    if (e.target === drawer) drawer.close();
    if ((e.target as HTMLElement).closest('a')) drawer.close();
  });
  // If the screen widens past the phone layout, put the menu away.
  window.matchMedia('(min-width: 60.01rem)').addEventListener('change', (e) => { if (e.matches) drawer.close(); });
}

/* ---------------------------------------------------------------------------
   Live Kenai daylight
   Sunrise and sunset are calculated in the browser for Kenai's coordinates.
   --------------------------------------------------------------------------- */
const KENAI = { lat: 60.5544, lon: -151.2583 };
const TZ = 'America/Anchorage';
const SKY = {
  night: '#22324A',
  twilight: '#6E7F9E',
  golden: '#C79A6E',
  day: '#8FB2CB',
};

const card = document.querySelector<HTMLElement>('[data-daylight]');
const timeFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
const zoneFmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, timeZoneName: 'short' });

const fmt = (d: Date) => timeFmt.format(d);
const zone = (d: Date) => zoneFmt.formatToParts(d).find((p) => p.type === 'timeZoneName')?.value ?? '';
function duration(ms: number) {
  const m = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(m / 60);
  const mm = m % 60;
  if (h === 0) return `${mm} min`;
  return mm === 0 ? `${h} hr` : `${h} hr ${mm} min`;
}
const valid = (d: Date | null | undefined): d is Date => !!d && !Number.isNaN(d.getTime());

function updateDaylight() {
  if (!card) return;
  const now = new Date();
  const today = SunCalc.getTimes(now, KENAI.lat, KENAI.lon);
  const tomorrow = SunCalc.getTimes(new Date(now.getTime() + 864e5), KENAI.lat, KENAI.lon);
  const yesterday = SunCalc.getTimes(new Date(now.getTime() - 864e5), KENAI.lat, KENAI.lon);
  const { sunrise, sunset, dawn, dusk, goldenHour, goldenHourEnd } = today;

  const set = (sel: string, text: string) => { const el = card.querySelector(sel); if (el) el.textContent = text; };

  if (!valid(sunrise) || !valid(sunset)) {
    set('[data-now]', `${fmt(now)} ${zone(now)} in Kenai.`);
    return;
  }

  set('[data-sunrise]', fmt(sunrise));
  set('[data-sunset]', fmt(sunset));
  set('[data-length]', duration(sunset.getTime() - sunrise.getTime()).replace(' min', 'm').replace(' hr', 'h'));

  const t = now.getTime();
  let phase: keyof typeof SKY;
  let phaseLabel: string;
  let line: string;
  const clock = `${fmt(now)} ${zone(now)} in Kenai`;

  if (t < sunrise.getTime()) {
    phase = valid(dawn) && t >= dawn.getTime() ? 'twilight' : 'night';
    phaseLabel = phase === 'night' ? 'Night' : 'Dawn';
    line = `${clock} · sunrise in ${duration(sunrise.getTime() - t)}`;
  } else if (t < sunset.getTime()) {
    const golden = (valid(goldenHourEnd) && t < goldenHourEnd.getTime()) || (valid(goldenHour) && t >= goldenHour.getTime());
    phase = golden ? 'golden' : 'day';
    phaseLabel = golden ? 'Low sun' : 'Daylight';
    line = `${clock} · sunset in ${duration(sunset.getTime() - t)}`;
  } else {
    phase = valid(dusk) && t < dusk.getTime() ? 'twilight' : 'night';
    phaseLabel = phase === 'night' ? 'Night' : 'Dusk';
    const next = valid(tomorrow.sunrise) ? tomorrow.sunrise : null;
    line = next ? `${clock} · sunrise in ${duration(next.getTime() - t)}` : clock;
  }

  set('[data-now]', line);
  set('[data-phase]', phaseLabel);
  root.style.setProperty('--sky', SKY[phase]);

  // Sun position along the arc: x 20 → 280, an ellipse with rx 130, ry 72, base y 86.
  const sun = card.querySelector<SVGCircleElement>('[data-sun]');
  if (!sun) return;
  let frac: number;
  let up = true;
  if (t >= sunrise.getTime() && t <= sunset.getTime()) {
    frac = (t - sunrise.getTime()) / (sunset.getTime() - sunrise.getTime());
  } else {
    up = false;
    const lastSet = t > sunset.getTime() ? sunset : yesterday.sunset;
    const nextRise = t > sunset.getTime() ? tomorrow.sunrise : sunrise;
    frac = valid(lastSet) && valid(nextRise) ? (t - lastSet.getTime()) / (nextRise.getTime() - lastSet.getTime()) : 0.5;
  }
  const angle = Math.PI * (1 - frac);
  const cx = 150 + 130 * Math.cos(angle);
  const cy = up ? 86 - 72 * Math.sin(angle) : 86 + 14 * Math.sin(angle);
  sun.setAttribute('cx', cx.toFixed(1));
  sun.setAttribute('cy', cy.toFixed(1));
  sun.classList.toggle('is-down', !up);
}

updateDaylight();
setInterval(updateDaylight, 60_000);

/* ==========================================================================
   Current Kenai weather
   The latest observation from the National Weather Service station at the
   Kenai airport (PAEN). Free, no key. Loaded only after the page has settled;
   if it fails, is slow or is stale, the line simply stays hidden.
   ========================================================================== */
const WX_URL = 'https://api.weather.gov/stations/PAEN/observations/latest';
const WX_CACHE = 'fc-wx';
const WX_FRESH = 10 * 60_000; // reuse a reading for 10 minutes
const WX_STALE = 3 * 3600_000; // ignore readings older than 3 hours

type Wx = { text: string; tempF: number | null; at: number };

const CLOUD_HI = 'M7 14h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 14z';
const ICONS: Record<string, string> = {
  clear: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  night: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  partly: 'M8 2.5v1.2M3.3 4.8l.9.9M2.5 9.5h1.2M10.5 6.4A3.2 3.2 0 0 0 5.2 10M9 20h8a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9.5 1.5A2.8 2.8 0 0 0 9 20z',
  cloud: 'M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 18z',
  rain: `${CLOUD_HI}M9 17l-1 3M13 17l-1 3M17 17l-1 3`,
  snow: `${CLOUD_HI}M9 18h.01M13 18h.01M17 18h.01M11 21h.01M15 21h.01`,
  storm: `${CLOUD_HI}M13 15.5l-2 3.5h3l-2 3.5`,
  fog: 'M4 9h16M6 13h12M4 17h16',
};

function wxKind(text: string): string {
  const t = text.toLowerCase();
  if (/thunder/.test(t)) return 'storm';
  if (/snow|flurr|sleet|ice|freezing|hail/.test(t)) return 'snow';
  if (/rain|drizzle|shower/.test(t)) return 'rain';
  if (/fog|mist|haze|smoke/.test(t)) return 'fog';
  if (/partly|few|scattered/.test(t)) return 'partly';
  if (/clear|fair|sunny/.test(t)) return card?.querySelector('[data-sun]')?.classList.contains('is-down') ? 'night' : 'clear';
  return 'cloud';
}

function showWx(wx: Wx) {
  const row = card?.querySelector<HTMLElement>('[data-wx]');
  if (!row || Date.now() - wx.at > WX_STALE) return;
  const text = wx.text ? wx.text.charAt(0).toUpperCase() + wx.text.slice(1).toLowerCase() : '';
  const temp = wx.tempF === null ? '' : `${Math.round(wx.tempF)}°F`;
  const line = [text, temp].filter(Boolean).join(' · ');
  if (!line) return;
  const d = ICONS[text ? wxKind(text) : 'cloud'];
  for (const g of row.querySelectorAll('[data-wx-pencil], [data-wx-ink]')) g.innerHTML = `<path d="${d}"></path>`;
  const out = row.querySelector('[data-wx-text]');
  if (out) out.textContent = line;
  row.hidden = false;
}

async function loadWx() {
  if (!card) return;
  try {
    const cached = JSON.parse(sessionStorage.getItem(WX_CACHE) ?? 'null') as (Wx & { got: number }) | null;
    if (cached && Date.now() - cached.got < WX_FRESH) return showWx(cached);
  } catch { /* ignore a bad cache */ }
  try {
    const res = await fetch(WX_URL, { headers: { Accept: 'application/geo+json' }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return;
    const p = (await res.json())?.properties;
    if (!p) return;
    const c = typeof p.temperature?.value === 'number' ? p.temperature.value : null;
    const wx: Wx = {
      text: typeof p.textDescription === 'string' ? p.textDescription.trim() : '',
      tempF: c === null ? null : c * 9 / 5 + 32,
      at: Date.parse(p.timestamp) || 0,
    };
    try { sessionStorage.setItem(WX_CACHE, JSON.stringify({ ...wx, got: Date.now() })); } catch { /* private mode */ }
    showWx(wx);
  } catch { /* offline, slow or blocked: leave it hidden */ }
}

const startWx = () => {
  const go = () => { loadWx(); setInterval(loadWx, 30 * 60_000); };
  'requestIdleCallback' in window ? requestIdleCallback(go, { timeout: 3000 }) : setTimeout(go, 1500);
};
document.readyState === 'complete' ? startWx() : addEventListener('load', startWx, { once: true });

/* ==========================================================================
   Work: branding image viewer
   The card links straight to the full image, so it still works without
   JavaScript; with it, the link opens a <dialog> instead.
   ========================================================================== */
for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-viewer]')) {
  const dialog = document.getElementById(link.dataset.viewer ?? '') as HTMLDialogElement | null;
  if (!dialog) continue;
  link.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    dialog.showModal();
  });
  dialog.querySelector('[data-viewer-close]')?.addEventListener('click', () => dialog.close());
  // A click on the dimmed backdrop (the dialog element itself) closes it.
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
}
