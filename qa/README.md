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

## Editor-only checks

Regular runs (`npm run qa`) use the API and headless Playwright only. Checks 2, 13, 17, 17b and 19 need the HubSpot editor. They were done once on 2026-11-23. The report shows `EDITOR CHECK DUE` when `theme/fields.json`, a module `fields.json`, the header/footer modules, the partials or `base.html` change. Then re-run the editor checks once (with changed, non-default header/footer content), and record it with `node run.js --mark-editor-done`. If the harness code itself changes, read the full report, not only the summary.

## Theme settings live check (theme-live)
`node theme-live.js [group ...]` (groups: global_colors, spacing, text, buttons_group, forms, header, footer, fonts; no group = all). For each group it writes a temporary theme/fields.json with non-default values (a unique colour per colour field, +3 steps for numbers, the other option for choices), uploads it, republishes the QA pages, checks that every value reaches the served CSS and checks the rendered elements at 1920, 1440, 1366, 1200, 991, 767 and 360. It always restores the real fields.json (try/finally, copy kept in .state/fields.json.real; `node theme-live.js --restore` restores by hand) and uploads it again. Run `node theme-live.js --baseline` after a normal `npm run qa` first. Values saved in the portal's theme editor override the defaults: those fields show NOT APPLIED or FAIL (never a false pass) and must be reset in the theme editor to be tested (HubSpot has no per-field reset for number fields: use the "..." menu → Reset to default, then Publish theme). The `fonts` group changes the primary Google family (Lora), the weight and colour of every text style and the Adobe family name: it checks the CSS variables, the rendered family/weight/colour, that HubSpot serves only the used Google weights (self-served @font-face, font-display swap) and that the Adobe kit link stays; for Adobe only the family name and fallback are checked. A number that collides with another changed value in the static count is verified by the rendered rows instead. Never commit while a run is in progress.
