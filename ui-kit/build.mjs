import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const here = path.join(root, 'ui-kit');
await mkdir(path.join(here, '.build'), { recursive: true });
await build({
  entryPoints: [path.join(here, 'render.tsx')],
  bundle: true, packages: 'external', platform: 'node', format: 'cjs',
  jsx: 'automatic', alias: { '@/lib/utils': path.join(here, 'lib/utils.ts') },
  outfile: path.join(here, '.build/render.cjs'),
});
const require = createRequire(import.meta.url);
const templates = require('./.build/render.cjs').templates();
const cli = path.join(root, 'node_modules/@tailwindcss/cli/dist/index.mjs');
const result = spawnSync(process.execPath, [cli, '-i', path.join(here, 'theme.css'), '-o', path.join(here, '.build/tailwind.css'), '--minify'], { cwd: root, encoding: 'utf8' });
if (result.status !== 0) throw new Error(result.stderr || 'Tailwind compilation failed');
// Hex escapes preserve the upstream class names and support CSSOM parsers that
// misread backslash-escaped apostrophes in Tailwind arbitrary selectors.
const utilities = (await readFile(path.join(here, '.build/tailwind.css'), 'utf8')).replaceAll("\\'", '\\27 ');
const theme = (await readFile(path.join(here, 'mingabridge.css'), 'utf8')) + '\n' + (await readFile(path.join(here, 'workspace.css'), 'utf8'));
const design = JSON.parse(await readFile(path.join(here, 'mingabridge-tokens.json'), 'utf8'));
const declarations = {...design.shadcn.dark, ...design.shadcn.sidebar, ...design.shadcn.status, ...design.shadcn.chart};
for (const [name,value] of Object.entries(design.typography.font)) declarations['font-'+name] = value;
declarations['font-heading'] = design.typography.font.sans;
for (const [name,value] of Object.entries(design.typography.size)) declarations['size-'+name] = value;
for (const [name,value] of Object.entries(design.typography.leading)) declarations['leading-'+name] = value;
for (const [name,value] of Object.entries(design.typography.tracking)) declarations['tracking-'+name] = value;
declarations.radius = design.radius.base;
for (const [name,value] of Object.entries(design.radius)) if (name!=='base') declarations['radius-'+name] = value;
for (const [name,value] of Object.entries(design.spacing)) declarations['space-'+name] = value;
for (const [name,value] of Object.entries(design.controls)) declarations['control-'+name] = value;
for (const [name,value] of Object.entries(design.layout)) declarations['layout-'+name] = value;
const designCSS = '/* MingaBridge design-tokens.md v2.0.0, local snapshot. */\n:root,.dark{'+Object.entries(declarations).map(([name,value])=>'--'+name+':'+value).join(';')+'}';
const runtime = (await readFile(path.join(here, 'runtime.js'), 'utf8')) + '\n' + (await readFile(path.join(here, 'workspace.js'), 'utf8'));
const license = await readFile(path.join(here, 'LICENSE'), 'utf8');
const serialized = JSON.stringify(templates).replace(/</g, '\\u003c');
const block = `<!-- BUNDUI:START -->\n<!--\nSource: https://github.com/bundui/shadcn-ui-kit\nCommit: 2b9cac0795ead5b7e3975d4ad43ec3d08b72fc6b\nDesign tokens: MingaBridge docs/design-tokens.md v2.0.0\n${license}\n-->\n<style id="bundui-styles">${utilities}\n${designCSS}\n${theme}</style>\n<script id="bundui-components">\nwindow.BundUIComponentTemplates=${serialized};\n${runtime}\n</script>\n<!-- BUNDUI:END -->`;
const file = path.join(root, 'index.html');
let html = (await readFile(file, 'utf8')).replace(/\r\n/g, '\n');
html = html.replace(/\n?<!-- BUNDUI:START -->[\s\S]*?<!-- BUNDUI:END -->\n?/g, '\n');
const mapCode = await readFile(path.join(root, 'map/engine.js'), 'utf8');
const mapCss = await readFile(path.join(root, 'map/style.css'), 'utf8');
const routeUi = await readFile(path.join(root, 'map/route-ui.inc.js'), 'utf8');
html = html.replace(/\n?<!-- LOKAMAP:START -->[\s\S]*?<!-- LOKAMAP:END -->\n?/g, '\n');
html = html.replace('<script>\nconst places=', `<!-- LOKAMAP:START -->\n<style id="loka-map-styles">${mapCss}</style>\n<script id="loka-map-engine">${mapCode}</script>\n<!-- LOKAMAP:END -->\n<script>\nconst places=`);
html = html.replace(/\/\/ OSM_ROUTE_UI:START[\s\S]*?\/\/ OSM_ROUTE_UI:END/, '// OSM_ROUTE_UI:START\n' + routeUi + '\n// OSM_ROUTE_UI:END');
if (!html.includes('id="loka-map-engine"')) throw new Error('Map engine insertion point not found');
// Place semantic kit tokens after all existing styles and before the page router.
html = html.replace('<nav class="app-rail"', block + '\n<nav class="app-rail"');
if (!html.includes('id="bundui-components"')) throw new Error('Kit insertion point not found');
await writeFile(file, html);
console.log(`BundUI: ${Object.keys(templates).length} component variants, ${utilities.length} bytes compiled CSS. index.html rebuilt.`);
