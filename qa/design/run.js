const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { launch } = require('../lib/browser');
const { fetchFigma, parseFigma } = require('./figma');
const { openTools, loadPdf, samplePng } = require('./pdf');
const { openPage } = require('./page');
const { matchTexts, compareFrame, generalChecks, behaviorChecks, DEFAULT_TOLERANCE } = require('./compare');
const { pictureChecks } = require('./picture');
const { writeReport } = require('./report');
const { DesignError, rgbToHex, safeUrl } = require('./util');

const WIDTHS = [1920, 1440, 1366, 1024, 767, 600, 390];
const SOURCES = ['figma', 'figmaJson', 'pdf', 'image'];
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'page';

const checkConfig = (config, baseDir) => {
  const pages = Array.isArray(config.pages) ? config.pages : [];
  if (!pages.length) throw new DesignError('The config has no "pages".');
  return pages.map((p, n) => {
    const name = p.name || `Page ${n + 1}`;
    if (!p.url) throw new DesignError(`"${name}" has no "url".`);
    const url = /^(https?|file):/.test(p.url) ? p.url : pathToFileURL(path.resolve(baseDir, p.url)).href;
    if (url.startsWith('file:') && !fs.existsSync(new URL(url))) throw new DesignError(`"${name}": page file not found (${p.url}). Web addresses start with https://.`);
    const frames = (p.frames || []).map((f) => {
      const given = SOURCES.filter((s) => f[s]);
      if (!given.length) throw new DesignError(`"${name}": each frame needs one of ${SOURCES.join(', ')}.`);
      const out = { ...f };
      ['figmaJson', 'pdf', 'image'].forEach((s) => { if (!f[s]) return; out[s] = path.resolve(baseDir, f[s]); if (!fs.existsSync(out[s])) throw new DesignError(`"${name}": file not found: ${f[s]}`); });
      if (f.width !== undefined && !(Number.isInteger(f.width) && f.width >= 320 && f.width <= 3840)) throw new DesignError(`"${name}": width must be a whole number from 320 to 3840.`);
      return out;
    });
    return { name, url, frames, widths: p.widths || config.widths || WIDTHS, map: p.map || {}, ignore: [...(config.ignore || []), ...(p.ignore || [])], skipText: p.skipText || [] };
  });
};

const pngSize = (file) => { const b = fs.readFileSync(file); if (b.toString('latin1', 1, 4) !== 'PNG') throw new DesignError(`${path.basename(file)} is not a PNG. Export design pictures as PNG.`); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

const loadDesign = async (frame, { tools, outDir, file, refresh, log }) => {
  const picture = `${file}-design.png`;
  const target = path.join(outDir, picture);
  if (frame.figma || frame.figmaJson) {
    const got = frame.figma ? await fetchFigma({ url: frame.figma, refresh }) : { json: JSON.parse(fs.readFileSync(frame.figmaJson, 'utf8')), image: frame.image };
    if (got.cached) log(`Figma data from the local copy of ${got.cached.toISOString().slice(0, 16).replace('T', ' ')} UTC (use --refresh after a design change)`);
    const d = parseFigma(got.json);
    if (got.image) fs.copyFileSync(got.image, target);
    return { ...d, label: 'Figma', picture: got.image ? picture : null };
  }
  if (frame.pdf) {
    const d = await loadPdf(tools, { file: frame.pdf, page: frame.page || 1, width: frame.width, outFile: target });
    return { ...d, label: `PDF page ${frame.page || 1}`, picture };
  }
  const size = pngSize(frame.image);
  fs.copyFileSync(frame.image, target);
  const width = frame.width || size.width;
  return { source: 'image', width, height: (size.height * width) / size.width, texts: [], images: [], label: 'Picture', picture };
};

const measureFrame = async ({ browser, tools, page, design, width, file, outDir, tolerance, first, interact }) => {
  const pageImage = `${file}-page.png`;
  const shot = path.join(outDir, pageImage);
  const view = await openPage(browser, { url: page.url, width, ignore: page.ignore, shot });
  try {
    const info = { ...view.info, viewport: width };
    const rows = generalChecks({ info, errors: view.errors, first });
    if (first) {
      const broken = await view.menuLines();
      rows.push(broken.length ? { status: 'FAIL', area: 'page', item: 'Header menu', detail: `The menu breaks over more than one line in a window of ${broken[0]}${broken.length > 1 ? ` to ${broken[broken.length - 1]}` : ''}px` } : { status: 'PASS', area: 'page', item: 'Header menu', detail: 'One line from 992 to 1440px' });
    }
    if (!design) { if (interact) rows.push(...await view.interact()); return { width, file, sourceLabel: 'page checks only', pageImage, rows }; }
    if (design.scaled && design.scaled !== 1) rows.push({ status: 'INFO', area: 'layout', item: 'PDF scale', detail: `The PDF page was scaled ${design.scaled.toFixed(3)} times to ${width}px, so its sizes are approximate` });
    if (design.source === 'image') rows.push({ status: 'MANUAL', area: 'layout', item: 'Picture only', detail: 'Text, sizes and colors cannot be measured from a picture: compare the two sides by eye' });
    else if (!design.texts.length) rows.push({ status: 'BLOCKED', area: 'text', item: 'Design text', detail: design.source === 'pdf' ? 'This PDF page has no readable text (outlined or scanned): compare by eye or use the Figma link' : 'The Figma frame has no text' });
    else {
      const wanted = design.texts.filter((t) => !page.skipText.some((s) => t.text.toLowerCase().includes(String(s).toLowerCase()))).sort((a, b) => a.y - b.y || a.x - b.x);
      const overrides = new Map();
      for (const [text, selector] of Object.entries(page.map)) {
        const t = wanted.find((d) => d.text.replace(/\s+/g, ' ').trim().toLowerCase() === text.replace(/\s+/g, ' ').trim().toLowerCase());
        if (t) overrides.set(t.id, await view.find(selector));
      }
      const { pairs, missing, extra } = matchTexts(wanted, info.blocks, overrides);
      const got = await view.measure(pairs.map(({ block, start, end }) => ({ block, start, end })));
      pairs.forEach((p, i) => { p.page = got[i]; p.pageText = info.blocks[p.block].text.slice(p.start, p.end); });
      if (design.source === 'pdf') {
        const list = pairs.filter((p) => p.page);
        const colors = await samplePng(tools, shot, list.map((p) => ({ x: p.page.left, y: p.page.firstCy - p.page.size / 2, w: p.page.right - p.page.left, h: p.page.size })));
        list.forEach((p, i) => { p.pageBg = colors[i] && colors[i].bg ? rgbToHex(colors[i].bg) : null; });
      }
      const compared = compareFrame({ design, pairs, missing, extra, info, tolerance });
      rows.push(...compared);
      rows.push(...behaviorChecks({ design, info }));
      if (design.source === 'figma' && design.picture) rows.push(...await pictureChecks({ tools, design, designFile: path.join(outDir, design.picture), pageFile: shot, pairs, rows: compared }));
      else if (design.source === 'figma' && design.images.length) rows.push({ status: 'MANUAL', area: 'picture', item: 'Photos and icons', detail: 'No picture of the design was given, so photos and icons were not compared. Add "image" to the frame.' });
    }
    if (interact) rows.push(...await view.interact());
    return { width, file, source: design.source, sourceLabel: design.label, designImage: design.picture, pageImage, rows };
  } finally {
    await view.close();
  }
};

const runDesignQa = async ({ config, baseDir, outDir, refresh = false, log = () => {} }) => {
  const pages = checkConfig(config, baseDir);
  const tolerance = { ...DEFAULT_TOLERANCE, ...(config.tolerance || {}) };
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await launch();
  try {
    const tools = await openTools(browser);
    const done = [];
    for (const [n, page] of pages.entries()) {
      const jobs = [];
      for (const [i, frame] of page.frames.entries()) {
        const file = `${n + 1}-${slug(page.name)}-frame-${i + 1}`;
        const design = await loadDesign(frame, { tools, outDir, file, refresh, log });
        const width = frame.width || Math.round(design.width);
        if (design.source === 'figma' && frame.width && Math.abs(design.width - frame.width) > 1) throw new DesignError(`"${page.name}": the Figma frame is ${design.width}px wide, but "width" says ${frame.width}. Leave "width" out for Figma frames.`);
        if (design.source === 'pdf' && !frame.width && width < 320) throw new DesignError(`"${page.name}": the PDF page is only ${width}px wide; set "width" to the design width (for example 1440).`);
        jobs.push({ design, width, file });
      }
      page.widths.filter((w) => !jobs.some((j) => j.width === w)).forEach((width) => jobs.push({ design: null, width, file: `${n + 1}-${slug(page.name)}-${width}` }));
      const frames = [];
      for (const [i, job] of jobs.entries()) {
        log(`${page.name}: ${job.width}px${job.design ? ` against ${job.design.label}` : ''}`);
        try { frames.push(await measureFrame({ browser, tools, page, ...job, outDir, tolerance, first: i === 0, interact: job === jobs.find((j) => j.width >= 992) })); } catch (err) { throw new DesignError(`Could not check ${safeUrl(page.url)} at ${job.width}px: ${err.message.split('\n')[0].split(page.url).join(safeUrl(page.url))}`); }
      }
      done.push({ name: page.name, url: safeUrl(page.url), frames });
    }
    const report = await writeReport({ browser, pages: done, meta: { date: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC', tolerance }, outDir });
    return { pages: done, report };
  } finally {
    await browser.close();
  }
};

module.exports = { runDesignQa };
