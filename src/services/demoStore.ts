import { seedData } from "../data";
import type {
  BoonRecord,
  AttachmentRecord,
  CharacterRecord,
  Chronicle,
  HomebrewRuleRecord,
  InventoryRecord,
  LocationRecord,
  Membership,
  NoteRecord,
  NpcRecord,
  QuestRecord,
  SessionRecord,
  SubjectRecord,
  WishlistRecord,
} from "../lib/models";

export const DEMO_USER_ID = "00000000-0000-4000-8000-000000000001";
export const DEMO_CHRONICLE_ID = "00000000-0000-4000-8000-000000000100";
export const DEMO_NOW = "2026-08-24T20:00:00.000Z";

export type DemoTopic =
  | "auth"
  | "chronicles"
  | "sessions"
  | "quests"
  | "notes"
  | "inventory"
  | "boons"
  | "world"
  | "wishlist"
  | "rules";

interface PrototypeSeed {
  chronicle: {
    id: string;
    name: string;
    slug: string;
    storySummary: string;
    nextSessionTitle: string;
    nextSessionAt: string;
    nextSessionLocation: string;
    nextSessionSummary: string;
    updatedAt?: string;
  };
  sessions: Array<{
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
  }>;
  quests: Array<{
    id: string;
    title: string;
    description: string;
    priority: QuestRecord["priority"];
    status: QuestRecord["status"];
    owner: string;
    location: string;
    npcIds: string[];
    sessionIds: string[];
    due?: string;
    outcome?: string;
  }>;
  notes: Array<{
    id: string;
    title: string;
    body: string;
    tags: string[];
    pinned: boolean;
    archived: boolean;
    links: Array<{ type: string; id: string }>;
  }>;
  inventory: Array<{
    id: string;
    name: string;
    description: string;
    quantity: number;
    category: string;
    holder: string;
    acquisition: string;
    visibility: "shared" | "private";
  }>;
  boons: Array<{
    id: string;
    debtor: string;
    creditor: string;
    severity: string;
    reason: string;
    status: string;
    date: string;
    relatedSession?: string;
  }>;
  npcs: Array<{
    id: string;
    name: string;
    alias: string;
    faction: string;
    relationship: string;
    status: string;
    description: string;
    firstAppearance: string;
    locationIds: string[];
    sessionIds: string[];
    questIds: string[];
    image?: string;
  }>;
  locations: Array<{
    id: string;
    name: string;
    district: string;
    status: string;
    description: string;
    importance: string;
    npcIds: string[];
    sessionIds: string[];
    questIds: string[];
  }>;
  wishlist: Array<{
    id: string;
    name: string;
    category: string;
    priority: WishlistRecord["priority"];
    requestedBy: string;
    status: string;
    lead: string;
  }>;
  characters: Array<{
    id: string;
    characterName: string;
    archetype: string;
    description: string;
    background?: string;
    knownConnections?: string;
    portraitUrl?: string;
    npcIds: string[];
    locationIds: string[];
    questIds: string[];
    sessionIds: string[];
  }>;
  rules: Array<{ id: string; title: string; category: string; text: string }>;
}

export interface DemoProfile {
  id: string;
  displayName: string;
  avatarPath: string | null;
  onboardingCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DemoInvitation {
  id: string;
  chronicleId: string;
  email: string;
  role: "player" | "storyteller" | "administrator";
  characterId: string | null;
  status: "pending" | "accepted" | "revoked";
  lastSentAt: string;
  createdAt: string;
}

export interface DemoState {
  signedIn: boolean;
  profile: DemoProfile;
  chronicle: Chronicle;
  membership: Membership;
  invitations: DemoInvitation[];
  sessions: SessionRecord[];
  quests: QuestRecord[];
  notes: NoteRecord[];
  inventory: InventoryRecord[];
  boons: BoonRecord[];
  subjects: SubjectRecord[];
  characters: CharacterRecord[];
  npcs: NpcRecord[];
  locations: LocationRecord[];
  wishlist: WishlistRecord[];
  rules: HomebrewRuleRecord[];
  attachments: AttachmentRecord[];
}

const listeners = new Map<DemoTopic, Set<() => void>>();
let state = createInitialState();

export function getDemoState(): DemoState {
  return state;
}

export function updateDemoState(topic: DemoTopic, update: (current: DemoState) => DemoState): DemoState {
  state = update(state);
  for (const listener of listeners.get(topic) ?? []) listener();
  return state;
}

export function subscribeDemo(topic: DemoTopic, listener: () => void): () => void {
  const topicListeners = listeners.get(topic) ?? new Set<() => void>();
  topicListeners.add(listener);
  listeners.set(topic, topicListeners);
  return () => {
    topicListeners.delete(listener);
  };
}

export function resetDemoState(): void {
  state = createInitialState();
  for (const topicListeners of listeners.values()) {
    for (const listener of topicListeners) listener();
  }
}

export function newDemoId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

function createInitialState(): DemoState {
  const source = seedData as unknown as PrototypeSeed;
  const shared = (id: string) => metadata(id, "shared");
  const privateMetadata = (id: string, archived = false) => ({
    ...metadata(id, "private"),
    ownerId: DEMO_USER_ID,
    archivedAt: archived ? DEMO_NOW : null,
  } as const);

  const profile: DemoProfile = {
    id: DEMO_USER_ID,
    displayName: "Réka Varga",
    avatarPath: null,
    onboardingCompleted: true,
    createdAt: DEMO_NOW,
    updatedAt: DEMO_NOW,
  };
  const chronicle: Chronicle = {
    id: DEMO_CHRONICLE_ID,
    name: source.chronicle.name,
    description: source.chronicle.storySummary,
    slug: source.chronicle.slug,
    storySummary: source.chronicle.storySummary,
    nextSessionTitle: source.chronicle.nextSessionTitle,
    nextSessionAt: source.chronicle.nextSessionAt,
    nextSessionLocation: source.chronicle.nextSessionLocation,
    nextSessionSummary: source.chronicle.nextSessionSummary,
    createdBy: DEMO_USER_ID,
    createdAt: DEMO_NOW,
    updatedAt: DEMO_NOW,
  };
  const membership: Membership = {
    id: "00000000-0000-4000-8000-000000000101",
    chronicleId: DEMO_CHRONICLE_ID,
    profileId: DEMO_USER_ID,
    role: "administrator",
    status: "active",
    primaryCharacterId: null,
    createdAt: DEMO_NOW,
    updatedAt: DEMO_NOW,
    profile,
    chronicle,
  };

  const npcSubjects = source.npcs.map<SubjectRecord>((npc) => ({
    id: `${npc.id}-subject`,
    chronicleId: DEMO_CHRONICLE_ID,
    kind: "npc",
    name: npc.name,
    historicalLabel: npc.name,
    createdBy: DEMO_USER_ID,
    createdAt: DEMO_NOW,
    updatedAt: DEMO_NOW,
  }));
  const characterSubjects = source.characters.map<SubjectRecord>((character) => ({
    id: `${character.id}-subject`,
    chronicleId: DEMO_CHRONICLE_ID,
    kind: "character",
    name: character.characterName,
    historicalLabel: character.characterName,
    createdBy: DEMO_USER_ID,
    createdAt: DEMO_NOW,
    updatedAt: DEMO_NOW,
  }));
  const playerSubject = characterSubjects[0];

  return {
    signedIn: true,
    profile,
    chronicle,
    membership,
    invitations: [],
    sessions: source.sessions.map((session) => ({
      ...shared(session.id),
      number: session.number,
      title: session.title,
      date: session.date,
      summary: session.summary,
      plot: session.plot,
      majorEvents: [...session.majorEvents],
      questIds: [...session.questIds],
      npcIds: [...session.npcIds],
      locationIds: [...session.locationIds],
    })),
    quests: source.quests.map((quest) => ({
      ...shared(quest.id),
      title: quest.title,
      description: quest.description,
      priority: quest.priority,
      status: quest.status,
      owner: quest.owner,
      location: quest.location,
      due: quest.due ?? null,
      outcome: quest.outcome ?? null,
      npcIds: [...quest.npcIds],
      locationIds: [],
      sessionIds: [...quest.sessionIds],
    })),
    notes: source.notes.map((note) => ({
      ...privateMetadata(note.id, note.archived),
      title: note.title,
      body: note.body,
      tags: [...note.tags],
      pinned: note.pinned,
      links: note.links.flatMap((link) => {
        const type = link.type.toLocaleLowerCase();
        return isNoteLinkType(type) ? [{ type, id: link.id }] : [];
      }),
    })),
    inventory: source.inventory.map((item) => ({
      ...(item.visibility === "private" ? privateMetadata(item.id) : shared(item.id)),
      name: item.name,
      description: item.description,
      quantity: item.quantity,
      category: item.category,
      holder: item.holder,
      acquisition: item.acquisition,
      notes: "",
      relatedSessionId: null,
    })),
    boons: source.boons.map((boon) => ({
      ...shared(boon.id),
      debtorSubjectId: subjectIdForLabel(boon.debtor, npcSubjects, playerSubject),
      creditorSubjectId: subjectIdForLabel(boon.creditor, npcSubjects, playerSubject),
      debtor: boon.debtor,
      creditor: boon.creditor,
      severity: normalizeBoonSeverity(boon.severity),
      status: normalizeBoonStatus(boon.status),
      reason: boon.reason,
      date: boon.date,
      relatedSessionId: boon.relatedSession ?? null,
      notes: "",
    })),
    subjects: [...characterSubjects, ...npcSubjects],
    characters: source.characters.map((character, index) => ({
      ...shared(character.id),
      subjectId: `${character.id}-subject`,
      profileId: null,
      characterKind: index === source.characters.length - 1 ? "ghoul" : "player_character",
      ghoulMasterCharacterId: null,
      name: character.characterName,
      clan: character.archetype.split("·")[0]?.trim() ?? "",
      concept: character.archetype,
      description: character.description,
      background: character.background ?? "",
      knownConnections: character.knownConnections ?? "",
      imagePath: character.portraitUrl ?? null,
      npcIds: [...character.npcIds],
      locationIds: [...character.locationIds],
      questIds: [...character.questIds],
      sessionIds: [...character.sessionIds],
    })),
    npcs: source.npcs.map((npc) => ({
      ...shared(npc.id),
      subjectId: `${npc.id}-subject`,
      name: npc.name,
      alias: npc.alias,
      faction: npc.faction,
      relationship: npc.relationship,
      status: normalizeNpcStatus(npc.status),
      description: npc.description,
      firstAppearanceSessionId: null,
      imagePath: npc.image ?? null,
      locationIds: [...npc.locationIds],
      sessionIds: [...npc.sessionIds],
      questIds: [...npc.questIds],
    })),
    locations: source.locations.map((location) => ({
      ...shared(location.id),
      name: location.name,
      district: location.district,
      status: location.status,
      description: location.description,
      importance: location.importance,
      imagePath: null,
      npcIds: [...location.npcIds],
      sessionIds: [...location.sessionIds],
      questIds: [...location.questIds],
    })),
    wishlist: source.wishlist.map((item) => ({
      ...shared(item.id),
      name: item.name,
      description: "",
      category: item.category,
      priority: item.priority,
      requestedBy: item.requestedBy,
      status: normalizeWishlistStatus(item.status),
      lead: item.lead,
      requestedBySubjectId: null,
      estimatedCost: null,
      relatedQuestId: null,
      relatedLocationId: null,
    })),
    rules: source.rules.map((rule) => ({
      ...shared(rule.id),
      title: rule.title,
      body: rule.text,
      category: rule.category,
      rationale: "",
      version: null,
      revisionDate: DEMO_NOW.slice(0, 10),
      sourceUrl: null,
    })),
    attachments: [],
  };
}

function metadata(id: string, visibility: "shared" | "private") {
  return {
    id,
    chronicleId: DEMO_CHRONICLE_ID,
    visibility,
    ownerId: visibility === "private" ? DEMO_USER_ID : null,
    createdBy: DEMO_USER_ID,
    revealAt: null,
    createdAt: DEMO_NOW,
    updatedAt: DEMO_NOW,
    revision: 1,
    archivedAt: null,
  } as const;
}

function subjectIdForLabel(label: string, npcs: SubjectRecord[], player: SubjectRecord): string {
  if (label === "Réka Varga" || label === player.name) return player.id;
  return npcs.find((subject) => subject.name === label)?.id ?? `historical-${slug(label)}`;
}

function slug(value: string): string {
  return value.toLocaleLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function normalizeBoonSeverity(value: string): BoonRecord["severity"] {
  const normalized = value.toLocaleLowerCase();
  return normalized === "minor" || normalized === "major" || normalized === "life" ? normalized : "trivial";
}

function normalizeBoonStatus(value: string): BoonRecord["status"] {
  const normalized = value.toLocaleLowerCase().replace(" ", "_");
  return normalized === "called_in" || normalized === "fulfilled" || normalized === "disputed" ? normalized : "owed";
}

function normalizeNpcStatus(value: string): NpcRecord["status"] {
  const normalized = value.toLocaleLowerCase();
  return normalized === "missing" || normalized === "dead" || normalized === "unknown" ? normalized : "active";
}

function normalizeWishlistStatus(value: string): WishlistRecord["status"] {
  const normalized = value.toLocaleLowerCase();
  return normalized === "researching" || normalized === "acquired" || normalized === "unavailable" ? normalized : "wanted";
}

function isNoteLinkType(value: string): value is NoteRecord["links"][number]["type"] {
  return value === "session" || value === "quest" || value === "npc" || value === "location";
}
