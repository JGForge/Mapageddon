/**
 * Layered SVG renderer for Odd-Q vertical flat-top hex grids of arbitrary (width × height) size.
 * Renders polygons in lower layers and all labels/icons/region titles in dedicated top layers
 * so labels are NEVER underlaid behind adjacent hexes or selection strokes.
 */

import { getTerrainPreset, getFeaturePreset, resolveRegionStyle } from "./presets.js";
import { toHexKey, getOddQNeighbors } from "./map.js";

const SVG_NS = "http://www.w3.org/2000/svg";

const HEX_RADIUS = 24;
const HEX_WIDTH = HEX_RADIUS * 2;
const HEX_HEIGHT = Math.sqrt(3) * HEX_RADIUS;
const COL_STEP = HEX_RADIUS * 1.5;
const ROW_STEP = HEX_HEIGHT;
const PADDING = 20;

function getHexCenter(c, r) {
  const cx = PADDING + HEX_RADIUS + c * COL_STEP;
  const oddOffset = (c & 1) === 1 ? HEX_HEIGHT / 2 : 0;
  const cy = PADDING + HEX_HEIGHT / 2 + r * ROW_STEP + oddOffset;
  return { cx, cy };
}

function getFlatTopPolygonPoints(cx, cy, radius = HEX_RADIUS) {
  const points = [];
  for (let i = 0; i < 6; i++) {
    const angleRad = (Math.PI / 180) * (60 * i);
    const px = cx + radius * Math.cos(angleRad);
    const py = cy + radius * Math.sin(angleRad);
    points.push(`${px.toFixed(2)},${py.toFixed(2)}`);
  }
  return points.join(" ");
}

/**
 * Computes connected-component centroids for each painted region so the region's
 * title is centered cleanly over its highlighted hex cluster (similar to Hexer).
 */
function computeRegionLabelPlacements(mapDoc, regions) {
  const { width, height } = mapDoc.grid;
  const visited = new Set();
  const placements = [];

  for (let c = 0; c < width; c++) {
    for (let r = 0; r < height; r++) {
      const startKey = toHexKey(c, r);
      if (visited.has(startKey)) continue;

      const startHex = mapDoc.hexes[startKey];
      const controlId = startHex?.state?.control;
      if (!controlId) continue;

      const style = resolveRegionStyle(controlId, regions);
      if (!style) continue;

      // BFS to group contiguous hexes belonging to the same region
      const queue = [startHex];
      const cluster = [];
      visited.add(startKey);

      while (queue.length > 0) {
        const curr = queue.shift();
        cluster.push(curr);

        for (const nb of getOddQNeighbors(curr.c, curr.r, width, height)) {
          if (visited.has(nb.key)) continue;
          const nbHex = mapDoc.hexes[nb.key];
          if (nbHex?.state?.control === controlId) {
            visited.add(nb.key);
            queue.push(nbHex);
          }
        }
      }

      if (cluster.length === 0) continue;

      let sumX = 0;
      let sumY = 0;
      for (const h of cluster) {
        const { cx, cy } = getHexCenter(h.c, h.r);
        sumX += cx;
        sumY += cy;
      }
      const avgX = sumX / cluster.length;
      const avgY = sumY / cluster.length;

      // Snap near the cluster hex closest to the geometric centroid so the label sits cleanly on the territory
      let bestHex = cluster[0];
      let bestDist = Infinity;
      for (const h of cluster) {
        const { cx, cy } = getHexCenter(h.c, h.r);
        const d = (cx - avgX) ** 2 + (cy - avgY) ** 2;
        if (d < bestDist) {
          bestDist = d;
          bestHex = h;
        }
      }

      const bestCenter = getHexCenter(bestHex.c, bestHex.r);
      const labelX = avgX * 0.65 + bestCenter.cx * 0.35;
      const labelY = avgY * 0.65 + bestCenter.cy * 0.35;

      placements.push({
        name: style.name,
        color: style.color,
        x: labelX,
        y: labelY,
        size: cluster.length
      });
    }
  }

  return placements;
}

export class HexSvgRenderer {
  constructor(svgElement, handlers = {}) {
    this.svg = svgElement;
    if (typeof handlers === "function") {
      this.handlers = { onHexClick: handlers };
    } else {
      this.handlers = handlers || {};
    }
    this.cellElements = new Map();
    this.layers = {};
    this.initializedGridKey = "";
  }

  render(mapDoc, presetPack, selectedHexKey, overlays = {}) {
    const { width, height } = mapDoc.grid;
    const gridSignature = `${width}x${height}`;

    if (this.initializedGridKey !== gridSignature) {
      this.#buildGrid(width, height);
      this.initializedGridKey = gridSignature;
    }

    const showCoordinates = overlays.coordinates !== false;
    const showFeatureLabels = Boolean(overlays.featureLabels);
    const showTerritories = Boolean(overlays.territories);
    const showRegionLabels = overlays.regionLabels !== false;
    const showContested = Boolean(overlays.contested);
    const regions = mapDoc.metadata?.regions || [];

    this.layers.coordinates.style.display = showCoordinates ? "" : "none";
    this.layers.featureLabels.style.display = showFeatureLabels ? "" : "none";
    this.layers.territories.style.display = showTerritories ? "" : "none";
    this.layers.regionLabels.style.display = showRegionLabels ? "" : "none";
    this.layers.contested.style.display = showContested ? "" : "none";

    // Clear selection & region label layers before redrawing
    this.layers.selection.innerHTML = "";
    this.layers.regionLabels.innerHTML = "";

    for (let c = 0; c < width; c++) {
      for (let r = 0; r < height; r++) {
        const key = toHexKey(c, r);
        const hex = mapDoc.hexes[key];
        const entry = this.cellElements.get(key);
        if (!hex || !entry) continue;

        const terrain = getTerrainPreset(hex.terrain, presetPack);
        entry.polygon.setAttribute("fill", terrain.color);

        const isHidden = Boolean(hex.state && hex.state.revealed === false);
        entry.group.classList.toggle("is-hidden", isHidden);
        entry.territoryPolygon.classList.toggle("is-hidden", isHidden);

        // Territory / Region overlay polygon
        const controlStyle = showTerritories ? resolveRegionStyle(hex.state?.control, regions) : null;
        if (controlStyle) {
          entry.territoryPolygon.setAttribute("fill", controlStyle.fill);
          entry.territoryPolygon.setAttribute("stroke", controlStyle.color);
          entry.territoryPolygon.style.display = "";
        } else {
          entry.territoryPolygon.style.display = "none";
        }

        // Contested sector ring overlay
        if (showContested && hex.state?.contested) {
          entry.contestedRing.style.display = "";
        } else {
          entry.contestedRing.style.display = "none";
        }

        // Coordinates text (in top #layer-coordinates)
        entry.coordText.style.display = showCoordinates ? "" : "none";

        // Feature icon & label (in top #layer-features and #layer-feature-labels)
        const hasFeatures = Array.isArray(hex.features) && hex.features.length > 0;
        if (hasFeatures) {
          const topFeature = hex.features[0];
          const fPreset = getFeaturePreset(topFeature.presetId, presetPack);
          const badge = fPreset ? fPreset.icon : "★";
          entry.featureText.textContent =
            hex.features.length > 1 ? `${badge}+${hex.features.length - 1}` : badge;
          entry.featureText.style.display = "";

          const labelNames = hex.features
            .map((feat) => {
              const p = getFeaturePreset(feat.presetId, presetPack);
              return feat.name || (p ? p.name : feat.presetId);
            })
            .filter(Boolean);

          entry.featureLabelText.textContent = labelNames.join(" • ");
          entry.featureLabelText.style.display = showFeatureLabels ? "" : "none";
        } else {
          entry.featureText.textContent = "";
          entry.featureText.style.display = "none";
          entry.featureLabelText.textContent = "";
          entry.featureLabelText.style.display = "none";
        }

        // Keep coordinate text and feature label cleanly separated when both are active
        if (hasFeatures && showFeatureLabels && showCoordinates) {
          entry.coordText.setAttribute("y", (entry.cy - 11.5).toFixed(1));
        } else {
          entry.coordText.setAttribute("y", (entry.cy + 13).toFixed(1));
        }

        // Selection ring rendered in dedicated selection layer above polygons & below text overlays
        if (key === selectedHexKey) {
          entry.group.classList.add("is-selected");
          const selPoly = document.createElementNS(SVG_NS, "polygon");
          selPoly.classList.add("hex-selection-outline");
          selPoly.setAttribute("points", getFlatTopPolygonPoints(entry.cx, entry.cy, HEX_RADIUS - 0.6));
          this.layers.selection.appendChild(selPoly);
        } else {
          entry.group.classList.remove("is-selected");
        }
      }
    }

    // Centered Region Labels in top #layer-region-labels (independent toggle for view & PNG export)
    if (showRegionLabels) {
      const placements = computeRegionLabelPlacements(mapDoc, regions);
      for (const item of placements) {
        const textEl = document.createElementNS(SVG_NS, "text");
        textEl.classList.add("hex-region-label");
        textEl.setAttribute("x", item.x.toFixed(1));
        textEl.setAttribute("y", (item.y + 3).toFixed(1));
        textEl.setAttribute("fill", item.color);
        const fontSize = item.size >= 14 ? 13 : item.size >= 5 ? 11.5 : 10;
        textEl.style.fontSize = `${fontSize}px`;
        textEl.textContent = item.name;
        this.layers.regionLabels.appendChild(textEl);
      }
    }
  }

  #buildGrid(width, height) {
    this.svg.innerHTML = "";
    this.cellElements.clear();

    const colSpan = Math.max(0, width - 1);
    const totalWidth = PADDING * 2 + HEX_WIDTH + colSpan * COL_STEP;
    const oddColExtraHeight = width > 1 ? HEX_HEIGHT / 2 : 0;
    const totalHeight = PADDING * 2 + height * ROW_STEP + oddColExtraHeight;

    this.svg.setAttribute("viewBox", `0 0 ${totalWidth.toFixed(1)} ${totalHeight.toFixed(1)}`);
    this.svg.setAttribute("width", String(Math.ceil(totalWidth)));
    this.svg.setAttribute("height", String(Math.ceil(totalHeight)));

    // Strict z-order: hexes -> territory highlights -> contested rings -> selection outline -> feature icons -> feature labels -> region labels -> coordinates
    const layerNames = [
      "hexes",
      "territories",
      "contested",
      "selection",
      "features",
      "featureLabels",
      "regionLabels",
      "coordinates"
    ];

    this.layers = {};
    for (const name of layerNames) {
      const g = document.createElementNS(SVG_NS, "g");
      g.id = `layer-${name}`;
      if (name !== "hexes") {
        g.style.pointerEvents = "none";
      }
      this.svg.appendChild(g);
      this.layers[name] = g;
    }

    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        const key = toHexKey(c, r);
        const { cx, cy } = getHexCenter(c, r);

        const group = document.createElementNS(SVG_NS, "g");
        group.classList.add("hex-cell");
        group.dataset.hexKey = key;

        const polygon = document.createElementNS(SVG_NS, "polygon");
        polygon.classList.add("hex-polygon");
        polygon.setAttribute("points", getFlatTopPolygonPoints(cx, cy));
        group.appendChild(polygon);

        const territoryPolygon = document.createElementNS(SVG_NS, "polygon");
        territoryPolygon.classList.add("hex-territory-overlay");
        territoryPolygon.setAttribute("points", getFlatTopPolygonPoints(cx, cy, HEX_RADIUS - 1.5));
        territoryPolygon.setAttribute("stroke-width", "2");
        territoryPolygon.style.display = "none";

        const contestedRing = document.createElementNS(SVG_NS, "circle");
        contestedRing.classList.add("hex-contested-ring");
        contestedRing.setAttribute("cx", cx.toFixed(1));
        contestedRing.setAttribute("cy", cy.toFixed(1));
        contestedRing.setAttribute("r", (HEX_RADIUS * 0.58).toFixed(1));
        contestedRing.setAttribute("fill", "none");
        contestedRing.setAttribute("stroke", "#facc15");
        contestedRing.setAttribute("stroke-width", "1.4");
        contestedRing.setAttribute("stroke-dasharray", "3 2");
        contestedRing.style.display = "none";

        const featureText = document.createElementNS(SVG_NS, "text");
        featureText.classList.add("hex-feature-badge");
        featureText.setAttribute("x", cx.toFixed(1));
        featureText.setAttribute("y", (cy + 1).toFixed(1));
        featureText.style.display = "none";

        const featureLabelText = document.createElementNS(SVG_NS, "text");
        featureLabelText.classList.add("hex-feature-name-label");
        featureLabelText.setAttribute("x", cx.toFixed(1));
        featureLabelText.setAttribute("y", (cy + 15).toFixed(1));
        featureLabelText.style.display = "none";

        const coordText = document.createElementNS(SVG_NS, "text");
        coordText.classList.add("hex-coord-label");
        coordText.setAttribute("x", cx.toFixed(1));
        coordText.setAttribute("y", (cy + 13).toFixed(1));
        coordText.textContent = key;

        group.addEventListener("pointerdown", (e) => {
          if (this.handlers.onHexPointerDown) {
            this.handlers.onHexPointerDown(key, e);
          }
        });

        group.addEventListener("pointerenter", (e) => {
          if (this.handlers.onHexPointerEnter) {
            this.handlers.onHexPointerEnter(key, e);
          }
        });

        group.addEventListener("click", (e) => {
          if (this.handlers.onHexClick) {
            this.handlers.onHexClick(key, e);
          }
        });

        this.layers.hexes.appendChild(group);
        this.layers.territories.appendChild(territoryPolygon);
        this.layers.contested.appendChild(contestedRing);
        this.layers.features.appendChild(featureText);
        this.layers.featureLabels.appendChild(featureLabelText);
        this.layers.coordinates.appendChild(coordText);

        this.cellElements.set(key, {
          group,
          polygon,
          territoryPolygon,
          contestedRing,
          coordText,
          featureText,
          featureLabelText,
          cx,
          cy
        });
      }
    }
  }
}
