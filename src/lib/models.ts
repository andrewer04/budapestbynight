import type { CharacterKindType, ContentVisibilityType, MembershipRole, MembershipStatusType, Tables } from "./database.types";

export interface VersionStamp {
  updatedAt: string;
  revision: number;
}

export interface ContentMetadata extends VersionStamp {
  id: string;
  chronicleId: string;
  visibility: ContentVisibilityType;
  ownerId: string | null;
  createdBy: string | null;
  revealAt: string | null;
  createdAt: string;
  archivedAt: string | null;
}

export interface Profile {
  id: string;
  displayName: string;
  avatarPath: string | null;
  onboardingCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Chronicle {
  id: string;
  name: string;
  description: string;
  slug?: string;
  storySummary?: string;
  nextSessionTitle?: string;
  nextSessionAt?: string;
  nextSessionLocation?: string;
  nextSessionSummary?: string;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Membership {
  id: string;
  chronicleId: string;
  profileId: string;
  role: MembershipRole;
  status: MembershipStatusType;
  primaryCharacterId: string | null;
  createdAt: string;
  updatedAt: string;
  profile?: Profile;
  chronicle?: Chronicle;
}

export interface SessionRecord extends ContentMetadata {
  number: number;
  title: string;
  date: string;
  summary: string;
  plot: string;
  majorEvents: string[];
  questIds: string[];
  npcIds: string[];
  locationIds: string[];
}

export interface QuestRecord extends ContentMetadata {
  title: string;
  description: string;
  priority: "urgent" | "high" | "normal" | "low";
  status: "upcoming" | "ongoing" | "completed";
  owner: string;
  location: string;
  due: string | null;
  outcome: string | null;
  npcIds: string[];
  locationIds: string[];
  sessionIds: string[];
}

export interface NoteLink {
  type: "session" | "quest" | "npc" | "location";
  id: string;
}

export interface NoteRecord extends ContentMetadata {
  title: string;
  body: string;
  tags: string[];
  pinned: boolean;
  links: NoteLink[];
}

export interface InventoryRecord extends ContentMetadata {
  name: string;
  description: string;
  quantity: number;
  category: string;
  holder: string;
  acquisition: string;
  notes: string;
  relatedSessionId: string | null;
}

export interface BoonRecord extends ContentMetadata {
  debtorSubjectId: string;
  creditorSubjectId: string;
  debtor: string;
  creditor: string;
  severity: "trivial" | "minor" | "major" | "life";
  status: "owed" | "called_in" | "fulfilled" | "disputed";
  reason: string;
  date: string;
  relatedSessionId: string | null;
  notes: string;
}

export interface SubjectRecord {
  id: string;
  chronicleId: string;
  kind: "character" | "npc";
  name: string;
  historicalLabel: string;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CharacterRecord extends ContentMetadata {
  subjectId: string;
  profileId: string | null;
  characterKind: CharacterKindType;
  ghoulMasterCharacterId: string | null;
  name: string;
  clan: string;
  concept: string;
  description: string;
  background: string;
  knownConnections: string;
  imagePath: string | null;
  npcIds: string[];
  locationIds: string[];
  questIds: string[];
  sessionIds: string[];
}

export interface NpcRecord extends ContentMetadata {
  subjectId: string;
  name: string;
  alias: string;
  faction: string;
  relationship: string;
  status: "active" | "missing" | "dead" | "unknown";
  description: string;
  firstAppearanceSessionId: string | null;
  imagePath: string | null;
  sessionIds: string[];
  questIds: string[];
  locationIds: string[];
}

export interface LocationRecord extends ContentMetadata {
  name: string;
  district: string;
  status: string;
  description: string;
  importance: string;
  imagePath: string | null;
  sessionIds: string[];
  questIds: string[];
  npcIds: string[];
}

export interface WishlistRecord extends ContentMetadata {
  name: string;
  description: string;
  category: string;
  priority: "urgent" | "high" | "normal" | "low";
  requestedBy: string;
  status: "wanted" | "researching" | "acquired" | "unavailable";
  lead: string;
  requestedBySubjectId: string | null;
  estimatedCost: string | null;
  relatedQuestId: string | null;
  relatedLocationId: string | null;
}

export interface HomebrewRuleRecord extends ContentMetadata {
  title: string;
  body: string;
  category: string;
  rationale: string;
  version: string | null;
  revisionDate: string;
  sourceUrl: string | null;
}

export interface SearchResult {
  entityType: string;
  entityId: string;
  title: string;
  excerpt: string;
  rank: number;
  updatedAt: string;
  scope: "shared" | "private";
}

export interface AttachmentRecord extends ContentMetadata {
  kind: Tables<"attachments">["kind"];
  uploadStatus: Tables<"attachments">["upload_status"];
  entityType: string;
  entityId: string;
  bucket: Tables<"attachments">["bucket_id"];
  storagePath: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  altText: string | null;
  uploaderId: string;
}

export interface ActivityRecord {
  id: string;
  chronicleId: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  entityTitle: string;
  createdAt: string;
}

export interface PageOptions {
  limit?: number;
  offset?: number;
  signal?: AbortSignal;
}

export interface PageResult<T> {
  items: T[];
  hasMore: boolean;
}

export interface ArchiveFilter {
  archived?: "exclude" | "include" | "only";
}
