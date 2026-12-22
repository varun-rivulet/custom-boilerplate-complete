const { test, describe, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { launch } = require('../lib/browser');
const { runDesignQa } = require('./run');
const { parseFigmaUrl } = require('./figma');
const { fontInfo } = require('./pdf');

const GOOD = path.join(__dirname, 'fixtures', 'page.html');
let dir;

const variant = (name, css, edit = (h) => h) => { const file = path.join(dir, `${name}.html`); fs.writeFileSync(file, edit(fs.readFileSync(GOOD, 'utf8')).replace('</head>', `<style>${css}</style></head>`)); return file; };
const run = async (name, url, frame, extra = {}) => {
  const { pages, report } = await runDesignQa({ config: { pages: [{ name, url, frames: [frame], widths: [], ...extra }] }, baseDir: dir, outDir: path.join(dir, `out-${name}`) });
  return { rows: pages[0].frames[0].rows, frames: pages[0].frames, report };
};
const fails = (rows) => rows.filter((r) => r.status === 'FAIL').map((r) => `${r.area} | ${r.item} | ${r.detail}`);
const figma = () => ({ figmaJson: path.join(dir, 'figma.json') });
const pdf = () => ({ pdf: path.join(dir, 'design.pdf'), width: 1440 });
const noFamily = (rows) => rows.filter((r) => r.area !== 'font family');

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'design-qa-'));
  fs.writeFileSync(path.join(dir, 'figma.json'), JSON.stringify(require('./fixtures/figma')));
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1206 } });
  await page.goto(pathToFileURL(GOOD).href);
  await page.screenshot({ path: path.join(dir, 'design.png') });
  await page.pdf({ path: path.join(dir, 'design.pdf'), width: '1440px', height: '1206px', printBackground: true });
  await browser.close();
});
after(() => fs.rmSync(dir, { recursive: true, force: true }));

describe('design QA', { concurrency: 4 }, () => {
test('Figma: a page that matches has no differences', async () => {
  const { rows, report } = await run('figma-good', GOOD, figma());
  assert.deepStrictEqual(fails(rows), []);
  assert.ok(rows.filter((r) => r.status === 'PASS').length > 120);
  assert.ok(fs.existsSync(report));
});

test('PDF: a page that matches has no differences', async () => {
  const { rows } = await run('pdf-good', GOOD, pdf());
  assert.deepStrictEqual(fails(noFamily(rows)), []);
  assert.ok(rows.filter((r) => r.status === 'PASS').length > 100);
});

const CASES = [
  ['font-size', '.hero h1{font-size:44px}', ['font size']],
  ['font-weight', '.card h3{font-weight:400}', ['font weight', 'font weight', 'font weight']],
  ['line-height', '.hero p.intro{line-height:28px}', ['line height'], ['line height']],
  ['text-color', '.cards h2{color:#B91C1C}', ['text color']],
  ['spacing', '.hero h1{margin-bottom:34px}', ['vertical spacing', 'vertical spacing']],
  ['small-spacing', '.hero h1{margin-bottom:28px}', []],
  ['position', '.logo{margin-left:12px}', ['horizontal position']],
  ['section-color', '.form{background:#FDE68A}', ['background'], []],
  ['wrapping', '.hero p.intro{width:420px}', null],
];

for (const [name, css, expected, forPdf] of CASES) {
  test(`finds only the planted mistake: ${name}`, async () => {
    const file = variant(name, css);
    const f = (await run(`f-${name}`, file, figma())).rows.filter((r) => r.status === 'FAIL').map((r) => r.area);
    const p = noFamily((await run(`p-${name}`, file, pdf())).rows).filter((r) => r.status === 'FAIL').map((r) => r.area);
    if (!expected) { assert.ok(f.includes('wrapping')); assert.ok(p.includes('wrapping')); return; }
    assert.deepStrictEqual(f, expected);
    assert.deepStrictEqual(p, forPdf || expected);
  });
}

test('Figma only: button, card, image, field, letter case and letter spacing', async () => {
  const one = async (name, css) => (await run(name, variant(name, css), figma())).rows.filter((r) => r.status === 'FAIL').map((r) => `${r.area}: ${r.detail}`);
  assert.deepStrictEqual(await one('radius', '.btn{border-radius:4px}'), ['corner radius: Corner radius: design 22px, page 4px']);
  assert.deepStrictEqual(await one('button-size', '.btn{width:200px}'), ['horizontal position: Horizontal position: page is 10px right of the design', 'box size: Width: design 180px, page 200px']);
  assert.deepStrictEqual(await one('last-card', '.card:last-child{background:#DBEAFE}'), ['background: Background: design #FFFFFF, page #DBEAFE']);
  assert.deepStrictEqual(await one('image', '.hero img{height:340px}'), ['image: Height: design 300px, page 340px']);
  assert.deepStrictEqual(await one('field', '.form input[type=email]{border-color:#CBD5E1}'), ['border: Border color: design #64748B, page #CBD5E1']);
  assert.deepStrictEqual(await one('case', '.eyebrow{text-transform:none}'), ['text: Letter case differs: page shows "Our approach"']);
  assert.deepStrictEqual(await one('tracking', '.eyebrow{letter-spacing:0}'), ['letter spacing: Letter spacing: design 1.6px, page 0px']);
});

test('Figma only: missing and extra backgrounds', async () => {
  const one = async (name, css) => (await run(name, variant(name, css), figma())).rows.filter((r) => r.status === 'FAIL').map((r) => `${r.item}: ${r.detail}`);
  assert.deepStrictEqual(await one('no-card', '.card:last-child{background:none;border-color:transparent}'), ['Box "Card" around "Checks": The design has a background or border here (#FFFFFF), the page has none of that size']);
  assert.deepStrictEqual(await one('wrong-font', '.card h3{font-family:Georgia,serif}'), ['3 text(s): Font: design Arial, page Georgia. Texts: "Themes", "Pages", "Checks"']);
  assert.deepStrictEqual(await one('extra-box', '.cards h2{background:#FDE68A}'), ['Box h2 around "What we do": The page has a background or border here (#FDE68A), the design has none']);
});

test('reports changed and missing text', async () => {
  const file = variant('text', '', (h) => h.replace('Build your site faster', 'Build your sites faster').replace('<h2>What we do</h2>', '<h2>&nbsp;</h2>'));
  const { rows } = await run('text', file, figma());
  const text = fails(rows).filter((f) => f.startsWith('text |'));
  assert.deepStrictEqual(text, ['text | "Build your site faster" | Different text on the page: "Build your sites faster"', 'text | "What we do" | Design text not found on the page']);
});

test('map and skipText', async () => {
  const file = variant('map', '', (h) => h.replace('What we do', 'Services').replace('Contact</a>', 'Call</a>'));
  const { rows } = await run('map', file, figma(), { map: { 'What we do': '.cards h2' }, skipText: ['contact'] });
  assert.deepStrictEqual(fails(rows), []);
});

test('page checks: horizontal scroll, broken words, headings', async () => {
  const file = variant('page', '.foot{width:120vw}.logo{width:60px;overflow-wrap:anywhere}', (h) => h.replace('<h1>', '<h2>').replace('</h1>', '</h2>').replace('Acme Studio', 'Acmestudio'));
  const { frames } = await run('page', file, { image: path.join(dir, 'design.png') }, { widths: [390] });
  const failed = (f) => f.rows.filter((r) => r.status === 'FAIL').map((r) => r.item);
  assert.deepStrictEqual(failed(frames[0]), ['Horizontal scroll', 'Broken words', 'One H1']);
  assert.deepStrictEqual(failed(frames[1]), ['Horizontal scroll', 'Broken words']);
  assert.ok(frames[0].rows.some((r) => r.status === 'MANUAL'));
});

test('clear errors for wrong input', async () => {
  await assert.rejects(run('e1', GOOD, { pdf: 'missing.pdf' }), /file not found/);
  await assert.rejects(run('e2', GOOD, {}), /each frame needs one of/);
  await assert.rejects(run('e3', GOOD, { ...pdf(), page: 9 }), /has 1 page/);
  assert.throws(() => parseFigmaUrl('https://www.figma.com/design/AbC123/Name'), /no node-id/);
  assert.deepStrictEqual(parseFigmaUrl('https://www.figma.com/design/AbC123/Name?node-id=12-345&t=x'), { fileKey: 'AbC123', nodeId: '12:345' });
  assert.deepStrictEqual(fontInfo('ABCDEF+Inter-SemiBold'), { family: 'Inter', weight: 600 });
  assert.deepStrictEqual(fontInfo('ABCDEF+Inter-ExtraLight'), { family: 'Inter', weight: 200 });
});
});
