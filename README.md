# Mapageddon GxG v2.4 — Hex Map Editor

Client-side **Odd-Q vertical hex map editor** (defaulting to **17×17 = 289 hexes**) built with vanilla ES modules and crisp SVG rendering, upgraded directly from **v2.3**.

## Folder Structure

```text
mapageddon-gxg-v2.4-scaffold/
├── index.html
├── css/
│   └── editor.css
├── js/
│   ├── main.js          # App bootstrap, UI wiring, drag-pan over hexes, region builder & PNG export modal
│   ├── map.js           # createBlankMap(), resize helpers, Odd-Q math
│   ├── overlays.js      # Extensible overlay registry & view/export overlay helpers
│   ├── presets.js       # Core terrain & feature preset definitions
│   ├── renderer.js      # Layered SVG Odd-Q hex renderer (labels & region titles always on top)
│   ├── exportImport.js  # JSON export/import (schemaVersion: 1) & clean/customizable PNG export
│   └── state.js         # Client-side state store + regions store + localStorage autosave
├── presets/
│   └── core.json        # External JSON preset pack reference
└── README.md
```

## What's New in v2.4

1. **Labels Always Overlaid on Top (`js/renderer.js`):**
   - Separated SVG rendering into dedicated z-ordered layers (`#layer-hexes`, `#layer-territories`, `#layer-contested`, `#layer-selection`, `#layer-features`, `#layer-feature-labels`, `#layer-region-labels`, `#layer-coordinates`) so coordinate labels, feature/landmark labels, and region titles render **above** all hexes, territory borders, and selection rings—never underlaid behind neighboring tiles.
2. **Hexer-Style Territory / Region System (`js/state.js`, `js/renderer.js`, `js/main.js`):**
   - Dedicated **Territories & Regions** section in the left sidebar where you can **create a region**, **name it**, **choose its color**, **select it as active**, and **paint hexes** into that region (click or click-and-drag across hexes in **Paint Region** mode, or assign via the Hex Inspector).
   - Automatically calculates the centroid (and connected-component centroids if a region is split) and renders the region's name centered cleanly over its highlighted territory when the **Territory / Region Highlights** overlay is enabled.
3. **Click-and-Drag Panning Over Tiles (`js/main.js`):**
   - In **Select** mode, holding left-click and dragging anywhere—including directly on top of hex tiles—smoothly pans the map once pointer movement passes a 4px drag threshold; releasing without dragging selects the clicked hex normally.
   - Paint modes (**Paint Terrain**, **Place Feature**, **Paint Region**) continue to support continuous drag painting on left-drag, while middle-drag or `Space + drag` pans in any mode.
