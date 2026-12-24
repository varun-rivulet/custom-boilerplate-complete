const CLICKABLE = 'a[href],button,summary,select,input[type=submit],input[type=button],[role=button]';
const PROPS = ['color', 'backgroundColor', 'backgroundImage', 'backgroundPosition', 'backgroundSize', 'borderTopColor', 'borderBottomColor', 'borderTopWidth', 'borderBottomWidth', 'outlineStyle', 'outlineWidth', 'outlineColor', 'boxShadow', 'opacity', 'transform', 'filter', 'textDecorationLine', 'textDecorationColor', 'fill', 'stroke', 'scale', 'translate', 'width', 'height', 'visibility'];

// What an element, its content and its two nearest wrappers look like right now, as one string per part.
const look = (el, props) => {
  const parts = [el, ...[...el.querySelectorAll('*')].slice(0, 40)];
  for (let p = el.parentElement, i = 0; p && i < 2 && p !== document.body; p = p.parentElement, i++) if (p.querySelectorAll('a[href],button,input,select').length === 1) parts.push(p);
  return parts.flatMap((n) => [null, '::before', '::after'].map((pseudo) => { const c = getComputedStyle(n, pseudo); return pseudo && c.content === 'none' ? '' : props.map((k) => c[k]).join('|'); })).join('\n');
};

const describe = (el) => {
  const text = (el.innerText || el.value || el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 50);
  const area = el.closest('header,footer,section,nav,main');
  const picture = el.querySelector('img');
  const r = el.getBoundingClientRect();
  return {
    text: text || (picture && picture.alt) || el.className.toString().split(' ')[0] || el.tagName.toLowerCase(),
    area: area ? (area.id || area.classList[0] || area.tagName.toLowerCase()) : 'page',
    logo: Boolean(picture) && !(el.innerText || '').trim() && Boolean(el.closest('header,footer')),
    shown: r.width > 2 && r.height > 2 && el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !el.disabled,
  };
};

// Every link, button and field that can be clicked must look different under the mouse and with keyboard focus.
const interactionChecks = async (page) => {
  const rows = [];
  const count = { hover: 0, focus: 0 };
  const failed = { hover: new Map(), focus: new Map() };
  await page.keyboard.press('Tab');
  for (const el of await page.$$(CLICKABLE)) {
    const info = await el.evaluate(describe);
    if (!info.shown || info.logo) continue;
    await page.mouse.move(0, 0);
    await el.scrollIntoViewIfNeeded().catch(() => {});
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    const before = await el.evaluate(look, PROPS);
    const note = (kind, changed) => { count[kind]++; if (!changed) { const key = `${info.area}: ${info.text}`; failed[kind].set(key, (failed[kind].get(key) || 0) + 1); } };
    if (await el.hover({ timeout: 1500 }).then(() => true, () => false)) note('hover', await el.evaluate(look, PROPS) !== before);
    await page.mouse.move(0, 0);
    const focused = await el.evaluate((n) => { n.focus({ preventScroll: true }); return document.activeElement === n; });
    if (focused) note('focus', await el.evaluate(look, PROPS) !== before);
  }
  const text = { hover: 'nothing changes under the mouse', focus: 'nothing shows with keyboard focus' };
  for (const kind of ['hover', 'focus']) {
    if (!count[kind]) continue;
    failed[kind].forEach((n, item) => rows.push({ status: 'FAIL', area: kind, item, detail: `${text[kind]}${n > 1 ? ` (${n} times)` : ''}` }));
    if (!failed[kind].size) rows.push({ status: 'PASS', area: kind, item: 'Clickable elements', detail: `all ${count[kind]} change ${kind === 'hover' ? 'under the mouse' : 'with keyboard focus'}` });
  }
  return rows;
};

module.exports = { interactionChecks };
