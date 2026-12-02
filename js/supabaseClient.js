/**
 * Supabase client & Campaign Hosting service for Mapageddon GxG v3.2.
 * Uses ESM bundle from jsDelivr so zero build step is needed on GitHub Pages.
 */

import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

export const SUPABASE_URL = "https://pvoopozemhlervduaylb.supabase.co";
export const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_-JS_Pn9LjDyCC-XLKdxN1A_yg-kqTlZ";

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});

/**
 * Initiates Discord OAuth sign-in, preserving any ?join= invite code in the redirect URL.
 */
export async function signInWithDiscord() {
  const redirectUrl = new URL(window.location.href);
  redirectUrl.hash = "";
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "discord",
    options: {
      redirectTo: redirectUrl.toString()
    }
  });
  if (error) throw error;
}

export async function signOutUser() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function getCurrentUser() {
  const { data, error } = await supabase.auth.getUser();
  if (error) return null;
  return data?.user || null;
}

export function extractDiscordProfile(user) {
  if (!user) return null;
  const meta = user.user_metadata || {};
  const username =
    meta.custom_claims?.global_name ||
    meta.full_name ||
    meta.name ||
    meta.preferred_username ||
    user.email ||
    "Commander";
  const avatar = meta.avatar_url || meta.picture || "";
  return {
    id: user.id,
    username,
    avatar
  };
}

function generateInviteCode(title = "ARMAGEDDON") {
  const prefix = (title || "MAP")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, 8) || "CRUSADE";
  const suffix = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${suffix}`;
}

/**
 * Lists all campaigns where the user is either the owner or a joined member.
 */
export async function fetchUserCampaigns(userId) {
  if (!userId) return [];

  const { data: memberships, error: memErr } = await supabase
    .from("campaign_members")
    .select("campaign_id, role, alliance, faction_name")
    .eq("user_id", userId);

  if (memErr) throw memErr;

  const { data: owned, error: ownErr } = await supabase
    .from("campaigns")
    .select("id, owner_id, title, invite_code, phase, updated_at")
    .eq("owner_id", userId)
    .order("updated_at", { ascending: false });

  if (ownErr) throw ownErr;

  const memberMap = new Map();
  for (const m of memberships || []) {
    memberMap.set(m.campaign_id, m);
  }

  const campaignIds = Array.from(
    new Set([...(owned || []).map((c) => c.id), ...memberMap.keys()])
  );

  if (campaignIds.length === 0) return [];

  const { data: allCampaigns, error: campErr } = await supabase
    .from("campaigns")
    .select("id, owner_id, title, invite_code, phase, updated_at")
    .in("id", campaignIds)
    .order("updated_at", { ascending: false });

  if (campErr) throw campErr;

  return (allCampaigns || []).map((c) => {
    const mem = memberMap.get(c.id);
    const isOwner = c.owner_id === userId;
    return {
      ...c,
      role: isOwner ? "organizer" : mem?.role || "player",
      alliance: mem?.alliance || "",
      faction_name: mem?.faction_name || ""
    };
  });
}

/**
 * Loads a single campaign with its full map_data JSON and member roster.
 */
export async function loadCampaignById(campaignId) {
  const { data: campaign, error } = await supabase
    .from("campaigns")
    .select("*")
    .eq("id", campaignId)
    .single();

  if (error) throw error;

  const { data: members, error: memErr } = await supabase
    .from("campaign_members")
    .select("*")
    .eq("campaign_id", campaignId)
    .order("joined_at", { ascending: true });

  if (memErr) throw memErr;

  return {
    campaign,
    members: members || []
  };
}

/**
 * Creates a new hosted campaign from the current MapDocument JSON and registers the creator as organizer.
 */
export async function createHostedCampaign({ user, title, phase = 1, mapData, organizerAlliance = "", organizerFaction = "" }) {
  const profile = extractDiscordProfile(user);
  const cleanTitle = (title || mapData?.title || "Untitled Crusade").trim();
  const inviteCode = generateInviteCode(cleanTitle);

  const { data: created, error } = await supabase
    .from("campaigns")
    .insert({
      owner_id: user.id,
      title: cleanTitle,
      invite_code: inviteCode,
      phase: Number(phase) || 1,
      map_data: {
        ...mapData,
        title: cleanTitle
      }
    })
    .select("*")
    .single();

  if (error) throw error;

  const { error: memErr } = await supabase
    .from("campaign_members")
    .upsert(
      {
        campaign_id: created.id,
        user_id: user.id,
        discord_username: profile.username,
        discord_avatar: profile.avatar,
        faction_name: organizerFaction.trim(),
        alliance: organizerAlliance.trim(),
        role: "organizer"
      },
      { onConflict: "campaign_id,user_id" }
    );

  if (memErr) throw memErr;

  return created;
}

/**
 * Saves updated map_data JSON (and optional title/phase) to an existing hosted campaign.
 */
export async function saveHostedCampaign(campaignId, { title, phase, mapData }) {
  const patch = {
    updated_at: new Date().toISOString()
  };
  if (typeof title === "string" && title.trim()) {
    patch.title = title.trim();
  }
  if (Number.isInteger(phase)) {
    patch.phase = phase;
  }
  if (mapData) {
    patch.map_data = mapData;
  }

  const { data, error } = await supabase
    .from("campaigns")
    .update(patch)
    .eq("id", campaignId)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

/**
 * Looks up a campaign by its shareable invite_code.
 */
export async function lookupCampaignByInviteCode(inviteCode) {
  const code = String(inviteCode || "").trim().toUpperCase();
  if (!code) throw new Error("Invite code is empty.");

  const { data, error } = await supabase
    .from("campaigns")
    .select("id, owner_id, title, invite_code, phase, created_at")
    .eq("invite_code", code)
    .single();

  if (error) {
    throw new Error(`No campaign found for invite code "${code}".`);
  }
  return data;
}

/**
 * Joins an authenticated Discord user into a campaign by invite code.
 */
export async function joinCampaignByInviteCode({ user, inviteCode, alliance = "", factionName = "" }) {
  const target = await lookupCampaignByInviteCode(inviteCode);
  const profile = extractDiscordProfile(user);
  const role = target.owner_id === user.id ? "organizer" : "player";

  const { error } = await supabase
    .from("campaign_members")
    .upsert(
      {
        campaign_id: target.id,
        user_id: user.id,
        discord_username: profile.username,
        discord_avatar: profile.avatar,
        faction_name: factionName.trim(),
        alliance: alliance.trim(),
        role
      },
      { onConflict: "campaign_id,user_id" }
    );

  if (error) throw error;
  return target;
}

/**
 * Subscribes to live map updates for an active hosted campaign via Supabase Realtime.
 */
export function subscribeToCampaignUpdates(campaignId, onRemoteCampaignUpdate) {
  const channel = supabase
    .channel(`campaign_${campaignId}`)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "campaigns",
        filter: `id=eq.${campaignId}`
      },
      (payload) => {
        if (payload?.new) {
          onRemoteCampaignUpdate(payload.new);
        }
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}


export async function syncDiscordBotGuildData({ guildId = "", discordUserId = "" } = {}) {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const userAccessToken = sessionData?.session?.provider_token || "";
    const meta = sessionData?.session?.user?.user_metadata || {};
    const resolvedDiscordId = String(
      discordUserId || meta.provider_id || meta.sub || ""
    ).trim();

    const { data, error } = await supabase.functions.invoke("discord-guild-roles", {
      body: {
        guildId: String(guildId || "").trim(),
        discordUserId: resolvedDiscordId,
        userAccessToken
      }
    });
    if (error) {
      throw new Error(error.message || "Edge function discord-guild-roles failed.");
    }
    return data || null;
  } catch (err) {
    console.warn("Discord bot guild sync warning:", err);
    return null;
  }
}

export async function fetchDiscordGuildRoles({ guildId, discordUserId }) {
  const res = await syncDiscordBotGuildData({ guildId, discordUserId });
  if (Array.isArray(res?.roles)) {
    return res.roles;
  }
  return null;
}

export async function fetchCampaignChallenges(campaignId) {
  if (!campaignId) return [];
  const { data, error } = await supabase
    .from("challenges")
    .select("*")
    .eq("campaign_id", campaignId)
    .order("created_at", { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function createCampaignChallenge(payload) {
  const { data, error } = await supabase
    .from("challenges")
    .insert(payload)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function updateCampaignChallenge(challengeId, patch) {
  const { data, error } = await supabase
    .from("challenges")
    .update({
      ...patch,
      updated_at: new Date().toISOString()
    })
    .eq("id", challengeId)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export function subscribeToChallengeUpdates(campaignId, onChallengeChange) {
  const channel = supabase
    .channel(`challenges_${campaignId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "challenges",
        filter: `campaign_id=eq.${campaignId}`
      },
      (payload) => {
        if (onChallengeChange) {
          onChallengeChange(payload);
        }
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
