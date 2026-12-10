const path = require('path');

const WIDTHS = [1440, 991, 767, 360];

const runModules = async ({ open, add, shots, modulesUrl }) => {
  if (!modulesUrl) { add('modules', 'Modules page (Hero, Media + Text)', 'BLOCKED', 'QA – Auto Modules page was not created', ''); return; }
  for (const w of WIDTHS) {
    try {
      const { page } = await open(modulesUrl, w);
      const r = await page.evaluate(() => {
        const sec = (id) => document.querySelector(`#qa-${id}`);
        const box = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top + scrollY), b: Math.round(b.bottom + scrollY), w: Math.round(b.width) }; };
        const parts = (id) => { const s = sec(id); return s && { media: box(s.querySelector('.split-media, .hero-image')), text: box(s.querySelector('.split-content, .hero-card')), cls: s.className, cols: getComputedStyle(s.querySelector('.split-layout') || s).gridTemplateColumns }; };
        const heroImg = document.querySelector('#qa-hero-split img');
        const card = document.querySelector('#qa-hero-boxed .hero-card');
        const darkCard = document.querySelector('#qa-hero-boxed-dark .hero-card');
        const mtImg = document.querySelector('#qa-mt-left .split-media img');
        const facade = document.querySelector('#qa-mt-video [data-video]');
        return {
          ids: ['hero-split', 'hero-split-left', 'hero-boxed', 'hero-boxed-dark', 'hero-boxed-noimg', 'mt-left', 'mt-right-card', 'mt-top-box', 'mt-video'].filter((id) => !sec(id)),
          split: parts('hero-split'), splitLeft: parts('hero-split-left'), boxed: parts('hero-boxed'), mtLeft: parts('mt-left'), mtCard: parts('mt-right-card'), mtTop: parts('mt-top-box'),
          heroLoading: heroImg && [heroImg.getAttribute('loading'), heroImg.getAttribute('fetchpriority')],
          mtLoading: mtImg && mtImg.getAttribute('loading'),
          cardBg: card && getComputedStyle(card).backgroundColor,
          darkCls: sec('hero-boxed-dark') && sec('hero-boxed-dark').className,
          darkCardBg: darkCard && getComputedStyle(darkCard).backgroundColor,
          noImgEmpty: sec('hero-boxed-noimg') ? !sec('hero-boxed-noimg').querySelector('.hero-image') : null,
          cardPanel: (() => { const c = document.querySelector('#qa-mt-right-card .split-content'); return c && getComputedStyle(c).backgroundColor; })(),
          boxPanel: (() => { const c = document.querySelector('#qa-mt-top-box .split-layout'); return c && getComputedStyle(c).backgroundColor; })(),
          boxCls: sec('mt-top-box') && sec('mt-top-box').className,
          video: facade && { thumb: (facade.querySelector('img') || {}).src || '', play: !!facade.querySelector('[data-video-play]'), iframe: !!facade.querySelector('iframe'), ratio: Math.round((facade.getBoundingClientRect().width / facade.getBoundingClientRect().height) * 100) / 100 },
          pageScroll: document.documentElement.scrollWidth > window.innerWidth,
          bad: /\b(null|undefined|None)\b/.test(document.querySelector('main, body').innerText),
        };
      });
      const at = `@${w}px`;
      const J = JSON.stringify;
      const side = (p, mediaLeft) => p && p.media && p.text && (mediaLeft ? p.media.r <= p.text.l : p.text.r <= p.media.l);
      const above = (p, mediaFirst) => p && p.media && p.text && (mediaFirst ? p.media.b <= p.text.t : p.text.b <= p.media.t);
      add('modules', `All Hero and Media + Text QA sections render ${at}`, r.ids.length ? 'FAIL' : 'PASS', r.ids.length ? `missing ${r.ids.join(', ')}` : '', modulesUrl);
      add('modules', `No horizontal page scroll, no null/undefined text ${at}`, !r.pageScroll && !r.bad ? 'PASS' : 'FAIL', J({ pageScroll: r.pageScroll, bad: r.bad }), modulesUrl);
      if (w > 991) {
        add('modules', `Hero split: image right, 50/50; image left with 60/40 ${at}`, side(r.split, false) && side(r.splitLeft, true) && r.splitLeft.media.w < r.splitLeft.text.w ? 'PASS' : 'FAIL', J({ split: r.split, splitLeft: r.splitLeft }), modulesUrl);
        add('modules', `Hero boxed: image covers the section, card on top ${at}`, r.boxed && r.boxed.media && r.boxed.text && r.boxed.media.t <= r.boxed.text.t && r.boxed.media.b >= r.boxed.text.b ? 'PASS' : 'FAIL', J(r.boxed), modulesUrl);
        add('modules', `Media + Text: media left (plain), media right (card), media top (box) ${at}`, side(r.mtLeft, true) && side(r.mtCard, false) && above(r.mtTop, true) ? 'PASS' : 'FAIL', J({ mtLeft: r.mtLeft, mtCard: r.mtCard, mtTop: r.mtTop }), modulesUrl);
        add('modules', 'Hero image loads eagerly with high priority; Media + Text image is lazy', r.heroLoading && r.heroLoading[0] === 'eager' && r.heroLoading[1] === 'high' && r.mtLoading === 'lazy' ? 'PASS' : 'FAIL', J({ hero: r.heroLoading, mt: r.mtLoading }), modulesUrl);
        add('modules', 'Card / box use the panel color; text keeps the normal style', !/text-color-/.test((r.darkCls || '') + (r.boxCls || '')) && r.darkCardBg === 'rgb(11, 31, 58)' && r.boxPanel === 'rgb(11, 31, 58)' && r.cardBg === 'rgb(255, 255, 255)' ? 'PASS' : 'FAIL', J({ darkCls: r.darkCls, boxCls: r.boxCls, darkCardBg: r.darkCardBg, boxPanel: r.boxPanel, cardBg: r.cardBg, cardPanel: r.cardPanel }), modulesUrl);
        add('modules', 'Boxed hero without image renders no empty image wrapper', r.noImgEmpty ? 'PASS' : 'FAIL', String(r.noImgEmpty), modulesUrl);
        add('modules', 'Video: YouTube thumbnail + play button, nothing loaded before the click, 16:9', r.video && r.video.play && !r.video.iframe && r.video.thumb.includes('i.ytimg.com/vi/') && Math.abs(r.video.ratio - 1.78) < 0.03 ? 'PASS' : 'FAIL', J(r.video), modulesUrl);
        if (r.video && r.video.play) {
          await page.click('#qa-mt-video [data-video-play]');
          const played = await page.evaluate(() => { const f = document.querySelector('#qa-mt-video [data-video] iframe'); return f && { src: f.src, title: f.title, focused: document.activeElement === f }; });
          add('modules', 'Video: click loads the youtube-nocookie player with a title and moves focus to it', played && played.src.includes('youtube-nocookie.com/embed/') && played.title && played.focused ? 'PASS' : 'FAIL', J(played), modulesUrl);
        }
      } else {
        add('modules', `Stacked order: hero text first / image first, Media + Text media first / text first ${at}`, above(r.split, false) && above(r.splitLeft, true) && above(r.mtLeft, true) && above(r.mtCard, false) ? 'PASS' : 'FAIL', J({ split: r.split, splitLeft: r.splitLeft, mtLeft: r.mtLeft, mtCard: r.mtCard }), modulesUrl);
        if (w <= 767) add('modules', `Boxed hero: image above the card on mobile ${at}`, above(r.boxed, true) ? 'PASS' : 'FAIL', J(r.boxed), modulesUrl);
      }
      await page.screenshot({ path: path.join(shots, `modules-${w}.png`), fullPage: true });
      await page.close();
    } catch (err) {
      add('modules', `Modules checks @${w}px: check crashed`, 'FAIL', err.message.split('\n')[0], modulesUrl);
    }
  }
};

module.exports = { runModules };
