const path = require('path');
const { near } = require('./helpers');

const BADGE = 'hs-cmsf-branding, #hs-cmsf-branding, [class*="cmsf-branding"]';

const resolveVar = (page, name, scopeSel) => page.evaluate(({ name, scopeSel }) => {
  const scope = (scopeSel && document.querySelector(scopeSel)) || document.body;
  const probe = document.createElement('span');
  probe.style.color = `var(${name})`;
  scope.appendChild(probe);
  const v = getComputedStyle(probe).color;
  probe.remove();
  return v;
}, { name, scopeSel });

const runMenuSettings = async ({ open, add, shots, baseUrl, hfUrl }) => {
  const safe = async (check, name, fn) => {
    try { await fn(); } catch (err) { add(check, `${name}: check crashed`, 'FAIL', err.message.split('\n')[0]); }
  };
  await safe(17, 'Desktop Simple menu checks', async () => {
    const { page } = await open(baseUrl, 1440);
    const hoverText = await resolveVar(page, '--header-dd-hover-text');
    const hoverBg = await resolveVar(page, '--header-dd-hover-bg');
    const top = page.locator('header.site-header .site-header-item.has-children').first();
    await top.hover(); await page.waitForTimeout(450);
    const geo = await page.evaluate(() => {
      const h = document.querySelector('header.site-header');
      const inner = h.querySelector('.site-header-inner');
      const dd = h.querySelector('.site-header-item.is-open > .site-header-dropdown');
      const logo = h.querySelector('.site-header-logo img');
      const cta = h.querySelector('.site-header-cta .btn');
      const cs = dd && getComputedStyle(dd);
      const space = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--space-paragraph'));
      return {
        hb: h.getBoundingClientRect().bottom, bw: parseFloat(getComputedStyle(h).borderBottomWidth),
        ddTop: dd && dd.getBoundingClientRect().top, style: cs && cs.borderTopStyle, styleVar: getComputedStyle(h).getPropertyValue('--header-dd-border-style').trim(),
        innerH: inner.getBoundingClientRect().height, want: Math.max(logo ? logo.getBoundingClientRect().height : 0, cta ? cta.getBoundingClientRect().height : 0) + space * 2,
      };
    });
    add(17, 'Simple dropdown starts at the header bottom edge (like Mega)', geo.ddTop !== null && near(geo.ddTop, geo.hb - geo.bw, 1) ? 'PASS' : 'FAIL', `dropdown top ${geo.ddTop}, header bottom ${geo.hb} (border ${geo.bw})`, baseUrl);
    add(17, 'Header height = tallest of logo/button + 2 × paragraph spacing', near(geo.innerH, geo.want, 1) ? 'PASS' : 'FAIL', `inner ${geo.innerH} want ${geo.want}`, baseUrl);
    add(17, 'Drop-down border style follows Theme settings (border field style)', geo.style && geo.style === (geo.styleVar || 'solid') ? 'PASS' : 'FAIL', `${geo.style} (setting ${geo.styleVar})`, baseUrl);

    const lvl2 = page.locator('.site-header-item.is-open .site-header-dropdown a.site-header-sublink').first();
    const before = await lvl2.evaluate((el) => ({ c: getComputedStyle(el).color, bg: getComputedStyle(el).backgroundColor }));
    await lvl2.hover(); await page.waitForTimeout(450);
    const after = await lvl2.evaluate((el) => ({ c: getComputedStyle(el).color, bg: getComputedStyle(el).backgroundColor }));
    add(17, 'Level 2 hover: hover text + hover background from Theme settings', after.c === hoverText && after.bg === hoverBg && before.bg !== after.bg ? 'PASS' : 'FAIL', JSON.stringify({ before, after, want: { c: hoverText, bg: hoverBg } }), baseUrl);

    const sub = page.locator('.site-header-item.is-open .site-header-subitem.has-children').first();
    if (await sub.count()) {
      await sub.hover(); await page.waitForTimeout(450);
      const fly = await sub.evaluate((el) => { const f = el.querySelector(':scope > .site-header-flyout'); const r = f.getBoundingClientRect(); const s = el.getBoundingClientRect(); return { vis: getComputedStyle(f).visibility, op: getComputedStyle(f).opacity, side: el.classList.contains('is-flip') ? 'left' : 'right', touches: el.classList.contains('is-flip') ? Math.abs(r.right - s.left) : Math.abs(r.left - s.right), inView: r.right <= document.documentElement.clientWidth && r.left >= 0 }; });
      add(17, 'Level 3 (Simple): flyout opens beside its level-2 item on hover, inside the viewport', fly.vis === 'visible' && fly.op === '1' && fly.touches <= 2 && fly.inView ? 'PASS' : 'FAIL', JSON.stringify(fly), baseUrl);
      const lvl3 = sub.locator('.site-header-flyout a.site-header-sublink').first();
      await lvl3.hover(); await page.waitForTimeout(450);
      const l3 = await lvl3.evaluate((el) => ({ c: getComputedStyle(el).color, bg: getComputedStyle(el).backgroundColor }));
      const parentRow = await sub.evaluate((el) => getComputedStyle(el.querySelector(':scope > .site-header-subitem-row > *')).backgroundColor);
      add(17, 'Level 3 hover: hover colors; its level-2 parent stays highlighted', l3.c === hoverText && l3.bg === hoverBg && parentRow === hoverBg ? 'PASS' : 'FAIL', JSON.stringify({ l3, parentRow }), baseUrl);
      await page.screenshot({ path: path.join(shots, 'menu-simple-level3-hover-1440.png'), clip: { x: 0, y: 0, width: 1440, height: 360 } });

      await page.mouse.move(5, 700); await page.waitForTimeout(600);
      const topToggle = page.locator('header.site-header .site-header-item.has-children').first().locator(':scope > .site-header-item-row [data-header-sub-toggle]');
      await topToggle.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
      const subToggle = page.locator('.site-header-item.is-open .site-header-subitem.has-children [data-header-sub-toggle]').first();
      await subToggle.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(300);
      const kOpen = await page.evaluate(() => ({ sub: !!document.querySelector('.site-header-subitem.is-open'), top: !!document.querySelector('.site-header-item.is-open'), exp: document.activeElement.getAttribute('aria-expanded') }));
      await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      const kEsc = await page.evaluate(() => ({ sub: !!document.querySelector('.site-header-subitem.is-open'), top: !!document.querySelector('.site-header-item.is-open'), focusOnSubToggle: document.activeElement.classList.contains('site-header-subtoggle') || document.activeElement.classList.contains('site-header-sublink') }));
      add(17, 'Level 3 keyboard: Enter opens, Escape closes only the innermost level and returns focus', kOpen.sub && kOpen.top && kOpen.exp === 'true' && !kEsc.sub && kEsc.top && kEsc.focusOnSubToggle ? 'PASS' : 'FAIL', JSON.stringify({ kOpen, kEsc }), baseUrl);
      await page.keyboard.press('Escape');
    } else add(17, 'Level 3 (Simple) flyout', 'BLOCKED', 'QA – Menu has no 3rd-level items', baseUrl);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    const rm = await page.evaluate(() => { const f = document.querySelector('.site-header-flyout'); const b = document.querySelector('.btn-arrow'); return { fly: f ? getComputedStyle(f).transitionDuration : 'none', arrow: b ? getComputedStyle(b).transitionDuration : 'none' }; });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    add(17, 'Reduced motion: flyout and button arrow have no transition', rm.fly.split(',').every((d) => d.trim() === '0s' || d === 'none') && rm.arrow.split(',').every((d) => d.trim() === '0s' || d === 'none') ? 'PASS' : 'FAIL', JSON.stringify(rm), baseUrl);
    await page.close();
  });

  for (const w of [991, 767, 360]) await safe(17, `Mobile menu at ${w}px`, async () => {
    const { page } = await open(baseUrl, w);
    await page.click('header.site-header [data-header-toggle]'); await page.waitForTimeout(700);
    const m = await page.evaluate((badgeSel) => {
      const panel = document.querySelector('header.site-header .site-header-panel');
      const first = panel.querySelector('.site-header-item');
      const link = panel.querySelector('a.site-header-link');
      const cta = panel.querySelector('.site-header-cta .btn');
      panel.scrollTop = panel.scrollHeight;
      const pr = panel.getBoundingClientRect(); const fr = first.getBoundingClientRect();
      const cr = cta && cta.getBoundingClientRect();
      const badge = document.querySelector(badgeSel); const br = badge && badge.getBoundingClientRect();
      const overlap = !!(cr && br && br.width && cr.left < br.right && cr.right > br.left && cr.top < br.bottom && cr.bottom > br.top);
      return { gapTop: Math.round(fr.top - pr.top), bar: link ? getComputedStyle(link, '::after').display : 'none', cta: cr ? { top: Math.round(cr.top), bottom: Math.round(cr.bottom), vh: window.innerHeight, width: Math.round(cr.width), panelW: Math.round(pr.width) } : null, badge: !!br, overlap };
    }, BADGE);
    add(17, `Mobile menu at ${w}px: items start at the top of the panel`, m.gapTop <= 2 ? 'PASS' : 'FAIL', `first item ${m.gapTop}px below the panel top`, baseUrl);
    add(17, `Mobile menu at ${w}px: header button fully visible, not under the HubSpot badge`, m.cta && m.cta.bottom <= m.cta.vh && !m.overlap ? 'PASS' : 'FAIL', JSON.stringify(m.cta) + ` badge ${m.badge} overlap ${m.overlap}`, baseUrl);
    add(17, `Mobile menu at ${w}px: no grow-bar underline on menu links`, m.bar === 'none' ? 'PASS' : 'FAIL', m.bar, baseUrl);
    await page.evaluate(() => { document.querySelector('header.site-header .site-header-panel').scrollTop = 0; });
    const t1 = page.locator('header.site-header .site-header-panel .site-header-item.has-children > .site-header-item-row [data-header-sub-toggle]').first();
    await t1.click(); await page.waitForTimeout(300);
    const t2 = page.locator('header.site-header .site-header-item.is-open .site-header-subitem.has-children [data-header-sub-toggle]').first();
    let l3 = false;
    if (await t2.count()) { await t2.click(); await page.waitForTimeout(300); l3 = await page.evaluate(() => { const f = document.querySelector('.site-header-subitem.is-open > .site-header-flyout'); return !!f && getComputedStyle(f).display !== 'none' && f.getBoundingClientRect().height > 0; }); }
    add(17, `Mobile menu at ${w}px: level 2 and level 3 open as nested accordions`, l3 ? 'PASS' : 'FAIL', '', baseUrl);
    const sub = page.locator('header.site-header .site-header-flyout a.site-header-sublink').first();
    if (await sub.count()) { await sub.hover(); await page.waitForTimeout(400); }
    await page.screenshot({ path: path.join(shots, `menu-mobile-${w}.png`) });
    await page.close();
  });

  if (hfUrl) await safe(17, 'Header/Footer variants page checks', async () => {
    const { page } = await open(hfUrl, 1440);
    const simpleArrow = await page.evaluate(() => [...document.querySelectorAll('header.site-header:not([data-mega])')].filter((h) => !h.querySelector('.site-header-nav') && h.querySelector('.btn-arrow')).length);
    const megaIdx = await page.evaluate(() => [...document.querySelectorAll('header.site-header')].findIndex((h) => h.hasAttribute('data-mega')));
    if (megaIdx >= 0) {
      await page.addStyleTag({ content: 'header.site-header:not([data-mega]){display:none}' });
      const mega = page.locator('header.site-header').nth(megaIdx);
      await mega.scrollIntoViewIfNeeded();
      await mega.locator('.site-header-item.has-children').first().hover(); await page.waitForTimeout(500);
      const hoverText = await resolveVar(page, '--header-dd-hover-text');
      const hoverBg = await resolveVar(page, '--header-dd-hover-bg');
      const heading = mega.locator('.site-header-item.is-open a.site-header-mega-heading').first();
      await heading.hover(); await page.waitForTimeout(450);
      const h = await heading.evaluate((el) => ({ c: getComputedStyle(el).color, bg: getComputedStyle(el).backgroundColor }));
      const link = mega.locator('.site-header-item.is-open a.site-header-mega-link').first();
      await link.hover(); await page.waitForTimeout(450);
      const l = await link.evaluate((el) => ({ c: getComputedStyle(el).color, bg: getComputedStyle(el).backgroundColor }));
      add(17, 'Mega: column heading and link hover use the hover colors', h.c === hoverText && h.bg === hoverBg && l.c === hoverText && l.bg === hoverBg ? 'PASS' : 'FAIL', JSON.stringify({ h, l, want: { c: hoverText, bg: hoverBg } }), hfUrl);
      const box = await mega.boundingBox();
      await page.screenshot({ path: path.join(shots, 'menu-mega-hover-1440.png'), clip: { x: 0, y: Math.max(0, box.y), width: 1440, height: 420 } });
      const arrow = await mega.locator('.site-header-cta .btn.has-arrow .btn-arrow').count();
      add(20, 'Header button arrow option renders (Header)', arrow === 1 ? 'PASS' : 'FAIL', `${arrow} arrow`, hfUrl);
    } else add(17, 'Mega hover states', 'BLOCKED', 'no Mega header on the Header/Footer variants page', hfUrl);
    add(20, 'Header button arrow option renders (Header – Simple)', simpleArrow >= 1 ? 'PASS' : 'FAIL', `${simpleArrow} Header – Simple with arrow`, hfUrl);
    const minimal = await page.evaluate(() => { const f = [...document.querySelectorAll('footer.site-footer')].find((x) => /QA minimal/.test(x.textContent)); return f ? { cls: f.className, pt: getComputedStyle(f).paddingTop } : null; });
    add(18, 'Footer padding preset Small (section-pt-s / section-pb-s)', minimal && /section-pt-s/.test(minimal.cls) && near(parseFloat(minimal.pt), 72) ? 'PASS' : 'FAIL', JSON.stringify(minimal), hfUrl);
    await page.close();
  });

  for (const w of [1440, 360]) await safe('tables', `Theme settings render at ${w}px`, async () => {
    const { page } = await open(baseUrl, w);
    const r = await page.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      const probe = (v) => { const s = document.createElement('span'); s.style.color = `var(${v})`; document.body.appendChild(s); const c = getComputedStyle(s).color; s.remove(); return c; };
      const sec = document.querySelector('#qa-table');
      const wrap = sec && sec.querySelector('.table-scroll');
      const th = sec && sec.querySelector('th'); const td = sec && sec.querySelector('td');
      const wide = sec && sec.querySelectorAll('.table-scroll')[1];
      const arrows = [...document.querySelectorAll('#qa-arrow .has-arrow')].map((a) => !!a.querySelector('.btn-arrow'));
      const pt = (id) => { const e = document.querySelector(id); return e ? parseFloat(getComputedStyle(e).paddingTop) : null; };
      const f = [...document.querySelectorAll('footer.site-footer')].pop();
      const fl = f && f.querySelector('.site-footer-list a'); const fs = f && f.querySelector('.site-footer-social a');
      const fd = f && f.querySelector('.site-footer-description'); const fc = f && f.querySelector('.site-footer-copyright');
      return {
        wrappers: sec ? sec.querySelectorAll('.table-scroll').length : 0,
        th: th && { bg: getComputedStyle(th).backgroundColor, c: getComputedStyle(th).color, pad: getComputedStyle(th).padding, border: `${getComputedStyle(th).borderTopWidth} ${getComputedStyle(th).borderTopStyle} ${getComputedStyle(th).borderTopColor}` },
        td: td && { c: getComputedStyle(td).color, pad: getComputedStyle(td).padding },
        want: { headBg: probe('--table-head-bg'), headText: probe('--table-head-text'), text: probe('--table-text'), border: probe('--table-border'), pad: root.getPropertyValue('--table-pad').trim() },
        wideScrolls: wide ? wide.scrollWidth > wide.clientWidth : null,
        pageScroll: document.documentElement.scrollWidth > window.innerWidth,
        arrows, presetS: pt('#qa-preset-s'), presetL: pt('#qa-preset-l'), padS: parseFloat(root.getPropertyValue('--section-pad-s')), padL: parseFloat(root.getPropertyValue('--section-pad-l')),
        footer: f && { link: fl && getComputedStyle(fl).color, social: fs && getComputedStyle(fs).color, socialBorder: fs && getComputedStyle(fs).borderTopColor, desc: fd && getComputedStyle(fd).color, copy: fc && getComputedStyle(fc).color, wantLink: probe('--footer-link'), wantDesc: probe('--footer-description'), wantCopy: probe('--footer-copyright'), text: probe('--footer-text') },
      };
    });
    const at = `at ${w}px`;
    if (r.wrappers) {
      const ok = r.th.bg === r.want.headBg && r.th.c === r.want.headText && r.td.c === r.want.text && r.th.pad === r.want.pad && r.th.border.endsWith(r.want.border);
      add('tables', `Rich-text tables follow Theme settings → Tables ${at}`, ok ? 'PASS' : 'FAIL', JSON.stringify({ th: r.th, td: r.td, want: r.want }), baseUrl);
      add('tables', `Wide table scrolls inside its wrapper, page has no horizontal scroll ${at}`, !r.pageScroll && (w > 767 || r.wideScrolls) ? 'PASS' : 'FAIL', JSON.stringify({ wideScrolls: r.wideScrolls, pageScroll: r.pageScroll }), baseUrl);
    } else add('tables', `Table section rendered ${at}`, 'FAIL', 'no .table-scroll wrapper in #qa-table', baseUrl);
    if (w === 1440) {
      add(20, 'Base Module button arrow option (3 with arrow, 1 without)', r.arrows.length === 3 && r.arrows.every(Boolean) ? 'PASS' : 'FAIL', JSON.stringify(r.arrows), baseUrl);
      const a = page.locator('#qa-arrow .btn.has-arrow').first();
      await a.hover(); await page.waitForTimeout(350);
      const tf = await a.locator('.btn-arrow').evaluate((el) => getComputedStyle(el).transform);
      add(20, 'Button arrow slides 4px on hover', /matrix\(1, 0, 0, 1, 4, 0\)/.test(tf) ? 'PASS' : 'FAIL', tf, baseUrl);
      if (r.footer) {
        const fOk = r.footer.link === r.footer.wantLink && r.footer.social === r.footer.wantLink && r.footer.socialBorder === r.footer.wantLink && r.footer.desc === r.footer.wantDesc && r.footer.copy === r.footer.wantCopy && r.footer.wantLink === r.footer.text && r.footer.wantDesc === r.footer.text && r.footer.wantCopy === r.footer.text;
        add(18, 'Footer link (incl. social icons and their border), description and copyright colors follow Theme settings (default = footer text)', fOk ? 'PASS' : 'FAIL', JSON.stringify(r.footer), baseUrl);
      }
    }
    add(6, `Padding presets Small / Large ${at}`, near(r.presetS, r.padS) && near(r.presetL, r.padL) ? 'PASS' : 'FAIL', `S ${r.presetS} want ${r.padS}; L ${r.presetL} want ${r.padL}`, baseUrl);
    const tbl = page.locator('#qa-table');
    if (await tbl.count()) await tbl.screenshot({ path: path.join(shots, `table-${w}.png`) });
    const arr = page.locator('#qa-arrow');
    if (await arr.count()) await arr.screenshot({ path: path.join(shots, `arrow-${w}.png`) });
    await page.close();
  });
};

module.exports = { runMenuSettings };
