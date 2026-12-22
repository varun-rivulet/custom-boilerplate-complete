const fs = require('fs');
const path = require('path');

const root = path.resolve(process.argv[2] || path.join(__dirname, '..', 'theme'));
if (!fs.existsSync(path.join(root, 'fields.json'))) {
  console.error(`No theme found at ${root}. Usage: node tools/check-theme.js <theme folder>`);
  process.exit(2);
}
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const problems = [];
const add = (where, text) => problems.push(`${where}: ${text}`);

const aliasesOf = (html, start) => {
  const names = new Map([[start, '']]);
  const resolve = (expr) => {
    const [first, ...rest] = expr.split('.');
    return names.has(first) ? [names.get(first), ...rest].filter(Boolean).join('.') : null;
  };
  for (const m of html.matchAll(/\{%-?\s*(?:set\s+(\w+)\s*=|for\s+(\w+)\s+in)\s*([\w.]+)/g)) {
    const target = resolve(m[3]);
    if (target !== null && !names.has(m[1] || m[2])) names.set(m[1] || m[2], target);
  }
  return names;
};

const unusedFields = (fields, html, start) => {
  const names = aliasesOf(html, start);
  const reached = (full) => [...names].some(([name, at]) => {
    if (at === full) return name !== start;
    if (at && !full.startsWith(`${at}.`)) return false;
    const rest = at ? full.slice(at.length + 1) : full;
    return new RegExp(`\\b${escape(name)}\\.${escape(rest)}\\b`).test(html);
  });
  const indexed = (full) => [...names].some(([name, at]) => at === full && new RegExp(`\\b${escape(name)}\\[`).test(html));
  const unused = [];
  const walk = (list, parent, repeated) => list.forEach((f) => {
    const full = parent ? `${parent}.${f.name}` : f.name;
    if (f.children) { walk(f.children, full, repeated || !!f.occurrence); return; }
    if (parent && (indexed(parent) || reached(full))) return;
    if (!parent && reached(full)) return;
    if (repeated && new RegExp(`\\.${escape(f.name)}\\b`).test(html)) return;
    unused.push(full);
  });
  walk(fields, '', false);
  return unused;
};

const modules = fs.readdirSync(path.join(root, 'modules')).filter((m) => m.endsWith('.module'));
modules.forEach((m) => {
  const html = read('modules', m, 'module.html');
  unusedFields(JSON.parse(read('modules', m, 'fields.json')), html, 'module').forEach((f) => add(m, `field "${f}" is never used, so changing it does nothing`));
});

const css = read('css', 'main.css').replace(/\/\*[\s\S]*?\*\/|\{#[\s\S]*?#\}/g, '');
const FIXED = /^(font-size|line-height|letter-spacing|gap|row-gap|column-gap|padding[a-z-]*|margin[a-z-]*|width|height|min-height|max-width|border-radius|top|right|bottom|left)$/;
const rules = [...css.replace(/@media[^{]*\{/g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)];
rules.forEach(([, raw, body]) => {
  const selector = raw.trim();
  if (/^:root/.test(selector) || selector.includes('{{') || /visually-hidden/.test(selector) || /^(\d+%|from|to)$/.test(selector)) return;
  body.split(';').forEach((d) => {
    const [name, ...v] = d.split(':');
    const value = v.join(':').trim();
    if (/#[0-9a-f]{3,8}\b/i.test(value) && !/url\(/.test(value)) add('main.css', `fixed color in "${selector.slice(0, 80)}": ${d.trim()}`);
    const sizes = [...value.replace(/var\([^)]*\)/g, '').matchAll(/(-?[\d.]+)px/g)].map((s) => Math.abs(Number(s[1])));
    if (FIXED.test(name.trim()) && sizes.some((n) => n > 4 && n < 9999)) add('main.css', `fixed size in "${selector.slice(0, 80)}": ${d.trim()}`);
  });
  if (/(\.[\w-]+)\1(?![\w-])/.test(selector)) add('main.css', `doubled class to win over another rule: "${selector.slice(0, 80)}"`);
});

console.log(problems.length ? problems.map((p) => `- ${p}`).join('\n') : 'No problems found.');
console.log(`\n${modules.length} modules checked, ${problems.length} problem(s).`);
process.exit(problems.length ? 1 : 0);
