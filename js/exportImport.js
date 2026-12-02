/**
 * Versioned JSON export/import and customizable high-resolution PNG export utilities.
 */

import {
  CURRENT_SCHEMA_VERSION,
  MIN_GRID_SIZE,
  MAX_GRID_SIZE,
  GRID_ORIENTATION,
  toHexKey,
  createBlankHex
} from "./map.js";
import { getDefaultExportOverlays } from "./overlays.js";

const APP_NAME = "Mapageddon GxG";
const APP_VERSION = "3.0.0";

function slugifyTitle(title) {
  return (title || "mapageddon-sector")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "mapageddon-sector";
}

function triggerDownload(url, filename) {
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function exportMapToJsonFile(mapDoc, activePresetPackId = "core_v1") {
  const payload = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    app: APP_NAME,
    appVersion: APP_VERSION,
    activePresetPackId,
    exportedAt: new Date().toISOString(),
    map: mapDoc
  };

  const jsonString = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonString], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  triggerDownload(url, `${slugifyTitle(mapDoc.title)}.json`);
  URL.revokeObjectURL(url);
}

export async function exportMapToPngFile({
  svgElement,
  store,
  renderer,
  exportOverlays,
  scale = 2
}) {
  if (!svgElement) {
    throw new Error("Map SVG element not found.");
  }

  const previousOverlays = { ...store.overlays };
  const resolvedExportOverlays = {
    ...getDefaultExportOverlays(),
    ...(exportOverlays || {})
  };

  try {
    // Render with chosen export overlays and no selected hex border
    renderer.render(store.map, store.presetPack, null, resolvedExportOverlays);

    const viewBoxAttr = svgElement.getAttribute("viewBox");
    let baseWidth = Number.parseFloat(svgElement.getAttribute("width") || "0");
    let baseHeight = Number.parseFloat(svgElement.getAttribute("height") || "0");

    if (viewBoxAttr) {
      const parts = viewBoxAttr.trim().split(/[\s,]+/).map(Number);
      if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
        baseWidth = parts[2];
        baseHeight = parts[3];
      }
    }

    if (!baseWidth || !baseHeight) {
      const rect = svgElement.getBoundingClientRect();
      baseWidth = Math.max(1, rect.width);
      baseHeight = Math.max(1, rect.height);
    }

    const clone = svgElement.cloneNode(true);
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("width", String(Math.round(baseWidth)));
    clone.setAttribute("height", String(Math.round(baseHeight)));

    for (const selectedEl of clone.querySelectorAll(".is-selected")) {
      selectedEl.classList.remove("is-selected");
    }
    const selLayer = clone.querySelector("#layer-selection");
    if (selLayer) {
      selLayer.innerHTML = "";
    }

    const styleEl = document.createElementNS("http://www.w3.org/2000/svg", "style");
    styleEl.textContent = `
      .hex-polygon { stroke: #334155; stroke-width: 1.25; }
      .hex-cell.is-hidden .hex-polygon { opacity: 0.45; stroke-dasharray: 3 2; }
      .hex-coord-label { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 8.5px; fill: rgba(255, 255, 255, 0.85); stroke: #090d12; stroke-width: 1.8px; paint-order: stroke fill; text-anchor: middle; }
      .hex-feature-badge { font-size: 12px; text-anchor: middle; }
      .hex-feature-name-label { font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; font-size: 8px; font-weight: 700; fill: #f8fafc; stroke: #090d12; stroke-width: 2.2px; paint-order: stroke fill; text-anchor: middle; }
      .hex-region-label { font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; font-weight: 800; letter-spacing: 0.03em; stroke: #090d12; stroke-width: 3.2px; paint-order: stroke fill; text-anchor: middle; }
    `;
    clone.prepend(styleEl);

    const serializer = new XMLSerializer();
    const svgMarkup = serializer.serializeToString(clone);
    const svgBlob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
    const svgUrl = URL.createObjectURL(svgBlob);

    try {
      const img = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("Failed to rasterize SVG map into an image."));
        image.src = svgUrl;
      });

      const canvas = document.createElement("canvas");
      canvas.width = Math.round(baseWidth * scale);
      canvas.height = Math.round(baseHeight * scale);

      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new Error("Could not initialize 2D canvas context for PNG export.");
      }

      ctx.fillStyle = "#0d1014";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, baseWidth, baseHeight);

      const pngBlob = await new Promise((resolve, reject) => {
        canvas.toBlob((blob) => {
          if (blob) resolve(blob);
          else reject(new Error("Failed to generate PNG blob."));
        }, "image/png");
      });

      const pngUrl = URL.createObjectURL(pngBlob);
      triggerDownload(pngUrl, `${slugifyTitle(store.map.title)}.png`);
      URL.revokeObjectURL(pngUrl);
    } finally {
      URL.revokeObjectURL(svgUrl);
    }
  } finally {
    renderer.render(store.map, store.presetPack, store.selectedHexKey, previousOverlays);
  }
}


/**
 * Normalizes a raw MapDocument object (or wrapper { map }) into a validated 17x17+ MapDocument.
 */
export function normalizeMapDocument(parsed) {
  if (!parsed || typeof parsed !== "object") {
    throw new Error("Invalid map data: expected a JSON object.");
  }

  const mapCandidate = parsed.map && typeof parsed.map === "object" ? parsed.map : parsed;
  const schemaVersion = mapCandidate.schemaVersion ?? parsed.schemaVersion ?? CURRENT_SCHEMA_VERSION;

  if (schemaVersion !== CURRENT_SCHEMA_VERSION) {
    throw new Error(
      `Unsupported schemaVersion (${String(schemaVersion)}). Expected schemaVersion: ${CURRENT_SCHEMA_VERSION}.`
    );
  }

  const width = mapCandidate.grid?.width;
  const height = mapCandidate.grid?.height;

  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < MIN_GRID_SIZE ||
    width > MAX_GRID_SIZE ||
    height < MIN_GRID_SIZE ||
    height > MAX_GRID_SIZE
  ) {
    throw new Error(
      `Invalid grid dimensions (${String(width)}×${String(height)}). Expected integers from ${MIN_GRID_SIZE} to ${MAX_GRID_SIZE}.`
    );
  }

  if (mapCandidate.grid.orientation !== GRID_ORIENTATION) {
    throw new Error(`Invalid grid orientation: expected "${GRID_ORIENTATION}".`);
  }

  if (!mapCandidate.hexes || typeof mapCandidate.hexes !== "object") {
    throw new Error("Invalid map data: missing hexes dictionary.");
  }

  const normalizedHexes = {};
  for (let c = 0; c < width; c++) {
    for (let r = 0; r < height; r++) {
      const key = toHexKey(c, r);
      const fallback = createBlankHex(c, r);
      const incoming = mapCandidate.hexes[key];

      if (!incoming || typeof incoming !== "object") {
        normalizedHexes[key] = fallback;
        continue;
      }

      const incomingState = incoming.state && typeof incoming.state === "object" ? incoming.state : {};

      normalizedHexes[key] = {
        key,
        c,
        r,
        terrain: typeof incoming.terrain === "string" ? incoming.terrain : "empty",
        features: Array.isArray(incoming.features) ? incoming.features : [],
        state: {
          revealed: typeof incomingState.revealed === "boolean" ? incomingState.revealed : true,
          contested: typeof incomingState.contested === "boolean" ? incomingState.contested : false,
          control: typeof incomingState.control === "string" ? incomingState.control : null,
          gmNotes: typeof incomingState.gmNotes === "string" ? incomingState.gmNotes : "",
          playerNotes: typeof incomingState.playerNotes === "string" ? incomingState.playerNotes : "",
          history: Array.isArray(incomingState.history) ? incomingState.history : []
        }
      };
    }
  }

  const now = new Date().toISOString();

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: typeof mapCandidate.id === "string" ? mapCandidate.id : `imported_${Date.now().toString(36)}`,
    title: typeof mapCandidate.title === "string" ? mapCandidate.title : "Imported Sector",
    createdAt: typeof mapCandidate.createdAt === "string" ? mapCandidate.createdAt : now,
    updatedAt: now,
    grid: {
      width,
      height,
      orientation: GRID_ORIENTATION
    },
    hexes: normalizedHexes,
    metadata: mapCandidate.metadata && typeof mapCandidate.metadata === "object" ? mapCandidate.metadata : {}
  };
}

export async function importMapFromJsonFile(file) {
  const text = await file.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Invalid JSON file: could not parse syntax.");
  }
  return normalizeMapDocument(parsed);
}
