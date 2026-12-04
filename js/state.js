/**
 * Reactive state store for Mapageddon GxG v3.2.
 * Holds the current MapDocument, active preset pack, editor mode,
 * selected hex, Discord auth session, hosted campaign state, role mappings, and challenges.
 */

import * as presetsModule from "./presets.js";
import { getFeaturePreset } from "./presets.js";
import { createBlankMap, resizeMapGrid, validateHexKey } from "./map.js";
import { getDefaultViewOverlays, OVERLAY_REGISTRY } from "./overlays.js";

function resolvePresetPack(mod) {
  if (mod.DEFAULT_PRESET_PACK) return mod.DEFAULT_PRESET_PACK;
  if (mod.default && typeof mod.default === "object") return mod.default;
  if (Array.isArray(mod.PRESET_PACKS) && mod.PRESET_PACKS.length > 0) return mod.PRESET_PACKS[0];
  for (const val of Object.values(mod)) {
    if (val && typeof val === "object" && Array.isArray(val.terrains) && Array.isArray(val.features)) {
      return val;
    }
  }
  return {
    id: "default",
    terrains: [{ id: "plains", name: "Plains", color: "#5c7c4a", movementCost: 1 }],
    features: [{ id: "city", name: "City", icon: "🏛️", category: "Settlement" }]
  };
}

const DEFAULT_REGIONS = [
  { id: "gatebreakers", name: "Gatebreakers", color: "#3b82f6" },
  { id: "marauders", name: "Marauders", color: "#ef4444" },
  { id: "desecrators", name: "Desecrators", color: "#a855f7" }
];

export class EditorStore {
  constructor() {
    this.presetPack = resolvePresetPack(presetsModule);
    this.map = createBlankMap({
      width: 17,
      height: 17,
      orientation: "odd-q",
      presetPackId: this.presetPack.id
    });

    if (!Array.isArray(this.map.regions) || this.map.regions.length === 0) {
      this.map.regions = DEFAULT_REGIONS.map((r) => ({ ...r }));
    }

    this.mode = "select"; // "select" | "paint" | "region" | "feature"
    this.activeTerrainId = this.presetPack.terrains[0]?.id || "plains";
    this.activeRegionId = this.map.regions[0]?.id || "";
    this.activeFeaturePresetId = this.presetPack.features[0]?.id || "city";
    this.selectedHexKey = "00,00";
    this.overlays = getDefaultViewOverlays();

    // v3.0+ Auth & Hosted Campaign state
    this.user = null;
    this.userProfile = null;
    this.campaigns = [];
    this.activeCampaign = null;
    this.campaignMembers = [];
    this.hasUnsavedCloudChanges = false;

    // v3.1/v3.2 Discord Server Role Mapping & Challenges state
    this.discordGuildId = "";
    this.serverRoles = [];
    this.roleRegionMap = {};
    this.challenges = [];

    this.listeners = new Set();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit() {
    for (const listener of this.listeners) {
      listener(this);
    }
  }

  markCloudDirty() {
    if (this.activeCampaign && this.canEditMap()) {
      this.hasUnsavedCloudChanges = true;
    }
  }

  // --------------------------------------------------------------------------
  // Auth, Campaign Hosting & Role Permissions
  // --------------------------------------------------------------------------
  setAuthSession(user, profile = null) {
    this.user = user || null;
    this.userProfile = profile || null;
    if (!this.user) {
      this.campaigns = [];
      this.activeCampaign = null;
      this.campaignMembers = [];
      this.challenges = [];
      this.hasUnsavedCloudChanges = false;
    }
    this.emit();
  }

  setCampaignList(campaigns = []) {
    this.campaigns = Array.isArray(campaigns) ? campaigns : [];
    this.emit();
  }

  getActiveRole() {
    if (!this.activeCampaign || !this.user) return "organizer";
    if (this.activeCampaign.owner_id === this.user.id) return "organizer";
    const member = (this.campaignMembers || []).find((m) => m.user_id === this.user.id);
    return member?.role || "player";
  }

  canEditMap() {
    if (!this.activeCampaign) return true;
    return this.getActiveRole() === "organizer";
  }

  setActiveCampaign(campaign, members = [], normalizedMapDoc = null) {
    this.activeCampaign = campaign || null;
    this.campaignMembers = Array.isArray(members) ? members : [];
    this.hasUnsavedCloudChanges = false;

    if (normalizedMapDoc) {
      this.map = normalizedMapDoc;
      if (!Array.isArray(this.map.regions)) {
        this.map.regions = [];
      }
      if (!this.map.hexes[this.selectedHexKey]) {
        this.selectedHexKey = Object.keys(this.map.hexes)[0] || null;
      }
    }

    const meta = this.map?.discordConfig || this.activeCampaign?.map_data?.discordConfig || {};
    this.discordGuildId = meta.guildId || "";
    this.serverRoles = Array.isArray(meta.serverRoles) ? [...meta.serverRoles] : [];
    this.roleRegionMap = meta.roleRegionMap && typeof meta.roleRegionMap === "object"
      ? { ...meta.roleRegionMap }
      : {};

    this.emit();
  }

  setDiscordGuildConfig({ guildId, serverRoles, roleRegionMap } = {}) {
    if (typeof guildId === "string") {
      this.discordGuildId = guildId;
    }
    if (Array.isArray(serverRoles)) {
      this.serverRoles = [...serverRoles];
    }
    if (roleRegionMap && typeof roleRegionMap === "object") {
      this.roleRegionMap = { ...roleRegionMap };
    }
    if (this.map) {
      this.map.discordConfig = {
        guildId: this.discordGuildId,
        serverRoles: [...this.serverRoles],
        roleRegionMap: { ...this.roleRegionMap }
      };
    }
    this.markCloudDirty();
    this.emit();
  }

  setMemberRoles(userId, roles = []) {
    if (!userId) return;
    const cleanRoles = Array.isArray(roles) ? roles.map(String) : [];
    this.campaignMembers = (this.campaignMembers || []).map((m) =>
      m.user_id === userId ? { ...m, roles: cleanRoles } : m
    );
    this.emit();
  }

  setChallenges(challenges = []) {
    this.challenges = Array.isArray(challenges) ? challenges : [];
    this.emit();
  }

  getEligibleRegionIdsForUser() {
    const regions = this.getRegions().map((r) => r.id);
    if (!this.user) return [];
    if (this.getActiveRole() === "organizer") {
      return regions;
    }
    const member = (this.campaignMembers || []).find((m) => m.user_id === this.user.id);
    const userRoles = Array.isArray(member?.roles) && member.roles.length > 0
      ? member.roles
      : (member?.alliance ? [member.alliance] : []);

    const mappedIds = new Set();
    for (const roleName of userRoles) {
      const mapped = this.roleRegionMap?.[roleName];
      if (mapped) mappedIds.add(mapped);
    }
    return Array.from(mappedIds);
  }

  canIssueChallengeForRegion(regionId) {
    if (!this.user || !this.activeCampaign) return false;
    if (this.getActiveRole() === "organizer") return true;
    if (!regionId) return false;
    return this.getEligibleRegionIdsForUser().includes(regionId);
  }

  canAnswerChallenge(challenge) {
    if (!this.user || !this.activeCampaign || !challenge) return false;
    if (this.getActiveRole() === "organizer") return true;
    if (challenge.attacker_user_id === this.user.id) return false;
    const eligible = this.getEligibleRegionIdsForUser();
    if (!challenge.target_region_id) return eligible.length > 0;
    return eligible.includes(challenge.target_region_id);
  }

  // --------------------------------------------------------------------------
  // Mode, Palettes & Overlays
  // --------------------------------------------------------------------------
  setMode(mode) {
    this.mode = mode;
    this.emit();
  }

  setActiveTerrain(terrainId) {
    this.activeTerrainId = terrainId;
    this.emit();
  }

  setActiveRegion(regionId) {
    this.activeRegionId = regionId || "";
    this.emit();
  }

  setActiveFeature(featurePresetId) {
    this.activeFeaturePresetId = featurePresetId;
    this.emit();
  }

  selectHex(hexKey) {
    if (!this.map.hexes[hexKey]) return;
    this.selectedHexKey = hexKey;
    this.emit();
  }

  setOverlayEnabled(overlayId, enabled) {
    const valid = OVERLAY_REGISTRY.some((o) => o.id === overlayId);
    if (!valid) return;
    this.overlays[overlayId] = Boolean(enabled);
    this.emit();
  }

  setMapTitle(title) {
    this.map.title = String(title || "Untitled Map");
    this.markCloudDirty();
    this.emit();
  }

  // --------------------------------------------------------------------------
  // Regions & Territories
  // --------------------------------------------------------------------------
  getRegions() {
    if (!Array.isArray(this.map.regions)) {
      this.map.regions = [];
    }
    return this.map.regions;
  }

  createRegion(name, color = "#4f9cf9") {
    const cleanName = String(name || "").trim();
    if (!cleanName) {
      throw new Error("Enter a region or faction name.");
    }
    const baseSlug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || "region";

    const regions = this.getRegions();
    let id = baseSlug;
    let counter = 2;
    while (regions.some((r) => r.id === id)) {
      id = `${baseSlug}_${counter}`;
      counter += 1;
    }

    const created = {
      id,
      name: cleanName,
      color: String(color || "#4f9cf9")
    };
    regions.push(created);
    this.activeRegionId = created.id;
    this.markCloudDirty();
    this.emit();
    return created;
  }

  updateRegion(regionId, patch = {}) {
    const regions = this.getRegions();
    const target = regions.find((r) => r.id === regionId);
    if (!target) return;
    if (typeof patch.name === "string" && patch.name.trim()) {
      target.name = patch.name.trim();
    }
    if (typeof patch.color === "string" && patch.color.trim()) {
      target.color = patch.color.trim();
    }
    this.markCloudDirty();
    this.emit();
  }

  deleteRegion(regionId) {
    const regions = this.getRegions();
    this.map.regions = regions.filter((r) => r.id !== regionId);
    for (const hex of Object.values(this.map.hexes)) {
      if (hex.state?.control === regionId) {
        hex.state.control = null;
      }
    }
    if (this.activeRegionId === regionId) {
      this.activeRegionId = this.map.regions[0]?.id || "";
    }
    this.markCloudDirty();
    this.emit();
  }

  // --------------------------------------------------------------------------
  // Hex Mutations
  // --------------------------------------------------------------------------
  setHexTerrain(hexKey, terrainId) {
    const hex = this.map.hexes[hexKey];
    if (!hex) return;
    hex.terrain = terrainId;
    this.markCloudDirty();
    this.emit();
  }

  setHexControl(hexKey, regionId) {
    const hex = this.map.hexes[hexKey];
    if (!hex) return;
    hex.state.control = regionId || null;
    this.markCloudDirty();
    this.emit();
  }

  toggleHexRevealed(hexKey) {
    const hex = this.map.hexes[hexKey];
    if (!hex) return;
    hex.state.revealed = !hex.state.revealed;
    this.markCloudDirty();
    this.emit();
  }

  toggleHexContested(hexKey) {
    const hex = this.map.hexes[hexKey];
    if (!hex) return;
    hex.state.contested = !hex.state.contested;
    this.markCloudDirty();
    this.emit();
  }

  setAllFogRevealed(revealed) {
    const flag = Boolean(revealed);
    for (const hex of Object.values(this.map.hexes)) {
      hex.state.revealed = flag;
    }
    this.markCloudDirty();
    this.emit();
  }

  addHexFeature(hexKey, presetId) {
    const hex = this.map.hexes[hexKey];
    if (!hex) return;
    const preset = getFeaturePreset(presetId, this.presetPack);
    const id = `feat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    hex.features.push({
      id,
      presetId,
      name: preset ? preset.name : presetId
    });
    this.markCloudDirty();
    this.emit();
  }

  renameHexFeature(hexKey, featureId, newName) {
    const hex = this.map.hexes[hexKey];
    if (!hex) return;
    const feat = hex.features.find((f) => f.id === featureId);
    if (!feat) return;
    feat.name = String(newName || "");
    this.markCloudDirty();
    this.emit();
  }

  removeHexFeature(hexKey, featureId) {
    const hex = this.map.hexes[hexKey];
    if (!hex) return;
    hex.features = hex.features.filter((f) => f.id !== featureId);
    this.markCloudDirty();
    this.emit();
  }

  updateHexNotes(hexKey, { playerNotes, gmNotes } = {}) {
    const hex = this.map.hexes[hexKey];
    if (!hex) return;
    if (typeof playerNotes === "string") {
      hex.state.playerNotes = playerNotes;
    }
    if (typeof gmNotes === "string") {
      hex.state.gmNotes = gmNotes;
    }
    this.markCloudDirty();
    this.emit();
  }

  // --------------------------------------------------------------------------
  // Map Lifecycle (Resize, Reset, Replace)
  // --------------------------------------------------------------------------
  resizeGrid(width, height) {
    const nextMap = resizeMapGrid(this.map, width, height);
    this.map = nextMap;
    if (!this.map.hexes[this.selectedHexKey]) {
      this.selectedHexKey = validateHexKey(this.selectedHexKey, width, height)
        ? this.selectedHexKey
        : Object.keys(this.map.hexes)[0] || null;
    }
    this.markCloudDirty();
    this.emit();
  }

  resetToBlankMap() {
    this.map = createBlankMap({
      width: 17,
      height: 17,
      orientation: "odd-q",
      presetPackId: this.presetPack.id
    });
    this.map.regions = DEFAULT_REGIONS.map((r) => ({ ...r }));
    this.activeRegionId = this.map.regions[0]?.id || "";
    this.selectedHexKey = "00,00";
    this.markCloudDirty();
    this.emit();
  }

  replaceMap(nextMap) {
    this.map = nextMap;
    if (!Array.isArray(this.map.regions)) {
      this.map.regions = [];
    }
    this.activeRegionId = this.map.regions[0]?.id || "";
    this.selectedHexKey = Object.keys(this.map.hexes)[0] || null;
    this.markCloudDirty();
    this.emit();
  }
}
