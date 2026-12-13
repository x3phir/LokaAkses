# BundUI component integration

Upstream: https://github.com/bundui/shadcn-ui-kit

Pinned commit: `2b9cac0795ead5b7e3975d4ad43ec3d08b72fc6b`.

The TSX files in `components/ui` and `lib/utils.ts` are copied unchanged from
the upstream repository. Its MIT notice is retained in `LICENSE` and embedded
in the distributed `index.html`.

To preserve the requested single HTML deliverable, `render.tsx` renders the
actual React components at build time. `runtime.js` reuses the resulting markup
for the prototype's existing page templates before their handlers attach.
The prototype's JavaScript continues to handle navigation and forms. No React
hydration, Radix portals, or live Radix behavior is claimed for this HTML export.

Components used: Button, Card, CardHeader, CardTitle, CardContent, Badge, Input,
Textarea, Label, Alert, Separator, Table and its header/body/row/cell components.
The native select, modal behavior, segmented mode controls, and sidebar routing
remain implemented by the prototype and share the kit's theme tokens.

`theme.css` compiles the original component classes using Tailwind 4.
`mingabridge-tokens.json` is an unchanged local snapshot of
`C:/harr/projects/MingaBridge/docs/design-tokens.md` (design system v2.0.0).
The build converts its semantic, typography, radius, spacing and layout tokens
to CSS variables. `mingabridge.css` applies those values to the exported BundUI
components and the existing map dashboard. Inter, JetBrains Mono, white primary
actions, neutral Zinc surfaces and semantic status tints follow MingaBridge's
specification and component source. Mobile navigation uses an accessible drawer.
`workspace.js` and `workspace.css` dock the map controls and provide independent
navigation and map information collapse. The navigation can reduce to an icon
rail, map information uses Village / Summary / Legend tabs, and Focus Map
temporarily collapses both panels and restores their prior state. Preferences
are stored separately from report data; Leaflet resizes when panel widths change.
`overrides.css` is the previous reference theme and is no longer compiled.
There is no Tailwind browser CDN or React runtime download.

## Rebuild

```powershell
npm.cmd ci --ignore-scripts
npm.cmd run build:ui
npm.cmd run check:ui
```

Serve the resulting `index.html` over HTTP for OSM tile requests with an accurate
Referer. Runtime data and permissions remain a local demonstration.
