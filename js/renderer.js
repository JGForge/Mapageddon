/**
 * SVG Renderer for Odd-Q Hex Maps in Mapageddon GxG v3.2.1.
 * Supports independent regionHighlights and regionLabels overlays.
 */

import { getTerrainPreset, getFeaturePreset, CORE_PRESET_PACK } from "./presets.js";
import { getHexCenter, getFlatHexPoints } from "./map.js";
import { getDefaultViewOverlays } from "./overlays.js";

const SVG_NS = "http://www.w3.org/2000/svg";

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

function hexToRgba(hexColor, alpha = 0.28) {
  if (!hexColor || typeof hexColor !== "string") return `rgba(79, 156, 249, ${alpha})`;
  const clean = hexColor.trim().replace("#", "");
  if (clean.length === 3) {
    const r = Number.parseInt(clean[0] + clean[0], 16);
    const g = Number.parseInt(clean[1] + clean[1], 16);
    const b = Number.parseInt(clean[2] + clean[2], 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  if (clean.length === 6) {
    const r = Number.parseInt(clean.slice(0, 2), 16);
    const g = Number.parseInt(clean.slice(2, 4), 16);
    const b = Number.parseInt(clean.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }
  return `rgba(79, 156, 249, ${alpha})`;
}

export class HexSvgRenderer {
  constructor(svgElement, callbacks = {}) {
    this.svg = svgElement;
    this.callbacks = callbacks;
    this.hexRadius = 24;
    this.padX = 40;
    this.padY = 40;
    this.initializedGridKey = null;
  }

  computeDimensions(width, height) {
    const horizStep = 1.5 * this.hexRadius;
    const vertStep = Math.sqrt(3) * this.hexRadius;
    const extraOddShift = width > 1 ? vertStep * 0.5 : 0;
    const svgWidth = Math.ceil(this.padX * 2 + this.hexRadius * 2 + Math.max(0, width - 1) * horizStep);
    const svgHeight = Math.ceil(this.padY * 2 + vertStep + Math.max(0, height - 1) * vertStep + extraOddShift);
    return { svgWidth, svgHeight };
  }

  buildSceneIntoSvg(
    targetSvg,
    mapDoc,
    presetPack = CORE_PRESET_PACK,
    selectedHexKey = null,
    overlays = getDefaultViewOverlays(),
    challengeOverlay = null
  ) {
    const width = mapDoc?.grid?.width || 17;
    const height = mapDoc?.grid?.height || 17;
    const { svgWidth, svgHeight } = this.computeDimensions(width, height);

    targetSvg.innerHTML = "";
    targetSvg.setAttribute("width", String(svgWidth));
    targetSvg.setAttribute("height", String(svgHeight));
    targetSvg.setAttribute("viewBox", `0 0 ${svgWidth} ${svgHeight}`);

    const bgRect = createSvgEl("rect", {
      x: 0,
      y: 0,
      width: svgWidth,
      height: svgHeight,
      fill: "#0d1014"
    });
    targetSvg.appendChild(bgRect);

    const regions = Array.isArray(mapDoc?.regions) ? mapDoc.regions : [];
    const regionMap = new Map(regions.map((r) => [r.id, r]));

    // Support both split flags (regionHighlights / regionLabels) and legacy territories fallback
    const legacyTerritories = Boolean(overlays?.territories);
    const showRegionHighlights =
      overlays?.regionHighlights !== undefined ? Boolean(overlays.regionHighlights) : legacyTerritories;
    const showRegionLabels =
      overlays?.regionLabels !== undefined ? Boolean(overlays.regionLabels) : legacyTerritories;
    const showCoords = Boolean(overlays?.coords);
    const showFeatures = Boolean(overlays?.features);
    const showFog = Boolean(overlays?.fog);

    const hexLayer = createSvgEl("g", { class: "hex-layer" });
    const territoryHighlightLayer = createSvgEl("g", { class: "territory-highlight-layer" });
    const featureLayer = createSvgEl("g", { class: "feature-layer" });
    const coordLayer = createSvgEl("g", { class: "coord-layer" });
    const regionLabelLayer = createSvgEl("g", { class: "region-label-layer" });
    const selectionLayer = createSvgEl("g", { class: "selection-layer" });

    const regionCentroids = new Map();

    for (let c = 0; c < width; c += 1) {
      for (let r = 0; r < height; r += 1) {
        const key = `${String(c).padStart(2, "0")},${String(r).padStart(2, "0")}`;
        const hex = mapDoc.hexes?.[key] || { key, c, r, terrain: "plains", features: [], state: { revealed: true } };
        const { x, y } = getHexCenter(c, r, this.hexRadius, this.padX, this.padY);
        const points = getFlatHexPoints(x, y, this.hexRadius - 0.5);

        const terrainPreset = getTerrainPreset(hex.terrain, presetPack);
        const fillColor = terrainPreset?.color || "#5c6b52";
        const isHidden = showFog && hex.state && hex.state.revealed === false;

        const cellGroup = createSvgEl("g", {
          class: `hex-cell${isHidden ? " is-hidden" : ""}`,
          "data-hex-key": key
        });

        const poly = createSvgEl("polygon", {
          points,
          fill: fillColor,
          class: "hex-polygon"
        });
        cellGroup.appendChild(poly);

        if (targetSvg === this.svg) {
          cellGroup.addEventListener("pointerdown", (e) => {
            if (typeof this.callbacks?.onHexPointerDown === "function") {
              this.callbacks.onHexPointerDown(key, e);
            }
          });
          cellGroup.addEventListener("pointerenter", (e) => {
            if (typeof this.callbacks?.onHexPointerEnter === "function") {
              this.callbacks.onHexPointerEnter(key, e);
            }
          });
        }

        hexLayer.appendChild(cellGroup);

        // Region Highlights & Centroid Accumulation
        const ctrlId = hex.state?.control;
        if (ctrlId && regionMap.has(ctrlId)) {
          const reg = regionMap.get(ctrlId);

          if (showRegionHighlights) {
            const regPoly = createSvgEl("polygon", {
              points,
              fill: hexToRgba(reg.color, 0.34),
              stroke: reg.color,
              "stroke-width": "1.5",
              "pointer-events": "none",
              class: `hex-territory-overlay${isHidden ? " is-hidden" : ""}`
            });
            territoryHighlightLayer.appendChild(regPoly);
          }

          if (showRegionLabels) {
            const acc = regionCentroids.get(ctrlId) || { sumX: 0, sumY: 0, count: 0, region: reg };
            acc.sumX += x;
            acc.sumY += y;
            acc.count += 1;
            regionCentroids.set(ctrlId, acc);
          }
        }

        // Features overlay
        if (showFeatures && Array.isArray(hex.features) && hex.features.length > 0) {
          const primaryFeat = hex.features[0];
          const preset = getFeaturePreset(primaryFeat.presetId, presetPack);
          const iconText = preset?.icon || "★";
          const iconEl = createSvgEl("text", {
            x,
            y: y + (showCoords ? -2 : 4),
            class: "hex-feature-badge"
          });
          iconEl.textContent = iconText;
          featureLayer.appendChild(iconEl);

          const labelName = primaryFeat.name || preset?.name || "";
          if (labelName) {
            const nameEl = createSvgEl("text", {
              x,
              y: y + (showCoords ? 8 : 15),
              class: "hex-feature-name-label"
            });
            nameEl.textContent = labelName.slice(0, 14);
            featureLayer.appendChild(nameEl);
          }
        }

        // Coordinates overlay
        if (showCoords) {
          const coordEl = createSvgEl("text", {
            x,
            y: y - this.hexRadius * 0.48,
            class: "hex-coord-label"
          });
          coordEl.textContent = key;
          coordLayer.appendChild(coordEl);
        }

        // Challenge Mode valid target & origin highlights
        if (challengeOverlay?.active) {
          if (challengeOverlay.originHexKey === key) {
            const originRing = createSvgEl("polygon", {
              points: getFlatHexPoints(x, y, this.hexRadius - 2),
              fill: "rgba(59, 130, 246, 0.25)",
              stroke: "#60a5fa",
              "stroke-width": "2.5",
              "pointer-events": "none"
            });
            selectionLayer.appendChild(originRing);
          } else if (Array.isArray(challengeOverlay.validTargetKeys) && challengeOverlay.validTargetKeys.includes(key)) {
            const isTowerTarget = Boolean(challengeOverlay.launchTowerActive);
            const targetRing = createSvgEl("polygon", {
              points: getFlatHexPoints(x, y, this.hexRadius - 2),
              fill: isTowerTarget ? "rgba(245, 158, 11, 0.24)" : "rgba(239, 68, 68, 0.22)",
              stroke: isTowerTarget ? "#fbbf24" : "#f87171",
              "stroke-width": "2.2",
              "stroke-dasharray": isTowerTarget ? "4 2" : "none",
              "pointer-events": "none"
            });
            selectionLayer.appendChild(targetRing);
          }
        }

        // Selection outline
        if (selectedHexKey && selectedHexKey === key) {
          const selPoly = createSvgEl("polygon", {
            points: getFlatHexPoints(x, y, this.hexRadius - 1.5),
            class: "hex-selection-outline"
          });
          selectionLayer.appendChild(selPoly);
        }
      }
    }

    // Region Labels overlay (drawn above features/coords so labels stay readable)
    if (showRegionLabels) {
      for (const acc of regionCentroids.values()) {
        if (acc.count === 0) continue;
        const cx = acc.sumX / acc.count;
        const cy = acc.sumY / acc.count;
        const label = createSvgEl("text", {
          x: cx.toFixed(1),
          y: cy.toFixed(1),
          fill: acc.region.color || "#ffffff",
          "font-size": "13px",
          class: "hex-region-label"
        });
        label.textContent = acc.region.name;
        regionLabelLayer.appendChild(label);
      }
    }

    targetSvg.append(
      hexLayer,
      territoryHighlightLayer,
      featureLayer,
      coordLayer,
      regionLabelLayer,
      selectionLayer
    );
    return { svgWidth, svgHeight };
  }

  render(
    mapDoc,
    presetPack = CORE_PRESET_PACK,
    selectedHexKey = null,
    overlays = getDefaultViewOverlays(),
    challengeOverlay = null
  ) {
    const width = mapDoc?.grid?.width || 17;
    const height = mapDoc?.grid?.height || 17;
    this.initializedGridKey = `${width}x${height}`;
    this.buildSceneIntoSvg(this.svg, mapDoc, presetPack, selectedHexKey, overlays, challengeOverlay);
  }
}
