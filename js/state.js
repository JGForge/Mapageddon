/**
 * Reactive state store for Mapageddon GxG v3.2.1.
 */

import { CORE_PRESET_PACK, getFeaturePreset } from "./presets.js";
import { createBlankMap, resizeMapDocument, validateHexKey, getOddQNeighbors } from "./map.js";
import { getDefaultViewOverlays, OVERLAY_REGISTRY } from "./overlays.js";

const DEFAULT_REGIONS = [
  { id: "gatebreakers", name: "Gatebreakers", color: "#3b82f6" },
  { id: "marauders", name: "Marauders", color: "#ef4444" },
  { id: "desecrators", name: "Desecrators", color: "#a855f7" }
];

export class EditorStore {
  constructor() {
    this.presetPack = CORE_PRESET_PACK;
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
    this.activeFeaturePresetId = this.presetPack.features[0]?.id || "hive";
    this.selectedHexKey = "00,00";
    this.overlays = getDefaultViewOverlays();

    // v3.0+ Auth & Hosted Campaign state
    this.user = null;
    this.userProfile = null;
    this.campaigns = [];
    this.activeCampaign = null;
    this.campaignMembers = [];
    this.hasUnsavedCloudChanges = false;
    this.viewMode = "gm"; // "gm" | "player" 

    // v3.1/v3.2.2 Discord Server Role Mapping, Notification Channel & Challenges state
    this.discordGuildId = "";
    this.serverRoles = [];
    this.roleRegionMap = {};
    this.memberNicknames = {};
    this.notifyChannelId = "";
    this.notifyChannelName = "";
    this.guildChannels = [];
    this.challenges = [];
    this.recentlyDeletedChallengeIds = new Set();

    // v3.2.3 Interactive Map Challenge Issuance state
    this.challengeMode = {
      active: false,
      step: "select_origin", // "select_origin" | "select_target"
      originHexKey: null,
      attackerRegionId: null,
      validTargetKeys: [],
      launchTowerActive: false
    };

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

  setAuthSession(user, profile = null) {
    this.user = user || null;
    this.userProfile = profile || null;
    if (!this.user) {
      this.campaigns = [];
      this.activeCampaign = null;
      this.campaignMembers = [];
      this.challenges = [];
      this.hasUnsavedCloudChanges = false;
    this.viewMode = "gm"; // "gm" | "player" 
    }
    this.emit();
  }

  setCampaignList(campaigns = []) {
    this.campaigns = Array.isArray(campaigns) ? campaigns : [];
    this.emit();
  }

  isActualOrganizer() {
    if (!this.activeCampaign || !this.user) return true;
    if (this.activeCampaign.owner_id === this.user.id) return true;
    const member = (this.campaignMembers || []).find((m) => m.user_id === this.user.id);
    return member?.role === "organizer";
  }

  getActiveRole() {
    if (!this.isActualOrganizer()) return "player";
    return this.viewMode === "player" ? "player" : "organizer";
  }

  setViewMode(mode) {
    const next = mode === "player" ? "player" : "gm";
    this.viewMode = next;
    try {
      localStorage.setItem("mapageddon.v3.2.5.viewMode", next);
    } catch {
      // ignore storage errors
    }
    this.emit();
  }

  canEditMap() {
    if (this.viewMode === "player" && this.isActualOrganizer()) return false;
    if (!this.activeCampaign) return true;
    return this.getActiveRole() === "organizer";
  }

  getRegionDiscordRole(regionId) {
    if (!regionId || !this.roleRegionMap || typeof this.roleRegionMap !== "object") return "";
    for (const [roleName, mappedRegionId] of Object.entries(this.roleRegionMap)) {
      if (mappedRegionId === regionId) return roleName;
    }
    return "";
  }

  setRegionDiscordRole(regionId, roleName) {
    if (!regionId) return;
    const cleanRole = String(roleName || "").trim();
    const nextMap = { ...(this.roleRegionMap || {}) };

    // Remove previous role mapped to this regionId
    for (const [existingRole, mappedRegion] of Object.entries(nextMap)) {
      if (mappedRegion === regionId) {
        delete nextMap[existingRole];
      }
    }

    // Assign new role -> regionId if chosen
    if (cleanRole) {
      nextMap[cleanRole] = regionId;
    }

    this.setDiscordGuildConfig({ roleRegionMap: nextMap });
  }

  setActiveCampaign(campaign, members = [], normalizedMapDoc = null) {
    this.activeCampaign = campaign || null;
    this.campaignMembers = Array.isArray(members) ? members : [];
    this.hasUnsavedCloudChanges = false;
    this.viewMode = "gm"; // "gm" | "player" 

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
    this.notifyChannelId = meta.notifyChannelId || "";
    this.notifyChannelName = meta.notifyChannelName || "";

    this.emit();
  }

  setDiscordGuildConfig({
    guildId,
    serverRoles,
    roleRegionMap,
    notifyChannelId,
    notifyChannelName,
    guildChannels,
    memberNicknames
  } = {}) {
    if (typeof guildId === "string") this.discordGuildId = guildId;
    if (Array.isArray(serverRoles)) this.serverRoles = [...serverRoles];
    if (roleRegionMap && typeof roleRegionMap === "object") this.roleRegionMap = { ...roleRegionMap };
    if (typeof notifyChannelId === "string") this.notifyChannelId = notifyChannelId;
    if (typeof notifyChannelName === "string") this.notifyChannelName = notifyChannelName;
    if (Array.isArray(guildChannels)) this.guildChannels = [...guildChannels];
    if (memberNicknames && typeof memberNicknames === "object") {
      this.memberNicknames = { ...this.memberNicknames, ...memberNicknames };
    }
    if (this.map) {
      this.map.discordConfig = {
        guildId: this.discordGuildId,
        serverRoles: [...this.serverRoles],
        roleRegionMap: { ...this.roleRegionMap },
        notifyChannelId: this.notifyChannelId,
        notifyChannelName: this.notifyChannelName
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
    const incoming = Array.isArray(challenges) ? challenges : [];
    // Filter out any challenge IDs we just deleted if a slow replica/realtime event lags
    for (const row of incoming) {
      if (row?.id && this.recentlyDeletedChallengeIds.has(row.id)) {
        // Still present in DB response: keep removed locally only if still in delete window, or clear if truly gone
      }
    }
    this.challenges = incoming.filter((row) => !row?.id || !this.recentlyDeletedChallengeIds.has(row.id));
    this.emit();
  }

  lookupSyncedNicknameForKeys(keys = []) {
    if (!this.memberNicknames || typeof this.memberNicknames !== "object") return "";
    for (const rawKey of keys) {
      const k = String(rawKey || "").trim();
      if (!k) continue;
      if (this.memberNicknames[k]) return String(this.memberNicknames[k]).trim();
      const lower = k.toLowerCase();
      if (this.memberNicknames[lower]) return String(this.memberNicknames[lower]).trim();
    }
    return "";
  }

  getMemberDisplayName(member) {
    if (!member) return "Commander";
    const candidateKeys = [
      member.user_id,
      member.discord_id,
      member.provider_id,
      member.discord_username,
      member.username
    ];
    const syncedNick = this.lookupSyncedNicknameForKeys(candidateKeys);
    const directNick = String(member.nickname || member.nick || "").trim();
    const cleanNick = syncedNick || directNick;
    const cleanUser = String(member.discord_username || member.global_name || "").trim();
    return cleanNick || cleanUser || "Commander";
  }

  getActivePlayerDisplayName() {
    if (!this.user) return "Commander";
    const member = (this.campaignMembers || []).find((m) => m.user_id === this.user.id);
    const meta = this.user.user_metadata || {};
    const discordId = String(meta.provider_id || meta.sub || "").trim();
    const handle = String(meta.preferred_username || meta.user_name || meta.name || "").trim();
    const globalName = String(meta.custom_claims?.global_name || meta.full_name || "").trim();
    const username = String(member?.discord_username || handle || meta.name || meta.email || "Commander").trim();

    const syncedNick = this.lookupSyncedNicknameForKeys([
      this.user.id,
      discordId,
      member?.discord_id,
      member?.discord_username,
      handle,
      username
    ]);
    const directNick = String(member?.nickname || member?.nick || "").trim();

    return syncedNick || directNick || globalName || username || "Commander";
  }

  hexHasLaunchTower(hex) {
    if (!hex || !Array.isArray(hex.features)) return false;
    return hex.features.some(
      (f) => String(f.presetId || "").toLowerCase() === "launch_tower" ||
             String(f.name || "").toLowerCase().includes("launch tower")
    );
  }

  hasLaunchTowerForRegion(regionId) {
    if (!regionId) return false;
    return Object.values(this.map?.hexes || {}).some(
      (h) => h.state?.control === regionId && this.hexHasLaunchTower(h)
    );
  }

  computeValidChallengeTargets(originHexKey, attackerRegionId) {
    const originHex = this.map?.hexes?.[originHexKey];
    if (!originHex || !attackerRegionId) return { targets: [], launchTowerActive: false };

    const width = this.map?.grid?.width || 17;
    const height = this.map?.grid?.height || 17;
    const originHasTower = this.hexHasLaunchTower(originHex);
    const regionHasTower = this.hasLaunchTowerForRegion(attackerRegionId);
    const launchTowerActive = originHasTower || regionHasTower;

    const validSet = new Set();

    // Standard adjacent non-friendly hexes
    const neighbors = getOddQNeighbors(originHex.c, originHex.r, width, height);
    for (const nKey of neighbors) {
      const nHex = this.map?.hexes?.[nKey];
      if (!nHex) continue;
      if (nHex.state?.control !== attackerRegionId) {
        validSet.add(nKey);
      }
    }

    // Launch Tower expanded targeting: any non-friendly hex on the map
    if (launchTowerActive) {
      for (const [key, hex] of Object.entries(this.map?.hexes || {})) {
        if (key === originHexKey) continue;
        if (hex.state?.control !== attackerRegionId) {
          validSet.add(key);
        }
      }
    }

    return {
      targets: Array.from(validSet),
      launchTowerActive
    };
  }

  enterChallengeMode() {
    this.challengeMode = {
      active: true,
      step: "select_origin",
      originHexKey: null,
      attackerRegionId: null,
      validTargetKeys: [],
      launchTowerActive: false
    };
    this.emit();
  }

  selectChallengeOrigin(hexKey) {
    const hex = this.map?.hexes?.[hexKey];
    if (!hex) return { ok: false, reason: "Invalid hex selected." };
    const ownerRegionId = hex.state?.control || "";
    if (!ownerRegionId || !this.canIssueChallengeForRegion(ownerRegionId)) {
      return {
        ok: false,
        reason: "Select a hex controlled by an alliance/region your role permits."
      };
    }

    const { targets, launchTowerActive } = this.computeValidChallengeTargets(hexKey, ownerRegionId);
    if (targets.length === 0) {
      return {
        ok: false,
        reason: `No valid opposing target hexes available from [${hexKey}].`
      };
    }

    this.challengeMode = {
      active: true,
      step: "select_target",
      originHexKey: hexKey,
      attackerRegionId: ownerRegionId,
      validTargetKeys: targets,
      launchTowerActive
    };
    this.selectedHexKey = hexKey;
    this.emit();
    return { ok: true, targets, launchTowerActive };
  }

  exitChallengeMode() {
    this.challengeMode = {
      active: false,
      step: "select_origin",
      originHexKey: null,
      attackerRegionId: null,
      validTargetKeys: [],
      launchTowerActive: false
    };
    this.emit();
  }

  markChallengeDeleted(challengeId) {
    if (!challengeId) return;
    this.recentlyDeletedChallengeIds.add(challengeId);
    this.challenges = (this.challenges || []).filter((c) => c.id !== challengeId);
    this.emit();
    setTimeout(() => {
      this.recentlyDeletedChallengeIds.delete(challengeId);
    }, 10000);
  }

  upsertChallengeLocal(challengeRow) {
    if (!challengeRow?.id || this.recentlyDeletedChallengeIds.has(challengeRow.id)) return;
    const existingIdx = (this.challenges || []).findIndex((c) => c.id === challengeRow.id);
    if (existingIdx >= 0) {
      this.challenges[existingIdx] = { ...this.challenges[existingIdx], ...challengeRow };
    } else {
      this.challenges = [challengeRow, ...(this.challenges || [])];
    }
    this.emit();
  }

  removeChallengeLocal(challengeId) {
    this.markChallengeDeleted(challengeId);
  }


  getEligibleRegionIdsForUser() {
    const regions = this.getRegions().map((r) => r.id);
    if (!this.user) return [];
    if (this.isActualOrganizer() && this.viewMode !== "player") {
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

  getRegions() {
    if (!Array.isArray(this.map.regions)) {
      this.map.regions = [];
    }
    return this.map.regions;
  }

  createRegion(name, color = "#4f9cf9") {
    const cleanName = String(name || "").trim();
    if (!cleanName) throw new Error("Enter a region or faction name.");
    const baseSlug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "region";
    const regions = this.getRegions();
    let id = baseSlug;
    let counter = 2;
    while (regions.some((r) => r.id === id)) {
      id = `${baseSlug}_${counter}`;
      counter += 1;
    }
    const created = { id, name: cleanName, color: String(color || "#4f9cf9") };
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
    if (typeof patch.name === "string" && patch.name.trim()) target.name = patch.name.trim();
    if (typeof patch.color === "string" && patch.color.trim()) target.color = patch.color.trim();
    this.markCloudDirty();
    this.emit();
  }

  deleteRegion(regionId) {
    const regions = this.getRegions();
    this.map.regions = regions.filter((r) => r.id !== regionId);
    for (const hex of Object.values(this.map.hexes)) {
      if (hex.state?.control === regionId) hex.state.control = null;
    }
    if (this.activeRegionId === regionId) this.activeRegionId = this.map.regions[0]?.id || "";
    this.markCloudDirty();
    this.emit();
  }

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
    hex.features.push({ id, presetId, name: preset ? preset.name : presetId });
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
    if (typeof playerNotes === "string") hex.state.playerNotes = playerNotes;
    if (typeof gmNotes === "string") hex.state.gmNotes = gmNotes;
    this.markCloudDirty();
    this.emit();
  }

  resizeGrid(width, height) {
    const nextMap = resizeMapDocument(this.map, width, height);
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
