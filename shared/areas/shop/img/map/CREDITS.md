# Map picture credits (areas/shop/img/map)

| File | What it is | Source | Licence | Attribution |
|---|---|---|---|---|
| `offers-map.webp` | A street map of the Al Olaya area of Riyadh, 1024 × 1792 px: 28 OpenStreetMap tiles at zoom 13, columns 5156–5159 and rows 3513–3519, stitched without resampling. Used by the offers map (flow 80, full screen) and its Home strip. | OpenStreetMap standard tile layer, `https://tile.openstreetmap.org/13/{x}/{y}.png`. Fetched on 14 Nov 2026 with a generic client User-Agent (`GrabtPrototype/1.0`), one request at a time with a short pause between them. The earlier 1280 px picture at zoom 14 (25 tiles) was replaced because a full-height map needs the taller grid. | Map data © OpenStreetMap contributors, ODbL 1.0. The standard tile layer's cartography is CC BY-SA 2.0. | © OpenStreetMap contributors (shown on the map as plain text, not a link). |

**Prototype only.** The OpenStreetMap tile usage policy asks for no bulk download and for a tile provider or own tile server in production. Before any production use, fetch the map from a licensed provider (or a self-hosted tile server) and keep the attribution. The tile grid and the zoom are recorded in `fixtures/shop-catalog.json` (`offersMap`); the pins are placed from them.
