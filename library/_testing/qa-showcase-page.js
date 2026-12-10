const { PORTAL_ID, THEME_FOLDER, SLUG_PREFIX, SITE_URL, autoName } = require('../config');
const { loadToken } = require('../lib/env');
const { createClient } = require('../lib/hubspot');
const { createWriter } = require('../lib/writer');

const KIND = 'site-pages';
const NAME = autoName('Module Showcase');
const SLUG = `${SLUG_PREFIX}module-showcase`;

const main = async () => {
  const log = (m) => console.log(`[showcase] ${m}`);
  const hs = createClient(loadToken());
  await hs.assertPortal();
  log(`portal guard ok (${PORTAL_ID})`);
  const writer = createWriter(hs, { dryRun: process.argv.includes('--dry-run'), log });
  const page = await writer.upsertPage(KIND, {
    name: NAME,
    htmlTitle: 'Module showcase',
    slug: SLUG,
    templatePath: `${THEME_FOLDER}/templates/module-showcase.html`,
    metaDescription: 'Every theme module with sample content. Not for visitors.',
  });
  await writer.publishPage(KIND, `${KIND}:${NAME}`);
  log(`page id ${page.id}: ${SITE_URL}/${SLUG}`);
};

main().catch((err) => { console.error(`[showcase] ${err.message}`); process.exit(1); });
