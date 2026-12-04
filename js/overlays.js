/**
 * Overlay definitions and default view / PNG export state helpers for Mapageddon GxG v3.2.1.
 * Region visuals are split into two independent toggles:
 *   - regionHighlights (colour tint on controlled hexes)
 *   - regionLabels (name labels at region centroids)
 */

export const OVERLAY_REGISTRY = [
  {
    id: "regionHighlights",
    label: "Region Highlights",
    description: "Colour tint on controlled hexes.",
    defaultView: true,
    defaultExport: false
  },
  {
    id: "regionLabels",
    label: "Region Labels",
    description: "Name labels at region centroids.",
    defaultView: true,
    defaultExport: false
  },
  {
    id: "coords",
    label: "Hex Coordinates",
    description: "Shows CC,RR coordinate labels on each hex.",
    defaultView: true,
    defaultExport: false
  },
  {
    id: "features",
    label: "Features & Landmarks",
    description: "Displays feature icons and custom landmark names.",
    defaultView: true,
    defaultExport: false
  },
  {
    id: "fog",
    label: "Fog of War Dimming",
    description: "Dims unrevealed hexes in the editor viewport.",
    defaultView: true,
    defaultExport: false
  }
];

export function getDefaultViewOverlays() {
  const out = {};
  for (const item of OVERLAY_REGISTRY) {
    out[item.id] = Boolean(item.defaultView);
  }
  return out;
}

export function getDefaultExportOverlays() {
  const out = {};
  for (const item of OVERLAY_REGISTRY) {
    out[item.id] = Boolean(item.defaultExport);
  }
  return out;
}
