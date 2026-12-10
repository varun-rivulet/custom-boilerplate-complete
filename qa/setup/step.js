const fs = require('fs');
const { connect, go, act, shot, assertPortal } = require('./ui');

const [, , file, name = 'step'] = process.argv;

const run = async () => {
  const { context } = await connect();
  const p = context.pages().find((x) => /hubspot\.com/.test(x.url())) || context.pages()[0];
  await p.setViewportSize({ width: 1500, height: 1000 });
  p.on('dialog', (d) => d.accept());
  assertPortal(p);
  const body = fs.readFileSync(file, 'utf8');
  const fn = new Function('p', 'go', 'act', 'shot', 'log', `return (async () => { ${body} })();`);
  const out = await fn(p, go, act, shot, (...a) => console.log('[step]', ...a));
  if (out !== undefined) console.log(typeof out === 'string' ? out : JSON.stringify(out, null, 1));
  console.log(await shot(p, name));
  process.exit(0);
};
run().catch(async (e) => { console.log('ERR', e.message.split('\n')[0]); try { const { context } = await connect(); console.log(await shot(context.pages()[0], `${name}-error`)); } catch {} process.exit(1); });
