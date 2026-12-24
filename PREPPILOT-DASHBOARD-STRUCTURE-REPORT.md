# PrepPilot dashboard structural layout update

## Structural changes
Replaced the dashboard's implicit collection of loosely spaced children with a reusable section pattern in `dashboard.html`: each main section is now a `.dashboard-section` shell with a semantic `.dashboard-section__header` and `.dashboard-section__body`. The momentum/overview panel and Quick access panel share the same structure. Existing statistic IDs, links, buttons, chart container, action controls and event handlers remain intact.

Added `style/dashboard-layout.css` as the canonical dashboard layout system, linked after the existing theme styles. It defines spacing/radius/surface tokens once, uses a dedicated heading band with divider and bottom padding, gives content a consistent grid gap, and uses responsive token changes rather than per-card margin fixes. The soft tinted gradient surface and rounded panels complement the current royal blue/purple/teal hero. The stat and momentum grids keep their desktop/tablet/mobile arrangements and text can wrap within grid min-width constraints.

Dashboard install and Tutor controls remain in normal document flow after the dashboard container. This is a structural remedy for viewport-fixed controls covering cards/charts while scrolling; the controls remain fixed on other routes. The existing handlers and Tutor/install functionality are untouched.

Relevant progress and Tutor pages were reviewed at source level: they already have separate page-specific shells and responsive styles (`style/progress.css`, `style/tutor-workspace.css`). This update does not restructure those separate pages or claim a full-site visual redesign.

## Files changed
- `dashboard.html` — semantic shared section/header/body wrappers; loads the new layout stylesheet after current theme styles.
- `style/dashboard-layout.css` — tokenized dashboard layout system, responsive grid and in-flow dashboard utilities.
- `style/dashboard.css` — removed the earlier ad-hoc dashboard flow-control overrides; existing page visuals and component styles remain.
- `tests/responsive.test.js` — asserts reusable structure, section-header separation, responsive layout and non-fixed dashboard controls.
- `APPLY-UPDATE.txt` — GitHub Desktop and Cloudflare Preview review instructions.

## Automated/build verification
- `npm run check`: passed.
- `npm test`: passed 27/27, including the dashboard structure regression test.
- `npm run build`: passed; 60 JS files, 39 HTML pages and 120 static assets staged.
- Inspected generated `dist/dashboard.html` to confirm stylesheet load and generated `dist/style/dashboard-layout.css` to confirm layout/flow rules.

## Visual QA boundary
No browser engine, browser automation or device simulator is available in this workspace. Therefore I did **not** inspect an actual rendered screenshot at desktop or mobile dimensions, nor Android/iPhone portrait/landscape. The build and CSS/markup regression test verify source and generated assets, not rendered appearance. Do not treat the version as visually certified until the Preview checklist in `APPLY-UPDATE.txt` is completed. Nothing has been deployed.
