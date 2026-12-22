const OX = -300;
const OY = 1200;
let id = 0;

const color = (hex) => ({ r: parseInt(hex.slice(1, 3), 16) / 255, g: parseInt(hex.slice(3, 5), 16) / 255, b: parseInt(hex.slice(5, 7), 16) / 255, a: 1 });
const solid = (hex) => [{ type: 'SOLID', blendMode: 'NORMAL', color: color(hex) }];
const box = (x, y, width, height) => ({ x: x + OX, y: y + OY, width, height });

const text = (characters, [x, y, w, h], size, lineHeightPx, { weight = 400, fill = '#1F2937', align = 'LEFT', resize = 'WIDTH_AND_HEIGHT', ...style } = {}) => ({
  id: `1:${++id}`, name: characters, type: 'TEXT', characters, absoluteBoundingBox: box(x, y, w, h), fills: solid(fill), characterStyleOverrides: [], styleOverrideTable: {},
  style: { fontFamily: 'Arial', fontWeight: weight, fontSize: size, lineHeightPx, letterSpacing: 0, textAlignHorizontal: align, textAlignVertical: 'TOP', textAutoResize: resize, ...style },
});
const frame = (name, [x, y, w, h], { fill, stroke, radius = 0, image } = {}, children = []) => ({
  id: `1:${++id}`, name, type: 'FRAME', absoluteBoundingBox: box(x, y, w, h), cornerRadius: radius, fills: image ? [{ type: 'IMAGE', blendMode: 'NORMAL', scaleMode: 'FILL', imageRef: 'x' }] : fill ? solid(fill) : [], strokes: stroke ? solid(stroke) : [], strokeWeight: 1, children,
});

const intro = text('Start with a tested theme, change the settings and launch a new website in days, not in weeks or months.', [60, 296, 600, 52], 18, 26, { fill: '#FFFFFF', resize: 'HEIGHT' });
intro.characterStyleOverrides = [...Array(51).fill(0), ...Array(6).fill(1)];
intro.styleOverrideTable = { 1: { fontWeight: 700 } };

const card = (x, title, body) => frame('Card', [x, 740, 424, 142], { fill: '#FFFFFF', stroke: '#CBD5E1', radius: 8 }, [
  text(title, [x + 25, 765, 80, 24], 20, 24, { weight: 700 }),
  text(body, [x + 25, 801, 374, 24], 16, 24, { resize: 'HEIGHT' }),
  text('Learn more', [x + 25, 837, 81, 20], 16, 20),
]);

module.exports = {
  name: 'Sample', nodes: { '1:1': { document: frame('Desktop', [0, 0, 1440, 1206], { fill: '#F8FAFC' }, [
    text('Acme Studio', [60, 28, 120, 24], 20, 24, { weight: 700 }),
    text('Contact', [1300, 30, 80, 20], 16, 20, { align: 'RIGHT', resize: 'NONE' }),
    frame('Hero', [0, 80, 1440, 500], { fill: '#0B1F3A' }, [
      text('Our approach', [60, 180, 150, 20], 16, 20, { fill: '#FFFFFF', letterSpacing: 1.6, textCase: 'UPPER' }),
      text('Build your site faster', [60, 216, 600, 56], 48, 56, { weight: 700, fill: '#FFFFFF', resize: 'HEIGHT' }),
      intro,
      frame('Button', [60, 380, 180, 44], { fill: '#3B82F6', radius: 24 }, [text('Get started', [110, 392, 80, 20], 16, 20, { fill: '#FFFFFF', align: 'CENTER' })]),
      frame('Hero image', [880, 180, 500, 300], { image: true, radius: 4 }),
    ]),
    text('What we do', [60, 660, 1320, 40], 32, 40, { weight: 700, align: 'CENTER', resize: 'HEIGHT' }),
    card(60, 'Themes', 'One theme for each client.'),
    card(508, 'Pages', 'Pages built from modules.'),
    card(956, 'Checks', 'Every page is measured.'),
    frame('Form', [0, 962, 1440, 164], { fill: '#E2E8F0' }, [
      frame('Field', [60, 1022, 400, 44], { fill: '#FFFFFF', stroke: '#64748B', radius: 4 }, [text('Work email', [77, 1034, 80, 20], 16, 20, { fill: '#64748B' })]),
      frame('Submit', [476, 1022, 140, 44], { fill: '#0B1F3A', radius: 4 }, [text('Send', [528, 1034, 36, 20], 16, 20, { fill: '#FFFFFF', align: 'CENTER' })]),
    ]),
    text('First office\nSecond office', [60, 1146, 90, 40], 14, 20),
    { ...text('Hidden note', [60, 10, 90, 20], 14, 20), visible: false },
  ]) } },
};
