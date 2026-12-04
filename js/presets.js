/**
 * Preset definitions for terrains and features in Mapageddon GxG v3.2.
 * Exports CORE_PRESET_PACK (plus DEFAULT_PRESET_PACK alias for backwards compatibility)
 * and lookup helpers.
 */

export const CORE_PRESET_PACK = {
  id: "armageddon_core_v1",
  name: "Armageddon Core Presets",
  terrains: [
    { id: "plains", name: "Ash Wastes / Plains", color: "#5c6b52", movementCost: 1 },
    { id: "ruins", name: "Ruined Sector", color: "#6b7280", movementCost: 2 },
    { id: "forest", name: "Pyroclast Woods", color: "#2f6f4e", movementCost: 2 },
    { id: "mountains", name: "Slag Crags", color: "#785549", movementCost: null },
    { id: "water", name: "Toxic Sump / Sea", color: "#2563eb", movementCost: null },
    { id: "desert", name: "Searing Dunes", color: "#b48a4a", movementCost: 1 }
  ],
  features: [
    { id: "hive", name: "Hive City", icon: "🏙️", category: "Stronghold" },
    { id: "fortress", name: "Bastion / Fortress", icon: "🏰", category: "Fortification" },
    { id: "munitorium", name: "Munitorium Depot", icon: "⚙️", category: "Supply" },
    { id: "comms", name: "Comms Relay", icon: "📡", category: "Objective" },
    { id: "launch_tower", name: "Launch Tower", icon: "🚀", category: "Strategic" },
    { id: "outpost", name: "Recon Outpost", icon: "🚩", category: "Outpost" }
  ]
};

export const DEFAULT_PRESET_PACK = CORE_PRESET_PACK;

export function getTerrainPreset(terrainId, pack = CORE_PRESET_PACK) {
  const terrains = pack?.terrains || CORE_PRESET_PACK.terrains;
  return terrains.find((t) => t.id === terrainId) || terrains[0] || null;
}

export function getFeaturePreset(featurePresetId, pack = CORE_PRESET_PACK) {
  const features = pack?.features || CORE_PRESET_PACK.features;
  return features.find((f) => f.id === featurePresetId) || null;
}
