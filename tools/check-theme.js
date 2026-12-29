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

const fieldList = (fields, trail = []) => fields.flatMap((f) => {
  const names = [...trail, f.name];
  return [{ ...f, full: names.join('.') }, ...(f.children ? fieldList(f.children, names) : [])];
});

const SIZE = /(^|_)(size|width|height|gap|padding|margin|weight|spacing|line_height)(_|$)/;
const MODULE_SPACING = /^style\.(spacing|content_align)\./;
const RESERVED = ['body', 'label', 'name'];
const refused = (where, all) => {
  const paths = new Set(all.map((f) => f.full));
  all.forEach((f) => {
    if (RESERVED.includes(f.name)) add(where, `field "${f.full}": HubSpot refuses the field name "${f.name}" on upload, use another one (for example "text")`);
    if (f.occurrence && f.occurrence.default === null) add(where, `field "${f.full}": "default": null in "occurrence" fails the upload, remove it`);
    const sort = f.occurrence && f.occurrence.sorting_label_field;
    if (sort && ![...paths].some((n) => n === sort || n.endsWith(`.${sort}`))) add(where, `field "${f.full}": "sorting_label_field" is "${sort}", which does not exist`);
    if (f.occurrence && Array.isArray(f.default) && f.default.length && f.occurrence.default !== f.default.length) add(where, `field "${f.full}": "default" in "occurrence" must be ${f.default.length}, the number of default items, or the items stay empty on the page`);
    const rules = [...JSON.stringify([f.visibility, f.advanced_visibility]).matchAll(/"controlling_field_path":"([^"]+)"/g)].map((r) => r[1]);
    [...new Set(rules)].filter((r) => !paths.has(r)).forEach((r) => add(where, `field "${f.full}" is shown depending on "${r}", which does not exist`));
  });
};
// Headings and texts are rich text. Plain text is only for links and buttons, technical values and the title that names an item in a list.
const TEXT_NAME = /(^|_)(eyebrow|heading|subheading|subtitle|headline|title|description|intro|quote|copyright|text|caption|message|content|item_label)$/;
const LINK_TEXT = /(^|_)(button|link|cta|btn)_text$/;
const plainText = (fields, trail = [], sort = '') => fields.flatMap((f) => {
  const full = [...trail, f.name].join('.');
  if (f.children) return plainText(f.children, [...trail, f.name], (f.occurrence || {}).sorting_label_field || '');
  const linked = f.name === 'text' && fields.some((s) => s.type === 'link');
  const names = sort && (sort === full || sort.split('.').pop() === f.name);
  return f.type === 'text' && TEXT_NAME.test(f.name) && !LINK_TEXT.test(f.name) && !linked && !names ? [full] : [];
});
const GLOBAL_COLOR = /^theme\.global_colors\.(\w+)\.color$/;
const otherColor = (html, fields) => fields.flatMap((f) => {
  const [, inherited] = GLOBAL_COLOR.exec(((f.inherited_value || {}).property_value_paths || {}).color || '') || [];
  if (!inherited) return [];
  const spare = [...html.matchAll(new RegExp(`\\b${escape(f.name)}\\.color or colors\\.(\\w+)\\.color`, 'g'))].map((r) => r[1]);
  return spare.length && !spare.includes(inherited) ? [`field "${f.full}" starts with the global color "${inherited}", but module.html falls back to "${spare[0]}": use the same color in both`] : [];
});
const missingFiles = (html, folder) => [...html.matchAll(/get_asset_url\(\s*["']([^"']+)["']/g)].map((r) => r[1]).filter((file) => file.startsWith('.') && !fs.existsSync(path.join(folder, file)));
const modules = fs.readdirSync(path.join(root, 'modules')).filter((m) => m.endsWith('.module'));
modules.forEach((m) => {
  const html = read('modules', m, 'module.html');
  const fields = JSON.parse(read('modules', m, 'fields.json'));
  unusedFields(fields, html, 'module').forEach((f) => add(m, `field "${f}" is never used, so changing it does nothing`));
  const all = fieldList(fields);
  refused(m, all);
  otherColor(html, all).forEach((text) => add(m, text));
  missingFiles(html, path.join(root, 'modules', m)).forEach((file) => add(m, `file "${file}" is not in the theme`));
  all.forEach((f) => {
    if (f.type === 'font') add(m, `font field "${f.full}": text styles belong in Theme settings > Text`);
    if (['number', 'spacing'].includes(f.type) && SIZE.test(f.name) && !MODULE_SPACING.test(f.full)) add(m, `size setting "${f.full}": write the value in the module's section of main.css and remove the field`);
  });
  plainText(fields).forEach((f) => add(m, `field "${f}" is plain text: headings and texts are rich text, so editors can format them`));
  if (all.some((f) => f.type === 'menu')) {
    all.filter((f) => f.type === 'group' && f.occurrence && /menu|nav/.test(f.name)).forEach((f) => add(m, `links "${f.full}" repeat the navigation menu field: keep only the menu`));
  }
});

const themeFields = JSON.parse(read('fields.json'));
const allTheme = fieldList(themeFields);
allTheme.forEach((f) => {
  const group = f.full.split('.')[0];
  if (f.type === 'font' && !['global_fonts', 'text'].includes(group)) add('theme settings', `font field "${f.full}": only the Text group has text styles, other groups have a text color`);
  if (['header', 'footer'].includes(group) && ['number', 'spacing', 'choice'].includes(f.type)) add('theme settings', `"${f.full}": header and footer settings are colors only, sizes and spacing go in main.css`);
});

const css = read('css', 'main.css').replace(/\/\*[\s\S]*?\*\/|\{#[\s\S]*?#\}/g, '');
const colors = themeFields.find((f) => f.name === 'global_colors');
if (colors) {
  if (colors.expanded) add('theme settings', 'Global colors is always open: set "expanded" to false');
  const inherited = JSON.stringify(themeFields.filter((f) => f !== colors));
  const seen = {};
  colors.children.forEach((c) => {
    const cssName = `--color-${c.name.replace(/_/g, '-')}`;
    const used = inherited.includes(`theme.global_colors.${c.name}.`) || css.includes(`var(${cssName})`) || css.includes(`var(${cssName},`);
    if (!used) add('theme settings', `global color "${c.label}" is not used anywhere`);
    const hex = ((c.default && c.default.color) || '').toUpperCase();
    if (seen[hex]) add('theme settings', `global colors "${seen[hex]}" and "${c.label}" are the same color (${hex}): keep one. Delete the other slot and point every use to the kept one: theme.global_colors.<slot> (fields.json), --color-<slot> (main.css), colors.<slot>.color (module.html), and remove repeated names from the :root line`);
    else seen[hex] = c.label;
  });
}

const weightOf = (v) => (/^\d+/.exec(String(v || 'regular').replace(/^(regular|italic)$/, '400')) || ['400'])[0];
const loaded = new Set(allTheme.filter((f) => f.type === 'font').map((f) => weightOf((f.default || {}).variant)));
[...new Set([...css.matchAll(/(?:font-weight|--fw-[\w-]+)\s*:\s*(\d{3})\b/g)].map((m) => m[1]))].filter((w) => !loaded.has(w)).forEach((w) => add('main.css', `font weight ${w} is not in any font of Theme settings > Text, so HubSpot does not load it and browsers show another weight`));

const crowded = css.split('\n').filter((l) => /@(media|supports)[^{]*\{\s*\S/.test(l) || (/\}\s*[^\s}]/.test(l.replace(/\{\{[\s\S]*?\}\}|\{%[\s\S]*?%\}/g, '')) && !/@keyframes/.test(l)));
crowded.forEach((l) => add('main.css', `more than one rule on a line, write one rule per line, also inside @media: "${l.trim().slice(0, 80)}"`));
css.split('\n').forEach((l, i) => { const t = l.replace(/\{\{.*?\}\}|\{%.*?%\}/g, ''); if (t.trim() && !/^\s*@/.test(t) && !/\{\s*$/.test(t) && t.trim() !== '}' && (t.match(/\{/g) || []).length !== (t.match(/\}/g) || []).length) add('main.css', `unbalanced braces on a rule line (a stray } closes the rule early and the browser drops the rest): "${l.trim().slice(0, 80)}"`); });
if (/url\(\s*["']\s*\{\{/.test(css)) add('main.css', 'url("{{ ... }}") turns the rest of the file red in the HubSpot editor: put the URL in a {% set %} variable and write url({{ variable }})');
const rules = [...css.replace(/@media[^{]*\{/g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)];
rules.forEach(([, raw, body]) => {
  const selector = raw.trim();
  if (/^:root/.test(selector) || selector.includes('{{') || /visually-hidden/.test(selector) || /^(\d+%|from|to)$/.test(selector)) return;
  body.split(';').forEach((d) => {
    const value = d.split(':').slice(1).join(':').trim();
    if (/#[0-9a-f]{3,8}\b/i.test(value) && !/url\(/.test(value)) add('main.css', `fixed color in "${selector.slice(0, 80)}": ${d.trim()}`);
  });
  if (/(\.[\w-]+)\1(?![\w-])/.test(selector)) add('main.css', `doubled class to win over another rule: "${selector.slice(0, 80)}"`);
});

// What was deleted in one file must not be used in another: modules, files, global colors, theme settings and button styles.
const settingPaths = new Set(allTheme.filter((f) => !f.children).map((f) => f.full));
const themeFiles = fs.readdirSync(root, { recursive: true }).map((f) => f.split(path.sep).join('/')).filter((f) => /\.(html|json|css)$/.test(f) && !/\.min\./.test(f));
const buttonsGroup = themeFields.find((f) => f.name === 'buttons_group');
const buttonStyles = new Set(((buttonsGroup || {}).children || []).filter((f) => f.type === 'group').map((f) => f.name.replace(/_/g, '-')));
const BUTTON_STYLE = /^(primary|secondary|dark|white|accent)(-outline)?$/;
const colorNames = new Set(((colors || {}).children || []).map((c) => c.name));
themeFiles.forEach((file) => {
  const text = read(file).replace(/\{#[\s\S]*?#\}/g, '');
  const report = (found, message) => [...new Set(found)].forEach((name) => add(file, message(name)));
  const names = (regex) => [...text.matchAll(regex)].map((r) => r[1]);
  if (colors) {
    report([...names(/\b(?:theme\.global_colors|colors|gc)\.(\w+)\.color\b/g), ...names(/var\(--color-([\w-]+)/g).map((n) => n.replace(/-/g, '_'))].filter((n) => !colorNames.has(n)), (n) => `uses the global color "${n}", which is not in Theme settings`);
  }
  report(names(/"theme\.([\w.]+)"/g).filter((p) => !p.startsWith('global_colors.') && ![...settingPaths].some((s) => p === s || p.startsWith(`${s}.`))), (p) => `follows the setting "theme.${p}", which does not exist`);
  if (buttonStyles.size) {
    const styles = file.endsWith('.html') ? [...names(/\bbtn btn-([a-z]+(?:-outline)?)(?![\w-])/g), ...names(/"style":\s*"([a-z-]+)"/g)] : [];
    report(styles.filter((s) => BUTTON_STYLE.test(s) && !buttonStyles.has(s)), (s) => `uses the button style "${s}", which is not in Theme settings > Buttons`);
  }
  if (file.startsWith('templates/')) {
    const folder = path.dirname(path.join(root, file));
    report([...names(/\bpath\s*=\s*["'](\.[^"']+)["']/g), ...names(/\{%-?\s*(?:extends|include|import|from)\s+["'](\.[^"']+)["']/g)].filter((p) => ![p, `${p}.module`].some((n) => [folder, path.join(root, 'templates')].some((base) => fs.existsSync(path.join(base, n))))), (p) => `uses "${p}", which is not in the theme, so the upload or the page fails`);
    report(missingFiles(text, folder).filter((p) => !fs.existsSync(path.join(root, 'templates', p))), (p) => `file "${p}" is not in the theme`);
  }
});
if (buttonStyles.size) {
  const keys = [...((/set btn_keys = \[([^\]]*)\]/.exec(css) || [])[1] || '').matchAll(/"(\w+)"/g)].map((r) => r[1].replace(/_/g, '-'));
  keys.filter((k) => !buttonStyles.has(k)).forEach((k) => add('main.css', `"btn_keys" lists the button style "${k}", which is not in Theme settings > Buttons`));
  [...buttonStyles].filter((k) => !keys.includes(k)).forEach((k) => add('main.css', `button style "${k}" is not in "btn_keys", so it gets no CSS`));
  const offered = (where, list) => list.forEach((f) => {
    const styles = (f.choices || []).map((c) => String(c[0]));
    if (!styles.length || !styles.every((s) => BUTTON_STYLE.test(s) || s === 'text-link')) return;
    [...new Set([...styles, String(f.default)])].filter((s) => BUTTON_STYLE.test(s) && !buttonStyles.has(s)).forEach((s) => add(where, `field "${f.full}" offers the button style "${s}", which is not in Theme settings > Buttons`));
  });
  offered('theme settings', allTheme);
  modules.forEach((m) => {
    const list = fieldList(JSON.parse(read('modules', m, 'fields.json')));
    offered(m, list);
    const used = [...JSON.stringify(list.filter((f) => f.children).map((f) => f.default)).matchAll(/"style":"([a-z-]+)"/g)].map((r) => r[1]);
    [...new Set(used)].filter((s) => BUTTON_STYLE.test(s) && !buttonStyles.has(s)).forEach((s) => add(m, `a default item uses the button style "${s}", which is not in Theme settings > Buttons`));
  });
}

console.log(problems.length ? problems.map((p) => `- ${p}`).join('\n') : 'No problems found.');
console.log(`\n${modules.length} modules checked, ${problems.length} problem(s).`);
process.exit(problems.length ? 1 : 0);
