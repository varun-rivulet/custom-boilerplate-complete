# Module library

In the complete theme (custom-boilerplate-complete) the modules below are already installed in `theme/`; this folder keeps the clean copies and the test hooks.

Modules that are not part of the boilerplate theme but are ready to reuse. This folder lives outside `theme/`: it is never uploaded to HubSpot and nothing here affects a build until a module is installed.

## Index

| Module | Folder | What it is |
| --- | --- | --- |
| Hero | `hero/` | Page-top section, Split or Boxed layout, one image. Uses the shared split layout. |
| Language switcher | `language-switcher/` | Flag, language name and a list of the page's translations, for the header. No fields. |
| Media + Text | `media-text/` | Text beside or under an image or a click-to-play video. Uses the shared split layout. |

Shared by both: `_shared/split-layout.css` (the "Split layout" section of main.css).

## Install a module in a project

1. Copy `<name>/<name>.module` to `theme/modules/`.
2. If the module uses the split layout, add `_shared/split-layout.css` to `theme/css/main.css` once, as its own `{# Split layout #}` section after Tables (before the module sections).
3. Add `<name>/<name>.css` to `theme/css/main.css` in page-display order, each section followed by its own media queries (CSS rules in CLAUDE.md).
4. If the folder has a `<name>.js`, add it to `theme/js/main.js` after the other init functions (the init guard and `data-*` hook are already in the snippet).
5. Check the module against the new design (Figma): colors, spacing and fonts come from theme settings; adjust the module, not the tokens.
6. Upload with `hs cms upload theme <theme folder> --account=<portal id>` (`custom-boilerplate-complete` for this copy, `<client-name>-website` for a client project) and check every variant on a test page.

The Hero and Media + Text modules rely on the utility classes in the "Utilities" section of main.css (`flex`, `grid`, `items-center`, `relative`, and so on), which stay in the boilerplate.

## Add a module to the library

Copy the finished module folder, its CSS section, its JS init (if any) and a short note here. Update the index above. Remove nothing from the library when a module is installed: the library always keeps the clean copy.

## Testing material (`_testing/`)

Kept so the module checks can come back when the modules are installed again:

- `module-showcase.html`: page template with one section per module variant (copy to `theme/templates/`; fields are passed in full). `placeholder-image.svg` goes to `theme/images/`.
- `qa-republish-one.js`: republishes one harness-created page by name (HubSpot serves pre-rendered pages, so a page must be republished after a module HTML change). Copy to `qa/setup/republish-one.js`.
- `qa-seed-modules.js`, `qa-tests-modules.js`, `qa-showcase-page.js`: the QA harness hooks (seed page, Playwright checks, page creator). Copy to `qa/seed/modules.js`, `qa/tests/modules.js` and `qa/setup/showcase-page.js`, then require them again in `qa/seed/index.js` (`buildModules`, a "Modules" page definition) and `qa/tests/index.js` (`runModules`).

## Module notes (moved from README.md)

### Hero

A page-top section with the Base Module content (eyebrow, heading, description, buttons) and one hero image. The heading starts as an H1.

- **Layout: Split** (default): text beside the image. Choose the image side (right or left), the width (50/50, text wider 60/40, image wider 40/60) and the order when the columns stack at 991.98px and below (text first or image first).
- **Layout: Boxed**: the image covers the whole section and the text sits in a card on top (left, center or right). Pick the card color (defaults to White) and which part of the image stays visible. On mobile (767.98px and below) the image moves above the card. Without an image the card sits on the section background.
- The height always follows the content and the section padding.
- The hero image loads right away (it is usually the largest image on the page); other module images load lazily.

### Media + Text

Text beside or under an image or a video, using the Base Module content fields.

- **Media type:** Image, or Video. Video source: YouTube link, Vimeo link, Wistia video ID, or an MP4 file from the file manager. The video shows in a 16:9 frame as a thumbnail with a play button; the player only loads (and starts) when the visitor clicks play.
- **Thumbnail:** the video's own thumbnail (YouTube only), a custom image, or a solid color. Vimeo, Wistia and MP4 show the solid color unless you pick a custom image. Style → Video sets the thumbnail color and the play button, hover and icon colors (defaults: Dark, Primary, Primary dark, White; keep the icon at least 3:1 against the button).
- **Media position:** Left, Right or Top. For left/right, choose the width (50/50, 60/40, 40/60) and the order when stacked at 991.98px and below (media first or text first).
- **Style:** Plain, Card (the text sits in a panel next to the media) or Background box (media and text together in one panel). The panel color defaults to White.

### Language switcher

For a design with a language item in the header (for example a flag, "English" and an arrow). It is a snippet for the header, not a module.

- Paste `language-switcher.html` in `header.module/module.html` where the design shows the item (the `flag` macro goes with the other macros at the top; it uses the header's `chevron()` macro), add the CSS to the Header section of `main.css` and the JS to `main.js`. Give it one on/off field in the header ("Show language menu"), nothing else.
- The list is built by HubSpot: the current page's language plus every **published** translation of the page. A page without translations shows only its own language. The editor adds a language with Page settings > Language, and it appears by itself.
- Opens with a click or Enter; closes with a click outside or Escape. Flags: English, Spanish, French, German, Italian, Portuguese and Brazil; every other language shows a globe. Remove flags the site does not need.
- Test it on a page with a published test translation, then delete that translation and publish the page again.

## Decisions (moved from CLAUDE.md)

PHASE 4 DECISIONS (approved 2026-11-26, built on branch phase-4-core-modules, which branches from header-theme-settings: merge that branch into main first)
- Shared split layout (approved deviation, like .section-* and .img-radius): Hero and Media + Text share the "Split layout" section in main.css instead of repeating grid CSS per module: .split-layout (2 columns, centered, gap 2 × grid gap), .split-ratio-50-50 / 60-40 / 40-60 (text / media), .split-media-left, .split-stack (media on top), .split-single (one part only), .split-mobile-media-first / -text-first, .split-content, .split-media, .split-panel (card/box: --panel-bg, card radius, padding 2 × grid gap, 1 × at ≤767.98). Split columns stack at ≤991.98.
- Panel color (Hero card, Media + Text card/box): color picker with opacity, inherits theme.global_colors.white; output as --panel-bg in scope_css.
- Hero (hero.module, label "Hero", class .hero): Base Module fields + Style → Layout: Layout Split / Boxed (default Split). Split: Image side Right/Left, Width 50/50 / 60/40 / 40/60, Order when stacked (text first default / image first). Boxed: Card position Left/Center/Right, Card color, Image position (top/center/bottom). Height is always auto (content + section padding). No custom width/block position fields (removed). Heading default <h1>. Hero image loads with loading="eager" fetchpriority="high" (approved deviation from the Base Module lazy rule: it is the LCP image). Boxed desktop: the hero image (Content tab) covers the whole section (object-fit cover), the card (max 50% of the container width, 75% ≤991.98) sits on it; ≤767.98 the image moves above the card (4:3, image radius) and the card is full width. Boxed without image: card on the section background, no empty image wrapper. The section background stays available in Boxed (it shows on mobile and without an image).
- Media + Text (media-text.module, label "Media + Text", class .media-text): Base Module fields + Media type Image / Video. Video (rebuilt 2026-11-26 to Luma's options, generalized): Video source YouTube (link) / Vimeo (link) / Wistia (video ID) / Video file (MP4, file field); Thumbnail: video's own (YouTube only, i.ytimg.com hqdefault) / custom image (decorative, alt "") / solid color (Vimeo, Wistia and MP4 without a custom image fall back to the color); Style → Video: Thumbnail color (inherits Dark), Play button color (Primary), Play button hover color (Primary dark), Play icon color (White): color pickers with opacity (approved exception to the token-only rule, like section backgrounds), output as --video-thumb-bg / --play-bg / --play-bg-hover / --play-icon. Click-to-play facade in a 16:9 box: nothing loads from the video host before the click; initMediaText in js/main.js (hook data-media-text, init guard) replaces the thumbnail with the player on click (youtube-nocookie embed with autoplay=1&rel=0, player.vimeo.com, fast.wistia.net/embed/iframe (no Wistia script), or <video controls autoplay playsinline>), sets title = heading text or "Video", and moves focus to it. Play button: fixed accessible name "Play video" (LABEL RULE), 4 × paragraph spacing circle (3 × at ≤767.98), .3s background transition (none under reduced motion). YouTube/Vimeo IDs are parsed from the link in HubL; an unparsable link renders no video. Style → Layout: Media position Left / Right / Top, Width (left/right only), Order when stacked (media first default / text first), Style Plain / Card (text in a panel) / Background box (media + text in one panel), Panel color. Image is lazy. Heading default <h2>.
- Module showcase (approved 2026-11-26): theme/templates/module-showcase.html (page template, label "Module showcase", available for new content) holds one dnd_section per module variant with complete sample field values (every style group passed in full; images use theme/images/placeholder-image.svg via get_asset_url; the demo video is the open Blender film Big Buck Bunny on YouTube). Test portal page "QA – Auto Module Showcase" (/qa-auto-module-showcase, id 436457932496) was created from it with no saved layout, so it always renders the template defaults: never save it in the editor (that would freeze its layout). Created/published by qa/setup/showcase-page.js (harness writer, tracked in created.json). RULE: every new module is added to module-showcase.html (its main variants) in the same change; after upload the page shows it.
