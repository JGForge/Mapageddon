/**
 * Supabase client & Campaign Hosting service for Mapageddon GxG v3.2.1.
 * Includes explicit error formatting and schema-safe upserts so 403 / RLS errors surface clearly.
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

function formatSupabaseError(err, fallbackMsg) {
  if (!err) return new Error(fallbackMsg);
  const status = err.status || err.code || "";
  const msg = err.message || err.details || err.hint || fallbackMsg;
  if (String(status) === "403" || String(err.code) === "42501" || /permission denied|row-level security/i.test(msg)) {
    return new Error(
      `Supabase permission/RLS error (${status || "403"}): ${msg}. Run supabase/rls_fix_v3_2_1.sql in your Supabase SQL Editor.`
    );
  }
  return new Error(msg);
}

export async function signInWithDiscord() {
  const redirectUrl = new URL(window.location.href);
  redirectUrl.hash = "";
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "discord",
    options: {
      redirectTo: redirectUrl.toString()
    }
  });
  if (error) throw formatSupabaseError(error, "Discord sign-in failed.");
}

export async function signOutUser() {
  const { error } = await supabase.auth.signOut();
  if (error) throw formatSupabaseError(error, "Sign-out failed.");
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
  const discordId = String(meta.provider_id || meta.sub || "").trim();
  const rawHandle = String(meta.preferred_username || meta.user_name || meta.name || username || "").trim();
  return { id: user.id, discordId, handle: rawHandle, username, avatar };
}

function generateInviteCode(title = "ARMAGEDDON") {
  const prefix = (title || "MAP").toUpperCase().replace(/[^A-Z0-9]+/g, "").slice(0, 8) || "CRUSADE";
  const suffix = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${suffix}`;
}

export async function fetchUserCampaigns(userId) {
  if (!userId) return [];

  const { data: memberships, error: memErr } = await supabase
    .from("campaign_members")
    .select("campaign_id, role, alliance, faction_name")
    .eq("user_id", userId);
  if (memErr) throw formatSupabaseError(memErr, "Could not fetch campaign memberships.");

  const { data: owned, error: ownErr } = await supabase
    .from("campaigns")
    .select("id, owner_id, title, invite_code, phase, updated_at")
    .eq("owner_id", userId)
    .order("updated_at", { ascending: false });
  if (ownErr) throw formatSupabaseError(ownErr, "Could not fetch owned campaigns.");

  const memberMap = new Map();
  for (const m of memberships || []) memberMap.set(m.campaign_id, m);

  const campaignIds = Array.from(new Set([...(owned || []).map((c) => c.id), ...memberMap.keys()]));
  if (campaignIds.length === 0) return [];

  const { data: allCampaigns, error: campErr } = await supabase
    .from("campaigns")
    .select("id, owner_id, title, invite_code, phase, updated_at")
    .in("id", campaignIds)
    .order("updated_at", { ascending: false });
  if (campErr) throw formatSupabaseError(campErr, "Could not load campaigns list.");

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

export async function loadCampaignById(campaignId) {
  const { data: campaign, error } = await supabase
    .from("campaigns")
    .select("*")
    .eq("id", campaignId)
    .single();
  if (error) throw formatSupabaseError(error, "Could not load campaign.");

  const { data: members, error: memErr } = await supabase
    .from("campaign_members")
    .select("*")
    .eq("campaign_id", campaignId)
    .order("joined_at", { ascending: true });
  if (memErr) throw formatSupabaseError(memErr, "Could not load campaign roster.");

  return { campaign, members: members || [] };
}

/**
 * Creates a new hosted campaign (Campaign Name + Phase only) and registers creator as organizer.
 */
export async function createHostedCampaign({ user, title, phase = 1, mapData }) {
  const { data: sessionData } = await supabase.auth.getSession();
  const activeUser = sessionData?.session?.user || user;
  if (!activeUser?.id) {
    throw new Error("You must be signed in with Discord to host a campaign.");
  }

  const profile = extractDiscordProfile(activeUser);
  const cleanTitle = (title || mapData?.title || "Untitled Crusade").trim();
  const inviteCode = generateInviteCode(cleanTitle);

  const { data: created, error } = await supabase
    .from("campaigns")
    .insert({
      owner_id: activeUser.id,
      title: cleanTitle,
      invite_code: inviteCode,
      phase: Number(phase) || 1,
      map_data: { ...mapData, title: cleanTitle }
    })
    .select("*")
    .single();
  if (error) throw formatSupabaseError(error, "Failed to create campaign.");

  const { error: memErr } = await supabase
    .from("campaign_members")
    .upsert(
      {
        campaign_id: created.id,
        user_id: activeUser.id,
        discord_username: profile.username,
        discord_avatar: profile.avatar,
        faction_name: "",
        alliance: "",
        role: "organizer"
      },
      { onConflict: "campaign_id,user_id" }
    );
  if (memErr) throw formatSupabaseError(memErr, "Campaign created, but failed to add organizer to roster.");

  return created;
}

export async function saveHostedCampaign(campaignId, { title, phase, mapData }) {
  const patch = { updated_at: new Date().toISOString() };
  if (typeof title === "string" && title.trim()) patch.title = title.trim();
  if (Number.isInteger(phase)) patch.phase = phase;
  if (mapData) patch.map_data = mapData;

  const { data, error } = await supabase
    .from("campaigns")
    .update(patch)
    .eq("id", campaignId)
    .select("*")
    .single();
  if (error) throw formatSupabaseError(error, "Failed to save campaign.");
  return data;
}

export async function lookupCampaignByInviteCode(inviteCode) {
  const code = String(inviteCode || "").trim().toUpperCase();
  if (!code) throw new Error("Invite code is empty.");
  const { data, error } = await supabase
    .from("campaigns")
    .select("id, owner_id, title, invite_code, phase, created_at")
    .eq("invite_code", code)
    .single();
  if (error) throw formatSupabaseError(error, `No campaign found for invite code "${code}".`);
  return data;
}

export async function joinCampaignByInviteCode({ user, inviteCode }) {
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
        faction_name: "",
        alliance: "",
        role
      },
      { onConflict: "campaign_id,user_id" }
    );
  if (error) throw formatSupabaseError(error, "Could not join campaign.");
  return target;
}

export async function updateMemberRolesInCloud(campaignId, userId, roles = []) {
  const cleanRoles = Array.isArray(roles) ? roles.map(String) : [];
  const { error } = await supabase
    .from("campaign_members")
    .update({
      roles: cleanRoles,
      alliance: cleanRoles[0] || ""
    })
    .eq("campaign_id", campaignId)
    .eq("user_id", userId);
  if (error) throw formatSupabaseError(error, "Could not update member roles.");
}

export function subscribeToCampaignUpdates(campaignId, onRemoteCampaignUpdate) {
  const channel = supabase
    .channel(`campaign_${campaignId}`)
    .on(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "campaigns", filter: `id=eq.${campaignId}` },
      (payload) => { if (payload?.new) onRemoteCampaignUpdate(payload.new); }
    )
    .subscribe();
  return () => { supabase.removeChannel(channel); };
}

export async function syncDiscordBotGuildData({ guildId = "", discordUserId = "" } = {}) {
  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const userAccessToken = sessionData?.session?.provider_token || "";
    const meta = sessionData?.session?.user?.user_metadata || {};
    const resolvedDiscordId = String(discordUserId || meta.provider_id || meta.sub || "").trim();

    const { data, error } = await supabase.functions.invoke("discord-guild-roles", {
      body: {
        guildId: String(guildId || "").trim(),
        discordUserId: resolvedDiscordId,
        userAccessToken
      }
    });
    if (error) throw new Error(error.message || "Edge function discord-guild-roles failed.");
    return data || null;
  } catch (err) {
    console.warn("Discord bot guild sync warning:", err);
    return null;
  }
}

export async function fetchDiscordGuildRoles({ guildId, discordUserId }) {
  const res = await syncDiscordBotGuildData({ guildId, discordUserId });
  return Array.isArray(res?.roles) ? res.roles : null;
}

export async function postDiscordChallengeNotification({ channelId, content = "", embed = null }) {
  const cleanChannelId = String(channelId || "").trim();
  if (!cleanChannelId) return { ok: false, skipped: true };

  try {
    const { data, error } = await supabase.functions.invoke("discord-guild-roles", {
      body: {
        action: "post_challenge_notification",
        channelId: cleanChannelId,
        content,
        embed
      }
    });
    if (error) {
      return { ok: false, error: error.message || "Edge function call failed." };
    }
    return data || { ok: false, error: "Empty response from notification service." };
  } catch (err) {
    return { ok: false, error: err?.message || "Could not post Discord notification." };
  }
}

export async function fetchCampaignChallenges(campaignId) {
  if (!campaignId) return [];
  const { data, error } = await supabase
    .from("challenges")
    .select("*")
    .eq("campaign_id", campaignId)
    .order("created_at", { ascending: false });
  if (error) throw formatSupabaseError(error, "Could not load challenges.");
  return data || [];
}

export async function createCampaignChallenge(payload) {
  const { data, error } = await supabase
    .from("challenges")
    .insert(payload)
    .select("*")
    .single();
  if (error) throw formatSupabaseError(error, "Could not create challenge.");
  return data;
}

export async function updateCampaignChallenge(challengeId, patch) {
  const { data, error } = await supabase
    .from("challenges")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", challengeId)
    .select("*")
    .single();
  if (error) throw formatSupabaseError(error, "Could not update challenge.");
  return data;
}

export async function deleteCampaignChallenge(challengeId) {
  const cleanId = String(challengeId || "").trim();
  if (!cleanId) throw new Error("Missing challenge ID.");

  const { data, error } = await supabase
    .from("challenges")
    .delete()
    .eq("id", cleanId)
    .select("id");

  if (error) {
    throw formatSupabaseError(error, "Could not delete challenge.");
  }
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error(
      "Challenge could not be deleted (0 rows affected). Check Supabase RLS DELETE policy on public.challenges."
    );
  }
  return data[0];
}

export function subscribeToChallengeUpdates(campaignId, onChallengeChange) {
  const channel = supabase
    .channel(`challenges_${campaignId}`)
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "challenges", filter: `campaign_id=eq.${campaignId}` },
      (payload) => { if (onChallengeChange) onChallengeChange(payload); }
    )
    .subscribe();
  return () => { supabase.removeChannel(channel); };
}
