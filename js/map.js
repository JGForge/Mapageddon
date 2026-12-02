/**
 * Core map model, coordinate formatting, Odd-Q vertical hex grid math,
 * and non-destructive grid resizing utilities.
 */

export const GRID_WIDTH = 17;
export const GRID_HEIGHT = 17;
export const MIN_GRID_SIZE = 1;
export const MAX_GRID_SIZE = 100;
export const GRID_ORIENTATION = "odd-q";
export const CURRENT_SCHEMA_VERSION = 1;

export function padCoord(n) {
  const width = n >= 100 ? String(n).length : 2;
  return String(n).padStart(width, "0");
}

export function toHexKey(c, r) {
  return `${padCoord(c)},${padCoord(r)}`;
}

export function parseHexKey(key) {
  const [cStr, rStr] = key.split(",");
  return {
    c: Number.parseInt(cStr, 10),
    r: Number.parseInt(rStr, 10)
  };
}

export function isValidCoord(c, r, width = GRID_WIDTH, height = GRID_HEIGHT) {
  return (
    Number.isInteger(c) &&
    Number.isInteger(r) &&
    c >= 0 &&
    c < width &&
    r >= 0 &&
    r < height
  );
}

export function getOddQNeighbors(c, r, width = GRID_WIDTH, height = GRID_HEIGHT) {
  const isOddCol = (c & 1) === 1;

  const deltas = isOddCol
    ? [
        [0, -1],
        [1, 0],
        [1, 1],
        [0, 1],
        [-1, 1],
        [-1, 0]
      ]
    : [
        [0, -1],
        [1, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
        [-1, -1]
      ];

  const neighbors = [];
  for (const [dc, dr] of deltas) {
    const nc = c + dc;
    const nr = r + dr;
    if (isValidCoord(nc, nr, width, height)) {
      neighbors.push({ c: nc, r: nr, key: toHexKey(nc, nr) });
    }
  }
  return neighbors;
}

export function createBlankHex(c, r) {
  return {
    key: toHexKey(c, r),
    c,
    r,
    terrain: "empty",
    features: [],
    state: {
      revealed: true,
      contested: false,
      control: null,
      gmNotes: "",
      playerNotes: "",
      history: []
    }
  };
}

export function createBlankMap(
  title = `Untitled ${GRID_WIDTH}x${GRID_HEIGHT} Sector`,
  width = GRID_WIDTH,
  height = GRID_HEIGHT,
  regions = []
) {
  const now = new Date().toISOString();
  const hexes = {};

  for (let c = 0; c < width; c++) {
    for (let r = 0; r < height; r++) {
      const hex = createBlankHex(c, r);
      hexes[hex.key] = hex;
    }
  }

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: generateMapId(),
    title,
    createdAt: now,
    updatedAt: now,
    grid: {
      width,
      height,
      orientation: GRID_ORIENTATION
    },
    hexes,
    metadata: {
      regions: Array.isArray(regions) ? regions.map((reg) => ({ ...reg })) : []
    }
  };
}

export function analyzeGridResize(mapDoc, newWidth, newHeight) {
  const oldWidth = mapDoc.grid.width;
  const oldHeight = mapDoc.grid.height;
  const newCount = newWidth * newHeight;

  const removedHexes = [];
  for (const hex of Object.values(mapDoc.hexes)) {
    if (hex.c >= newWidth || hex.r >= newHeight) {
      removedHexes.push(hex);
    }
  }

  const removedWithContent = removedHexes.filter(
    (h) =>
      h.terrain !== "empty" ||
      (Array.isArray(h.features) && h.features.length > 0) ||
      Boolean(h.state?.gmNotes) ||
      Boolean(h.state?.playerNotes) ||
      Boolean(h.state?.control) ||
      Boolean(h.state?.contested)
  );

  const addedCount = Math.max(0, newCount - Math.min(oldWidth, newWidth) * Math.min(oldHeight, newHeight));
  const isShrinking = newWidth < oldWidth || newHeight < oldHeight;
  const isExpanding = newWidth > oldWidth || newHeight > oldHeight;

  return {
    oldWidth,
    oldHeight,
    newWidth,
    newHeight,
    newCount,
    addedCount,
    removedCount: removedHexes.length,
    removedWithContentCount: removedWithContent.length,
    isShrinking,
    isExpanding
  };
}

export function resizeMapDocument(mapDoc, newWidth, newHeight) {
  const nextHexes = {};

  for (let c = 0; c < newWidth; c++) {
    for (let r = 0; r < newHeight; r++) {
      const key = toHexKey(c, r);
      const existing = mapDoc.hexes[key];
      if (existing) {
        nextHexes[key] = {
          ...existing,
          key,
          c,
          r,
          features: Array.isArray(existing.features) ? existing.features : [],
          state: {
            revealed: existing.state?.revealed ?? true,
            contested: existing.state?.contested ?? false,
            control: existing.state?.control ?? null,
            gmNotes: existing.state?.gmNotes ?? "",
            playerNotes: existing.state?.playerNotes ?? "",
            history: Array.isArray(existing.state?.history) ? existing.state.history : []
          }
        };
      } else {
        nextHexes[key] = createBlankHex(c, r);
      }
    }
  }

  return {
    ...mapDoc,
    updatedAt: new Date().toISOString(),
    grid: {
      width: newWidth,
      height: newHeight,
      orientation: GRID_ORIENTATION
    },
    hexes: nextHexes
  };
}

function generateMapId() {
  const rand = Math.random().toString(36).slice(2, 8);
  return `map_${Date.now().toString(36)}_${rand}`;
}
