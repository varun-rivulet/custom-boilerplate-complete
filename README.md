# Custom Boilerplate (HubSpot CMS theme)

## Start a new project

Do the steps in order. Commands are given for Windows (PowerShell) and Mac (Terminal); where there is one command, it is the same on both.

**1. Install the tools (once per computer)**

| Tool | Windows (PowerShell) | Mac (Terminal) |
| --- | --- | --- |
| Node.js 20 or newer (includes npm) | `winget install OpenJS.NodeJS.LTS` | `brew install node` (or download from nodejs.org) |
| Git | `winget install Git.Git` | `brew install git` (or `xcode-select --install`) |
| HubSpot CLI | `npm install -g @hubspot/cli` | `npm install -g @hubspot/cli` (add `sudo` only if you get a permission error) |

Open a new terminal and check each one: `node -v`, `git --version`, `hs --version`.

**2. Clone the repo** into a new folder for the client (one copy per client, no child themes):

```
git clone https://github.com/varun-rivulet/custom-boilerplate-complete.git <client-name>-website
cd <client-name>-website
```

**3. Connect the HubSpot CLI to the client's HubSpot portal** (live, sandbox or test). Run `hs init` in the project folder and follow the prompts. Check it with `hs account list`. This creates `hubspot.config.yml`, which is git-ignored.

**4. Add the service key token.** Create a HubSpot service key for that portal with the scopes `content`, `forms` and `files`, then create a file named `.env` in the project root (git-ignored) with one line:

```
SERVICE_KEY_TOKEN=<your token>
```

Create the empty file with `New-Item .env` (Windows) or `touch .env` (Mac). Never commit, print or share the token.

This token is for building in the client's portal. The QA harness (`npm run qa`) runs only in the boilerplate's own test portal and stops with "Portal guard" when `.env` holds any other portal's token. To run it, use a boilerplate copy whose `.env` has the test portal's token (`qa/README.md`, Setup).

**5. Install the QA tools** (Playwright and Lighthouse):

| Windows (PowerShell) | Mac (Terminal) |
| --- | --- |
| `cd qa; npm install` | `cd qa && npm install` |

Playwright uses an installed Chromium; if none is found, run `npx playwright install chromium`.

**6. Start Claude Code** in the project folder and give it the design (Figma link, PDF or screenshots) and the portal ID. It follows `.claude/skills/design-to-hubspot/SKILL.md` and the rules in `CLAUDE.md`: extract the design values, get the settings approved, update the theme settings, header and footer, then the modules (library first, then clone the Base Module).

   Starter message to paste and fill in:

   ```
   New project <client>.
   Design: <Figma link with node-id, or PDF/screenshots in Design/>.
   HubSpot portal ID: <portal id>.
   Pages: <e.g. home and about>.
   Follow the design-to-hubspot skill.
   ```

**7. Upload to the client's portal**, with the portal ID on every command: `node tools/upload-theme.js --account=<portal ID>`. The project folder's name (`<client-name>-website`) is the theme name in HubSpot. A new theme uploads at once. If that name is already in the portal, or existing pages use the theme, the script stops, lists them and uploads nothing until you approve the list. Never use the account name; `hs` silently falls back to the default account.

Read first: `CLAUDE.md` (project rules), `library/README.md` (ready-made modules) and `qa/README.md` (test harness). Keep client files (QA reports, briefs, style guides) out of the repo.

A reusable HubSpot theme you can clone for each new client. You re-skin it by changing theme settings only (colors, fonts and spacing), with no code edits. The full README and the client clone checklist come in Phase 7. This file covers the foundation (Phase 2) and the Base Module clone checklist (Phase 3).

## Package the skill

`node tools/build-skill.js` makes `dist/design-to-hubspot.zip`: the `design-to-hubspot` skill with this boilerplate, the module library and the design QA inside it. Upload the file under Customize > Skills on claude.ai, or unzip it into `~/.claude/skills/`. With the skill installed, a new project needs no clone: Claude makes the project folder itself.

The package is built from the files in this repository, so fix a fault here, commit, build again and upload the new file. The commit it was built from is in `boilerplate-version.txt` of every project. The build stops when something of the test portal or of another project would end up in the package.

## Complete theme (this copy)

This folder is the complete version of the boilerplate: every Phase 4 module is installed in `theme/modules` and its CSS is in `theme/css/main.css`. Upload the boilerplate itself under its own name so it never overwrites the minimal theme (a client project uses `<client-name>-website`, step 7): `hs cms upload theme custom-boilerplate-complete --account=<portal ID>`. The "Module showcase" page template shows every module variant. The Form Section needs a form picked in the editor.

| Module | Variants |
| --- | --- |
| Hero | Split / Boxed |
| Media + Text | Image or video, left / right / top, plain / card / background box; optional icon list (icon, title, text) |
| Cards Grid | Icon / Image / Number, 2 / 3 / 4 columns |
| Bento Grid | Mosaic or equal tiles (3 / 4 / 5 columns), image cover / top / left / right, text over the picture |
| Logo Row | Row of separate logo images (each its own file, optional link): spread or centered, wraps or stacks on mobile |
| Info Bar | Strip of icon + text items with optional stars, separators and a right-hand group |
| Slider | Testimonials (stars, cards, 2+ per view, arrows at the sides) / Feature cards / Logos |
| Accordion | Default / Stat / Image (native details, no JS) |
| Form Section | Split (form left or right) / Full-width two-column form |
| Rich Text | Free text, optional custom width |
| CTA Banner | Row / Stacked, boxed or not |
| Divider | Thickness, style, color, width, position |

## Folder layout

```
theme/                 everything that uploads to HubSpot (and nothing else)
  theme.json           theme label, screenshot, editor breakpoint
  fields.json          theme settings: global colors and fonts, spacing, text, buttons, forms, website header and footer
  css/main.css         the one shared stylesheet (tokens, sections and their media queries)
  css/generic/         _reset.css and _normalize.css (kept as separate files, included in main.css)
  css/swiper.min.css   vendor file
  js/main.js           theme JS: slider init with a data-* init guard
  js/swiper.min.js     vendor file
  images/              placeholder logo and theme screenshot
  modules/             base-module (clone template), header, header-simple, footer, hero, media-text, cards-grid, slider, accordion, form-section, rich-text, cta-banner, divider
  templates/           layouts/base.html, page, landing page, blog listing, blog post, partials, system pages
docs/                  internal docs (never uploaded)
library/               clean copies of Hero and Media + Text and their test hooks (never uploaded; the modules are already installed in theme/)
```

`.hsignore` keeps `docs/`, `CLAUDE.md` and this README out of uploads. `.gitignore` keeps `hubspot.config.yml` (CLI credentials) out of git.

## Vendor versions

| Library | Version | Files |
|---|---|---|
| Swiper | **14.3.0** (pinned, released 2026-09-28) | `theme/js/swiper.min.js`, `theme/css/swiper.min.css` (the bundle build) |
| normalize.css | 8.0.1 | `theme/css/generic/_normalize.css` |

**Possible optimisation (not done yet):** Swiper currently loads on every page. Later it could load only on pages that have a slider module, by moving the `require_js` / `require_css` calls for Swiper into the slider module's `module.html`.

The vendor files keep their MIT license banners. The only change to them is that the source-map reference lines were removed, because the `.map` files are not shipped. To upgrade Swiper, replace both files with the same version and update this table.

## Fonts

- **Primary font:** a Google font picked in Theme settings → Global fonts → Primary. The default is Inter. HubSpot loads it through its font field, only in the weights the text styles pick (default: 500 for headings).
- **Secondary font:** Peridot PE Variable from Adobe Fonts (Typekit). `layouts/base.html` loads the kit with `<link rel="stylesheet" href="https://use.typekit.net/kwi4rat.css">` in `<head>`, before the theme CSS. Theme settings → Global fonts → Secondary holds the CSS family name `peridot-pe-variable` (font set Adobe) and its fallback (default sans-serif).
  - It is one variable font covering weights 100–950, upright only. Italic text is slanted by the browser (`font-synthesis: style`, set for every text style that uses a non-Google font); weights are never faked.
  - The kit also contains Area Extended, Area Extended Light, Area Normal, Area Normal Light and Neue Kabel. They only download if CSS uses them.
  - **Adobe kit settings (in Adobe Fonts, not in the theme):** add every domain the site runs on (including the HubSpot preview and `*.hs-sites.com` domains) to the kit, or the font won't load there. The kit currently uses `font-display: auto`; set it to `swap` in the kit settings to match our rule.
  - **Re-skin:** replace the `<link>` in `layouts/base.html`. If the family name changes, update the default of `global_fonts.secondary` in `theme/fields.json` (HubSpot's font picker can't select Adobe families).
- **Text styles:** each style in Theme settings → Text (H1–H6, Body, Links, Eyebrow, Buttons) has its own font field that follows Primary or Secondary until changed, and sets the weight and color (Buttons: no color, each button sets its own in Buttons Group). Other groups only have a text color. **Defaults:** headings use Primary (Inter 500). Body, links, eyebrow and buttons use Secondary. Forms follow the body font; the form title uses the H5 style and has its own color.
- **Sizes:** H2–H6 and body have one size per breakpoint tier (Text → style → Font size). Line heights are per style. There are no Display, Lead or Small styles: small text (form help text, blog dates and meta, footer bottom bar) uses the eyebrow size.

## Shadows

The header dropdown uses `--shadow-md`, whose color is the heading color mixed with transparency (`color-mix()`), so it re-skins with the colors. There is no shadow setting (card shadow was removed).

## Heading sizes and image radius

- **H1–H6 and body** have one size setting per breakpoint (Theme settings → Text → Heading one (H1) … → Font size). H1 defaults: 85px desktop, 81px ≤1366.98, 71px ≤1200.98, 58px ≤991.98, 47px ≤767.98.
- **Image radius** (Theme settings → Spacing → Image radius, default 4px) rounds images inside any element with the utility class `.img-radius` (the class goes on the image wrapper, for example `<div class="section-media img-radius">`). The Base Module image and the blog post featured image use it. Logos, icons, header and footer images and images inside rich text don't get the class, so they are never rounded. New modules add the class to their content-image wrapper.

## Colors

Theme settings → **Global colors** (closed until you open it) holds the 16 palette colors: Primary, Text, Secondary, White, Page background, Heading, Dark, Secondary tint (light), Secondary tint, Accent tint, Primary tint, Muted, Accent, Primary dark, Highlight and Border. They are the only hex values you normally change. In a client project, delete the colors the site does not use. Every other color setting (text styles, buttons, forms, website header and footer) is a color picker that follows a palette color until someone changes it.

- **When you change Primary, update Primary dark too.** Primary dark is a fixed color, not calculated from Primary.
- **Page background** is the body background. **Border** is for decorative lines only; form inputs have their own border (Forms → Fields → Border).
- Narrow pages (blog post, system pages) use `.container-narrow`, which is 65% of the maximum content width (858px at the default 1320px). There is no separate setting.

How modules use them:
- Light backgrounds use the text style colors (Text → H1–H6, Body, Links, Eyebrow).
- Text always uses the **Text** colors, on every background (there is no Text on dark backgrounds group and no Auto / Dark / Light text option). Buttons keep the variant the editor selected. On dark backgrounds, choose a suitable button variant (e.g. White or White outline).
- **Website header** and **Website footer** hold colors only; sizes and spacing of the header and footer are in `main.css`. The footer has one text color for all its text and headings, used at 25% opacity for dividers; links (incl. social icons) have their own color and hover color. Header menu links grow a bar from the left on hover; drop-down links get the Link hover text and background colors.
- **Tables** (Theme settings → Tables) style tables in rich text (Base Module description, blog posts, HubSpot rich text): header row text and background, body text, border color and width, cell padding and optional striped rows. Wide tables in the Base Module and blog posts scroll sideways inside their own box on small screens.
- **Buttons:** Base Module buttons and both header buttons have a "Show arrow" toggle (arrow icon after the text; it moves 4px to the right on hover, not with reduced motion).

### Re-skin warning: check contrast

The defaults pass WCAG AA: 4.5:1 for text and 3:1 for outline button borders. The tightest pair is **heading text on a primary background (4.85:1)**, which the primary button uses. When you change a client's colors, re-check at least these pairs:

- heading on primary (primary button text, primary outline button hover)
- white on secondary and dark (secondary and dark buttons)
- heading on accent (accent button)
- accent on dark (eyebrow and link on dark backgrounds)
- secondary (links) and text on page background
- primary on page background and white on dark (outline borders, 3:1)
- muted on white (form input borders and placeholder text)

If a pair fails, change the setting that uses it (for example the button's text color) to another palette color. Don't add new hex values.

## Header
Header and Header – Simple are regular (non-global) modules inside global partials. Their `fields.json` defaults render a complete header (logo placeholder, "Get started" button) and footer (columns, contact, social and legal links with `#` links) in a fresh portal; only the Header menu has to be selected. The content is edited in one click and is still shared by every page that uses the header.

- **Header** (`modules/header.module`, static `{% module "site_header" %}` tag in `templates/partials/header.html`): logo, menu and header button. Used by the page, blog and system templates.
- **Header – Simple** (`modules/header-simple.module`, static `{% module "site_header_simple" %}` tag in `templates/partials/header-simple.html`): logo and header button only, no navigation. Used by the landing page template. It reuses the Header's classes and CSS (`.site-header`, `.site-header-inner`, `.site-header-logo`, `.site-header-cta`) and follows the same Website header theme settings and bottom border toggle.

**The logo is set in both modules (Header and Header – Simple).** When you re-skin for a client, update the logo, logo link and alt text in each. The logo alt text is the image's alt field; when it is empty the code uses "Home".

Header menu style: Simple dropdown or Mega menu, both with 3 levels. Simple: level 2 in a dropdown that starts at the header's bottom edge, level 3 in a flyout beside its item (it opens to the left near the screen edge). Mega: top item → column heading → links in a full-width panel. On tablet and mobile (≤991.98px) all levels are nested accordions in the menu panel. Keep the desktop menu on one row: use short top-level labels (one or two words, about 4–6 items) and a wide, short logo (it is shown 150px wide). If the menu wraps to a second row, the items spread over the header height and the drop-downs no longer start exactly at the header's bottom edge. On small screens, Header – Simple shrinks the logo (down to 96px wide) so the logo and button stay on one row. The menu tree is rendered with HubL `menu()`. Optional header button: a link button (any of the 9 theme button styles) with an optional arrow. Colors come from Theme settings → Website header (menu link color; drop-down link color, link hover text and background, panel background and border; header background); the module itself only has the bottom border and sticky toggles. For HubSpot CTAs, see "HubSpot CTA buttons (opt-in add-on)". 

No Mega menu in the design? Remove it with its fields and CSS (checklist: `.claude/skills/design-to-hubspot/SKILL.md`, step 5). The Simple dropdown stays.

**Sticky header:** a toggle in the Style tab of Header and Header – Simple (default off). HubSpot wraps the header partial in its own `<div>`, so `position: sticky` on `.site-header` alone would only stick inside that wrapper. `layouts/base.html` therefore wraps the header block in `<div class="site-header-wrap">`; `js/main.js` adds `.is-sticky` to it (CSS: `position: sticky; top: 0; z-index: 100`) and sets `--site-header-height`, which `html` uses as `scroll-padding-top` so anchor links don't land under the header. While sticky, an open mobile menu scrolls inside the remaining screen height. The header stays in the page flow, so content never hides under it.

**Header animations (the only animated part of the theme).** Menu links show a 2px bar that grows from the left on hover, focus, open parent and the active page (.25s). The Simple dropdown and the Mega panel unroll from the header's bottom edge (.25s) and roll up on close (.2s); level 3 slides out sideways from its item. With the Mega menu, the page behind fades to a dark overlay (a click on it closes the menu). On mobile (up to 991.98px) the menu is a full-width panel that slides in from the left (.35s) with the page scroll locked, and the menu icon crossfades to the close icon. All of it is switched off for visitors who prefer reduced motion. The CSS is in `css/main.css` (Website header section), the behaviour in `js/main.js`.

## Footer

The site footer is the **Footer** module, a regular (non-global) module inside the global partial `templates/partials/footer.html`. Edit it once and it changes on every page. **Where editors find it:** open any page built on this theme in the page editor and click the footer; its settings open in one step. This needs the "Global content and theme settings" permission. Confirm the exact menu names in the test portal; HubSpot's UI labels change from time to time.

- **Logo:** image + optional link (usually the home page). Alt text is required when the logo is linked. The partial passes the theme's placeholder logo as the starting value; replace it for each client. Empty image = no logo.
- **Description:** rich text under the logo.
- **Menu columns:** up to 4 columns, each with an optional heading and up to 8 links. A column shows only when at least one link has text and a URL. The heading tag (H2 by default, or H3/H4/Paragraph) is one setting for the column, contact and social headings. These are UI headings: each sits in a `<div class="site-footer-col-title">` wrapper that sizes it at the H6 size, so the tag doesn't change their look. Content headings elsewhere use the global h1–h6 sizes.
- **Contact:** up to 4 items (email, phone, address). Email and phone link automatically (`mailto:` / `tel:`) from the text; the optional link field overrides that or links an address to a map.
- **Social links:** up to 8 (Facebook, Instagram, LinkedIn, X, YouTube, TikTok, Other). A link shows only when it has a URL. Screen readers hear the platform name ("Website" for Other).
- **Bottom bar:** copyright text (rich text, full toolbar; type `{{ year }}` where the current year should appear, e.g. `© {{ year }} Company name.`) and up to 5 legal links.
- **Accessibility labels:** there are no label fields. The code uses fixed names: "Footer" and "Legal" for the two navigation landmarks, and the logo's alt text (fallback "Home" when the logo is linked).
- **Style tab:** spacing, same as the Base Module: "Padding" preset (Small / Medium / Large from Theme settings → Spacing → Section padding; nothing is selected by default, so the theme default Medium applies until an editor picks one) or "Custom spacing" (padding per breakpoint). Colors come from Theme settings → Website footer (text, links incl. social icons, link hover, description, copyright, background; default white on Dark; links, description and copyright follow the text color until changed).
- Placeholder links without a URL show only in the editor, never on the live page.

## HubSpot CTA buttons (opt-in add-on)

The boilerplate has link buttons only. HubSpot's `cta` field type needs CTA access (Content Hub Professional or Enterprise). In a portal without it, the whole upload fails with "Account must be upgraded to use 'cta' field type", so the field can't be in the shared boilerplate. Add it per client, only when that portal has CTA access.

**Base Module buttons**
1. In `fields.json`, inside the `buttons` repeater, add a first field: choice `button_type` "Button type" with choices `link` "Link button" / `cta` "HubSpot CTA" (default `link`). Give `text`, `style` and `link` an `advanced_visibility` rule (`buttons.button_type` matches `^link$`), and add `{"type": "cta", "name": "cta", "label": "HubSpot CTA"}` shown when `buttons.button_type` matches `^cta$`. Add `"button_type": "link"` to the repeater default.
2. In `module.html`, count a CTA item as valid only when one is picked: `{% if item.button_type == "cta" %}{% if item.cta %}{% do valid_buttons.append(item) %}{% endif %}{% elif item.text|trim and (item.link.url.href or is_in_editor) %}{% do valid_buttons.append(item) %}{% endif %}`.
3. In the buttons loop, render it before the link button: `{% if item.button_type == "cta" %}<div class="section-cta">{% cta guid="{{ item.cta }}" %}</div>{% else %}` … link button … `{% endif %}`. The CTA's look and link come from HubSpot's CTA tool, not the theme button styles.

**Header button (Header and Header – Simple)**
Do these steps in both `header.module` and `header-simple.module`. Header – Simple has no `has_panel`; skip that part there.
1. In `fields.json`, in the `cta` group, add the choice `["hubspot", "HubSpot CTA"]` to `type`, and add `{"type": "cta", "name": "hubspot_cta", "label": "HubSpot CTA"}` shown when `cta.type` matches `^hubspot$`.
2. In `module.html`, add `{% set has_hubspot_cta = header_cta.type == "hubspot" and header_cta.hubspot_cta %}`, include it in `has_panel`, and after the link button block add `{% elif has_hubspot_cta %}<div class="site-header-cta">{% cta guid="{{ header_cta.hubspot_cta }}" %}</div>`.

Then run sandbox check 15 in that client's portal.

## Base Module clone checklist

Every new module starts as a copy of `theme/modules/base-module.module/`. The examples below use `cards-grid` as the new module name.

1. **Copy and rename the folder.** For example, copy it to `theme/modules/cards-grid.module/`. In `meta.json`, change `label` to a neutral name (for example "Cards Grid"). Don't add a `module_id`; HubSpot creates one on upload.
2. **Rename the main section class.** In `module.html`, change `base-module` to `cards-grid` in the `classes` list and in every selector inside `scope_css`. Change the `{# Base module #}` comment to the new module name.
3. **Module JS (only if the module needs it).** Every module's `module.js` stays empty, so HubSpot loads no script for it. All JS lives in `js/main.js`. Leave `main.js` alone when the new module has no interactive parts. When it does:
   - In `module.html`, add the hook attribute to the main section: `<section ... data-cards-grid>`.
   - In `js/main.js`, add an init function and call it at the bottom (one init per element with a data-* guard; no IIFE, no `DOMContentLoaded`, because `main.js` is loaded in the footer):

     ```js
     const initCardsGrid = (root = document) => {
       root.querySelectorAll('[data-cards-grid]').forEach((section) => {
         if (section.dataset.cardsGridInit === 'true') return;
         section.dataset.cardsGridInit = 'true';
       });
     };

     initCardsGrid();
     ```
4. **Remove the base fields the module doesn't need** from `fields.json`, together with their `{% set %}` lines, classes and checks in `module.html`. If you remove a content field, also take it out of the "is anything filled in" check on the outer `{% if %}`.
   - If the module has no buttons, remove the whole `buttons` repeater and the `valid_buttons` loop.
5. **Add the new fields** inside the existing tabs and groups. Keep to 5 nesting levels at most. Text, file and other free-input fields go in the Content tab: HubSpot rejects them in the Style tab. Never name a field `body`. Use `visibility` / `advanced_visibility` (with `boolean_operator: "AND"`) instead of extra groups.
   - Image fields never offer size options in the editor: set `"resizable": false` and leave out `"responsive"`. The display size comes from CSS (theme variables), like `--logo-width` for logos.
   - Headings and texts are rich text fields. Plain text is only for button and link labels, names inside a control, single numbers, technical values and the title that names an item in a repeated list. `tools/check-theme.js` reports the rest.
   - When you change an existing text field to rich text, portals may already hold plain-text values without tags. In `module.html`, wrap a value that contains no `<` in a `<p>` (escaped), as the footer copyright does.
6. **Put the CSS in `theme/css/main.css`.**
   - Add a section under its own `{# Cards grid #}` label, in page display order, with that section's media queries right after it (desktop first, large to small, theme breakpoints only).
   - Scope every selector under the main class (`.cards-grid .cards-grid-item`). Use kebab-case, and `.is-active` / `.has-bg` for states.
   - Use the shared `.section-*` classes (`.section-eyebrow`, `.section-title`, `.section-description`, `.section-buttons`, `.section-media`) first, and only add module classes for what they don't cover.
   - Single-line rules, no CSS comments, no `!important`, nesting 3 levels at most, z-index in steps of 10 up to 100, and theme CSS variables only (no hard-coded colors, fonts or spacing).
7. **Keep `module.css` empty.** Use `scope_css` (inside `require_css`) in `module.html` only for values that come from fields.
8. **Check the output in HubSpot.**
   - No empty elements render when a field is blank: each wrapper sits inside an `{% if %}`, and the section disappears when nothing is filled in or "Show section" is off.
   - The editor preview works: placeholder content such as buttons without a link still shows when `is_in_editor` is true, and doesn't show on the live page.
   - Two instances on one page don't affect each other (scoped CSS, init guard).
9. **Keep reusable modules in the library.** When a module will be useful for other clients, copy it to `library/<name>/` (module folder, its CSS section, its JS init, notes) so it never has to be built again. See `library/README.md`.
10. **Test**:
   - backgrounds: a light picked color, a dark picked color, a picked color at 50% opacity, an image with an overlay, and a gradient (text keeps the normal colors; pick button variants that stay readable);
   - every breakpoint: desktop, ≤1366.98, ≤1200.98, ≤991.98, ≤767.98, ≤575.98, down to 360px wide, with no horizontal scroll;
   - keyboard: every link, button and control can be reached with Tab and shows a visible focus style.

## Sandbox test checklist

<!-- qa-status:start -->
**Last automated run:** 2026-11-26, branch `header-theme-settings`, commit `d16deeb` (uncommitted theme changes) (`npm run qa` in `qa/`; browsers: chromium).

| Check | Status | Notes |
|---|---|---|
| 0. Old theme folder deleted | PASS | Old theme folder deleted by hand (2026-11-23). |
| 2. Font fields | EDITOR CHECK DUE | Files changed since the last editor run (font picker shows the Adobe secondary font). Re-run once with changed content, then: node run.js --mark-editor-done |
| 3. Viewport meta | PASS |  |
| 4. Forms | PASS (auto part) | MANUAL: Form on a dark background (Waits for the Form Section module (Phase 4)) |
| 5. Link field | PASS |  |
| 6. scope_css per instance | PASS |  |
| 7. Overlay color | PASS |  |
| 8. Secondary font on all template types | VERIFY ON FIRST CLIENT PORTAL | The 404 template needs a Starter+ portal (system page templates). Verify on the first client portal; does not block the merge. |
| 9. Spacing field value shape | PASS |  |
| 10. Text keeps the normal style on every background | NOT RUN | Changed 2026-11-26 (Text on dark backgrounds removed); re-run QA. |
| 11. Image type with no image | PASS |  |
| 12. H1 and image radius | PASS |  |
| 13. Background color picker inheritance | EDITOR CHECK DUE | Files changed since the last editor run (color pickers show the inherited palette color). Re-run once with changed content, then: node run.js --mark-editor-done |
| 14. Colors with opacity and gradients | NOT RUN | Changed 2026-11-26; re-run QA. |
| 15. HubSpot CTA add-on | VERIFY ON FIRST CLIENT PORTAL | The HubSpot CTA add-on needs CTA access (Content Hub Pro/Enterprise). Verify on the first client portal; does not block the merge. |
| 16. Image position | PASS |  |
| 17. Header module | FAIL | FAIL: Level 2 hover: hover text + hover background from Theme settings; FAIL: Level 3 hover: hover colors; its level-2 parent stays highlighted; FAIL: Dropdown (simple) fades and slides 8px down (.25s); FAIL: Resize across 991.98px: no header transition plays (menu closed and open) |
| 17b. Header – Simple | EDITOR CHECK DUE | Files changed since the last editor run (Header – Simple editor fields). Re-run once with changed content, then: node run.js --mark-editor-done |
| 18. Footer module | PASS |  |
| 19. Theme settings inheritance | EDITOR CHECK DUE | Files changed since the last editor run (palette change reaches the served main.css). Re-run once with changed content, then: node run.js --mark-editor-done |
| 20. Button styles | PASS |  |
<!-- qa-status:end -->

Do not merge any phase branch (`phase-2-foundation`, `phase-3-base-module` and later) into `main` until these pass on the dev/sandbox portal:

Most checks run automatically: `cd qa && npm run qa` uploads the theme, seeds "QA –" content in the test portal, republishes it, runs Playwright and rewrites the status table below. Setup, safety rules and the manual portal steps are in `qa/README.md`.

0. **Delete the old theme folder first:** in the test portal's Design Manager, delete the folder named "Custom Boilerplate" (left over from an earlier upload from another folder). Test only the `custom-boilerplate-complete` theme folder.

2. **Font fields:** check how HubSpot reports a font field's `variant` (for example `"500"` or `"regular"`), so `--h1-weight`, `--body-weight` and `--btn-weight` output real numbers, and that only the Inter weights in use load. Check that the upload accepts `font_set: "ADOBE"` on Global fonts → Secondary, that the editor shows it without resetting it, and that text styles following it output `"peridot-pe-variable", sans-serif`.
3. **Viewport meta:** check that `standard_header_includes` outputs `<meta name="viewport">`. If it doesn't, add it to `layouts/base.html` after the charset.
4. **New form editor:** check forms built in HubSpot's new form editor, not only legacy `.hs-form` markup, against the global form styling (labels, help and error text in the Forms colors, input boxes, focus, error icon, form title).
5. **Link field:** check the `url.type` values HubSpot returns for phone links (`PHONE` or `PHONE_NUMBER`) and whether `url.href` already includes `mailto:` / `tel:`. The Base Module only adds the prefix when it is missing, so `mailto:mailto:` should never appear.
6. **scope_css:** custom padding (and its media queries) and the background image apply only to that module instance, not to other Base Modules on the page.
7. **Overlay color:** the Base Module overlay is a color picker with opacity. It starts as the theme's Dark color at 50%. Check that `--overlay-opacity` is a decimal (for example `0.5`) and that the overlay color also shows behind the image while it loads.
8. **Secondary font loads and is used:** on a page, landing page, blog listing, blog post and a system page (404), the Adobe Fonts kit (`use.typekit.net/kwi4rat.css`) loads with status 200 and DevTools → Network → Font shows the Peridot font file. DevTools → Elements → Computed on body text shows the rendered font "peridot-pe-variable"; headings show Inter. If the font doesn't load, add the portal's domains (including the preview domain) to the kit in Adobe Fonts. **404 part: MANUAL – needs a Starter+ portal (plan limitation).** System page templates can't be set in the free test portal (Settings has no System pages option), so the theme's 404 template is checked by hand in a Starter+ portal: Settings → Content → Pages → System pages → 404 = `custom-boilerplate-complete/templates/system/404.html`.
9. **Spacing field value shape:** turn on "Custom spacing" in a Base Module and set all four sides at each breakpoint. Check that the values arrive as `padding.top.value` / `padding.top.units` (and the same for right, bottom and left), and that the scoped CSS outputs each side at the right breakpoint. Also check that a side left empty keeps the value from the larger breakpoint.
10. **Text on every background:** text keeps the normal Text colors on light, dark, image and gradient backgrounds (no light-text switch). Every button (including a form's submit button) keeps the variant selected in its style field. A visible keyboard focus outline should show on every link and button.
11. **Image type with no image:** set Background type to Image without choosing an image. The section should have no background and the normal Text colors, with no broken `background-image` in the CSS.
12. **H1 and image radius:** at 1440px an H1 is 85px; at 360px it is 47px and nothing overflows horizontally. A Base Module image and a blog post featured image get the Image radius; the header logo does not.
13. **Background color picker inheritance:** add a Base Module, set Background type Color and don't touch the picker. It should show the theme's Dark color. Change Dark in Global colors: the module follows it. Then pick another color: it keeps that color. If HubSpot rejects `theme.global_colors.dark.color` in `inherited_value` (or the `{"color": null, "opacity": null}` default) on upload, remove `inherited_value`, set the default to `{"color": "", "opacity": 100}` and rely on the HubL fallback.
14. **Colors with opacity and gradients:** a background color below 100% opacity outputs `rgba(r,g,b,0.5)` in the CSS, and gradients render with the end color as the solid fallback.
15. **HubSpot CTA add-on (only in a portal with CTA access):** after adding the add-on ("HubSpot CTA buttons (opt-in add-on)" above), pick a CTA in a button set to HubSpot CTA. It renders on the live page and in the editor; a button with no CTA picked renders nothing (no empty `section-cta` div). Check whether the `cta` field lists new CTAs (Marketing > CTAs) or only legacy ones; if new ones render nothing with `{% cta guid=... %}`, try `{{ cta(item.cta) }}`. The WLIQ test portal has no CTA access, so this can't be tested there.
16. **Image position:** top, center and bottom each move the background image as expected.
17. **Header module:** open Header in the page editor (one click on the header).
  - Menu: with the Menu field empty the portal's default menu shows; pick another menu and it switches. Build a test menu with 3 levels, a "no link" parent and an item set to open in a new tab.
  - Simple dropdown: hover opens; Tab to the arrow button, Enter/Space opens, Escape closes and focus returns to the arrow; clicking outside closes; the current page link has aria-current="page".
  - Mega menu: full-width panel under the header; 2nd-level items are column headings (linked when they have a URL), 3rd-level items list below; 4 and 5 columns wrap on smaller desktops.
  - Mobile (≤991.98px): the menu button opens/closes the panel; submenus open as accordions in both menu types; Escape closes.
  - Logo: empty image shows the placeholder (theme/images/logo-placeholder.svg via get_asset_url) at 160×40; an uploaded logo outputs its width/height and loading="eager".
  - Header button: the link button is hidden on the live page until a link is set.
  - Website header colors: change menu text, drop-down text/background/border and header background in Theme settings; the header follows, menu links grow a bar from the left on hover, and focus outlines are visible. On mobile the submenus use the header colors.
17b. **Header – Simple (on a landing page):** create a page from the Landing page template and click Header – Simple in the page editor.
  - It shows the logo (placeholder at 160×40 when empty; an uploaded logo outputs its width/height and loading="eager") and the header button, and no menu or menu button at any width.
  - The header button is hidden on the live page until it has text and a link; all 9 styles render.
  - Website header colors and the bottom border toggle apply, same as the main Header.
  - No console errors and no horizontal scroll from 1440 down to 360px; logo and button stay usable at 360px.
18. **Footer module:**
   - The placeholder logo passed from the partial (`logo={"image": {...}}` with `get_asset_url`) appears on first upload. If global module tag parameters are ignored, the logo is simply hidden until an image is chosen.
   - `local_dt|format_datetime("yyyy")` prints the four-digit year (fallback: `local_dt|datetimeformat('%Y')`). Check that a cached live page shows the new year after 1 January (republish if needed).
   - Nested repeaters (columns → links) save and reorder correctly; `sorting_label_field` paths (`columns.links.text`, `contact.items.text`, `social.items.platform`) show useful labels.
   - Email/phone items output `mailto:` / `tel:` once (never doubled), with and without the optional link field.
   - Website footer colors: with the default (white on Dark) and with dark text on a light background, text, headings, links, social icon borders and the bottom-bar border are visible; focus outline shows on every link.
   - Layout at every breakpoint down to 360px: three areas side by side on desktop, logo row on top at ≤991.98, one column with 2-column menus at ≤767.98, no horizontal scroll.

19. **Theme settings inheritance:** change Primary in Global colors. The primary button, primary outline button and every other setting that still follows Primary change with it, in the editor preview and on the live page. Change a button's background directly: it keeps that color. Check that inherited values reach `main.css` (for example `--btn-bg` is a hex, not empty).
20. **Button styles:** all 9 styles plus Text link render in the Base Module and as the header button, with hover colors and hover radius; the form submit button follows Forms → Submit button → Style. Text → Buttons (font, size, line height, letter spacing) applies to every variant and each variant's desktop/mobile padding applies (mobile padding at ≤767.98px); the space between buttons follows Spacing → Button gap.

## Notes

- HubSpot template annotations (`<!-- templateType ... -->`) at the top of templates are required by HubSpot. They are the only HTML comments in the theme. Everywhere else, use HubL comments `{# #}`.
- Form styling covers HubSpot's legacy form markup (`.hs-form`). Check forms built in HubSpot's new form editor once the sandbox portal is available.
