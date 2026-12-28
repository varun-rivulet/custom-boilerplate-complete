const fs = require('fs');
const path = require('path');
const { REPORTS_DIR } = require('./config');
const { runDesignQa } = require('./design/run');
const { DesignError } = require('./design/util');
const { count, countText } = require('./design/report');

const USAGE = `Compare a page with its design (read only: nothing is uploaded or changed).

  node design-qa.js --config=../Design/design-qa.json [--page="Home"]
  node design-qa.js --url=<page> --figma=<link to one frame>
  node design-qa.js --url=<page> --pdf=<file> [--pdf-page=1] [--width=1440]
  node design-qa.js --url=<page> --image=<file.png> [--width=1440]

Options: --tolerance=5 (px), --widths=1920,1440 (extra widths for the page checks), --refresh (read Figma again)`;

const KNOWN = ['config', 'page', 'url', 'figma', 'figma-json', 'pdf', 'pdf-page', 'image', 'width', 'widths', 'tolerance', 'refresh', 'name', 'help'];
const args = Object.fromEntries(process.argv.slice(2).map((a) => { const [k, v] = a.replace(/^--/, '').split(/=(.*)/s); return [k, v === undefined ? true : v]; }));
const log = (msg) => console.log(`[design-qa] ${msg}`);

const number = (key) => { const n = Number(args[key]); if (!Number.isFinite(n) || n <= 0) throw new DesignError(`--${key} must be a number.`); return n; };

const readConfig = () => {
  const bad = Object.keys(args).filter((k) => !KNOWN.includes(k));
  if (bad.length) throw new DesignError(`Unknown option: --${bad.join(', --')}\n\n${USAGE}`);
  let config;
  let baseDir = process.cwd();
  if (args.config) {
    const file = path.resolve(String(args.config));
    if (!fs.existsSync(file)) throw new DesignError(`Config not found: ${file}`);
    try { config = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { throw new DesignError(`The config is not valid JSON: ${e.message}`); }
    baseDir = path.dirname(file);
    if (args.page) config.pages = (config.pages || []).filter((p) => p.name === args.page);
    if (args.page && !config.pages.length) throw new DesignError(`The config has no page named "${args.page}".`);
  } else {
    const frame = { figma: args.figma, figmaJson: args['figma-json'], pdf: args.pdf, image: args.image, ...(args['pdf-page'] ? { page: number('pdf-page') } : {}), ...(args.width ? { width: number('width') } : {}) };
    if (!args.url || !(frame.figma || frame.figmaJson || frame.pdf || frame.image)) throw new DesignError(`A page (--url) and a design (--figma, --pdf or --image) are needed.\n\n${USAGE}`);
    config = { pages: [{ name: args.name || 'Page', url: args.url, frames: [frame] }] };
  }
  if (args.widths) config.pages.forEach((p) => { p.widths = String(args.widths).split(',').map(Number).filter((n) => n >= 320); });
  if (args.tolerance) config.tolerance = { ...(config.tolerance || {}), layout: number('tolerance') };
  return { config, baseDir };
};

const main = async () => {
  if (args.help) { console.log(USAGE); return; }
  const { config, baseDir } = readConfig();
  const outDir = path.join(REPORTS_DIR, `design-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}-${process.pid}`);
  const { pages, report } = await runDesignQa({ config, baseDir, outDir, refresh: !!args.refresh, log });
  const rows = pages.flatMap((p) => p.frames.flatMap((f) => f.rows));
  log(`done: ${countText(rows)}`);
  log(`report: ${report}`);
  if (count(rows).FAIL) process.exitCode = 1;
};

main().catch((err) => {
  console.error(`[design-qa] ERROR: ${err instanceof DesignError ? err.message : err.stack}`);
  process.exit(2);
});
