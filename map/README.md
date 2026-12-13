# OpenStreetMap road routing and terrain

The exported `index.html` embeds `engine.js`, `style.css`, and the route screen
controller from `route-ui.inc.js`. Run `npm.cmd run build:ui` to rebuild the
embedded map engine and component styles. The route screen controller is kept
inside the prototype's existing page controller and generated from the snippet.

## Runtime services

- Routing: FOSSGIS OSRM car service,
  `https://routing.openstreetmap.de/routed-car/route/v1/driving/`.
  Requests include full GeoJSON geometry, directions, and optional alternatives.
  Calls are serialized, spaced at least 1.1 seconds apart, and cached in memory
  for five minutes. Requests time out after 20 seconds and are aborted on screen
  changes. This is a public demonstration service, not a production SLA.
  Terms: https://routing.openstreetmap.de/about.html
- Street tiles: `https://tile.openstreetmap.org/{z}/{x}/{y}.png`.
  https://operations.osmfoundation.org/policies/tiles/
- Topographic tiles with contours: OpenTopoMap, OSM / SRTM, CC-BY-SA 3.0.
  https://opentopomap.org/ and https://wiki.openstreetmap.org/wiki/OpenTopoMap
- Optional shaded relief and slope shading: Terrain Tiles (Terrarium encoding),
  read from `https://elevation-tiles-prod.s3.amazonaws.com/terrarium/` on AWS
  Open Data. Elevation is decoded as `R*256 + G + B/256 - 32768`.
  Central differences use Web Mercator ground resolution at each row's latitude.
  NW light and 45-degree altitude are used for the hillshade. DEM requests are
  made only for visible tiles when the user enables an overlay. The 64-entry
  memory cache shares decoded tiles between both overlays; browser HTTP caches
  handle repeat downloads. This is not an offline tile archive or bulk loader.
  https://registry.opendata.aws/terrain-tiles/
  Source-specific attribution and terms:
  https://github.com/tilezen/joerd/blob/master/docs/attribution.md

## Limits

All displayed route lines and distances on the routing screen come from the
OSRM response. Request failures do not produce a fabricated replacement line.
The destination is an explicit coordinate; seeded village and facility points
are examples, not a verified geocoded address dataset. OSRM snaps endpoints to
roads within 500 meters. An origin and destination can also be picked manually.

Local verified reports are checked against each returned route's segments with
a 75-meter point buffer. The client can select a candidate without intersections
if the server returns one. This is not a road-edge exclusion algorithm: it does
not alter the OSRM graph, cannot force a new detour, and cannot establish village
isolation when all returned candidates intersect local reports. Estimated mode
does not add MAGMA hazard geometry because that API is not connected yet.

Terrain styling follows the kinds of layers offered by CalTopo. It does not
use CalTopo's proprietary tiles. Slope classes are approximate DEM derivatives;
they are not equivalent to a field survey or a slope stability assessment.
Tile edges use one-sided differences, and display above DEM native zoom 14 is
overscaled. Contours are supplied by the topo basemap, not a separate overlay.
