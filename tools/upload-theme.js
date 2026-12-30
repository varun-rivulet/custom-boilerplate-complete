// node tools/upload-theme.js --account=<portal id> [--check] [--approve=<code>] [--theme=<folder name in HubSpot>]
// Uploads theme/ to HubSpot. A new theme goes up at once. When the upload would change something that is already in the
// portal (a theme with the same name, or pages that use it), it stops with exit code 3 and uploads nothing until the
// developer has seen the list and approved it. Everything before the upload is read only.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const RECORD = path.join(ROOT, '.hubspot-upload.json'); // what was created and approved from this computer (git-ignored)
const stop = (text, code = 1) => { console.error(text); process.exit(code); };

const args = {};
process.argv.slice(2).forEach((a) => {
  const m = /^--(account|approve|theme|check)(?:=(.*))?$/.exec(a);
  if (!m || (m[1] !== 'check' && !m[2])) stop(`Not understood: ${a}\nUsage: node tools/upload-theme.js --account=<portal id> [--check] [--approve=<code>] [--theme=<folder name>]`);
  args[m[1]] = m[2] || true;
});
const { account } = args;
const theme = args.theme || path.basename(ROOT);
if (!/^\d+$/.test(account || '')) stop('Give the portal ID as a number: --account=<portal id>. Never use the account name.');
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(theme)) stop(`"${theme}" is not a valid theme folder name: use lowercase letters, numbers and hyphens (--theme=<name>).`);
if (!fs.existsSync(path.join(ROOT, 'theme', 'theme.json'))) stop(`No theme/theme.json in ${ROOT}. Nothing was uploaded.`);

const hs = (command, options = {}) => spawnSync(`hs ${command} --account=${account}`, { cwd: ROOT, shell: true, encoding: 'utf8', maxBuffer: 1 << 29, timeout: 120000, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, INIT_CWD: ROOT }, ...options });
const plain = (text) => String(text || '').replace(/\x1b\[[0-9;]*m/g, '');

const themeExists = () => {
  const r = hs('cms list /');
  const names = plain(r.stdout).split(/\r?\n/).map((l) => l.trim().replace(/\/$/, ''));
  // The CLI always prints @hubspot for the root folder, so a list without it is not a real answer.
  if (r.status !== 0 || !names.includes('@hubspot')) stop(`Could not read the Design Manager of portal ${account}, so nothing was uploaded.\n${plain(r.stderr || r.stdout).trim().slice(0, 600)}\nCheck "hs account list" and "hs --version" (update with: npm install -g @hubspot/cli).`);
  return names.some((n) => n.toLowerCase() === theme);
};

const pagesOf = (kind) => {
  const pages = [];
  let after = '';
  do {
    const r = hs(`api "/cms/v3/pages/${kind}?limit=100${after && `&after=${encodeURIComponent(after)}`}" --json`);
    let data;
    try { data = JSON.parse(plain(r.stdout)); } catch { return null; }
    if (r.status !== 0 || !Array.isArray(data.results)) return null;
    pages.push(...data.results);
    after = (data.paging && data.paging.next && data.paging.next.after) || '';
  } while (after);
  return pages.filter((p) => String(p.templatePath || '').replace(/^\//, '').toLowerCase().startsWith(`${theme}/`))
    .map((p) => ({ key: `${kind}:${p.id}:${/PUBLISHED|SCHEDULED/.test(`${p.state} ${p.currentState}`) ? 'live' : 'draft'}`, text: `${/PUBLISHED|SCHEDULED/.test(`${p.state} ${p.currentState}`) ? 'LIVE ' : 'draft'}  ${p.name || p.id}  ${p.url || ''}` }));
};

let record = {};
if (fs.existsSync(RECORD)) try { record = JSON.parse(fs.readFileSync(RECORD, 'utf8')); } catch { stop(`${RECORD} is damaged. Delete it and run again; an existing theme then needs approval again.`); }
const id = `${account}/${theme}`;
const known = record[id] || { ours: false, pages: [] };
const save = (value) => fs.writeFileSync(RECORD, `${JSON.stringify({ ...record, [id]: value }, null, 2)}\n`);

const exists = themeExists();
const site = exists ? pagesOf('site-pages') : [];
const landing = exists && site ? pagesOf('landing-pages') : [];
const unread = !site || !landing;
const pages = unread ? [] : [...site, ...landing];
const fresh = pages.filter((p) => !known.pages.includes(p.key));

const reasons = [];
if (exists && !known.ours) reasons.push({ key: 'theme', text: `A theme folder named "${theme}" is already in this portal, and it was not uploaded from this project folder. The upload overwrites its files.` });
if (unread) reasons.push({ key: `unread:${Date.now()}`, text: 'The pages of this portal could not be read, so it is not known which pages the upload changes. Update the HubSpot CLI (npm install -g @hubspot/cli), and check that its access key has the "content" scope.' });
if (fresh.length) reasons.push({ key: fresh.map((p) => p.key).sort().join(), text: `${fresh.length} page(s) use this theme and change at once:\n${fresh.map((p) => `    ${p.text}`).join('\n')}` });

const code = crypto.createHash('sha256').update([id, ...reasons.map((r) => r.key.replace(/^(unread):.*/, '$1'))].join('|')).digest('hex').slice(0, 8);
const approved = reasons.length > 0 && args.approve === code;

console.log(`Portal ${account}, theme "${theme}": ${exists ? 'already there' : 'new'}${exists && !unread ? `, used by ${pages.length} page(s)` : ''}.`);
if (reasons.length && !approved) {
  stop(`\nSTOPPED, nothing was uploaded. This upload changes something that already exists:\n${reasons.map((r) => `- ${r.text}`).join('\n')}
- Not checked: whether a blog or a system page (404, search, password) uses this theme.
${args.approve ? '\nThe approval code does not fit this list: the portal changed since it was shown. Show the new list.\n' : ''}
Show this list to the developer and wait for a clear yes. Only then run:
  node tools/upload-theme.js --account=${account}${args.theme ? ` --theme=${theme}` : ''} --approve=${code}
To keep what is there, upload under another name instead: --theme=<new name>`, 3);
}
if (args.check) { console.log('Check only: nothing in the portal blocks this upload, and nothing was uploaded.'); process.exit(0); }

// Saved before the upload, so that a half-finished first upload still counts as this project's own theme.
save({ ours: true, pages: unread ? known.pages : pages.map((p) => p.key) });
const up = hs(`cms upload theme ${theme}`, { stdio: ['ignore', 'inherit', 'inherit'], timeout: 900000 });
if (up.status !== 0) stop('The upload failed or is not complete. Read the messages above.');
