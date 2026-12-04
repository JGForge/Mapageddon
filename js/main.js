/**
 * Entry point wiring EditorStore, HexSvgRenderer, click-and-drag panning over tiles,
 * continuous drag painting (terrain, regions, features), resizing, JSON/PNG export,
 * and Supabase Discord auth / campaign hosting / role mapping / challenges.
 */

import { EditorStore } from "./state.js";
import { HexSvgRenderer } from "./renderer.js";
import { getFeaturePreset } from "./presets.js";
import { OVERLAY_REGISTRY, getDefaultExportOverlays } from "./overlays.js";
import { analyzeGridResize, getOddQNeighbors } from "./map.js";
import {
  exportMapToJsonFile,
  exportMapToPngFile,
  importMapFromJsonFile,
  normalizeMapDocument
} from "./exportImport.js";
import {
  supabase,
  signInWithDiscord,
  signOutUser,
  extractDiscordProfile,
  fetchUserCampaigns,
  loadCampaignById,
  createHostedCampaign,
  saveHostedCampaign,
  lookupCampaignByInviteCode,
  joinCampaignByInviteCode,
  updateMemberRolesInCloud,
  subscribeToCampaignUpdates,
  syncDiscordBotGuildData,
  fetchCampaignChallenges,
  createCampaignChallenge,
  updateCampaignChallenge,
  deleteCampaignChallenge,
  subscribeToChallengeUpdates,
  postDiscordChallengeNotification
} from "./supabaseClient.js";

const store = new EditorStore();

const mapTitleInput = document.getElementById("map-title-input");
const btnRevealAll = document.getElementById("btn-reveal-all");
const btnHideAll = document.getElementById("btn-hide-all");
const btnNewMap = document.getElementById("btn-new-map");
const btnExportJson = document.getElementById("btn-export-json");
const btnExportPng = document.getElementById("btn-export-png");
const inputImportJson = document.getElementById("input-import-json");

const modeSelectBtn = document.getElementById("mode-select");
const modePaintBtn = document.getElementById("mode-paint");
const modeRegionBtn = document.getElementById("mode-region");
const modeFeatureBtn = document.getElementById("mode-feature");
const modeHint = document.getElementById("mode-hint");

const newRegionNameInput = document.getElementById("new-region-name");
const newRegionColorInput = document.getElementById("new-region-color");
const btnCreateRegion = document.getElementById("btn-create-region");
const regionPaletteEl = document.getElementById("region-palette");

const overlayControlsListEl = document.getElementById("overlay-controls-list");

const resizeWidthInput = document.getElementById("resize-width-input");
const resizeHeightInput = document.getElementById("resize-height-input");
const btnApplyResize = document.getElementById("btn-apply-resize");

const terrainPaletteEl = document.getElementById("terrain-palette");
const featurePaletteEl = document.getElementById("feature-palette");
const gridMetaEl = document.getElementById("grid-meta");
const statusBannerEl = document.getElementById("status-banner");

const svgViewportEl = document.getElementById("svg-viewport");
const svgTransformLayerEl = document.getElementById("svg-pan-zoom-layer");
const svgEl = document.getElementById("hex-map-svg");
const btnZoomOut = document.getElementById("btn-zoom-out");
const btnZoomIn = document.getElementById("btn-zoom-in");
const btnZoomReset = document.getElementById("btn-zoom-reset");
const zoomLevelLabel = document.getElementById("zoom-level-label");

const inspectorEmptyEl = document.getElementById("inspector-empty");
const inspectorContentEl = document.getElementById("inspector-content");
const inspKeyEl = document.getElementById("insp-key");
const inspCoordsEl = document.getElementById("insp-coords");
const inspTerrainSelect = document.getElementById("insp-terrain-select");
const inspControlSelect = document.getElementById("insp-control-select");
const inspRevealedBtn = document.getElementById("insp-revealed-btn");
const inspContestedBtn = document.getElementById("insp-contested-btn");
const inspFeatureCount = document.getElementById("insp-feature-count");
const inspFeatureList = document.getElementById("insp-feature-list");
const inspPlayerNotes = document.getElementById("insp-player-notes");
const inspGmNotes = document.getElementById("insp-gm-notes");

const pngExportModalEl = document.getElementById("png-export-modal");
const pngExportOverlayListEl = document.getElementById("png-export-overlay-list");
const btnClosePngModal = document.getElementById("btn-close-png-modal");
const btnCancelPngModal = document.getElementById("btn-cancel-png-modal");
const btnConfirmPngExport = document.getElementById("btn-confirm-png-export");
const btnPngPresetClean = document.getElementById("btn-png-preset-clean");
const btnPngPresetMatchView = document.getElementById("btn-png-preset-match-view");
const btnPngPresetAll = document.getElementById("btn-png-preset-all");

const authBarEl = document.getElementById("auth-bar");
const btnViewGm = document.getElementById("btn-view-gm");
const btnViewPlayer = document.getElementById("btn-view-player");
const inspGmNotesGroupEl = document.getElementById("insp-gm-notes-group");
const btnOpenHostModal = document.getElementById("btn-open-host-modal");
const btnSaveCloud = document.getElementById("btn-save-cloud");
const campLoggedOutEl = document.getElementById("campaign-hub-logged-out");
const campLoggedInEl = document.getElementById("campaign-hub-logged-in");
const campSwitcherSelect = document.getElementById("campaign-switcher-select");
const activeCampCardEl = document.getElementById("active-campaign-card");
const campRoleBadgeEl = document.getElementById("camp-role-badge");
const campInviteCodeEl = document.getElementById("camp-invite-code");
const btnCopyInviteLink = document.getElementById("btn-copy-invite-link");
const btnCopyDiscordInvite = document.getElementById("btn-copy-discord-invite");
const campMemberCountEl = document.getElementById("camp-member-count");
const campMemberListEl = document.getElementById("camp-member-list");

const hostModalEl = document.getElementById("host-campaign-modal");
const hostTitleInput = document.getElementById("host-campaign-title");
const hostPhaseSelect = document.getElementById("host-campaign-phase");
const btnCloseHostModal = document.getElementById("btn-close-host-modal");
const btnCancelHostModal = document.getElementById("btn-cancel-host-modal");
const btnConfirmHostCampaign = document.getElementById("btn-confirm-host-campaign");

const joinModalEl = document.getElementById("join-campaign-modal");
const joinCampNameEl = document.getElementById("join-camp-name");
const joinCampMetaEl = document.getElementById("join-camp-meta");
const joinAuthRequiredEl = document.getElementById("join-auth-required");
const joinMemberFormEl = document.getElementById("join-member-form");
const btnJoinDiscordLogin = document.getElementById("btn-join-discord-login");
const btnCloseJoinModal = document.getElementById("btn-close-join-modal");
const btnCancelJoinModal = document.getElementById("btn-cancel-join-modal");
const btnConfirmJoinCampaign = document.getElementById("btn-confirm-join-campaign");

const gmRoleConfigBoxEl = document.getElementById("gm-role-config-box");
const btnSyncBotGuilds = document.getElementById("btn-sync-bot-guilds");
const gmGuildSelect = document.getElementById("gm-guild-select");
const gmGuildIdInput = document.getElementById("gm-guild-id-input");
const gmNotifyChannelSelect = document.getElementById("gm-notify-channel-select");
const gmServerRolesInput = document.getElementById("gm-server-roles-input");

const activeChallengesCountEl = document.getElementById("active-challenges-count");
const roleEligibilityHintEl = document.getElementById("role-eligibility-hint");
const challengesListEl = document.getElementById("challenges-list");

const btnEnterChallengeMode = document.getElementById("btn-enter-challenge-mode");
const btnCancelChallengeMode = document.getElementById("btn-cancel-challenge-mode");
const challengeModeStatusEl = document.getElementById("challenge-mode-status");

const editChallengeModalEl = document.getElementById("edit-challenge-modal");
const btnCloseEditChallengeModal = document.getElementById("btn-close-edit-challenge-modal");
const btnCancelEditChallengeModal = document.getElementById("btn-cancel-edit-challenge-modal");
const editChalAttackerRegionSelect = document.getElementById("edit-chal-attacker-region");
const editChalTargetRegionSelect = document.getElementById("edit-chal-target-region");
const editChalOriginHexInput = document.getElementById("edit-chal-origin-hex");
const editChalTargetHexInput = document.getElementById("edit-chal-target-hex");
const editChalPhaseSelect = document.getElementById("edit-chal-phase-select");
const editChalStatusSelect = document.getElementById("edit-chal-status-select");
const btnSaveEditChallenge = document.getElementById("btn-save-edit-challenge");
let editingChallengeId = null;


// =========================================================
// Collapsible Sidebar Sections & Full Sidebar Collapse Rails
// =========================================================
const SECTION_COLLAPSE_STORAGE_KEY = "mapageddon.v3.2.2.collapsedSections";
const SIDEBAR_COLLAPSE_STORAGE_KEY = "mapageddon.v3.2.2.sidebarState";

function loadCollapsedSectionsMap() {
  try {
    const raw = localStorage.getItem(SECTION_COLLAPSE_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveCollapsedSectionsMap(mapObj) {
  try {
    localStorage.setItem(SECTION_COLLAPSE_STORAGE_KEY, JSON.stringify(mapObj));
  } catch {
    // ignore storage errors
  }
}

function initCollapsibleSections() {
  const savedMap = loadCollapsedSectionsMap();
  const sections = document.querySelectorAll(".panel-section[data-section-id]");

  for (const section of sections) {
    const sectionId = section.dataset.sectionId;
    const headerBtn = section.querySelector(".section-collapse-header");
    if (!sectionId || !headerBtn) continue;

    const defaultCollapsed = headerBtn.getAttribute("aria-expanded") === "false";
    const isCollapsed = sectionId in savedMap ? Boolean(savedMap[sectionId]) : defaultCollapsed;

    section.classList.toggle("is-collapsed", isCollapsed);
    headerBtn.setAttribute("aria-expanded", String(!isCollapsed));

    headerBtn.addEventListener("click", () => {
      const nextCollapsed = !section.classList.contains("is-collapsed");
      section.classList.toggle("is-collapsed", nextCollapsed);
      headerBtn.setAttribute("aria-expanded", String(!nextCollapsed));
      const latest = loadCollapsedSectionsMap();
      latest[sectionId] = nextCollapsed;
      saveCollapsedSectionsMap(latest);
    });
  }
}

function initSidebarCollapseControls() {
  const workspaceEl = document.getElementById("workspace-root");
  const btnCollapseLeft = document.getElementById("btn-collapse-left-sidebar");
  const btnExpandLeft = document.getElementById("btn-expand-left-sidebar");
  const btnCollapseRight = document.getElementById("btn-collapse-right-sidebar");
  const btnExpandRight = document.getElementById("btn-expand-right-sidebar");
  if (!workspaceEl) return;

  const isNarrowDefault = window.innerWidth <= 820;
  let state = { left: isNarrowDefault, right: isNarrowDefault };
  try {
    const raw = localStorage.getItem(SIDEBAR_COLLAPSE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      state = { left: Boolean(parsed?.left), right: Boolean(parsed?.right) };
    }
  } catch {
    // ignore
  }

  function applySidebarState() {
    workspaceEl.classList.toggle("left-collapsed", state.left);
    workspaceEl.classList.toggle("right-collapsed", state.right);
    try {
      localStorage.setItem(SIDEBAR_COLLAPSE_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore
    }
    // Re-center / fit viewport slightly after CSS transition completes
    setTimeout(() => {
      if (typeof resetViewport === "function") {
        resetViewport(true);
      }
    }, 240);
  }

  workspaceEl.classList.toggle("left-collapsed", state.left);
  workspaceEl.classList.toggle("right-collapsed", state.right);

  btnCollapseLeft?.addEventListener("click", () => {
    state.left = true;
    applySidebarState();
  });
  btnExpandLeft?.addEventListener("click", () => {
    state.left = false;
    applySidebarState();
  });
  btnCollapseRight?.addEventListener("click", () => {
    state.right = true;
    applySidebarState();
  });
  btnExpandRight?.addEventListener("click", () => {
    state.right = false;
    applySidebarState();
  });
}


async function handleHexClickSelection(hexKey) {
  if (!hexKey) return;
  if (!store.challengeMode?.active) {
    store.selectHex(hexKey);
    return;
  }

  if (store.challengeMode.step === "select_origin") {
    const res = store.selectChallengeOrigin(hexKey);
    if (!res.ok) {
      setStatus(res.reason || "Invalid origin hex for challenge.", "error");
    } else if (res.launchTowerActive) {
      setStatus(`Origin [${hexKey}] selected — Launch Tower active! Click any highlighted target hex.`, "success");
    } else {
      setStatus(`Origin [${hexKey}] selected — click a highlighted adjacent target hex.`, "info");
    }
    return;
  }

  if (store.challengeMode.step === "select_target") {
    if (hexKey === store.challengeMode.originHexKey) {
      store.exitChallengeMode();
      setStatus("Challenge selection reset.", "info");
      return;
    }

    const isValidTarget = Array.isArray(store.challengeMode.validTargetKeys) &&
      store.challengeMode.validTargetKeys.includes(hexKey);
    if (!isValidTarget) {
      setStatus(`[${hexKey}] is not a valid target from [${store.challengeMode.originHexKey}].`, "error");
      return;
    }

    const originHex = store.challengeMode.originHexKey;
    const attackerRegionId = store.challengeMode.attackerRegionId;
    const targetRegionId = store.map.hexes[hexKey]?.state?.control || "";
    const towerNote = store.challengeMode.launchTowerActive ? "\nExpanded Targeting: Launch Tower active" : "";

    const confirmed = window.confirm(
      `Issue challenge from [${originHex}] (${getRegionName(attackerRegionId)}) to [${hexKey}] (${getRegionName(targetRegionId)})?${towerNote}`
    );
    if (!confirmed) return;

    const actorDisplayName = store.getActivePlayerDisplayName();
    try {
      const createdChal = await createCampaignChallenge({
        campaign_id: store.activeCampaign.id,
        attacker_user_id: store.user.id,
        attacker_name: actorDisplayName,
        attacker_region_id: attackerRegionId,
        target_region_id: targetRegionId,
        origin_hex: originHex,
        target_hex: hexKey,
        phase: Number.parseInt(store.activeCampaign.phase, 10) || 1,
        status: "OPEN"
      });
      store.exitChallengeMode();
      await refreshCampaignChallenges(store.activeCampaign.id);
      await dispatchChallengeDiscordPost({
        eventType: "ISSUED",
        challenge: createdChal
      });
      setStatus(`Challenge issued: [${originHex}] → [${hexKey}]!`, "success");
    } catch (err) {
      setStatus(err.message || "Could not create challenge.", "error");
    }
  }
}

btnEnterChallengeMode?.addEventListener("click", () => {
  if (!store.user || !store.activeCampaign) {
    setStatus("Sign in with Discord and open a hosted campaign to issue challenges.", "error");
    return;
  }
  if (store.getEligibleRegionIdsForUser().length === 0) {
    setStatus("No eligible region role mapped for your account yet.", "error");
    return;
  }
  store.enterChallengeMode();
  setStatus("Challenge Mode active: click one of your controlled hexes as the origin.", "info");
});

btnCancelChallengeMode?.addEventListener("click", () => {
  store.exitChallengeMode();
  setStatus("Challenge Mode cancelled.", "info");
});


btnViewGm?.addEventListener("click", () => {
  store.setViewMode("gm");
  setStatus("Switched to GM View.", "info");
});

btnViewPlayer?.addEventListener("click", () => {
  if (store.challengeMode?.active) {
    store.exitChallengeMode();
  }
  if (store.mode !== "select") {
    store.setMode("select");
  }
  store.setViewMode("player");
  setStatus("Switched to Player View.", "info");
});

let statusTimer = null;

function setStatus(message, type = "info") {
  statusBannerEl.textContent = message;
  statusBannerEl.className = `status-banner ${type}`;
  if (statusTimer) clearTimeout(statusTimer);
  if (message) {
    statusTimer = setTimeout(() => {
      statusBannerEl.textContent = "";
      statusBannerEl.className = "status-banner";
    }, 4000);
  }
}

const MIN_ZOOM = 0.35;
const MAX_ZOOM = 4.0;
const ZOOM_STEP = 1.2;
const DRAG_PAN_THRESHOLD_PX = 4;

const view = {
  scale: 1,
  tx: 0,
  ty: 0,
  initialized: false,
  panCandidate: false,
  isPanning: false,
  pendingSelectHexKey: null,
  panStartX: 0,
  panStartY: 0,
  panOriginTx: 0,
  panOriginTy: 0
};

function clampZoom(z) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
}

function applyViewportTransform() {
  svgTransformLayerEl.style.transform = `translate(${view.tx.toFixed(1)}px, ${view.ty.toFixed(1)}px) scale(${view.scale.toFixed(4)})`;
  zoomLevelLabel.textContent = `${Math.round(view.scale * 100)}%`;
}

function zoomAtPoint(nextScale, clientX, clientY) {
  const clamped = clampZoom(nextScale);
  const rect = svgViewportEl.getBoundingClientRect();
  const px = clientX - rect.left;
  const py = clientY - rect.top;
  const mapX = (px - view.tx) / view.scale;
  const mapY = (py - view.ty) / view.scale;
  view.scale = clamped;
  view.tx = px - mapX * view.scale;
  view.ty = py - mapY * view.scale;
  applyViewportTransform();
}

function zoomAtCenter(factor) {
  const rect = svgViewportEl.getBoundingClientRect();
  zoomAtPoint(view.scale * factor, rect.left + rect.width / 2, rect.top + rect.height / 2);
}

function resetViewport(fitToScreen = true) {
  const vpRect = svgViewportEl.getBoundingClientRect();
  const svgW = Number.parseFloat(svgEl.getAttribute("width") || "660");
  const svgH = Number.parseFloat(svgEl.getAttribute("height") || "750");

  if (fitToScreen && vpRect.width > 0 && vpRect.height > 0) {
    const pad = 28;
    const fitScale = Math.min(1.15, (vpRect.width - pad) / svgW, (vpRect.height - pad) / svgH);
    view.scale = clampZoom(fitScale);
  } else {
    view.scale = 1;
  }

  view.tx = (vpRect.width - svgW * view.scale) / 2;
  view.ty = (vpRect.height - svgH * view.scale) / 2;
  view.initialized = true;
  applyViewportTransform();
}

const dragStroke = {
  active: false,
  mode: null,
  visitedKeys: new Set()
};

let spacePressed = false;

window.addEventListener("keydown", (e) => {
  if (e.code === "Escape" && !editChallengeModalEl?.classList.contains("hidden")) {
    closeEditChallengeModal();
    return;
  }
  if (e.code === "Escape" && !pngExportModalEl.classList.contains("hidden")) {
    closePngExportModal();
    return;
  }
  if (e.code === "Escape" && store.challengeMode?.active) {
    store.exitChallengeMode();
    setStatus("Exited Challenge Mode.", "info");
    return;
  }
  if (
    e.code === "Space" &&
    document.activeElement?.tagName !== "INPUT" &&
    document.activeElement?.tagName !== "TEXTAREA" &&
    document.activeElement?.tagName !== "SELECT"
  ) {
    spacePressed = true;
  }
});

window.addEventListener("keyup", (e) => {
  if (e.code === "Space") spacePressed = false;
});

function applyStrokeActionToHex(hexKey, mode) {
  if (!hexKey || dragStroke.visitedKeys.has(hexKey)) return;
  dragStroke.visitedKeys.add(hexKey);

  if (mode === "paint") {
    store.setHexTerrain(hexKey, store.activeTerrainId);
    store.selectHex(hexKey);
  } else if (mode === "region") {
    const targetRegionId = store.activeRegionId || null;
    store.setHexControl(hexKey, targetRegionId);
    store.selectHex(hexKey);
    if (targetRegionId) {
      if (!store.overlays.regionHighlights) store.setOverlayEnabled("regionHighlights", true);
      if (!store.overlays.regionLabels) store.setOverlayEnabled("regionLabels", true);
    }
  } else if (mode === "feature") {
    store.addHexFeature(hexKey, store.activeFeaturePresetId);
    store.selectHex(hexKey);
    const preset = getFeaturePreset(store.activeFeaturePresetId, store.presetPack);
    const count = dragStroke.visitedKeys.size;
    setStatus(
      count > 1
        ? `Placed ${preset ? preset.name : "feature"} on ${count} hexes.`
        : `Added ${preset ? preset.name : "feature"} to ${hexKey}.`,
      "success"
    );
  }
}

function endPointerInteractions() {
  if (dragStroke.active) {
    dragStroke.active = false;
    dragStroke.mode = null;
    dragStroke.visitedKeys.clear();
  }
  if (view.panCandidate && !view.isPanning && view.pendingSelectHexKey) {
    handleHexClickSelection(view.pendingSelectHexKey);
  }
  view.panCandidate = false;
  view.isPanning = false;
  view.pendingSelectHexKey = null;
  svgViewportEl.classList.remove("is-panning");
}

window.addEventListener("pointerup", endPointerInteractions);
window.addEventListener("pointercancel", endPointerInteractions);

svgViewportEl.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP;
    zoomAtPoint(view.scale * factor, e.clientX, e.clientY);
  },
  { passive: false }
);

svgViewportEl.addEventListener("pointerdown", (e) => {
  const clickedHexEl = e.target.closest?.(".hex-cell");
  const clickedHexKey = clickedHexEl?.dataset?.hexKey || null;
  const isPaintMode = store.mode === "paint" || store.mode === "feature" || store.mode === "region";

  const shouldStartPanCandidate =
    e.button === 1 ||
    (e.button === 0 && spacePressed) ||
    (e.button === 0 && (!clickedHexKey || !isPaintMode));

  if (shouldStartPanCandidate) {
    e.preventDefault();
    view.panCandidate = true;
    view.isPanning = e.button === 1 || spacePressed || !clickedHexKey;
    view.pendingSelectHexKey = !view.isPanning ? clickedHexKey : null;
    view.panStartX = e.clientX;
    view.panStartY = e.clientY;
    view.panOriginTx = view.tx;
    view.panOriginTy = view.ty;
    if (view.isPanning) svgViewportEl.classList.add("is-panning");
  }
});

window.addEventListener("pointermove", (e) => {
  if (!view.panCandidate) return;
  const dx = e.clientX - view.panStartX;
  const dy = e.clientY - view.panStartY;
  if (!view.isPanning && Math.hypot(dx, dy) >= DRAG_PAN_THRESHOLD_PX) {
    view.isPanning = true;
    view.pendingSelectHexKey = null;
    svgViewportEl.classList.add("is-panning");
  }
  if (view.isPanning) {
    view.tx = view.panOriginTx + dx;
    view.ty = view.panOriginTy + dy;
    applyViewportTransform();
  }
});

btnZoomIn.addEventListener("click", () => zoomAtCenter(ZOOM_STEP));
btnZoomOut.addEventListener("click", () => zoomAtCenter(1 / ZOOM_STEP));
btnZoomReset.addEventListener("click", () => resetViewport(true));

const renderer = new HexSvgRenderer(svgEl, {
  onHexPointerDown: (hexKey, e) => {
    if (e.button !== 0 || spacePressed) return;
    if ((store.mode === "paint" || store.mode === "feature" || store.mode === "region") && store.canEditMap()) {
      e.preventDefault();
      dragStroke.active = true;
      dragStroke.mode = store.mode;
      dragStroke.visitedKeys.clear();
      applyStrokeActionToHex(hexKey, store.mode);
    }
  },
  onHexPointerEnter: (hexKey) => {
    if (!dragStroke.active) return;
    applyStrokeActionToHex(hexKey, dragStroke.mode);
  }
});

function renderRegionControls() {
  const regions = store.getRegions();
  regionPaletteEl.innerHTML = "";

  const clearRow = document.createElement("div");
  clearRow.className = "region-row";
  const clearBtn = document.createElement("button");
  clearBtn.type = "button";
  clearBtn.className = "region-select-btn";
  if (store.activeRegionId === "") clearBtn.classList.add("selected");
  const clearSwatch = document.createElement("span");
  clearSwatch.className = "swatch";
  clearSwatch.style.backgroundColor = "transparent";
  const clearName = document.createElement("span");
  clearName.className = "palette-name";
  clearName.textContent = "Unclaimed / Clear Region";
  clearBtn.append(clearSwatch, clearName);
  clearBtn.addEventListener("click", () => {
    store.setActiveRegion("");
    if (store.mode !== "region") store.setMode("region");
  });
  clearRow.appendChild(clearBtn);
  regionPaletteEl.appendChild(clearRow);

  for (const region of regions) {
    const row = document.createElement("div");
    row.className = "region-row";

    const selectBtn = document.createElement("button");
    selectBtn.type = "button";
    selectBtn.className = "region-select-btn";
    if (store.activeRegionId === region.id) selectBtn.classList.add("selected");

    const swatch = document.createElement("span");
    swatch.className = "swatch";
    swatch.style.backgroundColor = region.color;

    const nameSpan = document.createElement("span");
    nameSpan.className = "palette-name";
    nameSpan.textContent = region.name;

    selectBtn.append(swatch, nameSpan);
    selectBtn.addEventListener("click", () => {
      store.setActiveRegion(region.id);
      if (store.mode !== "region") store.setMode("region");
      if (!store.overlays.regionHighlights) store.setOverlayEnabled("regionHighlights", true);
      if (!store.overlays.regionLabels) store.setOverlayEnabled("regionLabels", true);
    });

    const colorInput = document.createElement("input");
    colorInput.type = "color";
    colorInput.className = "region-row-color";
    colorInput.value = region.color.startsWith("#") ? region.color : "#4f9cf9";
    colorInput.title = `Change ${region.name} color`;
    colorInput.addEventListener("input", () => {
      store.updateRegion(region.id, { color: colorInput.value });
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn-remove-feature";
    delBtn.textContent = "✕";
    delBtn.title = `Delete region "${region.name}"`;
    delBtn.addEventListener("click", () => {
      store.deleteRegion(region.id);
      setStatus(`Removed region "${region.name}".`, "info");
    });

    row.append(selectBtn, colorInput, delBtn);

    const cardWrap = document.createElement("div");
    cardWrap.className = "region-card-item";
    cardWrap.appendChild(row);

    const availableRoles = Array.isArray(store.serverRoles) ? store.serverRoles : [];
    const roleRow = document.createElement("div");
    roleRow.className = "region-role-row";

    const roleLbl = document.createElement("span");
    roleLbl.className = "region-role-label";
    roleLbl.textContent = "Discord Role:";

    const roleSelect = document.createElement("select");
    roleSelect.className = "input-control input-compact region-role-select";
    roleSelect.title = `Assign Discord role for ${region.name}`;

    const noneRoleOpt = document.createElement("option");
    noneRoleOpt.value = "";
    noneRoleOpt.textContent = availableRoles.length > 0 ? "— None (Unmapped) —" : "— Sync Server for roles —";
    roleSelect.appendChild(noneRoleOpt);

    const currentMappedRole = store.getRegionDiscordRole(region.id);
    const roleOptionsList =
      currentMappedRole && !availableRoles.includes(currentMappedRole)
        ? [currentMappedRole, ...availableRoles]
        : availableRoles;

    for (const rName of roleOptionsList) {
      const rOpt = document.createElement("option");
      rOpt.value = rName;
      rOpt.textContent = rName;
      roleSelect.appendChild(rOpt);
    }

    roleSelect.value = currentMappedRole;
    roleSelect.disabled = !store.canEditMap();
    roleSelect.addEventListener("change", () => {
      store.setRegionDiscordRole(region.id, roleSelect.value);
      if (roleSelect.value) {
        setStatus(`Mapped Discord role "${roleSelect.value}" → ${region.name}.`, "success");
      } else {
        setStatus(`Cleared Discord role mapping for ${region.name}.`, "info");
      }
    });

    roleRow.append(roleLbl, roleSelect);
    cardWrap.appendChild(roleRow);
    regionPaletteEl.appendChild(cardWrap);
  }

  const currentInspectorVal = inspControlSelect.value;
  inspControlSelect.innerHTML = "";
  const noneOpt = document.createElement("option");
  noneOpt.value = "";
  noneOpt.textContent = "Unclaimed / None";
  inspControlSelect.appendChild(noneOpt);

  for (const region of regions) {
    const opt = document.createElement("option");
    opt.value = region.id;
    opt.textContent = region.name;
    inspControlSelect.appendChild(opt);
  }
  inspControlSelect.value = currentInspectorVal;
}

btnCreateRegion.addEventListener("click", () => {
  try {
    const created = store.createRegion(newRegionNameInput.value, newRegionColorInput.value);
    newRegionNameInput.value = "";
    if (!store.overlays.regionHighlights) store.setOverlayEnabled("regionHighlights", true);
    if (!store.overlays.regionLabels) store.setOverlayEnabled("regionLabels", true);
    store.setMode("region");
    setStatus(`Created region "${created.name}". Click or drag hexes to paint it.`, "success");
  } catch (err) {
    setStatus(err.message || "Could not create region.", "error");
  }
});

newRegionNameInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    btnCreateRegion.click();
  }
});

function renderOverlayControls() {
  overlayControlsListEl.innerHTML = "";
  for (const def of OVERLAY_REGISTRY) {
    const label = document.createElement("label");
    label.className = "overlay-toggle-item";

    const meta = document.createElement("span");
    meta.className = "overlay-toggle-meta";

    const title = document.createElement("span");
    title.className = "overlay-toggle-title";
    title.textContent = def.label;

    const desc = document.createElement("span");
    desc.className = "overlay-toggle-desc";
    desc.textContent = def.description;

    meta.append(title, desc);

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(store.overlays[def.id]);
    checkbox.addEventListener("change", () => {
      store.setOverlayEnabled(def.id, checkbox.checked);
    });

    label.append(meta, checkbox);
    overlayControlsListEl.appendChild(label);
  }
}

let pngDraftOverlays = getDefaultExportOverlays();

function renderPngModalOptions() {
  pngExportOverlayListEl.innerHTML = "";
  for (const def of OVERLAY_REGISTRY) {
    const label = document.createElement("label");
    label.className = "overlay-toggle-item";

    const meta = document.createElement("span");
    meta.className = "overlay-toggle-meta";

    const title = document.createElement("span");
    title.className = "overlay-toggle-title";
    title.textContent = `Include ${def.label}`;

    const desc = document.createElement("span");
    desc.className = "overlay-toggle-desc";
    desc.textContent = def.description;

    meta.append(title, desc);

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(pngDraftOverlays[def.id]);
    checkbox.addEventListener("change", () => {
      pngDraftOverlays[def.id] = checkbox.checked;
    });

    label.append(meta, checkbox);
    pngExportOverlayListEl.appendChild(label);
  }
}

function openPngExportModal() {
  pngDraftOverlays = getDefaultExportOverlays();
  renderPngModalOptions();
  pngExportModalEl.classList.remove("hidden");
}

function closePngExportModal() {
  pngExportModalEl.classList.add("hidden");
}

btnClosePngModal.addEventListener("click", closePngExportModal);
btnCancelPngModal.addEventListener("click", closePngExportModal);
pngExportModalEl.addEventListener("click", (e) => {
  if (e.target === pngExportModalEl) closePngExportModal();
});

btnPngPresetClean.addEventListener("click", () => {
  pngDraftOverlays = getDefaultExportOverlays();
  renderPngModalOptions();
});

btnPngPresetMatchView.addEventListener("click", () => {
  pngDraftOverlays = { ...store.overlays };
  renderPngModalOptions();
});

btnPngPresetAll.addEventListener("click", () => {
  const all = {};
  for (const def of OVERLAY_REGISTRY) all[def.id] = true;
  pngDraftOverlays = all;
  renderPngModalOptions();
});

btnConfirmPngExport.addEventListener("click", async () => {
  const chosenOverlays = { ...pngDraftOverlays };
  closePngExportModal();
  try {
    setStatus("Rendering PNG...", "info");
    await exportMapToPngFile({
      store,
      exportOverlays: chosenOverlays,
      scale: 2
    });
    setStatus("Exported map PNG successfully.", "success");
  } catch (err) {
    setStatus(err.message || "Failed to export PNG.", "error");
  }
});

function initPresetLists() {
  terrainPaletteEl.innerHTML = "";
  inspTerrainSelect.innerHTML = "";

  for (const terrain of store.presetPack.terrains) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "palette-item";
    btn.dataset.terrainId = terrain.id;

    const swatch = document.createElement("span");
    swatch.className = "swatch";
    swatch.style.backgroundColor = terrain.color;

    const meta = document.createElement("span");
    meta.className = "palette-meta";

    const name = document.createElement("span");
    name.className = "palette-name";
    name.textContent = terrain.name;

    const tags = document.createElement("span");
    tags.className = "palette-tags";
    const moveLabel = terrain.movementCost === null ? "Impassable" : `Move: ${terrain.movementCost}`;
    tags.textContent = `${terrain.id} • ${moveLabel}`;

    meta.append(name, tags);
    btn.append(swatch, meta);
    btn.addEventListener("click", () => {
      store.setActiveTerrain(terrain.id);
      if (store.mode !== "paint") store.setMode("paint");
    });
    terrainPaletteEl.appendChild(btn);

    const opt = document.createElement("option");
    opt.value = terrain.id;
    opt.textContent = terrain.name;
    inspTerrainSelect.appendChild(opt);
  }

  featurePaletteEl.innerHTML = "";
  for (const feature of store.presetPack.features) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "palette-item";
    btn.dataset.featureId = feature.id;

    const iconBox = document.createElement("span");
    iconBox.className = "feature-icon-box";
    iconBox.textContent = feature.icon;

    const meta = document.createElement("span");
    meta.className = "palette-meta";

    const name = document.createElement("span");
    name.className = "palette-name";
    name.textContent = feature.name;

    const tags = document.createElement("span");
    tags.className = "palette-tags";
    tags.textContent = `${feature.id} • ${feature.category}`;

    meta.append(name, tags);
    btn.append(iconBox, meta);
    btn.addEventListener("click", () => {
      store.setActiveFeature(feature.id);
      if (store.mode !== "feature") store.setMode("feature");
    });
    featurePaletteEl.appendChild(btn);
  }
}

let unsubscribeRealtime = null;
let unsubscribeChallenges = null;
let pendingInviteCode = new URLSearchParams(window.location.search).get("join")?.trim() || "";

function buildInviteUrl(inviteCode) {
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = "";
  url.searchParams.set("join", inviteCode);
  return url.toString();
}

function renderAuthAndCampaignHub() {
  authBarEl.innerHTML = "";
  if (!store.user) {
    const loginBtn = document.createElement("button");
    loginBtn.type = "button";
    loginBtn.className = "btn btn-discord";
    loginBtn.textContent = "Sign in with Discord";
    loginBtn.addEventListener("click", async () => {
      try {
        await signInWithDiscord();
      } catch (err) {
        setStatus(err.message || "Discord sign-in failed.", "error");
      }
    });
    authBarEl.appendChild(loginBtn);
  } else {
    const profile = store.userProfile || extractDiscordProfile(store.user);
    const chip = document.createElement("div");
    chip.className = "user-chip";
    if (profile.avatar) {
      const img = document.createElement("img");
      img.src = profile.avatar;
      img.alt = profile.username;
      img.className = "user-avatar";
      chip.appendChild(img);
    }
    const nameSpan = document.createElement("span");
    nameSpan.textContent = profile.username;
    chip.appendChild(nameSpan);

    const logoutBtn = document.createElement("button");
    logoutBtn.type = "button";
    logoutBtn.className = "btn btn-secondary btn-sm";
    logoutBtn.textContent = "Sign Out";
    logoutBtn.addEventListener("click", async () => {
      try {
        if (unsubscribeRealtime) { unsubscribeRealtime(); unsubscribeRealtime = null; }
        if (unsubscribeChallenges) { unsubscribeChallenges(); unsubscribeChallenges = null; }
        await signOutUser();
        store.setAuthSession(null, null);
        setStatus("Signed out.", "info");
      } catch (err) {
        setStatus(err.message || "Sign out failed.", "error");
      }
    });

    authBarEl.append(chip, logoutBtn);
  }

  const isOrganizer = store.activeCampaign && store.canEditMap();
  btnSaveCloud.classList.toggle("hidden", !isOrganizer);
  if (isOrganizer) {
    btnSaveCloud.textContent = store.hasUnsavedCloudChanges ? "Save Campaign *" : "Saved ✓";
  }

  if (!store.user) {
    campLoggedOutEl.classList.remove("hidden");
    campLoggedInEl.classList.add("hidden");
    return;
  }

  campLoggedOutEl.classList.add("hidden");
  campLoggedInEl.classList.remove("hidden");

  campSwitcherSelect.innerHTML = "";
  const localOpt = document.createElement("option");
  localOpt.value = "";
  localOpt.textContent = "Local Scratchpad (Offline)";
  campSwitcherSelect.appendChild(localOpt);

  for (const camp of store.campaigns) {
    const opt = document.createElement("option");
    opt.value = camp.id;
    const roleTag = camp.role === "organizer" ? "GM" : "Player";
    opt.textContent = `${camp.title} [${roleTag}]`;
    campSwitcherSelect.appendChild(opt);
  }
  campSwitcherSelect.value = store.activeCampaign?.id || "";

  if (!store.activeCampaign) {
    activeCampCardEl.classList.add("hidden");
  } else {
    activeCampCardEl.classList.remove("hidden");
    const role = store.getActiveRole();
    campRoleBadgeEl.textContent = role === "organizer" ? "Organizer (GM)" : "Player (View)";
    campInviteCodeEl.textContent = store.activeCampaign.invite_code;

    campMemberCountEl.textContent = String(store.campaignMembers.length);
    campMemberListEl.innerHTML = "";
    const isGM = store.getActiveRole() === "organizer";
    for (const m of store.campaignMembers) {
      const li = document.createElement("li");
      li.className = "member-row-item";

      const topRow = document.createElement("div");
      topRow.className = "member-row-top";
      const left = document.createElement("span");
      const tag = m.role === "organizer" ? "👑 " : "";
      const displayNick = store.getMemberDisplayName(m);
      const discordHandle = m.discord_username || "Unknown User";
      const assignedRoles = Array.isArray(m.roles) && m.roles.length > 0 ? m.roles.join(", ") : (m.alliance || "No role");
      left.textContent = `${tag}${displayNick} • ${assignedRoles}`;
      topRow.appendChild(left);
      li.appendChild(topRow);

      const nickSub = document.createElement("div");
      nickSub.className = "member-nick-sub";
      nickSub.textContent = `Discord: @${discordHandle}${displayNick !== discordHandle ? ` • Server Nick: ${displayNick}` : ""}`;
      li.appendChild(nickSub);

      if (isGM && Array.isArray(store.serverRoles) && store.serverRoles.length > 0) {
        const pillsWrap = document.createElement("div");
        pillsWrap.className = "member-role-pills";
        const currentMemberRoles = Array.isArray(m.roles) ? m.roles : (m.alliance ? [m.alliance] : []);
        for (const rName of store.serverRoles) {
          const chip = document.createElement("button");
          chip.type = "button";
          const hasRole = currentMemberRoles.includes(rName);
          chip.className = `role-assign-chip ${hasRole ? "active" : ""}`;
          chip.textContent = rName;
          chip.addEventListener("click", async () => {
            const nextRoles = hasRole
              ? currentMemberRoles.filter((x) => x !== rName)
              : [...currentMemberRoles, rName];
            store.setMemberRoles(m.user_id, nextRoles);
            if (store.activeCampaign) {
              try {
                await updateMemberRolesInCloud(store.activeCampaign.id, m.user_id, nextRoles);
              } catch (err) {
                setStatus(err.message || "Could not save role assignment.", "error");
              }
            }
          });
          pillsWrap.appendChild(chip);
        }
        li.appendChild(pillsWrap);
      }

      campMemberListEl.appendChild(li);
    }
  }
}

async function activateHostedCampaign(campaignId) {
  if (unsubscribeRealtime) { unsubscribeRealtime(); unsubscribeRealtime = null; }
  if (unsubscribeChallenges) { unsubscribeChallenges(); unsubscribeChallenges = null; }

  if (!campaignId) {
    store.setChallenges([]);
    store.setActiveCampaign(null, [], null);
    setStatus("Switched to Local Scratchpad.", "info");
    return;
  }

  const { campaign, members } = await loadCampaignById(campaignId);
  const normalized = normalizeMapDocument(campaign.map_data);
  store.setActiveCampaign(campaign, members, normalized);
  if (store.discordGuildId && store.user) {
    syncDiscordBotGuildData({ guildId: store.discordGuildId })
      .then(async (res) => {
        if (Array.isArray(res?.roles) && res.roles.length > 0) {
          store.setMemberRoles(store.user.id, res.roles);
          await updateMemberRolesInCloud(campaign.id, store.user.id, res.roles).catch(() => {});
        }
      })
      .catch(() => {});
  }
  await refreshCampaignChallenges(campaign.id);
  unsubscribeChallenges = subscribeToChallengeUpdates(campaign.id, async (payload) => {
    const evType = String(payload?.eventType || "").toUpperCase();
    const removedId = payload?.old?.id;
    if (evType === "DELETE" && removedId) {
      store.markChallengeDeleted(removedId);
      return;
    }
    const incomingId = payload?.new?.id;
    if (incomingId && store.recentlyDeletedChallengeIds?.has(incomingId)) {
      return;
    }
    await refreshCampaignChallenges(campaign.id);
  });

  unsubscribeRealtime = subscribeToCampaignUpdates(campaign.id, (updatedRow) => {
    if (store.hasUnsavedCloudChanges) return;
    try {
      const remoteDoc = normalizeMapDocument(updatedRow.map_data);
      store.setActiveCampaign(updatedRow, store.campaignMembers, remoteDoc);
      setStatus("Synced live map update from Organizer.", "info");
    } catch (e) {
      console.warn("Failed to apply realtime map update:", e);
    }
  });

  setStatus(`Loaded campaign "${campaign.title}".`, "success");
}

campSwitcherSelect.addEventListener("change", async (e) => {
  try {
    await activateHostedCampaign(e.target.value);
  } catch (err) {
    setStatus(err.message || "Could not switch campaign.", "error");
  }
});

btnCopyInviteLink.addEventListener("click", async () => {
  if (!store.activeCampaign) return;
  const link = buildInviteUrl(store.activeCampaign.invite_code);
  try {
    await navigator.clipboard.writeText(link);
    setStatus("Invite link copied to clipboard!", "success");
  } catch {
    window.prompt("Copy this campaign invite link:", link);
  }
});

btnCopyDiscordInvite.addEventListener("click", async () => {
  if (!store.activeCampaign) return;
  const link = buildInviteUrl(store.activeCampaign.invite_code);
  const msg = `⚔️ **Join the ${store.activeCampaign.title} Crusade Campaign!**
Click here to sign in with Discord and claim your alliance on the live hex map:
${link}`;
  try {
    await navigator.clipboard.writeText(msg);
    setStatus("Formatted Discord invite message copied!", "success");
  } catch {
    window.prompt("Copy this Discord invite post:", msg);
  }
});

btnOpenHostModal.addEventListener("click", async () => {
  if (!store.user) {
    setStatus("Sign in with Discord first to host a campaign.", "info");
    try {
      await signInWithDiscord();
    } catch (err) {
      setStatus(err.message || "Discord sign-in failed.", "error");
    }
    return;
  }
  hostTitleInput.value = store.map.title || "Season 1: Armageddon";
  hostModalEl.classList.remove("hidden");
});

function closeHostModal() {
  hostModalEl.classList.add("hidden");
}
btnCloseHostModal.addEventListener("click", closeHostModal);
btnCancelHostModal.addEventListener("click", closeHostModal);

btnConfirmHostCampaign.addEventListener("click", async () => {
  if (!store.user) return;
  try {
    btnConfirmHostCampaign.disabled = true;
    setStatus("Creating hosted campaign...", "info");
    const created = await createHostedCampaign({
      user: store.user,
      title: hostTitleInput.value,
      phase: Number.parseInt(hostPhaseSelect.value, 10) || 1,
      mapData: store.map
    });
    closeHostModal();
    const list = await fetchUserCampaigns(store.user.id);
    store.setCampaignList(list);
    await activateHostedCampaign(created.id);
    const link = buildInviteUrl(created.invite_code);
    try {
      await navigator.clipboard.writeText(link);
      setStatus(`Campaign hosted! Invite link copied: ${created.invite_code}`, "success");
    } catch {
      setStatus(`Campaign hosted! Invite code: ${created.invite_code}`, "success");
    }
  } catch (err) {
    setStatus(err.message || "Failed to host campaign.", "error");
  } finally {
    btnConfirmHostCampaign.disabled = false;
  }
});

btnSaveCloud.addEventListener("click", async () => {
  if (!store.activeCampaign || !store.canEditMap()) return;
  try {
    btnSaveCloud.disabled = true;
    setStatus("Saving campaign to cloud...", "info");
    const updated = await saveHostedCampaign(store.activeCampaign.id, {
      title: store.map.title,
      mapData: store.map
    });
    store.setActiveCampaign(updated, store.campaignMembers, null);
    const list = await fetchUserCampaigns(store.user.id);
    store.setCampaignList(list);
    setStatus("Campaign saved & synced to all players!", "success");
  } catch (err) {
    setStatus(err.message || "Failed to save campaign.", "error");
  } finally {
    btnSaveCloud.disabled = false;
  }
});

async function checkPendingInviteLink() {
  if (!pendingInviteCode) return;
  try {
    const camp = await lookupCampaignByInviteCode(pendingInviteCode);
    joinCampNameEl.textContent = camp.title;
    joinCampMetaEl.textContent = `Invite Code: ${camp.invite_code} • Phase ${camp.phase}`;
    joinAuthRequiredEl.classList.toggle("hidden", Boolean(store.user));
    joinMemberFormEl.classList.toggle("hidden", !store.user);
    btnConfirmJoinCampaign.classList.toggle("hidden", !store.user);
    joinModalEl.classList.remove("hidden");
  } catch (err) {
    setStatus(err.message || "Invalid invite link.", "error");
  }
}

function closeJoinModal() {
  joinModalEl.classList.add("hidden");
  const cleanUrl = new URL(window.location.href);
  cleanUrl.searchParams.delete("join");
  window.history.replaceState({}, "", cleanUrl.toString());
  pendingInviteCode = "";
}

btnCloseJoinModal.addEventListener("click", closeJoinModal);
btnCancelJoinModal.addEventListener("click", closeJoinModal);
btnJoinDiscordLogin.addEventListener("click", async () => {
  try {
    await signInWithDiscord();
  } catch (err) {
    setStatus(err.message || "Discord sign-in failed.", "error");
  }
});

btnConfirmJoinCampaign.addEventListener("click", async () => {
  if (!store.user || !pendingInviteCode) return;
  try {
    btnConfirmJoinCampaign.disabled = true;
    const joined = await joinCampaignByInviteCode({
      user: store.user,
      inviteCode: pendingInviteCode
    });
    closeJoinModal();
    const list = await fetchUserCampaigns(store.user.id);
    store.setCampaignList(list);
    await activateHostedCampaign(joined.id);
    setStatus(`Joined campaign "${joined.title}"!`, "success");
  } catch (err) {
    setStatus(err.message || "Could not join campaign.", "error");
  } finally {
    btnConfirmJoinCampaign.disabled = false;
  }
});

async function initAuthAndCampaigns() {
  const { data } = await supabase.auth.getSession();
  const user = data?.session?.user || null;
  if (user) {
    store.setAuthSession(user, extractDiscordProfile(user));
    try {
      const list = await fetchUserCampaigns(user.id);
      store.setCampaignList(list);
    } catch (err) {
      console.warn("Could not load campaigns:", err);
    }
  }
  await checkPendingInviteLink();

  supabase.auth.onAuthStateChange(async (_event, session) => {
    const nextUser = session?.user || null;
    store.setAuthSession(nextUser, extractDiscordProfile(nextUser));
    if (nextUser) {
      try {
        const list = await fetchUserCampaigns(nextUser.id);
        store.setCampaignList(list);
      } catch (err) {
        console.warn("Could not load campaigns on auth change:", err);
      }
      await checkPendingInviteLink();
    }
  });
}

function getRegionName(regionId) {
  if (!regionId) return "Unclaimed";
  const found = store.getRegions().find((r) => r.id === regionId);
  return found ? found.name : regionId;
}

function renderNotifyChannelDropdown() {
  if (!gmNotifyChannelSelect) return;
  const currentChannelId = store.notifyChannelId || "";
  const currentChannelName = store.notifyChannelName || "";
  const channels = Array.isArray(store.guildChannels) ? store.guildChannels : [];

  gmNotifyChannelSelect.innerHTML = "";
  const offOpt = document.createElement("option");
  offOpt.value = "";
  offOpt.textContent = "— Off (No Discord channel posts) —";
  gmNotifyChannelSelect.appendChild(offOpt);

  for (const ch of channels) {
    const opt = document.createElement("option");
    opt.value = ch.id;
    opt.textContent = `#${ch.name}`;
    gmNotifyChannelSelect.appendChild(opt);
  }

  if (currentChannelId && !channels.some((c) => c.id === currentChannelId)) {
    const savedOpt = document.createElement("option");
    savedOpt.value = currentChannelId;
    savedOpt.textContent = currentChannelName ? `#${currentChannelName} (Saved)` : `Channel ID: ${currentChannelId}`;
    gmNotifyChannelSelect.appendChild(savedOpt);
  }

  gmNotifyChannelSelect.value = currentChannelId;
}

gmNotifyChannelSelect?.addEventListener("change", () => {
  const chosenId = gmNotifyChannelSelect.value;
  const matched = (store.guildChannels || []).find((c) => c.id === chosenId);
  const chosenName = matched ? matched.name : (chosenId ? store.notifyChannelName : "");
  store.setDiscordGuildConfig({
    notifyChannelId: chosenId,
    notifyChannelName: chosenName
  });
  if (chosenId) {
    setStatus(`Challenge notifications set to #${chosenName || chosenId}. Click "Save Campaign" to persist.`, "info");
  } else {
    setStatus("Discord challenge notifications disabled.", "info");
  }
});

function renderRoleMappingConfig() {
  const isOrganizer = store.activeCampaign && store.isActualOrganizer() && store.viewMode !== "player";
  gmRoleConfigBoxEl.classList.toggle("hidden", !isOrganizer);
  if (!isOrganizer) return;

  if (document.activeElement !== gmGuildIdInput) gmGuildIdInput.value = store.discordGuildId || "";
  renderNotifyChannelDropdown();
}

let syncedDiscordGuilds = [];

function renderGuildDropdown(guilds = []) {
  const currentVal = store.discordGuildId || "";
  gmGuildSelect.innerHTML = "";
  const ph = document.createElement("option");
  ph.value = "";
  ph.textContent = guilds.length > 0 ? "— Select Discord Server —" : "— Click Sync Roles or enter Server ID —";
  gmGuildSelect.appendChild(ph);

  for (const g of guilds) {
    const opt = document.createElement("option");
    opt.value = g.id;
    opt.textContent = `${g.name} (${g.id})`;
    gmGuildSelect.appendChild(opt);
  }
  if (currentVal && [...gmGuildSelect.options].some((o) => o.value === currentVal)) {
    gmGuildSelect.value = currentVal;
  }
}

gmGuildSelect.addEventListener("change", async () => {
  const chosenId = gmGuildSelect.value;
  if (!chosenId) return;
  gmGuildIdInput.value = chosenId;
  store.setDiscordGuildConfig({ guildId: chosenId });
  await runBotGuildSync(chosenId);
});

async function runBotGuildSync(explicitGuildId = "") {
  try {
    btnSyncBotGuilds.disabled = true;
    setStatus("Syncing servers and roles via Mapageddon bot...", "info");
    const guildIdToUse = (explicitGuildId || gmGuildIdInput.value || store.discordGuildId || "").trim();
    const res = await syncDiscordBotGuildData({
      guildId: guildIdToUse,
      supabaseUserId: store.user?.id || ""
    });
    if (!res) {
      setStatus("Could not reach discord-guild-roles Edge Function yet. You can still set roles manually.", "info");
      return;
    }
    if (Array.isArray(res.guilds)) {
      syncedDiscordGuilds = res.guilds;
      renderGuildDropdown(syncedDiscordGuilds);
    }
    const nextGuildId = res.guildId || guildIdToUse;
    const nextRoles = Array.isArray(res.serverRoles) && res.serverRoles.length > 0 ? res.serverRoles : store.serverRoles;
    const nextChannels = Array.isArray(res.channels) ? res.channels : store.guildChannels;
    const nextMap = { ...(store.roleRegionMap || {}) };
    for (const rName of nextRoles) {
      if (!(rName in nextMap)) {
        const slug = rName.toLowerCase().replace(/[^a-z0-9]+/g, "_");
        nextMap[rName] = store.getRegions().some((reg) => reg.id === slug) ? slug : "";
      }
    }
    const nextNicknames =
      res.memberNicknames && typeof res.memberNicknames === "object" ? { ...res.memberNicknames } : {};
    for (const m of store.campaignMembers || []) {
      const mNick =
        (m.user_id && nextNicknames[m.user_id]) ||
        (m.discord_username && nextNicknames[m.discord_username]) ||
        (m.discord_username && nextNicknames[m.discord_username.toLowerCase()]) ||
        "";
      if (mNick && m.user_id) {
        nextNicknames[m.user_id] = mNick;
      }
    }
    store.setDiscordGuildConfig({
      guildId: nextGuildId,
      serverRoles: nextRoles,
      roleRegionMap: nextMap,
      guildChannels: nextChannels,
      memberNicknames: nextNicknames
    });
    if (Array.isArray(res.roles) && res.roles.length > 0 && store.user) {
      store.setMemberRoles(store.user.id, res.roles);
    }
    renderGuildDropdown(syncedDiscordGuilds);
    setStatus(`Synced ${nextRoles.length} roles and ${nextChannels.length} channels from Discord!`, "success");
  } catch (err) {
    setStatus(err.message || "Bot role sync failed.", "error");
  } finally {
    btnSyncBotGuilds.disabled = false;
  }
}

btnSyncBotGuilds.addEventListener("click", () => runBotGuildSync());

btnSaveRoleConfig.addEventListener("click", () => {
  const parsedRoles = (gmServerRolesInput.value || "").split(",").map((s) => s.trim()).filter(Boolean);
  const nextMap = {};
  for (const r of parsedRoles) {
    if (store.roleRegionMap?.[r]) nextMap[r] = store.roleRegionMap[r];
  }
  store.setDiscordGuildConfig({
    guildId: gmGuildIdInput.value.trim(),
    serverRoles: parsedRoles,
    roleRegionMap: nextMap
  });
  setStatus("Saved Discord server role mapping.", "success");
});

function renderChallengesPanel() {
  const isHosted = Boolean(store.activeCampaign && store.user);
  const eligibleRegionIds = store.getEligibleRegionIdsForUser();
  const canIssueAny = isHosted && eligibleRegionIds.length > 0;
  const isGM = isHosted && store.getActiveRole() === "organizer";

  if (btnEnterChallengeMode) {
    btnEnterChallengeMode.disabled = !canIssueAny;
    btnEnterChallengeMode.classList.toggle("hidden", Boolean(store.challengeMode?.active));
  }
  if (btnCancelChallengeMode) {
    btnCancelChallengeMode.classList.toggle("hidden", !store.challengeMode?.active);
  }
  if (challengeModeStatusEl) {
    if (store.challengeMode?.active) {
      challengeModeStatusEl.classList.remove("hidden");
      challengeModeStatusEl.classList.toggle("tower-active", Boolean(store.challengeMode.launchTowerActive));
      if (store.challengeMode.step === "select_origin") {
        challengeModeStatusEl.textContent =
          "Challenge Mode: Click one of your controlled origin hexes on the map (or press Esc / Cancel).";
      } else {
        const towerTag = store.challengeMode.launchTowerActive ? " [Launch Tower Expanded Range]" : "";
        challengeModeStatusEl.textContent =
          `Origin [${store.challengeMode.originHexKey}]${towerTag}: Click any highlighted target hex (${store.challengeMode.validTargetKeys.length} valid).`;
      }
    } else {
      challengeModeStatusEl.classList.add("hidden");
      challengeModeStatusEl.textContent = "";
    }
  }

  if (!isHosted) {
    roleEligibilityHintEl.textContent = "Sign in & load a hosted campaign to issue or answer challenges.";
  } else if (isGM) {
    roleEligibilityHintEl.textContent = "GM mode: issue challenges or edit, force-resolve, or cancel/delete any challenge.";
  } else if (eligibleRegionIds.length > 0) {
    const names = eligibleRegionIds.map(getRegionName).join(", ");
    roleEligibilityHintEl.textContent = `Eligible via server role for: ${names}. Click Issue Challenge in Inspector.`;
  } else {
    roleEligibilityHintEl.textContent = "No eligible role assigned yet. Ask the GM to assign your Discord server role.";
  }

  const list = store.challenges || [];
  activeChallengesCountEl.textContent = String(list.length);
  challengesListEl.innerHTML = "";

  if (!isHosted) {
    challengesListEl.innerHTML = '<p class="muted">No active hosted campaign.</p>';
    return;
  }

  if (list.length === 0) {
    challengesListEl.innerHTML = '<p class="muted">No challenges issued yet.</p>';
    return;
  }

  for (const chal of list) {
    const card = document.createElement("div");
    card.className = "challenge-card";

    const top = document.createElement("div");
    top.className = "challenge-card-header";
    const statusPill = document.createElement("span");
    statusPill.className = `pill ${chal.status === "OPEN" ? "active" : ""}`;
    statusPill.textContent = chal.status || "OPEN";
    const phaseSpan = document.createElement("span");
    phaseSpan.className = "challenge-meta";
    phaseSpan.textContent = `Phase ${chal.phase || 1}`;
    top.append(statusPill, phaseSpan);

    const matchup = document.createElement("div");
    matchup.className = "challenge-matchup";
    matchup.textContent = `${getRegionName(chal.attacker_region_id)} [${chal.origin_hex}] → ${getRegionName(chal.target_region_id)} [${chal.target_hex}]`;

    const meta = document.createElement("div");
    meta.className = "challenge-meta";
    const defText = chal.defender_name ? ` • Defender: ${chal.defender_name}` : " • Awaiting Defender";
    meta.textContent = `By ${chal.attacker_name || "Commander"}${defText}`;

    card.append(top, matchup, meta);

    if (chal.status === "OPEN" && store.canAnswerChallenge(chal)) {
      const actions = document.createElement("div");
      actions.className = "challenge-actions";

      if (!chal.defender_user_id) {
        const answerBtn = document.createElement("button");
        answerBtn.type = "button";
        answerBtn.className = "btn btn-discord btn-sm";
        answerBtn.textContent = "Answer Challenge";
        answerBtn.addEventListener("click", async () => {
          try {
            const profile = store.userProfile || extractDiscordProfile(store.user);
            await updateCampaignChallenge(chal.id, {
              defender_user_id: store.user.id,
              defender_name: profile?.username || "Defender"
            });
            await refreshCampaignChallenges(store.activeCampaign.id);
            setStatus(`You stepped up to defend [${chal.target_hex}]!`, "success");
          } catch (err) {
            setStatus(err.message || "Could not answer challenge.", "error");
          }
        });
        actions.appendChild(answerBtn);
      }

      const attWinBtn = document.createElement("button");
      attWinBtn.type = "button";
      attWinBtn.className = "btn btn-secondary btn-sm";
      attWinBtn.textContent = `Attacker Wins (${chal.target_hex})`;
      attWinBtn.addEventListener("click", async () => {
        try {
          if (store.map.hexes[chal.target_hex] && chal.attacker_region_id) {
            store.setHexControl(chal.target_hex, chal.attacker_region_id);
          }
          await updateCampaignChallenge(chal.id, { status: "RESOLVED", winner_side: "attacker" });
          if (store.activeCampaign) await saveHostedCampaign(store.activeCampaign.id, { mapData: store.map });
          await refreshCampaignChallenges(store.activeCampaign.id);
          await dispatchChallengeDiscordPost({
            eventType: "RESOLVED",
            challenge: chal,
            winnerRegionName: getRegionName(chal.attacker_region_id)
          });
          setStatus(`Resolved: Attacker claimed ${chal.target_hex}.`, "success");
        } catch (err) {
          setStatus(err.message || "Could not resolve challenge.", "error");
        }
      });

      const defWinBtn = document.createElement("button");
      defWinBtn.type = "button";
      defWinBtn.className = "btn btn-secondary btn-sm";
      defWinBtn.textContent = `Defender Wins (${chal.origin_hex})`;
      defWinBtn.addEventListener("click", async () => {
        try {
          if (store.map.hexes[chal.origin_hex] && chal.target_region_id) {
            store.setHexControl(chal.origin_hex, chal.target_region_id);
          }
          await updateCampaignChallenge(chal.id, { status: "RESOLVED", winner_side: "defender" });
          if (store.activeCampaign) await saveHostedCampaign(store.activeCampaign.id, { mapData: store.map });
          await refreshCampaignChallenges(store.activeCampaign.id);
          await dispatchChallengeDiscordPost({
            eventType: "RESOLVED",
            challenge: chal,
            winnerRegionName: getRegionName(chal.target_region_id)
          });
          setStatus(`Resolved: Defender held ${chal.target_hex} / took ${chal.origin_hex}.`, "success");
        } catch (err) {
          setStatus(err.message || "Could not resolve challenge.", "error");
        }
      });

      actions.append(attWinBtn, defWinBtn);
      card.appendChild(actions);
    }

    if (isGM) {
      const gmBar = document.createElement("div");
      gmBar.className = "gm-challenge-toolbar";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "btn btn-secondary btn-sm";
      editBtn.textContent = "Edit";
      editBtn.addEventListener("click", () => openEditChallengeModal(chal));

      const forceAttBtn = document.createElement("button");
      forceAttBtn.type = "button";
      forceAttBtn.className = "btn btn-secondary btn-sm";
      forceAttBtn.textContent = "Force Attacker";
      forceAttBtn.addEventListener("click", async () => {
        try {
          if (store.map.hexes[chal.target_hex] && chal.attacker_region_id) {
            store.setHexControl(chal.target_hex, chal.attacker_region_id);
          }
          await updateCampaignChallenge(chal.id, { status: "RESOLVED", winner_side: "attacker" });
          if (store.activeCampaign) await saveHostedCampaign(store.activeCampaign.id, { mapData: store.map });
          await refreshCampaignChallenges(store.activeCampaign.id);
          await dispatchChallengeDiscordPost({
            eventType: "RESOLVED",
            challenge: chal,
            winnerRegionName: getRegionName(chal.attacker_region_id)
          });
          setStatus(`GM force-resolved: Attacker claimed ${chal.target_hex}.`, "success");
        } catch (err) {
          setStatus(err.message || "Could not force-resolve challenge.", "error");
        }
      });

      const forceDefBtn = document.createElement("button");
      forceDefBtn.type = "button";
      forceDefBtn.className = "btn btn-secondary btn-sm";
      forceDefBtn.textContent = "Force Defender";
      forceDefBtn.addEventListener("click", async () => {
        try {
          if (store.map.hexes[chal.origin_hex] && chal.target_region_id) {
            store.setHexControl(chal.origin_hex, chal.target_region_id);
          }
          await updateCampaignChallenge(chal.id, { status: "RESOLVED", winner_side: "defender" });
          if (store.activeCampaign) await saveHostedCampaign(store.activeCampaign.id, { mapData: store.map });
          await refreshCampaignChallenges(store.activeCampaign.id);
          await dispatchChallengeDiscordPost({
            eventType: "RESOLVED",
            challenge: chal,
            winnerRegionName: getRegionName(chal.target_region_id)
          });
          setStatus(`GM force-resolved: Defender held ${chal.target_hex}.`, "success");
        } catch (err) {
          setStatus(err.message || "Could not force-resolve challenge.", "error");
        }
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-secondary btn-sm";
      delBtn.textContent = "Cancel / Delete";
      delBtn.addEventListener("click", async () => {
        if (!window.confirm(`Cancel and delete challenge [${chal.origin_hex}] → [${chal.target_hex}]?`)) return;
        try {
          delBtn.disabled = true;
          await deleteCampaignChallenge(chal.id);
          store.markChallengeDeleted(chal.id);
          setStatus("Challenge deleted.", "success");
        } catch (err) {
          setStatus(
            `Delete failed: ${err?.message || "Could not delete challenge from server."}`,
            "error"
          );
        } finally {
          delBtn.disabled = false;
        }
      });

      gmBar.append(editBtn, forceAttBtn, forceDefBtn, delBtn);
      card.appendChild(gmBar);
    }

    challengesListEl.appendChild(card);
  }
}


async function dispatchChallengeDiscordPost({ eventType, challenge, winnerRegionName = "" }) {
  const channelId = store.notifyChannelId || store.map?.discordConfig?.notifyChannelId || "";
  if (!channelId || !store.activeCampaign) return;

  const campTitle = store.activeCampaign.title || store.map?.title || "Crusade Campaign";
  const attackerDisplay =
    store.memberNicknames?.[challenge.attacker_user_id] ||
    store.memberNicknames?.[challenge.attacker_name] ||
    challenge.attacker_name ||
    "Commander";
  const defenderDisplay =
    (challenge.defender_user_id && store.memberNicknames?.[challenge.defender_user_id]) ||
    (challenge.defender_name && store.memberNicknames?.[challenge.defender_name]) ||
    challenge.defender_name ||
    "Defender";
  const attackerRegion = getRegionName(challenge.attacker_region_id);
  const defenderRegion = getRegionName(challenge.target_region_id);
  const mapUrl = window.location.origin + window.location.pathname;

  let embed;
  if (eventType === "ISSUED") {
    embed = {
      title: `⚔️ Territory Challenge Issued — ${campTitle}`,
      description: `**${attackerRegion}** (\`${challenge.origin_hex}\`) has challenged **${defenderRegion}** (\`${challenge.target_hex}\`)!`,
      color: 0xf59e0b,
      fields: [
        { name: "Challenger", value: attackerDisplay, inline: true },
        { name: "Phase", value: `Phase ${challenge.phase || 1}`, inline: true },
        { name: "Contested Hex", value: `\`${challenge.target_hex}\``, inline: true }
      ],
      footer: { text: `Mapageddon GxG • Open map: ${mapUrl}` }
    };
  } else {
    embed = {
      title: `🏆 Territory Challenge Resolved — ${campTitle}`,
      description: `**${winnerRegionName}** won the battle for \`${challenge.target_hex}\` (${attackerRegion} vs ${defenderRegion})!`,
      color: 0x22c55e,
      fields: [
        { name: "Challenger", value: attackerDisplay, inline: true },
        { name: "Defender", value: defenderDisplay, inline: true },
        { name: "Phase", value: `Phase ${challenge.phase || 1}`, inline: true }
      ],
      footer: { text: `Mapageddon GxG • Map updated live` }
    };
  }

  const res = await postDiscordChallengeNotification({ channelId, embed });
  if (!res?.ok && !res?.skipped) {
    console.warn("Discord challenge notification warning:", res?.error);
  }
}

async function refreshCampaignChallenges(campaignId) {
  if (!campaignId) {
    store.setChallenges([]);
    return;
  }
  const rows = await fetchCampaignChallenges(campaignId);
  store.setChallenges(rows);
}

function populateRegionSelect(selectEl, selectedValue = "", includeEmpty = false) {
  if (!selectEl) return;
  selectEl.innerHTML = "";
  if (includeEmpty) {
    const emptyOpt = document.createElement("option");
    emptyOpt.value = "";
    emptyOpt.textContent = "Unclaimed / None";
    selectEl.appendChild(emptyOpt);
  }
  for (const reg of store.getRegions()) {
    const opt = document.createElement("option");
    opt.value = reg.id;
    opt.textContent = reg.name;
    selectEl.appendChild(opt);
  }
  selectEl.value = selectedValue || "";
}

function openEditChallengeModal(chal) {
  if (!chal || store.getActiveRole() !== "organizer") return;
  editingChallengeId = chal.id;
  populateRegionSelect(editChalAttackerRegionSelect, chal.attacker_region_id || "", true);
  populateRegionSelect(editChalTargetRegionSelect, chal.target_region_id || "", true);
  editChalOriginHexInput.value = chal.origin_hex || "";
  editChalTargetHexInput.value = chal.target_hex || "";
  editChalPhaseSelect.value = String(chal.phase || 1);
  editChalStatusSelect.value = chal.status || "OPEN";
  editChallengeModalEl?.classList.remove("hidden");
}

function closeEditChallengeModal() {
  editingChallengeId = null;
  editChallengeModalEl?.classList.add("hidden");
}

btnCloseEditChallengeModal?.addEventListener("click", closeEditChallengeModal);
btnCancelEditChallengeModal?.addEventListener("click", closeEditChallengeModal);

btnSaveEditChallenge?.addEventListener("click", async () => {
  if (!editingChallengeId || !store.activeCampaign || store.getActiveRole() !== "organizer") return;
  const originHex = (editChalOriginHexInput.value || "").trim();
  const targetHex = (editChalTargetHexInput.value || "").trim();
  if (!originHex || !targetHex) {
    setStatus("Origin hex and target hex are required.", "error");
    return;
  }

  try {
    btnSaveEditChallenge.disabled = true;
    await updateCampaignChallenge(editingChallengeId, {
      attacker_region_id: editChalAttackerRegionSelect.value || "",
      target_region_id: editChalTargetRegionSelect.value || "",
      origin_hex: originHex,
      target_hex: targetHex,
      phase: Number.parseInt(editChalPhaseSelect.value, 10) || 1,
      status: editChalStatusSelect.value || "OPEN"
    });
    closeEditChallengeModal();
    await refreshCampaignChallenges(store.activeCampaign.id);
    setStatus("Updated challenge details.", "success");
  } catch (err) {
    setStatus(err.message || "Could not update challenge.", "error");
  } finally {
    btnSaveEditChallenge.disabled = false;
  }
});

function renderInspector() {
  const key = store.selectedHexKey;
  const hex = key ? store.map.hexes[key] : null;

  if (!hex) {
    inspectorEmptyEl.classList.remove("hidden");
    inspectorContentEl.classList.add("hidden");
    return;
  }

  inspectorEmptyEl.classList.add("hidden");
  inspectorContentEl.classList.remove("hidden");

  inspKeyEl.textContent = hex.key;
  inspCoordsEl.textContent = `Col ${hex.c}, Row ${hex.r}`;
  inspTerrainSelect.value = hex.terrain;

  const controlVal = hex.state.control || "";
  if (controlVal && ![...inspControlSelect.options].some((o) => o.value === controlVal)) {
    const customOpt = document.createElement("option");
    customOpt.value = controlVal;
    customOpt.textContent = controlVal;
    inspControlSelect.appendChild(customOpt);
  }
  inspControlSelect.value = controlVal;

  inspRevealedBtn.textContent = hex.state.revealed ? "Revealed (click to hide)" : "Hidden Fog (click to reveal)";
  inspRevealedBtn.classList.toggle("active", hex.state.revealed);

  inspContestedBtn.textContent = hex.state.contested ? "Contested (click to clear)" : "Uncontested";
  inspContestedBtn.classList.toggle("active", Boolean(hex.state.contested));

  inspFeatureCount.textContent = String(hex.features.length);
  inspFeatureList.innerHTML = "";
  if (hex.features.length === 0) {
    const emptyLi = document.createElement("li");
    emptyLi.textContent = "No features on this hex.";
    emptyLi.style.color = "var(--text-secondary)";
    inspFeatureList.appendChild(emptyLi);
  } else {
    for (const feat of hex.features) {
      const preset = getFeaturePreset(feat.presetId, store.presetPack);
      const li = document.createElement("li");

      const iconSpan = document.createElement("span");
      iconSpan.textContent = preset ? preset.icon : "★";

      const nameInput = document.createElement("input");
      nameInput.type = "text";
      nameInput.className = "feature-name-input";
      nameInput.value = feat.name || (preset ? preset.name : feat.presetId);
      nameInput.title = "Edit feature / landmark label";
      nameInput.addEventListener("change", () => {
        store.renameHexFeature(hex.key, feat.id, nameInput.value.trim() || (preset ? preset.name : feat.presetId));
      });

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "btn-remove-feature";
      removeBtn.textContent = "✕";
      removeBtn.title = "Remove feature";
      removeBtn.addEventListener("click", () => {
        store.removeHexFeature(hex.key, feat.id);
      });

      li.append(iconSpan, nameInput, removeBtn);
      inspFeatureList.appendChild(li);
    }
  }

  if (document.activeElement !== inspPlayerNotes) inspPlayerNotes.value = hex.state.playerNotes || "";
  if (document.activeElement !== inspGmNotes) inspGmNotes.value = hex.state.gmNotes || "";
}

function syncUI() {
  const { width, height, orientation } = store.map.grid;
  const totalHexes = width * height;
  const prevGridSig = renderer.initializedGridKey;

  if (document.activeElement !== mapTitleInput) mapTitleInput.value = store.map.title;
  if (document.activeElement !== resizeWidthInput) resizeWidthInput.value = String(width);
  if (document.activeElement !== resizeHeightInput) resizeHeightInput.value = String(height);

  gridMetaEl.textContent = `Grid: ${width}×${height} (${totalHexes} hexes • ${orientation.toUpperCase()} Vertical)`;

  const isPainting = store.mode === "paint" || store.mode === "feature" || store.mode === "region";
  modeSelectBtn.classList.toggle("active", store.mode === "select");
  modePaintBtn.classList.toggle("active", store.mode === "paint");
  modeRegionBtn.classList.toggle("active", store.mode === "region");
  modeFeatureBtn.classList.toggle("active", store.mode === "feature");
  svgViewportEl.classList.toggle("is-painting", isPainting);

  if (store.mode === "paint") {
    modeHint.textContent = "Paint Terrain: click or hold & drag across hexes to paint terrain.";
  } else if (store.mode === "region") {
    modeHint.textContent = "Paint Region: click or hold & drag across hexes to assign the active region.";
  } else if (store.mode === "feature") {
    modeHint.textContent = "Place Feature: click or hold & drag across hexes to stamp features.";
  } else {
    modeHint.textContent = "Select / Pan: click a hex to inspect; click & drag anywhere on the map to pan.";
  }

  for (const btn of terrainPaletteEl.querySelectorAll(".palette-item")) {
    btn.classList.toggle("selected", btn.dataset.terrainId === store.activeTerrainId);
  }
  for (const btn of featurePaletteEl.querySelectorAll(".palette-item")) {
    btn.classList.toggle("selected", btn.dataset.featureId === store.activeFeaturePresetId);
  }

  const isPlayerPreview = store.isActualOrganizer() && store.viewMode === "player";
  const canEdit = store.canEditMap();

  if (btnViewGm) btnViewGm.classList.toggle("active", !isPlayerPreview);
  if (btnViewPlayer) btnViewPlayer.classList.toggle("active", isPlayerPreview);

  if (inspGmNotesGroupEl) {
    inspGmNotesGroupEl.classList.toggle("hidden", isPlayerPreview);
  }
  if (inspTerrainSelect) inspTerrainSelect.disabled = !canEdit;
  if (inspControlSelect) inspControlSelect.disabled = !canEdit;
  if (inspRevealedBtn) inspRevealedBtn.disabled = !canEdit;
  if (inspContestedBtn) inspContestedBtn.disabled = !canEdit;
  if (inspGmNotes) inspGmNotes.readOnly = !canEdit;

  renderAuthAndCampaignHub();
  renderRoleMappingConfig();
  renderChallengesPanel();
  renderRegionControls();
  renderOverlayControls();
  renderer.render(store.map, store.presetPack, store.selectedHexKey, store.overlays, store.challengeMode);

  if (!view.initialized || prevGridSig !== `${width}x${height}`) {
    resetViewport(true);
  }

  renderInspector();
}

mapTitleInput.addEventListener("input", (e) => store.setMapTitle(e.target.value));
modeSelectBtn.addEventListener("click", () => store.setMode("select"));
modePaintBtn.addEventListener("click", () => store.setMode("paint"));
modeRegionBtn.addEventListener("click", () => store.setMode("region"));
modeFeatureBtn.addEventListener("click", () => store.setMode("feature"));

btnApplyResize.addEventListener("click", () => {
  const targetW = Number.parseInt(resizeWidthInput.value, 10);
  const targetH = Number.parseInt(resizeHeightInput.value, 10);

  if (!Number.isInteger(targetW) || !Number.isInteger(targetH)) {
    setStatus("Enter valid integer width and height values.", "error");
    return;
  }

  const analysis = analyzeGridResize(store.map, targetW, targetH);
  if (analysis.oldWidth === targetW && analysis.oldHeight === targetH) {
    setStatus(`Grid is already ${targetW}×${targetH}.`, "info");
    return;
  }

  if (analysis.isShrinking) {
    const detail =
      analysis.removedWithContentCount > 0
        ? ` (${analysis.removedWithContentCount} with terrain, features, or notes)`
        : "";
    const confirmed = window.confirm(
      `Shrinking from ${analysis.oldWidth}×${analysis.oldHeight} to ${targetW}×${targetH} will remove ${analysis.removedCount} hexes outside the new bounds${detail}. Continue?`
    );
    if (!confirmed) {
      resizeWidthInput.value = String(analysis.oldWidth);
      resizeHeightInput.value = String(analysis.oldHeight);
      setStatus("Grid resize cancelled.", "info");
      return;
    }
  }

  try {
    store.resizeGrid(targetW, targetH);
    setStatus(`Resized grid to ${targetW}×${targetH} (${targetW * targetH} hexes).`, "success");
  } catch (err) {
    setStatus(err.message || "Could not resize grid.", "error");
  }
});

btnRevealAll.addEventListener("click", () => {
  store.setAllFogRevealed(true);
  setStatus(`All ${store.map.grid.width * store.map.grid.height} hexes revealed.`, "success");
});

btnHideAll.addEventListener("click", () => {
  store.setAllFogRevealed(false);
  setStatus(`All ${store.map.grid.width * store.map.grid.height} hexes set to hidden (fog of war).`, "success");
});

btnNewMap.addEventListener("click", () => {
  store.resetToBlankMap();
  setStatus("Created a fresh 17×17 blank map (289 hexes).", "success");
});

btnExportJson.addEventListener("click", () => {
  exportMapToJsonFile(store.map, store.presetPack.id);
  setStatus("Exported map JSON.", "success");
});

btnExportPng.addEventListener("click", () => openPngExportModal());

inputImportJson.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;

  try {
    const importedMap = await importMapFromJsonFile(file);
    store.replaceMap(importedMap);
    setStatus(
      `Imported "${importedMap.title}" (${importedMap.grid.width}×${importedMap.grid.height}) successfully.`,
      "success"
    );
  } catch (err) {
    setStatus(err.message || "Failed to import JSON.", "error");
  } finally {
    inputImportJson.value = "";
  }
});

inspTerrainSelect.addEventListener("change", (e) => {
  if (!store.selectedHexKey) return;
  store.setHexTerrain(store.selectedHexKey, e.target.value);
});

inspControlSelect.addEventListener("change", (e) => {
  if (!store.selectedHexKey) return;
  store.setHexControl(store.selectedHexKey, e.target.value);
});

inspRevealedBtn.addEventListener("click", () => {
  if (!store.selectedHexKey) return;
  store.toggleHexRevealed(store.selectedHexKey);
});

inspContestedBtn.addEventListener("click", () => {
  if (!store.selectedHexKey) return;
  store.toggleHexContested(store.selectedHexKey);
});

inspPlayerNotes.addEventListener("input", (e) => {
  if (!store.selectedHexKey) return;
  store.updateHexNotes(store.selectedHexKey, { playerNotes: e.target.value });
});

inspGmNotes.addEventListener("input", (e) => {
  if (!store.selectedHexKey) return;
  store.updateHexNotes(store.selectedHexKey, { gmNotes: e.target.value });
});

window.addEventListener("error", (ev) => {
  setStatus(`Script error: ${ev.message || "Unknown error"}`, "error");
});
window.addEventListener("unhandledrejection", (ev) => {
  setStatus(`Unhandled error: ${ev.reason?.message || ev.reason || "Promise rejected"}`, "error");
});

try {
  try {
    const savedViewMode = localStorage.getItem("mapageddon.v3.2.5.viewMode");
    if (savedViewMode === "player" || savedViewMode === "gm") {
      store.viewMode = savedViewMode;
    }
  } catch {
    // ignore
  }
  initCollapsibleSections();
  initSidebarCollapseControls();
  initPresetLists();
  store.subscribe(() => {
    try {
      syncUI();
    } catch (err) {
      console.error("syncUI error:", err);
      setStatus(`UI sync error: ${err.message}`, "error");
    }
  });
  syncUI();
  initAuthAndCampaigns();
} catch (err) {
  console.error("Startup error:", err);
  setStatus(`Startup error: ${err.message}`, "error");
}
