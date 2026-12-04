// Supabase Edge Function: discord-guild-roles (v3.2.2)
// Handles:
//   1. Listing bot guilds, guild roles, user's roles, and text channels in the guild
//   2. Posting formatted challenge notifications to the GM-selected Discord text channel
//
// Required Supabase Secret:
//   DISCORD_BOT_TOKEN = <Your Mapageddon Discord Bot Token>

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const DISCORD_API = "https://discord.com/api/v10";

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const botToken = Deno.env.get("DISCORD_BOT_TOKEN");
    if (!botToken) {
      return new Response(
        JSON.stringify({ error: "DISCORD_BOT_TOKEN secret is not configured in Supabase Edge Function secrets." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "sync").trim();

    // Action 2: Post challenge issued / resolved notification to selected channel
    if (action === "post_challenge_notification") {
      const channelId = String(body.channelId || "").trim();
      if (!channelId) {
        return new Response(
          JSON.stringify({ ok: false, skipped: true, reason: "No notification channel configured." }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const content = String(body.content || "").trim();
      const embed = body.embed && typeof body.embed === "object" ? body.embed : null;
      const discordPayload: Record<string, unknown> = {};
      if (content) discordPayload.content = content;
      if (embed) discordPayload.embeds = [embed];

      const postRes = await fetch(`${DISCORD_API}/channels/${encodeURIComponent(channelId)}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bot ${botToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(discordPayload),
      });

      if (!postRes.ok) {
        const errText = await postRes.text();
        return new Response(
          JSON.stringify({
            ok: false,
            error: `Discord API rejected message (${postRes.status}): ${errText}`,
          }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const postedMsg = await postRes.json();
      return new Response(
        JSON.stringify({ ok: true, messageId: postedMsg.id }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Action 1 (default): Sync bot guilds, roles, and text channels
    let guildId = String(body.guildId || "").trim();
    const discordUserId = String(body.discordUserId || "").trim();
    const supabaseUserId = String(body.supabaseUserId || "").trim();
    const userAccessToken = String(body.userAccessToken || "").trim();

    const botHeaders = {
      Authorization: `Bot ${botToken}`,
      "Content-Type": "application/json",
    };

    const botGuildsRes = await fetch(`${DISCORD_API}/users/@me/guilds`, { headers: botHeaders });
    let botGuilds: Array<{ id: string; name: string; icon?: string | null }> = [];
    if (botGuildsRes.ok) {
      botGuilds = await botGuildsRes.json();
    }

    let mutualGuilds = botGuilds;
    if (userAccessToken && botGuilds.length > 0) {
      const userGuildsRes = await fetch(`${DISCORD_API}/users/@me/guilds`, {
        headers: { Authorization: `Bearer ${userAccessToken}` },
      });
      if (userGuildsRes.ok) {
        const userGuilds: Array<{ id: string }> = await userGuildsRes.json();
        const userGuildIds = new Set(userGuilds.map((g) => g.id));
        const filtered = botGuilds.filter((g) => userGuildIds.has(g.id));
        if (filtered.length > 0) {
          mutualGuilds = filtered;
        }
      }
    }

    if (!guildId && mutualGuilds.length === 1) {
      guildId = mutualGuilds[0].id;
    }

    let serverRoles: string[] = [];
    let memberRoleNames: string[] = [];
    let channels: Array<{ id: string; name: string; position: number }> = [];
    const memberNicknames: Record<string, string> = {};

    if (guildId) {
      const rolesRes = await fetch(`${DISCORD_API}/guilds/${encodeURIComponent(guildId)}/roles`, {
        headers: botHeaders,
      });

      if (!rolesRes.ok) {
        const errText = await rolesRes.text();
        return new Response(
          JSON.stringify({
            error: `Could not read roles for server ${guildId}. Ensure the Mapageddon bot has been invited to that server.`,
            details: errText,
            guilds: mutualGuilds.map((g) => ({ id: g.id, name: g.name })),
          }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const allGuildRoles: Array<{ id: string; name: string; managed: boolean; position: number }> =
        await rolesRes.json();

      const usableRoles = allGuildRoles
        .filter((r) => r.name !== "@everyone" && !r.managed)
        .sort((a, b) => b.position - a.position);

      serverRoles = usableRoles.map((r) => r.name);

      const registerMemberDisplay = (
        uid: string,
        uname: string,
        gname: string,
        nick: string,
        extraSupabaseId = ""
      ) => {
        const cleanNick = String(nick || "").trim();
        const cleanGlobal = String(gname || "").trim();
        const cleanUser = String(uname || "").trim();
        // Fallback chain: server nick -> global_name -> username
        const resolved = cleanNick || cleanGlobal || cleanUser;
        if (!resolved) return;

        const keys = [uid, uname, uname.toLowerCase(), gname, gname.toLowerCase(), extraSupabaseId];
        for (const k of keys) {
          const cleanKey = String(k || "").trim();
          if (cleanKey) {
            memberNicknames[cleanKey] = resolved;
          }
        }
      };

      if (discordUserId) {
        const memberRes = await fetch(
          `${DISCORD_API}/guilds/${encodeURIComponent(guildId)}/members/${encodeURIComponent(discordUserId)}`,
          { headers: botHeaders }
        );
        if (memberRes.ok) {
          const memberData: {
            roles?: string[];
            nick?: string | null;
            user?: { id?: string; username?: string; global_name?: string };
          } = await memberRes.json();
          const memberRoleIds = new Set(memberData.roles || []);
          memberRoleNames = usableRoles
            .filter((r) => memberRoleIds.has(r.id))
            .map((r) => r.name);
          registerMemberDisplay(
            memberData.user?.id || discordUserId,
            memberData.user?.username || "",
            memberData.user?.global_name || "",
            memberData.nick || "",
            supabaseUserId
          );
        }
      }

      // Fetch guild member list (requires Server Members Intent enabled on bot)
      const guildMembersRes = await fetch(
        `${DISCORD_API}/guilds/${encodeURIComponent(guildId)}/members?limit=500`,
        { headers: botHeaders }
      );
      if (guildMembersRes.ok) {
        const guildMembers: Array<{
          nick?: string | null;
          user?: { id?: string; username?: string; global_name?: string };
        }> = await guildMembersRes.json();
        for (const gm of guildMembers) {
          registerMemberDisplay(
            gm.user?.id || "",
            gm.user?.username || "",
            gm.user?.global_name || "",
            gm.nick || ""
          );
        }
      }

      // Fetch text/announcement channels (type 0 = GUILD_TEXT, type 5 = GUILD_ANNOUNCEMENT)
      const channelsRes = await fetch(`${DISCORD_API}/guilds/${encodeURIComponent(guildId)}/channels`, {
        headers: botHeaders,
      });
      if (channelsRes.ok) {
        const rawChannels: Array<{ id: string; name: string; type: number; position?: number }> =
          await channelsRes.json();
        channels = rawChannels
          .filter((ch) => ch.type === 0 || ch.type === 5)
          .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
          .map((ch) => ({
            id: ch.id,
            name: ch.name,
            position: ch.position ?? 0,
          }));
      }
    }

    return new Response(
      JSON.stringify({
        guildId,
        guilds: mutualGuilds.map((g) => ({ id: g.id, name: g.name })),
        serverRoles,
        roles: memberRoleNames,
        channels,
        memberNicknames,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : "Unexpected Edge Function error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
