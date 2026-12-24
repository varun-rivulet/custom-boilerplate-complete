---
name: design-to-hubspot
description: "Turn a design (Figma link, PDF, screenshots or existing HTML) into this HubSpot theme: theme settings, then Header/Footer, then modules with editor fields. Use when the user asks to update the boilerplate from a design, build pages or modules from a Figma/PDF/HTML, or start a new client project from a design."
---

# Design → HubSpot

CLAUDE.md wins over everything here.

## 0. Inputs (ask once, in one message)
1. **Design source:** Figma link (a frame/page link with `node-id`), or PDF / screenshots in `Design/`, or existing HTML. Several are fine.
2. **HubSpot portal ID** (dev/sandbox only). Every `hs` command gets `--account=<portal id>`; never the account name, never the CLI default. Check the CLI is logged in to that portal first; stop if not. Never touch a live client portal without an explicit yes.
3. **Pages in scope** and the project name.
4. **Theme folder** (the upload name in HubSpot): `<client-name>-website` for a client project, `custom-boilerplate-complete` only for the boilerplate itself. Use the same name on every upload.

Source check: Figma connected and the link opens (one test call) → exact values. Otherwise PDF/screenshots/HTML → measured values; say so in one line and mark every number "measured, please confirm". Nothing to see → stop and ask. Never guess a design you cannot see.

## Defaults (do not ask)
- **Design assets:** download every image, icon, logo and video the design uses (Figma asset URLs / `download_assets`, or the exported files) and upload them to the HubSpot File Manager of the target portal in `<Client> Assets/Images` and `<Client> Assets/Videos` (create the folders). Formats: photos → WebP (JPG if WebP is not possible), logos / icons / vector shapes → SVG, non-vector images that need transparency → PNG, video → MP4. Readable kebab-case file names that say what the file shows (e.g. `hero-doctors-meeting.webp`), never the Figma hash. Modules use them as image/file field defaults, never hard-coded URLs in code; theme-only decorative shapes may live in `theme/images/` as SVG.
- **Listings:** news / blog sections pull from a HubSpot blog (create "<Client> – Blog" with a few test posts in the test portal); events are manual cards in the module unless the user asks for HubDB.
- **Forms:** create test HubSpot forms in the test portal with the fields, labels, placeholders and button text each design form shows (Forms v3 API), and select them in the form modules. A form the design does not show gets one generic form (first name, last name, email).
- **Order:** theme settings → Header / Footer → Base Module → check twice → commit (when asked) → page modules one at a time (field plan approval first) → pages.

## 1. Extract
Collect with counts (how often each is used): colors (text / background / border), type (family, size, weight, line height, letter spacing), spacing (padding, gaps), radii, button styles, form field styles, header/footer styles, and frame widths (which artboard is desktop / tablet / mobile).
- Read type from the **text style of each text node** (Figma text styles such as "Body Copy", "Subheading"): family, size, **weight**, line height. Never infer a weight from a style tile, a render or a screenshot; if the node cannot be read, mark it "UNSURE" in the approval table. (Example: body was set to 400 from a style tile; the Figma text style was Medium 500.)
- Name the text role of every text block per section (hero intro = "Subheading", filter label, card eyebrow…) so each one gets its own style check later, not just headings and body.
- One-off colors (e.g. a single card color) become the module's color field default in that project, not "closest token". List off-system styles (another font in one section, an unadapted mobile frame) as "Need to confirm" for the designer.

## 2. Clean into tokens
- Whole px. Merge only fractional drift (15.8 → 16). Never merge two distinct whole values below 20px.
- Drop values used once (except the largest display size). Merge colors whose channels are all within 8; keep the more frequent.
- Fit them to OUR structure, not a new one:
  - Global colors: the 16 slots in CLAUDE.md (primary, text, secondary, white, page_bg, heading, dark, tints, muted, accent, primary_dark, highlight, border). Map each design color to a slot; list design colors with no slot. **Keep only colors the site uses:** delete every slot the design does not need (field, `--color-*` variable, and the settings that pointed to it) and never fill a slot with an invented or related shade. Two slots with the same color become one. Global colors starts closed (`"expanded": false`).
  - Fonts: primary (Google) and secondary. If a font is not a Google font, flag it (Adobe kit link needs a code edit in `layouts/base.html`).
  - Sizes: H1–H6 and body for each tier (desktop / ≤1366.98 / ≤1200.98 / ≤991.98 / ≤767.98).
  - Spacing: content width, gutter, section padding S/M/L per tier, element spacing, grid gap, button gap, card and image radius.
  - Buttons: one text style for all of them (Text → Buttons) and up to 9 variants (text color, background, border, radius, padding, hover). Delete the variants the design does not use, as in section 6 rule 8. Forms and tables as in `theme/fields.json`.
  - Header and footer: colors only (Website header / footer settings). Their sizes, gaps and logo widths go in `main.css`.

## 3. Approval gate (do not skip)
Show one table: design value → theme setting → proposed value, plus the items that do not fit (extra colors, unusual breakpoints, a new font). Ask: "Confirm these and I'll update the theme settings." Change nothing before the yes.

## 4. Theme settings
Edit `theme/fields.json` defaults only (colors, fonts, sizes, spacing, buttons, forms, header, footer). No new CSS for values the settings already cover. Re-check the result against CLAUDE.md DESIGN TOKENS (contrast pairs: text 4.5:1, outline borders 3:1).

Then generate the project style guide sheet from the code (never by hand, so it always matches what is set):
`node tools/style-guide.js --project="<name>" --design="<Figma link or Design/ file>" --portal=<portal id> --out="docs/<name> - Style Guide.csv"`
Add `--comments="..."` for font substitutions and deviations from the design. Logins never go in the sheet (it says "In 1Password"). Re-run it after any later theme-settings change.

## 5. Header and Footer
Update the existing modules (`header`, `header-simple`, `footer`) to match the design through their fields and the Website header / footer settings. Only change module HTML/CSS where the design needs a structure the fields cannot give.

**No Mega menu in the design?** Remove it so no unused fields or CSS ship: header `fields.json` (the Mega choice in `menu_type`, `mega_columns`; drop the Menu style field when only Simple is left), header `module.html` (the Mega branch, `data-mega`), `main.css` (`.site-header-nav-mega`, `.site-header-mega*` and their media-query lines), `main.js` (`isMega`, `syncMega`, `data-mega`), the Drop-down menus help texts in theme `fields.json` that mention the mega menu, and the Mega header checks in `qa/`. The Simple dropdown and its styling always stay, also when the design's menu has no sub-items, so it works when someone adds them later.

**Menu links come from the HubSpot menu only.** No second list of links "used when no menu is selected". Create the menu in the test portal first (Navigation), with the design's items, and select it; when the API cannot create it, ask the user once.

**A language item in the design (flag, "English", chevron) is a working switcher**, not a label with a link: `library/language-switcher/`. It lists the page's published translations, opens with a click or the keyboard, and has only an on/off field. Test it with a page that has a translation, then remove the test translation.

## 6. Modules, one design section at a time
1. List every section of every in-scope page. For each: reuse the **Base Module** if it fits, else a module from `library/` (see `library/README.md`), else build a new one.
2. **Show the field plan for approval before building a new module:** module name, layout options, extra fields (image position, card color, columns…). Every module keeps the Base Module groups (content, background, spacing, alignment, show/hide).
3. In the complete theme every Phase 4 module is already in `theme/modules`: remove the ones the design does not need. In the minimal theme, install a library module by `library/README.md`. Build a new one by the README "Base Module clone checklist" (copy base-module, rename class, no module.js code, CSS in the one `main.css` section in page order with its media queries, only the five breakpoints).
4. Use the Utilities classes (`flex`, `grid`, `items-center`…) in the HTML instead of repeating declarations.
5. Anything reusable → also copy to `library/<name>/` and update the library index.
6. **Build rules (from a client QA report, 2026-12-01). Apply while building, not after:**
   - **Heading order:** never skip a level (one H1, then H2 → H3…). A subheading that looks smaller uses the correct level plus a size class: `<h3 class="h5">`. Same in sample/default content.
   - **Every text role matches its Figma style** in size, weight and line height, including custom eyebrows (line-height 1.25 like `.section-eyebrow`), labels (all filter/form labels the same weight) and intro text.
   - **Icons on buttons as in the design**, also on HubSpot form submits: the submit is an `<input>`, so the arrow is a mask on `.actions::after`. Add the arrow SVG to `theme/images/`, put its URL in a variable at the top of `main.css` (`{% set arrow_url = get_asset_url("../images/<arrow>.svg") %}`) and, per form context (`<ctx>` = the section class):
     `<ctx> .hs-form .hs_submit .actions{position:relative;display:inline-block}` · `<ctx> .hs-form .hs-button{padding-right:calc(var(--space-paragraph) + 1.5em)}` · `<ctx> .hs-form .actions::after{content:"";position:absolute;top:50%;right:var(--space-paragraph);width:1em;height:1em;margin-top:-0.5em;background-color:var(--btn-text);mask:url({{ arrow_url }}) no-repeat center / contain;pointer-events:none;transition:transform .2s ease,background-color var(--transition)}` · hover/focus-within: `background-color:var(--btn-text-hover);transform:translateX(4px)` (none under reduced motion). Never write `url("{{ ... }}")`: the quotes inside quotes turn the rest of the file red in the HubSpot editor. The `--btn-*` variables must be set on `.actions` too: `<ctx> .hs-form :is(.hs-button,.actions){ btn_props(...) ; btn_colors(...) }`. Align with `text-align` on `.hs_submit`, not `.actions`.
   - **HubSpot form CSS:** HubSpot injects its embed CSS after main.css (`fieldset.form-columns-2 .hs-form-field{width:50%;float:left}`). Override with `form.hs-form …` selectors; two-column fieldsets stack at full width ≤767.98.
   - **Dropdown and mega panels stay inside the viewport** at every desktop width (992–1440): `placeDropdown` in main.js shifts a panel left when it would overflow; a new wide panel (feature card, extra columns) must be checked open at 1024 and 1366.
   - **The header menu stays on one line at every width** from 992 up, not only at the widths that get a screenshot: no `flex-wrap`, `white-space:nowrap` on links and button, and a gap that shrinks with the window (`clamp(18px,8vw - 65px,50px)`). The design QA checks every 16px from 992 to 1440.
   - **Build the open menu from the design, not from memory.** It is usually a hidden variant of the first menu item, not part of the page frame: export it and compare position, padding, arrows, dividers and picture. If it is a wide panel with a second list and a picture: use it only for items that have a second level, open the first second-level list at once so that the panel is never empty, keep that list open while the mouse moves over the other items, and make the panel grow with a long list. Items with one level get a small list under the item. The picture is a field in the header with the design's picture as the default.
   - **Narrow card rows:** at ≤1200.98 (1024!) collapsed / side-by-side cards must still wrap titles between words. Use a smaller title size or a different layout, never `overflow-wrap:anywhere`.
   - **Overlaps:** an overlap made with a negative `margin-top` % grows with width, but image heights grow differently. Use a fixed overlap and check every width from 576 to 767, not only 390.
   - **Hover and focus on everything clickable.** Read the hover state from the design first: in Figma it is a component variant behind an "On hover" interaction (`interactions` in the export), often on the components page, not in the page frame. Export each variant and rebuild it exactly: which colors change, what moves, how long and which easing. An element without a hover state in the design gets the same effect as its nearest relative. Links, buttons, cards that link, menu and top bar items, language list, social icons, search, slider arrows and dots, accordion heads, form fields and submits: each one changes on hover and has a visible keyboard focus. Things that are not clickable get no hover effect, unless the design shows one.
   - **Link columns** (footer, mega) must not wrap labels at 1024: reduce column gaps at ≤1200.98.

7. **Field rules for every module:** every rich text field uses the full toolbar (no `enabled_features`); the Background type placeholder is "Select"; the Padding preset has no default (empty = the theme default); never put a built-in class in the Custom class field or style by a custom class name; form errors use Theme settings > Forms > Error (red).
8. **No two button variants that look the same.** Map each distinct button in the design to one of the 9 variants. If two variants would look identical (for example Primary = Dark, or an outline variant equal to its filled twin), delete one from: the theme buttons group, `btn_keys` in `main.css`, every module's button style choices, `cta.style` in Header and Header – Simple, and the Forms submit button style.

9. **Editors get content and color options, not measurements** (user feedback, 2026-12-23):
   - Font, weight, text size and line height exist only in Theme settings → Text. Every other theme group, and every module, offers a text color at most.
   - Website header and Website footer settings are colors only: no logo width, space between links, space above and below, button size or text size.
   - Modules get no fields for icon size, item padding, gaps, widths, heights or text sizes. Write the design value once in the module's section of `main.css`, using a token (`var(--space-…)`, `var(--fs-h5)`) when one has that value. Exceptions: the Base Module spacing and content width groups.
   - **Headings and texts are rich text, in every module and in the header and footer** (user feedback, 2026-12-24): eyebrow, headings, form title, quotes, captions, step texts, footer headings. Plain text is only for button and link labels, names inside a control (accordion title, tab), single numbers, technical values, and the title that names an item in a repeated list. Style the wrapper, let the tags inside inherit it (`.x :is(h1,h2,h3,h4,h5,h6,p){margin:0;font:inherit;color:inherit}`), test for empty with `striptags|trim`, and wrap old values without a tag.
   - **Every text of a section reacts to a color setting of that section.** In the footer, headings do not take the global heading color: give each text color of the design its own setting (for example "Call-to-action heading", "Column headings", "Text", "Links"). Test it: change each color in the theme editor to orange and check that nothing stays behind.
   - One kind of text = one setting. Never two settings (such as "Text" and "Description") for text that looks the same.
   - A setting must do something an editor of this site would want. In doubt, leave it out. Help texts name only options that exist in this theme.
   - A color's `inherited_value` and its fallback in `module.html` are the same global color. On HubSpot the inherited color wins, so a card that "falls back" to Dark but inherits White is white on the live page.
   - HubSpot loads only the font weights that a font field in Theme settings uses. A weight written only in `main.css` (such as 600 for the menu) is not loaded and shows as bold. Give it its own text style in the Text group and read the weight from there.
   - A repeated group with default items has `"default": <number of items>` in `occurrence`; without it the live page shows an empty list.
   - The design's value is the default. Never select it again in the module or on the page: a page stores only what differs from the defaults.
   - Only choices the design uses: button style lists, layouts and card styles without spare options. A decoration that one card or item has in the design is part of the CSS, not a toggle.
   - Two plain sections (no background) after each other get one gap, not two: `.dnd-section:has(.is-plain) + .dnd-section .is-plain{padding-top:0}`. The Padding preset then offers S, M, L and "No space (joins the section above)".
   - Check it by building the page: open every module and count what had to be changed besides text, pictures and links. That number should be close to zero; if a style value has to be set again and again, it belongs in the module default.
   - No hacks to pass the QA. Never fix a difference with a one-off margin, letter spacing, a doubled class, `nth-child` or a "round 2" block at the end of the file; up to 5px difference is better than a hack. Each module has one clean CSS section.
   - **One rule per line in `main.css`, also inside `@media`:** `@media (…){` on its own line, each rule on its own line indented by two spaces, `}` on its own line.
10. **Every new or changed module keeps the Base Module groups** (content, background, spacing, alignment, show/hide), also small ones such as a map or an icon row. Icons: a choice list plus an own-image option. It must look right with fewer and more items than the design shows.
11. **A header that lies over the hero** does so only when the first section has a background image. On every other page it is a normal header above the content.

## 7. Pages
Build each in-scope page as a page template or a page using the modules, with content from the design (real text; never invented stats, quotes or logos). Images from the design go through the image fields (alt text, no size controls).

## 8. Upload and accuracy check
1. Upload from the repo root: `hs cms upload theme <theme folder> --account=<portal id>` (exclude any `undefined/` folder). HubSpot serves pre-rendered pages: republish pages after module HTML changes.
2. Run the design QA script on every page (details: `qa/README.md`, "Design QA"). It takes the screenshots at 1920, 1440, 1366, 1024, 767, 600 and 390, measures the page and compares it with the design. It is read only and needs no HubSpot token; this is not `npm run qa`.
   - Write `Design/design-qa.json` (gitignored) with each page URL and its design frames: Figma frame links, PDF pages with the design width, or PNG pictures. Then, in `qa/`: `npm run design -- --config=../Design/design-qa.json`.
   - Figma without `FIGMA_TOKEN` in `.env`: export the frame with the Figma Unlimited MCP server (`export_design`), save its `design.json` and picture in `Design/` and use `figmaJson` and `image`. Never ask for the token in the chat. A run with only `image` measures nothing: the report must say "Figma" (or "PDF") in the Design column and have hundreds of rows, otherwise the design was not checked.
   - Run it only after the site's HubSpot menu exists and is selected in the header: without the header menu, "About" or "Services" are matched with the footer links and give dozens of false rows. HubSpot has no API for menus: ask the user to create it (Settings > Content > Navigation menus) at the start of the build.
3. Read `report.md` and every side-by-side picture. Fix each FAIL. "hover" and "focus" rows name the clickable elements that do not react; compare the effect itself with the exported hover state by eye. "picture" rows compare photos, icons and arrows with the design picture: a FAIL means a wrong crop, overlay, shape or size. BLOCKED and MANUAL rows are not passes: compare those by eye. Tolerance 5px for position, distance and size (baseline C7, 4–5px); font size, weight, line height and color must match. Also check by eye: image crops, icons, hover styles, keyboard focus visible.
4. Go through the **QA checklist** before handing over. The script covers text styles, headings, broken words, horizontal scroll and console errors; measure the rest (computed styles / bounding boxes, not by eye). Each item failed at least once in a real QA report:
   - Each text role: font size, weight and line height = its Figma text style (body, intro, eyebrows, labels, card titles).
   - Headings: one H1, no skipped levels.
   - Header: open every dropdown / mega panel at 1366 and 1024: fully inside the viewport. Keyboard focus visible.
   - No element overlaps another unless the design overlaps it (compare image bottom vs the next block top at 767 and 600).
   - No word broken mid-word at 1024 (card titles), no footer / menu label wrapping at 1024.
   - Form fields: multi-column rows full width when stacked (≤767.98); every submit button shows the design's icon.
   - Card / variant colors and button styles match the design for every card, not only the first one.
   - No horizontal scroll at any width; no console errors.
5. Fix the differences and repeat. Report what could not be matched and why, and list the open design questions (images, off-system fonts, missing tablet frames) as "Need to confirm".
6. **Editing check, on every project.** Both parts must pass:
   - `node tools/check-theme.js <theme folder>`: finds fields that are never used, size and text settings that break rule 9, unused or double colors, a second list of menu links, fixed colors in `main.css`, several rules on one line, default items that stay empty, colors that differ between the setting and the fallback, missing image files and `url("{{ ... }}")`. Fix every line it lists.
   - Field test in the test portal: on a temporary noindex test page, change every field of every module used and every theme setting changed, and confirm that the live page changes. Test header and footer there too, a selected HubSpot menu, a menu with a dropdown, the language switcher (add a second language to the test page with `POST /cms/v3/pages/site-pages/multi-language/create-language-variation`, open the menu with mouse and keyboard, switch there and back, then delete that language page), a page without a hero, and modules with 1, 2 and 4 items. Write the result as a table (module, field, changed to, PASS / FAIL). Put the values back and delete only that test page.
7. **Look at the pictures yourself** before you report: zoom in on every photo, icon, arrow, logo and map in the side-by-side pictures, and on the 390, 767 and 1024 screenshots. Icons must have the same shape, style (solid or outline) and size as the design. Do not explain a photo or drawing FAIL away because the CSS values equal Figma's: first check that the browser really uses them (a global `max-width: 100%` shrinks a picture that is wider than its section, and a positioned picture covers a `::before` overlay), and look for the same layer drawn twice in the design, which makes an overlay darker.
8. **"Done" means:** no open FAIL that can be fixed, every MANUAL row looked at, the editing check passed, and the code read once more against section 6. Until then say "first version" and list what is open. A high PASS count alone is not proof.
9. Do not run `npm run qa` unless the user asks in that turn.

## 9. Handover
One short report: tokens applied, modules reused / new / added to the library, pages built, differences left, items needing a decision. Regenerate the style guide sheet (step 4) and attach its path. Commit only when asked.

## Never
- Touch the Luma project or its portal.
- Commit or print tokens, `.env` or credentials.
- Invent data, copy, client feedback or numbers.
- Delete or change portal content the user did not ask about.
