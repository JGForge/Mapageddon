# Mapageddon GxG v3.2.1 — RLS Fix, Streamlined Hosting & Split Region Overlays

## 1. Fix Supabase 403 Forbidden Errors
Run **`supabase/rls_fix_v3_2_1.sql`** in your **Supabase Dashboard → SQL Editor**.
This grants `SELECT, INSERT, UPDATE, DELETE` on `public.campaigns`, `public.campaign_members`, and `public.challenges` to the `authenticated` role and ensures all Row Level Security (`RLS`) policies are properly configured.

## 2. Host Campaign & Role-Based Permissions Flow
1. Click **Host Campaign** and enter **Campaign Name** + **Starting Phase** (Alliance and Crusade Force inputs have been removed).
2. In the **GM Bot Role Mapping** box, click **+ Invite Mapageddon Bot** and **Sync Roles** to load your Discord server roles.
3. Map each map region (`Gatebreakers`, `Marauders`, `Desecrators`, or custom regions) to one or more Discord server roles and click **Apply Role Mapping** + **Save Campaign**.
4. Players joining via invite link automatically get challenge permissions derived from their synced Discord roles.

## 3. Split Region Overlays
In **Map Overlays**, region visuals are now controlled independently by:
- **Region Highlights** (colour tint on controlled hexes)
- **Region Labels** (name labels at region centroids)
