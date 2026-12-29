const fs = require('fs');
const path = require('path');
const playwright = require('playwright');

const BROWSERS = ['chromium', 'firefox', 'webkit'];

const installedChromium = () => {
  const base = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  const dirs = fs.existsSync(base) ? fs.readdirSync(base).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse() : [];
  for (const dir of dirs) {
    const exe = path.join(base, dir, 'chrome-win64', 'chrome.exe');
    if (fs.existsSync(exe)) return exe;
  }
  return null;
};

// Chrome or Edge already on this computer, used when Playwright's own browser is missing.
const installedChrome = () => [
  ...[process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean).flatMap((b) => [path.join(b, 'Google/Chrome/Application/chrome.exe'), path.join(b, 'Microsoft/Edge/Application/msedge.exe')]),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].find((f) => fs.existsSync(f));

const chromiumPath = () => {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const own = playwright.chromium.executablePath();
  if (own && fs.existsSync(own)) return own;
  const exe = installedChromium() || installedChrome();
  if (!exe) throw new Error('No Chromium found. Run "npx playwright install chromium" in qa/.');
  return exe;
};

const launch = async (name = 'chromium') => {
  if (!BROWSERS.includes(name)) throw new Error(`Unknown browser "${name}" (use ${BROWSERS.join(', ')}).`);
  if (name !== 'chromium') {
    try {
      return await playwright[name].launch();
    } catch (err) {
      throw new Error(`${name} could not start (${err.message.split('\n')[0]}). Run "npx playwright install ${name}" in qa/.`);
    }
  }
  return playwright.chromium.launch({ executablePath: chromiumPath() });
};

module.exports = { launch, chromiumPath, BROWSERS };
