const fs = require('fs');
const path = require('path');
const { REPO_ROOT } = require('../config');

const THEME_DIR = path.join(REPO_ROOT, 'theme');
const TIER_NAMES = ['desktop', 'large_laptop', 'laptop', 'tablet', 'mobile'];
const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];

const fields = {};
const collect = (list, trail) => list.forEach((f) => {
  const here = [...trail, f.name];
  if (f.children) collect(f.children, here);
  else fields[here.join('.')] = f;
});
collect(JSON.parse(fs.readFileSync(path.join(THEME_DIR, 'fields.json'), 'utf8')), []);

const setPath = (obj, keys, value) => {
  const last = keys[keys.length - 1];
  const target = keys.slice(0, -1).reduce((o, k) => { o[k] = o[k] || {}; return o[k]; }, obj);
  target[last] = value;
};

const readPath = (full) => {
  const parts = full.replace(/^theme\./, '').split('.');
  for (let i = parts.length; i > 0; i--) {
    const name = parts.slice(0, i).join('.');
    if (fields[name]) return parts.slice(i).reduce((v, k) => (v === null || v === undefined ? v : v[k]), value(name));
  }
  throw new Error(`theme/fields.json has no field for "${full}".`);
};

// The default of a theme field, with inherited properties filled in the way HubSpot does until an editor changes them.
const value = (name) => {
  const field = fields[name];
  if (!field) throw new Error(`theme/fields.json has no field "${name}".`);
  const isObject = field.default && typeof field.default === 'object';
  const out = isObject ? JSON.parse(JSON.stringify(field.default)) : field.default;
  const inherited = (field.inherited_value && field.inherited_value.property_value_paths) || {};
  if (isObject) Object.entries(inherited).forEach(([prop, source]) => setPath(out, prop.split('.'), readPath(source)));
  return out;
};

const cssColor = ({ color, opacity }) => {
  if (!color || opacity === 0) return 'rgba(0, 0, 0, 0)';
  const n = parseInt(color.slice(1), 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255].join(', ');
  return opacity === undefined || opacity === null || opacity >= 100 ? `rgb(${rgb})` : `rgba(${rgb}, ${opacity / 100})`;
};
const color = (name) => cssColor(value(name));

const tierOf = (w) => (w >= 1367 ? 0 : w >= 1201 ? 1 : w >= 992 ? 2 : w >= 768 ? 3 : 4);
const fontSize = (style, w) => value(`text.${style === 'p' ? 'body_font' : style}.sizes.${TIER_NAMES[tierOf(w)]}`);
const sectionPad = (size, w) => value(`spacing.section_padding.${size}.${w >= 1201 ? 'desktop' : TIER_NAMES[tierOf(w)]}`);

const paddingCss = (name) => {
  const { top, right, bottom, left } = value(name).padding;
  const [t, r, b, l] = [top, right, bottom, left].map((s) => `${s.value}${s.units}`);
  if (l !== r) return `${t} ${r} ${b} ${l}`;
  if (b !== t) return `${t} ${r} ${b}`;
  return r === t ? t : `${t} ${r}`;
};

const button = (variant) => {
  const p = `buttons_group.${variant.replace(/-/g, '_')}`;
  const size = value('text.buttons.size');
  return { bg: color(`${p}.background.color`), radius: value(`${p}.corner.radius`), size, lineHeight: size * value('text.buttons.line_height'), pad: paddingCss(`${p}.spacing.spacing`), padMobile: paddingCss(`${p}.spacing.mobile_spacing`) };
};

const weightOf = (font) => (/\d{3}/.exec(font.variant || '') || ['400'])[0];
const fontFields = Object.keys(fields).filter((name) => fields[name].type === 'font' && !name.startsWith('global_fonts.'));
// 500 is the fixed --fw-medium weight (menu links, form labels), used with the body font.
const usedWeights = (family) => {
  const weights = fontFields.map(value).filter((f) => f.font === family).map(weightOf);
  if (value('text.body_font.font').font === family) weights.push('500');
  return [...new Set(weights)];
};

const kitUrl = (/https:\/\/use\.typekit\.net\/\w+\.css/.exec(fs.readFileSync(path.join(THEME_DIR, 'templates', 'layouts', 'base.html'), 'utf8')) || [null])[0];
const needsKit = ['global_fonts.primary', 'global_fonts.secondary'].some((name) => value(name).font_set === 'ADOBE');
const kitLoaded = (responses) => !needsKit || (Boolean(kitUrl) && responses.some((r) => r.url.startsWith(kitUrl) && r.status === 200));

module.exports = { HEADINGS, value, cssColor, color, fontSize, sectionPad, button, usedWeights, kitUrl, needsKit, kitLoaded };
