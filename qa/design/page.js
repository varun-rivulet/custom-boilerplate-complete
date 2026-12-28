const { interactionChecks } = require('./interact');

const HIDE = ['#hs-eu-cookie-confirmation', '#hs-banner-parent', '#hubspot-messages-iframe-container', '.hs-hub-badge', '#hs-web-interactives-top-anchor'];

const collectInPage = ({ width }) => {
  const visible = (el) => {
    if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true, contentVisibilityAuto: false })) return false;
    for (let p = el, i = 0; p && i < 4; p = p.parentElement, i++) { const r = p.getBoundingClientRect(); if (getComputedStyle(p).overflow !== 'visible' && (r.width <= 1 || r.height <= 1)) return false; }
    return true;
  };
  const blockOf = (el) => { let p = el; while (p && ['inline', 'contents'].includes(getComputedStyle(p).display)) p = p.parentElement; return p || document.body; };
  const groups = new Map();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  while (walker.nextNode()) {
    const n = walker.currentNode;
    if (n.nodeType === 1) {
      if (n.tagName === 'BR') { const g = groups.get(blockOf(n.parentElement)); if (g) g.chars.push({ c: ' ' }); }
      const field = n.matches('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]),textarea') && visible(n);
      if (n.tagName === 'SELECT' && visible(n) && n.selectedOptions[0]) groups.set(n, { el: n, field: true, chars: [...n.selectedOptions[0].text].map((c) => ({ c })) });
      const text = field && (/^(submit|button|reset)$/.test(n.type) ? n.value : n.placeholder);
      if (text) groups.set(n, { el: n, field: true, chars: [...text].map((c) => ({ c })) });
      continue;
    }
    const el = n.parentElement;
    if (!el || ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'TEXTAREA', 'OPTION'].includes(el.tagName) || el.closest('svg') || !n.data.trim() && !groups.has(blockOf(el))) continue;
    if (!visible(el)) continue;
    const block = blockOf(el);
    if (!groups.has(block)) groups.set(block, { el: block, chars: [] });
    for (let i = 0; i < n.data.length; i++) groups.get(block).chars.push({ c: n.data[i], n, i });
  }
  const list = [];
  const broken = [];
  groups.forEach((g) => {
    const text = g.chars.map((c) => c.c).join('');
    if (!text.trim()) return;
    let r = g.el.getBoundingClientRect();
    if (!g.field) {
      const range = document.createRange();
      const real = g.chars.filter((c) => c.n);
      range.setStart(real[0].n, real[0].i);
      range.setEnd(real[real.length - 1].n, real[real.length - 1].i + 1);
      r = range.getBoundingClientRect();
      for (const m of text.matchAll(/[\p{L}\p{N}]{4,}/gu)) {
        const cs = g.chars.slice(m.index, m.index + m[0].length);
        if (cs.some((c) => !c.n) || cs[0].n !== cs[cs.length - 1].n) continue;
        range.setStart(cs[0].n, cs[0].i);
        range.setEnd(cs[cs.length - 1].n, cs[cs.length - 1].i + 1);
        const tops = [...range.getClientRects()].filter((q) => q.width > 0).map((q) => Math.round(q.top));
        if (new Set(tops).size > 1 && Math.max(...tops) - Math.min(...tops) > 4) broken.push(m[0]);
      }
    }
    if (r.width < 1 || r.right <= 0 || r.left >= width) return;
    list.push({ g, text, x: r.left, y: r.top + scrollY, w: r.width, h: r.height });
  });
  window.__dq = list;
  const images = [...document.querySelectorAll('body *')].filter((el) => (el.tagName === 'svg' || !el.closest('svg')) && (/^(IMG|VIDEO|svg)$/.test(el.tagName) || /url\(/.test(getComputedStyle(el).backgroundImage)) && visible(el)).map((el) => {
    const r = el.getBoundingClientRect();
    let radius = 0;
    for (let p = el, i = 0; p && i < 3; p = p.parentElement, i++) { const q = p.getBoundingClientRect(); if (Math.abs(q.width - r.width) > 2 || Math.abs(q.height - r.height) > 2) break; radius = Math.max(radius, parseFloat(getComputedStyle(p).borderTopLeftRadius) || 0); }
    let [left, top, right, bottom] = [r.left, r.top, r.right, r.bottom];
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (!/hidden|clip/.test(getComputedStyle(p).overflow)) continue;
      const q = p.getBoundingClientRect();
      [left, top, right, bottom] = [Math.max(left, q.left), Math.max(top, q.top), Math.min(right, q.right), Math.min(bottom, q.bottom)];
    }
    return { x: left, y: top + scrollY, w: right - left, h: bottom - top, radius, src: (el.currentSrc || (typeof el.src === 'string' && el.src) || (el.tagName === 'svg' ? 'svg' : 'background image')).split('/').pop().split('?')[0].slice(0, 60), broken: el.tagName === 'IMG' && el.complete && el.naturalWidth === 0 };
  }).filter((i) => i.w >= 24 && i.h >= 24 && i.x < width && i.x + i.w > 0);
  const name = (el) => el.tagName.toLowerCase() + (el.classList.length ? `.${[...el.classList].slice(0, 2).join('.')}` : '');
  const pageWidth = document.documentElement.scrollWidth;
  const wide = pageWidth > innerWidth + 1 ? [...document.querySelectorAll('body *')].filter((el) => el.getBoundingClientRect().right > innerWidth + 1 && visible(el)).slice(0, 3).map(name) : [];
  const up = (el, test) => { for (let p = el; p && p !== document.documentElement; p = p.parentElement) if (test(getComputedStyle(p), p)) return true; return false; };
  const slides = (el) => el.closest('.swiper,.slick-slider,.splide,[aria-roledescription="carousel"]') || up(el, (c, p) => p !== document.body && /auto|scroll/.test(c.overflowX));
  const cut = pageWidth > innerWidth + 1 ? [] : list.filter((b) => (b.x < -1 || b.x + b.w > innerWidth + 1) && !slides(b.g.el)).map((b) => b.text.trim());
  const shown = (el) => { const c = getComputedStyle(el); return parseFloat(c.fontSize) >= 2 && !/(, 0\)|^transparent)$/.test(c.color); };
  const still = list.filter((b) => shown(b.g.el) && !slides(b.g.el) && !up(b.g.el, (c) => c.position === 'fixed' || c.position === 'sticky'));
  const overlap = [];
  still.forEach((a, i) => still.slice(i + 1).forEach((b) => {
    if (a.g.el.contains(b.g.el) || b.g.el.contains(a.g.el)) return;
    const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (w > 4 && h > Math.min(a.h, b.h) * 0.4) overlap.push([a.text.trim(), b.text.trim()]);
  }));
  const headings = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(visible).map((h) => ({ level: Number(h.tagName[1]), text: h.textContent.trim().slice(0, 60) }));
  const fonts = [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/["']/g, ''));
  const canvas = [document.body, document.documentElement].map((el) => getComputedStyle(el).backgroundColor).find((c) => !/(^rgba\(.*,|\/) *0(\.0+)?\)$|^transparent$/.test(c)) || 'rgb(255, 255, 255)';
  const behavior = {
    sliders: document.querySelectorAll('.swiper,.slick-slider,.splide,[aria-roledescription="carousel"]').length,
    play: document.querySelectorAll('video,iframe[src*="youtube"],iframe[src*="vimeo"],iframe[src*="wistia"],[data-video-play]').length + [...document.querySelectorAll('button,a')].filter((e) => /\bplay\b/i.test(e.textContent + ' ' + (e.getAttribute('aria-label') || ''))).length,
    arrows: [...document.querySelectorAll('.btn-arrow')].filter(visible).map((e) => { const r = e.getBoundingClientRect(); return r.width / r.height; }),
  };
  return { behavior, blocks: list.map(({ text, x, y, w, h }) => ({ text, x, y, w, h })), images, broken: [...new Set(broken)], pageWidth, wide, cut, overlap, headings, fonts, height: document.documentElement.scrollHeight, background: canvas };
};

const measureInPage = (requests) => requests.map(({ block, start, end }) => {
  const { g } = window.__dq[block];
  const cs = getComputedStyle(g.el);
  const holders = (from) => {
    const found = [];
    for (let p = from; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      const s = getComputedStyle(p);
      const drawn = ['Top', 'Right', 'Bottom', 'Left'].filter((k) => parseFloat(s[`border${k}Width`]) > 0 && s[`border${k}Style`] !== 'none' && !/(^rgba\(.*,|\/) *0(\.0+)?\)$|^transparent$/.test(s[`border${k}Color`]));
      const filled = !/(^rgba\(.*,|\/) *0(\.0+)?\)$|^transparent$/.test(s.backgroundColor) || s.backgroundImage !== 'none';
      const border = drawn.length === 4 || (drawn.length > 0 && filled);
      if (!border && !filled) continue;
      const side = drawn.reduce((a, k) => (parseFloat(s[`border${k}Width`]) > parseFloat(s[`border${a}Width`]) ? k : a), drawn[0]);
      const r = p.getBoundingClientRect();
      const x = Math.max(0, r.left);
      found.push({ x, y: r.top + scrollY, w: Math.max(0, Math.min(innerWidth, r.right) - x), h: r.height, bg: s.backgroundColor, bgImage: s.backgroundImage !== 'none', radius: s.borderTopLeftRadius.endsWith('%') ? Math.min(r.width, r.height) * parseFloat(s.borderTopLeftRadius) / 100 : Math.min(parseFloat(s.borderTopLeftRadius) || 0, Math.min(r.width, r.height) / 2), borderWidth: border ? parseFloat(s[`border${side}Width`]) : 0, borderColor: border ? s[`border${side}Color`] : null, name: p.tagName.toLowerCase() + (p.classList.length ? `.${p.classList[0]}` : '') });
    }
    return found;
  };
  const styleOf = (el, pseudo) => {
    const s = getComputedStyle(el, pseudo);
    let alpha = pseudo ? parseFloat(s.opacity) : 1;
    for (let p = el; p; p = p.parentElement) alpha *= parseFloat(getComputedStyle(p).opacity);
    return { size: parseFloat(s.fontSize), weight: Number(s.fontWeight), family: s.fontFamily, lineHeight: parseFloat(s.lineHeight) || null, letterSpacing: parseFloat(s.letterSpacing) || 0, color: s.color, alpha, transform: s.textTransform };
  };
  if (g.field) {
    const r = g.el.getBoundingClientRect();
    const button = /^(submit|button|reset)$/.test(g.el.type);
    const style = styleOf(g.el, button || g.el.tagName === 'SELECT' ? undefined : '::placeholder');
    const left = r.left + parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft);
    const right = r.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight);
    const cy = g.el.tagName === 'TEXTAREA' ? r.top + scrollY + parseFloat(cs.borderTopWidth) + parseFloat(cs.paddingTop) + (style.lineHeight || style.size * 1.2) / 2 : r.top + scrollY + r.height / 2;
    return { ...style, field: true, left, right, center: (left + right) / 2, lines: 1, firstCy: cy, lastCy: cy, top: r.top + scrollY, bottom: r.bottom + scrollY, boxes: holders(g.el) };
  }
  const chars = g.chars.slice(start, end).filter((c) => c.n);
  const runs = [];
  chars.forEach((c) => { const last = runs[runs.length - 1]; if (last && last.n === c.n && last.to === c.i) last.to++; else runs.push({ n: c.n, from: c.i, to: c.i + 1 }); });
  const lines = [];
  const range = document.createRange();
  runs.forEach((run) => {
    range.setStart(run.n, run.from);
    range.setEnd(run.n, run.to);
    [...range.getClientRects()].filter((r) => r.width > 0.5).forEach((r) => {
      const cy = (r.top + r.bottom) / 2 + scrollY;
      const line = lines.find((l) => Math.abs(l.cy - cy) < r.height * 0.4);
      if (line) { line.left = Math.min(line.left, r.left); line.right = Math.max(line.right, r.right); } else lines.push({ cy, left: r.left, right: r.right, h: r.height });
    });
  });
  if (!lines.length) return null;
  lines.sort((a, b) => a.cy - b.cy);
  const main = [...runs].sort((a, b) => (b.to - b.from) - (a.to - a.from))[0].n.parentElement;
  const left = Math.min(...lines.map((l) => l.left));
  const right = Math.max(...lines.map((l) => l.right));
  return { ...styleOf(main), left, right, center: (left + right) / 2, lines: lines.length, firstCy: lines[0].cy, lastCy: lines[lines.length - 1].cy, top: lines[0].cy - lines[0].h / 2, bottom: lines[lines.length - 1].cy + lines[lines.length - 1].h / 2, boxes: holders(main) };
});

// Weights that the texts ask for, but that the web font on the page does not have: the browser draws another weight.
const weightsInPage = () => {
  const clean = (name) => name.replace(/["']/g, '').trim().toLowerCase();
  const number = (w) => (w === 'normal' ? 400 : w === 'bold' ? 700 : Number(w));
  const faces = {};
  document.fonts.forEach((f) => { const [from, to] = f.weight.split(' ').map(number); (faces[clean(f.family)] = faces[clean(f.family)] || []).push([from, to || from]); });
  const missing = new Map();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const el = walker.currentNode.parentElement;
    if (!walker.currentNode.data.trim() || !el.getClientRects().length) continue;
    const s = getComputedStyle(el);
    const family = s.fontFamily.split(',')[0];
    const has = faces[clean(family)];
    const weight = Number(s.fontWeight);
    if (has && !has.some(([from, to]) => weight >= from && weight <= to)) { const key = `${family.replace(/"/g, '')} ${weight}`; if (!missing.has(key)) missing.set(key, walker.currentNode.data.trim().slice(0, 40)); }
  }
  return [...missing].map(([font, text]) => `${font} ("${text}")`);
};

const findInPage = (selector) => { let el; try { el = document.querySelector(selector); } catch { return -1; } return el ? window.__dq.findIndex((b) => el === b.g.el || el.contains(b.g.el)) : -1; };

const openPage = async (browser, { url, width, ignore = [], shot }) => {
  const page = await browser.newPage({ viewport: { width, height: width >= 1920 ? 1080 : 900 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().replace(/\?[^\s'"]*/g, '').slice(0, 200)); });
  page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 200)));
  const res = await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  if (res && res.status() >= 400) { await page.close(); throw new Error(`the page answered ${res.status()}`); }
  await page.addStyleTag({ content: `${[...HIDE, ...ignore].join(',')}{display:none!important}*,*::before,*::after{animation-duration:0s!important;transition-duration:0s!important;transition-delay:0s!important}html{scroll-behavior:auto!important}` });
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight && y < 40000; y += 600) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); }
    scrollTo(0, 0);
    await document.fonts.ready;
    await Promise.all([...document.images].filter((i) => !i.complete).map((i) => new Promise((r) => { i.onload = i.onerror = r; setTimeout(r, 5000); })));
  });
  await page.waitForTimeout(200);
  const info = await page.evaluate(collectInPage, { width });
  info.weights = await page.evaluate(weightsInPage);
  await page.screenshot({ path: shot, fullPage: true });
  return { info, errors, measure: (requests) => page.evaluate(measureInPage, requests), find: (selector) => page.evaluate(findInPage, selector), interact: () => interactionChecks(page), menuLines: () => menuLines(page), close: () => page.close() };
};

// Between the phone menu and a wide screen the menu must stay on one line, not only at the widths that get a screenshot.
const MENU = 'header nav ul,header [class*="menu"] ul,header ul[class*="menu"]';
const menuLines = async (page, { from = 992, to = 1440, step = 16 } = {}) => {
  const before = page.viewportSize();
  const broken = [];
  for (let width = from; width <= to; width += step) {
    await page.setViewportSize({ width, height: before.height });
    const lines = await page.evaluate((selector) => {
      const list = [...document.querySelectorAll(selector)].find((ul) => !ul.parentElement.closest('ul') && ul.children.length > 1 && ul.checkVisibility({ visibilityProperty: true }) && getComputedStyle(ul).flexDirection !== 'column');
      if (!list) return 0;
      const tops = [...list.children].map((li) => { const walker = document.createTreeWalker(li, NodeFilter.SHOW_TEXT, (n) => (n.data.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP)); const text = walker.nextNode(); if (!text) return []; const r = document.createRange(); r.selectNodeContents(text); return [...r.getClientRects()].map((b) => Math.round(b.top / 4)); });
      return new Set(tops.flat()).size;
    }, MENU);
    if (lines > 1) broken.push(width);
  }
  await page.setViewportSize(before);
  return broken;
};

module.exports = { openPage };
