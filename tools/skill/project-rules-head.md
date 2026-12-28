PROJECT: HubSpot CMS theme for one client, started from the boilerplate of the design-to-hubspot skill.

GOAL
Match the client's design by changing theme settings first (colors, fonts, spacing), then the header and footer, then the modules. The steps are in the design-to-hubspot skill; the rules are in this file.

SAFETY RULES (strict)
- Upload only to the dev/sandbox portal the user names. Never touch a live client portal without an explicit yes.
- Pass --account=<portal ID> on every hs command, never the account name: hs silently falls back to the default account when a name doesn't match.
- Upload from the project root: hs cms upload theme <client-name>-website --account=<portal ID>
- Tokens live only in .env and hubspot.config.yml (both git-ignored). Never print, log, commit or upload them.
- Never delete or change portal content the user did not ask about.
- Theme files live only in theme/. Never place docs, designs or internal references inside theme/.

REFERENCE DOCUMENTS
- docs/html-dev-baseline.md: the HTML development baseline (coding standards, CSS rules, checklists). This file wins where the two differ: CSS is organized section by section with each section's media queries right after it, and the tolerance against the design is 4-5px.
- README.md: header, footer, fonts, colors and the Base Module clone checklist. library/README.md: ready-made modules. qa/README.md: theme check and design QA.
