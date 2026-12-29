# QA harness

Automated sandbox testing for the theme. One command uploads the theme, seeds QA content through the HubSpot API, republishes it, runs Playwright checks and writes a report.

## Setup (once)

1. A HubSpot service key for the test portal (51597413) with the scopes `content`, `forms` and `files`. Put its token in `.env` at the repo root: `SERVICE_KEY_TOKEN=...`. `.env` is gitignored and hsignored; the harness never prints the token.
2. `cd qa && npm install`. Playwright uses an installed Chromium; if none is found, run `npx playwright install chromium`. For `qa:cross` also run `npx playwright install firefox webkit` once.
3. Manual portal setup, after uploading the theme once (`hs cms upload theme custom-boilerplate-complete --account=51597413`):
   - Reference page: a website page on the theme's "Page" template with the slug `qa-base-module` and one Base Module in its main content area. Save it; a draft is enough. The harness only reads it, to copy HubSpot's layout format. Without it (and without a cached copy in `.cache/`) the first run stops with "No layout sample".
   - Navigation menu "QA – Menu" with sub-items (incl. a no-URL parent, a new-tab item and the QA – Base Module page), selected in the global Header, plus a header button. The Header Footer test page uses the menu by its ID: if you create the menu again, update the ID in `seed/header-footer.js` and `setup/menu.js`.
   - Global Header – Simple: a header button.
   - Global Footer: menu columns (one without a heading), social links (incl. "Other"), legal links, contact items.
   - Blog "QA – Blog" using the custom-boilerplate-complete listing and post templates.
   - Settings → Website → Pages → System pages: 404 template = `custom-boilerplate-complete/templates/system/404.html`.

## Run

```
cd qa
npm run qa              # upload → seed → republish → test → report → README status
npm run qa:no-upload    # skip the theme upload
npm run qa:no-readme    # don't rewrite the README status block
npm run qa:cross        # pre-merge/push: Chromium + Firefox + WebKit, plus Lighthouse
```

`npm run qa` runs the checks in Chromium only. `npm run qa:cross` (before a merge or push) runs every check in Chromium, Firefox and WebKit, then Lighthouse. `--browsers=firefox,webkit` (or `all`) and `--lighthouse` can also be passed on their own: `npm run qa -- --browsers=webkit`. WebKit is Playwright's WebKit build, the engine behind Safari, not Safari itself; real-Safari checks (macOS/iOS) stay manual.

Browser rows are tagged `[firefox]` / `[webkit]`; a checklist item passes only if it passes in every browser that ran. Screenshots go to `screenshots/<browser>/`.

### Lighthouse (qa:cross only)

Runs on Base Module, Form, Landing, one blog post and the blog listing, each at desktop and mobile (Lighthouse's own presets), in Playwright's Chromium. HTML reports go to `reports/<time>/lighthouse/`.

- Gated (FAIL below): accessibility 95, best practices 90, SEO 90. SEO skips `is-crawlable` (QA pages are noindex on purpose); the raw score is shown next to it.
- Performance is INFO only: scores vary between runs and HubSpot's own scripts affect it.
- Every failing audit is tagged by cause from its URLs or nodes: `theme` (theme CSS/JS, images, fonts, our markup), `hubspot` (HubSpot scripts and injected markup), `hubspot form markup` (HubSpot form HTML, styled by the theme), `third-party`, or `unattributed` (page-level metrics with no URL). Only `theme` items are ours to fix.

The report is written to `qa/reports/<timestamp>/report.md` with screenshots (gitignored). The command exits with code 1 when any check is FAIL (0 otherwise); BLOCKED checks could not run and are listed in the report. The README "Sandbox test checklist" status block (between the `qa-status` markers) is rewritten each run.

## Theme check

`node tools/check-theme.js <theme folder>` (default `theme/`, no portal needed) lists module fields that the module never uses, size or text-style settings outside the places allowed for them (Text group, Base Module spacing), unused or double global colors, links that repeat the menu field, fixed colors in `main.css`, several rules on one line, `url("{{ ... }}")`, which turns the file red in the HubSpot editor, and anything deleted in one file that another file still uses (module, file, setting, global color, button style). Exit code 1 when it finds something.

## Design QA (page against Figma, PDF or picture)

`design-qa.js` opens a page, measures it and compares it with the design. It is read only: it uploads and publishes nothing, and it needs no HubSpot token. It works on any page address you give it, or on a local HTML file.

```
cd qa
npm run design -- --url=<page> --figma="<link to one frame>"
npm run design -- --url=<page> --pdf=../Design/home.pdf --pdf-page=1 --width=1440
npm run design -- --url=<page> --image=../Design/home.png --width=1440
npm run design -- --config=../Design/design-qa.json --page="Home"
npm run design:test     # self-test on a local sample page
node preview/svg-sheet.js <folder with SVG files> <out.png>   # contact sheet of exported SVGs: look for lost masks (black blocks)
```

What each design source gives:

| Source | Compared by the script | By eye |
|---|---|---|
| Figma | text, letter case, font, size, weight, line height, letter spacing, text color, wrapping, position, distance to the text above, boxes (buttons, cards, fields, sections: size, radius, background, border), image size and place | gradients, see-through colors, icons, image crops |
| PDF | text, font, size, weight (when the font name has it), line height, text color, background behind text, wrapping, position, distance to the text above | boxes, images, icons |
| PNG picture | nothing | side-by-side pictures only |

**Photos and icons** are compared as pictures when the Figma frame has a design picture (`image`, or the Figma API). The script reports how much they look alike. A photo below 90% is a FAIL (crop, position, overlay), and so is one that is clearly lighter or darker. Icons below 40% are a FAIL and up to 80% MANUAL. Use a picture at full design width: small icons are hard to judge in a reduced one.

Every page is also opened at 1920, 1440, 1366, 1024, 767, 600 and 390 for a screenshot and these checks: horizontal scroll, text or fields cut off at the edge, texts on top of each other, words split over two lines, images that do not load, and once per page one H1, heading order and console errors. At the first width of 992px or more, every link, button and menu item is hovered and focused once: a **hover** or **focus** FAIL means nothing changes, so the element needs an effect (a logo is left out).

**Figma access** (one of two ways):

1. `FIGMA_TOKEN=...` in `.env` (a Figma personal access token that can only read file content). The answer is kept in `.cache/figma`, because View and Collab seats get very few requests a month; add `--refresh` after a design change.
2. `"figmaJson": "home.json"` in the config (or `--figma-json=`): the frame in the JSON format of the Figma REST API. The Figma Unlimited MCP server makes this file with `export_design` (use its `design.json`). Add `"image": "home.png"` to see the design in the side-by-side pictures; any scale works.

Layers in the design that lie exactly on top of an identical layer count once; hidden, clipped and masked parts are left out; see-through colors are mixed with the solid color behind them. If nothing solid is behind them, the color is BLOCKED.

**PDF:** the PDF page is scaled to `width`. Give the width the design was made for, or every size will be wrong. Outlined text cannot be read and is reported as BLOCKED.

**Config** (paths are relative to the config file; keep it in `/Design/`, which is gitignored, because it holds client links):

```json
{
  "pages": [
    {
      "name": "Home",
      "url": "https://example.com/",
      "frames": [
        { "figma": "https://www.figma.com/design/FILE/Name?node-id=12-345" },
        { "pdf": "home-mobile.pdf", "page": 1, "width": 390 }
      ],
      "map": { "Text in the design": ".css-selector-on-the-page" },
      "skipText": ["Lorem ipsum"],
      "ignore": [".chat-widget"]
    }
  ],
  "tolerance": { "layout": 5 }
}
```

- `map`: the page has other wording on purpose; compare the style with the text inside this selector.
- `skipText`: leave design texts that contain these words out.
- `ignore`: hide these elements before measuring. HubSpot's cookie banner and chat are always hidden.
- `tolerance`: `layout` (position, distance, box and image size) is 5px. Text styles are stricter: font size 0.6px, line height 1px, letter spacing 0.5px, radius 1px, weight exact, color 8 of 255 per channel (24 for text color read from a PDF).

**Result:** `reports/design-<time>/report.md`, `report.html` and `results.json`, with numbered side-by-side pictures. "Fix first" at the top of each page groups the same difference (for example one wrong gap in every form row). FAIL = different from the design, BLOCKED = could not be measured, MANUAL = compare by eye. Exit code 0 = no FAIL, 1 = at least one FAIL, 2 = the script could not run. Position mistakes are measured from the text above, so one wrong margin is not repeated for the rest of the page.

If no Chromium is found, set `CHROMIUM_PATH` to an installed Chrome.

## Visual review (after every run)

Rule checks don't catch layout problems, so every run ends with a human (or Claude) reading the screenshots in `reports/<time>/screenshots/` and reporting visual issues separately from rule failures. Review at every width that was captured:

- Full pages: `base-module-{1440,1366,1200,991,767,360}.png`, `landing-*.png`, `blog-post-*.png`, `blog-listing-1440.png`, `form-1440.png`.
- Menus: `menu-simple-level3-hover-1440.png`, `menu-mega-hover-1440.png`, `menu-mobile-{991,767,360}.png`, `header-mobile-accordion-767.png`, `header-simple-open-1440.png`.
- Parts: `footer-*.png`, `table-{1440,360}.png`, `arrow-{1440,360}.png`, `lists-*.png`.

Checklist:

1. Alignment: logo, menu, button and section content line up on the container edges; nothing is off-centre.
2. Spacing: consistent gaps between eyebrow, heading, text and buttons; section padding matches the preset; nothing is cramped or doubled.
3. Menu layout: dropdowns start at the header's bottom edge; flyouts sit beside their item; mobile menu starts at the top, rows are even, levels are clearly indented.
4. Hover and focus states: visible on every link level (colour + light background in drop-downs), focus outlines not clipped.
5. Overlap and cut-off: no text over images, nothing under the HubSpot badge, no clipped buttons or text, no horizontal scroll.
6. Text: readable contrast, no orphan words in buttons, headings wrap cleanly.

Before a merge, also run `npm run qa:cross` (Firefox + WebKit + Lighthouse).

## Safety

- The token must belong to portal 51597413 (checked before any call); `hs` always runs with `--account=51597413`.
- **Ownership by ID:** all writes go through `lib/writer.js`. The harness only updates or publishes objects it created itself, tracked by ID in `qa/.state/created.json` (gitignored, per portal). Everything else is read-only, whatever its name. There is no lookup by name.
- **Extra layers:** harness names start with `AUTO_PREFIX` ("QA – Auto", built from the `QA_PREFIX` constant in `config.js`, en dash) and pages/posts use `qa-auto-` slugs; existing objects are re-checked before every update and publish. Files go only to `/QA`, are never overwritten and are reused by ID. Nothing is ever deleted.
- **Dry run:** `npm run qa:dry-run` lists every write without making it (`reports/<time>/write-plan.md`). The first run in a portal (no state yet) automatically does a dry run and stops; review the plan, then run `npm run qa -- --confirm-first-run`. Every real run also saves its write plan.
- QA pages are noindex (`<meta name="robots">` in the page head HTML) and never added to menus.
- The page `/qa-base-module` is only read, to copy HubSpot's Base Module layout format (cached in `.cache/`); it is never changed.

## How republishing works

Each run writes `<meta name="qa-build" content="<commit>-<time>">` into every QA page and post and pushes it live, then waits until the live HTML shows that build before testing. Test URLs also get a `?qa=<time>` cache-busting query. A page that never shows the build fails the "serves this build" check instead of giving stale results.

## Files

- `config.js`: portal, site URL, `QA_PREFIX`, widths.
- `lib/`: API client (`hubspot.js`), expected values read from `theme/fields.json` (`theme-values.js`), write guard, `.env` loader, Chromium launcher, test image generator.
- `seed/`: Base Module section specs with expected results (`sections.js`), layout builder, seeding and republishing.
- `tests/`: Playwright checks, grouped by README sandbox check number; `tests/lighthouse.js`: Lighthouse run and audit attribution.
- `report.js`: report and README status block.
- `design-qa.js`, `design/`: design QA (Figma and PDF readers, page measuring, comparison, report, self-test).

## Editor-only checks

Regular runs (`npm run qa`) use the API and headless Playwright only. Checks 2, 13, 17, 17b and 19 need the HubSpot editor. They were done once on 2026-11-23. The report shows `EDITOR CHECK DUE` when `theme/fields.json`, a module `fields.json`, the header/footer modules, the partials or `base.html` change. Then re-run the editor checks once (with changed, non-default header/footer content), and record it with `node run.js --mark-editor-done`. If the harness code itself changes, read the full report, not only the summary.

## Theme settings live check (theme-live)
`node theme-live.js [group ...]` (groups: global_colors, spacing, text, buttons_group, forms, header, footer, fonts; no group = all). For each group it writes a temporary theme/fields.json with non-default values (a unique colour per colour field, +3 steps for numbers, the other option for choices), uploads it, republishes the QA pages, checks that every value reaches the served CSS and checks the rendered elements at 1920, 1440, 1366, 1200, 991, 767 and 360. It always restores the real fields.json (try/finally, copy kept in .state/fields.json.real; `node theme-live.js --restore` restores by hand) and uploads it again. Run `node theme-live.js --baseline` after a normal `npm run qa` first. Values saved in the portal's theme editor override the defaults: those fields show NOT APPLIED or FAIL (never a false pass) and must be reset in the theme editor to be tested (HubSpot has no per-field reset for number fields: use the "..." menu → Reset to default, then Publish theme). The `fonts` group changes the primary Google family (Lora), the weight and colour of every text style and the Adobe family name: it checks the CSS variables, the rendered family/weight/colour, that HubSpot serves only the used Google weights (self-served @font-face, font-display swap) and that the Adobe kit link stays; for Adobe only the family name and fallback are checked. A number that collides with another changed value in the static count is verified by the rendered rows instead. Never commit while a run is in progress.
