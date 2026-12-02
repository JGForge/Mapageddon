/**
 * Extensible overlay registry for Mapageddon GxG v2.4.
 */

export const OVERLAY_REGISTRY = [
  {
    id: "coordinates",
    label: "Coordinates",
    description: "Display CC,RR grid coordinates on top of each hex.",
    defaultView: true,
    defaultExport: false
  },
  {
    id: "featureLabels",
    label: "Feature / Landmark Labels",
    description: "Display names/labels for placed hex features on top.",
    defaultView: false,
    defaultExport: false
  },
  {
    id: "territories",
    label: "Territory / Region Highlights",
    description: "Highlight custom region colors & borders on hexes.",
    defaultView: true,
    defaultExport: false
  },
  {
    id: "regionLabels",
    label: "Region Name Labels",
    description: "Display centered region titles over highlighted territories.",
    defaultView: true,
    defaultExport: false
  },
  {
    id: "contested",
    label: "Contested Sector Rings",
    description: "Show dashed markers on hexes flagged as contested.",
    defaultView: false,
    defaultExport: false
  }
];

export function registerOverlay(definition) {
  if (!definition || !definition.id) {
    throw new Error("Overlay definition must include a unique 'id'.");
  }
  const idx = OVERLAY_REGISTRY.findIndex((item) => item.id === definition.id);
  const normalized = {
    description: "",
    defaultView: false,
    defaultExport: false,
    ...definition
  };
  if (idx >= 0) {
    OVERLAY_REGISTRY[idx] = { ...OVERLAY_REGISTRY[idx], ...normalized };
  } else {
    OVERLAY_REGISTRY.push(normalized);
  }
}

export function getDefaultViewOverlays() {
  const result = {};
  for (const def of OVERLAY_REGISTRY) {
    result[def.id] = Boolean(def.defaultView);
  }
  return result;
}

export function getDefaultExportOverlays() {
  const result = {};
  for (const def of OVERLAY_REGISTRY) {
    result[def.id] = Boolean(def.defaultExport);
  }
  return result;
}
