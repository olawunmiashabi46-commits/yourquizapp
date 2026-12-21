# React browser runtime

The PrepPilot Guide widget uses the React 18 UMD production builds in this folder so it can mount inside the existing static multi-page application without migrating the quiz engine or its routes to a new bundler.

- `react.production.min.js` — React 18.3.1
- `react-dom.production.min.js` — ReactDOM 18.3.1
- License files are included alongside the runtime.

The component source is `../../script/web-assistant.js`; styles are in `../../style/assistant.css`. Student-facing HTML pages mount it with `#pp-assistant-root`. The timed CBT and admin pages intentionally omit the widget to avoid distraction and preserve admin workflow.
