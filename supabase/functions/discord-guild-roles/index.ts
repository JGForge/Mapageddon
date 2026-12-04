import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type"
};

const DISCORD_API = "https://discord.com/api/v10";
const MANAGE_GUILD = 0x00000020n;
const ADMINISTRATOR = 0x00000008n;

function hasAdminOrManageGuild(permissionsStr: string | undefined): boolean {
  if (!permissionsStr) return false;
  try {
    const perms = BigInt(permissionsStr);
    return (perms & ADMINISTRATOR) !== 0n || (perms & MANAGE_GUILD) !== 0n;
  } catch {
    return false;
  }
}

serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const botToken = Deno.env.get("DISCORD_BOT_TOKEN");
    if (!botToken) {
      return new Response(JSON.stringify({ error: "DISCORD_BOT_TOKEN secret is not configured." }), {
        status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const authHeader = req.headers.get("Authorization") || "";
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") || "";
    let authenticatedDiscordId = "";
    if (authHeader && supabaseUrl && supabaseAnonKey) {
      const sb = createClient(supabaseUrl, supabaseAnonKey, { global: { headers: { Authorization: authHeader } } });
      const { data: userData } = await sb.auth.getUser();
      const user = userData?.user;
      if (user) {
        const discordIdentity = Array.isArray(user.identities) ? user.identities.find((id) => id.provider === "discord") : null;
        authenticatedDiscordId = String(discordIdentity?.id || user.user_metadata?.provider_id || user.user_metadata?.sub || "").trim();
      }
    }
    const body = await req.json().catch(() => ({}));
    const requestedGuildId = String(body?.guildId || "").trim();
    const targetDiscordUserId = String(body?.discordUserId || authenticatedDiscordId || "").trim();
    const userOAuthToken = String(body?.userAccessToken || "").trim();

    const botGuildsRes = await fetch(`${DISCORD_API}/users/@me/guilds`, { headers: { Authorization: `Bot ${botToken}` } });
    if (!botGuildsRes.ok) {
      const errText = await botGuildsRes.text();
      return new Response(JSON.stringify({ error: `Discord bot guild lookup failed: ${errText}` }), {
        status: botGuildsRes.status, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const botGuilds = await botGuildsRes.json();
    let manageableGuilds = Array.isArray(botGuilds) ? botGuilds : [];
    if (userOAuthToken) {
      const userGuildsRes = await fetch(`${DISCORD_API}/users/@me/guilds`, { headers: { Authorization: `Bearer ${userOAuthToken}` } });
      if (userGuildsRes.ok) {
        const userGuilds = await userGuildsRes.json();
        const adminIds = new Set(
          (Array.isArray(userGuilds) ? userGuilds : [])
            .filter((g) => g.owner || hasAdminOrManageGuild(g.permissions))
            .map((g) => String(g.id))
        );
        manageableGuilds = manageableGuilds.filter((g) => adminIds.has(String(g.id)));
      }
    }
    const guildSummaries = manageableGuilds.map((g) => ({ id: String(g.id), name: String(g.name), icon: g.icon || "" }));
    const activeGuildId = requestedGuildId || guildSummaries[0]?.id || "";
    if (!activeGuildId) {
      return new Response(JSON.stringify({ guilds: guildSummaries, guildId: "", serverRoles: [], roles: [] }), {
        status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const rolesRes = await fetch(`${DISCORD_API}/guilds/${activeGuildId}/roles`, { headers: { Authorization: `Bot ${botToken}` } });
    if (!rolesRes.ok) {
      const errText = await rolesRes.text();
      return new Response(JSON.stringify({ error: `Could not fetch guild roles: ${errText}` }), {
        status: rolesRes.status, headers: { ...corsHeaders, "Content-Type": "application/json" }
      });
    }
    const rawRoles = await rolesRes.json();
    const roleMapById = new Map<string, string>();
    const serverRoles: string[] = [];
    for (const r of Array.isArray(rawRoles) ? rawRoles : []) {
      if (!r || r.name === "@everyone" || r.managed) continue;
      roleMapById.set(String(r.id), String(r.name));
      serverRoles.push(String(r.name));
    }
    let userRoles: string[] = [];
    if (targetDiscordUserId) {
      const memberRes = await fetch(`${DISCORD_API}/guilds/${activeGuildId}/members/${targetDiscordUserId}`, {
        headers: { Authorization: `Bot ${botToken}` }
      });
      if (memberRes.ok) {
        const memberData = await memberRes.json();
        const roleIds = Array.isArray(memberData?.roles) ? memberData.roles : [];
        userRoles = roleIds.map((id: string) => roleMapById.get(String(id))).filter((n: string | undefined): n is string => Boolean(n));
      }
    }
    return new Response(JSON.stringify({ guilds: guildSummaries, guildId: activeGuildId, serverRoles, roles: userRoles }), {
      status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err?.message || "Unexpected Edge Function error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
});
