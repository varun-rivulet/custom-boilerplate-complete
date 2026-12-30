// node --test tools/upload-theme.test.js   (no portal needed: a stand-in "hs" answers)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const setup = (portal) => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gate-')), 'acme-website');
  const bin = path.join(dir, '..', 'bin');
  fs.mkdirSync(path.join(dir, 'tools'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'theme'));
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(dir, 'theme', 'theme.json'), '{}');
  fs.copyFileSync(path.join(__dirname, 'upload-theme.js'), path.join(dir, 'tools', 'upload-theme.js'));
  const state = path.join(bin, 'portal.json');
  const set = (p) => fs.writeFileSync(state, JSON.stringify(p));
  set(portal);
  fs.writeFileSync(path.join(bin, 'hs.js'), `const fs = require('fs'); const a = process.argv.slice(2); const p = JSON.parse(fs.readFileSync(${JSON.stringify(state)}, 'utf8'));
if (a[1] === 'list') { if (p.listFails) { console.error('no access'); process.exit(1); } console.log(['@hubspot', ...p.themes].join('\\n')); }
else if (a[0] === 'api') { if (p.noApi) { console.log('{"status":"error"}'); process.exit(1); } const all = p[a[1].includes('site-pages') ? 'site' : 'landing'] || []; const at = Number((/after=(\\d+)/.exec(a[1]) || [])[1] || 0); console.log(JSON.stringify({ results: all.slice(at, at + 2), paging: at + 2 < all.length ? { next: { after: String(at + 2) } } : undefined })); }
else if (a[1] === 'upload') { fs.appendFileSync(${JSON.stringify(path.join(bin, 'uploads.txt'))}, a.join(' ') + '\\n'); process.exit(p.uploadFails ? 2 : 0); }`);
  fs.writeFileSync(path.join(bin, 'hs'), '#!/bin/sh\nexec node "$(dirname "$0")/hs.js" "$@"\n', { mode: 0o755 });
  fs.writeFileSync(path.join(bin, 'hs.cmd'), '@node "%~dp0hs.js" %*\r\n');
  const key = Object.keys(process.env).find((k) => k.toUpperCase() === 'PATH');
  const run = (...args) => { const r = spawnSync(process.execPath, [path.join(dir, 'tools', 'upload-theme.js'), ...args], { encoding: 'utf8', env: { ...process.env, [key]: `${bin}${path.delimiter}${process.env[key]}` } }); return { code: r.status, text: r.stdout + r.stderr, approve: (/--approve=(\w+)/.exec(r.stderr) || [])[1] }; };
  const uploads = () => (fs.existsSync(path.join(bin, 'uploads.txt')) ? fs.readFileSync(path.join(bin, 'uploads.txt'), 'utf8').trim().split('\n').length : 0);
  return { run, set, uploads };
};
const page = (id, templatePath, state = 'PUBLISHED') => ({ id, name: `Page ${id}`, templatePath, state, currentState: state, url: `https://example.com/${id}` });
const A = '--account=1';

test('a new theme uploads without a question, and again while no page uses it', () => {
  const p = setup({ themes: ['other'], site: [page(1, 'other/templates/page.html')] });
  assert.equal(p.run(A).code, 0);
  p.set({ themes: ['other', 'acme-website'], site: [page(1, 'other/templates/page.html')] });
  assert.equal(p.run(A).code, 0);
  assert.equal(p.uploads(), 2);
});
test('a theme with the same name stops until it is approved', () => {
  const p = setup({ themes: ['Acme-Website'] });
  const first = p.run(A);
  assert.equal(first.code, 3);
  assert.match(first.text, /already in this portal/);
  assert.equal(p.uploads(), 0);
  assert.equal(p.run(A, '--approve=yes').code, 3);
  assert.equal(p.uploads(), 0);
  assert.equal(p.run(A, `--approve=${first.approve}`).code, 0);
  assert.equal(p.run(A).code, 0);
  assert.equal(p.uploads(), 2);
});
test('pages that use the theme are listed, from every result page, website and landing', () => {
  const p = setup({ themes: ['acme-website'], site: [page(1, 'x/a.html'), page(2, 'x/a.html'), page(3, 'acme-website/templates/page.html')], landing: [page(4, '/acme-website/templates/landing-page.html', 'DRAFT'), page(5, 'acme-website-2/templates/page.html')] });
  const r = p.run(A);
  assert.equal(r.code, 3);
  assert.match(r.text, /2 page\(s\)[\s\S]*LIVE\s+Page 3[\s\S]*draft\s+Page 4/);
  assert.doesNotMatch(r.text, /Page 5|Page 1 /);
});
test('own theme: asks once per page, and again when a draft went live', () => {
  const p = setup({ themes: [] });
  p.run(A);
  const draft = { themes: ['acme-website'], site: [page(1, 'acme-website/templates/page.html', 'DRAFT')] };
  p.set(draft);
  const r = p.run(A);
  assert.equal(r.code, 3);
  assert.equal(p.run(A, `--approve=${r.approve}`).code, 0);
  assert.equal(p.run(A).code, 0);
  p.set({ ...draft, site: [page(1, 'acme-website/templates/page.html')] });
  assert.equal(p.run(A).code, 3);
  assert.equal(p.run(A, `--approve=${r.approve}`).code, 3);
  assert.equal(p.uploads(), 3);
});
test('no access: never uploads blind', () => {
  assert.equal(setup({ themes: [], listFails: true }).run(A).code, 1);
  const p = setup({ themes: ['acme-website'], noApi: true });
  const r = p.run(A);
  assert.equal(r.code, 3);
  assert.match(r.text, /could not be read/);
  assert.equal(p.uploads(), 0);
  assert.equal(p.run(A, `--approve=${r.approve}`).code, 0);
  assert.equal(p.run(A).code, 3);
});
test('--check uploads nothing, a wrong account is refused, a failed upload is reported', () => {
  const p = setup({ themes: [], uploadFails: true });
  assert.equal(p.run(A, '--check').code, 0);
  assert.equal(p.run('--account=acme').code, 1);
  assert.equal(p.uploads(), 0);
  assert.equal(p.run(A).code, 1);
});
