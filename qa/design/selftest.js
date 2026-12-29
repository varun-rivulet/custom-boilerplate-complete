const { test, describe, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { launch } = require('../lib/browser');
const { runDesignQa } = require('./run');
const { parseFigmaUrl, parseFigma } = require('./figma');
const { fontInfo } = require('./pdf');
const { normalize, parseCssColor } = require('./util');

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

test('PDF: a short last line in columns side by side belongs to its own text', async () => {
  const html = path.join(dir, 'columns.html');
  fs.writeFileSync(html, '<!doctype html><title>x</title><style>body{margin:0;font:16px/24px Arial}h1{margin:20px}div{display:flex;gap:40px;margin:20px}p{width:300px;margin:0}</style><h1>Three steps</h1><div><p>A two-day visit with cameras and the<br>meter.</p><p>A ranked list of all repairs with the<br>cost.</p><p>Work takes place in the holidays with<br>one lead.</p></div>');
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 400 } });
  await page.goto(pathToFileURL(html).href);
  await page.pdf({ path: path.join(dir, 'columns.pdf'), width: '1440px', height: '400px', printBackground: true });
  await browser.close();
  const { rows } = await run('pdf-columns', html, { ...pdf(), pdf: 'columns.pdf' });
  assert.deepStrictEqual(rows.filter((r) => r.status === 'FAIL' && r.area === 'text'), []);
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

test('Figma only: a box with a line on one side only, same color as the page', async () => {
  const doc = JSON.parse(fs.readFileSync(path.join(dir, 'figma.json'), 'utf8'));
  const cards = [];
  const walk = (n) => { if (n.name === 'Card') cards.push(n); (n.children || []).forEach(walk); };
  walk(doc.nodes['1:1'].document);
  const last = cards[cards.length - 1];
  last.fills = [{ type: 'SOLID', blendMode: 'NORMAL', color: { r: 0xF8 / 255, g: 0xFA / 255, b: 0xFC / 255, a: 1 } }];
  last.individualStrokeWeights = { top: 1, right: 0, bottom: 0, left: 0 };
  fs.writeFileSync(path.join(dir, 'figma-line.json'), JSON.stringify(doc));
  const css = '.card:last-child{background:#F8FAFC;border:0;border-top:1px solid #CBD5E1}';
  const good = await run('line-good', variant('line-good', css), { figmaJson: path.join(dir, 'figma-line.json') });
  assert.deepStrictEqual(fails(good.rows).filter((f) => f.includes('"Card"')), []);
  last.strokes = [{ type: 'SOLID', blendMode: 'NORMAL', color: { r: 254 / 255, g: 0, b: 0, a: 1 } }];
  fs.writeFileSync(path.join(dir, 'figma-red.json'), JSON.stringify(doc));
  const red = await run('line-red', variant('line-red', '.card:last-child{background:#F8FAFC;border:0;border-top:1px solid #FE0000}'), { figmaJson: path.join(dir, 'figma-red.json') });
  assert.deepStrictEqual(fails(red.rows).filter((f) => f.includes('"Card"')), []);
  const gone = await run('line-gone', variant('line-gone', '.card:last-child{background:#F8FAFC;border:0}'), { figmaJson: path.join(dir, 'figma-line.json') });
  assert.ok(fails(gone.rows).some((f) => f.includes('"Card"') && f.includes('the page has none of that size')));
});

test('Figma only: missing and extra backgrounds', async () => {
  const one = async (name, css) => (await run(name, variant(name, css), figma())).rows.filter((r) => r.status === 'FAIL').map((r) => `${r.item}: ${r.detail}`);
  assert.deepStrictEqual(await one('no-card', '.card:last-child{background:none;border-color:transparent}'), ['Box "Card" around "Checks": The design has a background or border here (#FFFFFF), the page has none of that size']);
  assert.deepStrictEqual(await one('wrong-font', '.card h3{font-family:Georgia,serif}'), ['3 text(s): Font: design Arial, page Georgia. Texts: "Themes", "Pages", "Checks"']);
  assert.deepStrictEqual(await one('extra-box', '.cards h2{background:#FDE68A}'), ['Box h2 around "What we do": The page has a background or border here (#FDE68A), the design has none']);
});

test('Figma: each paragraph of one text keeps its own color and weight', () => {
  const white = [{ type: 'SOLID', color: { r: 1, g: 1, b: 1, a: 1 } }];
  const red = [{ type: 'SOLID', color: { r: 1, g: 0, b: 0, a: 1 } }];
  const characters = 'Street 1\nGet Directions';
  const overrides = [...Array(9).fill(0), ...Array(14).fill(2)];
  const d = parseFigma({ document: { id: 'r', name: 'r', type: 'FRAME', absoluteBoundingBox: { x: 0, y: 0, width: 500, height: 200 }, fills: [{ type: 'SOLID', color: { r: 0, g: 0, b: 0, a: 1 } }], children: [
    { id: 't', name: 't', type: 'TEXT', characters, absoluteBoundingBox: { x: 10, y: 10, width: 100, height: 40 }, fills: white, characterStyleOverrides: overrides, styleOverrideTable: { 2: { fills: red, fontWeight: 700 } }, style: { fontFamily: 'Inter', fontWeight: 400, fontSize: 16, lineHeightPx: 20, textAutoResize: 'WIDTH_AND_HEIGHT' } },
  ] } });
  assert.deepStrictEqual(d.texts[0].paras, [{ color: '#FFFFFF', weight: 400 }, { color: '#FF0000', weight: 700 }]);
});

test('Figma: repeated, clipped, masked and see-through layers', () => {
  const at = (x, y, width, height) => ({ absoluteBoundingBox: { x: x + 50, y: y - 900, width, height } });
  const paint = (v, opacity = 1) => [{ type: 'SOLID', opacity, color: { r: v, g: v, b: v, a: 1 } }];
  const text = (id, characters, box, extra = {}) => ({ id, name: id, type: 'TEXT', characters, ...box, fills: paint(1), style: { fontFamily: 'Inter', fontWeight: 400, fontSize: 16, lineHeightPx: 19.4, lineHeightUnit: 'INTRINSIC_%', textAutoResize: 'WIDTH_AND_HEIGHT', textAlignHorizontal: 'LEFT', textAlignVertical: 'TOP' }, ...extra });
  const rect = (id, box, extra) => ({ id, name: id, type: 'RECTANGLE', ...box, strokeWeight: 1, ...extra });
  const d = parseFigma({ document: { id: 'r', name: 'r', type: 'FRAME', ...at(0, 0, 1000, 800), fills: paint(0), children: [
    text('a', 'Menu', at(10, 10, 40, 19)), text('b', 'Menu', at(10, 10, 40, 19)),
    { id: 'c', name: 'c', type: 'FRAME', clipsContent: true, fills: [], ...at(0, 100, 1000, 100), children: [text('d', 'Cut off', at(10, 250, 60, 19))] },
    text('e', 'Your email', at(20, 310, 80, 19), { opacity: 0.5 }),
    rect('f', at(10, 300, 300, 40), { opacity: 0.2, fills: paint(1, 0), strokes: paint(1) }),
    { id: 'g', name: 'g', type: 'GROUP', ...at(0, 400, 1200, 300), children: [rect('m', at(100, 400, 400, 200), { isMask: true, fills: paint(0) }), rect('p', at(0, 350, 1200, 400), { fills: [{ type: 'IMAGE' }] })] },
    rect('q', at(-60, 700, 300, 80), { fills: paint(0.5) }), text('s', 'A card that starts outside', at(-30, 720, 200, 19)),
  ] } });
  assert.deepStrictEqual(d.texts.map((t) => t.id), ['b', 'e', 's']);
  assert.deepStrictEqual(d.texts[2].boxes.map((b) => [b.id, b.x, b.w]), [['q', 0, 240]]);
  assert.strictEqual(d.repeated, 1);
  const line = parseFigma({ document: { id: 'r', name: 'r', type: 'FRAME', ...at(0, 0, 1000, 800), fills: paint(0), children: [text('t', 'Learn more', at(10, 10, 80, 19)), { id: 'u', name: 'Button', type: 'INSTANCE', fills: [], strokes: paint(1), strokeWeight: 2, individualStrokeWeights: { top: 0, right: 0, bottom: 2, left: 0 }, ...at(10, 10, 80, 23) }] } });
  assert.deepStrictEqual(line.texts[0].boxes, []);
  assert.strictEqual(d.texts[1].color, '#808080');
  assert.deepStrictEqual(d.texts[1].boxes.map((b) => [b.id, b.fill, b.stroke.hex, b.strokeWidth]), [['f', null, '#333333', 1]]);
  assert.deepStrictEqual(d.images.map(({ x, y, w, h }) => [x, y, w, h]), [[100, 400, 400, 200]]);
});

test('reports changed and missing text', async () => {
  const file = variant('text', '', (h) => h.replace('Build your site faster', 'Build your sites faster').replace('<h2>What we do</h2>', '<h2>&nbsp;</h2>'));
  const { rows } = await run('text', file, figma());
  const text = fails(rows).filter((f) => f.startsWith('text |'));
  assert.deepStrictEqual(text, ['text | "Build your site faster" | Different text on the page: "Build your sites faster"', 'text | "What we do" | Design text not found on the page']);
});

test('pictures: a wrong crop, a pale photo and a wrong icon are found', async () => {
  const art = (x, color) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='500' height='300'><rect width='500' height='300' fill='#111'/><circle cx='${x}' cy='140' r='90' fill='${color}'/><path d='M${x} 20L${x + 150} 280H${x - 60}z' fill='#888'/></svg>`)}`;
  const icon = (d) => `<svg style="position:absolute;left:300px;top:22px" width="30" height="30" viewBox="0 0 30 30"><path fill="#111" d="${d}"/></svg>`;
  const page = (name, img, d, css = '') => variant(name, `.top{position:relative}${css}`, (h) => h.replace(/src="data[^"]*"/, `src="${img}"`).replace('</header>', `${icon(d)}</header>`));
  const arrow = 'M2 12h16V4l10 11-10 11v-8H2z';
  const good = page('pic-good', art(180, '#eee'), arrow);
  const browser = await launch();
  const tab = await browser.newPage({ viewport: { width: 1440, height: 1206 } });
  await tab.goto(pathToFileURL(good).href);
  await tab.screenshot({ path: path.join(dir, 'pic.png') });
  await browser.close();
  const json = JSON.parse(fs.readFileSync(path.join(dir, 'figma.json'), 'utf8'));
  json.nodes['1:1'].document.children.push({ id: '9:9', name: 'Vector', type: 'VECTOR', absoluteBoundingBox: { x: 2, y: 1226, width: 26, height: 22 }, fills: [{ type: 'SOLID', color: { r: 0, g: 0, b: 0, a: 1 } }] });
  fs.writeFileSync(path.join(dir, 'pic.json'), JSON.stringify(json));
  const check = async (name, url) => fails((await run(name, url, { figmaJson: path.join(dir, 'pic.json'), image: path.join(dir, 'pic.png') })).rows).map((f) => f.split(' | ')[0] + ' | ' + f.split(' | ')[1]);
  assert.deepStrictEqual(await check('pic-ok', good), []);
  const clipped = variant('pic-clip', '.clipbox{position:absolute;left:880px;top:100px;width:500px;height:300px;overflow:hidden}.hero .clipbox img{left:-100px;top:-20px;width:700px;height:340px}@media (max-width:1439px){.clipbox{display:none}}', (h) => h.replace(/<img[^>]*>/, '<div class="clipbox">$&</div>'));
  assert.deepStrictEqual((await check('pic-clip', clipped)).filter((f) => f.startsWith('image |')), []);
  assert.deepStrictEqual(await check('pic-crop', page('pic-c', art(290, '#eee'), arrow)), ['picture | Image "Hero image"']);
  assert.deepStrictEqual(await check('pic-pale', page('pic-p', art(180, '#eee'), arrow, '.hero img{filter:brightness(1.6)}')), ['picture | Image "Hero image"']);
  assert.deepStrictEqual(await check('pic-icon', page('pic-i', art(180, '#eee'), 'M4 4h5v22H4z')), ['picture | Icon near "Acme Studio"']);
});

test('behavior: slider, play button and chevron in the design must exist on the page', () => {
  const { behaviorChecks } = require('./compare');
  const node = (name, w = 20, h = 20, type = 'FRAME') => ({ name, type, absoluteBoundingBox: { x: 0, y: 0, width: w, height: h }, fills: [{ type: 'SOLID', color: { r: 0, g: 0, b: 0, a: 1 } }], children: [] });
  const frame = { id: '1:1', name: 'Page', type: 'FRAME', absoluteBoundingBox: { x: 0, y: 0, width: 400, height: 300 }, children: [node('Slider'), node('Video'), node('Vector', 4, 6, 'VECTOR')] };
  const design = parseFigma({ nodes: { '1:1': { document: frame } } });
  assert.deepStrictEqual(design.hints, { slider: 1, play: 1, chevrons: 1 });
  const bad = behaviorChecks({ design, info: { behavior: { sliders: 0, play: 0, arrows: [1] } } }).map((r) => `${r.status} ${r.item}`);
  assert.deepStrictEqual(bad, ['FAIL Slider', 'FAIL Video', 'FAIL Arrow shape']);
  const good = behaviorChecks({ design, info: { behavior: { sliders: 1, play: 2, arrows: [0.67] } } }).map((r) => r.status);
  assert.deepStrictEqual(good, ['PASS', 'PASS', 'PASS']);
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

test('page checks: cut off and overlapping text, sliders left alone', async () => {
  const items = async (name, css, change) => (await run(name, variant(name, css, change), { image: path.join(dir, 'design.png') }, { widths: [390] })).frames[1].rows.filter((r) => r.status === 'FAIL').map((r) => r.item);
  const add = (html) => (h) => h.replace('</body>', `${html}</body>`);
  assert.deepStrictEqual(await items('cut', '.c{overflow-x:clip}.x{width:800px;white-space:nowrap}', add('<div class="c"><p class="x">A long line of text that does not fit in the small window at all</p></div>')), ['Cut off at the edge']);
  assert.deepStrictEqual(await items('slider', '.s{overflow-x:auto}.x{width:800px;white-space:nowrap}', add('<div class="s"><p class="x">A long line of text that does not fit in the small window at all</p></div>')), []);
  assert.deepStrictEqual(await items('overlap', '.y{margin-top:-20px;line-height:20px}.x{margin:0;line-height:20px}', add('<p class="x">First line here</p><p class="y">Second line here</p>')), ['Overlapping text']);
  assert.deepStrictEqual(await items('icon-button', '.y{margin-top:-20px;line-height:20px;font-size:0;color:transparent}.x{margin:0;line-height:20px}', add('<p class="x">First line here</p><p class="y">Second line here</p>')), []);
});

test('page checks: a font weight that is not loaded', async () => {
  const face = '@font-face{font-family:Half;font-weight:400;src:local("Arial"),local("Liberation Sans")}';
  const row = async (name, weight) => (await run(name, variant(name, `${face}.hero h1{font-family:Half;font-weight:${weight}}`), figma())).rows.find((r) => r.item === 'Font weights');
  const [bad, good] = await Promise.all([row('weight-missing', 600), row('weight-loaded', 400)]);
  assert.strictEqual(bad.status, 'FAIL');
  assert.match(bad.detail, /Half 600/);
  assert.strictEqual(good.status, 'PASS');
});

test('page checks: a header menu that breaks over two lines', async () => {
  const menu = (h) => h.replace('<a href="#">Contact</a></header>', `<nav><ul class="menu">${['About', 'Industries', 'Products', 'Resources'].map((t) => `<li><a href="#">${t}</a></li>`).join('')}</ul></nav></header>`);
  const css = '.menu{display:flex;flex-wrap:wrap;gap:0 40px;margin:0;padding:0;list-style:none}';
  const row = async (name, extra) => (await run(name, variant(name, css + extra, menu), figma())).rows.find((r) => r.item === 'Header menu');
  const [bad, good] = await Promise.all([row('menu-wraps', '@media (max-width:1300px){.menu{width:300px}}'), row('menu-fits', '')]);
  assert.strictEqual(bad.status, 'FAIL');
  assert.match(bad.detail, /window of 992 to 1296px/);
  assert.strictEqual(good.status, 'PASS');
});

test('finds links and buttons without a hover or focus effect', async () => {
  const none = variant('no-effect', '.btn:hover{text-decoration:none;filter:none}.logo:focus-visible{outline:none}');
  const { rows } = await run('interact', none, figma());
  assert.deepStrictEqual(fails(rows), ['hover | hero: Get started | nothing changes under the mouse', 'focus | top: Acme Studio | nothing shows with keyboard focus']);
});

test('theme check: the theme is clean, and what editors should not get is found', () => {
  const { spawnSync } = require('child_process');
  const check = (folder) => spawnSync(process.execPath, [path.join(__dirname, '../../tools/check-theme.js'), folder], { encoding: 'utf8' });
  const theme = path.join(__dirname, '../../theme');
  assert.strictEqual(check(theme).status, 0);
  const copy = path.join(dir, 'theme-copy');
  fs.cpSync(theme, copy, { recursive: true });
  const file = path.join(copy, 'modules/footer.module/module.html');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/logo\.link/g, 'logo.other'));
  fs.appendFileSync(path.join(copy, 'css/main.css'), `
.x{padding:37px}
.y{color:#123456;font-weight:300}
@media (max-width:767.98px){.x{padding:0}.y{padding:0}}
.z{mask:url("{{ get_asset_url('../images/x.svg') }}")}
`);
  const settings = path.join(copy, 'fields.json');
  const fields = JSON.parse(fs.readFileSync(settings, 'utf8'));
  const group = (name) => fields.find((f) => f.name === name);
  group('footer').children.push({ type: 'number', name: 'logo_width', label: 'Logo width', default: 200 });
  group('forms').children.push({ type: 'font', name: 'extra', label: 'Font', default: {} });
  group('global_colors').expanded = true;
  group('global_colors').children.push({ type: 'color', name: 'spare', label: 'Spare', default: { color: group('global_colors').children[0].default.color, opacity: 100 } });
  fs.writeFileSync(settings, JSON.stringify(fields));
  const cards = path.join(copy, 'modules/cards-grid.module/fields.json');
  fs.writeFileSync(cards, JSON.stringify([...JSON.parse(fs.readFileSync(cards, 'utf8')), { type: 'number', name: 'icon_size', label: 'Icon size', default: 40 }, { type: 'text', name: 'sub_heading', label: 'Subheading', default: '' }, { type: 'text', name: 'label', label: 'Label', default: '', visibility: { controlling_field_path: 'gone', operator: 'NOT_EMPTY' } }, { type: 'color', name: 'mark', label: 'Mark', default: {}, inherited_value: { property_value_paths: { color: 'theme.global_colors.white.color' } } }, { type: 'group', name: 'rows', label: 'Rows', occurrence: { min: 0, sorting_label_field: 'rows.name' }, children: [{ type: 'text', name: 'title', label: 'Title', default: '' }], default: [{ title: 'One' }, { title: 'Two' }] }]));
  const cardsHtml = path.join(copy, 'modules/cards-grid.module/module.html');
  fs.appendFileSync(cardsHtml, '{{ module.sub_heading }}{% for r in module.rows %}{{ r.title }}{% endfor %}{% set mark = module.mark.color or colors.dark.color %}{{ get_asset_url("../../images/gone.svg") }}');
  const { status, stdout } = check(copy);
  assert.strictEqual(status, 1);
  assert.match(stdout, /footer\.module: field "logo\.link" is never used/);
  [/fixed color in "\.y"/, /field "sub_heading" is plain text/, /turns the rest of the file red/, /more than one rule on a line/, /"footer\.logo_width": header and footer settings are colors only/, /font field "forms\.extra"/, /Global colors is always open/, /global color "Spare" is not used/, /"Primary" and "Spare" are the same color/, /cards-grid\.module: size setting "icon_size"/, /cards-grid\.module: field "icon_size" is never used/, /HubSpot refuses the field name "label"/, /depending on "gone", which does not exist/, /"sorting_label_field" is "rows\.name"/, /"rows": "default" in "occurrence" must be 2/, /"mark" starts with the global color "white", but module\.html falls back to "dark"/, /font weight 300 is not in any font/, /file "\.\.\/\.\.\/images\/gone\.svg" is not in the theme/].forEach((found) => assert.match(stdout, found));
  assert.doesNotMatch(stdout, /37px/);
  assert.match(stdout, /21 problem/);
});

test('theme check: what was deleted in one file but is still used in another is found', () => {
  const { spawnSync } = require('child_process');
  const copy = path.join(dir, 'theme-pruned');
  fs.cpSync(path.join(__dirname, '../../theme'), copy, { recursive: true });
  fs.rmSync(path.join(copy, 'modules/accordion.module'), { recursive: true });
  const settings = path.join(copy, 'fields.json');
  const fields = JSON.parse(fs.readFileSync(settings, 'utf8'));
  const drop = (group, name) => { const g = fields.find((f) => f.name === group); g.children = g.children.filter((c) => c.name !== name); };
  drop('global_colors', 'dark');
  drop('buttons_group', 'secondary_outline');
  drop('footer', 'text');
  fs.writeFileSync(settings, JSON.stringify(fields));
  const { status, stdout } = spawnSync(process.execPath, [path.join(__dirname, '../../tools/check-theme.js'), copy], { encoding: 'utf8' });
  assert.strictEqual(status, 1);
  [/module-showcase\.html: uses "\.\.\/modules\/accordion"/, /main\.css: uses the global color "dark"/, /hero\.module\/module\.html: uses the global color "dark"/, /follows the setting "theme\.footer\.text\.color\.color"/, /blog-post\.html: uses the button style "secondary-outline"/, /"btn_keys" lists the button style "secondary-outline"/, /hero\.module: field "buttons\.style" offers the button style "secondary-outline"/].forEach((found) => assert.match(stdout, found));
});

test('clear errors for wrong input', async () => {
  await assert.rejects(run('e1', GOOD, { pdf: 'missing.pdf' }), /file not found/);
  await assert.rejects(run('e2', GOOD, {}), /each frame needs one of/);
  await assert.rejects(run('e3', GOOD, { ...pdf(), page: 9 }), /has 1 page/);
  assert.throws(() => parseFigmaUrl('https://www.figma.com/design/AbC123/Name'), /no node-id/);
  assert.deepStrictEqual(parseFigmaUrl('https://www.figma.com/design/AbC123/Name?node-id=12-345&t=x'), { fileKey: 'AbC123', nodeId: '12:345' });
  assert.deepStrictEqual(parseCssColor('color(srgb 1 0.5 0 / 0.1)'), { hex: '#FF8000', alpha: 0.1 });
  assert.strictEqual(normalize('First Name *').text, normalize('First Name*').text);
  assert.deepStrictEqual(fontInfo('ABCDEF+Inter-SemiBold'), { family: 'Inter', weight: 600 });
  assert.deepStrictEqual(fontInfo('ABCDEF+Inter-ExtraLight'), { family: 'Inter', weight: 200 });
});
});
