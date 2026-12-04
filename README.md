# Mapageddon GxG v3.2.2 — Collapsible UI & Discord Challenge Channel Notifications

## New in v3.2.2
1. **Collapsible Sidebar Sections:** Every section across the left and right sidebars (`Hosted Campaign`, `Challenges`, `Interaction Mode`, `Territories & Regions`, `Map Overlays`, `Grid Dimensions`, `Terrain Presets`, `Feature Presets`, and `Hex Inspector`) has a clickable chevron header that persists open/closed state in `localStorage`.
2. **Full Left & Right Sidebar Collapse:** Collapse either or both sidebars into sleek vertical edge rails (`Tools` / `Inspector`) so the map can fill nearly the full screen width, with state persisted in `localStorage`.
3. **Discord Challenge Channel Selector & Auto-Posts:**
   - Under **GM Bot Role & Channel Setup**, click **Sync Server** to fetch both your Discord server roles and visible text channels.
   - Choose a channel in **Challenge Notifications Channel** and click **Save Campaign**.
   - Issuing or resolving a territory challenge automatically posts an embed to that channel via the updated `discord-guild-roles` Edge Function.
   - **Bot Permissions & Secret:** Ensure `DISCORD_BOT_TOKEN` is set in Supabase Edge Function secrets and that the Mapageddon bot has **View Channel** and **Send Messages** permissions in the target channel (no new SQL table changes required; channel ID is stored inside `map_data.discordConfig`).
