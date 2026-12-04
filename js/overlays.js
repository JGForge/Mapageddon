/**
 * Overlay definitions and default view / PNG export state helpers for Mapageddon GxG v3.2.
 */

export const OVERLAY_REGISTRY = [
  {
    id: "territories",
    label: "Territories & Regions",
    description: "Color tint and labels for controlled regions/alliances.",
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
