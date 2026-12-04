/**
 * Odd-Q vertical hex grid math, coordinate formatting, map creation,
 * grid resizing/analysis, and key validation for Mapageddon GxG v3.2.
 */

import { CORE_PRESET_PACK } from "./presets.js";

export function formatHexKey(c, r) {
  const col = Math.max(0, Math.floor(Number(c) || 0));
  const row = Math.max(0, Math.floor(Number(r) || 0));
  return `${String(col).padStart(2, "0")},${String(row).padStart(2, "0")}`;
}

export function parseHexKey(hexKey) {
  if (typeof hexKey !== "string") return null;
  const parts = hexKey.split(",");
  if (parts.length !== 2) return null;
  const c = Number.parseInt(parts[0], 10);
  const r = Number.parseInt(parts[1], 10);
  if (!Number.isInteger(c) || !Number.isInteger(r) || c < 0 || r < 0) return null;
  return { c, r };
}

export function validateHexKey(hexKey, width, height) {
  const parsed = parseHexKey(hexKey);
  if (!parsed) return false;
  return parsed.c < Number(width) && parsed.r < Number(height);
}

export function createBlankHex(c, r, defaultTerrain = "plains", revealed = true) {
  const key = formatHexKey(c, r);
  return {
    key,
    c,
    r,
    terrain: defaultTerrain,
    features: [],
    state: {
      control: null,
      revealed: Boolean(revealed),
      contested: false,
      playerNotes: "",
      gmNotes: ""
    }
  };
}

/**
 * Creates a blank MapDocument.
 * Accepts either an options object { width, height, orientation, presetPackId, title, revealed }
 * or positional arguments (width, height, orientation, presetPackId).
 */
export function createBlankMap(optionsOrWidth = {}, heightArg, orientationArg, presetPackIdArg) {
  let width = 17;
  let height = 17;
  let orientation = "odd-q";
  let presetPackId = CORE_PRESET_PACK.id;
  let title = "Untitled 17x17 Sector";
  let revealed = true;

  if (typeof optionsOrWidth === "number") {
    width = optionsOrWidth;
    height = Number.isInteger(heightArg) ? heightArg : 17;
    orientation = orientationArg || "odd-q";
    presetPackId = presetPackIdArg || CORE_PRESET_PACK.id;
  } else if (optionsOrWidth && typeof optionsOrWidth === "object") {
    width = Number.isInteger(optionsOrWidth.width) ? optionsOrWidth.width : 17;
    height = Number.isInteger(optionsOrWidth.height) ? optionsOrWidth.height : 17;
    orientation = optionsOrWidth.orientation || "odd-q";
    presetPackId = optionsOrWidth.presetPackId || CORE_PRESET_PACK.id;
    title = optionsOrWidth.title || `Untitled ${width}x${height} Sector`;
    revealed = optionsOrWidth.revealed !== undefined ? Boolean(optionsOrWidth.revealed) : true;
  }

  width = Math.max(1, Math.min(100, Math.floor(width)));
  height = Math.max(1, Math.min(100, Math.floor(height)));

  const defaultTerrain = CORE_PRESET_PACK.terrains[0]?.id || "plains";
  const hexes = {};

  for (let c = 0; c < width; c += 1) {
    for (let r = 0; r < height; r += 1) {
      const hex = createBlankHex(c, r, defaultTerrain, revealed);
      hexes[hex.key] = hex;
    }
  }

  return {
    version: "3.2",
    title,
    presetPackId,
    grid: {
      width,
      height,
      orientation
    },
    regions: [],
    discordConfig: {
      guildId: "",
      serverRoles: [],
      roleRegionMap: {},
      notifyChannelId: "",
      notifyChannelName: ""
    },
    hexes
  };
}

export function analyzeGridResize(mapDoc, nextWidth, nextHeight) {
  const oldWidth = mapDoc?.grid?.width || 17;
  const oldHeight = mapDoc?.grid?.height || 17;
  const targetW = Math.max(1, Math.min(100, Math.floor(Number(nextWidth) || oldWidth)));
  const targetH = Math.max(1, Math.min(100, Math.floor(Number(nextHeight) || oldHeight)));

  const isShrinking = targetW < oldWidth || targetH < oldHeight;
  let removedCount = 0;
  let removedWithContentCount = 0;

  for (const hex of Object.values(mapDoc?.hexes || {})) {
    if (hex.c >= targetW || hex.r >= targetH) {
      removedCount += 1;
      const hasTerrainChanged = hex.terrain && hex.terrain !== (CORE_PRESET_PACK.terrains[0]?.id || "plains");
      const hasFeatures = Array.isArray(hex.features) && hex.features.length > 0;
      const hasControl = Boolean(hex.state?.control);
      const hasNotes = Boolean(hex.state?.playerNotes || hex.state?.gmNotes);
      if (hasTerrainChanged || hasFeatures || hasControl || hasNotes) {
        removedWithContentCount += 1;
      }
    }
  }

  return {
    oldWidth,
    oldHeight,
    targetW,
    targetH,
    isShrinking,
    removedCount,
    removedWithContentCount
  };
}

export function resizeMapDocument(mapDoc, nextWidth, nextHeight) {
  const targetW = Math.max(1, Math.min(100, Math.floor(Number(nextWidth) || 17)));
  const targetH = Math.max(1, Math.min(100, Math.floor(Number(nextHeight) || 17)));
  const orientation = mapDoc?.grid?.orientation || "odd-q";
  const presetPackId = mapDoc?.presetPackId || CORE_PRESET_PACK.id;
  const defaultTerrain = CORE_PRESET_PACK.terrains[0]?.id || "plains";

  const nextHexes = {};
  for (let c = 0; c < targetW; c += 1) {
    for (let r = 0; r < targetH; r += 1) {
      const key = formatHexKey(c, r);
      const existing = mapDoc?.hexes?.[key];
      if (existing) {
        nextHexes[key] = {
          ...existing,
          key,
          c,
          r,
          features: Array.isArray(existing.features) ? existing.features.map((f) => ({ ...f })) : [],
          state: {
            control: existing.state?.control ?? null,
            revealed: existing.state?.revealed !== undefined ? Boolean(existing.state.revealed) : true,
            contested: Boolean(existing.state?.contested),
            playerNotes: existing.state?.playerNotes || "",
            gmNotes: existing.state?.gmNotes || ""
          }
        };
      } else {
        nextHexes[key] = createBlankHex(c, r, defaultTerrain, true);
      }
    }
  }

  return {
    ...mapDoc,
    title: mapDoc?.title || `Untitled ${targetW}x${targetH} Sector`,
    presetPackId,
    grid: {
      width: targetW,
      height: targetH,
      orientation
    },
    regions: Array.isArray(mapDoc?.regions) ? mapDoc.regions.map((reg) => ({ ...reg })) : [],
    discordConfig: mapDoc?.discordConfig
      ? {
          guildId: mapDoc.discordConfig.guildId || "",
          serverRoles: Array.isArray(mapDoc.discordConfig.serverRoles) ? [...mapDoc.discordConfig.serverRoles] : [],
          roleRegionMap: mapDoc.discordConfig.roleRegionMap ? { ...mapDoc.discordConfig.roleRegionMap } : {},
          notifyChannelId: mapDoc.discordConfig.notifyChannelId || "",
          notifyChannelName: mapDoc.discordConfig.notifyChannelName || ""
        }
      : { guildId: "", serverRoles: [], roleRegionMap: {}, notifyChannelId: "", notifyChannelName: "" },
    hexes: nextHexes
  };
}

export const resizeMapGrid = resizeMapDocument;

/**
 * Odd-Q vertical pointy-top/flat-top screen coordinate helper.
 * For flat-top hexagons in Odd-Q vertical layout:
 * hexRadius = R; horizontal spacing = 1.5 * R; vertical spacing = sqrt(3) * R.
 * Odd columns (c % 2 === 1) shift down by 0.5 * vertical spacing.
 */
export function getHexCenter(c, r, hexRadius = 24, padX = 36, padY = 36) {
  const horizStep = 1.5 * hexRadius;
  const vertStep = Math.sqrt(3) * hexRadius;
  const x = padX + hexRadius + c * horizStep;
  const y = padY + vertStep * 0.5 + r * vertStep + (c % 2 === 1 ? vertStep * 0.5 : 0);
  return { x, y };
}


/**
 * Odd-Q vertical offset neighbors for column c, row r.
 * Even columns (c % 2 === 0) and odd columns (c % 2 === 1) have distinct diagonal offsets.
 */
export function getOddQNeighbors(c, r, width = 17, height = 17) {
  const col = Number(c);
  const row = Number(r);
  if (!Number.isInteger(col) || !Number.isInteger(row)) return [];

  const evenColDeltas = [
    [+1, 0],
    [+1, -1],
    [0, -1],
    [-1, -1],
    [-1, 0],
    [0, +1]
  ];

  const oddColDeltas = [
    [+1, +1],
    [+1, 0],
    [0, -1],
    [-1, 0],
    [-1, +1],
    [0, +1]
  ];

  const deltas = Math.abs(col) % 2 === 0 ? evenColDeltas : oddColDeltas;
  const out = [];
  for (const [dc, dr] of deltas) {
    const nc = col + dc;
    const nr = row + dr;
    if (nc >= 0 && nr >= 0 && nc < Number(width) && nr < Number(height)) {
      out.push(formatHexKey(nc, nr));
    }
  }
  return out;
}

/**
 * Axial distance helper for Odd-Q vertical coordinates.
 */
export function getOddQDistance(a, b) {
  if (!a || !b) return Infinity;
  const toCube = (c, r) => {
    const x = c;
    const z = r - ((c - (c & 1)) / 2);
    const y = -x - z;
    return { x, y, z };
  };
  const ca = toCube(Number(a.c), Number(a.r));
  const cb = toCube(Number(b.c), Number(b.r));
  return Math.max(Math.abs(ca.x - cb.x), Math.abs(ca.y - cb.y), Math.abs(ca.z - cb.z));
}

export function getFlatHexPoints(cx, cy, hexRadius = 24) {
  const pts = [];
  for (let i = 0; i < 6; i += 1) {
    const angleRad = (Math.PI / 180) * (60 * i);
    const px = cx + hexRadius * Math.cos(angleRad);
    const py = cy + hexRadius * Math.sin(angleRad);
    pts.push(`${px.toFixed(2)},${py.toFixed(2)}`);
  }
  return pts.join(" ");
}
