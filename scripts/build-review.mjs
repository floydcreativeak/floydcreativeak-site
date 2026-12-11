// Builds a client-review copy of the site: the normal build plus the review
// layer (src/components/ReviewLayer.astro), with every page set to noindex.
// Output goes to dist-review/ so it never mixes with the live build.
import { execSync } from 'node:child_process';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';

const out = 'dist-review';
execSync(`npx astro build --outDir ${out}`, {
  stdio: 'inherit',
  env: {
    ...process.env,
    PUBLIC_REVIEW: 'true',
    // The preview Worker (preview/worker.js) receives "Send feedback" here.
    // Set PUBLIC_REVIEW_POST_URL=none for a copy with no Worker: clients download a file instead.
    PUBLIC_REVIEW_POST_URL:
      process.env.PUBLIC_REVIEW_POST_URL === 'none' ? '' : process.env.PUBLIC_REVIEW_POST_URL || '/review/feedback',
  },
});
mkdirSync(`${out}/review`, { recursive: true });
copyFileSync('node_modules/@reviewjs/annotate/annotate.js', `${out}/review/annotate.js`);
// Belt and braces for crawlers that ignore the meta tag.
writeFileSync(`${out}/robots.txt`, 'User-agent: *\nDisallow: /\n');
writeFileSync(`${out}/_headers`, '/*\n  X-Robots-Tag: noindex, nofollow\n');
console.log(`Review build ready in ${out}/`);
