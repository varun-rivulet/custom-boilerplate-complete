const { PORTAL_ID, autoName } = require('../config');
const { loadToken } = require('../lib/env');
const { createClient } = require('../lib/hubspot');
const { createWriter } = require('../lib/writer');

const KIND = 'site-pages';
const NAME = autoName(process.argv[2] || 'Header Footer');

const main = async () => {
  const log = (m) => console.log(`[republish] ${m}`);
  const hs = createClient(loadToken());
  await hs.assertPortal();
  log(`portal guard ok (${PORTAL_ID})`);
  const writer = createWriter(hs, { dryRun: process.argv.includes('--dry-run'), log });
  await writer.publishPage(KIND, `${KIND}:${NAME}`);
  log(`republished ${NAME}`);
};

main().catch((err) => { console.error(`[republish] ${err.message}`); process.exit(1); });
