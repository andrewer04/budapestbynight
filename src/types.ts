export type Priority = "urgent" | "high" | "normal" | "low";
export type QuestStatus = "upcoming" | "ongoing" | "completed";
export type Visibility = "shared" | "private" | "storyteller_only" | "scheduled_reveal";
export type ChronicleRole = "player" | "storyteller" | "administrator";

export interface ContentMetadata {
  chronicleId?: string;
  visibility?: Visibility;
  ownerId?: string;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
  archivedAt?: string | null;
  revealAt?: string | null;
  /** Optimistic-concurrency token supplied by the data layer. */
  revision?: number;
}

export interface ChronicleInfo {
  id: string;
  name: string;
  slug: string;
  storySummary: string;
  nextSessionTitle: string;
  nextSessionAt: string;
  nextSessionLocation: string;
  nextSessionSummary: string;
  updatedAt?: string;
}

export interface Quest extends ContentMetadata {
  id: string;
  title: string;
  description: string;
  priority: Priority;
  status: QuestStatus;
  owner: string;
  location: string;
  npcIds: string[];
  sessionIds: string[];
  due?: string;
  outcome?: string;
}

export interface Session extends ContentMetadata {
  id: string;
  number: number;
  title: string;
  date: string;
  summary: string;
  plot: string;
  majorEvents: string[];
  questIds: string[];
  npcIds: string[];
  locationIds: string[];
  author: string;
  updated: string;
}

export interface Npc extends ContentMetadata {
  id: string;
  subjectId?: string;
  name: string;
  alias: string;
  faction: string;
  relationship: string;
  status: "Active" | "Missing" | "Dead" | "Unknown";
  description: string;
  firstAppearance: string;
  locationIds: string[];
  sessionIds: string[];
  questIds: string[];
  image?: string;
}

export interface Location extends ContentMetadata {
  id: string;
  name: string;
  district: string;
  status: string;
  description: string;
  importance: string;
  npcIds: string[];
  sessionIds: string[];
  questIds: string[];
  image?: string;
}

export interface Boon extends ContentMetadata {
  id: string;
  debtor: string;
  creditor: string;
  debtorSubjectId?: string;
  creditorSubjectId?: string;
  severity: "Trivial" | "Minor" | "Major" | "Life";
  reason: string;
  status: "Owed" | "Called in" | "Fulfilled" | "Disputed";
  date: string;
  relatedSession?: string;
  notes?: string;
}

export interface Note extends ContentMetadata {
  id: string;
  title: string;
  body: string;
  tags: string[];
  pinned: boolean;
  archived: boolean;
  visibility: "private";
  ownerId: string;
  updated: string;
  links: { type: string; id: string; label: string }[];
}

export interface InventoryItem extends ContentMetadata {
  id: string;
  name: string;
  description: string;
  quantity: number;
  category: string;
  holder: string;
  acquisition: string;
  visibility: "shared" | "private";
  ownerId?: string;
  relatedSession?: string;
  notes?: string;
  image?: string;
}

export interface WishlistItem extends ContentMetadata {
  id: string;
  name: string;
  description?: string;
  category: string;
  priority: Priority;
  requestedBy: string;
  status: "Wanted" | "Researching" | "Acquired" | "Unavailable";
  lead: string;
  relatedQuestId?: string;
  relatedLocationId?: string;
}

export interface Character extends ContentMetadata {
  id: string;
  subjectId?: string;
  profileId?: string;
  characterKind?: "player_character" | "ghoul";
  ghoulMasterCharacterId?: string;
  characterName: string;
  playerDisplayName?: string;
  archetype: string;
  description: string;
  background?: string;
  knownConnections?: string;
  portraitUrl?: string;
  npcIds: string[];
  locationIds: string[];
  questIds: string[];
  sessionIds: string[];
}

export interface HomebrewRule extends ContentMetadata {
  id: string;
  title: string;
  category: string;
  text: string;
  rationale?: string;
  version?: string;
  updated: string;
  sourceUrl?: string;
}

export interface Attachment extends ContentMetadata {
  id: string;
  bucket: string;
  storagePath: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  parentType: "chronicle" | "session" | "quest" | "character" | "npc" | "location" | "inventory" | "note" | "rule";
  parentId: string;
  signedUrl?: string;
}

export interface ActivityEvent {
  id: string;
  chronicleId: string;
  actorId: string;
  action: "created" | "updated" | "archived" | "restored";
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

export interface ChroniclePermissions {
  canReadShared: boolean;
  canEditShared: boolean;
  canReadPrivate: boolean;
  canManageMembership: boolean;
  canReadStorytellerContent: boolean;
  canScheduleReveal: boolean;
}

export interface ChronicleState {
  chronicle: ChronicleInfo;
  quests: Quest[];
  sessions: Session[];
  npcs: Npc[];
  locations: Location[];
  characters: Character[];
  boons: Boon[];
  notes: Note[];
  inventory: InventoryItem[];
  wishlist: WishlistItem[];
  rules: HomebrewRule[];
  attachments: Attachment[];
  activityEvents: ActivityEvent[];
}
