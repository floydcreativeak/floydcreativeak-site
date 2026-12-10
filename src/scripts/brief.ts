// Turns questionnaire answers into a readable summary (for the client and for
// Liam) and a Claude Code prompt (for Liam only).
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
const byId = new Map(sections.flatMap((s) => s.questions.map((q) => [q.id, q] as const)));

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

const has = (a: Answers, id: string, val: string) => {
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

const indent = (t: string) => t.split('\n').map((l) => `  ${l}`).join('\n');

/** Questions that matter for the build and were skipped or answered "Not sure". */
function openQuestions(a: Answers): string[] {
  const important = ['oneLiner', 'offerings', 'purpose', 'actions', 'layout', 'pages', 'features', 'logo', 'words', 'writer', 'photos', 'hasDomain', 'changes', 'launch', 'budget', 'idealCustomer', 'searchTerms', 'serviceArea', 'hours'];
  const out: string[] = [];
  for (const id of important) {
    const q = byId.get(id);
    if (!q || !isVisible(q, a)) continue;
    const t = answerText(q, a);
    if (!t) out.push(`${q.label} (not answered)`);
    else if (/^(Not sure|Help me decide)/.test(t)) out.push(`${q.label} (client said: ${t})`);
  }
  return out;
}

const line = (label: string, text: string) => (text ? `- ${label}: ${text.includes('\n') ? '\n' + indent(text) : text}` : '');
const block = (title: string, lines: string[]) => {
  const body = lines.filter(Boolean);
  return body.length ? `## ${title}\n\n${body.join('\n')}\n` : '';
};
const q = (id: string) => byId.get(id)!;

/** The Claude Code prompt Liam pastes into a new project. */
export function prompt(a: Answers): string {
  const t = (id: string) => (isVisible(q(id), a) ? answerText(q(id), a) : '');
  const biz = (a.business as string) || 'the client';
  const notes: string[] = [];

  // Planning notes Claude should act on, derived from the answers.
  if (has(a, 'layout', 'A single page')) notes.push('The client wants a single scrolling page. Use in-page sections with a sticky menu that jumps to each one.');
  if (has(a, 'layout', 'Several pages')) notes.push('The client wants several pages. Propose a sitemap with one page per main service where it helps search.');
  if (has(a, 'layout', 'Help me decide') || !t('layout')) notes.push('Page structure is undecided. Recommend single page or multi-page from the number of services, the search terms and the growth plans, and explain why in two or three sentences.');
  if (has(a, 'features', 'Customer accounts or a members-only area')) notes.push('The client asked for customer accounts. That needs a backend, which the usual static setup does not have. Do not build it yet: list two or three options (a hosted service, a third-party portal, or a server) with rough running costs, for Liam to discuss with the client.');
  if (has(a, 'features', 'Online store')) notes.push('The client wants to sell online. Prefer a hosted checkout that fits a static site (Square Online checkout links, Stripe Payment Links, Shopify Buy Button, or whatever they already use) over building a cart.');
  if (has(a, 'features', 'Online booking or scheduling')) notes.push('Booking should embed or link to a booking service, ideally the one the client already uses (see existing tools).');
  if (['Contact form', 'Quote or estimate request form', 'Job applications', 'Newsletter sign-up'].some((f) => has(a, 'features', f))) notes.push('Forms need a static-friendly form service (for example Web3Forms or Formspree). Leave the key as a clearly marked placeholder.');
  if (has(a, 'analytics', 'Yes, simple visitor counts')) notes.push('Use cookie-free analytics (for example Plausible, Fathom, or Cloudflare Web Analytics). No cookie banner.');
  if (has(a, 'analytics', 'Yes, detailed (Google Analytics)')) notes.push('The client asked for Google Analytics. Add it behind a simple consent notice.');
  const sens = (a.sensitive as string[]) || [];
  if (sens.some((x) => /Health|Financial|children/.test(x))) notes.push(`The site may collect sensitive information (${sens.join(', ')}). Do not send it through an ordinary form service without flagging it to Liam first.`);
  if (has(a, 'logo', 'No') || has(a, 'brandingService', 'Yes')) notes.push('The client has no finished logo, or wants branding help. Use a simple wordmark placeholder that is easy to swap out.');
  if (has(a, 'writer', "I'd like help writing it")) notes.push("Draft the page copy from the brief, in plain, direct language. Mark anything you had to guess with [CONFIRM: ...] so Liam can check it with the client.");
  if (has(a, 'comfort', "I'd rather not touch it") || has(a, 'changes', "Nothing, I'd rather you handle it")) notes.push('The client does not want to edit the site. Keep the Pages CMS config small, for Liam to use.');

  const editable = ((a.changes as string[]) || []).filter((x) => !x.startsWith('Nothing'));

  const parts = [
    `# Build a website for ${biz}`,
    '',
    `You're building a small business website for a Floyd Creative client. Floyd Creative is Liam Floyd, a designer in Kenai, Alaska. The brief below comes from the client's own answers to a questionnaire. Treat it as requirements and taste, not finished copy. Never invent facts such as prices, hours, credentials, years in business or testimonials. Where something is missing, use a clearly marked placeholder like [CLIENT: hours].`,
    '',
    `## How Floyd Creative builds sites`,
    '',
    `- A static site built with Astro, deployed to GitHub Pages with a GitHub Actions workflow. No server and no database.`,
    `- Pages CMS (a .pages.yml file at the repo root) for the content the client updates. Each editable thing is a field in a content collection or a JSON data file. Layout and design are not editable.`,
    `- Fast and light: mobile-first, self-hosted and subset fonts, images through astro:assets, as little JavaScript as possible, no third-party scripts unless the brief asks for them. Aim for 95+ on every Lighthouse category.`,
    `- Accessible to WCAG 2.2 AA: semantic HTML, real headings, enough color contrast, full keyboard use, alt text, and respect for reduced motion.`,
    `- Local search basics: a unique title and description per page, LocalBusiness JSON-LD with the name, address and phone written exactly as on the Google Business Profile, a sitemap, and Open Graph tags.`,
    `- The client owns the domain, the repository and every file.`,
    '',
    block('The business', [
      line('Name', t('business')),
      line('Client contact', [t('name'), t('role')].filter(Boolean).join(', ')),
      line('What they do', t('oneLiner')),
      line('Products and services', t('offerings')),
      line('How customers do business with them', t('bizType')),
      line('Address', t('address')),
      line('Service area', t('serviceArea')),
      line('Hours', t('hours')),
      line('Seasonality', [t('seasonal'), t('seasonalDetail')].filter(Boolean).join('. ')),
      line('Years in business', t('years')),
      line('Story', t('story')),
      line('What sets them apart', t('different')),
      line('Competitors', t('competitors')),
      line('Credentials to show', t('credentials')),
    ]),
    block('Audience', [
      line('Ideal customer', t('idealCustomer')),
      line('Locals or visitors', t('locals')),
      line('Ages', t('ages')),
      line('How customers find them now', t('findYou')),
      line('Questions customers ask (use for an FAQ)', t('customerQuestions')),
      line('What makes customers hesitate (address it in the copy)', t('hesitation')),
      line('Devices', t('devices')),
      line('Special needs', t('a11y')),
      line('Languages', t('languages')),
    ]),
    block('Goals', [
      line('Why now', t('why')),
      line('Main job of the site', t('purpose')),
      line('Actions visitors should take (make these the primary calls to action)', t('actions')),
      line('What success looks like', t('success')),
      line("What isn't working now", t('notWorking')),
    ]),
    block('Current presence', [
      line('Current site', [t('siteUrl'), t('siteBuilt')].filter(Boolean).join(', built with ')),
      line('Likes about it', t('siteLikes')),
      line('Dislikes', t('siteDislikes')),
      line('Reuse its content', t('siteKeep')),
      line('Domain', [t('domain') || t('hasDomain'), t('domainWhere'), t('domainLogin') && `client can log in: ${t('domainLogin')}`].filter(Boolean).join(', ')),
      line('Domain ideas', t('domainIdeas')),
      line('Email', [t('emailNow'), t('emailWant')].filter(Boolean).join('. Wants: ')),
      line('Google Business Profile', t('gbp')),
      line('Social and listings', t('social')),
      line('Tools they already use', t('tools')),
    ]),
    block('Structure', [
      line('Single or multi-page', t('layout')),
      line('Pages or sections wanted', t('pages')),
      line('Number of services or products', t('serviceCount')),
      line('Growth plans', t('growth')),
    ]),
    block('Features', [
      line('Needed', t('features')),
      line('Booking', t('bookingDetail')),
      line('Store size', t('storeSize')),
      line('Selling details', t('storeDetail')),
      line('Form fields', t('formsDetail')),
      line('Other', t('featuresOther')),
    ]),
    block('Brand', [
      line('Logo', t('logo')),
      line('Logo files', t('logoFiles')),
      line('Brand colors', t('brandColors')),
      line('Style guide', t('brandGuide')),
      line('Wants branding help', t('brandingService')),
    ]),
    block('Look and feel', [
      line('Words', t('words')),
      line('Classic or modern', t('sClassic')),
      line('Playful or serious', t('sPlayful')),
      line('Simple or detailed', t('sMinimal')),
      line('Rugged or refined', t('sRugged')),
      line('Local or established', t('sLocal')),
      line('Quiet or loud', t('sQuiet')),
      line('Light or dark', t('brightness')),
      line('Colors to use', t('colorsLike')),
      line('Colors to avoid', t('colorsAvoid')),
      line('Lettering', t('type')),
      line('Imagery', t('imagery')),
      line('Motion', t('motion')),
      line('Sites they like (visit these and note what to borrow)', t('sitesLike')),
      line("Sites they don't like (avoid these traits)", t('sitesDislike')),
      line('Off-limits', t('offLimits')),
    ]),
    block('Content', [
      line('Who writes the copy', t('writer')),
      line('Existing material', t('existingText')),
      line('Tone', t('tone')),
      line('The one thing every visitor should know', t('mustSay')),
      line('Photos', t('photos')),
      line('Video', t('video')),
      line('Testimonials', t('testimonials')),
      line('Policies needed', t('legalPages')),
      line('Shared folder', t('contentLink')),
      line('Content ready', t('contentReady')),
    ]),
    block('Editing after launch (Pages CMS)', [
      line('Client will update', editable.join(', ')),
      line('How often', t('changeFreq')),
      line('Who edits', t('editor')),
      line('Comfort with technology', t('comfort')),
      line('GitHub account', t('github')),
      line('Wants Liam to handle updates', t('maintenance')),
      editable.length ? '- Make each of the items above a Pages CMS field with a plain label and a one-line description, so a non-technical person can edit it safely.' : '',
    ]),
    block('Search', [
      line('Searches customers would type (use for page titles, headings and copy)', t('searchTerms')),
      line('Review sites', t('reviewSites')),
      line('Analytics', t('analytics')),
    ]),
    block('Requirements', [
      line('Data collected', t('sensitive')),
      line('Industry rules', t('regulated')),
      line('Account ownership', t('accounts')),
      line('Launch date', t('launch')),
      line('Hard deadline', t('deadline')),
      line('Budget for the build', t('budget')),
      line('Open to a phased launch', t('phases')),
    ]),
    block('Anything else', [line('Worries', t('worries')), line('Other notes', t('extra'))]),
    notes.length ? `## Planning notes\n\n${notes.map((n) => `- ${n}`).join('\n')}\n` : '',
    (() => { const o = openQuestions(a); return o.length ? `## Open questions\n\nThese were skipped or left undecided. Don't guess: list them back to Liam with a recommendation for each.\n\n${o.map((x) => `- ${x}`).join('\n')}\n` : ''; })(),
    `## What to do`,
    '',
    `1. Read the brief. Reply with a short plan before writing any code: the sitemap, a design direction (palette with hex values, typefaces, layout approach and one sentence on why it fits the look-and-feel answers), the Pages CMS fields, your assumptions, and the open questions. Wait for Liam to approve it.`,
    `2. Scaffold the Astro project with the GitHub Pages workflow and a .pages.yml.`,
    `3. Build the pages, mobile first. Use real content from the brief and marked placeholders for anything missing.`,
    `4. Add the LocalBusiness JSON-LD, meta tags, sitemap, favicon and a 404 page.`,
    `5. Write a short README for the client on how to edit the site in Pages CMS, in plain language.`,
    `6. Check the work: run the build, check accessibility (axe or Lighthouse), and screenshot the home page at phone and desktop widths. Report what you checked and anything that still needs the client.`,
  ];
  return parts.filter((p, i) => p !== '' || parts[i - 1] !== '').join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}
