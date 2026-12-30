// node tools/build-skill.js   ->   dist/design-to-hubspot/ and dist/design-to-hubspot.zip
// The package is always made from this repository, so a fix here reaches the skill with the next build.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const NAME = 'design-to-hubspot';
const SKILL = path.join(ROOT, '.claude', 'skills', NAME);
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(DIST, NAME);
const PROJECT = path.join(OUT, 'assets', 'project');

const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), 'utf8').replace(/\r\n/g, '\n');
const write = (name, text) => {
  const file = path.join(PROJECT, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${text.trim()}\n`);
};
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8' }).trim();
const swap = (text, pairs) => pairs.reduce((t, [from, to]) => {
  if (!t.includes(from)) throw new Error(`Text to replace is gone, update tools/build-skill.js: "${from.slice(0, 90)}"`);
  return t.split(from).join(to);
}, text);
// Splits a text at its headings and keeps the parts that "keep" accepts.
const sections = (text, heading, keep) => {
  const parts = [[]];
  text.split('\n').forEach((l) => { if (heading.test(l)) parts.push([]); parts[parts.length - 1].push(l); });
  return parts.map((p) => p.join('\n')).filter((p) => keep(p.split('\n')[0]));
};
const without = (text, heading, names) => {
  names.forEach((n) => { if (!text.split('\n').some((l) => heading.test(l) && l.replace(/^#+ /, '').startsWith(n))) throw new Error(`Section "${n}" is gone, update tools/build-skill.js`); });
  return sections(text, heading, (first) => !names.some((n) => first.replace(/^#+ /, '').startsWith(n))).join('\n');
};
const dropLines = (text, starts) => {
  starts.forEach((s) => { if (!text.split('\n').some((l) => l.startsWith(s))) throw new Error(`Line "${s}" is gone, update tools/build-skill.js`); });
  return text.split('\n').filter((l) => !starts.some((s) => l.startsWith(s))).join('\n');
};

// Only files that git tracks go in, so reports, tokens and stray folders on this computer never do.
const tracked = git('ls-files').split('\n');
const copy = (match, base = '', to = PROJECT) => tracked.filter(match).forEach((f) => {
  const file = path.join(to, path.relative(base, f));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.copyFileSync(path.join(ROOT, f), file);
});

fs.rmSync(DIST, { recursive: true, force: true });
copy((f) => f.startsWith(`.claude/skills/${NAME}/`), `.claude/skills/${NAME}`, OUT);
copy((f) => /^(theme|library|qa\/design|qa\/preview)\//.test(f) && !/^library\/(_testing|_shared|hero|media-text)\//.test(f));
copy((f) => ['qa/design-qa.js', 'qa/lib/browser.js', 'tools/check-theme.js', 'tools/style-guide.js', 'tools/upload-theme.js'].includes(f));

// Hero and Media + Text are in theme/modules, so their library copies stay out: two versions of one module would drift apart.

// Project rules: the head for a client project, then the design and code rules of CLAUDE.md.
const HEAD = /^[A-Z][A-Z0-9 &/+-]{2,}( \(|:|$)/;
const rules = dropLines(swap(without(read('CLAUDE.md'), HEAD, ['PROJECT', 'GOAL', 'SOURCE & SAFETY RULES', 'PLANNED MODULES', 'WORKFLOW', 'PHASES', 'PENDING FROM ME', 'REFERENCE DOCUMENTS', 'STATUS', 'DESIGN TO HUBSPOT', 'COMPLETE THEME']), [
  [" follow Luma's settings STRUCTURE (groups, order, labels, field types) with our values and neutral names", ' have these groups'],
  ["Buttons Group): 9 variants in Luma's per-variant shape:", 'Buttons Group): 9 variants:'],
  ['Defaults for the other sizes = Luma values:', 'Defaults for the other sizes:'],
  ['; replaces the Luma hex values in docs/phase-1-audit.md', ''],
  [': no "WLIQ", "Rivulet" etc. in class names', ': no agency name in class names'],
]), ['- Theme name: Custom Boilerplate', '- No child themes.', '- Every module gets generalized.']);
write('project-rules.md', `${fs.readFileSync(path.join(__dirname, 'skill', 'project-rules-head.md'), 'utf8').trim()}\n\n${rules}`);

const H2 = /^## /;
write('README.md', `# HubSpot CMS theme\n\nStarted from the boilerplate of the design-to-hubspot skill (see \`boilerplate-version.txt\`). Project rules: \`CLAUDE.md\`.\n\n${swap(
  sections(read('README.md'), H2, (first) => ['Fonts', 'Shadows', 'Heading sizes', 'Colors', 'Header', 'Footer', 'HubSpot CTA buttons', 'Base Module clone checklist', 'Vendor versions'].some((n) => first.startsWith(`## ${n}`))).join('\n'), [
    ['`.claude/skills/design-to-hubspot/SKILL.md`, step 5', 'design-to-hubspot skill, step 5'],
    ["Then run sandbox check 15 in that client's portal.", 'Then pick a CTA in a button on a test page: it renders on the live page and in the editor, and a button with no CTA picked renders nothing.'],
  ])}`);

write('qa/README.md', `# QA tools\n\nSetup once: \`npm install\` in this folder. If no Chromium is found, run \`npx playwright install chromium\`. The local preview (\`preview/render.py\`) needs Python 3 with \`jinja2\` (\`pip install jinja2\`). None of these tools uploads or changes anything in HubSpot.\n\n${sections(read('qa', 'README.md'), H2, (first) => /^## (Theme check|Design QA)/.test(first)).join('\n').replace('`node tools/check-theme.js <theme folder>` (default', 'In the project folder: `node tools/check-theme.js <theme folder>` (default')}`);
write('library/README.md', dropLines(swap(without(read('library', 'README.md'), H2, ['Testing material']), [
  ['Modules that are not part of the boilerplate theme but are ready to reuse. This folder', 'Parts that are ready to reuse. This folder'],
  ['| Hero | `hero/` |', '| Hero | `theme/modules/hero.module` |'],
  ['| Media + Text | `media-text/` |', '| Media + Text | `theme/modules/media-text.module` |'],
  ['Shared by both: `_shared/split-layout.css` (the "Split layout" section of main.css).', 'Hero and Media + Text share the "Split layout" section of main.css.'],
  ['2. If the module uses the split layout, add `_shared/split-layout.css` to `theme/css/main.css` once, as its own `{# Split layout #}` section after Tables (before the module sections).', '2. If the module uses the split layout, keep the `{# Split layout #}` section in `theme/css/main.css`.'],
  ['In the complete theme (custom-boilerplate-complete) the modules below are already installed in `theme/`; this folder keeps the clean copies and the test hooks.', 'Hero and Media + Text are in `theme/modules` (notes below). The language switcher is only here: install it when the design has one.'],
  [' (`custom-boilerplate-complete` for this copy, `<client-name>-website` for a client project)', ' (`<client-name>-website`)'],
  [" to Luma's options, generalized", ''],
  [', built on branch phase-4-core-modules, which branches from header-theme-settings: merge that branch into main first', ''],
]), ['- Module showcase (approved']));
write('docs/html-dev-baseline.md', read('docs', 'html-dev-baseline.md').split(/\n+Outline svg\n/)[0].replace(/\[\^c\d+\]/g, ''));

write('qa/config.js', `const path = require('path');

module.exports = {
  REPO_ROOT: path.resolve(__dirname, '..'),
  CACHE_DIR: path.join(__dirname, '.cache'),
  REPORTS_DIR: path.join(__dirname, 'reports'),
};`);
const pkg = JSON.parse(read('qa', 'package.json'));
write('qa/package.json', JSON.stringify({
  name: 'theme-design-qa',
  private: true,
  description: 'Compares a page with its design and previews modules locally.',
  scripts: { design: pkg.scripts.design, 'design:test': pkg.scripts['design:test'] },
  dependencies: { 'pdfjs-dist': pkg.dependencies['pdfjs-dist'], playwright: pkg.dependencies.playwright },
}, null, 2));

// Files that start with a dot, and a second CLAUDE.md, are stored under plain names; new-project.js renames them.
write('gitignore.txt', 'hubspot.config.yml\n*.config.yml\nnode_modules/\n.DS_Store\nThumbs.db\n.env\n.hubspot-upload.json\nqa/reports/\nqa/.cache/\n/Design/\nundefined/\n**/undefined/');
write('claude-settings.json', fs.readFileSync(path.join(__dirname, 'skill', 'claude-settings.json'), 'utf8'));
write('hsignore.txt', 'docs/\nCLAUDE.md\nREADME.md\n.hubspot-upload.json\n.git/\n.gitignore\n.hsignore\n.env\nqa/\nlibrary/\ntools/\nDesign/');
const dirty = git('status', '--porcelain') ? ' with uncommitted changes' : '';
write('boilerplate-version.txt', `${git('log', '-1', '--format=%h, %cs')}${dirty}`);

// Nothing from the test portal, another project or a person may ship.
const files = fs.readdirSync(OUT, { recursive: true, withFileTypes: true }).filter((d) => d.isFile()).map((d) => path.relative(OUT, path.join(d.parentPath || d.path, d.name)).split(path.sep).join('/')).sort();
const FORBIDDEN = [/\b51597413\b/, /luma/i, /rivulet/i, /[A-Z]:\\/, /\b(pat-[a-z0-9]+-[0-9a-f-]{8,}|figd_[\w-]{10,})/, /[\w.+-]+@(?!example\.)[\w-]+\.(com|net|org)\b/, /Comment C\d/, /app-na2/];
// Client names never go in this public repository: list them, one per line, in tools/skill/private-names.txt (git-ignored).
const privateNames = path.join(__dirname, 'skill', 'private-names.txt');
if (fs.existsSync(privateNames)) fs.readFileSync(privateNames, 'utf8').split(/\r?\n/).map((n) => n.trim()).filter(Boolean).forEach((n) => FORBIDDEN.push(new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '.?'), 'i')));
else console.log('Note: tools/skill/private-names.txt does not exist, so the package is not checked for client names.');
const bad = files.filter((f) => /\.(js|json|md|html|css|py|txt|svg|csv)$/.test(f) && !/swiper\.min/.test(f)).flatMap((f) => {
  const text = fs.readFileSync(path.join(OUT, f), 'utf8');
  return FORBIDDEN.filter((r) => r.test(text)).map((r) => `${f}: ${r.exec(text)[0]}`);
});
if (files.filter((f) => path.posix.basename(f) === 'SKILL.md').length !== 1) bad.push('the package must hold exactly one SKILL.md');
if (files.length > 200) bad.push(`${files.length} files: keep the package at 200 or fewer`);
if (bad.length) { console.error(`Not packaged:\n${bad.join('\n')}`); process.exit(1); }

// Minimal ZIP writer: no extra packages, and the same result on Windows and Mac.
const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (buf) => { let c = 0xffffffff; for (const b of buf) c = table[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const body = [];
const index = [];
let offset = 0;
files.forEach((f) => {
  const name = Buffer.from(`${NAME}/${f}`);
  const data = fs.readFileSync(path.join(OUT, f));
  const packed = zlib.deflateRawSync(data, { level: 9 });
  const info = Buffer.alloc(26);
  info.writeUInt16LE(20, 0); info.writeUInt16LE(0x0800, 2); info.writeUInt16LE(8, 4);
  info.writeUInt16LE(0, 6); info.writeUInt16LE(0x21, 8);
  info.writeUInt32LE(crc32(data), 10); info.writeUInt32LE(packed.length, 14); info.writeUInt32LE(data.length, 18);
  info.writeUInt16LE(name.length, 22);
  const local = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), info, name, packed]);
  const tail = Buffer.alloc(14);
  tail.writeUInt32LE(offset, 10);
  index.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00', 'latin1'), info, tail, name]));
  body.push(local);
  offset += local.length;
});
const directory = Buffer.concat(index);
const end = Buffer.alloc(22);
end.write('PK\x05\x06', 0, 'latin1');
end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
const zip = path.join(DIST, `${NAME}.zip`);
fs.writeFileSync(zip, Buffer.concat([...body, directory, end]));
console.log(`${zip}\n${files.length} files, ${Math.round(fs.statSync(zip).size / 1024)} KB, boilerplate ${fs.readFileSync(path.join(PROJECT, 'boilerplate-version.txt'), 'utf8').trim()}`);
