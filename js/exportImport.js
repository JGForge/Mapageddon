/**
 * JSON normalization, import/export, and PNG export utilities for Mapageddon GxG v3.2.
 */

import { CORE_PRESET_PACK } from "./presets.js";
import { createBlankMap, formatHexKey } from "./map.js";
import { HexSvgRenderer } from "./renderer.js";

export function normalizeMapDocument(raw) {
  if (!raw || typeof raw !== "object") {
    throw new Error("Invalid map JSON: root object missing.");
  }

  const width = Math.max(1, Math.min(100, Number.parseInt(raw.grid?.width ?? 17, 10) || 17));
  const height = Math.max(1, Math.min(100, Number.parseInt(raw.grid?.height ?? 17, 10) || 17));
  const orientation = raw.grid?.orientation || "odd-q";
  const presetPackId = raw.presetPackId || CORE_PRESET_PACK.id;
  const title = typeof raw.title === "string" && raw.title.trim() ? raw.title.trim() : `Untitled ${width}x${height} Sector`;

  const base = createBlankMap({
    width,
    height,
    orientation,
    presetPackId,
    title,
    revealed: true
  });

  const srcHexes = raw.hexes && typeof raw.hexes === "object" ? raw.hexes : {};
  for (let c = 0; c < width; c += 1) {
    for (let r = 0; r < height; r += 1) {
      const key = formatHexKey(c, r);
      const incoming = srcHexes[key] || srcHexes[`${c},${r}`] || null;
      if (incoming && typeof incoming === "object") {
        base.hexes[key] = {
          key,
          c,
          r,
          terrain: typeof incoming.terrain === "string" && incoming.terrain ? incoming.terrain : base.hexes[key].terrain,
          features: Array.isArray(incoming.features)
            ? incoming.features.map((f, idx) => ({
                id: f.id || `feat_${key}_${idx}`,
                presetId: f.presetId || f.type || "hive",
                name: typeof f.name === "string" ? f.name : ""
              }))
            : [],
          state: {
            control: incoming.state?.control ?? incoming.control ?? null,
            revealed: incoming.state?.revealed !== undefined ? Boolean(incoming.state.revealed) : true,
            contested: Boolean(incoming.state?.contested),
            playerNotes: typeof incoming.state?.playerNotes === "string" ? incoming.state.playerNotes : "",
            gmNotes: typeof incoming.state?.gmNotes === "string" ? incoming.state.gmNotes : ""
          }
        };
      }
    }
  }

  base.regions = Array.isArray(raw.regions)
    ? raw.regions
        .filter((reg) => reg && typeof reg.id === "string" && typeof reg.name === "string")
        .map((reg) => ({
          id: reg.id,
          name: reg.name,
          color: typeof reg.color === "string" ? reg.color : "#4f9cf9"
        }))
    : [];

  base.discordConfig = {
    guildId: typeof raw.discordConfig?.guildId === "string" ? raw.discordConfig.guildId : "",
    serverRoles: Array.isArray(raw.discordConfig?.serverRoles) ? raw.discordConfig.serverRoles.map(String) : [],
    roleRegionMap:
      raw.discordConfig?.roleRegionMap && typeof raw.discordConfig.roleRegionMap === "object"
        ? { ...raw.discordConfig.roleRegionMap }
        : {},
    notifyChannelId: typeof raw.discordConfig?.notifyChannelId === "string" ? raw.discordConfig.notifyChannelId : "",
    notifyChannelName: typeof raw.discordConfig?.notifyChannelName === "string" ? raw.discordConfig.notifyChannelName : ""
  };

  return base;
}

export function exportMapToJsonFile(mapDoc, presetPackId = CORE_PRESET_PACK.id) {
  const payload = {
    ...mapDoc,
    presetPackId: mapDoc.presetPackId || presetPackId,
    exportedAt: new Date().toISOString()
  };
  const jsonStr = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonStr], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const safeName = (mapDoc.title || "mapageddon-map")
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-|-$/g, "") || "mapageddon-map";

  const a = document.createElement("a");
  a.href = url;
  a.download = `${safeName}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function importMapFromJsonFile(file) {
  const text = await file.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Selected file is not valid JSON.");
  }
  return normalizeMapDocument(parsed);
}

export async function exportMapToPngFile({ store, exportOverlays = {}, scale = 2 }) {
  const offscreenSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  offscreenSvg.setAttribute("xmlns", "http://www.w3.org/2000/svg");

  const tempRenderer = new HexSvgRenderer(offscreenSvg);
  const { svgWidth, svgHeight } = tempRenderer.buildSceneIntoSvg(
    offscreenSvg,
    store.map,
    store.presetPack,
    null,
    exportOverlays
  );

  // Inline essential SVG text/polygon styles for standalone image serialization
  const styleEl = document.createElementNS("http://www.w3.org/2000/svg", "style");
  styleEl.textContent = `
    .hex-polygon { stroke: #334155; stroke-width: 1.25; }
    .hex-coord-label { font-family: monospace; font-size: 8.5px; fill: rgba(255,255,255,0.88); text-anchor: middle; }
    .hex-feature-badge { font-size: 12px; text-anchor: middle; }
    .hex-feature-name-label { font-family: sans-serif; font-size: 8px; font-weight: 700; fill: #f8fafc; text-anchor: middle; }
    .hex-region-label { font-family: sans-serif; font-weight: 800; text-anchor: middle; }
  `;
  offscreenSvg.insertBefore(styleEl, offscreenSvg.firstChild);

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(offscreenSvg);
  const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = new Image();
    img.decoding = "async";
    await new Promise((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Could not rasterize SVG map to PNG."));
      img.src = svgUrl;
    });

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(svgWidth * scale));
    canvas.height = Math.max(1, Math.round(svgHeight * scale));
    const ctx = canvas.getContext("2d");
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, svgWidth, svgHeight);

    const pngBlob = await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Canvas PNG encoding failed."));
      }, "image/png");
    });

    const pngUrl = URL.createObjectURL(pngBlob);
    const safeName = (store.map?.title || "mapageddon-map")
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .replace(/^-|-$/g, "") || "mapageddon-map";

    const a = document.createElement("a");
    a.href = pngUrl;
    a.download = `${safeName}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(pngUrl), 1500);
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
