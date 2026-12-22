const { THEME_FOLDER } = require('../config');

const link = (href) => ({ url: { type: 'EXTERNAL', href, content_id: null }, open_in_new_tab: false, no_follow: false });
const mod = (name, label, params) => ({ kind: 'module', label, params: { path: `/${THEME_FOLDER}/modules/${name}`, type: 'module', schema_version: 2, ...params } });

const common = (key, opts = {}) => ({
  eyebrow: `QA ${key}`,
  description: '<p>Body text with a <a href="https://example.com/">text link</a> for colour checks.</p>',
  buttons: [{ text: 'Primary', style: 'primary', arrow: false, link: link('https://example.com/') }],
  advanced: { section_id: `qa-${key}`, custom_class: '', hide_desktop: false, hide_tablet: false, hide_mobile: false, show_section: true },
  style: {
    layout: opts.layout || {},
    background: { type: null, position: 'center', gradient_direction: 'right', ...(opts.background || {}) },
    spacing: { preset: 'm', change_spacing: false },
    content_align: { text_align_desktop: 'left', text_align_mobile: 'inherit' },
  },
});

const buildModules = (images) => {
  const img = (k) => ({ src: images[k].url, alt: `QA ${k} image`, width: images[k].width, height: images[k].height });
  const hero = (key, title, layout, extra = {}) => mod('hero', 'Hero', { ...common(key, { layout, background: extra.background }), heading: `<h1>${title}</h1>`, image: extra.noImage ? { src: '', alt: '' } : img('featured') });
  const mt = (key, title, layout, extra = {}) => mod('media-text', 'Media + Text', { ...common(key, { layout }), heading: `<h2>${title}</h2>`, media_type: extra.video ? 'video' : 'image', image: img('featured'), video_source: 'youtube', youtube_url: extra.video || '', thumbnail_source: 'auto' });
  return [
    hero('hero-split', 'QA hero split right 50/50', { layout: 'split', image_side: 'right', ratio: '50-50', mobile_order: 'text' }),
    hero('hero-split-left', 'QA hero split left 60/40, image first when stacked', { layout: 'split', image_side: 'left', ratio: '60-40', mobile_order: 'image' }),
    hero('hero-boxed', 'QA hero boxed, white card left', { layout: 'boxed', box_position: 'left', image_position: 'center' }),
    hero('hero-boxed-dark', 'QA hero boxed, dark card center', { layout: 'boxed', box_position: 'center', card_color: { color: '#0B1F3A', opacity: 100 }, image_position: 'top' }),
    hero('hero-boxed-noimg', 'QA hero boxed without image', { layout: 'boxed', box_position: 'right' }, { noImage: true, background: { type: 'color', color: { color: '#334155', opacity: 100 } } }),
    mt('mt-left', 'QA media left, plain', { media_position: 'left', ratio: '50-50', mobile_order: 'media', box_style: 'plain' }),
    mt('mt-right-card', 'QA media right 40/60, card, text first', { media_position: 'right', ratio: '40-60', mobile_order: 'text', box_style: 'card' }),
    mt('mt-top-box', 'QA media top, dark background box', { media_position: 'top', box_style: 'box', panel_color: { color: '#0B1F3A', opacity: 100 } }),
    mt('mt-video', 'QA video right', { media_position: 'right', ratio: '50-50', mobile_order: 'media', box_style: 'plain' }, { video: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ' }),
  ];
};

module.exports = { buildModules };
