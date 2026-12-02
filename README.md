# Mapageddon GxG v3.0 — Hosted Campaigns & Discord Sign-In

Client-side **Odd-Q vertical hex map editor** upgraded with **Supabase + Discord OAuth** so you can sign in with Discord, load your JSON map into a hosted online campaign, share invite links (`?join=CODE`) or formatted Discord invite posts, and sync map updates live to players.

## Folder Structure

```text
mapageddon-gxg-v3.0-scaffold/
├── index.html
├── css/
│   └── editor.css
├── js/
│   ├── main.js            # App bootstrap, Discord auth UI, campaign hub & invite link flow
│   ├── supabaseClient.js  # Supabase client, Discord OAuth, campaign CRUD & Realtime sync
│   ├── map.js             # createBlankMap(), resize helpers, Odd-Q math
│   ├── overlays.js        # Extensible overlay registry & view/export overlay helpers
│   ├── presets.js         # Core terrain & feature preset definitions
│   ├── renderer.js        # Layered SVG Odd-Q hex renderer
│   ├── exportImport.js    # JSON export/import (schemaVersion: 1) & PNG export
│   └── state.js           # Client-side state store + cloud session tracking
├── presets/
│   └── core.json          # External JSON preset pack reference
└── README.md
```
