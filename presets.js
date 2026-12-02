/**
 * Core terrain and feature presets for Mapageddon GxG v2.4.
 */

export const CORE_PRESET_PACK = {
  id: "core_v1",
  name: "Mapageddon Core Presets",
  version: "1.0.0",
  terrains: [
    {
      id: "empty",
      name: "Blank / Unassigned",
      color: "#1e242c",
      movementCost: 1,
      tags: ["default"],
      category: "terrain"
    },
    {
      id: "ash_wastes",
      name: "Ash Wastes",
      color: "#6b645c",
      movementCost: 1,
      tags: ["open"],
      category: "terrain"
    },
    {
      id: "volcanic_scrub",
      name: "Volcanic Scrub",
      color: "#7c3f2c",
      movementCost: 2,
      tags: ["rough"],
      category: "terrain"
    },
    {
      id: "mire_scrub",
      name: "Mire Scrub",
      color: "#3d5a45",
      movementCost: 2,
      tags: ["rough", "wet"],
      category: "terrain"
    },
    {
      id: "industrial",
      name: "Industrial Sector",
      color: "#4b5563",
      movementCost: 1,
      tags: ["urban", "cover"],
      category: "terrain"
    },
    {
      id: "water",
      name: "Deep Water",
      color: "#1d4ed8",
      movementCost: null,
      tags: ["impassable", "aquatic"],
      category: "terrain"
    },
    {
      id: "barrier",
      name: "Impassable Barrier",
      color: "#111317",
      movementCost: null,
      tags: ["impassable", "border"],
      category: "terrain"
    }
  ],
  features: [
    {
      id: "hive",
      name: "Hive City",
      icon: "🏙️",
      category: "landmark"
    },
    {
      id: "munitorium",
      name: "Munitorium Depot",
      icon: "📦",
      category: "feature"
    },
    {
      id: "comms_center",
      name: "Comms Center",
      icon: "📡",
      category: "feature"
    },
    {
      id: "launch_tower",
      name: "Launch Tower",
      icon: "🚀",
      category: "landmark"
    },
    {
      id: "objective",
      name: "Strategic Objective",
      icon: "🚩",
      category: "prop"
    }
  ]
};

export const DEFAULT_REGIONS = [
  { id: "gatebreakers", name: "Gatebreakers", color: "#4b9e5f" },
  { id: "marauders", name: "Marauders", color: "#d4a738" },
  { id: "desecrators", name: "Desecrators", color: "#d9534f" }
];

export function hexColorToRgba(hexColor, alpha = 0.28) {
  if (!hexColor || typeof hexColor !== "string") {
    return "rgba(79, 156, 249, " + alpha + ")";
  }
  const clean = hexColor.replace("#", "").trim();
  if (clean.length === 3) {
    const r = Number.parseInt(clean[0] + clean[0], 16);
    const g = Number.parseInt(clean[1] + clean[1], 16);
    const b = Number.parseInt(clean[2] + clean[2], 16);
    return "rgba(" + r + ", " + g + ", " + b + ", " + alpha + ")";
  }
  if (clean.length === 6) {
    const r = Number.parseInt(clean.slice(0, 2), 16);
    const g = Number.parseInt(clean.slice(2, 4), 16);
    const b = Number.parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return "rgba(" + r + ", " + g + ", " + b + ", " + alpha + ")";
    }
  }
  return "rgba(79, 156, 249, " + alpha + ")";
}

export function resolveRegionStyle(controlId, regions = []) {
  if (!controlId) return null;
  const normalized = String(controlId).trim();
  if (!normalized) return null;

  const lower = normalized.toLowerCase();
  const found = (Array.isArray(regions) ? regions : []).find(
    (reg) => reg.id.toLowerCase() === lower || reg.name.toLowerCase() === lower
  );
  if (found) {
    return {
      id: found.id,
      name: found.name,
      color: found.color,
      fill: hexColorToRgba(found.color, 0.28)
    };
  }

  let hash = 0;
  for (let i = 0; i < lower.length; i++) {
    hash = (hash * 31 + lower.charCodeAt(i)) >>> 0;
  }
  const hue = hash % 360;
  return {
    id: normalized,
    name: normalized,
    color: "hsl(" + hue + ", 78%, 58%)",
    fill: "hsla(" + hue + ", 78%, 52%, 0.26)"
  };
}

export function getTerrainPreset(terrainId, pack = CORE_PRESET_PACK) {
  return (
    pack.terrains.find((t) => t.id === terrainId) ||
    pack.terrains[0]
  );
}

export function getFeaturePreset(featurePresetId, pack = CORE_PRESET_PACK) {
  return pack.features.find((f) => f.id === featurePresetId) || null;
}
