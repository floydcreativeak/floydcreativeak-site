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
const themeToggle = document.getElementById('theme-toggle');
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

function currentTheme(): 'light' | 'dark' {
  const set = root.dataset.theme;
  if (set === 'light' || set === 'dark') return set;
  return systemDark.matches ? 'dark' : 'light';
}
function syncThemeUI() {
  const t = currentTheme();
  root.dataset.themeCurrent = t;
  themeToggle?.setAttribute('aria-label', t === 'dark' ? 'Switch to midnight sun (light mode)' : 'Switch to polar night (dark mode)');
}
themeToggle?.addEventListener('click', () => {
  const next = currentTheme() === 'dark' ? 'light' : 'dark';
  root.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch { /* storage unavailable */ }
  syncThemeUI();
});
systemDark.addEventListener('change', syncThemeUI);
syncThemeUI();

/* ---------------------------------------------------------------------------
   Mobile menu
   --------------------------------------------------------------------------- */
const navToggle = document.querySelector<HTMLButtonElement>('.nav__toggle');
const navList = document.getElementById('nav-list');
function setMenu(open: boolean) {
  navToggle?.setAttribute('aria-expanded', String(open));
  navList?.classList.toggle('is-open', open);
}
navToggle?.addEventListener('click', () => setMenu(navToggle.getAttribute('aria-expanded') !== 'true'));
navList?.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('a')) setMenu(false); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && navToggle?.getAttribute('aria-expanded') === 'true') { setMenu(false); navToggle.focus(); }
});
document.addEventListener('click', (e) => {
  if (navToggle?.getAttribute('aria-expanded') === 'true' && !(e.target as HTMLElement).closest('.nav')) setMenu(false);
});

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
