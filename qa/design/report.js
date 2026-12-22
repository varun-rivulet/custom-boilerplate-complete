const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const ORDER = ['FAIL', 'BLOCKED', 'MANUAL', 'INFO', 'PASS'];
const html = (s) => String(s === undefined || s === null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const cell = (s) => String(s || '').replace(/\|/g, '\\|').replace(/\s+/g, ' ');
const count = (rows) => rows.reduce((a, r) => ({ ...a, [r.status]: (a[r.status] || 0) + 1 }), {});
const countText = (rows) => ORDER.filter((s) => count(rows)[s]).map((s) => `${s} ${count(rows)[s]}`).join(', ');

const groupFails = (rows) => {
  const groups = new Map();
  rows.filter((r) => r.status === 'FAIL').forEach((r) => {
    const gap = r.area === 'vertical spacing' && r.detail.match(/\(([+-][\d.]+)\)$/);
    const key = `${r.area}: ${gap ? `the gap above is about ${Math.abs(Math.round(gap[1]))}px too ${gap[1] > 0 ? 'large' : 'small'}` : r.detail.replace(/^(Different text on the page|Design text not found on the page).*/, '$1')}`;
    groups.set(key, [...(groups.get(key) || []), r.item]);
  });
  return [...groups].filter(([, items]) => items.length > 1).sort((a, b) => b[1].length - a[1].length).slice(0, 10).map(([key, items]) => `${key} (${items.length} places, for example ${items[0]})`);
};

const numbered = (frame) => {
  let n = 0;
  const marks = new Map();
  frame.rows.filter((r) => r.status === 'FAIL' && r.at).forEach((r) => {
    const key = `${r.at.design && r.at.design.id}|${r.item}`;
    if (!marks.has(key)) marks.set(key, { n: ++n, at: r.at });
    r.mark = marks.get(key).n;
  });
  return [...marks.values()];
};

const sheetHtml = (frame, marks, scale) => {
  const side = (title, img, key) => `<div class="side"><b>${title}</b><div class="pic" style="width:${frame.width * scale}px">${img ? `<img src="${html(img)}" style="width:${frame.width * scale}px">` : '<p>No picture of the design was given.</p>'}${marks.filter((m) => m.at[key]).map((m) => { const b = m.at[key]; return `<i style="left:${b.x * scale - 3}px;top:${b.y * scale - 3}px;width:${b.w * scale + 6}px;height:${b.h * scale + 6}px"><u>${m.n}</u></i>`; }).join('')}</div></div>`;
  return `<div class="sheet">${side('Design', frame.designImage, 'design')}${side('Page', frame.pageImage, 'page')}</div>`;
};

const CSS = 'body{font:15px/1.5 system-ui,sans-serif;margin:24px;color:#1f2937;background:#fff}table{border-collapse:collapse;width:100%;margin:12px 0 32px}td,th{border:1px solid #cbd5e1;padding:6px 10px;text-align:left;vertical-align:top}.FAIL{color:#b91c1c;font-weight:600}.PASS{color:#166534}.BLOCKED,.MANUAL{color:#92400e;font-weight:600}.sheet{display:flex;gap:16px;align-items:flex-start}.side b{display:block;margin:4px 0}.pic{position:relative;outline:1px solid #cbd5e1;overflow:hidden}.pic img{display:block}.pic i{position:absolute;border:2px solid #dc2626;box-sizing:border-box}.pic u{position:absolute;right:100%;top:-2px;background:#dc2626;color:#fff;font:700 12px/16px system-ui,sans-serif;padding:0 4px;text-decoration:none}';

const writeReport = async ({ browser, pages, meta, outDir }) => {
  const md = ['# Design QA report', '', `${meta.date}. Position and size tolerance: ${meta.tolerance.layout}px.`, '', '| Page | Width | Design | Result |', '|---|---|---|---|'];
  const web = [`<!doctype html><html lang="en"><meta charset="utf-8"><title>Design QA report</title><style>${CSS}</style><h1>Design QA report</h1><p>${html(meta.date)}. Position and size tolerance: ${meta.tolerance.layout}px.</p>`];
  const all = pages.flatMap((p) => p.frames.map((f) => ({ p, f })));
  all.forEach(({ p, f }) => md.push(`| ${cell(p.name)} | ${f.width} | ${f.sourceLabel} | ${countText(f.rows)} |`));
  for (const { p, f } of all) {
    const title = `${p.name}, ${f.width}px`;
    const marks = numbered(f);
    const shown = [...f.rows].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
    const open = shown.filter((r) => r.status !== 'PASS');
    const files = [];
    if (f.source) {
      const sheet = await browser.newPage({ viewport: { width: f.width + 48, height: 900 } });
      const tmp = path.join(outDir, '.sheet.html');
      fs.writeFileSync(tmp, `<!doctype html><meta charset="utf-8"><style>${CSS}body{margin:16px}</style>${sheetHtml(f, marks, 0.5)}`);
      await sheet.goto(pathToFileURL(tmp).href);
      const height = await sheet.evaluate(() => document.documentElement.scrollHeight);
      for (let y = 0, i = 1; y < height; y += 1200, i++) {
        const name = `${f.file}-compare-${i}.png`;
        await sheet.screenshot({ path: path.join(outDir, name), fullPage: true, clip: { x: 0, y, width: f.width + 48, height: Math.min(1200, height - y) } });
        files.push(name);
      }
      await sheet.close();
      fs.unlinkSync(tmp);
    }
    md.push('', `## ${title}`, '', `Page: ${p.url}. Result: ${countText(f.rows)}.`, '', ...(files.length ? [`Side by side (numbers match the table): ${files.map((n) => `[${n}](${n})`).join(', ')}`, ''] : [`Screenshot: [${f.pageImage}](${f.pageImage})`, '']), ...(groupFails(f.rows).length ? ['Fix first:', '', ...groupFails(f.rows).map((g) => `- ${g}`), ''] : []), ...(open.length ? ['| No. | Status | What | Item | Detail |', '|---|---|---|---|---|', ...open.map((r) => `| ${r.mark || ''} | ${r.status} | ${r.area} | ${cell(r.item)} | ${cell(r.detail)} |`)] : ['No differences.']));
    web.push(`<h2>${html(title)}</h2><p>${html(p.url)}<br>${html(countText(f.rows))}</p>`, f.source ? sheetHtml(f, marks, 0.45) : `<p><a href="${html(f.pageImage)}">Screenshot</a></p>`, `${groupFails(f.rows).length ? `<p>Fix first:</p><ul>${groupFails(f.rows).map((g) => `<li>${html(g)}</li>`).join('')}</ul>` : ''}<table><tr><th>No.</th><th>Status</th><th>What</th><th>Item</th><th>Detail</th></tr>${shown.map((r) => `<tr><td>${r.mark || ''}</td><td class="${r.status}">${r.status}</td><td>${html(r.area)}</td><td>${html(r.item)}</td><td>${html(r.detail)}</td></tr>`).join('')}</table>`);
  }
  md.push('', '## Always check by hand', '', '- Open every drop-down menu at 1366 and 1024: it must stay inside the window.', '- Keyboard focus is visible on links, buttons and fields.', '- Hover colors, icons and logos, image crops.', '- Overlapping blocks at 767 and 600.');
  fs.writeFileSync(path.join(outDir, 'report.md'), `${md.join('\n')}\n`);
  fs.writeFileSync(path.join(outDir, 'report.html'), web.join('\n'));
  fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(pages.map((p) => ({ name: p.name, url: p.url, frames: p.frames.map((f) => ({ width: f.width, source: f.source, rows: f.rows.map(({ status, area, item, detail, mark }) => ({ status, area, item, detail, mark })) })) })), null, 2));
  return path.join(outDir, 'report.md');
};

module.exports = { writeReport, count, countText };
