# Mapageddon GxG v3.2.4 — Reliable Challenge Deletion & Server Nickname Sync

## Fixes in v3.2.4
1. **Challenge Delete Reliability (`supabase/challenge_delete_policy_v3_2_4.sql`, `js/supabaseClient.js`, `js/state.js`, `js/main.js`):**
   - Run **`supabase/challenge_delete_policy_v3_2_4.sql`** (or the updated `supabase/rls_fix_v3_2_1.sql`) in Supabase SQL Editor so `DELETE` is granted and allowed by RLS on `public.challenges`.
   - `deleteCampaignChallenge()` now requests `.select("id")` to confirm rows were actually deleted on the server and throws a clear error if 0 rows were affected or RLS denied the request.
   - `store.markChallengeDeleted(id)` tracks recently deleted IDs and ignores stale realtime/poll payloads so deleted challenges do not flicker back.
2. **Discord Server Nickname Sync (`supabase/functions/discord-guild-roles/index.ts`, `js/state.js`, `js/main.js`):**
   - **Discord Developer Portal Requirement:** Enable **Server Members Intent** under **Bot → Privileged Gateway Intents → Server Members Intent = ON** so the bot can read guild members and their server nicknames (`nick`).
   - Nicknames are resolved via **`server nick → global_name → username`** and keyed across Discord user ID, Supabase user ID, and username so both the campaign roster and Discord challenge embeds stay consistent.
