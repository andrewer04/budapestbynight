# Budapest by Night

A clickable, player-first prototype for a Vampire: The Masquerade chronicle portal. It uses realistic linked campaign data and persists prototype edits in the browser.

## Run locally

```powershell
npm install
npm run dev
```

Open `http://127.0.0.1:5173/`.

## Included flows

- Before-the-next-session dashboard
- Shared search across sessions, quests, NPCs, and locations
- Session archive and linked session detail
- Responsive quest board
- Shared inventory with an add-item flow
- Historical boon ledger with record and fulfillment actions
- Private notes with create, edit, pin, archive, search, and privacy labels
- Private inventory
- NPC diary and linked location records
- Character directory, wishlist, and homebrew rules

Authentication, a production database, file uploads, and Storyteller-only controls are intentionally deferred. Private-data boundaries are represented in the UI and search model, but must be enforced server-side in a production version.
