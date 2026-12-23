const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split(/=(.*)/s).slice(0, 2)));
const OUT = path.resolve(ROOT, args.out || 'docs/style-guide.csv');
const fields = JSON.parse(fs.readFileSync(path.join(ROOT, 'theme/fields.json'), 'utf8'));
const base = fs.readFileSync(path.join(ROOT, 'theme/templates/layouts/base.html'), 'utf8');

const TIERS = [['desktop', 'Desktop'], ['large_laptop', 'Laptop ≤1366.98'], ['laptop', 'Laptop ≤1200.98'], ['tablet', 'Tablet ≤991.98'], ['mobile', 'Mobile ≤767.98']];
const PAD_TIERS = [['desktop', 'Desktop & ≤1366.98'], ['laptop', '≤1200.98'], ['tablet', '≤991.98'], ['mobile', '≤767.98']];

const byPath = {};
const index = (list, prefix) => list.forEach((f) => { const p = prefix ? `${prefix}.${f.name}` : f.name; byPath[p] = f; if (f.children) index(f.children, p); });
index(fields, '');

const resolve = (ref, depth = 0) => {
  if (depth > 10) return '';
  const p = ref.replace(/^theme\./, '');
  for (let i = p.split('.').length; i > 0; i--) {
    const parts = p.split('.');
    const fieldPath = parts.slice(0, i).join('.');
    const prop = parts.slice(i).join('.');
    if (byPath[fieldPath]) return prop ? propOf(byPath[fieldPath], prop, depth + 1) : byPath[fieldPath].default;
  }
  return '';
};
const propOf = (field, prop, depth = 0) => {
  const d = field.default || {};
  const own = prop.split('.').reduce((o, k) => (o == null ? o : o[k]), d);
  if (own !== undefined && own !== null && own !== '') return own;
  const ref = field.inherited_value && field.inherited_value.property_value_paths && field.inherited_value.property_value_paths[prop];
  return ref ? resolve(ref, depth) : '';
};
const get = (p) => byPath[p];
const val = (p) => (get(p) ? get(p).default : '');
const px = (v) => (v === '' || v === undefined || v === null ? '' : `${v}px`);
const color = (p) => {
  const f = get(p);
  if (!f) return '';
  const c = propOf(f, 'color');
  const o = f.default && f.default.opacity;
  return c ? `${String(c).toUpperCase()}${o !== undefined && o < 100 ? ` @ ${o}%` : ''}` : '';
};
const borderOf = (p) => {
  const f = get(p);
  if (!f) return '';
  const t = (f.default && f.default.top) || {};
  const w = t.width ? `${t.width.value}${t.width.units}` : '';
  const c = propOf(f, 'top.color');
  return [w, t.style, c && String(c).toUpperCase()].filter(Boolean).join(' ');
};
const fontOf = (p) => {
  const f = get(p);
  if (!f) return {};
  return { family: propOf(f, 'font'), set: propOf(f, 'font_set'), weight: propOf(f, 'variant'), color: propOf(f, 'color'), size: f.default && f.default.size };
};
const weight = (w) => (w === 'regular' ? '400' : w || '');
const padOf = (p) => {
  const f = get(p);
  const pd = f && f.default && f.default.padding;
  return pd ? `${pd.top.value} / ${pd.right.value} / ${pd.bottom.value} / ${pd.left.value}px` : '';
};
const label = (p) => (get(p) ? get(p).label : '');

const rows = [];
const row = (...cells) => rows.push(cells);
const blank = () => row('');

row('Style Guide', '', '', '', '', '', '', '', '', '', 'Project Detail');
row('Project', args.project || '(project name)');
row('Design source', args.design || '(Figma link / PDF / screenshots folder)');
row('HubSpot portal ID', args.portal || '(portal ID)');
row('HubSpot logins', 'In 1Password (never in this sheet)');
const kits = [...base.matchAll(/href="([^"]*typekit[^"]*)"/g)].map((m) => m[1]);
row('Adobe Fonts kit', kits.join(' | ') || '(none)');
row('Generated from', 'theme/fields.json (theme settings defaults) by tools/style-guide.js', '', '', '', '', '', '', '', '', `Generated ${new Date().toISOString().slice(0, 10)}`);
blank();

row('Typography', 'Font family', 'Font source', 'CSS variable', ...TIERS.map((t) => t[1]), 'Weight', 'Line height', 'Color', 'Notes');
for (const h of ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']) {
  const f = fontOf(`text.${h}.font`);
  row(h.toUpperCase(), f.family, f.set, `--${h}-font`, ...TIERS.map(([k]) => px(val(`text.${h}.sizes.${k}`))), weight(f.weight), val(`text.${h}.line_height`), String(f.color || '').toUpperCase(), `transform: ${val(`text.${h}.transform`) || 'none'}`);
}
{
  const f = fontOf('text.body_font.font');
  row('Body (p)', f.family, f.set, '--body-font', ...TIERS.map(([k]) => px(val(`text.body_font.sizes.${k}`))), weight(f.weight), val('text.body_font.line_height'), String(f.color || '').toUpperCase(), '');
  const e = fontOf('text.eyebrow.font');
  const es = px(val('text.eyebrow.size'));
  row('Eyebrow / small text', e.family, e.set, '--eyebrow-font', es, es, es, es, es, weight(e.weight), '', String(e.color || '').toUpperCase(), `uppercase: ${val('text.eyebrow.uppercase')}; letter spacing ${val('text.eyebrow.letter_spacing')}px; also form help text, blog meta, footer bottom bar`);
  const b = fontOf('text.buttons.font');
  const bs = px(val('text.buttons.size'));
  row('Buttons', b.family, b.set, '--btn-font', bs, bs, bs, bs, bs, weight(b.weight), val('text.buttons.line_height'), '', `transform ${val('text.buttons.transform')}; letter spacing ${val('text.buttons.letter_spacing')}px; colors per button below`);
  const l = fontOf('text.links.font');
  row('Links', l.family, l.set, '--link-font', '', '', '', '', '', weight(l.weight), '', String(l.color || '').toUpperCase(), `hover ${color('text.links.hover_color')}; underline offset ${val('text.links.underline_offset')}px (rich text only)`);
}
blank();

row('Global fonts', 'Family', 'Source', 'Fallback');
for (const k of ['primary', 'secondary']) { const f = get(`global_fonts.${k}`).default; row(label(`global_fonts.${k}`) || k, f.font, f.font_set, f.fallback); }
blank();

row('Theme colors', 'Hex', 'CSS variable', 'Setting');
for (const f of get('global_colors').children) row(f.label, color(`global_colors.${f.name}`), `--color-${f.name.replace(/_/g, '-')}`, `Global colors → ${f.label}`);
blank();

row('Button styling', 'Background', 'Text', 'Border', 'Radius', 'Padding desktop (T/R/B/L)', 'Padding mobile ≤767.98', 'Hover background', 'Hover text', 'Hover border', 'Class');
for (const b of get('buttons_group').children) {
  const p = `buttons_group.${b.name}`;
    row(b.label, color(`${p}.background.color`), color(`${p}.text.color`), borderOf(`${p}.border.border`), px(val(`${p}.corner.radius`)), padOf(`${p}.spacing.spacing`), padOf(`${p}.spacing.mobile_spacing`), color(`${p}.hover.background.color`), color(`${p}.hover.text.color`), borderOf(`${p}.hover.border.border`), `.btn-${b.name.replace(/_/g, '-')}`);
}
row('Button gap', px(val('spacing.button_gap')));
blank();

row('Container & spacing', 'Value', '', '', 'Notes');
row('Maximum content width', px(val('spacing.maximum_content_width')), '', '', 'Narrow container = 65% of this');
row('Gutter (left & right)', ...TIERS.map(([k]) => `${TIERS.find((t) => t[0] === k)[1]}: ${px(val(`spacing.gutter.${k}`))}`));
for (const s of ['small', 'medium', 'large']) row(`Section padding ${s}`, ...PAD_TIERS.map(([k, l]) => `${l}: ${px(val(`spacing.section_padding.${s}.${k}`))}`));
for (const f of get('spacing.elements').children) row(f.label, px(f.default));
row('Card radius', px(val('spacing.card_radius')));
row('Image radius', px(val('spacing.image_radius')));
row('Vertical spacing (dnd sections)', px(val('spacing.vertical_spacing')));
blank();

const flatColors = (group, title) => {
  row(title, 'Value', 'Setting path');
  const walk = (f, p, names) => {
    for (const c of f.children || []) {
      const q = `${p}.${c.name}`;
      const n = [...names, c.label];
      if (c.type === 'color') row(n.join(' → '), color(q), q);
      else if (c.type === 'border') row(n.join(' → '), borderOf(q), q);
      walk(c, q, n);
    }
  };
  walk(get(group), group, []);
  blank();
};
flatColors('header', 'Website header');
flatColors('footer', 'Website footer');
flatColors('forms', 'Forms');
flatColors('tables', 'Tables');

row('Breakpoints', 'Max width', 'Use');
[['Large laptop', '1366.98px'], ['Laptop', '1200.98px'], ['Tablet (mobile menu, columns stack)', '991.98px'], ['Mobile', '767.98px'], ['Small mobile (fine-tune only)', '575.98px'], ['Minimum supported width', '360px']].forEach((b) => row(...b));
blank();

row('Important notes for pre-launch');
[
  'Remove any noindex / nofollow robots meta tag before going live.',
  'Delete all dummy and QA pages before going live.',
  'Add meta titles and descriptions (content from the client).',
  'Verify every URL; external links need client approval and their target confirmed.',
  'Ask the client whether a cookie banner (e.g. OneTrust) is needed; add their script if so.',
  'Link every header and footer item.',
  'Replace all dummy text (e.g. FAQ) with client content.',
].forEach((n) => row(n));
blank();
row('Comments');
row(args.comments || '(fonts, deviations from the design, open questions)');

const cell = (v) => { const s = v === undefined || v === null ? '' : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n');
console.log(`wrote ${path.relative(ROOT, OUT)} (${rows.length} rows)`);
