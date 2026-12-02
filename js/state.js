/**
 * Lightweight client-side application state store with regions support & localStorage persistence.
 */

import {
  createBlankMap,
  resizeMapDocument,
  MIN_GRID_SIZE,
  MAX_GRID_SIZE
} from "./map.js";
import { CORE_PRESET_PACK, DEFAULT_REGIONS, getFeaturePreset } from "./presets.js";
import { getDefaultViewOverlays } from "./overlays.js";

const STORAGE_KEY = "mapageddon_gxg_v2_autosave";
const OVERLAYS_STORAGE_KEY = "mapageddon_gxg_v2_4_overlays";

/**
 * @typedef {"select" | "paint" | "feature" | "region"} InteractionMode
 */

export class EditorStore {
  constructor() {
    this.listeners = new Set();
    this.presetPack = CORE_PRESET_PACK;
    this.mode = /** @type {InteractionMode} */ ("select");
    this.activeTerrainId = "ash_wastes";
    this.activeFeaturePresetId = "hive";
    this.selectedHexKey = /** @type {string|null} */ ("00,00");
    this.user = null;
    this.userProfile = null;
    this.campaigns = [];
    this.activeCampaign = null;
    this.campaignMembers = [];
    this.isSavingCloud = false;
    this.hasUnsavedCloudChanges = false;
    this.overlays = this.#loadInitialOverlays();
    this.map = this.#loadInitialMap();
    this.#ensureRegionsInitialized();
    this.activeRegionId = this.getRegions()[0]?.id || "";
  }

  #loadInitialOverlays() {
    const defaults = getDefaultViewOverlays();
    try {
      const raw = localStorage.getItem(OVERLAYS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          return { ...defaults, ...parsed };
        }
      }
    } catch (err) {
      console.warn("Could not restore overlay preferences:", err);
    }
    return defaults;
  }

  #loadInitialMap() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (
          parsed &&
          parsed.schemaVersion === 1 &&
          parsed.grid &&
          Number.isInteger(parsed.grid.width) &&
          Number.isInteger(parsed.grid.height) &&
          parsed.hexes
        ) {
          return parsed;
        }
      }
    } catch (err) {
      console.warn("Could not restore autosaved map from localStorage:", err);
    }
    return createBlankMap(undefined, undefined, undefined, DEFAULT_REGIONS);
  }

  #ensureRegionsInitialized() {
    if (!this.map.metadata || typeof this.map.metadata !== "object") {
      this.map.metadata = {};
    }
    if (!Array.isArray(this.map.metadata.regions)) {
      this.map.metadata.regions = DEFAULT_REGIONS.map((r) => ({ ...r }));
    }

    // Sync any control IDs present on hexes that aren't yet in metadata.regions
    const knownIds = new Set(this.map.metadata.regions.map((r) => r.id));
    for (const hex of Object.values(this.map.hexes)) {
      const ctrl = hex.state?.control;
      if (ctrl && !knownIds.has(ctrl)) {
        knownIds.add(ctrl);
        this.map.metadata.regions.push({
          id: ctrl,
          name: ctrl.charAt(0).toUpperCase() + ctrl.slice(1),
          color: "#4f9cf9"
        });
      }
    }
  }

  #persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.map));
      localStorage.setItem(OVERLAYS_STORAGE_KEY, JSON.stringify(this.overlays));
    } catch (err) {
      console.warn("Could not persist map to localStorage:", err);
    }
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    this.#persist();
    for (const listener of this.listeners) {
      listener(this);
    }
  }

  getRegions() {
    this.#ensureRegionsInitialized();
    return this.map.metadata.regions;
  }

  setActiveRegion(regionId) {
    this.activeRegionId = regionId || "";
    this.notify();
  }

  createRegion(name, color = "#4f9cf9") {
    if (this.activeCampaign) this.hasUnsavedCloudChanges = true;
    const trimmed = String(name || "").trim();
    if (!trimmed) {
      throw new Error("Enter a region name first.");
    }
    const baseSlug = trimmed
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || "region";

    const regions = this.getRegions();
    let id = baseSlug;
    let suffix = 2;
    while (regions.some((r) => r.id === id)) {
      id = `${baseSlug}_${suffix++}`;
    }

    const newRegion = { id, name: trimmed, color: color || "#4f9cf9" };
    regions.push(newRegion);
    this.activeRegionId = id;
    this.map.updatedAt = new Date().toISOString();
    this.notify();
    return newRegion;
  }

  updateRegion(regionId, { name, color }) {
    if (this.activeCampaign) this.hasUnsavedCloudChanges = true;
    const regions = this.getRegions();
    const target = regions.find((r) => r.id === regionId);
    if (!target) return;
    if (typeof name === "string" && name.trim()) {
      target.name = name.trim();
    }
    if (typeof color === "string" && color.trim()) {
      target.color = color.trim();
    }
    this.map.updatedAt = new Date().toISOString();
    this.notify();
  }

  deleteRegion(regionId) {
    if (this.activeCampaign) this.hasUnsavedCloudChanges = true;
    const regions = this.getRegions();
    this.map.metadata.regions = regions.filter((r) => r.id !== regionId);
    for (const hex of Object.values(this.map.hexes)) {
      if (hex.state?.control === regionId) {
        hex.state.control = null;
      }
    }
    if (this.activeRegionId === regionId) {
      this.activeRegionId = this.map.metadata.regions[0]?.id || "";
    }
    this.map.updatedAt = new Date().toISOString();
    this.notify();
  }

  setOverlayEnabled(overlayId, enabled) {
    this.overlays = {
      ...this.overlays,
      [overlayId]: Boolean(enabled)
    };
    this.notify();
  }

  setOverlays(nextOverlays) {
    this.overlays = {
      ...this.overlays,
      ...nextOverlays
    };
    this.notify();
  }

  setMode(mode) {
    if (mode !== "select" && mode !== "paint" && mode !== "feature" && mode !== "region") return;
    this.mode = mode;
    this.notify();
  }

  setActiveTerrain(terrainId) {
    this.activeTerrainId = terrainId;
    this.notify();
  }

  setActiveFeature(featurePresetId) {
    this.activeFeaturePresetId = featurePresetId;
    this.notify();
  }

  selectHex(hexKey) {
    if (hexKey !== null && !this.map.hexes[hexKey]) return;
    this.selectedHexKey = hexKey;
    this.notify();
  }

  setMapTitle(title) {
    if (this.activeCampaign) this.hasUnsavedCloudChanges = true;
    this.map.title = title;
    this.map.updatedAt = new Date().toISOString();
    this.notify();
  }

  setHexTerrain(hexKey, terrainId) {
    if (this.activeCampaign) this.hasUnsavedCloudChanges = true;
    const hex = this.map.hexes[hexKey];
    if (!hex) return;
    hex.terrain = terrainId;
    this.map.updatedAt = new Date().toISOString();
    this.notify();
  }

  addHexFeature(hexKey, featurePresetId) {
    if (this.activeCampaign) this.hasUnsavedCloudChanges = true;
    const hex = this.map.hexes[hexKey];
    const preset = getFeaturePreset(featurePresetId, this.presetPack);
    if (!hex || !preset) return;

    const newFeature = {
      id: `feat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      presetId: preset.id,
      name: preset.name,
      owner: null,
      data: {}
    };

    hex.features.push(newFeature);
    this.map.updatedAt = new Date().toISOString();
    this.notify();
  }

  renameHexFeature(hexKey, featureId, nextName) {
    if (this.activeCampaign) this.hasUnsavedCloudChanges = true;
    const hex = this.map.hexes[hexKey];
    if (!hex) return;
    const feat = hex.features.find((f) => f.id === featureId);
    if (!feat) return;
    feat.name = nextName;
    this.map.updatedAt = new Date().toISOString();
    this.notify();
  }

  removeHexFeature(hexKey, featureId) {
    if (this.activeCampaign) this.hasUnsavedCloudChanges = true;
    const hex = this.map.hexes[hexKey];
    if (!hex) return;
    hex.features = hex.features.filter((f) => f.id !== featureId);
    this.map.updatedAt = new Date().toISOString();
    this.notify();
  }

  toggleHexRevealed(hexKey) {
    if (this.activeCampaign) this.hasUnsavedCloudChanges = true;
    const hex = this.map.hexes[hexKey];
    if (!hex) return;
    hex.state.revealed = !hex.state.revealed;
    this.map.updatedAt = new Date().toISOString();
    this.notify();
  }

  toggleHexContested(hexKey) {
    if (this.activeCampaign) this.hasUnsavedCloudChanges = true;
    const hex = this.map.hexes[hexKey];
    if (!hex) return;
    hex.state.contested = !hex.state.contested;
    this.map.updatedAt = new Date().toISOString();
    this.notify();
  }

  setHexControl(hexKey, controlValue) {
    if (this.activeCampaign) this.hasUnsavedCloudChanges = true;
    const hex = this.map.hexes[hexKey];
    if (!hex) return;
    hex.state.control = controlValue ? String(controlValue) : null;
    this.map.updatedAt = new Date().toISOString();
    this.notify();
  }

  setAllFogRevealed(revealed) {
    if (this.activeCampaign) this.hasUnsavedCloudChanges = true;
    for (const hex of Object.values(this.map.hexes)) {
      hex.state.revealed = Boolean(revealed);
    }
    this.map.updatedAt = new Date().toISOString();
    this.notify();
  }

  updateHexNotes(hexKey, { gmNotes, playerNotes }) {
    if (this.activeCampaign) this.hasUnsavedCloudChanges = true;
    const hex = this.map.hexes[hexKey];
    if (!hex) return;
    if (typeof gmNotes === "string") {
      hex.state.gmNotes = gmNotes;
    }
    if (typeof playerNotes === "string") {
      hex.state.playerNotes = playerNotes;
    }
    this.map.updatedAt = new Date().toISOString();
    this.notify();
  }

  resizeGrid(newWidth, newHeight) {
    if (this.activeCampaign) this.hasUnsavedCloudChanges = true;
    const w = Number.parseInt(newWidth, 10);
    const h = Number.parseInt(newHeight, 10);
    if (
      !Number.isInteger(w) ||
      !Number.isInteger(h) ||
      w < MIN_GRID_SIZE ||
      w > MAX_GRID_SIZE ||
      h < MIN_GRID_SIZE ||
      h > MAX_GRID_SIZE
    ) {
      throw new Error(`Grid dimensions must be whole numbers between ${MIN_GRID_SIZE} and ${MAX_GRID_SIZE}.`);
    }

    this.map = resizeMapDocument(this.map, w, h);
    if (this.selectedHexKey && !this.map.hexes[this.selectedHexKey]) {
      this.selectedHexKey = this.map.hexes["00,00"] ? "00,00" : null;
    }
    this.notify();
  }


  setAuthSession(user, profile) {
    this.user = user || null;
    this.userProfile = profile || null;
    if (!user) {
      this.campaigns = [];
      this.activeCampaign = null;
      this.campaignMembers = [];
      this.hasUnsavedCloudChanges = false;
    }
    this.notify();
  }

  setCampaignList(campaigns) {
    this.campaigns = Array.isArray(campaigns) ? campaigns : [];
    this.notify();
  }

  setActiveCampaign(campaignRow, members = [], normalizedMapDoc = null) {
    this.activeCampaign = campaignRow || null;
    this.campaignMembers = Array.isArray(members) ? members : [];
    this.hasUnsavedCloudChanges = false;
    if (normalizedMapDoc) {
      this.map = normalizedMapDoc;
      this.#ensureRegionsInitialized();
      if (!this.activeRegionId || !this.getRegions().some((r) => r.id === this.activeRegionId)) {
        this.activeRegionId = this.getRegions()[0]?.id || "";
      }
      if (this.selectedHexKey && !this.map.hexes[this.selectedHexKey]) {
        this.selectedHexKey = this.map.hexes["00,00"] ? "00,00" : null;
      }
    }
    this.notify();
  }

  getActiveRole() {
    if (!this.activeCampaign || !this.user) return "local";
    if (this.activeCampaign.owner_id === this.user.id) return "organizer";
    const mem = this.campaignMembers.find((m) => m.user_id === this.user.id);
    return mem?.role || "player";
  }

  canEditMap() {
    const role = this.getActiveRole();
    return role === "local" || role === "organizer";
  }

  replaceMap(newMap) {
    this.map = newMap;
    if (this.activeCampaign) this.hasUnsavedCloudChanges = true;
    this.#ensureRegionsInitialized();
    if (!this.activeRegionId || !this.getRegions().some((r) => r.id === this.activeRegionId)) {
      this.activeRegionId = this.getRegions()[0]?.id || "";
    }
    this.selectedHexKey = newMap.hexes["00,00"] ? "00,00" : null;
    this.notify();
  }

  resetToBlankMap() {
    this.replaceMap(createBlankMap(undefined, undefined, undefined, DEFAULT_REGIONS));
  }
}
