// node new-project.js <target folder> [--label="Client Name"]
// Copies the boilerplate that ships with the skill into a new, empty project folder.
const fs = require('fs');
const path = require('path');

const stop = (text) => { console.error(text); process.exit(1); };
const args = process.argv.slice(2);
const spaced = args.indexOf('--label'); // --label "Name" works like --label="Name"
if (spaced >= 0) args.splice(spaced, 2, `--label=${args[spaced + 1] || ''}`);
const labelArg = args.find((a) => a.startsWith('--label='));
const target = args.find((a) => !a.startsWith('--'));
const wrong = args.filter((a) => a !== target && a !== labelArg);
const source = path.join(__dirname, '..', 'assets', 'project');

if (!target) stop('Usage: node new-project.js <target folder> [--label="Client Name"]');
if (!fs.existsSync(path.join(source, 'theme', 'fields.json'))) stop(`The boilerplate is missing from ${source}. This copy of the skill is not complete: install the packaged skill again, or work in a clone of the boilerplate repository.`);

if (wrong.length) stop(`Not understood: ${wrong.join(' ')}. Put the client name in quotes: --label="Client Name"`);
if (labelArg === '--label=') stop('The client name after --label is empty.');

const out = path.resolve(target);
const folder = path.basename(out);
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(folder)) stop(`"${folder}" is also the theme folder name in HubSpot: use lowercase letters, numbers and hyphens, for example acme-website.`);
if (fs.existsSync(out) && fs.readdirSync(out).length) stop(`${out} is not empty. Nothing was copied.`);

const label = labelArg ? labelArg.slice('--label='.length).trim() : folder.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
const RENAME = { 'project-rules.md': 'CLAUDE.md', 'gitignore.txt': '.gitignore', 'hsignore.txt': '.hsignore', 'claude-settings.json': path.join('.claude', 'settings.json') };

fs.mkdirSync(path.join(out, '.claude'), { recursive: true });
fs.readdirSync(source).forEach((name) => fs.cpSync(path.join(source, name), path.join(out, RENAME[name] || name), { recursive: true }));

fs.mkdirSync(path.join(out, 'Design'), { recursive: true });

const themeFile = path.join(out, 'theme', 'theme.json');
const theme = JSON.parse(fs.readFileSync(themeFile, 'utf8'));
theme.label = label;
fs.writeFileSync(themeFile, `${JSON.stringify(theme, null, 2)}\n`);

console.log(`Project: ${out}
Theme label: ${label}
Boilerplate: ${fs.readFileSync(path.join(out, 'boilerplate-version.txt'), 'utf8').trim()}

Next:
1. Read ${path.join(out, 'CLAUDE.md')} (project rules).
2. In ${path.join(out, 'qa')}: npm install, then npx playwright install chromium if no Chromium is found.
3. Upload from the project folder: node tools/upload-theme.js --account=<portal id> (it stops and asks before it changes a theme or page that already exists)`);
