const fs = require('fs');
const path = require('path');
const { chromiumPath } = require('../lib/browser');
const { SITE_URL } = require('../config');

const THRESHOLDS = { accessibility: 95, 'best-practices': 90, seo: 90 };
const SKIPPED = { seo: ['is-crawlable'] };
const SKIP_NOTE = { 'is-crawlable': 'QA pages are noindex on purpose' };
const METRICS = ['first-contentful-paint', 'largest-contentful-paint', 'total-blocking-time', 'cumulative-layout-shift', 'speed-index'];

const THEME_URL = [/\/hub_generated\/(template|module)_assets\//, /custom-boilerplate/, /\/hubfs\//, /\/hs-fs\/hubfs\//, /use\.typekit\.net|p\.typekit\.net/, /\/_hcms\/googlefonts\//];
const HUBSPOT_URL = [/hs-scripts|hs-analytics|hs-banner|hscollectedforms|hsadspixel|usemessages|hsappstatic|hsforms|hubspot\.(com|net)|hs-sites[^/]*\/_hcms\/|\/hs\/hsstatic\/|hscta|hs-embed|hubspotusercontent/];
const HUBSPOT_NODE = /hs-eu|hs-banner|hs-cookie|hs-web-interactive|leadin|hs-form-iframe/;
const FORM_NODE = /hs-form|hsForm|hs_[a-z]+|hs-input|hs-button|submitted-message/;

const classifyUrl = (u) => {
  if (!u || /^data:/.test(u)) return null;
  if (HUBSPOT_URL.some((re) => re.test(u))) return 'hubspot';
  if (THEME_URL.some((re) => re.test(u))) return 'theme';
  if (u.split('?')[0].replace(/\/$/, '').startsWith(SITE_URL)) return 'theme';
  return 'third-party';
};

const itemsOf = (details) => {
  if (!details) return [];
  if (Array.isArray(details.items)) {
    return details.items.flatMap((it) => (it && it.items && Array.isArray(it.items) ? [it, ...it.items] : [it]));
  }
  return [];
};

const attribute = (audit) => {
  const counts = {};
  const samples = [];
  for (const it of itemsOf(audit.details)) {
    if (!it) continue;
    const url = it.url || (it.source && it.source.url) || null;
    const node = it.node || null;
    let who = null; let what = '';
    if (url) { who = classifyUrl(url); what = url.replace(SITE_URL, '').slice(0, 90); }
    else if (node && (node.selector || node.snippet)) {
      const sel = `${node.selector || ''} ${node.snippet || ''}`;
      who = HUBSPOT_NODE.test(sel) ? 'hubspot' : FORM_NODE.test(sel) ? 'hubspot form markup' : 'theme';
      what = (node.selector || node.snippet || '').slice(-80);
    }
    if (!who) continue;
    counts[who] = (counts[who] || 0) + 1;
    if (samples.length < 4) samples.push(`${who}: ${what}`);
  }
  const owners = Object.keys(counts);
  const owner = !owners.length ? 'unattributed' : owners.length === 1 ? owners[0] : `mixed (${owners.map((o) => `${o} ${counts[o]}`).join(', ')})`;
  return { owner, samples };
};

const isFailing = (a) => a && a.score !== null && a.score < 0.9 && !['notApplicable', 'manual', 'informative', 'error'].includes(a.scoreDisplayMode);

const categoryReport = (lhr, id) => {
  const cat = lhr.categories[id];
  const skipped = SKIPPED[id] || [];
  const refs = cat.auditRefs.filter((r) => !skipped.includes(r.id));
  let w = 0; let sum = 0;
  for (const r of refs) {
    const a = lhr.audits[r.id];
    if (!r.weight || !a || a.score === null || ['notApplicable', 'manual', 'informative', 'error'].includes(a.scoreDisplayMode)) continue;
    w += r.weight; sum += r.weight * a.score;
  }
  const score = Math.round((skipped.length ? (w ? sum / w : 0) : cat.score) * 100);
  const failing = cat.auditRefs
    .filter((r) => (id === 'performance' ? true : r.weight > 0) && isFailing(lhr.audits[r.id]))
    .filter((r) => !(id === 'performance' && METRICS.includes(r.id)))
    .map((r) => { const a = lhr.audits[r.id]; return { id: r.id, title: a.title, score: a.score, display: a.displayValue || '', skipped: skipped.includes(r.id), ...attribute(a) }; });
  return { raw: Math.round(cat.score * 100), score, failing };
};

const fmtAudit = (f) => `${f.id}${f.display ? ` (${f.display})` : ''} [${f.owner}]${f.skipped ? ` (skipped: ${SKIP_NOTE[f.id] || ''})` : ''}${f.samples.length ? `: ${f.samples.join(' ; ')}` : ''}`;

const lighthouseTargets = (seeded) => {
  const pageOf = (name) => seeded.pages.find((p) => p.name.endsWith(name));
  const url = (p) => p && (p.url || `${SITE_URL}/${p.slug}`);
  const post = seeded.posts.find((p) => p.url);
  return [
    ['Base Module', url(pageOf('Base Module'))],
    ['Form', url(pageOf('Form'))],
    ['Landing', url(pageOf('Landing'))],
    ['Blog post', post && post.url],
    ['Blog listing', seeded.blog && seeded.blog.absoluteUrl],
  ].filter(([, u]) => u);
};

const runLighthouse = async ({ seeded, outDir, log }) => {
  const results = [];
  const add = (title, status, detail, page, extra = {}) => { results.push({ check: 'lighthouse', title, status, detail, page, browser: 'chromium', ...extra }); log(`[${status}] lighthouse ${title}${detail ? ` - ${detail.slice(0, 160)}` : ''}`); };
  const dir = path.join(outDir, 'lighthouse');
  fs.mkdirSync(dir, { recursive: true });
  const { default: lighthouse } = await import('lighthouse');
  const { default: desktopConfig } = await import('lighthouse/core/config/desktop-config.js');
  const chromeLauncher = await import('chrome-launcher');
  const chrome = await chromeLauncher.launch({ chromePath: chromiumPath(), chromeFlags: ['--headless=new', '--no-first-run'] });
  try {
    for (const [label, url] of lighthouseTargets(seeded)) {
      for (const formFactor of ['desktop', 'mobile']) {
        const at = `${label} (${formFactor})`;
        let res;
        try {
          res = await lighthouse(`${url}${url.includes('?') ? '&' : '?'}qa=${Date.now()}`, { port: chrome.port, output: 'html', logLevel: 'error', onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'] }, formFactor === 'desktop' ? desktopConfig : undefined);
        } catch (err) {
          add(`Run ${at}`, 'FAIL', `Lighthouse error: ${err.message}`, url);
          continue;
        }
        const { lhr } = res;
        const file = path.join(dir, `${label.toLowerCase().replace(/\s+/g, '-')}-${formFactor}.html`);
        fs.writeFileSync(file, res.report);
        if (lhr.runtimeError) { add(`Run ${at}`, 'FAIL', `${lhr.runtimeError.code}: ${lhr.runtimeError.message}`, url); continue; }
        const cats = {};
        for (const id of ['performance', 'accessibility', 'best-practices', 'seo']) cats[id] = categoryReport(lhr, id);
        const scores = { label, formFactor, url, file, ...Object.fromEntries(Object.entries(cats).map(([k, v]) => [k, v.score])), seoRaw: cats.seo.raw };
        for (const id of ['accessibility', 'best-practices', 'seo']) {
          const c = cats[id];
          const ok = c.score >= THRESHOLDS[id];
          const failing = c.failing.filter((f) => !f.skipped);
          const skippedNote = (SKIPPED[id] || []).map((s) => `${s} skipped (${SKIP_NOTE[s]}; raw score ${c.raw})`).join('; ');
          add(`${id} ${at} ≥ ${THRESHOLDS[id]}`, ok ? 'PASS' : 'FAIL', [`score ${c.score}`, skippedNote, failing.map(fmtAudit).join(' | ')].filter(Boolean).join('; '), url, id === 'accessibility' ? { scores } : {});
        }
        const p = cats.performance;
        const metrics = METRICS.map((m) => `${m.replace(/-/g, ' ').replace('first contentful paint', 'FCP').replace('largest contentful paint', 'LCP').replace('total blocking time', 'TBT').replace('cumulative layout shift', 'CLS').replace('speed index', 'SI')} ${lhr.audits[m] ? lhr.audits[m].displayValue : '-'}`).join(', ');
        const lcpEl = lhr.audits['largest-contentful-paint-element'];
        const lcpNode = lcpEl && itemsOf(lcpEl.details).map((i) => i.node && i.node.selector).find(Boolean);
        add(`performance ${at} (INFO, not gated)`, 'INFO', [`score ${p.score}`, metrics, lcpNode ? `LCP element ${lcpNode.slice(-70)}` : '', p.failing.map(fmtAudit).join(' | ')].filter(Boolean).join('; '), url);
      }
    }
  } finally {
    await chrome.kill();
  }
  return results;
};

module.exports = { runLighthouse, THRESHOLDS };
