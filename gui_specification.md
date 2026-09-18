# Vampire: The Masquerade Player Portal — GUI Specification

## 1. Purpose

A player-first web portal for a Vampire: The Masquerade chronicle. It helps the coterie remember the story, manage shared resources, track obligations, and keep personal information private.

The first release serves players only. The structure must allow a Storyteller role and Storyteller-only content later.

## 2. Users and roles

### Player

A player can:

- Read shared chronicle content, rules, NPCs, locations, quests, character profiles, shared inventory, boons, and wishlist entries.
- Create and edit their own private notes and private inventory.
- Add or update shared information when permitted by the group.
- View only their own private information.

### Storyteller — future role

A Storyteller will eventually be able to manage all portal content, including unrevealed secrets, player permissions, and Storyteller-only preparation material.

## 3. Content visibility

Every content item should have one of these visibility states:

| Visibility | Who can see it |
|---|---|
| Shared | All players and Storytellers |
| Private | The owning player and Storytellers |
| Storyteller-only | Storytellers only |
| Scheduled reveal | Storytellers until a chosen reveal date or event |

For the initial player-focused release, support **Shared** and **Private**. Design the interface so the other two states can be added later.

Private content must always display a clear “Private — only you can see this” badge.

## 4. Information architecture

Primary navigation:

1. Home
2. Chronicle
3. Quests
4. Coterie
5. My Space
6. World

Secondary navigation is shown within each area.

```text
Home
Chronicle
  ├── Story So Far
  └── Sessions
Quests
  ├── Upcoming
  ├── Ongoing
  └── Completed
Coterie
  ├── Shared Inventory
  ├── Boons
  └── Wishlist
My Space
  ├── Private Inventory
  └── Private Notes
World
  ├── NPC Diary
  ├── Characters (including ghouls)
  ├── Locations
  └── Homebrew Rules
```

## 5. Home dashboard

The home page is the portal’s “before the next session” view. It should be useful without needing to navigate elsewhere.

### Layout

- Header: portal name, current chronicle name, user profile, notifications placeholder.
- Main area: two-column desktop layout; single-column mobile layout.
- Left column: active information.
- Right column: personal and recent information.

### Dashboard modules

- **Next session:** date, time, short preparation note, and optional location/online link.
- **Active quests:** the three to five most relevant ongoing quests.
- **Latest chronicle entry:** latest session title, short recap, and link to full entry.
- **Boons:** count and summary of boons owed and owed to the player.
- **My private notes:** quick access to the most recently edited note and a “New note” action.
- **Coterie inventory:** compact summary of recently changed or important shared items.
- **Wishlist:** recently added wishes or items still needed.

Users should be able to reorder or hide dashboard modules later; this is not required for the first version.

## 6. Chronicle

### Story So Far

A single, maintained summary of the chronicle. It should be easy to scan and answer “what has happened in the campaign?”

Content:

- Current situation
- Major events
- Important factions and relationships
- Unresolved threads
- Last updated date

### Sessions

A chronological timeline of session entries, newest first by default.

Each session entry includes:

- Session number and title
- Date
- Summary
- Full plot
- Major events
- Linked quests
- Linked NPCs
- Linked locations
- Optional images, handouts, or attachments
- Author and last updated date

The session list should support filtering by NPC, location, quest, and date.

## 7. Quest system

Quest status groups:

- Upcoming
- Ongoing
- Completed

Each quest includes:

- Title
- Short description
- Status
- Priority: low, normal, high, urgent
- Owner: coterie or a specific player
- Related NPCs, locations, and chronicle sessions
- Date added
- Optional due date
- Completion date and outcome

### Default screen

Use a three-column board on desktop and grouped lists on mobile. Each quest card shows title, priority, owner, and related tags.

Completed quests should remain searchable for historical context.

## 8. Coterie

### Shared inventory

A shared catalogue of items owned or controlled by the coterie.

Each item includes:

- Name
- Description
- Quantity
- Category
- Current holder or location
- Acquisition source
- Related session
- Notes
- Optional image

### Boons

A relationship ledger for favors and debts.

Each boon includes:

- Debtor
- Creditor
- Boon type or severity
- Reason
- Status: owed, called in, fulfilled, disputed
- Date created
- Related session
- Notes

Default views:

- Boons owed by me
- Boons owed to me
- All coterie boons

Do not treat a boon as deleted when resolved; preserve it as historical record.

### Wishlist

A shared list of tools, equipment, contacts, resources, or upgrades the coterie wants.

Each wishlist item includes:

- Name
- Description
- Category
- Priority
- Requested by
- Status: wanted, researching, acquired, unavailable
- Optional estimated cost or acquisition lead
- Related quest or location

## 9. My Space

My Space contains personal information only and is visually distinct from shared sections.

### Private inventory

Personal items that are not part of the shared coterie inventory.

Each item includes:

- Name
- Description
- Quantity
- Category
- Location
- Notes
- Optional image

### Private notes

Free-form notes for the player.

Capabilities:

- Create, edit, archive, and search notes
- Optional title and tags
- Last updated time
- Pinned notes
- Links to shared NPCs, locations, quests, and sessions

Private notes must not appear in shared search results, feeds, or activity summaries.

## 10. World

### NPC diary

A browsable directory of non-player characters.

Each NPC profile includes:

- Portrait
- Name
- Alias or title
- Description
- Faction or affiliation
- Relationship to the coterie
- Known status: active, missing, dead, unknown
- First appearance
- Related locations, sessions, quests, and boons

Display NPCs as visual cards, with filters for faction, status, and relationship.

### Characters

A public directory of player characters.

Each profile includes:

- Portrait
- Character name
- Player name
- Clan or archetype, if desired
- Short description
- Background story
- Known connections
- Optional linked chronicle entries, quests, NPCs, and locations

Character sheets are out of scope for the initial release but may later be linked from this profile.

The invitation-assigned character remains the player's primary identity. A
Player may also create or claim shared ghoul profiles linked to that primary
character. Ghouls appear in a separate directory section; their owner,
Storytellers, and administrators may edit them. Releasing a ghoul clears its
player and master links without deleting or archiving its history.

### Locations

A browsable directory of important locations.

Each location includes:

- Image
- Name
- District or area
- Description
- Importance or current status
- Associated NPCs
- Related sessions and quests
- Optional map reference

### Homebrew rules

A structured, searchable reference for house rules.

Each rule includes:

- Title
- Category
- Rule text
- Rationale or examples
- Version or revision date
- Optional link to the official rule it modifies

Show a “Last updated” date prominently so players know which version applies.

## 11. Shared interaction patterns

Use consistent patterns throughout the portal:

- **Cards** for NPCs, locations, quests, inventory items, and characters.
- **Tags** for factions, status, priority, locations, and related entities.
- **Linked references** so an NPC page can lead to associated sessions, quests, locations, and boons.
- **Search** across shared content, with filters by content type.
- **Empty states** that explain what belongs in a section and offer an add action.
- **Activity metadata** showing author and last updated date where collaboration matters.
- **Confirmation prompts** before destructive actions.
- **Archive instead of delete** for historical content such as sessions, quests, and boons.

## 12. Visual direction

### Design concept

**Elegant nocturnal dossier.** The interface should feel like a curated Kindred archive: atmospheric and secretive, but always comfortable to read.

### Palette

- Background: charcoal or near-black
- Reading surfaces: dark slate, smoky gray, or muted parchment
- Primary accent: restrained burgundy/crimson
- Secondary accents: antique gold, desaturated violet, or deep teal
- Success: muted green
- Warning: amber
- Danger: red

Never rely on color alone to communicate quest priority, boon status, or privacy.

### Typography

- Headings: refined serif with a gothic or editorial character
- Body text and controls: highly legible sans-serif
- Avoid decorative fonts for long text and form controls

### Layout and components

- Generous spacing and clear contrast
- Dense information only on optional desktop list views
- Rounded cards with subtle borders and shadows
- Portrait and location images used as focal points, not background clutter
- Clearly styled primary action buttons
- Privacy badges with an icon and explicit text

## 13. Accessibility and responsive behavior

- Meet WCAG AA contrast targets.
- Ensure all functions work with keyboard navigation.
- Provide text alternatives for images.
- Do not communicate meaning only through color or iconography.
- Use responsive single-column layouts on mobile.
- Replace desktop boards and tables with grouped, easy-to-scan lists on small screens.

## 14. First-release scope

Build first:

- Player authentication and role foundation
- Shared versus private permissions
- Home dashboard
- Chronicle and session entries
- Quest board
- Shared and private inventory
- Private notes
- NPCs and locations
- Player character profiles
- Boon ledger
- Wishlist
- Homebrew rule reference
- Shared search

Defer until later:

- Full character sheets
- Chat or messaging
- Storyteller dashboard and secret content controls
- Scheduled reveals
- Session preparation tools
- Advanced notifications
- Dashboard customization

## 15. Design validation

Before implementation, create low-fidelity wireframes for:

1. Home dashboard
2. Chronicle session detail
3. Quest board
4. NPC detail page
5. My Space private notes
6. Boon ledger

Test the prototype with the coterie using real scenarios:

- “Find the clue from the last session.”
- “Record a boon owed to an NPC.”
- “Add a new shared item.”
- “Write a note that no one else can see.”
- “Find a location connected to a particular NPC.”
- “See what we need to handle next session.”

Use the results to simplify navigation and labels before building the interface.

### Navigation and archive controls

- Chronicle defaults to the full-width Sessions panel; Story So Far is a separate tab at `/chronicle?tab=story`.
- Archive views use the Quest-style toolbar button, with Active/Archived labels, outside section navigation. Private notes retain All notes and Pinned filters.
- Characters and ghouls live under World at `/world?tab=characters`, with profiles at `/world/characters/:characterId`. Legacy Coterie character links redirect while preserving query parameters.
