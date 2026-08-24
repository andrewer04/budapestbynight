export type Priority = "urgent" | "high" | "normal" | "low";
export type QuestStatus = "upcoming" | "ongoing" | "completed";
export type Visibility = "shared" | "private";

export interface Quest {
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

export interface Session {
  id: string;
  number: number;
  title: string;
  date: string;
  summary: string;
  majorEvents: string[];
  questIds: string[];
  npcIds: string[];
  locationIds: string[];
  author: string;
  updated: string;
}

export interface Npc {
  id: string;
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

export interface Location {
  id: string;
  name: string;
  district: string;
  status: string;
  description: string;
  importance: string;
  npcIds: string[];
  sessionIds: string[];
  questIds: string[];
}

export interface Boon {
  id: string;
  debtor: string;
  creditor: string;
  severity: "Trivial" | "Minor" | "Major" | "Life";
  reason: string;
  status: "Owed" | "Called in" | "Fulfilled" | "Disputed";
  date: string;
  relatedSession?: string;
}

export interface Note {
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

export interface InventoryItem {
  id: string;
  name: string;
  description: string;
  quantity: number;
  category: string;
  holder: string;
  acquisition: string;
  visibility: Visibility;
  ownerId?: string;
}

export interface WishlistItem {
  id: string;
  name: string;
  category: string;
  priority: Priority;
  requestedBy: string;
  status: "Wanted" | "Researching" | "Acquired" | "Unavailable";
  lead: string;
}

export interface ChronicleState {
  quests: Quest[];
  sessions: Session[];
  npcs: Npc[];
  locations: Location[];
  boons: Boon[];
  notes: Note[];
  inventory: InventoryItem[];
  wishlist: WishlistItem[];
}
